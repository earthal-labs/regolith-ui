import { describe, expect, it } from "vitest";
import { featureSummary } from "./FeatureInfo";

const feature = { properties: { g: "48", n: "Texas", area: 10 }, state: { solar_kwh_kw: 3.41 } };

describe("featureSummary", () => {
  it("names a feature by the join's label and leaves the label and key out of the rows", () => {
    const s = featureSummary(feature, { key: "g", label: "n" });
    expect(s.name).toBe("Texas");
    expect(s.featureKey).toBe("48");
    expect(s.rows).toEqual([
      ["solar_kwh_kw", 3.41],
      ["area", 10],
    ]);
  });

  it("lists every property when there is no label, joined values first", () => {
    const s = featureSummary(feature, { key: "g" });
    expect(s.name).toBeUndefined();
    expect(s.rows.map(([k]) => k)).toEqual(["solar_kwh_kw", "g", "n", "area"]);
  });

  it("keeps the rows when the label is empty, and caps them", () => {
    const s = featureSummary({ properties: { g: "1", n: "" } }, { key: "g", label: "n" }, 1);
    expect(s.name).toBeUndefined();
    expect(s.rows).toEqual([["g", "1"]]);
  });
});
