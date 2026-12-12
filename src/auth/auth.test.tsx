import { within, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthProvider, canAccess, collectionAccess, useDemoAuth, type AuthUser } from "./AuthContext";
import { Can, SignedIn, SignedOut, UserMenu } from "./components";

afterEach(cleanup);

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

const user: AuthUser = { id: "1", name: "Ada Lovelace", roles: ["staff"] };

function App({ startSignedIn = false }: { startSignedIn?: boolean }) {
  const auth = useDemoAuth(user, startSignedIn);
  return (
    <AuthProvider adapter={auth}>
      <UserMenu />
      <SignedOut>
        <p>Welcome, guest</p>
      </SignedOut>
      <SignedIn>
        <p>Welcome back</p>
      </SignedIn>
      <Can role="staff" fallback={<p>No edit</p>}>
        <p>Edit</p>
      </Can>
      <Can role="admin">
        <p>Admin</p>
      </Can>
    </AuthProvider>
  );
}

describe("auth components", () => {
  it("signs in and out, and gates content by role", async () => {
    render(<App />);
    expect(screen.getByText("Welcome, guest")).toBeTruthy();
    expect(screen.getByText("No edit")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Welcome back")).toBeTruthy();
    expect(screen.getByText("Edit")).toBeTruthy();
    expect(screen.queryByText("Admin")).toBeNull();
    const menu = screen.getByRole("button", { name: "Account: Ada Lovelace" });
    expect(menu.querySelector(".rgl-avatar")?.textContent).toBe("AL");
    expect(menu.hasAttribute("aria-label")).toBe(false);
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    // The menu asks first; nothing happens until the person confirms.
    const ask = await screen.findByRole("dialog", { name: "Sign out?" });
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
    fireEvent.click(within(ask).getByRole("button", { name: "Sign out" }));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  });
});

describe("collection access", () => {
  const open = { raw: {} };
  const staff = { raw: { "regolith:access": { level: "restricted", roles: ["staff"] } } };
  const anyUser = { raw: { "regolith:access": "restricted" } };
  it("reads the rule and checks a user against it", () => {
    expect(collectionAccess(open)).toEqual({ level: "public", roles: [] });
    expect(canAccess(open, null)).toBe(true);
    expect(canAccess(staff, null)).toBe(false);
    expect(canAccess(staff, { id: "2", roles: ["viewer"] })).toBe(false);
    expect(canAccess(staff, user)).toBe(true);
    expect(canAccess(anyUser, { id: "2", roles: [] })).toBe(true);
  });
});

describe("useAuthFetch", () => {
  it("sends the token only to the app's own origin and listed ones, with same-origin cookies", async () => {
    const { renderHook } = await import("@testing-library/react");
    const { useAuthFetch } = await import("./AuthContext");
    const calls: [string, RequestInit][] = [];
    const real = globalThis.fetch;
    globalThis.fetch = ((url: string, init: RequestInit) => {
      calls.push([url, init]);
      return Promise.resolve(new Response("{}"));
    }) as typeof fetch;
    const adapter = { status: "signed-in" as const, user, signIn() {}, signOut() {}, getToken: () => Promise.resolve("t") };
    const { result } = renderHook(() => useAuthFetch({ tokenOrigins: ["https://data.example.org"] }), {
      wrapper: ({ children }) => <AuthProvider adapter={adapter}>{children}</AuthProvider>,
    });
    await result.current(`${location.origin}/catalog.json`);
    await result.current("https://data.example.org/catalog.json");
    await result.current("https://public.example.com/catalog.json");
    globalThis.fetch = real;
    const auth = calls.map(([, init]) => new Headers(init.headers).get("Authorization"));
    expect(auth).toEqual(["Bearer t", "Bearer t", null]);
    expect(calls.every(([, init]) => init.credentials === "same-origin")).toBe(true);
  });
});
