import { forwardRef, type CSSProperties, type HTMLAttributes } from "react";

/** A step on the spacing scale: the `--rgl-space-*` tokens (0.25, 0.5, 0.75, 1 and 1.5rem by default). */
export type Space = "none" | "xs" | "sm" | "md" | "lg" | "xl";

const space = (s: Space) => (s === "none" ? "0" : `var(--rgl-space-${s})`);
const FLEX = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch", baseline: "baseline", between: "space-between" } as const;

export interface StackProps extends HTMLAttributes<HTMLDivElement> {
  /** Space between children. Default "md". */
  gap?: Space;
  /** How children line up across the stack. Default "stretch" (each as wide as the stack). */
  align?: "start" | "center" | "end" | "stretch";
}

/** Children one under another, evenly spaced. The layout most panels and forms need. */
export const Stack = /* @__PURE__ */ forwardRef<HTMLDivElement, StackProps>(function Stack({ gap = "md", align = "stretch", className, style, ...rest }, ref) {
  const own: CSSProperties = { gap: space(gap), alignItems: FLEX[align] };
  return <div ref={ref} className={["rgl-vstack", className].filter(Boolean).join(" ")} style={{ ...own, ...style }} {...rest} />;
});

export interface GroupProps extends HTMLAttributes<HTMLDivElement> {
  /** Space between children. Default "sm". */
  gap?: Space;
  /** How children line up across the row. Default "center". */
  align?: "start" | "center" | "end" | "stretch" | "baseline";
  /** How the row's free space is shared. Default "start". */
  justify?: "start" | "center" | "end" | "between";
  /** Let children wrap onto more lines when the row is too narrow. Default true. */
  wrap?: boolean;
}

/** Children side by side, evenly spaced, wrapping when there's no room: a row of buttons, chips or fields. */
export const Group = /* @__PURE__ */ forwardRef<HTMLDivElement, GroupProps>(function Group(
  { gap = "sm", align = "center", justify = "start", wrap = true, className, style, ...rest },
  ref,
) {
  const own: CSSProperties = { gap: space(gap), alignItems: FLEX[align], justifyContent: FLEX[justify], flexWrap: wrap ? "wrap" : "nowrap" };
  return <div ref={ref} className={["rgl-group", className].filter(Boolean).join(" ")} style={{ ...own, ...style }} {...rest} />;
});
