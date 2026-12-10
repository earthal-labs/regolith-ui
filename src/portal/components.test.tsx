import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Can } from "../auth/components";
import { claimValues, decodeClaims } from "../oidc";
import { acceptsFile, FileDrop } from "../ui/FileDrop";
import { Stepper } from "../ui/Stepper";
import { GroupsBrowser } from "./groups";
import { createMemoryPortal, type MemoryPortalSeed } from "./memory";
import { MembersTable } from "./members";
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
    const everyone = await screen.findByRole("radio", { name: /^Everyone/ });
    expect(everyone).toHaveProperty("disabled", true);
    expect(screen.getByRole("radio", { name: /^Organization/ })).toHaveProperty("disabled", false);
    await screen.findByRole("checkbox", { name: "Staff" });
    expect(screen.queryByText("Secret project")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /^Organization/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Staff" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
    portal.signInAs("ada");
    await waitFor(async () => expect(await portal.getSharing("parcels")).toMatchObject({ access: "org", groups: ["staff"] }));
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

describe("portal pages", () => {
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
    const tabs = async (who: string | null) => {
      const view = render(<CatalogPortalApp catalogUrl="https://x.test/catalog.json" fetch={fetch} portal={createMemoryPortal(seed(who))} syncUrl={false} />);
      await view.findByRole("link", { name: "Groups" });
      await waitFor(() => expect(view.queryByRole("link", { name: who ? "My content" : "Datasets" })).toBeTruthy());
      const names = view.getAllByRole("link").map((l) => l.textContent);
      view.unmount();
      return names;
    };
    expect(await tabs("ada")).toEqual(expect.arrayContaining(["Datasets", "Groups", "My content", "Organization"]));
    const viewer = await tabs("vic");
    expect(viewer).toContain("My content");
    expect(viewer).toContain("Organization");
    const out = await tabs(null);
    expect(out).not.toContain("My content");
    expect(out).not.toContain("Organization");
  });

  it("shows Add data on Datasets only to roles that can add", async () => {
    const { CatalogPortalApp } = await import("../templates/CatalogPortalApp");
    const catalog = { type: "Catalog", id: "c", stac_version: "1.0.0", description: "Test", title: "Test catalog", links: [] };
    const fetch = async () => new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });
    const add = async (who: string | null, addHref?: string) => {
      const view = render(
        <CatalogPortalApp
          catalogUrl="https://x.test/catalog.json"
          fetch={fetch}
          portal={createMemoryPortal(seed(who))}
          addHref={addHref}
          mapHref="./"
          syncUrl={false}
        />,
      );
      await view.findByRole("link", { name: "Map" });
      await waitFor(() => expect(view.queryByRole("link", { name: who ? "My content" : "Groups" })).toBeTruthy());
      const link = view.queryByRole("link", { name: "Add data" })?.getAttribute("href") ?? null;
      const tabs = within(view.getByRole("navigation", { name: "Site" }))
        .getAllByRole("link")
        .map((l) => l.textContent);
      view.unmount();
      return { link, tabs };
    };
    const admin = await add("ada", "./add.html");
    expect(admin.link).toBe("./add.html");
    expect(admin.tabs).toEqual(["Datasets", "Groups", "My content", "Organization", "Map"]);
    // Contributors can't add data in the built-in roles.
    expect((await add("cora", "./add.html")).link).toBeNull();
    expect((await add("vic", "./add.html")).link).toBeNull();
    expect((await add(null, "./add.html")).link).toBeNull();
    expect((await add("ada")).link).toBeNull();
  });

  it("SitePage gives a custom page the same bar", async () => {
    const { SitePage } = await import("../templates/SitePage");
    const catalog = { type: "Catalog", id: "c", stac_version: "1.0.0", description: "Test", title: "Test catalog", links: [] };
    const fetch = async () => new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });
    const view = render(
      <SitePage
        catalogUrl="https://x.test/catalog.json"
        fetch={fetch}
        portal={createMemoryPortal(seed("ada"))}
        portalHref="./portal.html"
        mapHref="./"
        section="datasets"
      >
        <h1>Add data</h1>
      </SitePage>,
    );
    await waitFor(() => expect(view.queryByRole("link", { name: "Organization" })).toBeTruthy());
    const nav = within(view.getByRole("navigation", { name: "Site" }));
    expect(nav.getAllByRole("link").map((l) => l.textContent)).toEqual(["Datasets", "Groups", "My content", "Organization", "Map"]);
    expect(nav.getByRole("link", { name: "Datasets" }).getAttribute("aria-current")).toBe("true");
    expect(view.getByRole("heading", { name: "Add data" })).toBeTruthy();
  });
});
