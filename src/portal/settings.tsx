import { ExternalLink, KeyRound, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { useState, type ReactElement, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { safeHref } from "../catalog/url";
import { Avatar } from "../ui/Avatar";
import { PageHeader } from "../layout/PageHeader";
import { CapIcon } from "../ui/CapIcon";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { PortalGroup } from "./types";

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
  const [ask, setAsk] = useState<"signout" | "delete" | null>(null);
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
  const since = validDate(self.created);
  const seen = validDate(self.lastSeen);
  const signedIn = auth?.status === "signed-in";
  const deleteAccount = adapter.deleteAccount?.bind(adapter);
  const groupList =
    groups.loading && !groups.data ? (
      <Skeleton lines={1} />
    ) : groups.data?.length ? (
      <ul className="rgl-account__groups">
        {groups.data.map((g) => (
          <li key={g.id}>
            {onOpenGroup || groupHref ? (
              <a
                className="rgl-account__group"
                href={safeHref(groupHref?.(g) ?? "#")}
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
                <GroupPicture group={g} />
                <span className="rgl-trim">{g.title}</span>
              </a>
            ) : (
              <span className="rgl-account__group">
                <GroupPicture group={g} />
                <span className="rgl-trim">{g.title}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    ) : (
      <span className="rgl-muted">None yet</span>
    );
  const rows: [string, ReactNode][] = [
    [
      "Role",
      <span key="role" className="rgl-account__role">
        <span className="rgl-settings__rolepill">
          <CapIcon>
            <ShieldCheck size={14} aria-hidden="true" />
          </CapIcon>
          <span className="rgl-trim">{role?.title ?? self.role}</span>
        </span>
        {role?.description ? <span className="rgl-muted">{role.description}</span> : null}
      </span>,
    ],
    ...(since ? [["Member since", dateFormat.format(since)] as [string, ReactNode]] : []),
    ...(seen ? [["Last sign-in", timeFormat.format(seen)] as [string, ReactNode]] : []),
    ["Groups", groupList],
  ];
  return (
    <div className={["rgl-settings rgl-account", className].filter(Boolean).join(" ")}>
      {head}
      <section className="rgl-settings__card rgl-account__card" aria-labelledby="rgl-account-profile">
        <div className="rgl-account__who">
          <Avatar name={name} src={self.imageUrl ?? auth?.user?.imageUrl} size="xl" decorative />
          <div className="rgl-account__identity">
            <H id="rgl-account-profile" className="rgl-account__name">
              {name}
            </H>
            {email && email !== name ? <p className="rgl-account__email">{email}</p> : null}
          </div>
        </div>
        <dl className="rgl-account__rows">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      {accountHref || signedIn ? (
        <section className="rgl-settings__card rgl-account__card" aria-labelledby="rgl-account-signin">
          <H id="rgl-account-signin" className="rgl-account__title">
            Sign-in
          </H>
          <ul className="rgl-account__actions">
            {accountHref ? (
              <li>
                <span className="rgl-account__actiontext">
                  <span className="rgl-account__actionname">
                    <KeyRound size={16} aria-hidden="true" />
                    Sign-in details
                  </span>
                  <span className="rgl-muted">Name, password and how you sign in.</span>
                </span>
                <a className="rgl-button" href={safeHref(accountHref)} target="_blank" rel="noreferrer">
                  <span className="rgl-trim">Manage</span>
                  <CapIcon>
                    <ExternalLink size={16} aria-hidden="true" />
                  </CapIcon>
                </a>
              </li>
            ) : null}
            {signedIn ? (
              <li>
                <span className="rgl-account__actiontext">
                  <span className="rgl-account__actionname">
                    <LogOut size={16} aria-hidden="true" />
                    Sign out
                  </span>
                  <span className="rgl-muted">End your session on this device.</span>
                </span>
                <button type="button" className="rgl-button" onClick={() => setAsk("signout")}>
                  <span className="rgl-trim">Sign out</span>
                </button>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}
      {deleteAccount ? (
        <section className="rgl-settings__card rgl-account__card rgl-account__danger" aria-labelledby="rgl-account-delete">
          <H id="rgl-account-delete" className="rgl-account__title">
            Delete account
          </H>
          <ul className="rgl-account__actions">
            <li>
              <span className="rgl-account__actiontext">
                <span className="rgl-muted">Leave this organization and delete your sign-in. This can&rsquo;t be undone.</span>
              </span>
              <button type="button" className="rgl-button rgl-button--danger" onClick={() => setAsk("delete")}>
                <CapIcon>
                  <Trash2 size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Delete account</span>
              </button>
            </li>
          </ul>
        </section>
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

function GroupPicture({ group }: { group: PortalGroup }): ReactElement {
  return <Avatar name={group.title} size="sm" shape="square" decorative />;
}
