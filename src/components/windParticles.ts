import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";
import { matches, prefersReducedMotion } from "../ui/media";
import { sampleLevel, sampleWindInto, type WindGrid } from "../catalog/wind";
import type { RasterFrame } from "../catalog/rasterFrames";
import { bindAttribs, releaseAttribs } from "./glAttribs";
import type { ZoomRange } from "../catalog/zoom";
import { zoomFade } from "./animatedRaster";

/** A box in MapLibre's 0-1 Mercator coordinates: [x0, y0, x1, y1], y down. */
export type MercBox = [number, number, number, number];

/** Screen pixels a particle moves per second for each m/s of wind. */
export const PIXELS_PER_MPS = 8;
/** Points kept per particle's trail. */
export const TRAIL = 8;
/** Seconds between trail points, so a trail shows about half a second of motion at any frame rate. */
export const TRAIL_SPACING = 0.07;

/**
 * Particles carried by the wind, in 0-1 Mercator coordinates so they stay put when the map pans and zooms. Each keeps
 * a short trail of past positions in a ring shared by all particles. A particle starts again somewhere random in view
 * when it ages out, leaves the view or the data, so the field stays evenly covered.
 */
export class WindParticles {
  /** Trail points, particle-major: (particle * TRAIL + slot) * 2. */
  hist: Float32Array;
  /** Speed in m/s at each particle's head; NaN when it has nowhere to be. */
  speed: Float32Array;
  /**
   * Colour position (0-1) at each particle's head when streaks are coloured by another layer (temperature, say); NaN
   * where that layer has no data, which draws the streak white.
   */
  tint: Float32Array;
  age: Float32Array;
  life: Float32Array;
  /** Ring slot of the newest point. The head moves every step; the ring advances every TRAIL_SPACING seconds. */
  head = 0;
  private since = 0;

  constructor(
    public count: number,
    private random: () => number = Math.random,
  ) {
    this.hist = new Float32Array(count * TRAIL * 2);
    this.speed = new Float32Array(count).fill(NaN);
    this.tint = new Float32Array(count).fill(NaN);
    this.age = new Float32Array(count);
    this.life = new Float32Array(count);
  }

  /** Change the number of particles, keeping the ones that fit. */
  resize(count: number) {
    if (count === this.count) return;
    const keep = Math.min(count, this.count);
    const hist = new Float32Array(count * TRAIL * 2);
    hist.set(this.hist.subarray(0, keep * TRAIL * 2));
    const speed = new Float32Array(count).fill(NaN);
    speed.set(this.speed.subarray(0, keep));
    const age = new Float32Array(count);
    age.set(this.age.subarray(0, keep));
    const life = new Float32Array(count);
    life.set(this.life.subarray(0, keep));
    const tint = new Float32Array(count).fill(NaN);
    tint.set(this.tint.subarray(0, keep));
    Object.assign(this, { hist, speed, tint, age, life, count });
  }

  /** Start particle `i` again at a random point in `box`, with no trail yet. */
  spawn(i: number, box: MercBox | null) {
    if (!box) {
      this.speed[i] = NaN;
      return;
    }
    const x = box[0] + this.random() * (box[2] - box[0]);
    const y = box[1] + this.random() * (box[3] - box[1]);
    for (let k = 0; k < TRAIL; k++) {
      this.hist[(i * TRAIL + k) * 2] = x;
      this.hist[(i * TRAIL + k) * 2 + 1] = y;
    }
    this.age[i] = 0;
    // Lives of 1.5 to 4 s, staggered so particles don't all restart together.
    this.life[i] = 1.5 + this.random() * 2.5;
    this.speed[i] = 0;
  }

  /** Scatter every particle at a random age, so a fresh field doesn't pulse. */
  scatter(box: MercBox | null) {
    for (let i = 0; i < this.count; i++) {
      this.spawn(i, box);
      this.age[i] = this.random() * this.life[i]!;
    }
  }

