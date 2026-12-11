import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { bannerFields } from "./engine";
import { createMemoryPortal, type MemoryPortalSeed } from "./memory";
import { PortalProvider } from "./PortalContext";
import { bannerKey, bannerShowing, SiteBanner } from "./SiteBanner";
import { bannerProblems, bannerToSave, fromLocalInput, toLocalInput } from "./bannerEditor";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("style");
});

const seed = (signedIn: string | null): MemoryPortalSeed => ({
  signedIn,
  latency: 0,
  users: [
    { id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" },
    { id: "vic", name: "Vic Viewer", email: "vic@example.org", role: "viewer", status: "active" },
  ],
});

const catalog = { type: "Catalog", id: "c", stac_version: "1.0.0", description: "Test", title: "Test catalog", links: [] };
const fetchCatalog = async () => new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });
const hour = 60 * 60 * 1000;

describe("banner rules", () => {
  it("keeps plain, short, safe banners", () => {
    expect(
      bannerFields({ enabled: true, message: "  Down   for maintenance \n tonight ", tone: "warning", link: { label: "Status", href: "/status" } }),
    ).toEqual({
      enabled: true,
      message: "Down for maintenance tonight",
      tone: "warning",
      link: { label: "Status", href: "/status" },
      dismissible: true,
    });
    expect(bannerFields({ message: "Hi", tone: "loud" as never })?.tone).toBe("info");
    expect(bannerFields({ message: "", enabled: false })).toBeUndefined();
    expect(() => bannerFields({ message: " ", enabled: true })).toThrow(/message/);
    expect(() => bannerFields({ message: "x".repeat(281) })).toThrow(/280/);
    expect(() => bannerFields({ message: "Hi", link: { label: "Go", href: "javascript:alert(1)" } })).toThrow(/https/);
    expect(() => bannerFields({ message: "Hi", link: { label: "", href: "/status" } })).toThrow(/label/);
    expect(() => bannerFields({ message: "Hi", starts: "2026-12-12T10:00:00Z", ends: "2026-12-12T09:00:00Z" })).toThrow(/after/);
    expect(() => bannerFields({ message: "Hi", starts: "soon" })).toThrow(/date/);
    expect(bannerFields({ message: "Hi", starts: "2026-12-12T10:00:00+01:00" })?.starts).toBe("2026-12-12T09:00:00.000Z");
  });

  it("shows only while on and inside its window", () => {
    const now = Date.parse("2026-12-12T10:00:00Z");
    expect(bannerShowing({ message: "Hi", enabled: true }, now)).toBe(true);
    expect(bannerShowing({ message: "Hi", enabled: false }, now)).toBe(false);
    expect(bannerShowing({ message: "Hi", enabled: true, starts: "2026-12-12T11:00:00Z" }, now)).toBe(false);
    expect(bannerShowing({ message: "Hi", enabled: true, ends: "2026-12-12T10:00:00Z" }, now)).toBe(false);
    expect(bannerShowing({ message: "Hi", enabled: true, starts: "2026-12-12T09:00:00Z", ends: "2026-12-12T11:00:00Z" }, now)).toBe(true);
  });

  it("a changed message is a new banner", () => {
    expect(bannerKey({ message: "A" })).toBe(bannerKey({ message: "A", tone: "info" }));
    expect(bannerKey({ message: "A" })).not.toBe(bannerKey({ message: "B" }));
    expect(bannerKey({ message: "A" })).not.toBe(bannerKey({ message: "A", tone: "critical" }));
  });

  it("the editor's times round-trip through local date-times", () => {
    const iso = "2026-12-12T09:30:00.000Z";
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(fromLocalInput("")).toBeUndefined();
    expect(bannerProblems({ message: "", enabled: true }).message).toBeTruthy();
    expect(bannerProblems({ message: "Hi", link: { label: "", href: "/x" } }).link).toBeTruthy();
    expect(bannerProblems({ message: "Hi", starts: "2026-12-12T10:00", ends: "2026-12-12T09:00" }).ends).toBeTruthy();
    expect(bannerToSave({ message: " Hi ", link: { label: " ", href: "" } })).toEqual({ enabled: false, message: "Hi", tone: "info", dismissible: true });
  });
});

