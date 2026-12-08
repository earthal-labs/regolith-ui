import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider } from "../context/PortolanContext";
import { goToPlace, PlaceSearch } from "./PlaceSearch";
import { parsePhotonFeature, photonGeocoder, type Geocoder } from "./geocoder";

afterEach(cleanup);

describe("photonGeocoder", () => {
  it("sends the query, bias and box, and parses results", async () => {
    let url = "";
    const fetch = async (input: string) => {
      url = input;
      return new Response(
        JSON.stringify({
          features: [
            {
              geometry: { coordinates: [-122.9, 47.04] },
              properties: {
                osm_type: "R",
                osm_id: 1,
                type: "city",
                name: "Olympia",
                county: "Thurston County",
                state: "Washington",
                country: "United States",
                extent: [-122.95, 47.08, -122.85, 47.0],
              },
            },
            { geometry: { coordinates: [-122.9, 47.04] }, properties: { type: "house", housenumber: "416", street: "Sid Snyder Ave SW", city: "Olympia" } },
          ],
        }),
      );
    };
    const results = await photonGeocoder({ fetch, bbox: [-125, 45, -116, 49] }).search("olym", { near: [-122.9, 47], bbox: [-124, 46, -120, 48], limit: 5 });
    const params = new URL(url).searchParams;
    expect(params.get("q")).toBe("olym");
    expect(params.get("limit")).toBe("5");
    expect(params.get("lon")).toBe("-122.90000");
    expect(params.get("bbox")).toBe("-124.00000,46.00000,-120.00000,48.00000");
    expect(results[0]).toMatchObject({
      name: "Olympia",
      kind: "city",
      detail: "Thurston County, Washington, United States",
      bbox: [-122.95, 47.0, -122.85, 47.08],
    });
    expect(results[1]).toMatchObject({ name: "416 Sid Snyder Ave SW", kind: "address", detail: "Olympia" });
  });

  it("skips features without coordinates", () => {
    expect(parsePhotonFeature({ properties: { name: "x" } }, 0)).toBeNull();
  });
});

describe("goToPlace", () => {
  it("fits an extent, or flies to a zoom for the kind", () => {
    const map = { flyTo: vi.fn(), fitBounds: vi.fn() };
    goToPlace(map, { id: "a", name: "A", kind: "county", point: [0, 0], bbox: [-1, -1, 1, 1] });
    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [-1, -1],
        [1, 1],
      ],
      expect.objectContaining({ maxZoom: 9 }),
    );
    goToPlace(map, { id: "b", name: "B", kind: "address", point: [2, 3] });
    expect(map.flyTo).toHaveBeenCalledWith({ center: [2, 3], zoom: 17 });
  });
});

describe("PlaceSearch", () => {
  it("searches after the minimum length and picks a result with the keyboard", async () => {
    const search = vi.fn<Geocoder["search"]>(async (q) => [{ id: "1", name: `${q} Street`, detail: "Somewhere", kind: "street", point: [1, 2] }]);
    const onSelect = vi.fn();
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
        <PlaceSearch geocoder={{ search, attribution: "Test geocoder" }} debounce={0} onSelect={onSelect} />
      </PortolanProvider>,
    );
    const box = screen.getByRole("combobox", { name: "Find a place" });
    fireEvent.change(box, { target: { value: "Ma" } });
    expect(screen.getByText("Type at least 3 characters")).toBeTruthy();
    fireEvent.change(box, { target: { value: "Main" } });
    await waitFor(() => expect(screen.getByRole("option", { name: /Main Street/ })).toBeTruthy());
    expect(screen.getByText("Test geocoder")).toBeTruthy();
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: "Main Street" }));
    expect((box as HTMLInputElement).value).toBe("Main Street");
    expect(search).toHaveBeenCalledTimes(1);
  });
});