  /**
   * Move every particle on by `dt` seconds. `pxPerUnit` is screen pixels per Mercator unit (512 * 2^zoom), so motion
   * looks the same at every zoom. `sample` gives wind in m/s (east, north) or undefined where there is none.
   */
  step(dt: number, view: MercBox | null, pxPerUnit: number, sample: (x: number, y: number) => [number, number] | undefined) {
    const prev = this.head;
    this.since += dt;
    if (this.since >= TRAIL_SPACING) {
      this.since = 0;
      this.head = (this.head + 1) % TRAIL;
    }
    const k = (PIXELS_PER_MPS * dt) / pxPerUnit;
    for (let i = 0; i < this.count; i++) {
      const p = (i * TRAIL + prev) * 2;
      const q = (i * TRAIL + this.head) * 2;
      const x = this.hist[p]!;
      const y = this.hist[p + 1]!;
      this.age[i] = this.age[i]! + dt;
      const out = !view || x < view[0] || x > view[2] || y < view[1] || y > view[3];
      const wind = Number.isNaN(this.speed[i]!) || out || this.age[i]! > this.life[i]! ? undefined : sample(x, y);
      if (!wind) {
        this.spawn(i, view);
        continue;
      }
      this.hist[q] = x + wind[0] * k;
      this.hist[q + 1] = y - wind[1] * k;
      this.speed[i] = Math.hypot(wind[0], wind[1]);
    }
  }
}

/** Where `box` and `other` overlap, or null. */
export function intersect(box: MercBox, other: MercBox): MercBox | null {
  const r: MercBox = [Math.max(box[0], other[0]), Math.max(box[1], other[1]), Math.min(box[2], other[2]), Math.min(box[3], other[3])];
  return r[0] < r[2] && r[1] < r[3] ? r : null;
}

const HALF = 20037508.342789244;
/** A grid's bounds (Web Mercator metres) as a 0-1 Mercator box. */
export const gridBox = (b: [number, number, number, number]): MercBox => [
  (b[0] + HALF) / (2 * HALF),
  (HALF - b[3]) / (2 * HALF),
  (b[2] + HALF) / (2 * HALF),
  (HALF - b[1]) / (2 * HALF),
];

const FLOATS = 4;

/**
 * Trails as one triangle strip, in clip space: two vertices per trail point (x, y, alpha, level), with repeated
 * vertices between particles. Fades from tail to head; faster particles are brighter. Returns the vertex count.
 */
export function buildStrips(
  particles: WindParticles,
  matrix: ArrayLike<number>,
  viewport: [number, number],
  widthPx: number,
  speedRange: [number, number],
  out: Float32Array,
  /** Colour streaks by `particles.tint` instead of speed. */
  tinted = false,
): number {
  const m = matrix;
  const [vw, vh] = viewport;
  const sx = new Float32Array(TRAIL);
  const sy = new Float32Array(TRAIL);
  const [lo, hi] = speedRange;
  let n = 0;
  const put = (x: number, y: number, a: number, l: number) => {
    out[n * FLOATS] = x;
    out[n * FLOATS + 1] = y;
    out[n * FLOATS + 2] = a;
    out[n * FLOATS + 3] = l;
    n++;
  };
  for (let i = 0; i < particles.count; i++) {
    const speed = particles.speed[i]!;
    if (!(speed > 0)) continue;
    let ok = true;
    for (let k = 0; k < TRAIL; k++) {
      const slot = (particles.head + 1 + k) % TRAIL;
      const x = particles.hist[(i * TRAIL + slot) * 2]!;
      const y = particles.hist[(i * TRAIL + slot) * 2 + 1]!;
      const w = m[3]! * x + m[7]! * y + m[15]!;
      if (w <= 0) {
        ok = false;
        break;
      }
      // Pixels from the centre of the screen.
      sx[k] = (((m[0]! * x + m[4]! * y + m[12]!) / w) * vw) / 2;
      sy[k] = (((m[1]! * x + m[5]! * y + m[13]!) / w) * vh) / 2;
    }
    if (!ok || (sx[0] === sx[TRAIL - 1] && sy[0] === sy[TRAIL - 1])) continue;
    const speedLevel = Math.max(0, Math.min(1, (speed - lo) / (hi - lo || 1)));
    // A tinted streak's level is its colour; -1 tells the shader "no value here", drawn white.
    const level = tinted ? (Number.isNaN(particles.tint[i]!) ? -1 : particles.tint[i]!) : speedLevel;
    const bright = 0.5 + 0.5 * Math.min(1, speedLevel * 1.6);
    const start = n;
    for (let k = 0; k < TRAIL; k++) {
      const a = Math.max(0, k - 1);
      const b = Math.min(TRAIL - 1, k + 1);
      let dx = sx[b]! - sx[a]!;
      let dy = sy[b]! - sy[a]!;
      const len = Math.hypot(dx, dy);
      if (len > 0) {
        dx /= len;
        dy /= len;
      }
      // Half the width each side, as clip-space offsets.
      const ox = ((-dy * widthPx) / vw) * 1;
      const oy = ((dx * widthPx) / vh) * 1;
      const cx = (sx[k]! * 2) / vw;
      const cy = (sy[k]! * 2) / vh;
      const alpha = (k / (TRAIL - 1)) * bright;
      if (k === 0 && start > 0) put(cx + ox, cy + oy, 0, level);
      put(cx + ox, cy + oy, alpha, level);
      put(cx - ox, cy - oy, alpha, level);
      if (k === TRAIL - 1) put(cx - ox, cy - oy, 0, level);
    }
  }
  return n;
}

