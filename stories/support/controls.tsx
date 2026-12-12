// Shared pieces for the Playground stories: an icon picker for icon props and a width control for the frame around a
// component, so a reader can try a component at any size without changing the browser window.
import type { ArgTypes } from "@storybook/react-vite";
import { Bell, Download, Layers, Map as MapIcon, Plus, Search, Settings, Share2, Trash2, Upload } from "lucide-react";
import type { ComponentType, CSSProperties, ReactNode } from "react";

const ICONS = { Download, Layers, Map: MapIcon, Plus, Search, Settings, Share: Share2, Trash: Trash2, Upload, Bell };

/** An argType for a prop that takes an icon element: pick one of a few icons, or none. */
export const iconArg = (description = "Icon shown before the text."): ArgTypes[string] => ({
  description,
  options: ["none", ...Object.keys(ICONS)],
  mapping: {
    none: undefined,
    ...Object.fromEntries(Object.entries(ICONS).map(([name, Icon]) => [name, <Icon key={name} size={16} aria-hidden />])),
  },
  control: { type: "select" },
});

/** Story-only args (not props of the component): grouped apart in the controls panel. */
export const storyArg = (description: string, control: ArgTypes[string]["control"]): ArgTypes[string] => ({
  description,
  control,
  table: { category: "Story frame" },
});

export const frameWidthArg = storyArg("Width of the box the component sits in, in pixels. 0 fills the canvas.", {
  type: "range",
  min: 0,
  max: 1600,
  step: 10,
});

/** The box a component sits in: a fixed width when `width` is set, so a reader can see how it reflows. */
export function Frame({ width, children, style }: { width?: number; children: ReactNode; style?: CSSProperties }) {
  return <div style={{ maxWidth: width ? `${width}px` : undefined, minWidth: 0, ...style }}>{children}</div>;
}

/** Callback props are wired by each story; hide them from the controls so the panel lists only what can be changed. */
export const hidden: ArgTypes[string] = { table: { disable: true } };

/** Reference-catalog collections the map playgrounds offer. */
export const LAYERS = [
  "boundaries/us-counties",
  "reference/natural-earth-countries",
  "reference/natural-earth-populated-places",
  "boundaries/boston-open-space",
];

/**
 * argTypes for a story whose args differ from the component's props (story-only args, props it hides): skips the
 * key check so props the story sets itself can still be hidden from the panel.
 */
export const looseArgTypes = <A,>(argTypes: ArgTypes): Partial<ArgTypes<A>> => argTypes as Partial<ArgTypes<A>>;

/** The component for a meta whose args are the story's own: keeps its props table without tying args to its props. */
export const asStoryComponent = <A,>(component: unknown): ComponentType<A> => component as ComponentType<A>;
