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

type SizeKey = "responsive" | "small" | "medium" | "large";
const SIZES: Record<SizeKey, { label: string; width: number | string; height: number }> = {
  responsive: { label: "Fit width", width: "100%", height: 450 },
  small: { label: "Small", width: 400, height: 300 },
  medium: { label: "Medium", width: 640, height: 480 },
  large: { label: "Large", width: 960, height: 600 },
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
export function EmbedButton({ embedUrl: base, title, label = "Embed", className }: EmbedButtonProps): ReactElement {
  const { map, visible, time, titleOf } = usePortolan();
  const [open, setOpen] = useState(false);
  const [sizeKey, setSizeKey] = useState<SizeKey>("responsive");
  const [legend, setLegend] = useState(true);
  const [name, setName] = useState("");
  const [view, setView] = useState<{ zoom?: number; lat?: number; lng?: number }>({});

  const openDialog = () => {
    const c = map?.getCenter();
    setView(map && c ? { zoom: map.getZoom(), lat: c.lat, lng: c.lng } : {});
    setName(title ?? (visible.length ? `Map of ${visible.map(titleOf).join(", ")}` : "Map"));
    setOpen(true);
  };

  // Code pasted into another site needs an absolute address.
  const absolute = useMemo(() => (typeof document === "undefined" ? base : new URL(base, document.baseURI).href), [base]);
  const src = useMemo(() => embedUrl(absolute, { ...view, layers: visible, time: time ?? undefined, legend }), [absolute, view, visible, time, legend]);
  const size = SIZES[sizeKey];
  const code = useMemo(() => embedSnippet({ src, title: name.trim() || "Map", width: size.width, height: size.height }), [src, name, size]);

  return (
    <>
      <Button collapse className={className} onClick={openDialog} icon={<Code2 size={16} aria-hidden="true" />}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        heading="Embed this map"
        footer={
          <>
            <ButtonLink variant="quiet" href={src} external>
              Preview
            </ButtonLink>
            <CopyButton variant="primary" value={code} what="Embed code">
              Copy code
            </CopyButton>
          </>
        }
      >
        <div className="rgl-embed-form">
          <p className="rgl-muted">Paste into a web page to show this view.</p>
          <SegmentedControl
            label="Size"
            options={(Object.keys(SIZES) as SizeKey[]).map((k) => ({ value: k, label: SIZES[k].label }))}
            value={sizeKey}
            onChange={setSizeKey}
          />
          <Switch checked={legend} onChange={setLegend} label="Show the legend" />
          <TextField label="Name for screen readers" value={name} onChange={setName} />
          <TextField label="Code" multiline rows={4} readOnly selectOnFocus className="rgl-embed-form__code" value={code} onChange={() => undefined} />
        </div>
      </Dialog>
    </>
  );
}
