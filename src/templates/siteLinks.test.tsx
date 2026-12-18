import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider } from "../context/PortolanContext";
import { I18nProvider } from "../i18n/I18n";
import { SiteBar, textIn } from "./AppFrame";

afterEach(cleanup);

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
