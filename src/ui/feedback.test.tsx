import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActionButton } from "./ActionButton";
import { Avatar, avatarColor, initialsOf } from "./Avatar";
import { Chip } from "./Chip";
import { ConfirmDialog } from "./ConfirmDialog";
import { Expandable } from "./Expandable";
import { ProgressBar } from "./ProgressBar";
import { TextField } from "./TextField";
import { ToastProvider, useToast, type ToastApi } from "./Toast";

afterEach(cleanup);

describe("ProgressBar", () => {
  it("exposes the percentage, and leaves it out while indeterminate", () => {
    render(
      <>
        <ProgressBar label="Uploading" value={0.426} />
        <ProgressBar label="Tiling" />
      </>,
    );
    const [up, tile] = screen.getAllByRole("progressbar");
    expect(up!.getAttribute("aria-valuenow")).toBe("43");
    expect(screen.getByRole("progressbar", { name: "Uploading" })).toBe(up);
    expect(tile!.hasAttribute("aria-valuenow")).toBe(false);
    expect(tile!.hasAttribute("data-indeterminate")).toBe(true);
  });
});

describe("Avatar", () => {
  it("makes initials and a colour that stays the same for a name", () => {
    expect(initialsOf("Earthal Labs")).toBe("EL");
    expect(initialsOf("NOAA")).toBe("NO");
    expect(initialsOf("jo.doe42@example.org")).toBe("JD");
    expect(initialsOf("US Census Bureau")).toBe("UB");
    expect(initialsOf("  ")).toBe("?");
    expect(avatarColor("NOAA")).toBe(avatarColor("NOAA"));
    render(<Avatar name="Ana Ruiz" />);
    expect(screen.getByRole("img", { name: "Ana Ruiz" }).textContent).toBe("AR");
  });

  it("falls back to initials when the picture fails", () => {
    const { container } = render(<Avatar name="Ana Ruiz" src="x.png" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("AR");
  });
});

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  let api: ToastApi;
  function Grab() {
    api = useToast();
    return null;
  }

  it("closes itself after its time, pauses while hovered, and keeps errors until dismissed", () => {
    render(
      <ToastProvider>
        <Grab />
      </ToastProvider>,
    );
    act(() => {
      api.success("Saved");
      api.error("Couldn't save", "Try again");
    });
    expect(screen.getByRole("status").textContent).toContain("Saved");
    expect(screen.getByRole("alert").textContent).toContain("Couldn't save");

    const saved = screen.getByRole("status");
    act(() => vi.advanceTimersByTime(3000));
    fireEvent.mouseEnter(saved);
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.queryByText("Saved")).not.toBeNull();
    fireEvent.mouseLeave(saved);
    act(() => vi.advanceTimersByTime(2100));
    expect(screen.queryByText("Saved")).toBeNull();

    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.queryByRole("alert")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("runs the action and closes", () => {
    const undo = vi.fn();
    render(
      <ToastProvider>
        <Grab />
      </ToastProvider>,
    );
    act(() => {
      api.show({ title: "Layer removed", action: { label: "Undo", onClick: undo } });
    });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalled();
    expect(screen.queryByText("Layer removed")).toBeNull();
  });

  it("keeps at most `max`, dropping the oldest", () => {
    render(
      <ToastProvider max={2}>
        <Grab />
      </ToastProvider>,
    );
    act(() => {
      api.info("one");
      api.info("two");
      api.info("three");
    });
    expect(screen.queryByText("one")).toBeNull();
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  it("explains itself without a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Grab />)).toThrow(/ToastProvider/);
  });
});

describe("ActionButton", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows busy while the promise runs, then the result, then goes back", async () => {
    let resolve!: () => void;
    const click = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(
      <ActionButton onClick={click} successLabel="Saved" resetAfter={1000}>
        Save
      </ActionButton>,
    );
    const button = screen.getByRole("button");
    fireEvent.click(button);
    expect(button.getAttribute("data-status")).toBe("busy");
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(click).toHaveBeenCalledTimes(1);
    await act(async () => resolve());
    expect(button.getAttribute("data-status")).toBe("success");
    expect(button.textContent).toContain("Saved");
    act(() => vi.advanceTimersByTime(1000));
    expect(button.getAttribute("data-status")).toBe("idle");
  });

  it("shows the failure when the promise rejects", async () => {
    render(
      <ActionButton onClick={() => Promise.reject(new Error("no"))} errorLabel="Couldn't publish">
        Publish
      </ActionButton>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button")));
    expect(screen.getByRole("button").getAttribute("data-status")).toBe("error");
    expect(screen.getByRole("button").textContent).toContain("Couldn't publish");
  });
});

