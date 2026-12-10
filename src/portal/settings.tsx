import { ExternalLink, KeyRound, LogOut, ShieldCheck, Trash2, Users } from "lucide-react";
import { useState, type ReactElement } from "react";
import { useAuth } from "../auth/AuthContext";
import { safeHref } from "../catalog/url";
import { Avatar } from "../ui/Avatar";
import { PageHeader } from "../layout/PageHeader";
import { CapIcon } from "../ui/CapIcon";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { GroupCard } from "./groups";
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
  return (
    <div className={["rgl-settings rgl-account", className].filter(Boolean).join(" ")}>
      {title ? <PageHeader title={title} actions={signOut} /> : null}
      <div className="rgl-account__layout">
        <aside className="rgl-account__profile" aria-labelledby="rgl-account-name">
          <Avatar name={name} src={self.imageUrl ?? auth?.user?.imageUrl} size="xl" decorative />
          <H id="rgl-account-name" className="rgl-account__name">
            {name}
          </H>
          {email && email !== name ? <p className="rgl-account__email">{email}</p> : null}
          <p className="rgl-settings__rolepill">
            <CapIcon>
              <ShieldCheck size={14} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">{role?.title ?? self.role}</span>
          </p>
          {role?.description ? <p className="rgl-account__roletext">{role.description}</p> : null}
          {facts.length ? (
            <dl className="rgl-account__facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {accountHref ? (
            <a className="rgl-button rgl-account__manage" href={safeHref(accountHref)} target="_blank" rel="noreferrer">
              <CapIcon>
                <KeyRound size={16} aria-hidden="true" />
              </CapIcon>
              <span className="rgl-trim">Sign-in details</span>
              <CapIcon>
                <ExternalLink size={14} aria-hidden="true" />
              </CapIcon>
            </a>
          ) : null}
          {!title ? signOut : null}
        </aside>
        <div className="rgl-account__main">
          <section aria-labelledby="rgl-account-groups">
            <H id="rgl-account-groups" className="rgl-account__title">
              Your groups{groups.data ? <span className="rgl-muted"> ({groups.data.length})</span> : null}
            </H>
            {groups.loading && !groups.data ? (
              <Skeleton lines={3} />
            ) : groups.data?.length ? (
              <ul className="rgl-groups__grid">
                {groups.data.map((g) => (
                  <li key={g.id}>
                    <GroupCard group={g} href={groupHref?.(g)} onOpen={onOpenGroup ? () => onOpenGroup(g) : undefined} headingLevel={sub} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={<Users size={22} />} heading="No groups yet" headingLevel={sub}>
                <p>Join one from the Groups page.</p>
              </EmptyState>
            )}
          </section>
          {deleteAccount ? (
            <section className="rgl-account__danger" aria-labelledby="rgl-account-delete">
              <div>
                <H id="rgl-account-delete" className="rgl-account__title">
                  Delete account
                </H>
                <p className="rgl-muted">Leave this organization and delete your sign-in. This can&rsquo;t be undone.</p>
              </div>
              <button type="button" className="rgl-button rgl-button--danger" onClick={() => setAsk("delete")}>
                <CapIcon>
                  <Trash2 size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Delete account</span>
              </button>
            </section>
          ) : null}
        </div>
      </div>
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
