import { AlertTriangle, Info } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Notice } from "../layout/feedback";
import { CapIcon } from "./CapIcon";
import { Dialog } from "./Dialog";
import { Spinner } from "./Spinner";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  heading: ReactNode;
  /** What will happen, in a sentence or two. */
  children?: ReactNode;
  /** Runs on confirm. A promise keeps the dialog open and busy until it settles; a rejection shows its message and stays open. */
  onConfirm: () => void | Promise<unknown>;
  /** "danger" for deleting or anything that can't be undone: red confirm button and a warning icon. Default "default". */
  kind?: "default" | "danger";
  /** Default "Confirm" ("Delete" for danger). Name the action: "Remove layer", not "OK". */
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
}

/** Ask before an action: one question, a cancel and a named confirm button.  */
export function ConfirmDialog({ open, onClose, heading, children, onConfirm, kind = "default", confirmLabel, cancelLabel = "Cancel" }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    if (busy) return;
    setError(null);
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
          onClose();
        },
        (e: unknown) => {
          setBusy(false);
          setError(e instanceof Error ? e.message : String(e ?? "Something went wrong"));
        },
      );
    } else onClose();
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
          <button type="button" className="rgl-button" onClick={close} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`rgl-button ${kind === "danger" ? "rgl-button--danger" : "rgl-button--primary"}`}
            onClick={confirm}
            aria-busy={busy || undefined}
            disabled={busy}
          >
            {busy ? <Spinner size="sm" /> : null}
            {confirmLabel ?? (kind === "danger" ? "Delete" : "Confirm")}
          </button>
        </>
      }
    >
      {children}
      {error ? (
        <Notice kind="error" title="That didn't work" className="rgl-confirm__error">
          {error}
        </Notice>
      ) : null}
    </Dialog>
  );
}