describe("TextField", () => {
  it("links hint and message, and marks invalid values for assistive tech", () => {
    render(<TextField label="Email" value="a@" onChange={() => {}} hint="Where we send alerts." status="invalid" message="Enter a whole address." />);
    const input = screen.getByLabelText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = input
      .getAttribute("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)!.textContent);
    expect(described).toEqual(["Where we send alerts.", "Enter a whole address."]);
  });

  it("is not invalid for other states", () => {
    render(<TextField label="Id" value="x" onChange={() => {}} status="warning" message="Exists already." />);
    expect(screen.getByLabelText("Id").hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("Chip", () => {
  it("is a toggle with aria-pressed, and its remove button is named", () => {
    const toggle = vi.fn();
    const remove = vi.fn();
    render(
      <>
        <Chip onClick={toggle} selected>
          forecast
        </Chip>
        <Chip onRemove={remove}>NOAA</Chip>
      </>,
    );
    expect(screen.getByRole("button", { name: "forecast" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Remove NOAA" }));
    expect(remove).toHaveBeenCalled();
  });
});

describe("Dropdown", () => {
  it("opens on the page you are on, not on the first entry", async () => {
    const { Dropdown } = await import("./Dropdown");
    render(
      <Dropdown
        label="Account"
        trigger="Account"
        items={[
          { label: "My content", href: "#content" },
          { label: "Groups", href: "#groups" },
          { label: "Settings", href: "#settings", current: true },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    const settings = await screen.findByRole("menuitem", { name: "Settings" });
    expect(settings.getAttribute("aria-current")).toBe("page");
    expect(document.activeElement).toBe(settings);
  });
});

describe("ConfirmDialog", () => {
  // jsdom has <dialog> but not showModal(): open it the way a browser would.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };

  it("keeps confirm off until the confirm text is typed", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onClose={() => {}}
        heading="Delete this site?"
        kind="danger"
        confirmLabel="Delete site"
        confirmText="weather-prod"
        onConfirm={onConfirm}
      >
        <p>Gone for good.</p>
      </ConfirmDialog>,
    );
    const confirm = screen.getByRole("button", { name: "Delete site" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Type weather-prod to confirm"), { target: { value: "weather" } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Type weather-prod to confirm"), { target: { value: "weather-prod" } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("Expandable", () => {
  afterEach(() => vi.restoreAllMocks());

  it("filling the window, keeps the View more button's room while the text is short, so what follows doesn't move when it grows", () => {
    const { container, rerender } = render(
      <Expandable fill>
        <p>Short.</p>
      </Expandable>,
    );
    expect(container.querySelector(".rgl-expandable__room")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "View more" })).toBeNull();
    // Longer text arrives: the button takes the room that was kept for it.
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    rerender(
      <Expandable fill>
        <p>Long.</p>
      </Expandable>,
    );
    expect(screen.getByRole("button", { name: "View more" })).toBeTruthy();
    expect(container.querySelector(".rgl-expandable__room")).toBeNull();
  });

  it("keeps no room in a box of a set height, or one that takes only what short text needs", () => {
    const { container } = render(
      <>
        <Expandable>
          <p>Short.</p>
        </Expandable>
        <Expandable fill fit="max">
          <p>Short.</p>
        </Expandable>
      </>,
    );
    expect(container.querySelector(".rgl-expandable__room")).toBeNull();
  });
});
