import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PortolanCollection } from "../catalog/types";

const URL_DONE = "data:image/png;base64,AAAA";
const auto = vi.fn(() => Promise.resolve(URL_DONE));
vi.mock("../catalog/thumbnails", () => ({ autoThumbnail: () => auto(), peekThumbnail: (c: PortolanCollection) => (c.id === "done" ? URL_DONE : undefined) }));
vi.mock("../context/PortolanContext", () => ({ usePortolan: () => ({ getCollection: () => undefined, getItems: async () => [], fetch }) }));

const { CollectionThumbnail } = await import("./CollectionThumbnail");

const collection = (id: string) => ({ id, url: `https://x/${id}/collection.json`, title: id, styles: [] }) as unknown as PortolanCollection;

afterEach(cleanup);

describe("CollectionThumbnail", () => {
  it("paints a finished thumbnail in its first render, so remounting never flashes the placeholder", () => {
    const first = render(<CollectionThumbnail className="t" collection={collection("done")} />);
    expect(first.container.querySelector("img")?.getAttribute("src")).toBe(URL_DONE);
    first.unmount();
    const again = render(<CollectionThumbnail className="t" collection={collection("done")} />);
    expect(again.container.querySelector("img")?.getAttribute("src")).toBe(URL_DONE);
  });

  it("shows the placeholder until a new thumbnail is drawn", async () => {
    const { container } = render(<CollectionThumbnail className="t" collection={collection("new")} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("span.t")).toBeTruthy();
    // Let the draw finish inside the test, so no update lands after the environment is torn down.
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe(URL_DONE));
  });
});
