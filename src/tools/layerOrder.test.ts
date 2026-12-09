import { describe, expect, it } from "vitest";
import { drawOrderFor, moveTo, reconcileOrder } from "./layerOrder";

describe("Layers panel order", () => {
  it("keeps a layer's place when it is switched off and on", () => {
    let order = reconcileOrder([], ["a", "b"], ["c"]);
    expect(order).toEqual(["a", "b", "c"]);
    // b switched off: still second.
    order = reconcileOrder(order, ["a"], ["b", "c"]);
    expect(order).toEqual(["a", "b", "c"]);
    // c switched on, drawn where its row is: below a.
    expect(drawOrderFor(order, new Set(["a", "c"]))).toEqual(["c", "a"]);
    order = reconcileOrder(order, ["a", "c"], ["b"]);
    expect(order).toEqual(["a", "b", "c"]);
  });

  it("follows a reorder made elsewhere, and puts a layer added elsewhere above the one it is drawn above", () => {
    expect(reconcileOrder(["a", "x", "b"], ["b", "a"], ["x"])).toEqual(["b", "x", "a"]);
    expect(reconcileOrder(["a", "x", "b"], ["n", "a", "b"], ["x"])).toEqual(["n", "a", "x", "b"]);
    expect(reconcileOrder(["a", "x", "b"], ["a", "n", "b"], ["x"])).toEqual(["a", "n", "x", "b"]);
    // Gone from both lists: dropped.
    expect(reconcileOrder(["a", "gone"], ["a"], [])).toEqual(["a"]);
  });

  it("moves a row", () => {
    expect(moveTo(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
    expect(moveTo(["a", "b", "c"], "a", 9)).toEqual(["b", "c", "a"]);
  });
});
