// Themes: the library's look is set by the --rgl-* custom properties in src/styles/tokens.css. These helpers give
// those tokens typed names, so a theme can be written as an object, checked by the compiler and applied with `style`
// or turned into a stylesheet. Plain TypeScript (no React import), so it is part of the headless core too.
import { brandColorVars } from "./portal/brandCore";

/** Every design token a theme can set, by its name in a theme object and the custom property it writes. */
export const THEME_TOKENS = {
  // Type
  font: "--rgl-font",
  headingFont: "--rgl-heading-font",
  headingCase: "--rgl-heading-case",
  headingTracking: "--rgl-heading-tracking",
  labelFont: "--rgl-label-font",
  labelCase: "--rgl-label-case",
  labelTracking: "--rgl-label-tracking",
  fontXs: "--rgl-font-xs",
  fontSm: "--rgl-font-sm",
  fontMd: "--rgl-font-md",
  fontLg: "--rgl-font-lg",
  // Colour
  text: "--rgl-text",
  muted: "--rgl-muted",
  bg: "--rgl-bg",
  surface: "--rgl-surface",
  border: "--rgl-border",
  page: "--rgl-page",
  pageWidth: "--rgl-page-width",
  raised: "--rgl-raised",
  raisedBlur: "--rgl-raised-blur",
  primary: "--rgl-primary",
  primaryText: "--rgl-primary-text",
  primaryHover: "--rgl-primary-hover",
  controlBorder: "--rgl-control-border",
  controlOn: "--rgl-control-on",
  switchOn: "--rgl-switch-on",
  accent: "--rgl-accent",
  accentText: "--rgl-accent-text",
  accentSoft: "--rgl-accent-soft",
  accentHover: "--rgl-accent-hover",
  focus: "--rgl-focus",
  error: "--rgl-error",
  success: "--rgl-success",
  warning: "--rgl-warning",
  infoSoft: "--rgl-info-soft",
  infoLine: "--rgl-info-line",
  successSoft: "--rgl-success-soft",
  successLine: "--rgl-success-line",
  warningSoft: "--rgl-warning-soft",
  warningLine: "--rgl-warning-line",
  errorSoft: "--rgl-error-soft",
  errorLine: "--rgl-error-line",
  danger: "--rgl-danger",
  dangerHover: "--rgl-danger-hover",
  dangerText: "--rgl-danger-text",
  controlOff: "--rgl-control-off",
  tooltipBg: "--rgl-tooltip-bg",
  tooltipText: "--rgl-tooltip-text",
  heroBg: "--rgl-hero-bg",
  heroText: "--rgl-hero-text",
  heroMuted: "--rgl-hero-muted",
  // Depth
  shadowSm: "--rgl-shadow-sm",
  shadowMd: "--rgl-shadow-md",
  shadowLg: "--rgl-shadow-lg",
  backdrop: "--rgl-backdrop",
  // Shape and space
  radiusSm: "--rgl-radius-sm",
  radius: "--rgl-radius",
  radiusPill: "--rgl-radius-pill",
  buttonRadius: "--rgl-button-radius",
  buttonWeight: "--rgl-button-weight",
  controlRadius: "--rgl-control-radius",
  noticeBorder: "--rgl-notice-border",
  noticeEdge: "--rgl-notice-edge",
  // Focus
  focusWidth: "--rgl-focus-width",
  focusStyle: "--rgl-focus-style",
  focusOffset: "--rgl-focus-offset",
  gap: "--rgl-gap",
  spaceXs: "--rgl-space-xs",
  spaceSm: "--rgl-space-sm",
  spaceMd: "--rgl-space-md",
  spaceLg: "--rgl-space-lg",
  spaceXl: "--rgl-space-xl",
} as const;

export type ThemeToken = keyof typeof THEME_TOKENS;

/**
 * A theme: any of the library's design tokens, each a CSS value. Leave a token out to keep the library's default (or
 * the value an outer theme set). `headingCase` is `none` or `uppercase`; `page` and `heroBg` take any background
 * (colour, gradient or image); `raisedBlur` takes a backdrop-filter such as `blur(20px) saturate(160%)`.
 */
export type RegolithTheme = {
  [K in ThemeToken]?: K extends "headingCase" | "labelCase" ? "none" | "uppercase" : K extends "focusStyle" ? "solid" | "dashed" | "dotted" : string;
};

/** The custom properties a theme sets, as an object for an element's `style` (`style={themeStyle(theme)}` in React). */
export function themeStyle(theme: RegolithTheme): Record<`--rgl-${string}`, string> {
  const out: Record<`--rgl-${string}`, string> = {};
  for (const [key, value] of Object.entries(theme)) {
    const name = THEME_TOKENS[key as ThemeToken];
    if (name && typeof value === "string" && value.trim()) out[name] = value.trim();
  }
  return out;
}

/**
 * A theme as a stylesheet rule, for a CSS file or a `<style>` tag rendered on the server:
 * `themeCss(theme, ".my-site")` gives `.my-site { --rgl-accent: ...; }`. The selector defaults to `:root`.
 */
export function themeCss(theme: RegolithTheme, selector = ":root"): string {
  const body = Object.entries(themeStyle(theme))
    .map(([name, value]) => `  ${name}: ${value.replace(/[;{}<>]/g, "")};`)
    .join("\n");
  return `${selector} {\n${body}\n}\n`;
}

/**
 * Accent tokens for a light theme from one #rrggbb colour: the colour darkened just enough to be readable on white,
 * its hover and soft fills, the focus ring and the Home band. Spread it into a theme: `{ ...accentTheme("#7c3aed") }`.
 */
export function accentTheme(color: string): RegolithTheme {
  const byName = Object.fromEntries(Object.entries(THEME_TOKENS).map(([key, name]) => [name, key])) as Record<string, ThemeToken>;
  const theme: RegolithTheme = {};
  for (const [name, value] of Object.entries(brandColorVars(color))) {
    const key = byName[name];
    if (key && key !== "headingCase" && key !== "labelCase" && key !== "focusStyle") theme[key] = value;
  }
  return theme;
}
