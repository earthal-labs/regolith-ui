// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { signOut } from "./oidc";

function stubProvider(doc: Record<string, string>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(doc), { status: 200 })),
  );
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, href: "https://maps.example.org/portal.html?x=1#settings", assign, reload: vi.fn() });
  return assign;
}

describe("signOut", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends Cognito its own logout_uri, even though it now lists an end_session_endpoint", async () => {
    const assign = stubProvider({
      authorization_endpoint: "https://pool.auth.us-east-1.amazoncognito.com/oauth2/authorize",
      end_session_endpoint: "https://pool.auth.us-east-1.amazoncognito.com/logout",
    });
    await signOut({ issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_abc", clientId: "client-1" }, "id-token");
    const u = new URL(String(assign.mock.calls[0]?.[0]));
    expect(u.origin + u.pathname).toBe("https://pool.auth.us-east-1.amazoncognito.com/logout");
    expect(Object.fromEntries(u.searchParams)).toEqual({ client_id: "client-1", logout_uri: "https://maps.example.org/portal.html" });
  });

  it("uses the standard post_logout_redirect_uri for other providers", async () => {
    const assign = stubProvider({ authorization_endpoint: "https://id.example.org/auth", end_session_endpoint: "https://id.example.org/end" });
    await signOut({ issuer: "https://id.example.org/realm-1", clientId: "client-2" }, "id-token");
    const u = new URL(String(assign.mock.calls[0]?.[0]));
    expect(u.origin + u.pathname).toBe("https://id.example.org/end");
    expect(u.searchParams.get("post_logout_redirect_uri")).toBe("https://maps.example.org/portal.html");
    expect(u.searchParams.get("id_token_hint")).toBe("id-token");
    expect(u.searchParams.has("logout_uri")).toBe(false);
  });
});
