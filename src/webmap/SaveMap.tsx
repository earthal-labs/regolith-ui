import { ChevronDown, Save } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { TextField } from "../ui/TextField";
import { useWebMapSession, type WebMapMeta } from "./session";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../ui/Skeleton";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";

export interface SaveMapDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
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
  const t = useT();
  const session = useWebMapSession();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = session?.saved;

  useEffect(() => {
    if (!open || !saved) return;
    const isNew = !session?.record;
    setTitle(mode === "copy" ? t("webmap.copyOf", { title: saved.title }) : isNew && saved.title === "Untitled map" ? "" : saved.title);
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
  const heading = mode === "copy" ? t("webmap.saveAs") : mode === "details" ? t("webmap.details") : t("webmap.saveMap");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={heading}
      footer={<FormActions onCancel={onClose} onSave={submit} saveLabel={mode === "copy" ? t("webmap.saveCopy") : t("form.save")} />}
    >
      <form
        className="rgl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit().catch(() => undefined);
        }}
      >
        <TextField
          label={t("webmap.title")}
          value={title}
          onChange={setTitle}
          required
          onBlur={() => setTouched(true)}
          status={touched && missingTitle ? "invalid" : undefined}
          message={touched && missingTitle ? t("webmap.needTitle") : undefined}
        />
        <TextField label={t("app.summary")} value={summary} onChange={setSummary} />
        <TextField label={t("fields.description")} multiline value={description} onChange={setDescription} />
        <TextField label={t("item.tags")} value={tags} onChange={setTags} placeholder={t("webmap.weatherHeatForecast")} />
        {error ? (
          <p className="rgl-error" role="alert">
            {error}
          </p>
        ) : null}
        {/* base-components: plumbing, not a control: lets Enter in a field submit; the visible Save is in the dialog footer. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

/** Save, Save as, Map details, View map and New map for the open map: the state and actions behind the Save panel. */
function useSaving(newMapHref?: string, viewHref?: string) {
  const session = useWebMapSession();
  const t = useT();
  const [dialog, setDialog] = useState<SaveMapDialogProps["mode"] | null>(null);
  const [status, setStatus] = useState("");
  if (!session || session.status !== "ready") return null;
  const { record, canSave, canCreate } = session;
  const isNew = !record;
  const saveNow = async () => {
    setStatus("");
    try {
      await session.save();
      setStatus(t("webmap.saved"));
    } catch (e) {
      setStatus(e instanceof Error ? e.message : t("webmap.saveFailed"));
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
    ...(canCreate ? [{ label: isNew ? t("webmap.saveAsNew") : t("webmap.saveAs"), onSelect: () => setDialog(isNew ? "save" : "copy") }] : []),
    ...(canSave && !isNew ? [{ label: t("webmap.mapDetails"), onSelect: () => setDialog("details") }] : []),
    // The saved map as the people it is shared with see it.
    ...(viewHref && !isNew ? [{ label: t("webmap.viewMap"), onSelect: () => window.location.assign(viewHref) }] : []),
    ...(newMapHref ? [{ label: t("webmap.newMap"), onSelect: () => window.location.assign(newMapHref) }] : []),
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
  const t = useT();
  const session = useWebMapSession();
  if (!session || session.status !== "ready") return null;
  return (
    <div className="rgl-webmapbar">
      <p className="rgl-webmapbar__title">
        <span className="rgl-webmapbar__name" title={session.saved.title}>
          {session.saved.title}
        </span>
        {session.dirty ? <span className="rgl-webmapbar__state rgl-trim">{t("webmap.unsavedChanges")}</span> : null}
      </p>
    </div>
  );
}

export interface WebMapSavePanelProps {
  /** Where "New map" goes: the map page without a map open. Without it, there is no "New map". */
  newMapHref?: string;
  /** Where the saved map opens to look at, as the people it is shared with see it. Adds "View map" once the map is saved. */
  viewHref?: string;
}

/**
 * The map viewer's Save panel, for the tool bar beside the map: Save, then Save as, Map details, View map and New map.
 * Without a place to save maps it says so.
 */
export function WebMapSavePanel({ newMapHref, viewHref }: WebMapSavePanelProps): ReactElement | null {
  const t = useT();
  const saving = useSaving(newMapHref, viewHref);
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
        heading={signedOut ? t("webmap.signInToSave") : t("webmap.savingOff")}
        action={
          signedOut && auth ? (
            <Button variant="primary" onClick={() => auth.signIn()}>
              {t("app.signIn")}
            </Button>
          ) : undefined
        }
      >
        <p>{signedOut ? t("webmap.signInText") : t("webmap.askAdmin")}</p>
      </EmptyState>
    );
  }
  return (
    <div className="rgl-savepanel">
      <p className="rgl-savepanel__state">{isNew ? t("webmap.notSaved") : session.dirty ? t("webmap.dirty") : t("webmap.allSaved")}</p>
      <ActionButton
        kind={session.dirty || isNew ? "primary" : "secondary"}
        onClick={quickSave}
        busyLabel={t("form.saving")}
        successLabel={t("form.saved")}
        icon={<Save size={16} aria-hidden="true" />}
      >
        {canSave || isNew ? t("form.save") : t("webmap.saveAs")}
      </ActionButton>
      {more.length ? (
        <ul className="rgl-savepanel__more">
          {more.map((m) => (
            <li key={m.label}>
              <Button onClick={m.onSelect}>
                <span className="rgl-trim">{m.label}</span>
              </Button>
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
  const t = useT();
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
        {dirty ? <span className="rgl-webmapbar__state rgl-trim">{t("webmap.unsavedChanges")}</span> : null}
      </p>
      {canSave || canCreate ? (
        <div className="rgl-webmapbar__save">
          <ActionButton
            kind={dirty || isNew ? "primary" : "secondary"}
            onClick={quickSave}
            busyLabel={t("form.saving")}
            successLabel={t("form.saved")}
            icon={<Save size={16} aria-hidden="true" />}
          >
            {canSave || isNew ? t("form.save") : t("webmap.saveAs")}
          </ActionButton>
          {more.length ? (
            <Dropdown
              label={t("webmap.moreSaveOptions")}
              triggerVariant="secondary"
              triggerClassName="rgl-webmapbar__more"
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
