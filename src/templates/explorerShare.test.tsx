// Share in the map explorer: one tool beside the map's other tools (a link to this view, the map as an image, embed
// code), and nothing of it in the header.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { CatalogExplorerApp } from "./CatalogExplorerApp";

// The map itself needs WebGL; the tools around it don't.
vi.mock("../components/Map", () => ({
  DEFAULT_BASEMAP: "x",
  Map: ({ label }: { label: string; children?: ReactNode }) => <div role="region" aria-label={label} />,
}));

afterEach(cleanup);

const tools = async () => within(await screen.findByRole("navigation", { name: "Map tools" }, { timeout: 5000 }));

describe("Share in the map explorer", () => {
  it("is a tool with the link and the image, and the header has neither button", async () => {
    render(<CatalogExplorerApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} />);
    fireEvent.click((await tools()).getByRole("button", { name: "Share" }));
    expect(screen.getByRole("button", { name: "Copy link to this view" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download map image" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Embed" })).toBeNull();
    const header = document.querySelector("header")!;
    expect(within(header).queryByRole("button", { name: /share|export|copy link|download/i })).toBeNull();
  });

  it("offers only what the app or the catalog allows, and embed code with an embed page", async () => {
    render(
      <CatalogExplorerApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        headerActions={{ export: false }}
        embedUrl="https://maps.example.org/embed.html"
      />,
    );
    fireEvent.click((await tools()).getByRole("button", { name: "Share" }));
    expect(screen.getByRole("button", { name: "Copy link to this view" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download map image" })).toBeNull();
    expect(screen.getByRole("button", { name: "Embed" })).toBeTruthy();
  });

  it("is left out when there is nothing to offer", async () => {
    render(<CatalogExplorerApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} headerActions={{ export: false, share: false }} />);
    const bar = await tools();
    expect(bar.getByRole("button", { name: "Layers" })).toBeTruthy();
    expect(bar.queryByRole("button", { name: "Share" })).toBeNull();
  });
});
