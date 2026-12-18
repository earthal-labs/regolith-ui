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

  it("shows Arabic right to left, and the other scripts left to right", async () => {
    const { container, unmount } = render(
      <I18nProvider language="ar-EG">
        <Probe />
      </I18nProvider>,
    );
    expect(await screen.findByText("لا توجد طبقات مفعّلة")).toBeTruthy();
    expect(container.querySelector(".rgl-i18n")?.getAttribute("dir")).toBe("rtl");
    expect(container.querySelector(".rgl-i18n")?.getAttribute("lang")).toBe("ar");
    unmount();
    const ja = render(
      <I18nProvider language="ja-JP">
        <Probe />
      </I18nProvider>,
    );
    expect(await screen.findByText("表示中のレイヤーはありません")).toBeTruthy();
    expect(ja.container.querySelector(".rgl-i18n")?.getAttribute("dir")).toBe("ltr");
  });

  it("keeps untranslated text off the screen while a pack loads", async () => {
    const { container } = render(
      <I18nProvider language="de">
        <Probe />
      </I18nProvider>,
    );
    const wrapper = container.querySelector<HTMLElement>(".rgl-i18n")!;
    // First paint: the English is in the page (children are mounted, so their data loads) but nobody sees it.
    expect(screen.getByText("No layers on")).toBeTruthy();
    expect(wrapper.style.visibility).toBe("hidden");
    expect(wrapper.getAttribute("aria-busy")).toBe("true");
    expect(await screen.findByText("Keine Layer eingeschaltet")).toBeTruthy();
    expect(wrapper.style.visibility).toBe("");
    expect(wrapper.hasAttribute("aria-busy")).toBe(false);
  });

  it("goes from one language to the next without passing through English", async () => {
    const seen: string[] = [];
    function Log() {
      const { t } = useI18n();
      seen.push(t("legend.empty"));
      return null;
    }
    const app = (language: string) => (
      <I18nProvider language={language}>
        <Probe />
        <Log />
      </I18nProvider>
    );
    const { container, rerender } = render(app("de"));
    await screen.findByText("Keine Layer eingeschaltet");
    seen.length = 0;
    rerender(app("fr"));
    // German stays, marked as German and in view, until the French arrives.
    expect(screen.getByText("Keine Layer eingeschaltet")).toBeTruthy();
    expect(container.querySelector<HTMLElement>(".rgl-i18n")!.getAttribute("lang")).toBe("de");
    expect(container.querySelector<HTMLElement>(".rgl-i18n")!.style.visibility).toBe("");
    expect(await screen.findByText("Aucune couche affichée")).toBeTruthy();
    expect(container.querySelector<HTMLElement>(".rgl-i18n")!.getAttribute("lang")).toBe("fr");
    expect(seen).not.toContain("No layers on");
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
    expect(p.dataset.languages).toBe("en,de,fr,es,pt,zh,ja,ar,hi,it");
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
