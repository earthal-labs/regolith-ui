import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogExplorerApp, CatalogPortalApp, themeCss, themeStyle, type RegolithTheme } from "../../src";
import { CATALOG_URL, US_VIEW } from "../catalog";
import type { ArgTypes } from "@storybook/react-vite";
import { Showcase } from "./Showcase";

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))", alignItems: "start" } as const;
const column = {
  display: "grid",
  alignContent: "start",
  gap: 16,
  padding: "24px clamp(16px, 3vw, 32px) 40px",
  minWidth: 0,
  minHeight: "100%",
  boxSizing: "border-box",
} as const;
const caption = { margin: 0, fontSize: "var(--rgl-font-sm)", color: "var(--rgl-muted)", fontFamily: "var(--rgl-font)" } as const;
const token = (description: string, control: ArgTypes[string]["control"]): ArgTypes[string] => ({ description, control, table: { category: "Theme" } });

const meta = { title: "Theming/Themes", parameters: { layout: "fullscreen", ownTheme: true } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const THEMES = [
  { className: "", name: "Default", note: "No theme: the library's own tokens." },
  {
    className: "rgl-theme-space-agency",
    name: "Space agency",
    note: "A space agency's public design system: square corners, bold tight headings, red primary buttons, dashed focus rings.",
  },
  { className: "rgl-theme-glass", name: "Glass", note: "Translucent glass: blurred, bright-rimmed layers, capsule buttons and fields, green switches." },
  {
    className: "rgl-theme-federal",
    name: "US federal",
    note: "The US government's web design system: serif headings, square fields, alerts with a thick edge.",
  },
];

/**
 * The same screen of components in each theme, each inside its theme class. Nothing but the class changes: the
 * themes are plain CSS files that set the library's design tokens.
 */
export const SideBySide: Story = {
  name: "Side by side",
  render: () => (
    <div style={{ ...grid, minHeight: "100vh" }}>
      {THEMES.map((t) => (
        <section
          key={t.name}
          className={t.className || undefined}
          style={{ ...column, background: "var(--rgl-page, var(--rgl-surface))" }}
          aria-label={`${t.name} theme`}
        >
          <p style={caption}>
            <strong>{t.name}</strong> {t.note}
          </p>
          <Showcase />
        </section>
      ))}
    </div>
  ),
};

/** `.rgl-theme-space-agency` around the open-data portal template: a whole app restyled by one class. */
export const SpaceAgencyPortal: Story = {
  name: "Space agency: portal",
  render: () => (
    <div className="rgl-theme-space-agency" style={{ minHeight: "100vh" }}>
      <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" />
    </div>
  ),
};

/** `.rgl-theme-glass` around the map viewer: the panels and map widgets turn to glass over the map. */
export const GlassMapViewer: Story = {
  name: "Glass: map viewer",
  render: () => (
    <div className="rgl-theme-glass" style={{ height: "100vh" }}>
      <CatalogExplorerApp catalogUrl={CATALOG_URL} title="County explorer" initialVisible={["boundaries/us-counties"]} view={US_VIEW} />
    </div>
  ),
};

/** `.rgl-theme-glass` around the open-data portal template. */
export const GlassPortal: Story = {
  name: "Glass: portal",
  render: () => (
    <div className="rgl-theme-glass" style={{ minHeight: "100vh" }}>
      <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" />
    </div>
  ),
};

/** `.rgl-theme-federal` around the open-data portal template. */
export const FederalPortal: Story = {
  name: "US federal: portal",
  render: () => (
    <div className="rgl-theme-federal" style={{ minHeight: "100vh" }}>
      <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" />
    </div>
  ),
};

type BuildArgs = Required<
  Pick<RegolithTheme, "accent" | "accentText" | "font" | "radius" | "radiusPill" | "headingCase" | "headingTracking" | "page" | "raised" | "raisedBlur">
>;

/**
 * Write your own theme as an object and apply it with `style={themeStyle(theme)}`: change the controls and the
 * screen and the code under it follow. `themeCss(theme, ".my-site")` gives the same theme as a stylesheet rule.
 */
export const BuildYourOwn: StoryObj<BuildArgs> = {
  name: "Build your own",
  args: {
    accent: "#7c3aed",
    accentText: "#ffffff",
    font: "Georgia, 'Times New Roman', serif",
    radius: "10px",
    radiusPill: "999px",
    headingCase: "none",
    headingTracking: "normal",
    page: "linear-gradient(160deg, #f5f3ff, #ecfeff)",
    raised: "#ffffff",
    raisedBlur: "none",
  },
  argTypes: {
    accent: token("Buttons, links, selection and focus (`accent`). Keep 4.5:1 against the background and the accent text.", "color"),
    accentText: token("Text on accent fills (`accentText`).", "color"),
    font: token("Typeface (`font`); headings follow unless `headingFont` is set.", "text"),
    radius: token("Corners of panels, cards, fields and buttons (`radius`).", "text"),
    radiusPill: token("Corners of switches, chips and badges (`radiusPill`): 999px for pills, or the same as `radius`.", "text"),
    headingCase: { ...token("Letter case of headings and titles (`headingCase`).", "inline-radio"), options: ["none", "uppercase"] },
    headingTracking: token("Letter spacing of headings (`headingTracking`), e.g. 0.08em.", "text"),
    page: token("Background behind everything (`page`): a colour, gradient or image.", "text"),
    raised: token("Panels, cards, menus and dialogs (`raised`). Try rgb(255 255 255 / 0.55) with a blur.", "text"),
    raisedBlur: token("Backdrop filter behind raised surfaces (`raisedBlur`), e.g. blur(20px).", "text"),
  },
  parameters: { layout: "fullscreen" },
  render: (args) => (
    <div style={{ ...grid, ...themeStyle(args), minHeight: "100vh", background: "var(--rgl-page)", color: "var(--rgl-text)" }}>
      <div style={column}>
        <Showcase title="Your theme" />
      </div>
      <pre
        tabIndex={0}
        aria-label="This theme as code"
        style={{ ...column, margin: 0, display: "block", whiteSpace: "pre-wrap", fontSize: "var(--rgl-font-sm)", background: "#0f172a", color: "#e2e8f0" }}
      >
        {`import { themeStyle } from "@earthal-labs/regolith-ui";\n\n<div style={themeStyle(${JSON.stringify(args, null, 2).replace(/"(\w+)":/g, "$1:")})}>\n\n/* or, as a stylesheet: */\n${themeCss(args, ".my-site")}`}
      </pre>
    </div>
  ),
};