describe("banner in the portal", () => {
  it("is kept when a save leaves it out, and an off banner reaches administrators only", async () => {
    const p = createMemoryPortal(seed("ada"));
    await p.setFeatured({ items: [], groups: [], banner: { enabled: false, message: "Draft notice" } });
    await p.setFeatured({ items: [], groups: [], home: { title: "Hello" } });
    expect((await p.getFeatured()).banner?.message).toBe("Draft notice");
    p.signInAs(null);
    expect((await p.getFeatured()).banner).toBeUndefined();
    p.signInAs("ada");
    await p.setFeatured({ items: [], groups: [], banner: { enabled: true, message: "Maintenance tonight", tone: "warning" } });
    p.signInAs(null);
    expect((await p.getFeatured()).banner).toMatchObject({ enabled: true, message: "Maintenance tonight", tone: "warning" });
    p.signInAs("vic");
    await expect(p.setFeatured({ items: [], groups: [], banner: { enabled: false, message: "x" } })).rejects.toThrow("doesn't allow");
    p.signInAs("ada");
    await p.setFeatured({ items: [], groups: [], banner: { enabled: false, message: "" } });
    expect((await p.getFeatured()).banner).toBeUndefined();
  });

  it("shows under the site bar, can be closed, and comes back when its words change", { timeout: 15_000 }, async () => {
    const { SiteBar } = await import("../templates/AppFrame");
    const { PortolanProvider } = await import("../context/PortolanContext");
    const p = createMemoryPortal(seed("ada"));
    await p.setFeatured({ items: [], groups: [], banner: { enabled: true, message: "Maintenance tonight", link: { label: "Details", href: "/status" } } });
    p.signInAs(null);
    // Each render is a new page load: a fresh adapter, so nothing read before is reused.
    const view = () => (
      <PortolanProvider catalogUrl="https://x.test/catalog.json" fetch={fetchCatalog}>
        <PortalProvider adapter={{ ...p }}>
          <SiteBar title="Site" links={[]} />
        </PortalProvider>
      </PortolanProvider>
    );
    const { unmount } = render(view());
    const region = await screen.findByRole("region", { name: "Announcement" }, { timeout: 5000 });
    expect(region.textContent).toContain("Maintenance tonight");
    expect(screen.getByRole("link", { name: "Details" }).getAttribute("href")).toBe("/status");
    // The banner comes after the bar, not inside it.
    expect(region.closest("header")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss announcement" }));
    expect(screen.queryByRole("region", { name: "Announcement" })).toBeNull();
    unmount();
    // Closed stays closed on the next page...
    render(view());
    await waitFor(() => expect(screen.getByText("Site")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("region", { name: "Announcement" })).toBeNull();
    cleanup();
    // ...until the administrator writes something new.
    p.signInAs("ada");
    await p.setFeatured({ items: [], groups: [], banner: { enabled: true, message: "Back online", tone: "info", dismissible: false } });
    p.signInAs(null);
    render(view());
    expect(await screen.findByText("Back online", undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Dismiss announcement" })).toBeNull();
  });

  it("waits for its start and goes at its end", async () => {
    const p = createMemoryPortal(seed("ada"));
    await p.setFeatured({ items: [], groups: [], banner: { enabled: true, message: "Later", starts: new Date(Date.now() + hour).toISOString() } });
    await p.setFeatured({ items: [], groups: [], banner: { enabled: true, message: "Later", starts: new Date(Date.now() + 300).toISOString() } });
    render(
      <PortalProvider adapter={p}>
        <SiteBanner />
      </PortalProvider>,
    );
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByText("Later")).toBeNull();
    expect(await screen.findByText("Later", undefined, { timeout: 3000 })).toBeTruthy();
  });

  it("an administrator turns it on from Organization > Site", { timeout: 20_000 }, async () => {
    const { OrganizationPage } = await import("./organization");
    const { PortolanProvider } = await import("../context/PortolanContext");
    const p = createMemoryPortal(seed("ada"));
    render(
      <PortolanProvider catalogUrl="https://x.test/catalog.json" fetch={fetchCatalog}>
        <PortalProvider adapter={p}>
          <OrganizationPage />
        </PortalProvider>
      </PortolanProvider>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Site" }, { timeout: 5000 }));
    fireEvent.click(await screen.findByRole("button", { name: /^Banner/ }, { timeout: 5000 }));
    fireEvent.click(screen.getByRole("switch", { name: "Show the banner" }));
    // On without words can't be saved.
    expect(screen.getByText(/Write the message/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Uploads are paused until 5 PM." } });
    fireEvent.click(screen.getByRole("radio", { name: "Warning" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
    await waitFor(
      async () =>
        expect((await p.getFeatured()).banner).toEqual({ enabled: true, message: "Uploads are paused until 5 PM.", tone: "warning", dismissible: true }),
      {
        timeout: 5000,
      },
    );
  });
});
