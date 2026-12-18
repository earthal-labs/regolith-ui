import { Code2 } from "lucide-react";
import { useMemo, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { TextField } from "../ui/TextField";
import { Dialog } from "../ui/Dialog";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { Button, ButtonLink } from "../ui/Button";
import { CopyButton } from "../ui/CopyButton";
import { embedSnippet, embedUrl } from "./embed";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

type SizeKey = "responsive" | "small" | "medium" | "large";
const SIZES: Record<SizeKey, { label: MessageKey; width: number | string; height: number }> = {
  responsive: { label: "embed.fit", width: "100%", height: 450 },
  small: { label: "embed.small", width: 400, height: 300 },
  medium: { label: "embed.medium", width: 640, height: 480 },
  large: { label: "embed.large", width: 960, height: 600 },
};

export interface EmbedButtonProps {
  /** The page that shows an embedded map (an `EmbedMapApp`), e.g. "https://maps.example.org/embed.html". */
  embedUrl: string;
  /** The frame's accessible name to start with; people can change it. Default: the visible layers' names. */
  title?: string;
  /** The button's text. Default "Embed". */
  label?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * "Embed": a dialog with the HTML to paste into another site, so the current view, layers and time show there. Pick a
 * size, the legend, and the frame's name (read by screen readers); copy the code or preview it in a new tab.
 */
export function EmbedButton({ embedUrl: base, title, label: labelGiven, className }: EmbedButtonProps): ReactElement {
  const { map, visible, time, titleOf } = usePortolan();
  const t = useT();
  const label = labelGiven ?? t("embed.label");
  const [open, setOpen] = useState(false);
  const [sizeKey, setSizeKey] = useState<SizeKey>("responsive");
  const [legend, setLegend] = useState(true);
  const [name, setName] = useState("");
  const [view, setView] = useState<{ zoom?: number; lat?: number; lng?: number }>({});

  const openDialog = () => {
    const c = map?.getCenter();
    setView(map && c ? { zoom: map.getZoom(), lat: c.lat, lng: c.lng } : {});
    setName(title ?? (visible.length ? t("embed.mapOf", { names: visible.map(titleOf).join(", ") }) : t("map.label")));
    setOpen(true);
  };

  // Code pasted into another site needs an absolute address.
  const absolute = useMemo(() => (typeof document === "undefined" ? base : new URL(base, document.baseURI).href), [base]);
  const src = useMemo(() => embedUrl(absolute, { ...view, layers: visible, time: time ?? undefined, legend }), [absolute, view, visible, time, legend]);
  const size = SIZES[sizeKey];
  const code = useMemo(() => embedSnippet({ src, title: name.trim() || t("map.label"), width: size.width, height: size.height }), [src, name, size, t]);

  return (
    <>
      <Button collapse className={className} onClick={openDialog} icon={<Code2 size={16} aria-hidden="true" />}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        heading={t("embed.heading")}
        footer={
          <>
            <ButtonLink variant="quiet" href={src} external>
              {t("embed.preview")}
            </ButtonLink>
            <CopyButton variant="primary" value={code} what={t("embed.code")}>
              {t("embed.copy")}
            </CopyButton>
          </>
        }
      >
        <div className="rgl-embed-form">
          <p className="rgl-muted">{t("embed.help")}</p>
          <SegmentedControl
            label={t("item.size")}
            options={(Object.keys(SIZES) as SizeKey[]).map((k) => ({ value: k, label: t(SIZES[k].label) }))}
            value={sizeKey}
            onChange={setSizeKey}
          />
          <Switch checked={legend} onChange={setLegend} label={t("embed.legend")} />
          <TextField label={t("embed.name")} value={name} onChange={setName} />
          <TextField
            label={t("embed.codeShort")}
            multiline
            rows={4}
            readOnly
            selectOnFocus
            className="rgl-embed-form__code"
            value={code}
            onChange={() => undefined}
          />
        </div>
      </Dialog>
    </>
  );
}
