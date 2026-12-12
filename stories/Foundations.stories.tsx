import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";

const meta = { title: "Foundations", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const page = { display: "grid", gap: 32, maxWidth: 1040, fontFamily: "var(--rgl-font)", color: "var(--rgl-text)" } as const;

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section style={{ display: "grid", gap: 12, minWidth: 0 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{title}</h2>
        {note ? <p style={{ margin: "0.25rem 0 0", color: "var(--rgl-muted)", fontSize: "var(--rgl-font-md)" }}>{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Every colour token, read live from the stylesheet. Override any of them on `.rgl-root` (or `:root`) to theme an app. */
export const Colours: Story = {
  render: function Render() {
    const groups: [string, string[]][] = [
      ["Text and surfaces", ["--rgl-text", "--rgl-muted", "--rgl-bg", "--rgl-surface", "--rgl-border", "--rgl-control-off"]],
      ["Accent", ["--rgl-accent", "--rgl-accent-hover", "--rgl-accent-soft", "--rgl-accent-text", "--rgl-focus"]],
      [
        "Status",
        ["--rgl-success", "--rgl-success-soft", "--rgl-warning", "--rgl-warning-soft", "--rgl-error", "--rgl-error-soft", "--rgl-danger", "--rgl-info-soft"],
      ],
      ["Overlays", ["--rgl-tooltip-bg", "--rgl-backdrop"]],
    ];
    const ref = useRef<HTMLDivElement>(null);
    const [values, setValues] = useState<Record<string, string>>({});
    useEffect(() => {
      if (!ref.current) return;
      const css = getComputedStyle(ref.current);
      setValues(Object.fromEntries(groups.flatMap(([, names]) => names).map((n) => [n, css.getPropertyValue(n).trim()])));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
      <div ref={ref} className="rgl-root" style={page}>
        {groups.map(([title, names]) => (
          <Section key={title} title={title}>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(10rem, 1fr))", gap: 12 }}>
              {names.map((n) => (
                <li key={n} style={{ border: "1px solid var(--rgl-border)", borderRadius: "var(--rgl-radius)", overflow: "hidden" }}>
                  <div style={{ height: 56, background: `var(${n})`, borderBottom: "1px solid var(--rgl-border)" }} />
                  <div style={{ padding: "0.5rem 0.6rem", fontSize: "var(--rgl-font-sm)" }}>
                    <code>{n.replace("--rgl-", "")}</code>
                    <div style={{ color: "var(--rgl-muted)", minHeight: "1.4em" }}>{values[n] ?? ""}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
    );
  },
};

/** The type scale. Components inherit the app's font through `--rgl-font`. */
export const Type: Story = {
  render: () => (
    <div className="rgl-root" style={page}>
      <Section title="Sizes" note="Set --rgl-font to use your own typeface.">
        <div style={{ display: "grid", gap: 10 }}>
          {[
            ["lg", "Section titles and panel headings"],
            ["md", "Body text, inputs and buttons"],
            ["sm", "Secondary text, captions and card summaries"],
            ["xs", "Labels, footers and small print"],
          ].map(([size, use]) => (
            <div key={size} style={{ display: "grid", gridTemplateColumns: "5rem 1fr", alignItems: "baseline", gap: 12 }}>
              <code style={{ color: "var(--rgl-muted)", fontSize: "var(--rgl-font-xs)" }}>font-{size}</code>
              <span style={{ fontSize: `var(--rgl-font-${size})` }}>{use}</span>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Text colours">
        <p style={{ margin: 0 }}>
          Main text for what people read. <span style={{ color: "var(--rgl-muted)" }}>Muted text for what supports it.</span>{" "}
          <a href="#type" style={{ color: "var(--rgl-accent)" }}>
            Links and actions in the accent.
          </a>
        </p>
      </Section>
    </div>
  ),
};

/** The spacing scale, the corner radius and the shadows. `Stack` and `Group` take the spacing steps by name. */
export const Spacing: Story = {
  name: "Spacing and depth",
  render: () => (
    <div className="rgl-root" style={page}>
      <Section title="Spacing" note="--rgl-space-xs to --rgl-space-xl. Override them to make every gap tighter or roomier.">
        <div style={{ display: "grid", gap: 10 }}>
          {["xs", "sm", "md", "lg", "xl"].map((step) => (
            <div key={step} style={{ display: "grid", gridTemplateColumns: "5rem 1fr", alignItems: "center", gap: 12 }}>
              <code style={{ color: "var(--rgl-muted)", fontSize: "var(--rgl-font-xs)" }}>space-{step}</code>
              <span style={{ inlineSize: `var(--rgl-space-${step})`, blockSize: "1rem", background: "var(--rgl-accent)", borderRadius: 2 }} />
            </div>
          ))}
        </div>
      </Section>
      <Section title="Radius and shadows" note="--rgl-radius rounds every panel, card and control; three shadows lift menus, cards and dialogs.">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 20 }}>
          {["sm", "md", "lg"].map((d) => (
            <div
              key={d}
              style={{
                inlineSize: 140,
                blockSize: 80,
                display: "grid",
                placeItems: "center",
                background: "var(--rgl-bg)",
                border: "1px solid var(--rgl-border)",
                borderRadius: "var(--rgl-radius)",
                boxShadow: `var(--rgl-shadow-${d})`,
              }}
            >
              <code style={{ fontSize: "var(--rgl-font-xs)" }}>shadow-{d}</code>
            </div>
          ))}
        </div>
      </Section>
    </div>
  ),
};
