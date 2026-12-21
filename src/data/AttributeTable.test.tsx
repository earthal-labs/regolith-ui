import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { parquetWriteBuffer } from "hyparquet-writer";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { conditionsToFilter } from "../catalog/filter";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { AttributeTable } from "./AttributeTable";

// The fixture catalog says this collection's GeoParquet file is 1.2 MB: with a lower `maxBytes` the table reads it a
// page at a time. The file served for it is written here, ten row groups of 30 rows.
const ID = "boundaries/boston-open-space";
const N = 300;
const DISTRICTS = ["Central", "Dorchester", "Roxbury"];
const acres = (i: number) => (i * 71) % 293;
const ROWS = Array.from({ length: N }, (_, i) => i);
let seed = 1;
// Text is handed over as bytes: under jsdom the writer's own encoder returns arrays from another realm, which it refuses.
const utf8 = (text: string) => Uint8Array.from(Buffer.from(text));
const file = parquetWriteBuffer({
  columnData: [
    { name: "SITE_NAME", data: ROWS.map((i) => utf8(i % 50 === 7 ? `Rose Garden ${i}` : `Park ${i}`)) },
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

/** The file's host: byte ranges only, every request counted, and a gate to hold the answers back. */
const host = { bytes: 0, hold: null as Promise<void> | null };
beforeEach(() => {
  host.bytes = 0;
  host.hold = null;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": String(file.byteLength) } });
    const [a, b] = new Headers(init?.headers).get("range")!.replace("bytes=", "").split("-").map(Number);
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
const byAcres = [...ROWS].sort((a, b) => acres(a) - acres(b) || a - b);

describe("AttributeTable on a file too large to read whole", () => {
  it("pages through the rows, and says what a search or sort will read", async () => {
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} />));
    await waitFor(() => expect(names()).toEqual(["Park 0", "Park 1", "Park 2", "Park 3", "Park 4"]));
    expect(screen.getByRole("status").textContent).toBe("Rows 1–5 of 300");
    expect(screen.getByRole("searchbox", { name: "Search rows" })).toBeTruthy();
    expect(screen.getByText(/^Searching or sorting reads [\d.]+ KB first\.$/)).toBeTruthy();
    // The end of the file for its footer (the reader asks for 512 KB) and one row group's plain columns.
    expect(host.bytes).toBeLessThan(540_000);
  });

  it("sorts by a column: up, down, then as the file has it", async () => {
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} />));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    const opened = host.bytes;
    const header = () => screen.getByRole("columnheader", { name: "ACRES" });
    fireEvent.click(within(header()).getByRole("button"));
    await waitFor(() => expect(names()).toEqual(byAcres.slice(0, 5).map((i) => (i % 50 === 7 ? `Rose Garden ${i}` : `Park ${i}`))));
    expect(header().getAttribute("aria-sort")).toBe("ascending");
    expect(screen.getByRole("status").textContent).toBe("Rows 1–5 of 300");
    // The values are in memory now: nothing more to say about reading them, and nothing more to fetch.
    expect(screen.queryByText(/^Searching or sorting reads/)).toBeNull();
    // Three plain columns of 300 rows: none of the 900 KB of geometry.
    const read = host.bytes;
    expect(read - opened).toBeLessThan(20_000);

    fireEvent.click(within(header()).getByRole("button"));
    await waitFor(() => expect(names()[0]).toBe(`Park ${byAcres.at(-1)}`));
    expect(header().getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(names()[0]).toBe(`Park ${byAcres.at(-6)}`));
    expect(host.bytes).toBe(read);

    fireEvent.click(within(header()).getByRole("button"));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    expect(header().getAttribute("aria-sort")).toBeNull();
  });

  it("searches every row, and goes back to the first page of what it found", async () => {
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} />));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(names()[0]).toBe("Park 5"));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(names()[0]).toBe("Park 10"));
    expect(screen.getByRole("status").textContent).toBe("Rows 11–15 of 300");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: "rose GARDEN" } });
    await waitFor(() => expect(names()).toEqual(["Rose Garden 7", "Rose Garden 57", "Rose Garden 107", "Rose Garden 157", "Rose Garden 207"]));
    expect(screen.getByRole("status").textContent).toBe("6 of 300 rows");
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(names()).toEqual(["Rose Garden 257"]));

    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: "no such place" } });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("0 of 300 rows"));
    expect(names()).toEqual([]);
  });

  it("shows how far a read has got, and Cancel puts the table back as it was", async () => {
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} />));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    let release = () => {};
    host.hold = new Promise<void>((r) => (release = r));
    const box = screen.getByRole("searchbox", { name: "Search rows" }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: "garden" } });
    const bar = await screen.findByRole("progressbar", { name: "Reading data" });
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
    // The page that was there stays while the values are on their way.
    expect(names()[0]).toBe("Park 0");
    const read = host.bytes;
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
    expect(box.value).toBe("");
    expect(screen.getByRole("status").textContent).toBe("Rows 1–5 of 300");
    release();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(host.bytes).toBe(read);
    expect(screen.queryByRole("alert")).toBeNull();

    // Asked again, it reads them.
    host.hold = null;
    fireEvent.change(box, { target: { value: "garden" } });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("6 of 300 rows"));
  });

  it("follows the map's filter", async () => {
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} />));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    act(() => ctx.setFilter(ID, conditionsToFilter([{ column: "DISTRICT", op: "==", value: "Roxbury" }])));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("100 of 300 rows (filtered)"));
    expect(names()).toEqual(["Park 2", "Park 5", "Park 8", "Park 11", "Park 14"]);
    act(() => ctx.setFilter(ID, undefined));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Rows 1–5 of 300"));
  });

  it("zooms to a row of a search by reading that row's bounds", async () => {
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={500_000} />));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    const fitBounds = vi.fn();
    act(() => ctx.setMap({ fitBounds } as unknown as MapLibreMap));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search rows" }), { target: { value: "garden 157" } });
    await waitFor(() => expect(names()).toEqual(["Rose Garden 157"]));
    fireEvent.click(screen.getByRole("button", { name: "Zoom to Rose Garden 157" }));
    await waitFor(() => expect(fitBounds).toHaveBeenCalled());
    expect(fitBounds.mock.calls[0]![0]).toEqual([
      [-71.157, 42],
      [-71.057, 42.1],
    ]);
  });

  it("stays a plain paged view when the values are more than it may read", async () => {
    // One page reads one row group of ten; a search would read all ten.
    render(wrap(<AttributeTable collectionId={ID} columns={COLUMNS} pageSize={5} maxBytes={4_000} />));
    await waitFor(() => expect(names()[0]).toBe("Park 0"));
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(within(screen.getByRole("columnheader", { name: "ACRES" })).queryByRole("button")).toBeNull();
    expect(screen.getByText("Large file: read one page at a time. Download it to search or sort.")).toBeTruthy();
    // The map's filter is not applied either: it would need every row.
    act(() => ctx.setFilter(ID, conditionsToFilter([{ column: "DISTRICT", op: "==", value: "Roxbury" }])));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.getByRole("status").textContent).toBe("Rows 1–5 of 300");
  });
});
