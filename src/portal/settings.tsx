import { ExternalLink, LogOut, Trash2, Users } from "lucide-react";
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
  const [confirm, setConfirm] = useState(false);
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
  const name = self.name ?? self.email ?? "You";
  const since = validDate(self.created);
  const seen = validDate(self.lastSeen);
  const signedIn = auth?.status === "signed-in";
  const deleteAccount = adapter.deleteAccount?.bind(adapter);
  return (
    <div className={["rgl-settings", className].filter(Boolean).join(" ")}>
      {head}
      <div className="rgl-settings__grid">
        <section className="rgl-settings__card rgl-settings__profile" aria-labelledby="rgl-settings-profile">
          <H id="rgl-settings-profile" className="rgl-settings__title">
            Profile
          </H>
          <div className="rgl-settings__who">
            <Avatar name={name} src={self.imageUrl} size="lg" decorative />
            <div>
              <p className="rgl-settings__name">{name}</p>
              {self.email && self.name ? <p className="rgl-muted">{self.email}</p> : null}
            </div>
          </div>
          <dl className="rgl-settings__facts">
            <div>
              <dt>Role</dt>
              <dd>{role?.title ?? self.role}</dd>
            </div>
            {role?.description ? (
              <div>
                <dt>What it allows</dt>
                <dd>{role.description}</dd>
              </div>
            ) : null}
            {since ? (
              <div>
                <dt>Member since</dt>
                <dd>{dateFormat.format(since)}</dd>
              </div>
            ) : null}
            {seen ? (
              <div>
                <dt>Last sign-in</dt>
                <dd>{timeFormat.format(seen)}</dd>
              </div>
            ) : null}
          </dl>
        </section>
        <section className="rgl-settings__card" aria-labelledby="rgl-settings-groups">
          <H id="rgl-settings-groups" className="rgl-settings__title">
            Your groups{groups.data ? <span className="rgl-pagehead__count"> ({groups.data.length})</span> : null}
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
            <EmptyState compact icon={<Users size={22} />} heading="No groups yet" headingLevel={Math.min(headingLevel + 1, 4) as 3 | 4}>
              Groups share data with a team. Join one from the Groups page.
            </EmptyState>
          )}
        </section>
      </div>
      {accountHref || signedIn || deleteAccount ? (
        <section className="rgl-settings__card" aria-labelledby="rgl-settings-account">
          <H id="rgl-settings-account" className="rgl-settings__title">
            Account
          </H>
          <div className="rgl-settings__rows">
            {accountHref ? (
              <div className="rgl-settings__row">
                <p>Change your name, password or how you sign in.</p>
                <a className="rgl-button" href={safeHref(accountHref)} target="_blank" rel="noreferrer">
                  <span className="rgl-trim">Manage sign-in</span>
                  <CapIcon>
                    <ExternalLink size={16} aria-hidden="true" />
                  </CapIcon>
                </a>
              </div>
            ) : null}
            {signedIn ? (
              <div className="rgl-settings__row">
                <p>Sign out of this site on this device.</p>
                <button type="button" className="rgl-button" onClick={auth.signOut}>
                  <CapIcon>
                    <LogOut size={16} aria-hidden="true" />
                  </CapIcon>
                  <span className="rgl-trim">Sign out</span>
                </button>
              </div>
            ) : null}
            {deleteAccount ? (
              <div className="rgl-settings__row">
                <p>Leave this organization for good. Your sign-in is deleted and you lose access to everything shared with you.</p>
                <button type="button" className="rgl-button rgl-button--danger" onClick={() => setConfirm(true)}>
                  <CapIcon>
                    <Trash2 size={16} aria-hidden="true" />
                  </CapIcon>
                  <span className="rgl-trim">Delete account</span>
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
      {deleteAccount ? (
        <ConfirmDialog
          open={confirm}
          onClose={() => setConfirm(false)}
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
            You leave {self.email ? <strong>{self.email}</strong> : "this account"}&rsquo;s place in the organization and every group. This can&rsquo;t be
            undone. Items and groups you own must go to someone else first.
          </p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

function GroupPicture({ group }: { group: PortalGroup }): ReactElement {
  return <Avatar name={group.title} size="md" shape="square" decorative />;
}
