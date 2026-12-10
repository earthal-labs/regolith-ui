import { Building2, Globe2, Lock, Users } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Dialog } from "../ui/Dialog";
import { ActionButton } from "../ui/ActionButton";
import { Notice } from "../layout/feedback";
import { Skeleton } from "../ui/Skeleton";
import { CapIcon } from "../ui/CapIcon";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel, can, canEditItem, shareLevels } from "./privileges";
import type { Access } from "./types";

export interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  /** The item (collection) id. */
  itemId: string;
  /** Shown in the heading. */
  itemTitle?: string;
  /** Called after a save, with the new sharing. */
  onSaved?: (sharing: { access: Access; groups: string[] }) => void;
}

const LEVELS: { access: Access; icon: ReactNode; hint: string }[] = [
  { access: "private", icon: <Lock size={18} />, hint: "Only you, plus any groups you pick below." },
  { access: "org", icon: <Building2 size={18} />, hint: "Everyone who signs in to this organization." },
  { access: "public", icon: <Globe2 size={18} />, hint: "Anyone, without signing in. It shows in the public catalog." },
];

/**
 * Who an item is shared with: owner only, the organization or everyone, plus any
 * of the person's groups. Levels their role doesn't allow are shown disabled, with the reason.
 */
export function ShareDialog({ open, onClose, itemId, itemTitle, onSaved }: ShareDialogProps) {
  const { adapter, self, changed } = usePortal();
  const sharing = usePortalQuery((a) => (open ? a.getSharing(itemId) : Promise.resolve(null)), [itemId, open]);
  const allGroups = usePortalQuery((a) => (open && self ? a.listGroups() : Promise.resolve([])), [open, self?.id]);
  const [access, setAccess] = useState<Access>("private");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const name = useId();

  useEffect(() => {
    if (!sharing.data) return;
    setAccess(sharing.data.access);
    setPicked(sharing.data.groups);
    setError(null);
  }, [sharing.data]);

  const allowed = shareLevels(self);
  const editable = canEditItem(self, sharing.data);
  const groupsAllowed = can(self, "share:groups");
  const loading = sharing.loading && !sharing.data;
  const original = sharing.data;
  // The groups to offer: the person's own, any the item is already shared with, and every group for someone who
  // manages all groups. Groups they can't see never reach here.
  const groups = {
    ...allGroups,
    data: allGroups.data?.filter((g) => self?.groups.includes(g.id) || original?.groups.includes(g.id) || can(self, "groups:manage-any")),
  };
  const dirty = !!original && (original.access !== access || [...original.groups].sort().join() !== [...picked].sort().join());

  const save = async () => {
    setError(null);
    try {
      const next = await adapter.setSharing(itemId, { access, groups: picked });
      changed();
      onSaved?.(next);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={itemTitle ? `Share ${itemTitle}` : "Share"}
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            Cancel
          </button>
          <ActionButton kind="primary" onClick={save} disabled={!editable || !dirty} busyLabel="Saving">
            Save
          </ActionButton>
        </>
      }
    >
      {!loading && !sharing.data ? (
        <Notice kind="error">{sharing.error ?? "You can't change who this item is shared with."}</Notice>
      ) : (
        // While the item's sharing loads, the same form shows, switched off, so the dialog doesn't change size (and jump
        // on the screen) when the answer arrives.
        <div className="rgl-share" aria-busy={loading || undefined}>
          <fieldset className="rgl-share__levels" disabled={loading || !editable}>
            <legend className="rgl-share__legend">Who can see it</legend>
            {LEVELS.map((l) => {
              const ok = allowed.includes(l.access);
              return (
                <label key={l.access} className={`rgl-choice${!loading && access === l.access ? " rgl-choice--on" : ""}${ok ? "" : " rgl-choice--off"}`}>
                  <input
                    type="radio"
                    name={name}
                    value={l.access}
                    checked={!loading && access === l.access}
                    disabled={!ok}
                    onChange={() => setAccess(l.access)}
                  />
                  <span className="rgl-choice__icon" aria-hidden="true">
                    {l.icon}
                  </span>
                  <span className="rgl-choice__text">
                    <span className="rgl-choice__label">{accessLabel(l.access)}</span>
                    <span className="rgl-choice__hint">{ok ? l.hint : "Your role doesn't allow sharing this widely."}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          {access === "public" && original?.access !== "public" ? (
            <Notice kind="warning">Anyone on the internet will be able to find, view and download it.</Notice>
          ) : null}
          <fieldset className="rgl-share__groups" disabled={loading || !editable || !groupsAllowed}>
            <legend className="rgl-share__legend">
              <CapIcon>
                <Users size={16} aria-hidden="true" />
              </CapIcon>{" "}
              Groups
            </legend>
            {!groupsAllowed ? (
              <p className="rgl-muted">Your role doesn't allow sharing with groups.</p>
            ) : loading || (groups.loading && !groups.data) ? (
              <Skeleton lines={2} />
            ) : groups.data?.length ? (
              <ul className="rgl-share__grouplist">
                {groups.data.map((g) => (
                  <li key={g.id}>
                    <label className="rgl-check">
                      <input
                        type="checkbox"
                        checked={picked.includes(g.id)}
                        onChange={(e) => setPicked((p) => (e.target.checked ? [...p, g.id] : p.filter((x) => x !== g.id)))}
                      />
                      {g.title}
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rgl-muted">You aren't in any groups yet.</p>
            )}
          </fieldset>
          {error ? <Notice kind="error">{error}</Notice> : null}
        </div>
      )}
    </Dialog>
  );
}
