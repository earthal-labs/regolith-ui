import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Can } from "../auth/components";
import { claimValues, decodeClaims } from "../oidc";
import { acceptsFile, FileDrop } from "../ui/FileDrop";
import { Stepper } from "../ui/Stepper";
import { GroupsBrowser } from "./groups";
import { createMemoryPortal, type MemoryPortalSeed } from "./memory";
import { PortalError } from "./types";
import { MembersTable } from "./members";
import { CatalogPanel } from "./catalogPanel";
import { OrganizationPage } from "./organization";
import { I18nProvider } from "../i18n/I18n";
import { PortalProvider } from "./PortalContext";
import { ShareDialog } from "./ShareDialog";

afterEach(cleanup);

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

const seed = (signedIn: string | null): MemoryPortalSeed => ({
  signedIn,
  users: [
    { id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" },
    { id: "cora", name: "Cora Contributor", email: "cora@example.org", role: "contributor", status: "active" },
    { id: "vic", name: "Vic Viewer", email: "vic@example.org", role: "viewer", status: "active" },
  ],
  groups: [
    { id: "secret", title: "Secret project", owner: "ada", access: "private", join: "invite" },
    { id: "staff", title: "Staff", owner: "ada", access: "org", join: "open", members: [{ userId: "cora", role: "member" }] },
  ],
  items: { parcels: { owner: "cora", access: "private", groups: [] } },
});

describe("Stepper", () => {
  it("marks the current step and lets done steps go back", () => {
    const picked: number[] = [];
    render(
      <Stepper
        steps={[
          { id: "a", label: "Source" },
          { id: "b", label: "Check" },
          { id: "c", label: "Details" },
        ]}
        current={1}
        onStepClick={(i) => picked.push(i)}
      />,
    );
    expect(screen.getByText("Check").closest("li")).toHaveProperty("ariaCurrent", "step");
    fireEvent.click(screen.getByRole("button", { name: /Source/ }));
    expect(picked).toEqual([0]);
    expect(screen.queryByRole("button", { name: /Details/ })).toBeNull();
  });
});

describe("FileDrop", () => {
  it("matches extensions and MIME types", () => {
    expect(acceptsFile({ name: "a.ZIP", type: "" }, ".zip,.tif")).toBe(true);
    expect(acceptsFile({ name: "a.png", type: "image/png" }, "image/*")).toBe(true);
    expect(acceptsFile({ name: "a.csv", type: "text/csv" }, ".zip")).toBe(false);
    expect(acceptsFile({ name: "a.csv", type: "text/csv" }, undefined)).toBe(true);
  });
  it("adds dropped files, refuses the wrong type, replaces same names", () => {
    let files: File[] = [];
    const { rerender } = render(<FileDrop files={files} onChange={(f) => (files = f)} accept=".zip" />);
    const zone = screen.getByText("Drag files here").parentElement!;
    const drop = (list: File[]) => fireEvent.drop(zone, { dataTransfer: { files: list } });
    drop([new File(["1"], "a.zip"), new File(["x"], "notes.txt")]);
    expect(files.map((f) => f.name)).toEqual(["a.zip"]);
    expect(screen.getByRole("status").textContent).toContain("notes.txt isn't a type this accepts");
    rerender(<FileDrop files={files} onChange={(f) => (files = f)} accept=".zip" />);
    drop([new File(["22"], "a.zip")]);
    expect(files).toHaveLength(1);
    expect(files[0]!.size).toBe(2);
  });
});

describe("OIDC claims", () => {
  it("reads roles from arrays, strings and nested claims", () => {
    expect(claimValues({ "cognito:groups": ["admins", "staff"] }, "cognito:groups")).toEqual(["admins", "staff"]);
    expect(claimValues({ realm_access: { roles: ["a"] } }, "realm_access.roles")).toEqual(["a"]);
    expect(claimValues({ roles: "a, b c" }, "roles")).toEqual(["a", "b", "c"]);
    expect(claimValues({}, "roles")).toEqual([]);
    expect(claimValues({ roles: ["a"] }, undefined)).toEqual([]);
  });
  it("decodes a token's claims without throwing on junk", () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ sub: "1", name: "Zoë" }));
    const part = btoa(String.fromCharCode(...bytes)).replace(/=+$/, "");
    expect(decodeClaims(`x.${part}.y`)).toEqual({ sub: "1", name: "Zoë" });
    expect(decodeClaims("nonsense")).toEqual({});
  });
});

