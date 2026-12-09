import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { groupTimes, isSummaryItem, periodKey, stepItems } from "../catalog/time";
import type { PortolanItem } from "../catalog/types";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { PeriodTimeSlider } from "./PeriodTimeSlider";

afterEach(cleanup);

const hours = ["2026-12-07T22:00:00Z", "2026-12-07T23:00:00Z", "2026-12-08T00:00:00Z", "2026-12-08T01:00:00Z", "2026-12-08T02:00:00Z"];

function Probe({ onValue }: { onValue: (v: PortolanContextValue) => void }) {
  const v = usePortolan();
  useEffect(() => {
    onValue(v);
  });
  return null;
}

describe("time periods", () => {
  it("groups times by day in a time zone", () => {
    expect(periodKey("2026-12-08T02:00:00Z", "day")).toBe("2026-12-08");
    expect(periodKey("2026-12-08T02:00:00Z", "day", "America/New_York")).toBe("2026-12-07");
    expect(groupTimes(hours, "day").map(([k, t]) => [k, t.length])).toEqual([
      ["2026-12-07", 2],
      ["2026-12-08", 3],
    ]);
  });

  it("treats items covering a whole day as summaries, not steps", () => {
    const item = (id: string, start: string, end?: string) => ({ id, url: id, assets: [], raw: {}, start, end }) as PortolanItem;
    const items = [item("d", "2026-12-08T00:00:00Z", "2026-12-08T23:59:59Z"), item("h0", "2026-12-08T00:00:00Z"), item("h1", "2026-12-08T01:00:00Z")];
    expect(isSummaryItem(items[0]!, "day")).toBe(true);
    expect(stepItems(items, "day").map((i) => i.id)).toEqual(["h0", "h1"]);
  });
});

describe("PeriodTimeSlider", () => {
  it("picks a day, steps through its hours, and toggles the whole-day view", async () => {
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
        <PeriodTimeSlider times={hours} summary />
        <Probe onValue={(v) => (ctx = v)} />
      </PortolanProvider>,
    );
    // Starts on the latest day, in the whole-day view.
    await waitFor(() => expect(ctx.time).toBe("2026-12-08T00:00:00.000Z"));
    const allDay = screen.getByRole("button", { name: "All day" });
    expect(allDay.getAttribute("aria-pressed")).toBe("true");
    expect(ctx.timeSummary).toEqual({ period: "day", timeZone: "UTC" });

    const days = screen.getAllByRole("button", { pressed: false }).filter((b) => b.className.includes("rgl-ptime__period"));
    expect(days).toHaveLength(1);
    act(() => fireEvent.click(allDay));
    expect(ctx.timeSummary).toBeNull();
    act(() => fireEvent.change(screen.getByRole("slider", { name: "Hour" }), { target: { value: "1" } }));
    expect(ctx.time).toBe("2026-12-08T01:00:00.000Z");
    expect(screen.getByRole("slider", { name: "Hour" }).getAttribute("aria-valuetext")).toBe("1 AM");

    // Another day keeps the position within the day where it can.
    act(() => fireEvent.click(days[0]!));
    expect(ctx.time).toBe("2026-12-07T23:00:00.000Z");
    expect(screen.getByRole("slider", { name: "Hour" })).toBeTruthy();
  });
});
