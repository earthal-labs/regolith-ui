import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import type { PortolanCollection } from "../catalog/types";
import { PortolanProvider } from "../context/PortolanContext";
import { activitySentence } from "./activity";
import { FileLinksAction, signedFileUrl } from "./fileLinks";
import { createMemoryPortal } from "./memory";
import { PortalProvider } from "./PortalContext";
import type { ItemSharing } from "./types";

afterEach(cleanup);

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

const collection = {
  id: "parks",
  title: "Parks",
  itemLinks: [],
  assets: [
    { key: "data", href: "https://example.org/restricted/parks/parks.parquet", title: "Parks data", roles: ["data"], type: "application/vnd.apache.parquet" },
    { key: "thumbnail", href: "https://example.org/restricted/parks/thumb.png", roles: ["thumbnail"], type: "image/png" },
  ],
} as unknown as PortolanCollection;

function adapterWith(sharing: Partial<ItemSharing>) {
  const adapter = createMemoryPortal({
    signedIn: "ada",
    users: [{ id: "ada", name: "Ada", email: "ada@example.org", role: "administrator", status: "active" }],
  });
  const asked: [string, number][] = [];
  adapter.getSharing = async () => ({ itemId: "parks", owner: "ada", access: "org", groups: [], ...sharing }) as ItemSharing;
  adapter.fileLinks = async (id, days) => (asked.push([id, days]), { query: "Policy=p&Signature=s&Key-Pair-Id=k", expires: "2030-01-02T00:00:00Z" });
  return { adapter, asked };
}

describe("FileLinksAction", () => {
  it("adds the signature to an address, with or without a query already", () => {
    const links = { query: "Policy=p", expires: "" };
    expect(signedFileUrl("https://x/a.tif", links)).toBe("https://x/a.tif?Policy=p");
    expect(signedFileUrl("https://x/a.tif?v=2", links)).toBe("https://x/a.tif?v=2&Policy=p");
  });

  it("makes signed links to a protected dataset's files, for the days chosen", async () => {
    const { adapter, asked } = adapterWith({ protectFiles: true });
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
        <PortalProvider adapter={adapter}>
          <FileLinksAction collection={collection} />
        </PortalProvider>
      </PortolanProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Links for desktop tools" }));
    fireEvent.change(screen.getByLabelText("Links work for"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Make links" }));
    const field = (await screen.findByLabelText("Parks data")) as HTMLInputElement;
    expect(field.value).toBe("https://example.org/restricted/parks/parks.parquet?Policy=p&Signature=s&Key-Pair-Id=k");
    expect(asked).toEqual([["parks", 7]]);
    // The picture isn't a file anyone needs a link to.
    expect(screen.queryByLabelText("thumbnail")).toBeNull();
    expect(screen.getByText(/Anyone with one of these links/)).toBeTruthy();
  });

  it("reads in the activity log", () => {
    expect(activitySentence({ at: "", action: "item.links", target: { id: "parks", name: "Parks" }, detail: "7" })).toBe(
      "made links to Parks's files for 7 days",
    );
  });

  it("isn't offered for public files, or while they move", async () => {
    for (const sharing of [{ protectFiles: false }, { protectFiles: true, filesMoving: true }]) {
      const { adapter } = adapterWith(sharing);
      render(
        <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
          <PortalProvider adapter={adapter}>
            <FileLinksAction collection={collection} />
          </PortalProvider>
        </PortolanProvider>,
      );
      await waitFor(() => expect(screen.queryByRole("button", { name: "Links for desktop tools" })).toBeNull());
      cleanup();
    }
  });
});
