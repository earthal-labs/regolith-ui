import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const openSignIn = vi.fn();
const signOut = vi.fn(() => Promise.resolve());
const getToken = vi.fn(() => Promise.resolve("tok"));
vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, getToken, orgRole: "org:admin" }),
  useUser: () => ({
    user: {
      id: "u1",
      fullName: "Ada Lovelace",
      username: null,
      primaryEmailAddress: { emailAddress: "ada@example.com" },
      hasImage: false,
      imageUrl: "x",
      publicMetadata: { roles: ["staff"] },
    },
  }),
  useClerk: () => ({ openSignIn, signOut }),
}));

describe("useClerkAdapter", () => {
  it("maps Clerk's user, roles, token and actions", async () => {
    const { useClerkAdapter } = await import("./clerk");
    const { result } = renderHook(() => useClerkAdapter({ tokenTemplate: "data" }));
    const a = result.current;
    expect(a.status).toBe("signed-in");
    expect(a.user).toEqual({ id: "u1", name: "Ada Lovelace", email: "ada@example.com", imageUrl: undefined, roles: ["org:admin", "staff"] });
    expect(await a.getToken!()).toBe("tok");
    expect(getToken).toHaveBeenCalledWith({ template: "data" });
    a.signIn();
    a.signOut();
    expect(openSignIn).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });
});
