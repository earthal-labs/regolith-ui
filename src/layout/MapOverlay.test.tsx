import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatValue } from "../catalog/legend";
import { PHONE_SHEET_EVENT } from "../ui/phoneSheet";
import { MapOverlay } from "./MapOverlay";

const container = document.createElement("div");
container.innerHTML = '<div class="maplibregl-ctrl-top-left"></div><div class="maplibregl-ctrl-bottom-right"></div>';
const map = { getContainer: () => container };
vi.mock("../context/PortolanContext", () => ({ usePortolan: () => ({ map }) }));

let narrow = false;
beforeEach(() => {
  document.body.append(container);
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width") ? narrow : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  narrow = false;
});

describe("MapOverlay", () => {
  it("is open on a larger screen and folds to a button that opens it again", () => {
    render(
      <MapOverlay label="Legend">
        <p>Key</p>
      </MapOverlay>,
    );
    expect(screen.getByText("Key")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide legend" }));
    expect(screen.queryByText("Key")).toBeNull();
    const open = screen.getByRole("button", { name: "Legend" });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(open);
    expect(container.querySelector(".rgl-overlay--folded")).toBeTruthy();
    fireEvent.click(open);
    expect(screen.getByText("Key")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Hide legend" }));
  });

  it("starts folded on a phone, so it never covers the map, and folds again when another sheet opens", () => {
    narrow = true;
    render(
      <MapOverlay label="Legend">
        <p>Key</p>
      </MapOverlay>,
    );
    expect(screen.queryByText("Key")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Legend" }));
    expect(screen.getByText("Key")).toBeTruthy();
    act(() => {
      window.dispatchEvent(new CustomEvent(PHONE_SHEET_EVENT, { detail: "panel" }));
    });
    expect(screen.queryByText("Key")).toBeNull();
  });

  it("folds on Escape, and a card without a label stays as it was", () => {
    render(
      <>
        <MapOverlay label="Legend">
          <button>Inside</button>
        </MapOverlay>
        <MapOverlay position="bottom-right">
          <p>Plain</p>
        </MapOverlay>
      </>,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: "Inside" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Inside" })).toBeNull();
    expect(screen.getByText("Plain")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Hide/ })).toBeNull();
  });
});

describe("formatValue", () => {
  it("keeps ids, codes and years free of thousands separators and shows amounts exactly", () => {
    expect(formatValue(1074, "fid")).toBe("1074");
    expect(formatValue(2023, "year")).toBe("2023");
    expect(formatValue(24031, "GEOID")).toBe("24031");
    expect(formatValue(1074, "population")).toBe((1074).toLocaleString());
    expect(formatValue(12345.678, "ACRES")).toBe((12345.68).toLocaleString(undefined, { maximumFractionDigits: 2 }));
    expect(formatValue(0.00012345)).toBe("0.000123");
    expect(formatValue(null)).toBe("—");
    expect(formatValue(BigInt("9007199254740993"))).toBe("9007199254740993");
    expect(formatValue(new Date("2026-01-02T00:00:00Z"))).toBe("2026-01-02");
    expect(formatValue(true)).toBe("Yes");
  });
});
