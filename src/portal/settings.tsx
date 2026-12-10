import { ExternalLink, KeyRound, LogOut, ShieldCheck, Trash2, Users } from "lucide-react";
import { useState, type ReactElement } from "react";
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
  /** The page's own title ("Settings"), shown as its heading (h1) like the other portal pages. */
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
        <EmptyState heading="Sign in to see your settings" headingLevel={headingLevel}>
          Your settings appear here once you are signed in.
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
  const stats: [string, string][] = [
    ...(since ? [["Member since", dateFormat.format(since)] as [string, string]] : []),
    ...(seen ? [["Last sign-in", timeFormat.format(seen)] as [string, string]] : []),
    ["Groups", groups.data ? String(groups.data.length) : "…"],
  ];
  return (
    <div className={["rgl-settings", className].filter(Boolean).join(" ")}>
      {head}
      <section className="rgl-settings__card rgl-settings__profile" aria-labelledby="rgl-settings-profile">
        <H id="rgl-settings-profile" className="rgl-visually-hidden">
          Profile
        </H>
        <div className="rgl-settings__who">
          <Avatar name={name} src={self.imageUrl ?? auth?.user?.imageUrl} size="xl" decorative />
          <div className="rgl-settings__identity">
            <p className="rgl-settings__name">{name}</p>
            {email && email !== name ? <p className="rgl-settings__email">{email}</p> : null}
            <p className="rgl-settings__role">
              <span className="rgl-settings__rolepill">
                <CapIcon>
                  <ShieldCheck size={14} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">{role?.title ?? self.role}</span>
              </span>
              {role?.description ? <span className="rgl-settings__roletext">{role.description}</span> : null}
            </p>
          </div>
        </div>
        <dl className="rgl-settings__stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="rgl-settings__grid">
        <section className="rgl-settings__card" aria-labelledby="rgl-settings-groups">
          <H id="rgl-settings-groups" className="rgl-settings__title">
            Your groups
          </H>
          {groups.loading && !groups.data ? (
            <Skeleton lines={2} />
          ) : groups.data?.length ? (
            <ul className="rgl-settings__groups">
              {groups.data.map((g) => (
                <li key={g.id}>
                  <GroupPicture group={g} />
                  {onOpenGroup || groupHref ? (
                    <a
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
                      {g.title}
                    </a>
                  ) : (
                    <span>{g.title}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact icon={<Users size={22} />} heading="No groups yet" headingLevel={sub}>
              <p>Groups share data with a team. Join one from the Groups page.</p>
            </EmptyState>
          )}
        </section>
        {accountHref || signedIn || deleteAccount ? (
          <section className="rgl-settings__card" aria-labelledby="rgl-settings-account">
            <H id="rgl-settings-account" className="rgl-settings__title">
              Account
            </H>
            <ul className="rgl-settings__actions">
              {accountHref ? (
                <li>
                  <span className="rgl-settings__actionicon" aria-hidden="true">
                    <KeyRound size={18} />
                  </span>
                  <span className="rgl-settings__actiontext">
                    <span className="rgl-settings__actionname">Sign-in details</span>
                    <span className="rgl-settings__actionhint">Name, password and how you sign in.</span>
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
                  <span className="rgl-settings__actionicon" aria-hidden="true">
                    <LogOut size={18} />
                  </span>
                  <span className="rgl-settings__actiontext">
                    <span className="rgl-settings__actionname">Sign out</span>
                    <span className="rgl-settings__actionhint">On this device.</span>
                  </span>
                  <button type="button" className="rgl-button" onClick={() => setAsk("signout")}>
                    <span className="rgl-trim">Sign out</span>
                  </button>
                </li>
              ) : null}
              {deleteAccount ? (
                <li className="rgl-settings__danger">
                  <span className="rgl-settings__actionicon" aria-hidden="true">
                    <Trash2 size={18} />
                  </span>
                  <span className="rgl-settings__actiontext">
                    <span className="rgl-settings__actionname">Delete account</span>
                    <span className="rgl-settings__actionhint">Leave this organization for good.</span>
                  </span>
                  <button type="button" className="rgl-button rgl-button--danger" onClick={() => setAsk("delete")}>
                    <span className="rgl-trim">Delete</span>
                  </button>
                </li>
              ) : null}
            </ul>
          </section>
        ) : null}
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

function GroupPicture({ group }: { group: PortalGroup }): ReactElement {
  return <Avatar name={group.title} size="md" shape="square" decorative />;
}
