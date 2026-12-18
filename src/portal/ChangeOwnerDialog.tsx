import { Select } from "../ui/Select";
import { useEffect, useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import { useT } from "../i18n/I18n";

export interface ChangeOwnerDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** The item whose owner changes. */
  itemId: string;
  /** Shown in the heading. */
  itemTitle?: string;
  /** The current owner's user id, preselected. */
  ownerId?: string;
  /** Called after a save, with the new owner's id. */
  onSaved?: (userId: string) => void;
}

/** Give an item to another active member (administrators: "content:edit-any", through setItemOwner). */
export function ChangeOwnerDialog({ open, onClose, itemId, itemTitle, ownerId, onSaved }: ChangeOwnerDialogProps): ReactElement | null {
  const t = useT();
  const { adapter, changed } = usePortal();
  const users = usePortalQuery((a) => (open ? a.listUsers({ status: "active" }) : Promise.resolve([])), [open]);
  const [picked, setPicked] = useState(ownerId ?? "");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setPicked(ownerId ?? "");
    setError(null);
  }, [open, ownerId]);
  if (!adapter.setItemOwner) return null;
  const list = (users.data ?? []).filter((u) => u.status === "active");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={itemTitle ? t("portal.ChangeOwnerDialog.changeOwnerOf", { itemTitle }) : t("app.changeOwner")}
      size="sm"
      footer={
        <FormActions
          onCancel={onClose}
          disabled={!picked || picked === ownerId}
          onSave={async () => {
            setError(null);
            try {
              await adapter.setItemOwner!(itemId, picked);
              changed();
              onSaved?.(picked);
              setTimeout(onClose, 700);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            }
          }}
        />
      }
    >
      {users.loading && !users.data ? (
        <Skeleton shape="rect" height="4rem" />
      ) : (
        <Select
          label={t("portal.ChangeOwnerDialog.newOwner")}
          value={picked}
          onChange={setPicked}
          options={[
            ...(!picked ? [{ value: "", label: t("portal.ChangeOwnerDialog.chooseAMember") }] : []),
            ...list.map((u) => ({ value: u.id, label: u.name ? `${u.name} (${u.email})` : (u.email ?? u.id) })),
          ]}
        />
      )}
      {users.error ? <Notice kind="error">{users.error}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Dialog>
  );
}