/** Most vertices one particle can take in `buildStrips`. */
export const VERTS_PER_PARTICLE = TRAIL * 2 + 2;

const VERTEX = `
attribute vec2 a_pos;
attribute float a_alpha;
attribute float a_level;
uniform vec2 u_offset;
varying float v_alpha;
varying float v_level;
void main() {
  v_alpha = a_alpha;
  v_level = a_level;
  gl_Position = vec4(a_pos + u_offset, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D u_ramp;
uniform float u_white;
uniform float u_shadow;
uniform float u_opacity;
varying float v_alpha;
varying float v_level;
void main() {
  vec3 ramp = texture2D(u_ramp, vec2(clamp(v_level, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)).rgb;
  float white = v_level < -0.5 ? 1.0 : u_white;
  vec3 color = mix(mix(ramp, vec3(1.0), white), vec3(0.08, 0.1, 0.14), u_shadow);
  float a = v_alpha * u_opacity;
  gl_FragColor = vec4(color * a, a);
}`;

export interface WindParticlesOptions {
  /** 256 RGBA pixels: the streak colours (by speed, or by the tint layer). */
  ramp: Uint8Array;
  /** White streaks (over a coloured field, or alone as an overlay), or coloured ones. */
  white: boolean;
  /** Colour streaks by the value of a tint frame (another layer, such as temperature) where each one is. */
  tinted?: boolean;
  /** Speeds (m/s) at the ends of the ramp, for colour and brightness. */
  speedRange: [number, number];
}

const coarse = () => matches("(pointer: coarse)");

/**
 * A MapLibre custom layer that draws wind as flowing streaks: particles carried by u and v (blended between time
 * steps), drawn as fading trails. Phones get fewer particles and 30 frames a second; with reduced motion the streaks
 * are drawn once and stay still.
 */
export class WindParticlesGL implements CustomLayerInterface {
  readonly type = "custom" as const;
  readonly renderingMode = "2d" as const;
  readonly id: string;
  opacity = 1;
  range: ZoomRange = {};
  /** Decoded steps kept in memory. */
  maxFrames = coarse() ? 8 : 24;
  /** Square CSS pixels of map per particle, and the most particles. */
  density = coarse() ? 900 : 450;
  maxParticles = coarse() ? 1200 : 3500;
  /** Streak width in CSS pixels. */
  width = 2.2;

  private map: MapLibreMap | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private rampTex: WebGLTexture | null = null;
  private vertices = new Float32Array(0);
  private frames = new Map<string, { grid: WindGrid; tint?: RasterFrame; used: number }>();
  private rampDirty = false;
  private from: string | null = null;
  private to: string | null = null;
  private start = 0;
  private duration = 0;
  private linear = false;
  private particles = new WindParticles(0);
  private last = 0;
  private scheduled: ReturnType<typeof setTimeout> | null = null;
  private stillView = "";
  private options: WindParticlesOptions;
  private scratchA: [number, number] = [0, 0];
  private scratchB: [number, number] = [0, 0];

