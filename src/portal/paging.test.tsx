import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import type { FetchLike } from "../catalog/load";
import { PortolanProvider } from "../context/PortolanContext";
import { usePaged } from "../ui/Pagination";
import { ActivityLog, activityCsv } from "./activity";
import { MyContent } from "./content";
import { createMemoryPortal } from "./memory";
import { PortalProvider } from "./PortalContext";

afterEach(cleanup);

const COUNTIES = "boundaries/us-counties";

describe("usePaged", () => {
  function List({ n, size }: { n: number; size: number }) {
    const [q, setQ] = useState("");
    const items = Array.from({ length: n }, (_, i) => `item ${i + 1}`).filter((x) => x.includes(q));
    const page = usePaged(items, size, "Item pages", q);
    return (
      <>
        <input aria-label="q" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul>
          {page.items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        {page.pagination}
      </>
    );
  }

  it("shows one page at a time, and goes back to the first page when the search changes", () => {
    render(<List n={25} size={10} />);
    expect(screen.getAllByRole("listitem").filter((li) => li.textContent?.startsWith("item"))).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByText("item 25")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("q"), { target: { value: "1" } });
    expect(screen.getByText("item 1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Page 1" }).getAttribute("aria-current")).toBe("page");
  });

  it("writes a page number as its name says it, past a thousand too", () => {
    render(<List n={48_000} size={1} />);
    const last = screen.getByRole("button", { name: "Page 48,000" });
    expect(last.textContent).toBe("48,000");
  });

  it("draws no control when everything fits", () => {
    render(<List n={5} size={10} />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("MyContent", () => {
  // The fixtures, with a map the catalog publishes from the counties.
  const withMap: FetchLike = async (url, init) => {
    const res = await fixtureFetch(url, init);
    if (String(url) !== `${BASE}catalog.json`) return res;
    const json = await res.json();
    json["regolith:webmaps"] = [{ id: "counties-map", title: "Counties map", layers: [{ collection: COUNTIES }] }];
    return new Response(JSON.stringify(json), { status: 200, headers: { "content-type": "application/json" } });
  };

  it("counts a catalog map built only from your layers as yours", async () => {
    const adapter = createMemoryPortal({
      signedIn: "ada",
      users: [{ id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" }],
      items: { [COUNTIES]: { owner: "ada", access: "public", groups: [] } },
    });
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={withMap}>
        <PortalProvider adapter={adapter}>
          <MyContent />
        </PortalProvider>
      </PortolanProvider>,
    );
    expect(await screen.findByText("Counties map")).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toHaveLength(2));
  });
});

describe("ActivityLog", () => {
  it("opens on the last 30 days and reaches further back on request", async () => {
    const adapter = createMemoryPortal({
      signedIn: "ada",
      users: [{ id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" }],
    });
    const day = 86_400_000;
    const now = Date.now();
    adapter.listActivity = async ({ since } = {}) =>
      [
        {
          at: new Date(now - 2 * day).toISOString(),
          action: "group.create",
          actor: { id: "ada", name: "Ada Admin" },
          target: { kind: "group", id: "g", name: "Recent group" },
        },
        {
          at: new Date(now - 60 * day).toISOString(),
          action: "group.create",
          actor: { id: "ada", name: "Ada Admin" },
          target: { kind: "group", id: "o", name: "Old group" },
        },
      ].filter((a) => !since || Date.parse(a.at) >= Date.parse(since)) as Awaited<ReturnType<NonNullable<typeof adapter.listActivity>>>;
    render(
      <PortalProvider adapter={adapter}>
        <ActivityLog />
      </PortalProvider>,
    );
    expect(await screen.findByText(/Recent group/)).toBeTruthy();
    expect(screen.queryByText(/Old group/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "90" } });
    expect(await screen.findByText(/Old group/)).toBeTruthy();
    // What's shown downloads as a CSV file.
    const saved: Blob[] = [];
    URL.createObjectURL = (b: Blob) => (saved.push(b), "blob:x");
    URL.revokeObjectURL = () => undefined;
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    const text = await saved[0]!.text();
    expect(text.split("\r\n")[0]).toBe("time,actor,actor_id,action,target,target_id,target_kind,detail,summary");
    expect(text).toContain("Old group");
    expect(text).toContain("Recent group");
  });

  it("writes CSV that a spreadsheet won't run as a formula", () => {
    const csv = activityCsv([
      { at: "2026-12-01T00:00:00.000Z", action: "group.create", actor: { id: "x", name: "=HYPERLINK(1)" }, target: { kind: "group", id: "g", name: "A, B" } },
    ]);
    expect(csv.split("\r\n")[1]).toBe(`2026-12-01T00:00:00.000Z,'=HYPERLINK(1),x,group.create,"A, B",g,group,,"'=HYPERLINK(1) created the group A, B"`);
  });
});

describe("copy buttons", () => {
  it("show success on the button itself, with no text added beside it", async () => {
    const { ShareButton } = await import("../tools/ShareLink");
    const { CopyField } = await import("../ui/CopyField");
    const written: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void written.push(t) } });
    render(
      <>
        <ShareButton />
        <CopyField label="Map link" value="https://example.org/map" />
      </>,
    );
    const share = screen.getByRole("button", { name: "Copy link to this view" });
    fireEvent.click(share);
    await waitFor(() => expect(share.className).toContain("rgl-button--done"));
    expect(share.textContent).toBe("Copy link to this view");
    // The only new words are for screen readers.
    expect(screen.getByText("Link copied").className).toContain("rgl-visually-hidden");
    const field = screen.getByRole("button", { name: "Copy map link" });
    fireEvent.click(field);
    await waitFor(() => expect(field.className).toContain("rgl-button--done"));
    expect(field.textContent).toBe("Copy");
    expect(written).toEqual([window.location.href, "https://example.org/map"]);
  });
});
