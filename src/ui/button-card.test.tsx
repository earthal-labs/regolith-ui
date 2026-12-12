import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, ButtonLink, IconButton, buttonClassName } from "./Button";
import { CopyButton } from "./CopyButton";
import { Card } from "./Card";

afterEach(cleanup);

describe("Button", () => {
  it("is a plain button with the variant's class, and square when it has only an icon", () => {
    render(
      <>
        <Button>Cancel</Button>
        <Button variant="primary">Save</Button>
        <Button icon={<svg aria-hidden="true" />} aria-label="Layers" />
      </>,
    );
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel.getAttribute("type")).toBe("button");
    expect(cancel.className).toBe("rgl-button");
    expect(screen.getByRole("button", { name: "Save" }).className).toBe("rgl-button rgl-button--primary");
    expect(screen.getByRole("button", { name: "Layers" }).className).toContain("rgl-button--icon");
  });
  it("trims a text label to its capitals and holds icons on their middle", () => {
    render(
      <Button icon={<svg data-testid="lead" aria-hidden="true" />} iconEnd={<svg data-testid="end" aria-hidden="true" />}>
        Show {3} datasets
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Show 3 datasets" });
    expect(button.querySelector(".rgl-trim")?.textContent).toBe("Show 3 datasets");
    expect(screen.getByTestId("lead").parentElement?.className).toBe("rgl-capicon");
    expect(screen.getByTestId("end").parentElement?.className).toBe("rgl-capicon");
    expect(button.className).not.toContain("rgl-button--icon");
  });
  it("takes sizes and full width, and ignores clicks while loading", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button size="sm" fullWidth onClick={onClick}>
        Save
      </Button>,
    );
    const save = screen.getByRole("button", { name: "Save" });
    expect(save.className).toBe("rgl-button rgl-button--sm rgl-button--full");
    fireEvent.click(save);
    expect(onClick).toHaveBeenCalledOnce();
    rerender(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    expect(save.getAttribute("aria-busy")).toBe("true");
    expect(save.querySelector(".rgl-spinner")).toBeTruthy();
    fireEvent.click(save);
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("gives a router's link the same look", () => {
    expect(buttonClassName({ variant: "primary", size: "lg", className: "x" })).toBe("rgl-button rgl-button--primary rgl-button--lg x");
  });
});

describe("ButtonLink and IconButton", () => {
  it("opens an external link safely and says so", () => {
    render(
      <ButtonLink href="https://example.org" external variant="quiet">
        Docs
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: /^Docs ?\(opens in a new tab\)$/ });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.className).toBe("rgl-button rgl-button--quiet");
  });
  it("names an icon button by its label, ghost by default or framed", () => {
    render(
      <>
        <IconButton label="Close" icon={<svg aria-hidden="true" />} />
        <IconButton label="Layers" variant="outline" size="sm" icon={<svg aria-hidden="true" />} />
      </>,
    );
    expect(screen.getByRole("button", { name: "Close" }).className).toBe("rgl-icon-button");
    expect(screen.getByRole("button", { name: "Layers" }).className).toBe("rgl-button rgl-button--sm rgl-button--icon");
  });
});

describe("CopyButton", () => {
  it("copies the value read at click time and shows success on the button itself", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    let n = 1;
    render(<CopyButton value={() => `v${n}`} what="Link" />);
    n = 2;
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await screen.findByText("Link copied");
    expect(writeText).toHaveBeenCalledWith("v2");
    expect(screen.getByRole("button", { name: "Copy" }).className).toContain("rgl-button--done");
  });
});

describe("Card", () => {
  it("names its link by the title and makes the whole card the target", () => {
    render(
      <Card title="Parks" href="/parks" eyebrow="Dataset" footer="Updated today">
        Parks and open spaces.
      </Card>,
    );
    expect(screen.getByRole("link", { name: "Parks" }).getAttribute("href")).toBe("/parks");
    expect(screen.getByRole("heading", { level: 3, name: "Parks" })).toBeTruthy();
    expect(screen.getByRole("article").className).toContain("rgl-card--action");
  });
  it("clamps a text body but never cuts other content such as chips", () => {
    const { container, rerender } = render(<Card title="Parks">Parks and open spaces.</Card>);
    expect(container.querySelector(".rgl-card__text")).toBeTruthy();
    rerender(
      <Card title="Parks">
        <span>temperature</span>
      </Card>,
    );
    expect(container.querySelector(".rgl-card__text")).toBeNull();
    expect(container.querySelector(".rgl-card__content")).toBeTruthy();
  });
  it("is a button with onClick, and static with neither", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Card title="Open" onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<Card title="Note" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("article").className).toContain("rgl-card--static");
  });
});
