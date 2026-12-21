import { Checkbox, RadioGroup } from "../ui/Choice";
import { Building2, Globe2, Lock, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { Notice } from "../layout/feedback";
import { Skeleton } from "../ui/Skeleton";
import { CapIcon } from "../ui/CapIcon";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel, can, canEditItem, shareLevels } from "./privileges";
import { PortalError, type Access, type NarrowerLayer } from "./types";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface ShareDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** The item (collection) id. */
  itemId: string;
  /** Shown in the heading. */
  itemTitle?: string;
  /** Called after a save, with the new sharing. */
  onSaved?: (sharing: { access: Access; groups: string[] }) => void;
}

const LEVELS: { access: Access; icon: ReactNode; hint: MessageKey }[] = [
  { access: "private", icon: <Lock size={18} />, hint: "portal.ShareDialog.onlyYouPlusAny" },
  { access: "org", icon: <Building2 size={18} />, hint: "portal.ShareDialog.everyoneWhoSignsIn" },
  { access: "public", icon: <Globe2 size={18} />, hint: "portal.ShareDialog.anyoneWithoutSigningIn" },
];

/**
 * Who an item is shared with: owner only, the organization or everyone, plus any
 * of the person's groups. Levels their role doesn't allow are shown disabled, with the reason.
 */
export function ShareDialog({ open, onClose, itemId, itemTitle, onSaved }: ShareDialogProps) {
  const t = useT();
  const { adapter, self, changed } = usePortal();
  const sharing = usePortalQuery((a) => (open ? a.getSharing(itemId) : Promise.resolve(null)), [itemId, open]);
  const allGroups = usePortalQuery((a) => (open && self ? a.listGroups() : Promise.resolve([])), [open, self?.id]);
  const [access, setAccess] = useState<Access>("private");
  const [picked, setPicked] = useState<string[]>([]);
  const [protect, setProtect] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A web map can't be shared wider than its layers: the server names the narrower ones, and the person may share them too.
  const [narrower, setNarrower] = useState<NarrowerLayer[] | null>(null);

  // The form starts from the item's sharing each time it is read. It is set while rendering, not in an effect: an
  // effect runs a moment after the form shows, and overwrote a choice made in that moment.
  const [shown, setShown] = useState<typeof sharing.data>(undefined);
  if (sharing.data && sharing.data !== shown) {
    setShown(sharing.data);
    setAccess(sharing.data.access);
    setPicked(sharing.data.groups);
    setProtect(!!sharing.data.protectFiles);
    setError(null);
    setNarrower(null);
  }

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
  // Files can be protected only while the item isn't public; making it public opens them again.
  const protectable = original?.protectFiles !== undefined;
  const protecting = protectable && access !== "public" && protect;
  const dirty =
    !!original &&
    (original.access !== access || [...original.groups].sort().join() !== [...picked].sort().join() || (protectable && !!original.protectFiles !== protecting));

  const save = async () => {
    setError(null);
    try {
      const next = await adapter.setSharing(itemId, {
        access,
        groups: picked,
        ...(protectable ? { protectFiles: protecting } : {}),
        ...(narrower ? { shareLayers: true } : {}),
      });
      changed();
      onSaved?.(next);
      onClose();
    } catch (e) {
      // Not saved: the button says so, then offers to share the layers too.
      if (e instanceof PortalError && e.layers?.length && !narrower) {
        setNarrower(e.layers);
        throw e;
      }
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={itemTitle ? t("portal.ShareDialog.share", { itemTitle }) : t("app.share")}
      footer={
        <FormActions
          onCancel={onClose}
          onSave={save}
          saveLabel={narrower ? t("portal.ShareDialog.shareLayersToo") : undefined}
          disabled={!editable || !dirty}
        />
      }
    >
      {!loading && !sharing.data ? (
        <Notice kind="error">{sharing.error ?? t("portal.ShareDialog.youCantChangeWho")}</Notice>
      ) : (
        // While the item's sharing loads, the same form shows, switched off, so the dialog doesn't change size (and jump
        // on the screen) when the answer arrives.
        <div className="rgl-share" aria-busy={loading || undefined}>
          <RadioGroup
            className="rgl-share__levels"
            variant="cards"
            label={t("portal.ShareDialog.whoCanSeeIt")}
            disabled={loading || !editable}
            value={loading ? undefined : access}
            onChange={setAccess}
            options={LEVELS.map((l) => {
              const ok = allowed.includes(l.access);
              return {
                value: l.access,
                label: accessLabel(l.access, "item", t),
                description: ok ? t(l.hint) : t("portal.ShareDialog.yourRoleDoesntAllow2"),
                media: l.icon,
                disabled: !ok,
              };
            })}
          />
          {access === "public" && original?.access !== "public" ? <Notice kind="warning">{t("portal.ShareDialog.anyoneOnTheInternet")}</Notice> : null}
          {protectable && access !== "public" ? (
            <Checkbox
              label={t("portal.ShareDialog.protectFiles")}
              description={t("portal.ShareDialog.protectFilesHint")}
              checked={protect}
              disabled={loading || !editable || !!original?.filesMoving}
              onChange={setProtect}
            />
          ) : null}
          {original?.filesMoving ? <Notice kind="info">{t("portal.ShareDialog.filesMoving")}</Notice> : null}
          {original?.filesFailed ? <Notice kind="error">{t("portal.ShareDialog.filesFailed")}</Notice> : null}
          {access !== "public" && original?.filesPublic && !protecting ? <Notice kind="info">{t("portal.ShareDialog.filesStayPublic")}</Notice> : null}
          <fieldset className="rgl-share__groups" disabled={loading || !editable || !groupsAllowed}>
            <legend className="rgl-share__legend">
              <CapIcon>
                <Users size={16} aria-hidden="true" />
              </CapIcon>{" "}
              {t("app.groups")}
            </legend>
            {!groupsAllowed ? (
              <p className="rgl-muted">{t("portal.ShareDialog.yourRoleDoesntAllow")}</p>
            ) : loading || (groups.loading && !groups.data) ? (
              <Skeleton lines={2} />
            ) : groups.data?.length ? (
              <ul className="rgl-share__grouplist">
                {groups.data.map((g) => (
                  <li key={g.id}>
                    <Checkbox
                      label={g.title}
                      checked={picked.includes(g.id)}
                      onChange={(on) => setPicked((p) => (on ? [...p, g.id] : p.filter((x) => x !== g.id)))}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rgl-muted">{t("portal.ShareDialog.youArentInAny")}</p>
            )}
          </fieldset>
          {narrower ? (
            <Notice kind="warning">
              <p>{t("portal.ShareDialog.layersNarrower")}</p>
              <ul className="rgl-share__layers">
                {narrower.map((l) => (
                  <li key={l.id}>
                    {l.title || l.id} ({accessLabel(l.access, "item", t)})
                  </li>
                ))}
              </ul>
            </Notice>
          ) : null}
          {error ? <Notice kind="error">{error}</Notice> : null}
        </div>
      )}
    </Dialog>
  );
}
