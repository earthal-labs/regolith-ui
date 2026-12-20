import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Markdown, markdownText } from "./Markdown";
import { MarkdownEditor } from "./MarkdownEditor";

afterEach(cleanup);

const html = (md: string) => render(<Markdown>{md}</Markdown>).container.innerHTML;

describe("Markdown", () => {
  it("never turns typed HTML into markup", () => {
    const { container } = render(<Markdown>{'<img src=x onerror="alert(1)"> <script>alert(2)</script> **<b>hi</b>**'}</Markdown>);
    expect(container.querySelector("img, script, b")).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(container.querySelector("strong")?.textContent).toBe("<b>hi</b>");
  });

  it("drops unsafe link targets but keeps the words", () => {
    const { container } = render(<Markdown>{"[click](javascript:alert(1)) and [ok](https://example.org)"}</Markdown>);
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("https://example.org");
    expect(container.textContent).toContain("click");
  });

  it("renders headings under the page's own, emphasis, lists and quotes", () => {
    const out = html("# Title\n\nSome **bold**, _italic_, ~~gone~~ and `code`.\n\n- one\n- two\n\n3. three\n4. four\n\n> quoted");
    expect(out).toContain('<h3 class="rgl-markdown__h rgl-markdown__h1">Title</h3>');
    expect(out).toContain("<strong>bold</strong>");
    expect(out).toContain("<em>italic</em>");
    expect(out).toContain("<del>gone</del>");
    expect(out).toContain("<code>code</code>");
    expect(out).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(out).toContain('<ol start="3"><li>three</li><li>four</li></ol>');
    expect(out).toContain("<blockquote>");
  });

  it("gives a link in a list a full line to tap, not the height of its letters", () => {
    const { container } = render(<Markdown>{"- [Data](https://example.org/a.parquet)\n- [Tiles](https://example.org/a.pmtiles)"}</Markdown>);
    expect(container.querySelectorAll(".rgl-markdown li > a")).toHaveLength(2);
    // jsdom lays nothing out, so the rule itself is the check: 24 px (WCAG 2.5.8) at the default text size.
    const css = readFileSync(resolve("src/styles/display.css"), "utf8");
    expect(/\.rgl-markdown li a \{\s*display: inline-block;\s*min-block-size: 1\.5rem;\s*\}/.test(css)).toBe(true);
  });

  it("renders tables with alignment and escaped pipes", () => {
    render(<Markdown>{"| Name | Value |\n| :--- | ---: |\n| a \\| b | 1 |\n| c | 2 |"}</Markdown>);
    const table = screen.getByRole("table");
    expect(table.querySelectorAll("th")).toHaveLength(2);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(table.querySelector("td")?.textContent).toBe("a | b");
    expect((table.querySelectorAll("td")[1] as HTMLElement).style.textAlign).toBe("right");
  });

  it("links bare addresses without the full stop after them, and leaves snake_case alone", () => {
    const { container } = render(<Markdown>{"See https://example.org/data. Column air_temp_max."}</Markdown>);
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://example.org/data");
    expect(container.querySelector("em")).toBeNull();
  });

  it("gives plain words for cards", () => {
    expect(markdownText("## Heat\n\n**Hourly** _air_ temperature, see [docs](https://x.org).\n\n| a | b |\n| --- | --- |")).toBe(
      "Heat Hourly air temperature, see docs. a b",
    );
  });
});

describe("MarkdownEditor", () => {
  function Harness({ initial = "" }: { initial?: string }) {
    const [v, setV] = useState(initial);
    return (
      <>
        <MarkdownEditor label="Description" value={v} onChange={setV} />
        <output data-testid="value">{v}</output>
      </>
    );
  }

  it("bolds the selection from the tool bar and with Ctrl+B, and toggles it off", async () => {
    render(<Harness initial="hot days" />);
    const box = screen.getByLabelText("Description") as HTMLTextAreaElement;
    box.setSelectionRange(0, 3);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(screen.getByTestId("value").textContent).toBe("**hot** days");
    box.setSelectionRange(2, 5);
    fireEvent.keyDown(box, { key: "b", ctrlKey: true });
    expect(screen.getByTestId("value").textContent).toBe("hot days");
  });

  it("inserts a table and shows it in the preview", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(screen.getByTestId("value").textContent).toContain("| --- | --- |");
    fireEvent.click(screen.getByRole("radio", { name: "Preview" }));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("makes lines a numbered list", () => {
    render(<Harness initial={"one\ntwo"} />);
    const box = screen.getByLabelText("Description") as HTMLTextAreaElement;
    box.setSelectionRange(0, 7);
    fireEvent.click(screen.getByRole("button", { name: "Numbered list" }));
    expect(screen.getByTestId("value").textContent).toBe("1. one\n2. two");
  });
});
