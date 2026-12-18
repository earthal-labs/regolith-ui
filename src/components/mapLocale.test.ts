import { describe, expect, it } from "vitest";
import { localizeTextField, mapLocale } from "./mapLocale";
import { en } from "../i18n/messages";
import { translate } from "../i18n/core";

describe("localizeTextField", () => {
  it("prefers the reader's language and keeps the basemap's label as the fallback", () => {
    const field = ["coalesce", ["get", "name_en"], ["get", "name"]];
    expect(localizeTextField(field, "de")).toEqual(["coalesce", ["get", "name:de"], field]);
  });

  it("turns a two-script template into an expression inside the fallback", () => {
    expect(localizeTextField("{name:latin}\n{name:nonlatin}", "fr")).toEqual([
      "coalesce",
      ["get", "name:fr"],
      ["concat", ["coalesce", ["get", "name:latin"], ""], "\n", ["coalesce", ["get", "name:nonlatin"], ""]],
    ]);
  });

  it("leaves labels that read no place name, and rich-text labels, alone", () => {
    expect(localizeTextField("{ref}", "de")).toBe("{ref}");
    expect(localizeTextField(["get", "ele"], "de")).toEqual(["get", "ele"]);
    const rich = ["format", ["get", "name"], {}];
    expect(localizeTextField(rich, "de")).toBe(rich);
  });
});

describe("mapLocale", () => {
  it("gives MapLibre every control string from the interface text", () => {
    const t = Object.assign((k: keyof typeof en) => translate(k, undefined, undefined, "en"), { locale: "en" });
    const strings = mapLocale(t);
    expect(strings["NavigationControl.ZoomIn"]).toBe("Zoom in");
    expect(Object.values(strings).every((v) => v && !v.includes("."))).toBe(true);
  });
});