describe("portal components", () => {
  it("Can shows children by privilege", async () => {
    const portal = createMemoryPortal(seed("cora"));
    render(
      <PortalProvider adapter={portal}>
        <Can privilege="groups:create">create</Can>
        <Can privilege="members:manage" fallback={<span>no admin</span>}>
          admin
        </Can>
      </PortalProvider>,
    );
    await screen.findByText("create");
    expect(screen.getByText("no admin")).toBeTruthy();
  });

  it("ShareDialog offers only the levels and groups the person may use", async () => {
    const portal = createMemoryPortal(seed("cora"));
    render(
      <PortalProvider adapter={portal}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels" />
      </PortalProvider>,
    );
    // The form renders switched off while the sharing loads, so wait for it to settle before judging what is allowed.
    await screen.findByRole("checkbox", { name: "Staff" });
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Organization/ })).toHaveProperty("disabled", false));
    expect(screen.getByRole("radio", { name: /^Everyone/ })).toHaveProperty("disabled", true);
    expect(screen.queryByText("Secret project")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /^Organization/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Staff" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
    portal.signInAs("ada");
    await waitFor(async () => expect(await portal.getSharing("parcels")).toMatchObject({ access: "org", groups: ["staff"] }));
  });

  it("ShareDialog says when hiding an item leaves its files public", async () => {
    const portal = createMemoryPortal(seed("cora"));
    const listingOnly = { ...portal, getSharing: async (id: string) => ({ ...(await portal.getSharing(id))!, filesPublic: true }) };
    render(
      <PortalProvider adapter={listingOnly}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels" />
      </PortalProvider>,
    );
    expect(await screen.findByText(/its files stay public/)).toBeTruthy();
    cleanup();
    render(
      <PortalProvider adapter={portal}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels" />
      </PortalProvider>,
    );
    await screen.findByRole("checkbox", { name: "Staff" });
    expect(screen.queryByText(/its files stay public/)).toBeNull();
  });

  it("ShareDialog offers to protect a hidden item's files when the backend can, and sends the choice", async () => {
    const portal = createMemoryPortal(seed("cora"));
    const sent: unknown[] = [];
    const protectable = {
      ...portal,
      getSharing: async (id: string) => ({ ...(await portal.getSharing(id))!, filesPublic: true, protectFiles: false }),
      setSharing: async (id: string, next: Parameters<typeof portal.setSharing>[1]) => (sent.push(next), portal.setSharing(id, next)),
    };
    render(
      <PortalProvider adapter={protectable}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels" />
      </PortalProvider>,
    );
    const box = await screen.findByRole("checkbox", { name: /Protect its files too/ });
    expect(screen.getByText(/its files stay public/)).toBeTruthy();
    fireEvent.click(box);
    // Protected files aren't public, so the notice that says they are goes.
    expect(screen.queryByText(/its files stay public/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual([{ access: "private", groups: [], protectFiles: true }]));
    cleanup();
    // A public item has nothing to protect, and a backend that can't protect files offers no choice.
    render(
      <PortalProvider adapter={portal}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels" />
      </PortalProvider>,
    );
    await screen.findByRole("checkbox", { name: "Staff" });
    expect(screen.queryByRole("checkbox", { name: /Protect its files/ })).toBeNull();
  });

  it("ShareDialog lists a web map's narrower layers and shares them too only when asked", async () => {
    const portal = createMemoryPortal(seed("cora"));
    const sent: unknown[] = [];
    const maps = {
      ...portal,
      setSharing: async (id: string, next: Parameters<typeof portal.setSharing>[1]) => {
        sent.push(next);
        if (!next.shareLayers) throw new PortalError("Share its layers first.", 409, [{ id: "wells", title: "Wells", access: "private" }]);
        return portal.setSharing(id, next);
      },
    };
    const closed: string[] = [];
    render(
      <PortalProvider adapter={maps}>
        <ShareDialog open onClose={() => closed.push("closed")} itemId="parcels" itemTitle="Parcels map" />
      </PortalProvider>,
    );
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Owner only/ })).toHaveProperty("checked", true));
    fireEvent.click(screen.getByRole("radio", { name: /^Organization/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(document.querySelector(".rgl-share__layers")?.textContent).toBe("Wells (Owner only)"));
    expect(closed).toEqual([]);
    fireEvent.click(await screen.findByRole("button", { name: "Share the layers too" }, { timeout: 5000 }));
    await waitFor(() => expect(closed).toEqual(["closed"]));
    expect(sent).toEqual([
      { access: "org", groups: [] },
      { access: "org", groups: [], shareLayers: true },
    ]);
  });

  it("ShareDialog keeps a choice made the moment the form appears", async () => {
    const portal = createMemoryPortal(seed("cora"));
    // Click as the loaded form is first drawn, before anything scheduled after that draw has run. The form once copied
    // the item's sharing in an effect, which then overwrote the click: Save stayed off and a test here failed under load.
    const clicked = new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        const own = screen.queryByRole<HTMLInputElement>("radio", { name: /^Owner only/ });
        if (!own?.checked) return;
        observer.disconnect();
        fireEvent.click(screen.getByRole("radio", { name: /^Organization/ }));
        resolve();
      });
      observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    render(
      <PortalProvider adapter={portal}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels map" />
      </PortalProvider>,
    );
    await clicked;
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.getByRole("radio", { name: /^Organization/ })).toHaveProperty("checked", true);
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", false);
  });

  it("ShareDialog keeps its size while the sharing loads: the same form, switched off, nothing picked", async () => {
    const portal = createMemoryPortal(seed("cora"));
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const slow = { ...portal, getSharing: async (id: string) => (await gate, portal.getSharing(id)) };
    render(
      <PortalProvider adapter={slow}>
        <ShareDialog open onClose={() => {}} itemId="parcels" itemTitle="Parcels" />
      </PortalProvider>,
    );
    const org = await screen.findByRole("radio", { name: /^Organization/ });
    expect(org).toHaveProperty("checked", false);
    expect(org.closest("fieldset")).toHaveProperty("disabled", true);
    await act(async () => release());
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Owner only/ })).toHaveProperty("checked", true));
    expect(org.closest("fieldset")).toHaveProperty("disabled", false);
  });

  it("GroupsBrowser never shows a private group to a non-member", async () => {
    const portal = createMemoryPortal(seed("vic"));
    render(
      <PortalProvider adapter={portal}>
        <GroupsBrowser />
      </PortalProvider>,
    );
    await screen.findByText("You aren't in any groups");
    fireEvent.click(screen.getByRole("button", { name: "Browse all groups" }));
    await screen.findByText("Staff");
    expect(screen.queryByText("Secret project")).toBeNull();
    expect(screen.queryByRole("button", { name: /Create group/ })).toBeNull();
  });

  it("MembersTable gives administrators roles and actions, and viewers only names", async () => {
    const admin = render(
      <PortalProvider adapter={createMemoryPortal(seed("ada"))}>
        <MembersTable />
      </PortalProvider>,
    );
    const table = await admin.findByRole("table");
    expect(within(table).getByText("cora@example.org")).toBeTruthy();
    expect(within(table).getByRole("combobox", { name: "Role of Vic Viewer" })).toBeTruthy();
    expect(admin.getByRole("button", { name: /Invite members/ })).toBeTruthy();
    // The only administrator: a fixed role, nothing to disable or remove, so the site always keeps one.
    expect(within(table).queryByRole("combobox", { name: "Role of Ada Admin" })).toBeNull();
    expect(within(table).getByText(/the only administrator/)).toBeTruthy();
    admin.unmount();

    render(
      <PortalProvider adapter={createMemoryPortal(seed("vic"))}>
        <MembersTable />
      </PortalProvider>,
    );
    const t2 = await screen.findByRole("table");
    expect(within(t2).queryByText("cora@example.org")).toBeNull();
    expect(within(t2).queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Invite members/ })).toBeNull();
  });
});

