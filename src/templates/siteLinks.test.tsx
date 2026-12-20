import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider } from "../context/PortolanContext";
import { I18nProvider } from "../i18n/I18n";
import { SiteBar, textIn } from "./AppFrame";

const wideScreen = window.matchMedia;
afterEach(() => {
  cleanup();
  window.matchMedia = wideScreen;
});

/** A phone: the stylesheet's narrow-screen query matches. */
function onAPhone() {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

const bar = (links: { label: string; href: string; current?: boolean }[], homeLink?: { href: string }) => (
  <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
    <SiteBar title="Open data of the harbour authority" links={links} homeLink={homeLink} />
  </PortolanProvider>
);
const PAGES = [
  { label: "Catalog", href: "/", current: true },
  { label: "Map", href: "/map.html" },
  { label: "About", href: "/about.html" },
];

describe("a header link's label per language", () => {
  it("picks the exact language, then its base, then English, then the first", () => {
    const label = { en: "About", de: "Über uns", "fr-CA": "À propos (CA)" };
    expect(textIn("Plain", "de")).toBe("Plain");
    expect(textIn(label, "de")).toBe("Über uns");
    expect(textIn(label, "de-AT")).toBe("Über uns");
    expect(textIn(label, "fr-CA")).toBe("À propos (CA)");
    expect(textIn(label, "es")).toBe("About");
    expect(textIn({ it: "Chi siamo" }, "es")).toBe("Chi siamo");
  });

  it("shows the tab in the interface language", async () => {
    render(
      <I18nProvider language="de">
        <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
          <SiteBar title="Site" links={[{ label: { en: "About", de: "Über uns" }, href: "/about" }]} />
        </PortolanProvider>
      </I18nProvider>,
    );
    expect((await screen.findByRole("link", { name: "Über uns" })).getAttribute("href")).toBe("/about");
  });
});

describe("the site bar on a phone", () => {
  it("folds two or more pages into one menu button, with the page you are on marked", async () => {
    onAPhone();
    render(bar(PAGES, { href: "/" }));
    const nav = await screen.findByRole("navigation", { name: "Site" });
    // No row of tabs to scroll sideways: one button, and the pages behind it.
    expect(within(nav).queryAllByRole("link")).toEqual([]);
    fireEvent.click(within(nav).getByRole("button", { name: "Menu" }));
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => `${i.textContent}${i.getAttribute("aria-current") ? "*" : ""}`)).toEqual(["Catalog*", "Map", "About"]);
    expect(items[1]!.getAttribute("href")).toBe("/map.html");
  });

  it("keeps a single page as a tab, and tabs on a wide screen", async () => {
    onAPhone();
    render(bar(PAGES.slice(0, 1), { href: "/" }));
    expect(await screen.findByRole("link", { name: "Catalog" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    cleanup();
    window.matchMedia = wideScreen;
    render(bar(PAGES, { href: "/" }));
    expect((await screen.findAllByRole("link")).map((a) => a.textContent)).toContain("About");
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  });

  it("shows the name as a mark where it is the way Home, keeping the name for screen readers", async () => {
    render(bar(PAGES, { href: "/" }));
    const home = await screen.findByRole("link", { name: "Open data of the harbour authority" });
    expect(home.querySelector(".rgl-portalbar__homeicon svg")).toBeTruthy();
    expect(home.closest(".rgl-portalbar__brand")!.className).toContain("rgl-portalbar__brand--mark");
    cleanup();
    // A name that leads nowhere and has no logo stays as text: there is nothing else to show.
    render(bar(PAGES));
    const name = await screen.findByText("Open data of the harbour authority");
    expect(name.closest(".rgl-portalbar__brand")!.className).not.toContain("rgl-portalbar__brand--mark");
  });
});
