import { ExternalLink, LogOut } from "lucide-react";
import type { ReactElement } from "react";
import { useAuth } from "../auth/AuthContext";
import { safeHref } from "../catalog/url";
import { Avatar } from "../ui/Avatar";
import { CapIcon } from "../ui/CapIcon";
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
  className?: string;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" });

/**
 * The signed-in person's settings: who they are to the portal (name, email, role and what it allows, member since),
 * the groups they belong to, a link to change their sign-in where it lives, and Sign out.
 */
export function AccountSettings({ accountHref, onOpenGroup, groupHref, headingLevel = 2, className }: AccountSettingsProps): ReactElement {
  const { self, roles } = usePortal();
  const auth = useAuth();
  const groups = usePortalQuery((a) => (self ? a.listGroups({ member: true }) : Promise.resolve([])), [self?.id]);
  const H = `h${headingLevel}` as "h2" | "h3";
  if (self === undefined) return <Skeleton lines={4} />;
  if (!self)
    return (
      <EmptyState heading="Sign in to see your settings" headingLevel={headingLevel}>
        Your settings appear here once you are signed in.
      </EmptyState>
    );
  const role = roles.find((r) => r.id === self.role);
  const name = self.name ?? self.email ?? "You";
  const since = self.created ? new Date(self.created) : null;
  return (
    <div className={["rgl-settings", className].filter(Boolean).join(" ")}>
      <section className="rgl-settings__card" aria-labelledby="rgl-settings-profile">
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
          {since && !Number.isNaN(since.getTime()) ? (
            <div>
              <dt>Member since</dt>
              <dd>{dateFormat.format(since)}</dd>
            </div>
          ) : null}
        </dl>
        {accountHref || auth?.status === "signed-in" ? (
          <div className="rgl-settings__actions">
            {accountHref ? (
              <a className="rgl-button" href={safeHref(accountHref)} target="_blank" rel="noreferrer">
                <span className="rgl-trim">Change name or password</span>
                <CapIcon>
                  <ExternalLink size={16} aria-hidden="true" />
                </CapIcon>
              </a>
            ) : null}
            {auth?.status === "signed-in" ? (
              <button type="button" className="rgl-button" onClick={auth.signOut}>
                <CapIcon>
                  <LogOut size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Sign out</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </section>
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
                  g.title
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rgl-muted">You are not in any groups yet.</p>
        )}
      </section>
    </div>
  );
}