  constructor(id: string, options: WindParticlesOptions) {
    this.id = id;
    this.options = options;
  }

  addFrame(key: string, grid: WindGrid, tint?: RasterFrame) {
    this.frames.set(key, { grid, tint, used: performance.now() });
    if (this.frames.size > this.maxFrames) {
      const old = [...this.frames.entries()].filter(([k]) => k !== this.from && k !== this.to && k !== key).sort((a, b) => a[1].used - b[1].used);
      for (const [k] of old.slice(0, this.frames.size - this.maxFrames)) this.frames.delete(k);
    }
  }

  hasFrame(key: string) {
    return this.frames.has(key);
  }

  /** Follow `key`'s wind, blending from the current step over `duration` ms. */
  show(key: string, duration: number, linear: boolean) {
    if (key === this.to) return;
    this.from = this.to && this.progress() >= 0.5 ? this.to : (this.from ?? this.to);
    this.to = key;
    this.start = performance.now();
    this.duration = this.from ? duration : 0;
    this.linear = linear;
    this.stillView = "";
    const used = this.frames.get(key);
    if (used) used.used = performance.now();
    this.map?.triggerRepaint();
  }

  setOpacity(opacity: number) {
    this.opacity = opacity;
    this.map?.triggerRepaint();
  }

  /** Recolour the streaks: a new ramp, white or coloured, by speed or by the tint frames. Nothing is decoded again. */
  setColors(options: Partial<WindParticlesOptions>) {
    if (options.ramp && options.ramp !== this.options.ramp) this.rampDirty = true;
    this.options = { ...this.options, ...options };
    this.stillView = "";
    this.map?.triggerRepaint();
  }

  private progress() {
    if (!this.duration) return 1;
    return Math.max(0, Math.min(1, (performance.now() - this.start) / this.duration));
  }

