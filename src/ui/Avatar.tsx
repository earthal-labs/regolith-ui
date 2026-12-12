import { useState } from "react";

export interface AvatarProps {
  /** Person or organisation; gives the initials, the colour and the accessible name. */
  name: string;
  /** Picture. Falls back to initials when missing or broken. */
  src?: string | null;
  /** "xs" 1.25rem, "sm" 1.5rem, "md" 2rem (default), "lg" 2.75rem, "xl" 4rem. */
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  /** Circle for people (default), rounded square for organisations and data providers. */
  shape?: "circle" | "square";
  /** Hide from screen readers when the name is written next to it. */
  decorative?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Colours that keep white initials at 4.5:1 or better. */
const PALETTE = ["#1d5fb8", "#0f766e", "#6d28d9", "#9a3412", "#be123c", "#3f6212", "#0e7490", "#475569", "#a21caf", "#1e40af"];

/** The same name always gets the same colour. */
export function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length]!;
}

/** Up to two letters: first and last word ("Earthal Labs" → "EL"), or the first two of one word ("NOAA" → "NO"). */
export function initialsOf(name: string): string {
  // An email stands in for a missing name: use the part before the @, as the user menu does ("jo.doe@..." is JD).
  const words = (name.includes("@") && !/\s/.test(name.trim()) ? name.trim().split("@")[0]! : name)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

/** A picture or initials for a person, an organisation or a data provider. */
export function Avatar({ name, src, size = "md", shape = "circle", decorative, className }: AvatarProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const cls = [`rgl-avatar rgl-avatar--${size} rgl-avatar--${shape}`, className].filter(Boolean).join(" ");
  const label = decorative ? { "aria-hidden": true as const } : { role: "img", "aria-label": name };
  if (src && failed !== src) {
    return (
      <span className={cls} {...label}>
        <img src={src} alt="" onError={() => setFailed(src)} />
      </span>
    );
  }
  return (
    <span className={`${cls} rgl-avatar--initials`} style={{ background: avatarColor(name) }} {...label}>
      <span className="rgl-trim" aria-hidden="true">
        {initialsOf(name)}
      </span>
    </span>
  );
}

export interface AvatarGroupProps {
  /** The people to show, first ones first. */
  people: { name: string; src?: string | null }[];
  /** Show at most this many, then "+N". Default 4. */
  max?: number;
  /** Size of each avatar. Default "sm". */
  size?: AvatarProps["size"];
  /** Circles or rounded squares, as on `Avatar`. */
  shape?: AvatarProps["shape"];
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Overlapping avatars with a count for the rest: who maintains a dataset, who can see it. */
export function AvatarGroup({ people, max = 4, size = "sm", shape, className }: AvatarGroupProps) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className={[`rgl-avatars rgl-avatars--${size}`, className].filter(Boolean).join(" ")} role="img" aria-label={people.map((p) => p.name).join(", ")}>
      {shown.map((p, i) => (
        // Earlier faces sit on top, so an overlap only covers the edge of the next circle, never its initials.
        <span key={p.name} className="rgl-avatars__item" style={{ zIndex: shown.length - i + 1 }}>
          <Avatar name={p.name} src={p.src} size={size} shape={shape} decorative />
        </span>
      ))}
      {rest > 0 ? (
        <span className="rgl-avatars__item">
          <span className={`rgl-avatar rgl-avatar--${size} rgl-avatar--${shape ?? "circle"} rgl-avatar--more`} aria-hidden="true">
            <span className="rgl-trim">{`+${rest}`}</span>
          </span>
        </span>
      ) : null}
    </span>
  );
}
