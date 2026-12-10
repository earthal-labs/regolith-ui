import { ChevronDown, Save } from "lucide-react";
import { useEffect, useId, useState, type ReactElement } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Dialog } from "../ui/Dialog";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { TextField } from "../ui/TextField";
import { useWebMapSession, type WebMapMeta } from "./session";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../ui/Skeleton";

export interface SaveMapDialogProps {
  open: boolean;
  onClose: () => void;
  /** "save" names a new map; "copy" saves a copy; "details" edits the open map's title and summary. */
  mode: "save" | "copy" | "details";
}

const tagList = (s: string) => [
  ...new Set(
    s
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];

/** Name a map and save it: title (required), summary, description and tags. */
export function SaveMapDialog({ open, onClose, mode }: SaveMapDialogProps): ReactElement | null {
  const session = useWebMapSession();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const descId = useId();
  const saved = session?.saved;

  useEffect(() => {
    if (!open || !saved) return;
    const isNew = !session?.record;
    setTitle(mode === "copy" ? `Copy of ${saved.title}` : isNew && saved.title === "Untitled map" ? "" : saved.title);
    setSummary(saved.summary ?? "");
    setDescription(saved.description ?? "");
    setTags((saved.tags ?? []).join(", "));
    setTouched(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset each time it opens
  }, [open, mode]);

  if (!session) return null;
  const missingTitle = !title.trim();
  const submit = async () => {
    setTouched(true);
    if (missingTitle) throw new Error("missing title");
    setError(null);
    const meta: WebMapMeta = { title: title.trim(), summary: summary.trim(), description: description.trim(), tags: tagList(tags) };
    try {
      if (mode === "copy") await session.saveAs(meta);
      else await session.save(meta);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };
  const heading = mode === "copy" ? "Save as" : mode === "details" ? "Map details" : "Save map";
  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={heading}
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            Cancel
          </button>
          <ActionButton kind="primary" onClick={submit} busyLabel="Saving">
            {mode === "copy" ? "Save copy" : "Save"}
          </ActionButton>
        </>
      }
    >
      <form
        className="rgl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit().catch(() => undefined);
        }}
      >
        <TextField
          label="Title"
          value={title}
          onChange={setTitle}
          required
          onBlur={() => setTouched(true)}
          status={touched && missingTitle ? "invalid" : undefined}
          message={touched && missingTitle ? "Give the map a title." : undefined}
        />
        <TextField label="Summary" value={summary} onChange={setSummary} hint="One line, shown on its card." />
        <div className="rgl-field rgl-field--block">
          <label htmlFor={descId}>Description</label>
          <textarea id={descId} className="rgl-textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <TextField label="Tags" value={tags} onChange={setTags} hint="Separate tags with commas." />
        {mode !== "details" && !session.record ? <p className="rgl-muted">Only you can open it until you share it.</p> : null}
        {error ? (
          <p className="rgl-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

/** Save, Save as, Map details and New map for the open map: the state and actions behind the Save panel. */
function useSaving(newMapHref?: string) {
  const session = useWebMapSession();
  const [dialog, setDialog] = useState<SaveMapDialogProps["mode"] | null>(null);
  const [status, setStatus] = useState("");
  if (!session || session.status !== "ready") return null;
  const { record, canSave, canCreate } = session;
  const isNew = !record;
  const saveNow = async () => {
    setStatus("");
    try {
      await session.save();
      setStatus("Map saved");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "The map couldn't be saved.");
      throw e;
    }
  };
  // A new map asks for its title first; a saved one saves at once.
  const quickSave = () => {
    if (isNew || !canSave) {
      setDialog(isNew ? "save" : "copy");
      return undefined;
    }
    return saveNow();
  };
  const more: MenuItem[] = [
    ...(canCreate ? [{ label: isNew ? "Save as new map" : "Save as", onSelect: () => setDialog(isNew ? "save" : "copy") }] : []),
    ...(canSave && !isNew ? [{ label: "Map details", onSelect: () => setDialog("details") }] : []),
    ...(newMapHref ? [{ label: "New map", onSelect: () => window.location.assign(newMapHref) }] : []),
  ];
  const dialogs = (
    <>
      <span className="rgl-visually-hidden" role="status">
        {status}
      </span>
      <SaveMapDialog open={dialog !== null} mode={dialog ?? "save"} onClose={() => setDialog(null)} />
    </>
  );
  return { session, isNew, quickSave, more, dialogs, canSave, canCreate };
}

/** The open map's title, with "Unsaved changes" when there are some. Shown in a map viewer's header. */
export function WebMapTitle(): ReactElement | null {
  const session = useWebMapSession();
  if (!session || session.status !== "ready") return null;
  return (
    <div className="rgl-webmapbar">
      <p className="rgl-webmapbar__title">
        <span className="rgl-webmapbar__name" title={session.saved.title}>
          {session.saved.title}
        </span>
        {session.dirty ? <span className="rgl-webmapbar__state rgl-trim">Unsaved changes</span> : null}
      </p>
    </div>
  );
}

/**
 * The map viewer's Save panel, for the tool bar beside the map: Save, then Save as, Map details and New map. Without a
 * place to save maps it says so.
 */
export function WebMapSavePanel({ newMapHref }: { newMapHref?: string }): ReactElement | null {
  const saving = useSaving(newMapHref);
  const auth = useAuth();
  if (!saving) return null;
  const { session, isNew, quickSave, more, dialogs, canSave, canCreate } = saving;
  if (!canSave && !canCreate) {
    // The same compact empty state as the other panels (Layers, Legend): icon, one heading, one line, and Sign in.
    const signedOut = auth?.status !== "signed-in";
    return (
      <EmptyState
        compact
        icon={<Save size={22} />}
        heading={signedOut ? "Sign in to save" : "Saving isn't on for you"}
        action={
          signedOut && auth ? (
            <button type="button" className="rgl-button rgl-button--primary" onClick={() => auth.signIn()}>
              <span className="rgl-trim">Sign in</span>
            </button>
          ) : undefined
        }
      >
        <p>{signedOut ? "Saved maps keep their layers, styles and view." : "Ask an administrator for a role that can create content."}</p>
      </EmptyState>
    );
  }
  return (
    <div className="rgl-savepanel">
      <p className="rgl-savepanel__state">{isNew ? "This map hasn't been saved yet." : session.dirty ? "You have unsaved changes." : "All changes saved."}</p>
      <ActionButton
        kind={session.dirty || isNew ? "primary" : "secondary"}
        onClick={quickSave}
        busyLabel="Saving"
        successLabel="Saved"
        icon={<Save size={16} aria-hidden="true" />}
      >
        {canSave || isNew ? "Save" : "Save as"}
      </ActionButton>
      {more.length ? (
        <ul className="rgl-savepanel__more">
          {more.map((m) => (
            <li key={m.label}>
              <button type="button" className="rgl-button" onClick={m.onSelect}>
                <span className="rgl-trim">{m.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {dialogs}
    </div>
  );
}

/**
 * The open map's title and a Save menu (Save, Save as, Map details, New map) in one header control. The map viewer
 * template now puts Save in its tool bar (WebMapSavePanel) and only the title (WebMapTitle) in the header.
 */
export function WebMapControls({ newMapHref }: { newMapHref?: string }): ReactElement | null {
  const saving = useSaving(newMapHref);
  if (!saving) return null;
  const { session, isNew, quickSave, more, dialogs, canSave, canCreate } = saving;
  const { saved, dirty } = session;
  return (
    <div className="rgl-webmapbar">
      <p className="rgl-webmapbar__title">
        <span className="rgl-webmapbar__name" title={saved.title}>
          {saved.title}
        </span>
        {dirty ? <span className="rgl-webmapbar__state rgl-trim">Unsaved changes</span> : null}
      </p>
      {canSave || canCreate ? (
        <div className="rgl-webmapbar__save">
          <ActionButton
            kind={dirty || isNew ? "primary" : "secondary"}
            onClick={quickSave}
            busyLabel="Saving"
            successLabel="Saved"
            icon={<Save size={16} aria-hidden="true" />}
          >
            {canSave || isNew ? "Save" : "Save as"}
          </ActionButton>
          {more.length ? (
            <Dropdown
              label="More save options"
              triggerClassName="rgl-button rgl-webmapbar__more"
              trigger={<ChevronDown size={16} aria-hidden="true" />}
              items={more}
            />
          ) : null}
        </div>
      ) : null}
      {dialogs}
    </div>
  );
}