  private onLost = () => {
    this.program = null;
    this.buffer = null;
    this.rampTex = null;
  };
  private onRestored = () => this.map?.triggerRepaint();

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    map.on("webglcontextlost", this.onLost);
    map.on("webglcontextrestored", this.onRestored);
    this.init(gl);
  }

  private init(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.gl = gl;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader failed");
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    this.program = program;
    this.buffer = gl.createBuffer();
    this.rampTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.rampTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.options.ramp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  onRemove(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    map.off("webglcontextlost", this.onLost);
    map.off("webglcontextrestored", this.onRestored);
    if (this.scheduled) clearTimeout(this.scheduled);
    this.scheduled = null;
    if (this.rampTex) gl.deleteTexture(this.rampTex);
    if (this.buffer) gl.deleteBuffer(this.buffer);
    if (this.program) gl.deleteProgram(this.program);
    this.frames.clear();
    this.map = null;
    this.gl = null;
  }

  /** The visible map as a 0-1 Mercator box. */
  private view(map: MapLibreMap): MercBox {
    const b = map.getBounds();
    const mx = (lng: number) => (lng + 180) / 360;
    const my = (lat: number) => {
      const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
      return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
    };
    return [mx(b.getWest()), my(b.getNorth()), mx(b.getEast()), my(b.getSouth())];
  }

  private next() {
    if (!this.map) return;
    if (!coarse()) {
      this.map.triggerRepaint();
      return;
    }
    // Phones: 30 frames a second is smooth enough and saves battery.
    if (this.scheduled) return;
    this.scheduled = setTimeout(() => {
      this.scheduled = null;
      this.map?.triggerRepaint();
    }, 33);
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, options: CustomRenderMethodInput) {
    const map = this.map;
    if (!map || !this.to) return;
    if (!this.program || gl !== this.gl) {
      if (gl.isContextLost()) return;
      this.init(gl);
    }
    if (this.rampDirty && this.rampTex) {
      gl.bindTexture(gl.TEXTURE_2D, this.rampTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.options.ramp);
      this.rampDirty = false;
    }
    const fade = zoomFade(map.getZoom(), this.range) * this.opacity;
    const current = this.frames.get(this.to);
    const b = current?.grid;
    if (fade <= 0 || !b) {
      this.last = 0;
      return;
    }
    const a = (this.from && this.frames.get(this.from)?.grid) || b;
    const p = this.progress();
    const mix = this.linear ? p : p * p * (3 - 2 * p);
    // One pair of scratch arrays for every particle: step() reads the result at once, so nothing is allocated per frame.
    const wa = this.scratchA;
    const wb = this.scratchB;
    const sample = (x: number, y: number): [number, number] | undefined => {
      const hasB = sampleWindInto(b, x, y, wb);
      if (a === b || mix >= 1) return hasB ? wb : undefined;
      const hasA = sampleWindInto(a, x, y, wa);
      if (!hasA || !hasB) return hasA ? wa : hasB ? wb : undefined;
      wb[0] = wa[0] + (wb[0] - wa[0]) * mix;
      wb[1] = wa[1] + (wb[1] - wa[1]) * mix;
      return wb;
    };

    const canvas = map.getCanvas();
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    const count = Math.min(this.maxParticles, Math.round((cssW * cssH) / this.density));
    const box = intersect(this.view(map), gridBox(b.bounds));
    const pxPerUnit = 512 * 2 ** map.getZoom();
    const still = prefersReducedMotion();
    const now = performance.now();
    if (this.particles.count !== count) {
      this.particles.resize(count);
      this.particles.scatter(box);
      this.stillView = "";
    }
    if (still) {
      // Draw the streaks once for this view and step, then hold them.
      const key = `${box?.join(",")}|${this.to}|${count}`;
      if (key !== this.stillView) {
        this.stillView = key;
        this.particles.scatter(box);
        this.particles.age.fill(0);
        for (let k = 0; k < TRAIL; k++) this.particles.step(TRAIL_SPACING, box, pxPerUnit, sample);
      }
    } else {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
      this.particles.step(dt, box, pxPerUnit, sample);
    }
    this.last = now;
    const tinted = !!this.options.tinted && !this.options.white;
    if (tinted) {
      const tint = current?.tint;
      const { hist, head, count } = this.particles;
      for (let i = 0; i < count; i++) {
        const q = (i * TRAIL + head) * 2;
        this.particles.tint[i] = tint ? sampleLevel(tint, hist[q]!, hist[q + 1]!) : NaN;
      }
    }

    const need = this.particles.count * VERTS_PER_PARTICLE * FLOATS;
    if (this.vertices.length < need) this.vertices = new Float32Array(need);
    const viewport: [number, number] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const dpr = gl.drawingBufferWidth / (cssW || 1);
    const toMps = b.toMps || 1;
    const speedRange: [number, number] = [this.options.speedRange[0] * toMps, this.options.speedRange[1] * toMps];
    const verts = buildStrips(this.particles, options.defaultProjectionData.mainMatrix, viewport, this.width * dpr, speedRange, this.vertices, tinted);

    if (verts > 0) {
      const program = this.program!;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.vertices.subarray(0, verts * FLOATS), gl.STREAM_DRAW);
      const locs = bindAttribs(gl, program, FLOATS, [
        { name: "a_pos", size: 2, offset: 0 },
        { name: "a_alpha", size: 1, offset: 2 },
        { name: "a_level", size: 1, offset: 3 },
      ]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rampTex);
      gl.uniform1i(gl.getUniformLocation(program, "u_ramp"), 0);
      gl.uniform1f(gl.getUniformLocation(program, "u_white"), this.options.white ? 1 : 0);
      // The strips are already in screen space: MapLibre's depth and stencil state would hide them.
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const offset = gl.getUniformLocation(program, "u_offset");
      const shadow = gl.getUniformLocation(program, "u_shadow");
      const alpha = gl.getUniformLocation(program, "u_opacity");
      // A soft dark shadow one pixel down-right keeps white streaks readable over pale colours.
      gl.uniform2f(offset, (2 * dpr) / viewport[0], (-2 * dpr) / viewport[1]);
      gl.uniform1f(shadow, 1);
      gl.uniform1f(alpha, fade * 0.55);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, verts);
      gl.uniform2f(offset, 0, 0);
      gl.uniform1f(shadow, 0);
      gl.uniform1f(alpha, fade);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, verts);
      releaseAttribs(gl, locs);
    }
    if (!still || p < 1) this.next();
  }
}
