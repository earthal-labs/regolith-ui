import { AlertTriangle, Info } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Notice } from "../layout/feedback";
import { CapIcon } from "./CapIcon";
import { Dialog } from "./Dialog";
import { Button } from "./Button";
import { TextField } from "./TextField";
import { useT } from "../i18n/I18n";

export interface ConfirmDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** The question, such as "Delete Counties?". */
  heading: ReactNode;
  /** What will happen, in a sentence or two. */
  children?: ReactNode;
  /** Runs on confirm. A promise keeps the dialog open and busy until it settles; a rejection shows its message and stays open. */
  onConfirm: () => void | Promise<unknown>;
  /** "danger" for deleting or anything that can't be undone: red confirm button and a warning icon. Default "default". */
  kind?: "default" | "danger";
  /** Default "Confirm" ("Delete" for danger). Name the action: "Remove layer", not "OK". */
  confirmLabel?: ReactNode;
  /** Text of the button that backs out. Default "Cancel". */
  cancelLabel?: ReactNode;
  /** For a step that can't be undone (deleting a site): the reader types this word, such as the site's name, before
   * the confirm button turns on. */
  confirmText?: string;
}

/** Ask before an action: one question, a cancel and a named confirm button.  */
export function ConfirmDialog({
  open,
  onClose,
  heading,
  children,
  onConfirm,
  kind = "default",
  confirmLabel,
  cancelLabel: cancelLabelGiven,
  confirmText,
}: ConfirmDialogProps) {
  const t = useT();
  const cancelLabel = cancelLabelGiven ?? t("ui.cancel");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const matches = !confirmText || typed.trim() === confirmText;
  const close = () => {
    if (busy) return;
    setError(null);
    setTyped("");
    onClose();
  };
  const confirm = () => {
    setError(null);
    const result = onConfirm();
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setBusy(true);
      (result as Promise<unknown>).then(
        () => {
          setBusy(false);
          setTyped("");
          onClose();
        },
        (e: unknown) => {
          setBusy(false);
          setError(e instanceof Error ? e.message : String(e ?? t("ui.somethingWrong")));
        },
      );
    } else {
      setTyped("");
      onClose();
    }
  };
  const Icon = kind === "danger" ? AlertTriangle : Info;
  return (
    <Dialog
      open={open}
      onClose={close}
      size="sm"
      className={`rgl-confirm rgl-confirm--${kind}`}
      heading={
        <span className="rgl-confirm__heading">
          <CapIcon>
            <span className="rgl-confirm__icon">
              <Icon size={18} aria-hidden="true" />
            </span>
          </CapIcon>
          <span className="rgl-trim">{heading}</span>
        </span>
      }
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={kind === "danger" ? "danger" : "primary"} onClick={confirm} loading={busy} disabled={busy || !matches}>
            {confirmLabel ?? (kind === "danger" ? t("ui.delete") : t("ui.confirm"))}
          </Button>
        </>
      }
    >
      {children}
      {confirmText ? <TextField label={t("confirm.typeTo", { text: confirmText })} value={typed} onChange={setTyped} autoComplete="off" /> : null}
      {error ? (
        <Notice kind="error" title={t("ui.didntWork")} className="rgl-confirm__error">
          {error}
        </Notice>
      ) : null}
    </Dialog>
  );
}
