import { useId, type ReactElement } from "react";
import { Banner } from "../ui/Banner";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { InputMessage, TextField } from "../ui/TextField";
import type { BannerContent, BannerTone } from "./types";

/** The longest banner message (the engine's BANNER_MAX; kept here so the editor needs no engine import). */
const MAX = 280;
const LINK_OK = /^(https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|\/(?!\/)[^\s]*)$/i;
const TONES: { value: BannerTone; label: string }[] = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "critical", label: "Critical" },
];

/** An ISO time as a datetime-local field's value, in this browser's time zone. */
export function toLocalInput(iso: string | undefined): string {
  if (!iso) return "";
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`;
}

/** A datetime-local value (this browser's time zone) as an ISO time; undefined when empty or not a time. */
export function fromLocalInput(local: string | undefined): string | undefined {
  if (!local?.trim()) return undefined;
  const t = new Date(local);
  return Number.isNaN(t.getTime()) ? undefined : t.toISOString();
}

/** The banner as the editor keeps it: times as datetime-local values. */
export function bannerDraft(b: BannerContent | undefined): BannerContent {
  return { ...(b ?? { message: "" }), starts: toLocalInput(b?.starts), ends: toLocalInput(b?.ends) };
}

/** The editor's banner as it is saved: trimmed, times back to ISO, the link dropped when empty. */
export function bannerToSave(b: BannerContent): BannerContent {
  const label = b.link?.label.trim() ?? "";
  const href = b.link?.href.trim() ?? "";
  return {
    enabled: !!b.enabled,
    message: b.message.trim(),
    tone: b.tone ?? "info",
    ...(label || href ? { link: { label, href } } : {}),
    ...(fromLocalInput(b.starts) ? { starts: fromLocalInput(b.starts) } : {}),
    ...(fromLocalInput(b.ends) ? { ends: fromLocalInput(b.ends) } : {}),
    dismissible: b.dismissible !== false,
  };
}

/** What is wrong with a draft banner, field by field. */
export function bannerProblems(b: BannerContent): { message?: string; link?: string; ends?: string } {
  const out: { message?: string; link?: string; ends?: string } = {};
  if (b.enabled && !b.message.trim()) out.message = "Write the message before turning the banner on.";
  const label = b.link?.label.trim() ?? "";
  const href = b.link?.href.trim() ?? "";
  if (href && !LINK_OK.test(href)) out.link = "Use https://, mailto: or a path such as /status.";
  else if (href && !label) out.link = "Give the link a label.";
  else if (label && !href) out.link = "Add the link's address.";
  const s = fromLocalInput(b.starts);
  const e = fromLocalInput(b.ends);
  if (s && e && Date.parse(e) <= Date.parse(s)) out.ends = "End it after it starts.";
  return out;
}

/** The section's one-line summary while it is closed. */
export function bannerSummary(b: BannerContent | undefined): string {
  if (!b?.enabled || !b.message.trim()) return "Off";
  const tone = TONES.find((t) => t.value === (b.tone ?? "info"))?.label ?? "Info";
  const until = fromLocalInput(b.ends);
  return `On · ${tone}${until ? ` · until ${new Date(until).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}`;
}

export interface BannerFieldsProps {
  value: BannerContent;
  onChange: (value: BannerContent) => void;
}

/**
 * Organization > Site > Banner: turn the organization-wide banner on or off, write it, pick how serious it is, add a
 * link, set when it shows, and whether people may close it. A preview shows it as everyone will see it.
 */
export function BannerFields({ value, onChange }: BannerFieldsProps): ReactElement {
  const msgId = useId();
  const countId = useId();
  const set = (patch: Partial<BannerContent>) => onChange({ ...value, ...patch });
  const setLink = (patch: Partial<{ label: string; href: string }>) => set({ link: { label: "", href: "", ...value.link, ...patch } });
  const bad = bannerProblems(value);
  const left = MAX - value.message.length;
  return (
    <div className="rgl-banneredit">
      <Switch label="Show the banner" checked={!!value.enabled} onChange={(enabled) => set({ enabled })} />
      <div className="rgl-field rgl-field--block">
        <label htmlFor={msgId}>Message</label>
        <textarea
          id={msgId}
          className="rgl-textarea"
          rows={2}
          maxLength={MAX}
          value={value.message}
          placeholder="Scheduled maintenance on Saturday from 8 to 10 PM. Sign-in and uploads will be unavailable."
          aria-invalid={bad.message ? true : undefined}
          aria-describedby={countId}
          onChange={(e) => set({ message: e.target.value })}
        />
        {bad.message ? (
          <InputMessage status="invalid">{bad.message}</InputMessage>
        ) : (
          <p id={countId} className="rgl-banneredit__count rgl-muted">
            {left} characters left
          </p>
        )}
      </div>
      <SegmentedControl label="Type" options={TONES} value={value.tone ?? "info"} onChange={(tone) => set({ tone })} />
      <div className="rgl-sitesettings__grid">
        <TextField label="Link label" value={value.link?.label ?? ""} onChange={(label) => setLink({ label })} placeholder="Details" />
        <TextField
          label="Link address"
          value={value.link?.href ?? ""}
          onChange={(href) => setLink({ href })}
          inputMode="url"
          placeholder="https://status.example.gov"
          status={bad.link ? "invalid" : "idle"}
          message={bad.link}
        />
        <TextField label="Starts" type="datetime-local" value={value.starts ?? ""} onChange={(starts) => set({ starts })} hint="Empty: at once" />
        <TextField
          label="Ends"
          type="datetime-local"
          value={value.ends ?? ""}
          onChange={(ends) => set({ ends })}
          hint="Empty: until turned off"
          status={bad.ends ? "invalid" : "idle"}
          message={bad.ends}
        />
      </div>
      <Switch label="People can close it" checked={value.dismissible !== false} onChange={(dismissible) => set({ dismissible })} />
      <figure className="rgl-banneredit__preview">
        <figcaption className="rgl-muted">Preview</figcaption>
        {/* A picture of the banner: its link and close button do nothing here, so they take no focus. */}
        <div inert>
          <Banner
            tone={value.tone}
            link={value.link?.label.trim() && value.link.href.trim() ? value.link : undefined}
            label="Banner preview"
            fluid
            onDismiss={value.dismissible !== false ? () => undefined : undefined}
          >
            {value.message.trim() || "Your message"}
          </Banner>
        </div>
      </figure>
    </div>
  );
}
