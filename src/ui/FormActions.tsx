import type { ReactElement } from "react";
import { ActionButton } from "./ActionButton";
import { Button } from "./Button";
import { useT } from "../i18n/I18n";

export interface FormActionsProps {
  /** Saves the form. Return a promise: the button spins while it runs, then says Saved or Couldn't save. Leave out for a
   * read-only form, whose footer is then just the Cancel button (labelled "Close" with `cancelLabel`). */
  onSave?: () => void | Promise<unknown>;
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
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The one way every form ends: a grey Cancel, then the blue Save, which spins while it saves and then says whether it
 * worked. Use it as a dialog's footer, or under a page form.
 */
export function FormActions({
  onSave,
  onCancel,
  saveLabel: saveLabelGiven,
  cancelLabel: cancelLabelGiven,
  disabled,
  cancelDisabled,
  className,
}: FormActionsProps): ReactElement {
  const t = useT();
  const saveLabel = saveLabelGiven ?? t("form.save");
  const cancelLabel = cancelLabelGiven ?? t("ui.cancel");
  return (
    <div className={["rgl-formactions", className].filter(Boolean).join(" ")}>
      {onCancel ? (
        <Button onClick={onCancel} disabled={cancelDisabled}>
          {cancelLabel}
        </Button>
      ) : null}
      {onSave ? (
        <ActionButton
          variant="primary"
          onClick={onSave}
          disabled={disabled}
          busyLabel={t("form.saving")}
          successLabel={t("form.saved")}
          errorLabel={t("form.couldntSave")}
        >
          {saveLabel}
        </ActionButton>
      ) : null}
    </div>
  );
}
