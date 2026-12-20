// EmbedMapApp: a bare map for another site's iframe. What it draws comes from its props, then from its own URL.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";

// The map itself needs WebGL: a stand-in shows what the template asked of it, and what it put on it.
vi.mock("../components/Map", () => ({
  DEFAULT_BASEMAP: "x",
  Map: ({ label, bounds, options, children }: { label: string; bounds?: number[]; options?: { cooperativeGestures?: boolean }; children?: ReactNode }) => (
    <div role="region" aria-label={label} data-bounds={bounds?.join(",") ?? ""} data-cooperative={String(!!options?.cooperativeGestures)}>
      {children}
    </div>
  ),
}));
vi.mock("../components/layers", async () => {
  const { usePortolan } = await import("../context/PortolanContext");
  return {
    CatalogLayers: () => {
      const { visible } = usePortolan();
      return <i data-testid="drawn" data-layers={visible.join(",")} />;
    },
  };
});
vi.mock("../components/Legend", () => ({ Legend: () => null, MapLegend: () => <i data-testid="legend" /> }));
vi.mock("../components/FeatureInfo", () => ({ FeatureInfo: () => <i data-testid="feature-info" /> }));
vi.mock("../layout/MapOverlay", () => ({ MapOverlay: ({ children }: { children?: ReactNode }) => <div>{children}</div> }));

const { EmbedMapApp } = await import("./EmbedMapApp");

afterEach(() => {
  cleanup();
  history.replaceState(null, "", location.pathname);
});

const catalog = { catalogUrl: `${BASE}catalog.json`, fetch: fixtureFetch };
const COUNTIES = "boundaries/us-counties";
const drawn = () => screen.getByTestId("drawn").getAttribute("data-layers");

describe("EmbedMapApp", () => {
  it("is a map with no header: the given layers, a legend, feature details and a link to the full map", async () => {
    render(<EmbedMapApp {...catalog} title="Counties" layers={[COUNTIES]} bounds={[-125, 24, -66, 50]} openUrl="https://maps.example.org/" />);
    const map = screen.getByRole("region", { name: "Counties" });
    expect(map.getAttribute("data-bounds")).toBe("-125,24,-66,50");
    // Scrolling the host page passes over the map.
    expect(map.getAttribute("data-cooperative")).toBe("true");
    await waitFor(() => expect(drawn()).toBe(COUNTIES));
    expect(screen.getByTestId("legend")).toBeTruthy();
    expect(screen.getByTestId("feature-info")).toBeTruthy();
    const open = screen.getByRole("link", { name: /Open full map/ });
    expect(open.getAttribute("href")).toBe("https://maps.example.org/");
    expect(open.getAttribute("target")).toBe("_blank");
    expect(document.querySelector("header")).toBeNull();
    // The frame's document still has a name.
    expect(screen.getByRole("heading", { level: 1, name: "Counties" })).toBeTruthy();
  });

  it("is named after the catalog when it has no title of its own", async () => {
    render(<EmbedMapApp {...catalog} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Portolan Reference Catalog" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Open full map/ })).toBeNull();
  });

  it("leaves out the legend and feature details when asked, and a link that isn't a web address", async () => {
    render(<EmbedMapApp {...catalog} layers={[COUNTIES]} legend={false} featureInfo={false} openUrl="javascript:alert(1)" />);
    await waitFor(() => expect(drawn()).toBe(COUNTIES));
    expect(screen.queryByTestId("legend")).toBeNull();
    expect(screen.queryByTestId("feature-info")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("follows its own address: the layers it names win, and `legend=0` hides the legend", async () => {
    history.replaceState(null, "", `${location.pathname}#layers=reference/natural-earth-countries&legend=0`);
    render(<EmbedMapApp {...catalog} layers={[COUNTIES]} />);
    await waitFor(() => expect(drawn()).toBe("reference/natural-earth-countries"));
    expect(screen.queryByTestId("legend")).toBeNull();
  });
});
