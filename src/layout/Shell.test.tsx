import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PHONE_SHEET_EVENT } from "../ui/phoneSheet";
import { Shell } from "./Shell";

let narrow = true;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width") ? narrow : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  narrow = true;
});

const shell = () =>
  render(
    <Shell start={<p>Filter body</p>} startLabel="Filter" bottom={<p>Table body</p>} bottomLabel="Table" end={<p>Plain end</p>}>
      <div>map</div>
    </Shell>,
  );

describe("Shell on a phone", () => {
  it("opens a named column as a sheet from its tab, one at a time, and closes back to the tab", () => {
    const { container } = shell();
    const start = container.querySelector(".rgl-shell__start")!;
    const bottom = container.querySelector(".rgl-shell__bottom")!;
    expect(start.classList.contains("rgl-shell__sheet")).toBe(true);
    expect(start.hasAttribute("data-open")).toBe(false);
    // An unnamed column is not a sheet: it stays where it was.
    expect(container.querySelector(".rgl-shell__end")!.classList.contains("rgl-shell__sheet")).toBe(false);

    const filterTab = screen.getByRole("button", { name: "Filter" });
    fireEvent.click(filterTab);
    expect(start.hasAttribute("data-open")).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close filter" }));

    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(start.hasAttribute("data-open")).toBe(false);
    expect(bottom.hasAttribute("data-open")).toBe(true);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(bottom.hasAttribute("data-open")).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Table" }));
  });

  it("closes its sheet when another sheet opens, such as a feature's details", () => {
    const { container } = shell();
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    act(() => {
      window.dispatchEvent(new CustomEvent(PHONE_SHEET_EVENT, { detail: "feature" }));
    });
    expect(container.querySelector(".rgl-shell__start")!.hasAttribute("data-open")).toBe(false);
  });
});
