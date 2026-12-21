import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { parquetWriteBuffer } from "hyparquet-writer";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { AttributeTable } from "./AttributeTable";

// The fixture catalog says this collection's GeoParquet file is 1.2 MB: with a lower `maxBytes` the table reads it in
// parts. The file served for it is written here, ten row groups of 30 rows.
const ID = "boundaries/boston-open-space";
const N = 300;
const DISTRICTS = ["Central", "Dorchester", "Roxbury"];
const acres = (i: number) => (i * 71) % 293;
const name = (i: number) => (i % 50 === 7 ? `Rose Garden ${i}` : `Park ${i}`);
const ROWS = Array.from({ length: N }, (_, i) => i);
let seed = 1;
// Text is handed over as bytes: under jsdom the writer's own encoder returns arrays from another realm, which it refuses.
const utf8 = (text: string) => Uint8Array.from(Buffer.from(text));
const file = parquetWriteBuffer({
  columnData: [
    { name: "SITE_NAME", data: ROWS.map((i) => utf8(name(i))) },
    { name: "DISTRICT", data: ROWS.map((i) => utf8(DISTRICTS[i % 3]!)) },
    { name: "ACRES", data: ROWS.map(acres) },
    { name: "bbox", data: ROWS.map((i) => ({ xmin: -71 - i / 1000, ymin: 42, xmax: -70.9 - i / 1000, ymax: 42.1 })) },
    { name: "geom", data: ROWS.map(() => new Uint8Array(3000).map(() => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24)) },
  ],
  schema: [
    { name: "root", num_children: 5 },
    { name: "SITE_NAME", type: "BYTE_ARRAY", converted_type: "UTF8", repetition_type: "OPTIONAL" },
    { name: "DISTRICT", type: "BYTE_ARRAY", converted_type: "UTF8", repetition_type: "OPTIONAL" },
    { name: "ACRES", type: "DOUBLE", repetition_type: "OPTIONAL" },
    { name: "bbox", num_children: 4, repetition_type: "OPTIONAL" },
    { name: "xmin", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "ymin", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "xmax", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "ymax", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "geom", type: "BYTE_ARRAY", repetition_type: "OPTIONAL" },
  ],
  rowGroupSize: 30,
  kvMetadata: [{ key: "geo", value: JSON.stringify({ version: "1.1.0", primary_column: "geom", columns: { geom: { encoding: "WKB" } } }) }],
});

/** The file's host: byte ranges only, every byte counted, and a gate to hold the answers back. */
const host = { bytes: 0, hold: null as Promise<void> | null };
beforeEach(() => {
  host.bytes = 0;
  host.hold = null;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": String(file.byteLength) } });
    const [a, b] = new Headers(init?.headers).get("range")!.replace("bytes=", "").split("-").map(Number);
    // A held answer is dropped when the page stops waiting for it, as a real request would be.
    if (host.hold) await Promise.race([host.hold, new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))]);
    init?.signal?.throwIfAborted();
    const part = file.slice(a!, b! + 1);
    host.bytes += part.byteLength;
    return new Response(part, { status: 206 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

let ctx: PortolanContextValue;
function Probe() {
  const value = usePortolan();
  useEffect(() => {
    ctx = value;
  });
  return null;
}
// Each test reads the catalog from its own address: opened files are kept by URL, and so is what was read of them.
let run = 0;
function wrap(children: ReactNode) {
  const base = BASE.replace("fixtures.test/", `fixtures.test/run-${run++}/`);
  return (
    <PortolanProvider catalogUrl={`${base}catalog.json`} fetch={(input) => fixtureFetch(String(input).replace(base, BASE))}>
      {children}
      <Probe />
    </PortolanProvider>
  );
}

const COLUMNS = ["SITE_NAME", "DISTRICT", "ACRES"];
/** The first column of every row on the page. */
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[1]!.textContent);
/** The line beside the search box that says which rows are shown (a notice is a status too). */
const status = () => document.querySelector(".rgl-attrtable__toolbar [role=status]")?.textContent;
const box = () => screen.getByRole("searchbox", { name: "Search rows" }) as HTMLInputElement;
const header = (column: string) => screen.getByRole("columnheader", { name: column });
const sortBy = (column: string) => fireEvent.click(within(header(column)).getByRole("button"));
const byAcres = [...ROWS].sort((a, b) => acres(a) - acres(b) || a - b);
const byAcresDown = [...ROWS].sort((a, b) => acres(b) - acres(a) || a - b);
const table = (props: Partial<Parameters<typeof AttributeTable>[0]> = {}) =>
  render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} {...props} />));

