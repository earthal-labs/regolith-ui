import { useEffect, useMemo, useState, type ReactElement } from "react";
import { FileDrop } from "../ui/FileDrop";
import { safeHref } from "../catalog/url";
import { Notice } from "../layout/feedback";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { FormSections, type FormSection } from "../ui/FormSections";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { TextField } from "../ui/TextField";
import { itemDetailsFields, parseTags, SUMMARY_MAX } from "./itemDetails";
import type { ItemDetailsEdit, ThumbnailUpload } from "./types";
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";

export interface ItemDetailsEditorProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** What the item says now. */
  value: ItemDetailsEdit;
  /** Save the changed details; reject with a message fit to show. */
  onSave: (details: ItemDetailsEdit) => Promise<void>;
  /** "dataset" or "map", for the heading. Default "item". */
  kind?: string;
  /** Leave out fields an item kind doesn't have (a web map has no licence). */
  fields?: (keyof ItemDetailsEdit)[];
  /** The item's thumbnail now, shown beside the Thumbnail field. */
  thumbnail?: string;
  /** Save a new thumbnail. With it, the editor has a Thumbnail field; it runs before onSave. */
  onThumbnail?: (image: ThumbnailUpload) => Promise<void>;
}

/** Largest thumbnail accepted, in bytes. */
export const THUMBNAIL_MAX_BYTES = 1024 * 1024;
const THUMBNAIL_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

/** A chosen image file as a ThumbnailUpload, or a message saying why it can't be one. */
export async function thumbnailUpload(file: File, t: Translate = english): Promise<ThumbnailUpload | string> {
  const type = (THUMBNAIL_TYPES as readonly string[]).includes(file.type) ? (file.type as ThumbnailUpload["contentType"]) : null;
  if (!type) return t("portal.itemEditor.useAPngJpeg");
  if (file.size > THUMBNAIL_MAX_BYTES) return t("portal.itemEditor.useAnImageUnder");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { contentType: type, data: btoa(bin) };
}

const ALL_FIELDS: (keyof ItemDetailsEdit)[] = ["title", "summary", "description", "terms", "acknowledgements", "keywords", "license"];

/**
 * Edit an item's details: title, summary, description, terms of use, acknowledgements, tags and licence. The long
 * fields are Markdown with a formatting tool bar and a preview. Show it only to people who may edit the item; the
 * backend checks again.
 */
