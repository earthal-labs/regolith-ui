import type { ReactElement } from "react";
import { ActionButton } from "./ActionButton";

export interface FormActionsProps {
  /** Saves the form. Return a promise: the button spins while it runs, then says Saved or Couldn't save. */
  onSave: () => void | Promise<unknown>;
  /** Leaves without saving (closes a dialog, or puts the form back as it was). Leave out for no Cancel button. */
  onCancel?: () => void;
  /** Default "Save". */
  saveLabel?: string;
  /** Default "Cancel". */
  cancelLabel?: string;
  /** Nothing to save yet, or the form isn't valid. */
  disabled?: boolean;
  /** Cancel can be off while there is nothing to cancel (a page form with no changes). */
  cancelDisabled?: boolean;
  className?: string;
}

/**
 * The one way every form ends: a grey Cancel, then the blue Save, which spins while it saves and then says whether it
 * worked. Use it as a dialog's footer, or under a page form.
 */
export function FormActions({
  onSave,
  onCancel,
  saveLabel = "Save",
  cancelLabel = "Cancel",
  disabled,
  cancelDisabled,
  className,
}: FormActionsProps): ReactElement {
  return (
    <div className={["rgl-formactions", className].filter(Boolean).join(" ")}>
      {onCancel ? (
        <button type="button" className="rgl-button" onClick={onCancel} disabled={cancelDisabled}>
          <span className="rgl-trim">{cancelLabel}</span>
        </button>
      ) : null}
      <ActionButton kind="primary" onClick={onSave} disabled={disabled} busyLabel="Saving" successLabel="Saved" errorLabel="Couldn't save">
        {saveLabel}
      </ActionButton>
    </div>
  );
}
