import { ExternalLink, LogOut, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { TextField } from "../ui/TextField";
import { useAuth } from "../auth/AuthContext";
import { displayName } from "../auth/components";
import { safeHref } from "../catalog/url";
import { Avatar } from "../ui/Avatar";
import { PageHeader } from "../layout/PageHeader";
import { CapIcon } from "../ui/CapIcon";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { PortalGroup, PortalSelf, ProfileEdit } from "./types";

export interface AccountSettingsProps {
  /** Where people change their name, password or sign-in (your identity provider's account page). */
  accountHref?: string;
  /** Unused since the Account page stopped listing groups (Groups is its own page). Kept so callers still compile. */
  onOpenGroup?: (group: PortalGroup) => void;
  /** Unused, like `onOpenGroup`. */
  groupHref?: (group: PortalGroup) => string;
  /** Level of the section headings. Default 2. */
  headingLevel?: 2 | 3;
  /** The page's own title ("Account"), shown as its heading (h1) like the other portal pages. */
  title?: string;
  className?: string;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const validDate = (iso: string | undefined) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/**
 * The signed-in person's account, as a plain settings page: Profile (who they are, Edit profile, role, dates, items,
 * groups), Sign-in (where to change the password, Sign out) and Delete account when the backend offers it.
 */
export function AccountSettings({ accountHref, headingLevel = 2, title, className }: AccountSettingsProps): ReactElement {
  const { self, roles, adapter, refresh } = usePortal();
  const auth = useAuth();
  const groups = usePortalQuery((a) => (self ? a.listGroups({ member: true }) : Promise.resolve([])), [self?.id]);
  const items = usePortalQuery((a) => (self ? a.myItems() : Promise.resolve([])), [self?.id]);
  const [ask, setAsk] = useState<"signout" | "delete" | "profile" | null>(null);
  const H = `h${headingLevel}` as "h2" | "h3";
  const head = title ? <PageHeader title={title} /> : null;
  if (self === undefined)
    return (
      <div className={["rgl-settings", className].filter(Boolean).join(" ")}>
        {head}
        {/* The shape of the account card, so the page doesn't jump when it arrives. */}
        <Skeleton shape="rect" height="22rem" />
      </div>
    );
  if (!self)
    return (
      <div className={["rgl-settings", className].filter(Boolean).join(" ")}>
        {head}
        <EmptyState heading="Sign in to see your account" headingLevel={headingLevel}>
          <p>Your profile and groups show here.</p>
        </EmptyState>
      </div>
    );
  const role = roles.find((r) => r.id === self.role);
  // The same name as the user menu's, so the two avatars show the same initials.
  const name = displayName(self, auth?.user);
  const email = self.email ?? auth?.user?.email;
  const since = validDate(self.created);
  const seen = validDate(self.lastSeen);
  const signedIn = auth?.status === "signed-in";
  const deleteAccount = adapter.deleteAccount?.bind(adapter);
  const facts: [string, string][] = [
    ...(since ? [["Member since", dateFormat.format(since)] as [string, string]] : []),
    ...(seen ? [["Last sign-in", timeFormat.format(seen)] as [string, string]] : []),
  ];
  const roleName = role?.title ?? self.role;
  const count = (list: unknown[] | undefined) => (list ? list.length.toLocaleString() : "–");
  return (
    <div className={["rgl-settings rgl-acct", className].filter(Boolean).join(" ")}>
      {head}
      <section className="rgl-acct__section" aria-labelledby="rgl-account-profile">
        <H id="rgl-account-profile" className="rgl-acct__title">
          Profile
        </H>
        <div className="rgl-acct__card">
          <div className="rgl-acct__person">
            <Avatar name={name} src={self.imageUrl ?? auth?.user?.imageUrl} size="xl" decorative />
            <div className="rgl-acct__identity">
              <p className="rgl-acct__name">{name}</p>
              {email && email !== name ? <p className="rgl-acct__email">{email}</p> : null}
            </div>
            {adapter.updateMe ? (
              <button type="button" className="rgl-button" onClick={() => setAsk("profile")}>
                <CapIcon>
                  <Pencil size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Edit profile</span>
              </button>
            ) : null}
          </div>
          <dl className="rgl-acct__rows">
            <div>
              <dt>Role</dt>
              <dd>
                <span className="rgl-settings__rolepill">
                  <CapIcon>
                    <ShieldCheck size={14} aria-hidden="true" />
                  </CapIcon>
                  <span className="rgl-trim">{roleName}</span>
                </span>
              </dd>
            </div>
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
            <div>
              <dt>Items</dt>
              <dd>{count(items.data)}</dd>
            </div>
            <div>
              <dt>Groups</dt>
              <dd>{count(groups.data)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {signedIn || accountHref ? (
        <section className="rgl-acct__section" aria-labelledby="rgl-account-signin">
          <H id="rgl-account-signin" className="rgl-acct__title">
            Sign-in
          </H>
          <div className="rgl-acct__card">
            {accountHref ? (
              <div className="rgl-acct__action">
                <span>Password</span>
                <a href={safeHref(accountHref)} target="_blank" rel="noreferrer" className="rgl-button rgl-acct__link">
                  <span className="rgl-trim">Change</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            ) : null}
            {signedIn ? (
              <div className="rgl-acct__action">
                <span>Sign out of this device</span>
                <button type="button" className="rgl-button" onClick={() => setAsk("signout")}>
                  <CapIcon>
                    <LogOut size={16} aria-hidden="true" />
                  </CapIcon>
                  <span className="rgl-trim">Sign out</span>
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {deleteAccount ? (
        <section className="rgl-acct__section" aria-labelledby="rgl-account-delete">
          <H id="rgl-account-delete" className="rgl-acct__title">
            Delete account
          </H>
          <div className="rgl-acct__card rgl-acct__card--danger">
            <div className="rgl-acct__action">
              <span>Leave this site and delete your sign-in</span>
              <button type="button" className="rgl-button rgl-button--danger" onClick={() => setAsk("delete")}>
                <CapIcon>
                  <Trash2 size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Delete account</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {adapter.updateMe ? (
        <ProfileDialog
          open={ask === "profile"}
          onClose={() => setAsk(null)}
          self={self}
          fallbackName={name}
          onSave={async (patch) => {
            await adapter.updateMe!(patch);
            refresh();
          }}
        />
      ) : null}
      {signedIn ? (
        <ConfirmDialog open={ask === "signout"} onClose={() => setAsk(null)} heading="Sign out?" confirmLabel="Sign out" onConfirm={() => auth.signOut()}>
          <p>You&rsquo;ll need to sign in again to see your content and groups on this device.</p>
        </ConfirmDialog>
      ) : null}
      {deleteAccount ? (
        <ConfirmDialog
          open={ask === "delete"}
          onClose={() => setAsk(null)}
          heading="Delete your account?"
          confirmLabel="Delete account"
          kind="danger"
          onConfirm={async () => {
            await deleteAccount();
            refresh();
            if (signedIn) auth.signOut();
          }}
        >
          <p>
            You leave the organization and every group, and your sign-in is deleted. This can&rsquo;t be undone. Items and groups you own must go to someone
            else first.
          </p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

/** A picture the profile may use: an https address. */
const pictureOk = (url: string) => /^https:\/\/\S+$/i.test(url) && url.length <= 2000;

/** Edit profile: the person's name, and a picture from an https address (or their initials). */
function ProfileDialog({
  open,
  onClose,
  self,
  fallbackName,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  self: PortalSelf;
  fallbackName: string;
  onSave: (patch: ProfileEdit) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [picture, setPicture] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName(self.name ?? fallbackName);
    setPicture(self.imageUrl ?? "");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open]);
  const nameMissing = !name.trim();
  const pictureBad = !!picture.trim() && !pictureOk(picture.trim());
  // The picture as typed when it is usable; nothing (initials) while it is empty or not an https address.
  const shown = pictureOk(picture.trim()) ? picture.trim() : undefined;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading="Edit profile"
      size="sm"
      footer={
        <FormActions
          onCancel={onClose}
          disabled={nameMissing || pictureBad}
          onSave={async () => {
            setError(null);
            try {
              await onSave({ name: name.trim(), imageUrl: picture.trim() || null });
              // "Saved" shows for a moment before the dialog closes.
              setTimeout(onClose, 700);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            }
          }}
        />
      }
    >
      <div className="rgl-profileedit">
        <div className="rgl-profileedit__who">
          <Avatar name={name.trim() || fallbackName} src={shown} size="xl" decorative />
        </div>
        <TextField
          label="Name"
          value={name}
          onChange={setName}
          required
          autoComplete="name"
          status={nameMissing ? "invalid" : "idle"}
          message={nameMissing ? "Give your name." : undefined}
        />
        <TextField
          label="Picture"
          value={picture}
          onChange={setPicture}
          inputMode="url"
          placeholder="https://…"
          status={pictureBad ? "invalid" : "idle"}
          message={pictureBad ? "Use an https:// address." : undefined}
        />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
