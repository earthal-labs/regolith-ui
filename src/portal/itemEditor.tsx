import { useEffect, useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
import { Dialog } from "../ui/Dialog";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { TextField } from "../ui/TextField";
import { itemDetailsFields, parseTags, SUMMARY_MAX } from "./itemDetails";
import type { ItemDetailsEdit } from "./types";

export interface ItemDetailsEditorProps {
  open: boolean;
  onClose: () => void;
  /** What the item says now. */
  value: ItemDetailsEdit;
  /** Save the changed details; reject with a message fit to show. */
  onSave: (details: ItemDetailsEdit) => Promise<void>;
  /** "dataset" or "map", for the heading. Default "item". */
  kind?: string;
  /** Leave out fields an item kind doesn't have (a web map has no licence). */
  fields?: (keyof ItemDetailsEdit)[];
}

const ALL_FIELDS: (keyof ItemDetailsEdit)[] = ["title", "summary", "description", "terms", "acknowledgements", "keywords", "license"];

/**
 * Edit an item's details: title, summary, description, terms of use, acknowledgements, tags and licence. The long
 * fields are Markdown with a formatting tool bar and a preview. Show it only to people who may edit the item; the
 * backend checks again.
 */
export function ItemDetailsEditor({ open, onClose, value, onSave, kind = "item", fields = ALL_FIELDS }: ItemDetailsEditorProps): ReactElement {
  const [draft, setDraft] = useState<ItemDetailsEdit>(value);
  const [tags, setTags] = useState((value.keywords ?? []).join(", "));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setTags((value.keywords ?? []).join(", "));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open]);
  const has = (f: keyof ItemDetailsEdit) => fields.includes(f);
  const set = (patch: Partial<ItemDetailsEdit>) => setDraft((d) => ({ ...d, ...patch }));
  const titleMissing = has("title") && !draft.title?.trim();
  const summaryLong = (draft.summary ?? "").length > SUMMARY_MAX;
  const licenceBad = has("license") && !!draft.license?.trim() && !/^[A-Za-z0-9.+-]{1,64}$/.test(draft.license.trim());

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={`Edit ${kind} details`}
      size="lg"
      className="rgl-itemedit"
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            <span className="rgl-trim">Cancel</span>
          </button>
          <ActionButton
            kind="primary"
            busyLabel="Saving"
            disabled={titleMissing || summaryLong || licenceBad}
            onClick={async () => {
              setError(null);
              const picked = Object.fromEntries(Object.entries({ ...draft, keywords: parseTags(tags) }).filter(([k]) => has(k as keyof ItemDetailsEdit)));
              try {
                await onSave(itemDetailsFields(picked as ItemDetailsEdit));
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
                throw e;
              }
            }}
          >
            Save details
          </ActionButton>
        </>
      }
    >
      <div className="rgl-itemedit__fields">
        {has("title") ? (
          <TextField
            label="Title"
            value={draft.title ?? ""}
            onChange={(title) => set({ title })}
            required
            status={titleMissing ? "invalid" : "idle"}
            message={titleMissing ? "Give it a title." : undefined}
          />
        ) : null}
        {has("summary") ? (
          <TextField
            label="Summary"
            value={draft.summary ?? ""}
            onChange={(summary) => set({ summary })}
            hint={`One or two sentences for cards and the top of the page. ${(draft.summary ?? "").length} of ${SUMMARY_MAX} characters.`}
            status={summaryLong ? "invalid" : "idle"}
            message={summaryLong ? `Keep it to ${SUMMARY_MAX} characters.` : undefined}
          />
        ) : null}
        {has("description") ? (
          <MarkdownEditor
            label="Description"
            value={draft.description ?? ""}
            onChange={(description) => set({ description })}
            hint="What it is, where it comes from and how to use it. Use the tool bar for headings, lists, links and tables."
            rows={12}
            maxLength={20_000}
          />
        ) : null}
        {has("terms") ? (
          <MarkdownEditor
            label="Terms of use"
            value={draft.terms ?? ""}
            onChange={(terms) => set({ terms })}
            hint="Conditions beyond the licence, if any."
            rows={4}
            maxLength={10_000}
          />
        ) : null}
        {has("acknowledgements") ? (
          <MarkdownEditor
            label="Acknowledgements"
            value={draft.acknowledgements ?? ""}
            onChange={(acknowledgements) => set({ acknowledgements })}
            hint="Who made the data, and how to credit them."
            rows={4}
            maxLength={5_000}
          />
        ) : null}
        <div className="rgl-itemedit__row">
          {has("keywords") ? <TextField label="Tags" value={tags} onChange={setTags} hint="Separate tags with commas." /> : null}
          {has("license") ? (
            <div className="rgl-itemedit__licence">
              <TextField
                label="Licence"
                value={draft.license ?? ""}
                onChange={(license) => set({ license })}
                hint="An SPDX id such as CC-BY-4.0, or proprietary."
                status={licenceBad ? "invalid" : "idle"}
                message={licenceBad ? "Letters, digits, dots, plus and hyphens only, such as CC-BY-4.0." : undefined}
              />
            </div>
          ) : null}
        </div>
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
