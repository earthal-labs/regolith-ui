import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { groupByTime, type TableJoin } from "../catalog/table";
import { stepIndexAt } from "../catalog/time";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { dayMidpoint, FeatureTimeline } from "./FeatureTimeline";
import { joinedValuesAt } from "./useTableJoin";

// A daily table (one row per county per day, at midnight UTC), as the weather app's forecast/counties publishes.
const rows = ["2026-12-09", "2026-12-10", "2026-12-11"].flatMap((d, i) => [
  { GEOID: "48453", day: `${d}T00:00:00Z`, solar: 3.5 + i },
  { GEOID: "48491", day: `${d}T00:00:00Z`, solar: 1 },
]);
vi.mock("../catalog/table", async (importOriginal) => {
  const real = await importOriginal<typeof import("../catalog/table")>();
  return { ...real, loadJoinTable: async () => real.groupByTime(rows, "day") };
});

afterEach(cleanup);

const join: TableJoin = { url: "x.parquet", key: "GEOID", timeColumn: "day", color: { column: "solar", stops: [[0, "#00f"]] } };

function Setup({ onValue }: { onValue: (v: PortolanContextValue) => void }) {
  const ctx = usePortolan();
  useEffect(() => {
    ctx.setJoin("counties", join);
  }, [ctx.setJoin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onValue(ctx);
  });
  return null;
}

describe("a daily table under an hourly slider (issue #41)", () => {
  it("highlights the day the map shows, not the nearest midnight", async () => {
    let ctx!: PortolanContextValue;
    // Thu 10, 9 PM UTC: nearest midnight is Fri 11, but the step is Thu 10 (this test runs in UTC).
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialTime="2026-12-10T21:00:00.000Z">
        <Setup onValue={(v) => (ctx = v)} />
        <FeatureTimeline collectionId="counties" featureKey="48453" unit="kWh/kW" format={(t) => t.slice(0, 10)} />
      </PortolanProvider>,
    );
    await waitFor(() => expect(screen.getAllByRole("row").length).toBe(4));
    const current = screen.getAllByRole("row").find((r) => r.getAttribute("aria-current") === "true");
    expect(current?.textContent).toBe("2026-12-104.5");
    // Picking a day goes to the middle of it, so the slider lands inside that day.
    act(() => fireEvent.click(screen.getByRole("button", { name: "Show 2026-12-11 on the map" })));
    expect(ctx.time).toBe(dayMidpoint("2026-12-11T00:00:00Z"));
    expect(screen.getAllByRole("row").find((r) => r.getAttribute("aria-current") === "true")?.textContent).toBe("2026-12-115.5");
  });

  it("gives the popup the values of the step the map shows", () => {
    const table = groupByTime(rows, "day");
    expect(joinedValuesAt(join, table, "48453", "2026-12-10T21:00:00Z")).toEqual({ solar: 4.5 });
    expect(joinedValuesAt(join, table, 48453, "2026-12-09T03:00:00Z")).toEqual({ solar: 3.5 });
    expect(joinedValuesAt(join, table, "00000", "2026-12-10T21:00:00Z")).toBeUndefined();
  });

  it("puts an evening on the viewer's own day", () => {
    const days = ["2026-12-09T00:00:00Z", "2026-12-10T00:00:00Z", "2026-12-11T00:00:00Z"];
    // Thu 10, 9 PM in Seattle is Fri 05:00 UTC.
    expect(stepIndexAt(days, "2026-12-11T05:00:00Z", "America/Los_Angeles")).toBe(1);
    expect(stepIndexAt(days, "2026-12-11T05:00:00Z", "UTC")).toBe(2);
  });
});