export function ItemDetailsEditor({ open, onClose, value, onSave, kind, fields = ALL_FIELDS, thumbnail, onThumbnail }: ItemDetailsEditorProps): ReactElement {
  const t = useT();
  const [image, setImage] = useState<File[]>([]);
  const imageUrl = useMemo(() => (image[0] && typeof URL.createObjectURL === "function" ? URL.createObjectURL(image[0]) : undefined), [image]);
  useEffect(() => () => (imageUrl ? URL.revokeObjectURL(imageUrl) : undefined), [imageUrl]);
  const [draft, setDraft] = useState<ItemDetailsEdit>(value);
  const [tags, setTags] = useState((value.keywords ?? []).join(", "));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setTags((value.keywords ?? []).join(", "));
    setImage([]);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open]);
  const has = (f: keyof ItemDetailsEdit) => fields.includes(f);
  const set = (patch: Partial<ItemDetailsEdit>) => setDraft((d) => ({ ...d, ...patch }));
  const titleMissing = has("title") && !draft.title?.trim();
  const summaryLong = (draft.summary ?? "").length > SUMMARY_MAX;
  // Only a licence someone typed here is checked: a catalog's own (say "Public domain") never blocks saving other fields.
  const licenceBad =
    has("license") && (draft.license ?? "") !== (value.license ?? "") && !!draft.license?.trim() && !/^[A-Za-z0-9.+-]{1,64}$/.test(draft.license.trim());

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={kind ? t("portal.itemEditor.editDetails", { kind }) : t("portal.itemEditor.editItemDetails")}
      size="lg"
      className="rgl-itemedit"
      footer={
        <FormActions
          onCancel={onClose}
          disabled={titleMissing || summaryLong || licenceBad}
          onSave={async () => {
            setError(null);
            try {
              if (onThumbnail && image[0]) {
                const upload = await thumbnailUpload(image[0], t);
                if (typeof upload === "string") throw new Error(upload);
                await onThumbnail(upload);
              }
              const picked = Object.fromEntries(Object.entries({ ...draft, keywords: parseTags(tags) }).filter(([k]) => has(k as keyof ItemDetailsEdit)));
              await onSave(itemDetailsFields(picked as ItemDetailsEdit));
              // "Saved" shows for a moment before the dialog closes.
              setTimeout(onClose, 700);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            }
          }}
        />
      }
    >
      {/* One section open at a time: each closed one shows what it holds now. */}
      <FormSections
        className="rgl-itemedit__sections"
        sections={(
          [
            has("title")
              ? {
                  id: "title",
                  title: t("webmap.title"),
                  preview: draft.title,
                  invalid: titleMissing,
                  children: (
                    <TextField
                      label={t("webmap.title")}
                      hideLabel
                      value={draft.title ?? ""}
                      onChange={(title) => set({ title })}
                      required
                      status={titleMissing ? "invalid" : "idle"}
                      message={titleMissing ? t("portal.itemEditor.giveItATitle") : undefined}
                    />
                  ),
                }
              : null,
            onThumbnail
              ? {
                  id: "thumbnail",
                  title: t("portal.itemEditor.thumbnail"),
                  preview: image[0] ? image[0].name : thumbnail ? t("portal.itemEditor.currentPicture") : t("basemap.none"),
                  children: (
                    <div className="rgl-itemedit__thumb">
                      {imageUrl || safeHref(thumbnail) ? <img className="rgl-itemedit__thumbimg" src={imageUrl ?? safeHref(thumbnail)} alt="" /> : null}
                      <FileDrop
                        files={image}
                        onChange={(files) => setImage(files.slice(-1))}
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        multiple={false}
                        maxSize={THUMBNAIL_MAX_BYTES}
                        listLabel={t("portal.itemEditor.chosenImage")}
                      />
                    </div>
                  ),
                }
              : null,
            has("summary")
              ? {
                  id: "summary",
                  title: t("app.summary"),
                  preview: draft.summary,
                  invalid: summaryLong,
                  children: (
                    <TextField
                      label={t("app.summary")}
                      hideLabel
                      value={draft.summary ?? ""}
                      onChange={(summary) => set({ summary })}
                      status={summaryLong ? "invalid" : "idle"}
                      message={summaryLong ? t("portal.itemEditor.keepItToCharacters", { max: SUMMARY_MAX }) : undefined}
                    />
                  ),
                }
              : null,
            has("description")
              ? {
                  id: "description",
                  title: t("fields.description"),
                  preview: plain(draft.description),
                  children: (
                    <MarkdownEditor
                      label={t("fields.description")}
                      hideLabel
                      value={draft.description ?? ""}
                      onChange={(description) => set({ description })}
                      rows={12}
                      maxLength={20_000}
                    />
                  ),
                }
              : null,
            has("terms")
              ? {
                  id: "terms",
                  title: t("item.termsOfUse"),
                  preview: plain(draft.terms),
                  children: (
                    <MarkdownEditor
                      label={t("item.termsOfUse")}
                      hideLabel
                      value={draft.terms ?? ""}
                      onChange={(terms) => set({ terms })}
                      rows={5}
                      maxLength={10_000}
                    />
                  ),
                }
              : null,
            has("acknowledgements")
              ? {
                  id: "acknowledgements",
                  title: t("item.acknowledgements"),
                  preview: plain(draft.acknowledgements),
                  children: (
                    <MarkdownEditor
                      label={t("item.acknowledgements")}
                      hideLabel
                      value={draft.acknowledgements ?? ""}
                      onChange={(acknowledgements) => set({ acknowledgements })}
                      rows={5}
                      maxLength={5_000}
                    />
                  ),
                }
              : null,
            has("keywords")
              ? {
                  id: "tags",
                  title: t("item.tags"),
                  preview: parseTags(tags).join(", "),
                  children: <TextField label={t("item.tags")} hideLabel value={tags} onChange={setTags} placeholder={t("webmap.weatherHeatForecast")} />,
                }
              : null,
            has("license")
              ? {
                  id: "licence",
                  title: t("info.licence"),
                  preview: draft.license,
                  invalid: licenceBad,
                  children: (
                    <TextField
                      label={t("info.licence")}
                      hideLabel
                      value={draft.license ?? ""}
                      onChange={(license) => set({ license })}
                      placeholder="CC-BY-4.0" // i18n: a licence id
                      status={licenceBad ? "invalid" : "idle"}
                      message={licenceBad ? t("portal.itemEditor.lettersDigitsDotsPlus") : undefined}
                    />
                  ),
                }
              : null,
          ] as (FormSection | null)[]
        ).filter((x): x is FormSection => !!x)}
      />
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Dialog>
  );
}

/** Markdown as one plain line, for a closed section's preview. */
function plain(md: string | null | undefined): string | undefined {
  return md
    ?.replace(/[#>*_~`|[\]()-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}
