import { Eye, Plus, Upload, X } from "lucide-react";
import { useRef, useState, type ReactElement } from "react";
import { BasemapPreview } from "../basemaps/BasemapPreview";
import { basemapKind, basemapUrlOk, PMTILES_FLAVORS, type BasemapSpec, type PmtilesFlavor } from "../catalog/basemaps";
import type { BBox } from "../catalog/types";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";
import { Notice } from "../layout/feedback";
import { Button, IconButton } from "../ui/Button";
import { FilePicker } from "../ui/FileDrop";
import { ProgressBar } from "../ui/ProgressBar";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { TextField } from "../ui/TextField";
import type { MapDefaults } from "./types";

const FLAVOR_LABEL: Record<PmtilesFlavor, MessageKey> = {
  light: "basemaps.flavorLight",
  dark: "basemaps.flavorDark",
  white: "basemaps.flavorWhite",
  grayscale: "basemaps.flavorGrayscale",
  black: "basemaps.flavorBlack",
};

/** What is wrong with each basemap row, by id: its name or its address. */
export function basemapRowProblems(list: readonly BasemapSpec[]): Record<string, "title" | "url"> {
  const out: Record<string, "title" | "url"> = {};
  for (const b of list) {
    if (!b.title.trim()) out[b.id] = "title";
    else if (!basemapUrlOk(b.url.trim())) out[b.id] = "url";
  }
  return out;
}

const newId = () => `basemap-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export interface BasemapsFieldsProps {
  /** The map defaults being edited: `basemaps` and `allowOnlineBasemaps` change here. */
  value: MapDefaults;
  /** Called with the changed fields. */
  onChange: (patch: Partial<MapDefaults>) => void;
  /** Where previews look. */
  bbox?: BBox;
  /** Keeps an uploaded `.pmtiles` file and returns its address (PortalAdapter.uploadBasemap). Without it, add by address only. */
  upload?: (file: File, onProgress?: (fraction: number) => void) => Promise<string>;
  /** Heading level for the list's heading. */
  headingLevel?: 3 | 4 | 5;
}

/**
 * The organization's own basemaps: each a name and an address (a PMTiles file, a style, or XYZ/WMTS tiles) or an
 * uploaded `.pmtiles` file, with a live preview, plus the switch that allows the public basemaps.
 */
export function BasemapsFields({ value, onChange, bbox, upload, headingLevel = 3 }: BasemapsFieldsProps): ReactElement {
  const t = useT();
  const list = value.basemaps ?? [];
  const online = value.allowOnlineBasemaps !== false;
  const problems = basemapRowProblems(list);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [sending, setSending] = useState<{ name: string; fraction: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (basemaps: BasemapSpec[]) => onChange({ basemaps });
  const update = (id: string, patch: Partial<BasemapSpec>) => set(list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const shown = list.find((b) => b.id === previewId && !problems[b.id]);
  const H = `h${headingLevel}` as "h3" | "h4" | "h5";

  const sendFile = async (file: File | undefined) => {
    if (!file || !upload) return;
    setError(null);
    if (!/\.pmtiles$/i.test(file.name)) return setError(t("basemaps.onlyPmtiles"));
    setSending({ name: file.name, fraction: 0 });
    try {
      const url = await upload(file, (fraction) => setSending({ name: file.name, fraction }));
      const id = newId();
      set([...list, { id, title: file.name.replace(/\.pmtiles$/i, ""), url, kind: "pmtiles" }]);
      setPreviewId(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(null);
    }
  };

  return (
    <div className="rgl-basemapsedit">
      <Switch label={t("basemaps.allowOnline")} checked={online} onChange={(on) => onChange({ allowOnlineBasemaps: on })} />
      <p className="rgl-muted rgl-basemapsedit__hint">{online ? t("basemaps.allowOnlineOn") : t("basemaps.allowOnlineOff")}</p>
      <H className="rgl-basemapsedit__heading">{t("basemaps.yours")}</H>
      {list.length === 0 ? <p className="rgl-muted">{t("basemaps.noneYet")}</p> : null}
      <ul className="rgl-basemapsedit__list" role="list">
        {list.map((b) => {
          const kind = b.kind ?? basemapKind(b.url);
          return (
            <li key={b.id} className={kind === "pmtiles" ? "rgl-basemapsedit__row" : "rgl-basemapsedit__row rgl-basemapsedit__row--nolook"}>
              <TextField
                className="rgl-basemapsedit__name"
                label={t("portal.site.label")}
                value={b.title}
                onChange={(title) => update(b.id, { title })}
                status={problems[b.id] === "title" ? "invalid" : "idle"}
                message={problems[b.id] === "title" ? t("basemaps.giveName") : undefined}
              />
              <TextField
                className="rgl-basemapsedit__url"
                label={t("portal.site.address")}
                value={b.url}
                onChange={(url) => update(b.id, { url, kind: undefined })}
                inputMode="url"
                placeholder="https://example.gov/basemap.pmtiles"
                status={problems[b.id] === "url" && b.url.trim() ? "invalid" : "idle"}
                message={problems[b.id] === "url" && b.url.trim() ? t("basemaps.addressRule") : t(`basemaps.kind_${kind}` as MessageKey)}
              />
              {kind === "pmtiles" ? (
                <Select
                  className="rgl-basemapsedit__look"
                  label={t("basemaps.look")}
                  value={b.flavor ?? "light"}
                  onChange={(flavor) => update(b.id, { flavor })}
                  options={PMTILES_FLAVORS.map((f) => ({ value: f, label: t(FLAVOR_LABEL[f]) }))}
                />
              ) : null}
              <div className="rgl-basemapsedit__actions">
                <IconButton
                  label={t("basemaps.preview", { title: b.title || t("basemaps.thisBasemap") })}
                  icon={<Eye size={16} aria-hidden="true" />}
                  onClick={() => setPreviewId(previewId === b.id ? null : b.id)}
                  disabled={!!problems[b.id]}
                  aria-pressed={previewId === b.id}
                />
                <IconButton
                  label={t("portal.site.remove3", { label: b.title || t("basemaps.thisBasemap") })}
                  icon={<X size={16} aria-hidden="true" />}
                  onClick={() => set(list.filter((x) => x.id !== b.id))}
                />
              </div>
              {shown?.id === b.id ? <BasemapPreview className="rgl-basemapsedit__preview" spec={shown} bbox={bbox} allowOnline={online} /> : null}
            </li>
          );
        })}
      </ul>
      {sending ? <ProgressBar label={t("basemaps.uploading", { name: sending.name })} value={sending.fraction} /> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="rgl-basemapsedit__add">
        <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => set([...list, { id: newId(), title: "", url: "" }])} disabled={list.length >= 20}>
          {t("basemaps.add")}
        </Button>
        {upload ? (
          <>
            <Button icon={<Upload size={16} aria-hidden="true" />} onClick={() => fileRef.current?.click()} disabled={!!sending || list.length >= 20}>
              {t("basemaps.uploadFile")}
            </Button>
            <FilePicker ref={fileRef} accept=".pmtiles" onFiles={(files) => void sendFile(files?.[0])} />
          </>
        ) : null}
      </div>
    </div>
  );
}
