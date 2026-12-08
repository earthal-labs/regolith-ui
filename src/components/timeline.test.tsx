import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { FeatureTimeline } from "./FeatureTimeline";

vi.mock("../catalog/table", async (importOriginal) => {
  const real = await importOriginal<typeof import("../catalog/table")>();
  const rows = [0, 1, 2].flatMap((h) => [
    { GEOID: "53067", time: `2026-12-08T0${h}:00:00Z`, temp: -2 + h * 3 },
    { GEOID: "53033", time: `2026-12-08T0${h}:00:00Z`, temp: 10 },
  ]);
  return { ...real, loadJoinTable: async () => real.groupByTime(rows, "time") };
});

afterEach(cleanup);

function Setup({ onValue }: { onValue: (v: PortolanContextValue) => void }) {
  const ctx = usePortolan();
  useEffect(() => {
    ctx.setJoin("counties", { url: "x.parquet", key: "GEOID", timeColumn: "time", color: { column: "temp", stops: [[0, "#00f"]] } });
  }, [ctx.setJoin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onValue(ctx);
  });
  return null;
}

describe("FeatureTimeline", () => {
  it("charts one feature's values over time and sets the time on click", async () => {
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialTime="2026-12-08T01:00:00.000Z">
        <Setup onValue={(v) => (ctx = v)} />
        <FeatureTimeline collectionId="counties" featureKey="53067" unit="°C" format={(t) => t.slice(11, 16)} />
      </PortolanProvider>,
    );
    await waitFor(() => expect(screen.getByRole("figure", { name: "temp over time" })).toBeTruthy());
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual(["00:00-2 °C", "01:001 °C", "02:004 °C"]);
    expect(rows[1]!.getAttribute("aria-current")).toBe("true");
    act(() => fireEvent.click(screen.getByRole("button", { name: "Show 02:00 on the map" })));
    expect(ctx.time).toBe("2026-12-08T02:00:00.000Z");
  });
});
