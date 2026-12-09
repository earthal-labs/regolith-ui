import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";
import { matches } from "../ui/media";
import type { RasterFrame } from "../catalog/rasterFrames";
import type { ZoomRange } from "../catalog/zoom";

const VERTEX = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform mat4 u_matrix;
varying vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_matrix * vec4(a_pos, 0.0, 1.0);
}`;

// Blends two frames by value (not colour), weighted by coverage, then looks the value up on the ramp.
const FRAGMENT = `
precision mediump float;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform sampler2D u_ramp;
uniform float u_mix;
uniform float u_opacity;
varying vec2 v_uv;
void main() {
  vec4 a = texture2D(u_a, v_uv);
  vec4 b = texture2D(u_b, v_uv);
  float wa = a.a * (1.0 - u_mix);
  float wb = b.a * u_mix;
  float w = wa + wb;
  if (w <= 0.0) discard;
  float la = a.a > 0.0 ? a.r / a.a : 0.0;
  float lb = b.a > 0.0 ? b.r / b.a : 0.0;
  float level = (la * wa + lb * wb) / w;
  vec4 color = texture2D(u_ramp, vec2(level * (255.0 / 256.0) + 0.5 / 256.0, 0.5));
  float alpha = smoothstep(0.0, 1.0, mix(a.a, b.a, u_mix)) * u_opacity;
  gl_FragColor = vec4(color.rgb * alpha, alpha);
}`;

const HALF = 20037508.342789244;
const toMercX = (x: number) => (x + HALF) / (2 * HALF);
const toMercY = (y: number) => (HALF - y) / (2 * HALF);

/** Zooms over which the layer fades out below its `max` (and in above its `min`). */
const ZOOM_FADE = 0.8;

/** 1 inside the zoom range, easing to 0 over ZOOM_FADE below `max` and above `min`. */
export function zoomFade(zoom: number, range: ZoomRange): number {
  let f = 1;
  if (range.max !== undefined) f = Math.min(f, (range.max - zoom) / ZOOM_FADE);
  if (range.min !== undefined) f = Math.min(f, (zoom - range.min) / ZOOM_FADE + 1);
  return Math.max(0, Math.min(1, f));
}

function defaultMaxFrames(): number {
  const phone = matches("(pointer: coarse)");
  return phone ? 16 : 40;
}

/** Frame pixels kept, the frame limit's worth at NOAA's 960 x 540 national grid: finer grids keep fewer frames. */
function defaultPixelBudget(): number {
  return defaultMaxFrames() * 960 * 540;
}

/** A frame this fraction of the needed width still looks sharp: linear filtering hides the rest. */
export const DETAIL_SLACK = 0.8;

/** Frames kept however large they are: the two on screen and the next two. */
export const MIN_FRAMES = 4;

const smooth = (t: number) => t * t * (3 - 2 * t);

interface Tex {
  texture: WebGLTexture;
  used: number;
}

/**
 * A MapLibre custom layer that draws a series of decoded raster frames on one quad and blends between them on the
 * GPU: linear blending while playing (so motion is continuous between steps), an eased cross-fade on a jump.
 */
export class AnimatedRasterGL implements CustomLayerInterface {
  readonly type = "custom" as const;
  readonly renderingMode = "2d" as const;
  readonly id: string;
  opacity = 1;
  range: ZoomRange = {};
  /**
   * Most decoded frames kept in memory, and on the GPU. A national frame can be several MB, so phones keep fewer:
   * holding every step of a week of hours once crashed mobile browsers while scrubbing.
   */
  maxFrames = defaultMaxFrames();
  /** Most frame pixels kept, so a 2400 px grid (Earth-2) keeps fewer frames than a 960 px one. */
  pixelBudget = defaultPixelBudget();
  private framePixels = 0;

  private map: MapLibreMap | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private rampTex: WebGLTexture | null = null;
  private rampData: Uint8Array;
  private rampDirty = true;
  private frames = new Map<string, RasterFrame & { used?: number }>();
  private textures = new Map<string, Tex>();
  private bounds: RasterFrame["bounds"] | null = null;
  private from: string | null = null;
  private to: string | null = null;
  private start = 0;
  private duration = 0;
  private linear = false;

  constructor(id: string, ramp: Uint8Array) {
    this.id = id;
    this.rampData = ramp;
  }

  setRamp(ramp: Uint8Array) {
    this.rampData = ramp;
    this.rampDirty = true;
    this.map?.triggerRepaint();
  }

  /** Hand the layer a decoded frame under a key (its time). */
  addFrame(key: string, frame: RasterFrame) {
    this.frames.set(key, { ...frame, used: performance.now() });
    this.bounds ??= frame.bounds;
    this.framePixels = Math.max(this.framePixels, frame.width * frame.height);
    // Forget the least recently shown frames past the limit (never the two on screen); they decode again if needed.
    const cap = this.capacity();
    if (this.frames.size > cap) {
      const old = [...this.frames.entries()].filter(([k]) => k !== this.from && k !== this.to && k !== key).sort((a, b) => (a[1].used ?? 0) - (b[1].used ?? 0));
      for (const [k] of old.slice(0, this.frames.size - cap)) this.drop(k);
    }
  }

  /** How many frames fit: `maxFrames`, fewer for large frames (`pixelBudget`), but at least `MIN_FRAMES` (or `maxFrames` if less). */
  capacity(): number {
    if (!this.framePixels) return this.maxFrames;
    return Math.min(this.maxFrames, Math.max(MIN_FRAMES, Math.floor(this.pixelBudget / this.framePixels)));
  }

  private drop(key: string) {
    this.frames.delete(key);
    const tex = this.textures.get(key);
    if (tex) this.gl?.deleteTexture(tex.texture);
    this.textures.delete(key);
  }

  /**
   * Pixels across the screen needs (the grid's on-screen width in device pixels). A frame read from a smaller overview
   * no longer counts as loaded once you zoom in past it, so the player reads it again in full.
   */
  detail = 0;

  hasFrame(key: string) {
    const f = this.frames.get(key);
    if (!f) return false;
    return !f.fullWidth || f.width >= this.detail * DETAIL_SLACK;
  }

  /** Show `key`, blending from what's on screen over `duration` ms: linearly (playing) or eased (a jump). */
  show(key: string, duration: number, linear: boolean) {
    if (key === this.to) return;
    // Mid-blend, start from whichever frame dominates the picture now.
    this.from = this.to && this.progress() >= 0.5 ? this.to : (this.from ?? this.to);
    this.to = key;
    this.start = performance.now();
    this.duration = this.from ? duration : 0;
    this.linear = linear;
    this.map?.triggerRepaint();
  }

  setOpacity(opacity: number) {
    this.opacity = opacity;
    this.map?.triggerRepaint();
  }

  /** Forget decoded frames that aren't in `keep` (e.g. after the items change). */
  retain(keep: Set<string>) {
    for (const key of [...this.frames.keys()]) if (!keep.has(key)) this.drop(key);
  }

  // A lost WebGL context (phones do this under memory pressure) invalidates every GL object. Forget them; the next
  // render on the restored context builds them again from the frames still held in memory.
  private onLost = () => {
    this.program = null;
    this.buffer = null;
    this.rampTex = null;
    this.rampDirty = true;
    this.textures.clear();
  };
  private onRestored = () => this.map?.triggerRepaint();

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.gl = gl;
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
  }

  onRemove(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    map.off("webglcontextlost", this.onLost);
    map.off("webglcontextrestored", this.onRestored);
    for (const tex of this.textures.values()) gl.deleteTexture(tex.texture);
    this.textures.clear();
    if (this.rampTex) gl.deleteTexture(this.rampTex);
    if (this.buffer) gl.deleteBuffer(this.buffer);
    if (this.program) gl.deleteProgram(this.program);
    this.map = null;
    this.gl = null;
  }

  private progress() {
    if (!this.duration) return 1;
    return Math.max(0, Math.min(1, (performance.now() - this.start) / this.duration));
  }

  private texture(gl: WebGLRenderingContext | WebGL2RenderingContext, key: string): WebGLTexture | null {
    const cached = this.textures.get(key);
    if (cached) {
      cached.used = performance.now();
      return cached.texture;
    }
    const frame = this.frames.get(key);
    if (!frame) return null;
    frame.used = performance.now();
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, frame.width, frame.height, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, frame.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(key, { texture, used: performance.now() });
    // Evict the least recently used textures past the limit (never the two on screen).
    const cap = this.capacity();
    if (this.textures.size > cap) {
      const old = [...this.textures.entries()].filter(([k]) => k !== this.from && k !== this.to).sort((a, b) => a[1].used - b[1].used);
      for (const [k, t] of old.slice(0, this.textures.size - cap)) {
        gl.deleteTexture(t.texture);
        this.textures.delete(k);
      }
    }
    return texture;
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, options: CustomRenderMethodInput) {
    if (!this.to || !this.bounds || !this.map) return;
    if (!this.program || gl !== this.gl) {
      if (gl.isContextLost()) return;
      this.textures.clear();
      this.rampTex = null;
      this.init(gl);
    }
    const fade = zoomFade(this.map.getZoom(), this.range) * this.opacity;
    if (fade <= 0) return;
    const b = this.texture(gl, this.to);
    if (!b) return;
    const a = (this.from && this.texture(gl, this.from)) || b;
    const p = this.progress();
    const mix = this.linear ? p : smooth(p);

    if (this.rampDirty || !this.rampTex) {
      this.rampTex ??= gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.rampTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.rampData);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.rampDirty = false;
    }

    const [w, s, e, n] = this.bounds;
    const x0 = toMercX(w);
    const x1 = toMercX(e);
    const y0 = toMercY(n);
    const y1 = toMercY(s);
    const program = this.program;
    if (!program) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    // x, y, u, v for a triangle strip; the image's first row is its north edge.
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, y0, 0, 0, x1, y0, 1, 0, x0, y1, 0, 1, x1, y1, 1, 1]), gl.DYNAMIC_DRAW);
    const pos = gl.getAttribLocation(program, "a_pos");
    const uv = gl.getAttribLocation(program, "a_uv");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "u_matrix"), false, options.defaultProjectionData.mainMatrix as Float32Array);
    gl.uniform1f(gl.getUniformLocation(program, "u_mix"), a === b ? 1 : mix);
    gl.uniform1f(gl.getUniformLocation(program, "u_opacity"), fade);
    const bind = (unit: number, tex: WebGLTexture, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    };
    bind(0, a, "u_a");
    bind(1, b, "u_b");
    bind(2, this.rampTex!, "u_ramp");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (p < 1) this.map.triggerRepaint();
  }
}
