import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Pagination } from "../ui/Pagination";
import { I18nProvider, useI18n } from "./I18n";

afterEach(cleanup);

function Probe() {
  const { t, locale, languages } = useI18n();
  return (
    <p data-locale={locale} data-languages={languages.map((l) => l.code).join(",")}>
      {t("legend.empty")}
    </p>
  );
}

describe("I18nProvider", () => {
  it("shows English without a provider", () => {
    render(<Probe />);
    expect(screen.getByText("No layers on")).toBeTruthy();
  });

  it("loads the nearest maintained pack and marks the language on the page", async () => {
    const { container } = render(
      <I18nProvider language="de-CH">
        <Probe />
      </I18nProvider>,
    );
    expect(await screen.findByText("Keine Layer eingeschaltet")).toBeTruthy();
    expect(container.querySelector(".rgl-i18n")?.getAttribute("lang")).toBe("de");
  });

  it("translates the library's own components", async () => {
    render(
      <I18nProvider language="fr">
        <Pagination page={1} pages={3} onPage={() => undefined} />
      </I18nProvider>,
    );
    expect(await screen.findByRole("button", { name: "Page suivante" })).toBeTruthy();
  });

  it("adds a language from `messages`, with English for anything it leaves out", () => {
    render(
      <I18nProvider language="it" messages={{ it: { "legend.label": "Legenda" } }} names={{ it: "Italiano" }}>
        <Probe />
      </I18nProvider>,
    );
    const p = screen.getByText("No layers on");
    expect(p.dataset.locale).toBe("it");
    expect(p.dataset.languages).toBe("en,de,fr,es,it");
  });

  it("falls back to English for a language nobody offers, and limits the menu with `offered`", () => {
    render(
      <I18nProvider language="pt-BR" offered={["en", "de"]}>
        <Probe />
      </I18nProvider>,
    );
    const p = screen.getByText("No layers on");
    expect(p.dataset.locale).toBe("en");
    expect(p.dataset.languages).toBe("en,de");
  });
});