describe("AttributeTable on a file too large to read whole", () => {
  it("pages through the rows in file order, with the search box and sortable headers of a small table", async () => {
    table();
    await waitFor(() => expect(names()).toEqual(["Park 0", "Park 1", "Park 2", "Park 3", "Park 4"]));
    expect(status()).toBe("Rows 1–5 of 300");
    expect(box().value).toBe("");
    expect(within(header("ACRES")).getByRole("button")).toBeTruthy();
    expect(screen.getByText("Large file: read in parts.")).toBeTruthy();
    // The end of the file for its footer (the reader asks for 512 KB) and one row group's plain columns.
    expect(host.bytes).toBeLessThan(540_000);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(names()[0]).toBe("Park 5"));
    expect(status()).toBe("Rows 6–10 of 300");
  });

  it("sorts by a column: up, down, then as the file has it", async () => {
    table();
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    const opened = host.bytes;
    sortBy("ACRES");
    await waitFor(() => expect(names()).toEqual(byAcres.slice(0, 5).map(name)));
    expect(header("ACRES").getAttribute("aria-sort")).toBe("ascending");
    expect(status()).toBe("Rows 1–5 of 300");
    // One column of 300 numbers, then the plain columns of the row groups that hold the page: none of the 900 KB of geometry.
    expect(host.bytes - opened).toBeLessThan(40_000);

    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(names()).toEqual(byAcres.slice(5, 10).map(name)));
    expect(status()).toBe("Rows 6–10 of 300");

    sortBy("ACRES");
    await waitFor(() => expect(names()).toEqual(byAcresDown.slice(0, 5).map(name)));
    expect(header("ACRES").getAttribute("aria-sort")).toBe("descending");
    expect(status()).toBe("Rows 1–5 of 300");

    sortBy("ACRES");
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    expect(header("ACRES").getAttribute("aria-sort")).toBeNull();

    // Text sorts by the alphabet: "Park 0", "Park 1", "Park 10", "Park 100"...
    sortBy("SITE_NAME");
    await waitFor(() => expect(names()).toEqual(["Park 0", "Park 1", "Park 10", "Park 100", "Park 101"]));
  });

  it("searches every row, and goes back to the first page of what it found", async () => {
    table();
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(names()[0]).toBe("Park 5"));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(names()[0]).toBe("Park 10"));
    fireEvent.change(box(), { target: { value: "rose GARDEN" } });
    await waitFor(() => expect(names()).toEqual(["Rose Garden 7", "Rose Garden 57", "Rose Garden 107", "Rose Garden 157", "Rose Garden 207"]));
    expect(status()).toBe("6 of 300 rows");
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(names()).toEqual(["Rose Garden 257"]));

    // A sort orders what the search found.
    sortBy("ACRES");
    const found = byAcres.filter((i) => i % 50 === 7);
    await waitFor(() => expect(names()).toEqual(found.slice(0, 5).map(name)));
    expect(status()).toBe("6 of 300 rows");

    fireEvent.change(box(), { target: { value: "no such place" } });
    await waitFor(() => expect(status()).toBe("0 of 300 rows"));
    expect(names()).toEqual([]);

    // Emptied, the box gives the whole table back, still sorted.
    fireEvent.change(box(), { target: { value: "" } });
    await waitFor(() => expect(names()).toEqual(byAcres.slice(0, 5).map(name)));
    expect(status()).toBe("Rows 1–5 of 300");
  });

  it("shows how far a read has got, and Cancel puts the table back as it was", async () => {
    table();
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    fireEvent.change(box(), { target: { value: "garden" } });
    await waitFor(() => expect(status()).toBe("6 of 300 rows"));

    // The host holds back what the sort asks for.
    let release = () => {};
    host.hold = new Promise<void>((r) => (release = r));
    sortBy("ACRES");
    const bar = await screen.findByRole("progressbar", { name: "Sorting" });
    // One bar for the whole read: the search is already known, so the sort starts a third of the way in.
    expect(bar.getAttribute("aria-valuenow")).toBe("33");
    expect(bar.getAttribute("aria-valuetext")).toBe("33%");
    expect(header("ACRES").getAttribute("aria-sort")).toBe("ascending");
    // The page that was there stays while the column is on its way.
    expect(names()[0]).toBe("Rose Garden 7");
    const read = host.bytes;
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
    expect(header("ACRES").getAttribute("aria-sort")).toBeNull();
    expect(box().value).toBe("garden");
    expect(status()).toBe("6 of 300 rows");
    release();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    // Nothing was asked of the host after Cancel, and nothing went wrong.
    expect(host.bytes).toBe(read);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(names()[0]).toBe("Rose Garden 7");
  });

  it("says when a search or a sort would read more than it may, and stays as it was", async () => {
    // A page in file order reads one row group of ten. A sort reads its column from all ten, and a search two columns.
    table({ maxQueryBytes: 600 });
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    const opened = host.bytes;
    sortBy("ACRES");
    await screen.findByText("Too large to sort");
    expect(screen.getByText("Download it from the files list to explore it.")).toBeTruthy();
    await waitFor(() => expect(header("ACRES").getAttribute("aria-sort")).toBeNull());
    expect(names()).toEqual(["Park 0", "Park 1", "Park 2", "Park 3", "Park 4"]);

    fireEvent.change(box(), { target: { value: "garden" } });
    await screen.findByText("Too large to search");
    expect(screen.queryByText("Too large to sort")).toBeNull();
    expect(status()).toBe("Rows 1–5 of 300");
    expect(names()[0]).toBe("Park 0");
    // Neither was started: nothing was read for them.
    expect(host.bytes).toBe(opened);

    // The pages still turn, and an emptied box takes the notice away.
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(names()[0]).toBe("Park 5"));
    expect(screen.getByText("Too large to search")).toBeTruthy();
    fireEvent.change(box(), { target: { value: "" } });
    await waitFor(() => expect(screen.queryByText("Too large to search")).toBeNull());
  });

  it("says so when the sorted rows are spread over more of the file than a page may read", async () => {
    // The column to sort by fits; the five rows of its first page sit in five row groups, which don't.
    table({ maxQueryBytes: 4_000 });
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    sortBy("ACRES");
    await screen.findByText("Too large to sort");
    await waitFor(() => expect(header("ACRES").getAttribute("aria-sort")).toBeNull());
    expect(names()).toEqual(["Park 0", "Park 1", "Park 2", "Park 3", "Park 4"]);
    expect(status()).toBe("Rows 1–5 of 300");
  });

  it("zooms to a row a search found", async () => {
    table();
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    const fitBounds = vi.fn();
    act(() => ctx.setMap({ fitBounds } as unknown as MapLibreMap));
    fireEvent.change(box(), { target: { value: "garden 157" } });
    await waitFor(() => expect(names()).toEqual(["Rose Garden 157"]));
    fireEvent.click(screen.getByRole("button", { name: "Zoom to Rose Garden 157" }));
    expect(fitBounds.mock.calls[0]![0]).toEqual([
      [-71.157, 42],
      [-71.057, 42.1],
    ]);
  });
});
