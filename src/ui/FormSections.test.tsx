import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FormSections } from "./FormSections";

afterEach(cleanup);

describe("FormSections", () => {
  it("starts closed, shows what each holds, and opens one section at a time", () => {
    render(
      <FormSections
        sections={[
          { id: "a", title: "Title", preview: "Temperature", children: <input aria-label="Title field" /> },
          { id: "b", title: "Summary", children: <input aria-label="Summary field" /> },
        ]}
      />,
    );
    const title = screen.getByRole("button", { name: /^Title/ });
    const summary = screen.getByRole("button", { name: /^Summary/ });
    expect(title.textContent).toContain("Temperature");
    expect(summary.textContent).toContain("Not set");
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(title);
    expect(title.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Title field" })).toBeTruthy();
    fireEvent.click(summary);
    expect(title.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("textbox", { name: "Title field" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Summary field" })).toBeTruthy();
  });
});
