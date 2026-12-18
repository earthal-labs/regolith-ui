import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activitySentence } from "./activity";
import { createMemoryPortal } from "./memory";
import { PortalProvider } from "./PortalContext";
import { AccessTokens } from "./tokens";
import type { AccessToken } from "./types";

afterEach(cleanup);

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

function setup() {
  const adapter = createMemoryPortal({
    signedIn: "ada",
    users: [{ id: "ada", name: "Ada", email: "ada@example.org", role: "viewer", status: "active" }],
  });
  let tokens: AccessToken[] = [];
  const made: { name: string; days: number }[] = [];
  adapter.listTokens = async () => tokens;
  adapter.createToken = async (input) => {
    made.push(input);
    const tok = { id: "t1", name: input.name, created: "2026-12-18T00:00:00Z", expires: "2027-03-18T00:00:00Z" };
    tokens = [...tokens, tok];
    return { ...tok, token: "rgl_secret" };
  };
  adapter.revokeToken = async (id) => void (tokens = tokens.filter((x) => x.id !== id));
  render(
    <PortalProvider adapter={adapter}>
      <AccessTokens />
    </PortalProvider>,
  );
  return { made };
}

describe("AccessTokens", () => {
  it("makes a token, shows its secret once, and revokes it", async () => {
    const { made } = setup();
    expect(await screen.findByText("No access tokens")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New token" }));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Nightly sync" } });
    fireEvent.change(screen.getByLabelText("Works for"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Make token" }));
    expect(((await screen.findByLabelText("Token")) as HTMLInputElement).value).toBe("rgl_secret");
    expect(made).toEqual([{ name: "Nightly sync", days: 30 }]);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Nightly sync")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    const confirm = await screen.findAllByRole("button", { name: "Revoke" });
    fireEvent.click(confirm.at(-1)!);
    await waitFor(() => expect(screen.getByText("No access tokens")).toBeTruthy());
  });

  it("reads in the activity log", () => {
    expect(activitySentence({ at: "", action: "token.create", target: { id: "t1", name: "Nightly sync" } })).toBe("made the access token Nightly sync");
  });
});