describe("BulkInviteDialog", () => {
  it("reviews a CSV, invites the ready rows and offers the rest to fix", async () => {
    const portal = createMemoryPortal(seed("ada"));
    render(
      <PortalProvider adapter={portal}>
        <MembersTable />
      </PortalProvider>,
    );
    // One Invite members button; its switch turns the one-person form into the file form.
    expect(screen.queryByRole("button", { name: /Invite from CSV/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /Invite members/ }));
    const single = await screen.findByRole("dialog", { name: "Invite members" });
    expect(within(single).getByLabelText(/Email/)).toBeTruthy();
    fireEvent.click(within(single).getByLabelText("Many, from a file"));
    const dialog = await screen.findByRole("dialog", { name: "Invite members" });
    await waitFor(() => expect(dialog.querySelector('input[type="file"]')).toBeTruthy());
    const csv = "email,name,role\nnew@x.org,New One,Publisher\nvic@example.org,Vic,viewer\nbad,,\nnew@x.org,,\n";
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([csv], "people.csv", { type: "text/csv" })] } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Review" }));
    await within(dialog).findByRole("button", { name: "Invite 1 person" });
    const rows = within(dialog).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.querySelector(".rgl-bulkinvite__state")?.textContent)).toEqual(["Needs fixing", "Needs fixing", "Skipped", "Ready"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Invite 1 person" }));
    await within(dialog).findByText("Invited 1 person");
    expect(within(dialog).getByText("2 rows not invited")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /Download rows to fix/ })).toBeTruthy();
    const users = await portal.listUsers();
    expect(users.find((u) => u.email === "new@x.org")).toMatchObject({ name: "New One", role: "publisher", status: "invited" });
  });

  it("refuses a workbook saved in a spreadsheet's own format", async () => {
    render(
      <PortalProvider adapter={createMemoryPortal(seed("ada"))}>
        <MembersTable />
      </PortalProvider>,
    );
    // One Invite members button; its switch turns the one-person form into the file form.
    expect(screen.queryByRole("button", { name: /Invite from CSV/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /Invite members/ }));
    const single = await screen.findByRole("dialog", { name: "Invite members" });
    expect(within(single).getByLabelText(/Email/)).toBeTruthy();
    fireEvent.click(within(single).getByLabelText("Many, from a file"));
    const dialog = await screen.findByRole("dialog", { name: "Invite members" });
    await waitFor(() => expect(dialog.querySelector('input[type="file"]')).toBeTruthy());
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([0x50, 0x4b, 3, 4])], "people.csv")] } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Review" }));
    expect(await within(dialog).findByText(/spreadsheet workbook/)).toBeTruthy();
  });
});

