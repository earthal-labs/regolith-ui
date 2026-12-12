import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider } from "../context/PortolanContext";
import { EmbedButton } from "./EmbedButton";
import { embedSnippet, embedUrl, parseEmbedHash } from "./embed";

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

afterEach(cleanup);

describe("embed helpers", () => {
  it("writes and reads the view, layers, time and legend in the embed URL", () => {
    const url = embedUrl("https://maps.example.org/embed.html#old", {
      zoom: 5,
      lat: 39.5,
      lng: -105,
      layers: ["a/b", "c"],
      time: "2026-01-02T00:00:00Z",
      legend: false,
    });
    expect(url).toBe("https://maps.example.org/embed.html#map=5.00/39.50000/-105.00000&layers=a/b,c&time=2026-01-02T00:00:00Z&legend=0");
    expect(parseEmbedHash(url.slice(url.indexOf("#")))).toEqual({
      zoom: 5,
      lat: 39.5,
      lng: -105,
      layers: ["a/b", "c"],
      time: "2026-01-02T00:00:00Z",
      legend: false,
    });
    expect(embedUrl("embed.html", {})).toBe("embed.html");
    expect(parseEmbedHash("").legend).toBe(true);
  });

  it("makes an iframe with a title, and escapes what goes into its attributes", () => {
    const html = embedSnippet({ src: "https://x.org/e.html#layers=a&time=1", title: 'Heat "today" <b>', width: 640, height: "30rem" });
    expect(html).toBe(
      '<iframe src="https://x.org/e.html#layers=a&amp;time=1" title="Heat &quot;today&quot; &lt;b&gt;" style="border:0;width:640px;height:30rem;max-width:100%" loading="lazy" allow="fullscreen"></iframe>',
    );
  });

  it("refuses script URLs and sizes that aren't plain lengths", () => {
    expect(() => embedSnippet({ src: "javascript:alert(1)", title: "x" })).toThrow();
    expect(() => embedSnippet({ src: "data:text/html,hi", title: "x" })).toThrow();
    expect(() => embedSnippet({ src: "e.html", title: "x", width: "100%;position:fixed" })).toThrow();
    expect(embedSnippet({ src: "./embed.html", title: "x" })).toContain('src="./embed.html"');
  });
});

describe("EmbedButton", () => {
  it("shows code for the visible layers, and follows the size and legend choices", async () => {
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={["boundaries/us-counties"]}>
        <EmbedButton embedUrl="https://maps.example.org/embed.html" />
      </PortolanProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Embed" }));
    const code = () => (screen.getByLabelText("Code") as HTMLTextAreaElement).value;
    await waitFor(() => expect(code()).toContain("layers=boundaries/us-counties"));
    expect(code()).toContain("width:100%;height:450px");
    expect(code()).toMatch(/title="Map of [^"]+"/);
    expect(code()).not.toContain("legend=0");

    fireEvent.click(screen.getByRole("radio", { name: "Small" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show the legend" }));
    fireEvent.change(screen.getByLabelText("Name for screen readers"), { target: { value: "County map" } });
    expect(code()).toContain("width:400px;height:300px");
    expect(code()).toContain("legend=0");
    expect(code()).toContain('title="County map"');
    expect(screen.getByRole("link", { name: /^Preview/ }).getAttribute("href")).toContain("legend=0");
  });
});
