type GL = WebGLRenderingContext | WebGL2RenderingContext;

export interface AttribSpec {
  name: string;
  size: number;
  /** Offset in floats from the start of a vertex. */
  offset: number;
}

const maxAttribs = new WeakMap<GL, number>();

/**
 * Points a custom layer's attributes at the bound ARRAY_BUFFER and leaves every other attribute array disabled.
 *
 * Custom layers share one vertex-array state with each other. A slot another layer left enabled, whose buffer it has
 * since deleted, makes every later drawArrays fail with "no buffer is bound to enabled attribute" (v0.9.0: switching the
 * wind layer off blanked the temperature layer). An instancing divisor left on a slot breaks per-vertex values too.
 */
export function bindAttribs(gl: GL, program: WebGLProgram, strideFloats: number, specs: AttribSpec[]): number[] {
  const locs: number[] = [];
  for (const s of specs) {
    const loc = gl.getAttribLocation(program, s.name);
    if (loc < 0) continue;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, s.size, gl.FLOAT, false, strideFloats * 4, s.offset * 4);
    setDivisor(gl, loc, 0);
    locs.push(loc);
  }
  let max = maxAttribs.get(gl);
  if (max === undefined) {
    max = Math.min(32, gl.getParameter(gl.MAX_VERTEX_ATTRIBS) as number);
    maxAttribs.set(gl, max);
  }
  for (let i = 0; i < max; i++) {
    if (!locs.includes(i) && gl.getVertexAttrib(i, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) gl.disableVertexAttribArray(i);
  }
  return locs;
}

/** Disables the arrays bindAttribs enabled, so the next layer starts clean. */
export function releaseAttribs(gl: GL, locs: number[]) {
  for (const loc of locs) gl.disableVertexAttribArray(loc);
}

function setDivisor(gl: GL, loc: number, divisor: number) {
  if ("vertexAttribDivisor" in gl) gl.vertexAttribDivisor(loc, divisor);
  else gl.getExtension("ANGLE_instanced_arrays")?.vertexAttribDivisorANGLE(loc, divisor);
}