describe("portal pages", () => {
  it("Settings asks before signing out, and signs out only on confirm", async () => {
    const { AccountSettings } = await import("./settings");
    const { AuthProvider } = await import("../auth/AuthContext");
    let signedOut = 0;
    const auth = {
      status: "signed-in" as const,
      user: { id: "ada", name: "Ada Admin", email: "ada@example.org", roles: [] },
      signIn: () => {},
      signOut: () => {
        signedOut++;
      },
    };
    render(
      <AuthProvider adapter={auth}>
        <PortalProvider adapter={createMemoryPortal(seed("ada"))}>
          <AccountSettings title="Account" />
        </PortalProvider>
      </AuthProvider>,
    );
    const signOutButton = await screen.findByRole("button", { name: "Sign out" });
    // Beside Edit profile in the Profile card, with no Sign-in section of its own.
    expect(signOutButton.closest(".rgl-acct__buttons")).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "Sign-in" })).toBeNull();
    fireEvent.click(signOutButton);
    const dialog = await screen.findByRole("dialog", { name: "Sign out?" });
    expect(signedOut).toBe(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(signedOut).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Sign out?" })).getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(signedOut).toBe(1));
  });

  it("summarises sharing in a few words", async () => {
    const { sharingSummary } = await import("./content");
    expect(sharingSummary({ access: "private", groups: [] })).toBe("Owner only");
    expect(sharingSummary({ access: "private", groups: ["a"] })).toBe("1 group");
    expect(sharingSummary({ access: "org", groups: ["a", "b"] })).toBe("Organization, 2 groups");
    expect(sharingSummary({ access: "public", groups: [] })).toBe("Everyone");
  });

  it("BulkShareDialog widens access and adds groups without removing any", async () => {
    const { BulkShareDialog } = await import("./content");
    const portal = createMemoryPortal({
      ...seed("cora"),
      items: { a: { owner: "cora", access: "private", groups: [] }, b: { owner: "cora", access: "private", groups: ["staff"] } },
    });
    portal.signInAs("ada");
    await portal.updateGroup("secret", { access: "private" });
    await portal.setSharing("b", { access: "private", groups: ["staff", "secret"] });
    portal.signInAs("cora");
    render(
      <PortalProvider adapter={portal}>
        <BulkShareDialog open onClose={() => {}} itemIds={["a", "b"]} />
      </PortalProvider>,
    );
    fireEvent.click(await screen.findByRole("radio", { name: /^Organization/ }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Staff" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Share" })));
    portal.signInAs("ada");
    await waitFor(async () => expect(await portal.getSharing("a")).toMatchObject({ access: "org", groups: ["staff"] }));
    expect((await portal.getSharing("b"))?.groups.sort()).toEqual(["secret", "staff"]);
  });

  it("CatalogPortalApp shows only the pages a role can use", async () => {
    const { CatalogPortalApp } = await import("../templates/CatalogPortalApp");
    const catalog = { type: "Catalog", id: "c", stac_version: "1.0.0", description: "Test", title: "Test catalog", links: [] };
    const fetch = async () => new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });
    // The tabs are the same for everyone (Catalog); a member's pages are in their user menu.
    const pages = async (who: string | null) => {
      const view = render(<CatalogPortalApp catalogUrl="https://x.test/catalog.json" fetch={fetch} portal={createMemoryPortal(seed(who))} syncUrl={false} />);
      await view.findByRole("link", { name: "Catalog" });
      if (!who) {
        await new Promise((r) => setTimeout(r, 20));
        const none = view.queryByRole("button", { name: /^Account:/ });
        view.unmount();
        return none ? ["menu"] : [];
      }
      fireEvent.click(await view.findByRole("button", { name: /^Account:/ }));
      const names = view.getAllByRole("menuitem").map((l) => l.textContent);
      view.unmount();
      return names;
    };
    expect(await pages("ada")).toEqual(["Account", "My content", "Groups", "Organization"]);
    expect(await pages("vic")).toEqual(["Account", "My content", "Groups", "Organization"]);
    expect(await pages(null)).toEqual([]);
  });

  it("CatalogPanel keeps the usage tiles while the figures are on their way, with a placeholder in each", async () => {
    const adapter = createMemoryPortal(seed("ada"));
    let answer: (u: { datasets: number; maps: number; members: number; groups: number; storageBytes: number }) => void = () => {};
    adapter.usage = () => new Promise((resolve) => (answer = resolve));
    let checked: () => void = () => {};
    adapter.catalogHealth = () => new Promise((resolve) => (checked = () => resolve({ checked: null, state: "idle", findings: [] })));
    const { container } = render(
      <PortalProvider adapter={adapter}>
        <CatalogPanel />
      </PortalProvider>,
    );
    const labels = ["Datasets", "Maps", "Members", "Groups", "Storage"];
    await waitFor(() => expect([...container.querySelectorAll(".rgl-statstrip dt")].map((d) => d.textContent)).toEqual(labels));
    expect(container.querySelectorAll(".rgl-statstrip dd .rgl-skeleton--inline").length).toBe(5);
    await act(async () => answer({ datasets: 12, maps: 3, members: 6, groups: 2, storageBytes: 2_500_000_000 }));
    await waitFor(() => expect(screen.getByText("Datasets").nextElementSibling!.textContent).toBe("12"));
    expect([...container.querySelectorAll(".rgl-statstrip dt")].map((d) => d.textContent)).toEqual(labels);
    expect(container.querySelector(".rgl-statstrip .rgl-skeleton")).toBeNull();
    // Health holds the place of "Never checked" beside its title the same way.
    expect(container.querySelector(".rgl-catalogpanel__heading .rgl-skeleton--inline")).not.toBeNull();
    await act(async () => checked());
    expect(await screen.findByText("Never checked")).toBeTruthy();
    expect(container.querySelector(".rgl-catalogpanel__heading .rgl-skeleton")).toBeNull();
  });

  it("CatalogPanel shows why a first check failed, without also saying it was never checked", async () => {
    const adapter = createMemoryPortal(seed("ada"));
    adapter.catalogHealth = async () => ({ checked: null, state: "failed", findings: [], error: "The check stopped." });
    adapter.checkCatalog = adapter.catalogHealth;
    render(
      <PortalProvider adapter={adapter}>
        <CatalogPanel />
      </PortalProvider>,
    );
    expect(await screen.findByText("The check stopped.")).toBeTruthy();
    expect(screen.queryByText("Not checked yet")).toBeNull();
    expect(screen.queryByText("Never checked")).toBeNull();
  });

  it("CatalogPanel groups findings: one row per kind, worst first, one line per dataset inside", async () => {
    const adapter = createMemoryPortal(seed("ada"));
    const warn = (dataset: string, key: string, field: string) => ({
      severity: "warning" as const,
      rule: "PTL-AST-010",
      message: `asset '${key}' has no ${field}`,
      fix: `add a '${field}'`,
      dataset,
    });
    adapter.catalogHealth = async () => ({
      checked: "2026-12-11T10:07:00Z",
      state: "idle",
      findings: [
        warn("roads", "roads", "title"),
        warn("roads", "roads-tiles", "title"),
        warn("parks", "parks", "title"),
        warn("roads", "roads", "description"),
        { severity: "error", rule: "PTL-PRV-001", message: "collection declares no providers", dataset: "roads" },
        { severity: "error", rule: "PTL-PRV-001", message: "collection declares no providers", dataset: "parks" },
      ],
    });
    render(
      <PortalProvider adapter={adapter}>
        <CatalogPanel />
      </PortalProvider>,
    );
    const groups = await screen.findAllByRole("button", { expanded: false });
    expect(groups.map((b) => b.querySelector(".rgl-formsections__title")?.textContent)).toEqual([
      "No providers",
      "Files without a title",
      "Files without a description",
    ]);
    expect(screen.getByText("2 errors, 4 warnings")).toBeTruthy();
    fireEvent.click(groups[1]!);
    const rows = screen.getByRole("list", { name: "Files without a title" });
    expect([...rows.querySelectorAll(".rgl-rows__row")].map((r) => r.textContent)).toEqual(["roadsroads, roads-tiles", "parksparks"]);
    expect(screen.getByText("add a 'title'")).toBeTruthy();
  });

  it("CatalogPanel hides accepted findings, shows No problems once all are accepted, and Check now asks again", async () => {
    const adapter = createMemoryPortal(seed("ada"));
    adapter.catalogHealth = async () => ({
      checked: "2026-12-11T10:07:00Z",
      state: "idle",
      findings: [
        { severity: "info", rule: "PTL-PRO-002", message: "mirror collection has no rel:'canonical' link; add one", dataset: "roads" },
        { severity: "warning", rule: "PTL-CAT-001", message: "collection holds 53 children", dataset: "parks" },
      ],
    });
    let checked = 0;
    adapter.checkCatalog = async () => {
      checked++;
      return { checked: "2026-12-11T10:08:00Z", state: "running", findings: [] };
    };
    render(
      <PortalProvider adapter={adapter}>
        <CatalogPanel />
      </PortalProvider>,
    );
    expect(await screen.findByText("1 warning, 1 note")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /No link to the source's own catalog/ }));
    expect(screen.getByRole("list", { name: "No link to the source's own catalog" }).textContent).toBe("roads");
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    expect(await screen.findByText("1 warning")).toBeTruthy();
    expect((await adapter.getSettings!()).acceptedFindings).toEqual(["PTL-PRO-002"]);
    expect(screen.queryByRole("button", { name: /Accepted/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Long flat list/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    expect(await screen.findByText("No problems found")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check now" }));
    await waitFor(() => expect(checked).toBe(1));
    expect((await adapter.getSettings!()).acceptedFindings ?? []).toEqual([]);
  });

  it("OrganizationPage shows an added section only to people with its privilege", async () => {
    const sections = [{ id: "receipt", label: "Install receipt", content: <p>Receipt body</p>, privilege: "portal:configure" as const }];
    const admin = render(
      <PortalProvider adapter={createMemoryPortal(seed("ada"))}>
        <OrganizationPage sections={sections} />
      </PortalProvider>,
    );
    expect(await admin.findByRole("tab", { name: "Install receipt" })).toBeTruthy();
    expect(admin.getByRole("tab", { name: "Members" })).toBeTruthy();
    admin.unmount();

    render(
      <PortalProvider adapter={createMemoryPortal(seed("vic"))}>
        <OrganizationPage sections={sections} />
      </PortalProvider>,
    );
    expect(await screen.findByRole("table")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Install receipt" })).toBeNull();
    expect(screen.queryByText("Receipt body")).toBeNull();
  });

  it("OrganizationPage names an added section in the interface language", async () => {
    const sections = [{ id: "receipt", label: { en: "Deployment", de: "Installation" }, content: <p>Receipt body</p> }];
    render(
      <I18nProvider language="de">
        <PortalProvider adapter={createMemoryPortal(seed("ada"))}>
          <OrganizationPage sections={sections} />
        </PortalProvider>
      </I18nProvider>,
    );
    expect(await screen.findByRole("tab", { name: "Installation" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Deployment" })).toBeNull();
  });
});
