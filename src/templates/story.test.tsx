import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";

// A stand-in map that records where the story sends it.
interface Move {
  kind: string;
  arg: unknown;
}
const moves: Move[] = [];
const fake = {
  fitBounds: (b: unknown) => moves.push({ kind: "fit", arg: b }),
  flyTo: (v: unknown) => moves.push({ kind: "fly", arg: v }),
  jumpTo: (v: unknown) => moves.push({ kind: "jump", arg: v }),
  getCenter: () => ({ lng: 0, lat: 0 }),
  getZoom: () => 2,
  getContainer: () => document.createElement("div"),
  on: () => {},
  off: () => {},
  once: () => {},
};

vi.mock("../components/Map", async () => {
  const { useEffect } = await import("react");
  const { usePortolan } = await import("../context/PortolanContext");
  return {
    DEFAULT_BASEMAP: "x",
    Map: ({ label, children }: { label: string; children?: ReactNode }) => {
      const { setMap } = usePortolan();
      useEffect(() => setMap(fake as never), [setMap]);
      return (
        <div role="region" aria-label={label}>
          {children}
        </div>
      );
    },
  };
});
vi.mock("../components/layers", async () => {
  const { usePortolan } = await import("../context/PortolanContext");
  return {
    CatalogLayers: () => {
      const { visible, time } = usePortolan();
      return <i data-testid="drawn" data-layers={visible.join(",")} data-time={time ?? ""} />;
    },
  };
});
vi.mock("../components/Legend", () => ({ Legend: () => null, MapLegend: () => null }));

const { StoryMapApp, activeChapterIndex } = await import("./StoryMapApp");

afterEach(() => {
  cleanup();
  moves.length = 0;
});

describe("activeChapterIndex", () => {
  it("picks the last chapter whose top has passed the trigger line, and the first before any has", () => {
    expect(activeChapterIndex([500, 900, 1300], 1000)).toBe(0);
    expect(activeChapterIndex([-200, 350, 800], 1000)).toBe(1);
    expect(activeChapterIndex([-900, -400, 399], 1000)).toBe(2);
    expect(activeChapterIndex([], 1000)).toBe(0);
  });
});

describe("StoryMapApp", () => {
  const chapters = [
    {
      id: "a",
      title: "Counties",
      body: "First paragraph.\n\nSecond paragraph.",
      layers: ["boundaries/us-counties"],
      bounds: [-125, 24, -66, 50] as [number, number, number, number],
    },
    {
      id: "b",
      title: "Countries",
      layers: ["reference/natural-earth-countries"],
      center: [-77, 39] as [number, number],
      zoom: 6,
      time: "2026-01-02T00:00:00Z",
    },
    { id: "c", title: "No change", body: "Keeps the layers." },
  ];

  it("shows the first chapter's view and layers, and moves to the next chapter's when asked", async () => {
    render(<StoryMapApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} title="A story" chapters={chapters} />);
    await waitFor(() => expect(screen.getByTestId("drawn").getAttribute("data-layers")).toBe("boundaries/us-counties"));
    await waitFor(() => expect(moves.at(-1)?.kind).toBe("fit"));
    expect(screen.getByText("Second paragraph.").tagName).toBe("P");
    expect(screen.getByRole("region", { name: "Counties" }).getAttribute("aria-current")).toBe("step");

    fireEvent.click(screen.getByRole("button", { name: "Next: Countries" }));
    await waitFor(() => expect(screen.getByTestId("drawn").getAttribute("data-layers")).toBe("reference/natural-earth-countries"));
    expect(screen.getByTestId("drawn").getAttribute("data-time")).toBe("2026-01-02T00:00:00.000Z");
    const last = moves.at(-1)!;
    expect(["fly", "jump"]).toContain(last.kind);
    expect(last.arg).toMatchObject({ center: [-77, 39], zoom: 6 });
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Countries" }));

    // A chapter without layers or a view keeps what the previous one showed.
    const before = moves.length;
    fireEvent.click(screen.getByRole("button", { name: "Next: No change" }));
    await waitFor(() => expect(screen.getByRole("region", { name: "No change" }).getAttribute("aria-current")).toBe("step"));
    expect(screen.getByTestId("drawn").getAttribute("data-layers")).toBe("reference/natural-earth-countries");
    expect(moves.length).toBe(before);
    expect(screen.queryByRole("button", { name: "Next: No change" })).not.toBeNull();
  });

  it("counts its chapters and names the next one in the interface language", async () => {
    render(<StoryMapApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} chapters={chapters} language="de" />);
    expect(await screen.findByRole("button", { name: "Weiter: Countries" })).toBeTruthy();
    expect(screen.getByText("1 von 3")).toBeTruthy();
    expect(screen.getByText("3 von 3")).toBeTruthy();
    expect(screen.queryByText("1 of 3")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Next:/ })).toBeNull();
  });
});
