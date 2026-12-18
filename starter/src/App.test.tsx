// The starter's own check, run by the library's CI: the site loads a catalog with no backend behind it.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { App } from "./App";

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, "", "/");
});

describe("the static site starter", () => {
  it("opens on Home, lists the catalog's datasets, and offers nothing that needs a backend", async () => {
    render(<App catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} />);
    fireEvent.click(await screen.findByRole("link", { name: "Catalog" }, { timeout: 5000 }));
    expect(await screen.findByText("Natural Earth Countries (1:110m)", undefined, { timeout: 5000 })).toBeTruthy();
    for (const name of [/sign in/i, /organization/i, /groups/i, /my content/i, /add data/i]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  }, 15000);
});
