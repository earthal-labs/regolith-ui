// @vitest-environment node
import { describe, expect, it } from "vitest";
import { couldHold, orderRows, rankValues, searchText } from "./tableOrder";

/** The in-memory table's comparison, which a ranked column has to agree with. */
function tableSort(values: unknown[], dir: 1 | -1): number[] {
  return values
    .map((_, i) => i)
    .sort((a, b) => {
      const x = values[a];
      const y = values[b];
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * dir;
    });
}

describe("rankValues and orderRows", () => {
  it("orders numbers by size, with ties in file order and blanks last both ways", async () => {
    const values = [3, null, 1.5, 3, undefined, -2, 1.5, 0];
    const ranks = await rankValues(values);
    expect(ranks.distinct).toBe(4);
    expect(Array.from(orderRows(values.length, null, { ranks, dir: 1 })!)).toEqual([5, 7, 2, 6, 0, 3, 1, 4]);
    expect(Array.from(orderRows(values.length, null, { ranks, dir: -1 })!)).toEqual([0, 3, 2, 6, 7, 5, 1, 4]);
    expect(Array.from(orderRows(values.length, null, { ranks, dir: 1 })!)).toEqual(tableSort(values, 1));
    expect(Array.from(orderRows(values.length, null, { ranks, dir: -1 })!)).toEqual(tableSort(values, -1));
  });

  it("orders text in the reader's alphabet, not by character code", async () => {
    const values = ["banana", "Apple", "éclair", "apple", null, "Zebra", "banana", "10", "9"];
    const ranks = await rankValues(values);
    expect(Array.from(orderRows(values.length, null, { ranks, dir: 1 })!)).toEqual(tableSort(values, 1));
    expect(Array.from(orderRows(values.length, null, { ranks, dir: -1 })!)).toEqual(tableSort(values, -1));
    // By character code "Zebra" would come before "apple".
    const asc = Array.from(orderRows(values.length, null, { ranks, dir: 1 })!).map((i) => values[i]);
    expect(asc.indexOf("apple")).toBeLessThan(asc.indexOf("Zebra"));
  });

  it("keeps only the rows a search matched, and leaves file order alone without a sort", async () => {
    const values = [5, 4, 3, 2, 1, 0];
    const ranks = await rankValues(values);
    const matches = Uint32Array.from([1, 2, 5]);
    expect(Array.from(orderRows(6, matches, { ranks, dir: 1 })!)).toEqual([5, 2, 1]);
    expect(orderRows(6, matches, null)).toBe(matches);
    expect(orderRows(6, null, null)).toBeNull();
    expect(Array.from(orderRows(6, new Uint32Array(0), { ranks, dir: -1 })!)).toEqual([]);
  });

  it("sorts a long column the same as the in-memory table, and stops when told to", async () => {
    let seed = 7;
    const next = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0);
    const numbers = Array.from({ length: 50_000 }, () => (next() % 7 === 0 ? null : (next() % 20_000) / 8));
    expect(Array.from(orderRows(numbers.length, null, { ranks: await rankValues(numbers), dir: -1 })!)).toEqual(tableSort(numbers, -1));
    const words = Array.from({ length: 20_000 }, () => `lot ${next() % 15_000}`);
    expect(Array.from(orderRows(words.length, null, { ranks: await rankValues(words), dir: 1 })!)).toEqual(tableSort(words, 1));

    const control = new AbortController();
    control.abort();
    const long = Array.from({ length: 400_000 }, () => `parcel ${next()}`);
    await expect(rankValues(long, control.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("an empty or all-blank column sorts to file order", async () => {
    expect(await rankValues([])).toEqual({ ranks: new Uint32Array(0), distinct: 0 });
    const ranks = await rankValues([null, undefined, NaN]);
    expect(Array.from(orderRows(3, null, { ranks, dir: -1 })!)).toEqual([0, 1, 2]);
  });
});

describe("what a search reads", () => {
  it("reads a value as the table shows it before formatting", () => {
    expect(searchText("Rose Garden")).toBe("rose garden");
    expect(searchText(12.5)).toBe("12.5");
    expect(searchText(12n)).toBe("12");
    expect(searchText(true)).toBe("true");
    expect(searchText(new Date(Date.UTC(2026, 0, 5)))).toBe("2026-01-05t00:00:00.000z");
    expect(searchText(new Date(NaN))).toBe("");
    expect(searchText({ xmin: 1 })).toBe("");
    expect(searchText(null)).toBe("");
  });

  it("skips a column that could never hold the text", () => {
    expect(couldHold("number", "rose")).toBe(false);
    expect(couldHold("number", "12.5")).toBe(true);
    expect(couldHold("number", "1e+21")).toBe(true);
    expect(couldHold("number", "nan")).toBe(true);
    expect(couldHold("number", "inf")).toBe(true);
    expect(couldHold("time", "2026-01")).toBe(true);
    expect(couldHold("time", "05t00:00")).toBe(true);
    expect(couldHold("time", "march")).toBe(false);
    expect(couldHold("boolean", "tru")).toBe(true);
    expect(couldHold("boolean", "yes")).toBe(false);
    expect(couldHold("text", "anything at all")).toBe(true);
  });
});
