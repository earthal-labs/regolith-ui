import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

afterEach(cleanup);

function Boom({ when }: { when: boolean }) {
  if (when) throw new Error("no row for this day");
  return <p>layer</p>;
}

describe("ErrorBoundary", () => {
  it("keeps the rest of the page when one part throws, and tries again when resetKey changes", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();
    const { rerender } = render(
      <main>
        <h1>App</h1>
        <ErrorBoundary resetKey="t1" onError={onError}>
          <Boom when />
        </ErrorBoundary>
      </main>,
    );
    expect(screen.getByRole("heading", { name: "App" })).toBeTruthy();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "no row for this day" }), expect.anything());
    rerender(
      <main>
        <h1>App</h1>
        <ErrorBoundary resetKey="t2" onError={onError}>
          <Boom when={false} />
        </ErrorBoundary>
      </main>,
    );
    expect(screen.getByText("layer")).toBeTruthy();
    spy.mockRestore();
  });

  it("shows a fallback with a reset", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = true;
    const Flaky = () => <Boom when={fail} />;
    render(
      <ErrorBoundary fallback={(e, reset) => <button onClick={(() => ((fail = false), reset())) as () => void}>{e.message}</button>}>
        <Flaky />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "no row for this day" }));
    expect(screen.getByText("layer")).toBeTruthy();
    spy.mockRestore();
  });
});
