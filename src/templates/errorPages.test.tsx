import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { errorPagesFields } from "../portal/engine";
import { BUILT_IN_ROLES } from "../portal/privileges";
import { createMemoryPortal, type MemoryPortalSeed } from "../portal/memory";
import { CatalogPortalApp } from "./CatalogPortalApp";

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, "", location.pathname);
});

const seed = (signedIn: string | null): MemoryPortalSeed => ({
  signedIn,
  latency: 0,
  users: [
    { id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" },
    { id: "gus", name: "Gus Guest", email: "gus@example.org", role: "guest", status: "active" },
  ],
  roles: [...BUILT_IN_ROLES, { id: "guest", title: "Guest", privileges: ["groups:join"] }],
  groups: [],
  items: {},
});

function open(hash: string, portal = createMemoryPortal(seed(null))) {
  history.replaceState(null, "", hash);
  render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={portal} home syncUrl />);
}

describe("error pages", () => {
  it("answers a link to a map that is missing or not shared with Map not found (404), not an empty map", async () => {
    open("#map=nope");
    expect(await screen.findByRole("heading", { level: 1, name: "Map not found" })).toBeTruthy();
    expect(screen.getByText("Error 404")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to Home" })).toBeTruthy();
    expect(document.querySelector(".maplibregl-map, .rgl-map")).toBeNull();
  });

  it("answers a missing dataset and a missing group the same way", async () => {
    open("#item=nope");
    expect(await screen.findByRole("heading", { level: 1, name: "Dataset not found" })).toBeTruthy();
    cleanup();
    open("#group=nope", createMemoryPortal(seed("ada")));
    expect(await screen.findByRole("heading", { level: 1, name: "Group not found" })).toBeTruthy();
  });

  it("asks a signed-out visitor to sign in (401), and tells a member without the role they have no access (403)", async () => {
    open("#organization");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to continue" })).toBeTruthy();
    expect(screen.getByText("Error 401")).toBeTruthy();
    cleanup();
    open("#organization", createMemoryPortal(seed("gus")));
    expect(await screen.findByRole("heading", { level: 1, name: "You don't have access to this page" })).toBeTruthy();
    expect(screen.getByText("Error 403")).toBeTruthy();
  });

  it("uses the administrator's own words from Organization > Site", async () => {
    const portal = createMemoryPortal(seed("ada"));
    await portal.setFeatured({ items: [], groups: [], errors: { notFound: { title: "Nothing here", message: "Try the catalog." } } });
    open("#map=nope", portal);
    expect(await screen.findByRole("heading", { level: 1, name: "Nothing here" })).toBeTruthy();
    expect(screen.getByText("Try the catalog.")).toBeTruthy();
    expect(screen.getByText("Error 404")).toBeTruthy();
  });
});

describe("errorPagesFields", () => {
  it("keeps known pages only, as trimmed plain text within the limits", () => {
    const out = errorPagesFields({
      notFound: { title: "  Gone   away ", message: "x".repeat(400) },
      signIn: { title: " ", message: "" },
      // @ts-expect-error an unknown kind is dropped
      teapot: { title: "418" },
    });
    expect(out).toEqual({ notFound: { title: "Gone away", message: "x".repeat(280) } });
    expect(errorPagesFields({ signIn: { title: "" } })).toBeUndefined();
  });
});
