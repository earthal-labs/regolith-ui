import { useEffect, useId, useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";

export interface ChangeOwnerDialogProps {
  open: boolean;
  onClose: () => void;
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
  const { adapter, changed } = usePortal();
  const id = useId();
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
      heading={itemTitle ? `Change owner of ${itemTitle}` : "Change owner"}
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
      <div className="rgl-field rgl-field--block">
        <label htmlFor={`${id}-owner`}>New owner</label>
        {users.loading && !users.data ? (
          <Skeleton shape="rect" height="2.5rem" />
        ) : (
          <select id={`${id}-owner`} value={picked} onChange={(e) => setPicked(e.target.value)}>
            {!picked ? <option value="">Choose a member</option> : null}
            {list.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name ? `${u.name} (${u.email})` : u.email}
              </option>
            ))}
          </select>
        )}
      </div>
      {users.error ? <Notice kind="error">{users.error}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Dialog>
  );
}
