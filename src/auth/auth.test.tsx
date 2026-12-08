import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthProvider, canAccess, collectionAccess, useDemoAuth, type AuthUser } from "./AuthContext";
import { Can, SignedIn, SignedOut, UserMenu } from "./components";

afterEach(cleanup);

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
  it("signs in and out, and gates content by role", () => {
    render(<App />);
    expect(screen.getByText("Welcome, guest")).toBeTruthy();
    expect(screen.getByText("No edit")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Welcome back")).toBeTruthy();
    expect(screen.getByText("Edit")).toBeTruthy();
    expect(screen.queryByText("Admin")).toBeNull();
    const menu = screen.getByRole("button", { name: "Account: Ada Lovelace" });
    expect(menu.textContent).toBe("AL");
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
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
