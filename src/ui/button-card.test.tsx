import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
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
