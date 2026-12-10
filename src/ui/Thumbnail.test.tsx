import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Thumbnail } from "./Thumbnail";

describe("Thumbnail", () => {
  it("shows the image, then the placeholder when it fails to load", () => {
    const { container } = render(<Thumbnail className="t" src="https://example.com/missing.png" />);
    const img = container.querySelector("img")!;
    expect(img).toBeTruthy();
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("span.t[aria-hidden='true']")).toBeTruthy();
  });

  it("uses the fallback with no src, and shows nothing for fallback={null}", () => {
    const { container, rerender } = render(<Thumbnail className="t" fallback={<b>AB</b>} />);
    expect(container.textContent).toBe("AB");
    rerender(<Thumbnail className="t" src={null} fallback={null} />);
    expect(container.innerHTML).toBe("");
  });

  it("tries again when the src changes", () => {
    const { container, rerender } = render(<Thumbnail src="a.png" />);
    fireEvent.error(container.querySelector("img")!);
    rerender(<Thumbnail src="b.png" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("b.png");
  });

  it("plays an animated thumbnail only where motion is welcome, with the still as the fallback", () => {
    const { container } = render(<Thumbnail className="t" src="still.png" animatedSrc="loop.gif" />);
    const source = container.querySelector("picture > source")!;
    expect(source.getAttribute("media")).toBe("(prefers-reduced-motion: no-preference)");
    expect(source.getAttribute("srcset")).toBe("loop.gif");
    expect(container.querySelector("picture > img")?.getAttribute("src")).toBe("still.png");
  });
});
