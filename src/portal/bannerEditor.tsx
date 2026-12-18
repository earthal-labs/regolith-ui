import { type ReactElement } from "react";
import { Banner } from "../ui/Banner";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { TextField } from "../ui/TextField";
import type { BannerContent, BannerTone } from "./types";
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";
import type { MessageKey } from "../i18n/messages";

/** The longest banner message (the engine's BANNER_MAX; kept here so the editor needs no engine import). */
const MAX = 280;
const LINK_OK = /^(https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|\/(?!\/)[^\s]*)$/i;
const TONES: { value: BannerTone; label: MessageKey }[] = [
  { value: "info", label: "portal.bannerEditor.info" },
  { value: "warning", label: "banner.warning" },
  { value: "critical", label: "portal.bannerEditor.critical" },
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
export function bannerProblems(b: BannerContent, t: Translate = english): { message?: string; link?: string; ends?: string } {
  const out: { message?: string; link?: string; ends?: string } = {};
  if (b.enabled && !b.message.trim()) out.message = t("portal.bannerEditor.writeTheMessageBefore");
  const label = b.link?.label.trim() ?? "";
  const href = b.link?.href.trim() ?? "";
  if (href && !LINK_OK.test(href)) out.link = t("portal.bannerEditor.useHttpsMailtoOr");
  else if (href && !label) out.link = t("portal.bannerEditor.giveTheLinkA");
  else if (label && !href) out.link = t("portal.bannerEditor.addTheLinksAddress");
  const s = fromLocalInput(b.starts);
  const e = fromLocalInput(b.ends);
  if (s && e && Date.parse(e) <= Date.parse(s)) out.ends = t("portal.bannerEditor.endItAfterIt");
  return out;
}

/** The section's one-line summary while it is closed. */
export function bannerSummary(b: BannerContent | undefined, t: Translate = english): string {
  if (!b?.enabled || !b.message.trim()) return t("portal.bannerEditor.off");
  const tone = t(TONES.find((o) => o.value === (b.tone ?? "info"))?.label ?? "portal.bannerEditor.info");
  const until = fromLocalInput(b.ends);
  if (!until) return t("portal.bannerEditor.on", { tone });
  return t("portal.bannerEditor.onUntil", { tone, until: new Date(until).toLocaleString(t.locale, { dateStyle: "medium", timeStyle: "short" }) });
}

export interface BannerFieldsProps {
  /** The banner being edited. */
  value: BannerContent;
  /** Called with the whole banner after each edit. */
  onChange: (value: BannerContent) => void;
}

/**
 * Organization > Site > Banner: turn the organization-wide banner on or off, write it, pick how serious it is, add a
 * link, set when it shows, and whether people may close it. A preview shows it as everyone will see it.
 */
export function BannerFields({ value, onChange }: BannerFieldsProps): ReactElement {
  const t = useT();
  const set = (patch: Partial<BannerContent>) => onChange({ ...value, ...patch });
  const setLink = (patch: Partial<{ label: string; href: string }>) => set({ link: { label: "", href: "", ...value.link, ...patch } });
  const bad = bannerProblems(value, t);
  const left = MAX - value.message.length;
  return (
    <div className="rgl-banneredit">
      <Switch label={t("portal.bannerEditor.showTheBanner")} checked={!!value.enabled} onChange={(enabled) => set({ enabled })} />
      <TextField
        label={t("portal.bannerEditor.message")}
        multiline
        rows={2}
        maxLength={MAX}
        value={value.message}
        placeholder={t("portal.bannerEditor.scheduledMaintenanceOnSaturday")}
        status={bad.message ? "invalid" : "idle"}
        message={bad.message ?? t("portal.bannerEditor.charactersLeft", { left })}
        onChange={(message) => set({ message })}
      />
      <SegmentedControl
        label={t("facet.kind")}
        options={TONES.map((o) => ({ ...o, label: t(o.label) }))}
        value={value.tone ?? "info"}
        onChange={(tone) => set({ tone })}
      />
      <div className="rgl-sitesettings__grid">
        <TextField
          label={t("portal.bannerEditor.linkLabel")}
          value={value.link?.label ?? ""}
          onChange={(label) => setLink({ label })}
          placeholder={t("item.details")}
        />
        <TextField
          label={t("portal.bannerEditor.linkAddress")}
          value={value.link?.href ?? ""}
          onChange={(href) => setLink({ href })}
          inputMode="url"
          placeholder="https://status.example.gov"
          status={bad.link ? "invalid" : "idle"}
          message={bad.link}
        />
        <TextField
          label={t("portal.bannerEditor.starts")}
          type="datetime-local"
          value={value.starts ?? ""}
          onChange={(starts) => set({ starts })}
          hint={t("portal.bannerEditor.emptyAtOnce")}
        />
        <TextField
          label={t("portal.bannerEditor.ends")}
          type="datetime-local"
          value={value.ends ?? ""}
          onChange={(ends) => set({ ends })}
          hint={t("portal.bannerEditor.emptyUntilTurnedOff")}
          status={bad.ends ? "invalid" : "idle"}
          message={bad.ends}
        />
      </div>
      <Switch label={t("portal.bannerEditor.peopleCanCloseIt")} checked={value.dismissible !== false} onChange={(dismissible) => set({ dismissible })} />
      <figure className="rgl-banneredit__preview">
        <figcaption className="rgl-muted">{t("embed.preview")}</figcaption>
        {/* A picture of the banner: its link and close button do nothing here, so they take no focus. */}
        <div inert>
          <Banner
            tone={value.tone}
            link={value.link?.label.trim() && value.link.href.trim() ? value.link : undefined}
            label={t("portal.bannerEditor.bannerPreview")}
            fluid
            onDismiss={value.dismissible !== false ? () => undefined : undefined}
          >
            {value.message.trim() || t("portal.bannerEditor.yourMessage")}
          </Banner>
        </div>
      </figure>
    </div>
  );
}
