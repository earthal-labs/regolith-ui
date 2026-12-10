import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { applyItemDetails, itemDetailsFields, itemDetailsOf, parseTags } from "./itemDetails";
import { ItemDetailsEditor } from "./itemEditor";
import { createMemoryPortal } from "./memory";
import type { ItemDetailsEdit } from "./types";

afterEach(cleanup);

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

describe("item details", () => {
  it("cleans what an editor sends", () => {
    expect(parseTags("heat, Heat , forecast,,\nwind")).toEqual(["heat", "forecast", "wind"]);
    expect(
      itemDetailsFields({ title: "  Heat ", summary: "", description: " **x** ", license: "CC-BY-4.0; rm -rf", keywords: ["a", "A", "b"], terms: null }),
    ).toEqual({ title: "Heat", summary: null, description: "**x**", keywords: ["a", "b"], terms: null });
    expect(itemDetailsFields({ title: " " })).toEqual({});
  });

  it("writes details into a collection and keeps everything else", () => {
    const c = {
      type: "Collection",
      id: "heat",
      title: "Old",
      description: "Old",
      keywords: ["x"],
      license: "CC0-1.0",
      extent: { spatial: {} },
      "regolith:terms": "t",
    };
    const out = applyItemDetails(c, { title: "New", summary: "Short.", keywords: [], terms: null, description: null }, "2026-12-10T00:00:00Z");
    expect(out).toEqual({
      type: "Collection",
      id: "heat",
      title: "New",
      description: "",
      license: "CC0-1.0",
      extent: { spatial: {} },
      "regolith:summary": "Short.",
      updated: "2026-12-10T00:00:00Z",
    });
    expect(itemDetailsOf(out)).toMatchObject({ title: "New", summary: "Short.", keywords: [], license: "CC0-1.0" });
  });

  it("lets owners with edit-own and administrators edit, and nobody else", async () => {
    const p = createMemoryPortal({
      users: [
        { id: "ada", name: "Ada", email: "a@x.org", role: "administrator", status: "active" },
        { id: "pat", name: "Pat", email: "p@x.org", role: "publisher", status: "active" },
        { id: "vic", name: "Vic", email: "v@x.org", role: "viewer", status: "active" },
      ],
      items: { mine: { owner: "pat", access: "public", groups: [] } },
    });
    p.signInAs("vic");
    await expect(p.updateItemDetails("mine", { title: "x" })).rejects.toThrow("owner or an administrator");
    p.signInAs("pat");
    await p.updateItemDetails("mine", { title: "Pat's" });
    await expect(p.updateItemDetails("catalog-only", { title: "x" })).rejects.toThrow("owner or an administrator");
    p.signInAs("ada");
    await p.updateItemDetails("catalog-only", { title: "Ada's" });
    expect([p.itemDetails("mine")?.title, p.itemDetails("catalog-only")?.title]).toEqual(["Pat's", "Ada's"]);
  });

  it("the editor saves changed fields, with tags as a list", async () => {
    let saved: ItemDetailsEdit | null = null;
    render(
      <ItemDetailsEditor
        open
        onClose={() => {}}
        kind="dataset"
        value={{ title: "Heat", description: "Old", keywords: ["a"], license: "CC0-1.0" }}
        onSave={async (d) => {
          saved = d;
        }}
      />,
    );
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Hourly heat." } });
    fireEvent.change(screen.getByLabelText("Tags"), { target: { value: "a, b" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "| a | b |\n| --- | --- |\n| 1 | 2 |" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save details" })));
    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved).toMatchObject({
      title: "Heat",
      summary: "Hourly heat.",
      keywords: ["a", "b"],
      license: "CC0-1.0",
      description: "| a | b |\n| --- | --- |\n| 1 | 2 |",
    });
  });

  it("won't save without a title", () => {
    render(<ItemDetailsEditor open onClose={() => {}} value={{ title: "" }} onSave={async () => {}} />);
    expect((screen.getByRole("button", { name: "Save details" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Edit profile", () => {
  const seed = () =>
    createMemoryPortal({
      signedIn: "pat",
      users: [{ id: "pat", name: "Pat", email: "p@x.org", role: "publisher", status: "active" }],
    });

  it("changes only the signed-in person's own name and picture, with https pictures only", async () => {
    const p = seed();
    await expect(p.updateMe({ name: " " })).rejects.toThrow("Give your name");
    await expect(p.updateMe({ imageUrl: "javascript:alert(1)" })).rejects.toThrow("https");
    expect(await p.updateMe({ name: "Pat Lee", imageUrl: "https://example.org/pat.png" })).toMatchObject({
      name: "Pat Lee",
      imageUrl: "https://example.org/pat.png",
    });
    expect((await p.updateMe({ imageUrl: null })).imageUrl).toBeUndefined();
    p.signInAs(null);
    await expect(p.updateMe({ name: "x" })).rejects.toThrow("Sign in");
  });

  it("Account's Edit profile saves the name", async () => {
    const { AccountSettings } = await import("./settings");
    const { PortalProvider } = await import("./PortalContext");
    const p = seed();
    render(
      <PortalProvider adapter={p}>
        <AccountSettings title="Account" />
      </PortalProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Edit profile" }, { timeout: 5000 }));
    const field = await screen.findByLabelText(/^Name/);
    fireEvent.change(field, { target: { value: "Pat Lee" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save profile" })));
    await waitFor(async () => expect((await p.me())?.name).toBe("Pat Lee"));
  });
});

describe("Edit on the item page", () => {
  const root = {
    type: "Catalog",
    id: "c",
    stac_version: "1.0.0",
    description: "Test",
    title: "Test catalog",
    links: [{ rel: "child", href: "./parks/collection.json" }],
  };
  const parks = {
    type: "Collection",
    id: "parks",
    stac_version: "1.0.0",
    title: "Parks",
    description: "Old **text**",
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-1, -1, 1, 1]] }, temporal: { interval: [[null, null]] } },
    links: [],
  };
  const fetch = async (url: string | URL | Request) =>
    new Response(JSON.stringify(String(url).includes("parks") ? parks : root), { status: 200, headers: { "content-type": "application/json" } });
  const users = [
    { id: "ada", name: "Ada", email: "a@x.org", role: "administrator", status: "active" as const },
    { id: "vic", name: "Vic", email: "v@x.org", role: "viewer", status: "active" as const },
  ];

  it("shows Edit to an administrator and saves through the portal; a viewer gets no Edit", async () => {
    const { CatalogPortalApp } = await import("../templates/CatalogPortalApp");
    const p = createMemoryPortal({ signedIn: "ada", users });
    const view = render(<CatalogPortalApp catalogUrl="https://x.test/catalog.json" fetch={fetch} portal={p} syncUrl={false} initialItem="parks" />);
    fireEvent.click(await view.findByRole("button", { name: "Edit" }, { timeout: 5000 }));
    expect((view.getByLabelText(/^Title/) as HTMLInputElement).value).toBe("Parks");
    fireEvent.change(view.getByLabelText(/^Title/), { target: { value: "City parks" } });
    await act(async () => fireEvent.click(view.getByRole("button", { name: "Save details" })));
    await waitFor(() => expect(p.itemDetails("parks")?.title).toBe("City parks"));
    view.unmount();

    p.signInAs("vic");
    const other = render(<CatalogPortalApp catalogUrl="https://x.test/catalog.json" fetch={fetch} portal={p} syncUrl={false} initialItem="parks" />);
    await other.findByRole("heading", { name: "Parks" }, { timeout: 5000 });
    await new Promise((r) => setTimeout(r, 50));
    expect(other.queryByRole("button", { name: "Edit" })).toBeNull();
  });
});
