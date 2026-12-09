import { describe, expect, it } from "vitest";
import { bindAttribs, releaseAttribs } from "./glAttribs";

/** Just enough of WebGL2 to track which attribute arrays are enabled. */
function fakeGL() {
  const enabled = new Set<number>();
  const divisors = new Map<number, number>();
  const gl = {
    FLOAT: 0x1406,
    MAX_VERTEX_ATTRIBS: 0x8869,
    VERTEX_ATTRIB_ARRAY_ENABLED: 0x8622,
    getParameter: () => 16,
    getAttribLocation: (_p: unknown, name: string) => ({ a_pos: 0, a_uv: 1 })[name] ?? -1,
    enableVertexAttribArray: (i: number) => enabled.add(i),
    disableVertexAttribArray: (i: number) => enabled.delete(i),
    vertexAttribPointer: () => {},
    vertexAttribDivisor: (i: number, d: number) => divisors.set(i, d),
    getVertexAttrib: (i: number) => enabled.has(i),
  };
  return { gl: gl as unknown as WebGL2RenderingContext, enabled, divisors };
}

describe("bindAttribs", () => {
  it("disables arrays another layer left enabled, and resets divisors", () => {
    const { gl, enabled, divisors } = fakeGL();
    // The wind layer's third attribute, whose buffer it then deleted: v0.9.0 blanked the temperature layer on it.
    enabled.add(2);
    divisors.set(0, 1);
    const locs = bindAttribs(gl, {} as WebGLProgram, 4, [
      { name: "a_pos", size: 2, offset: 0 },
      { name: "a_uv", size: 2, offset: 2 },
    ]);
    expect(locs).toEqual([0, 1]);
    expect([...enabled].sort()).toEqual([0, 1]);
    expect(divisors.get(0)).toBe(0);
    releaseAttribs(gl, locs);
    expect(enabled.size).toBe(0);
  });
});
