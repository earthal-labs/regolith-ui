import { Settings } from "lucide-react";
import { useState, type ReactElement } from "react";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { DataCatalog } from "../discovery/DataCatalog";
import { Notice } from "../layout/feedback";
import { Tabs } from "../layout/Tabs";
import { Avatar } from "../ui/Avatar";
import { CapIcon } from "../ui/CapIcon";
import { Skeleton } from "../ui/Skeleton";
import { GroupFormDialog, GroupMembers } from "./groups";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel, canManageGroup } from "./privileges";

export interface GroupPageProps {
  groupId: string;
  /** Opens one of the group's datasets. */
  onOpenItem: (collection: PortolanCollection) => void;
  /** Heading level of the group's name. Use 1 when this is the page. Default 1. */
  headingLevel?: 1 | 2;
  className?: string;
}

/**
 * A group's page: its picture, name and description, the datasets shared with it (searchable, as in the catalog), and
 * its members. Owners and managers get Settings. A group the person can't see looks the same as one that doesn't exist.
 */
export function GroupPage({ groupId, onOpenItem, headingLevel = 1, className }: GroupPageProps): ReactElement {
  const { self } = usePortal();
  const group = usePortalQuery((a) => a.getGroup(groupId), [groupId]);
  const items = usePortalQuery((a) => a.groupItems(groupId), [groupId]);
  const members = usePortalQuery((a) => a.groupMembers(groupId).catch(() => []), [groupId]);
  const [editing, setEditing] = useState(false);
  const { getCollection } = usePortolan();
  // Only what this catalog has: an id the backend knows but the catalog doesn't (yet) would count but never show.
  const shown = items.data?.filter((id) => !!getCollection(id));
  const H = `h${headingLevel}` as "h1" | "h2";
  const sub = (headingLevel + 1) as 2 | 3;

  if (group.loading && !group.data) return <Skeleton lines={5} />;
  const g = group.data;
  if (!g) return <Notice kind="info">That group doesn't exist or isn't shared with you.</Notice>;

  return (
    <div className={["rgl-grouppage", className].filter(Boolean).join(" ")}>
      <header className="rgl-grouppage__head">
        {g.thumbnailUrl ? <img className="rgl-grouppage__thumb" src={g.thumbnailUrl} alt="" /> : <Avatar name={g.title} shape="square" size="xl" decorative />}
        <div className="rgl-grouppage__text">
          <H className="rgl-grouppage__title">{g.title}</H>
          {g.summary ? <p className="rgl-grouppage__summary">{g.summary}</p> : null}
          <p className="rgl-grouppage__facts">
            {accessLabel(g.access, "group")} · {g.join === "open" ? "Anyone can join" : "By invitation"}
          </p>
        </div>
        {canManageGroup(self, g, members.data) ? (
          <button type="button" className="rgl-button" onClick={() => setEditing(true)}>
            <CapIcon>
              <Settings size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">Settings</span>
          </button>
        ) : null}
      </header>
      {g.description ? <p className="rgl-grouppage__description">{g.description}</p> : null}
      <Tabs
        label="Group"
        className="rgl-grouppage__tabs"
        tabs={[
          {
            id: "content",
            label: shown ? `Content (${shown.length})` : "Content",
            content: shown ? (
              shown.length ? (
                <DataCatalog collectionIds={shown} onOpen={onOpenItem} headingLevel={sub === 2 ? 3 : 4} facets={["kind", "keyword"]} />
              ) : (
                <Notice kind="info">Nothing is shared with this group yet.</Notice>
              )
            ) : items.error ? (
              <Notice kind="error">{items.error}</Notice>
            ) : (
              <Skeleton lines={4} />
            ),
          },
          {
            id: "members",
            label: members.data ? `Members (${members.data.length})` : "Members",
            content: <GroupMembers groupId={groupId} headingLevel={sub} />,
          },
        ]}
      />
      <GroupFormDialog open={editing} onClose={() => setEditing(false)} group={g} />
    </div>
  );
}
