import { ChevronRight, ExternalLink, KeyRound, LogOut, Pencil, ShieldCheck, Trash2, Users } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
import { Dialog } from "../ui/Dialog";
import { TextField } from "../ui/TextField";
import { useAuth } from "../auth/AuthContext";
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
  /** Opens one of the person's groups. */
  onOpenGroup?: (group: PortalGroup) => void;
  /** Link for a group, for new tabs. */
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
 * The signed-in person's settings, laid out like the other portal pages: who they are to the portal (name, email,
 * role and what it allows, member since, last sign-in), the groups they belong to, and their account: change sign-in
 * where it lives, Sign out, and Delete account when the backend offers it.
 */
export function AccountSettings({ accountHref, onOpenGroup, groupHref, headingLevel = 2, title, className }: AccountSettingsProps): ReactElement {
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
        <Skeleton lines={4} />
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
  const name = self.name ?? auth?.user?.name ?? self.email ?? "You";
  const email = self.email ?? auth?.user?.email;
  // The card's heading: their name, or their email address until they give one (then it isn't repeated below).
  const shownName = name;
  const since = validDate(self.created);
  const seen = validDate(self.lastSeen);
  const signedIn = auth?.status === "signed-in";
  const deleteAccount = adapter.deleteAccount?.bind(adapter);
  const sub = Math.min(headingLevel + 1, 4) as 3 | 4;
  const facts: [string, string][] = [
    ...(since ? [["Member since", dateFormat.format(since)] as [string, string]] : []),
    ...(seen ? [["Last sign-in", timeFormat.format(seen)] as [string, string]] : []),
  ];
  const signOut = signedIn ? (
    <button type="button" className="rgl-button" onClick={() => setAsk("signout")}>
      <CapIcon>
        <LogOut size={16} aria-hidden="true" />
      </CapIcon>
      <span className="rgl-trim">Sign out</span>
    </button>
  ) : null;
  const roleName = role?.title ?? self.role;
  return (
    <div className={["rgl-settings rgl-acct", className].filter(Boolean).join(" ")}>
      {head}
      <section className="rgl-acct__card rgl-acct__who" aria-labelledby="rgl-account-name">
        <div className="rgl-acct__person">
          <Avatar name={name} src={self.imageUrl ?? auth?.user?.imageUrl} size="xl" decorative />
          <div className="rgl-acct__identity">
            <H id="rgl-account-name" className="rgl-acct__name">
              {shownName}
            </H>
            {email && email !== shownName ? <p className="rgl-acct__email">{email}</p> : null}
            <p className="rgl-settings__rolepill">
              <CapIcon>
                <ShieldCheck size={14} aria-hidden="true" />
              </CapIcon>
              <span className="rgl-trim">{roleName}</span>
            </p>
          </div>
          {adapter.updateMe ? (
            <button type="button" className="rgl-button rgl-acct__manage" onClick={() => setAsk("profile")}>
              <CapIcon>
                <Pencil size={16} aria-hidden="true" />
              </CapIcon>
              <span className="rgl-trim">Edit profile</span>
            </button>
          ) : null}
        </div>
        <dl className="rgl-acct__stats">
          <div>
            <dt>Items</dt>
            <dd>{items.data ? items.data.length.toLocaleString() : "–"}</dd>
          </div>
          <div>
            <dt>Groups</dt>
            <dd>{groups.data ? groups.data.length.toLocaleString() : "–"}</dd>
          </div>
          {since ? (
            <div>
              <dt>Joined</dt>
              <dd>{since.toLocaleDateString(undefined, { month: "short", year: "numeric" })}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="rgl-acct__section" aria-labelledby="rgl-account-profile">
        <div className="rgl-acct__intro">
          <H id="rgl-account-profile" className="rgl-acct__title">
            Profile
          </H>
          <p>How you appear to others here, and what your role lets you do.</p>
        </div>
        <dl className="rgl-acct__card rgl-acct__rows">
          <div>
            <dt>Name</dt>
            <dd>{self.name ?? auth?.user?.name ?? <span className="rgl-muted">Not set</span>}</dd>
          </div>
          {email ? (
            <div>
              <dt>Email</dt>
              <dd className="rgl-acct__wrap">{email}</dd>
            </div>
          ) : null}
          <div>
            <dt>Role</dt>
            <dd>
              <span className="rgl-acct__strong">{roleName}</span>
              {role?.description ? <span className="rgl-acct__hint">{role.description}</span> : null}
            </dd>
          </div>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rgl-acct__section" aria-labelledby="rgl-account-groups">
        <div className="rgl-acct__intro">
          <H id="rgl-account-groups" className="rgl-acct__title">
            Groups{groups.data ? <span className="rgl-muted"> ({groups.data.length})</span> : null}
          </H>
          <p>The groups you belong to. Items shared with a group are open to all its members.</p>
        </div>
        <div className="rgl-acct__card">
          {groups.loading && !groups.data ? (
            <Skeleton lines={3} />
          ) : groups.data?.length ? (
            <ul className="rgl-acct__list">
              {groups.data.map((g) => {
                const inner = (
                  <>
                    <Avatar name={g.title} src={g.thumbnailUrl} size="md" shape="square" decorative />
                    <span className="rgl-acct__listtext">
                      <span className="rgl-acct__strong rgl-trim">{g.title}</span>
                      <span className="rgl-acct__hint">
                        {[
                          g.memberCount != null ? `${g.memberCount} member${g.memberCount === 1 ? "" : "s"}` : null,
                          g.itemCount != null ? `${g.itemCount} item${g.itemCount === 1 ? "" : "s"}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || g.summary}
                      </span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" className="rgl-acct__chevron" />
                  </>
                );
                const href = groupHref?.(g);
                return (
                  <li key={g.id}>
                    {href ? (
                      <a
                        className="rgl-acct__listrow"
                        href={safeHref(href)}
                        onClick={
                          onOpenGroup
                            ? (e) => {
                                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                e.preventDefault();
                                onOpenGroup(g);
                              }
                            : undefined
                        }
                      >
                        {inner}
                      </a>
                    ) : (
                      <button type="button" className="rgl-acct__listrow" onClick={() => onOpenGroup?.(g)}>
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState compact icon={<Users size={22} />} heading="No groups yet" headingLevel={sub} />
          )}
        </div>
      </section>

      {signedIn || deleteAccount || accountHref ? (
        <section className="rgl-acct__section" aria-labelledby="rgl-account-access">
          <div className="rgl-acct__intro">
            <H id="rgl-account-access" className="rgl-acct__title">
              Sign-in and account
            </H>
            <p>How you sign in, ending your session on this device, and leaving for good.</p>
          </div>
          <ul className="rgl-acct__card rgl-acct__list">
            {accountHref ? (
              <li className="rgl-acct__action">
                <span className="rgl-acct__listtext">
                  <span className="rgl-acct__strong">Sign-in details</span>
                  <span className="rgl-acct__hint">Change your password or how you sign in.</span>
                </span>
                <a className="rgl-button" href={safeHref(accountHref)} target="_blank" rel="noreferrer">
                  <CapIcon>
                    <KeyRound size={16} aria-hidden="true" />
                  </CapIcon>
                  <span className="rgl-trim">Manage</span>
                  <CapIcon>
                    <ExternalLink size={14} aria-hidden="true" />
                  </CapIcon>
                </a>
              </li>
            ) : null}
            {signedIn ? (
              <li className="rgl-acct__action">
                <span className="rgl-acct__listtext">
                  <span className="rgl-acct__strong">Sign out</span>
                  <span className="rgl-acct__hint">End your session on this device. Your content and groups stay as they are.</span>
                </span>
                {signOut}
              </li>
            ) : null}
            {deleteAccount ? (
              <li className="rgl-acct__action">
                <span className="rgl-acct__listtext">
                  <span className="rgl-acct__strong rgl-acct__dangertext">Delete account</span>
                  <span className="rgl-acct__hint">Leave this organization and every group, and delete your sign-in. This can&rsquo;t be undone.</span>
                </span>
                <button type="button" className="rgl-button rgl-button--danger" onClick={() => setAsk("delete")}>
                  <CapIcon>
                    <Trash2 size={16} aria-hidden="true" />
                  </CapIcon>
                  <span className="rgl-trim">Delete account</span>
                </button>
              </li>
            ) : null}
          </ul>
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
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            <span className="rgl-trim">Cancel</span>
          </button>
          <ActionButton
            kind="primary"
            busyLabel="Saving"
            disabled={nameMissing || pictureBad}
            onClick={async () => {
              setError(null);
              try {
                await onSave({ name: name.trim(), imageUrl: picture.trim() || null });
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
                throw e;
              }
            }}
          >
            Save profile
          </ActionButton>
        </>
      }
    >
      <div className="rgl-profileedit">
        <div className="rgl-profileedit__who">
          <Avatar name={name.trim() || fallbackName} src={shown} size="xl" decorative />
          <p className="rgl-muted">This is how others see you in members lists, groups and on your items.</p>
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
          hint="An https address of a square picture. Leave empty to show your initials."
          status={pictureBad ? "invalid" : "idle"}
          message={pictureBad ? "Use an https:// address." : undefined}
        />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
