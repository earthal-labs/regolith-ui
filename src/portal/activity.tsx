import { Select } from "../ui/Select";
import { History } from "lucide-react";
import { useMemo, useState, type ReactElement } from "react";
import { useOptionalPortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { Avatar } from "../ui/Avatar";
import { Pagination } from "../ui/Pagination";
import { RowList } from "../ui/RowList";
import { SearchBox } from "../ui/SearchBox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel } from "./privileges";
import type { Access, ActivityEntry } from "./types";

/** One activity entry as a sentence, e.g. "invited Ann Lee as Publisher". */
export function activitySentence(a: ActivityEntry): string {
  const t = a.target?.name || a.target?.id || "";
  const d = a.detail ? ` ${a.detail}` : "";
  switch (a.action) {
    case "member.invite":
      return `invited ${t}${a.detail ? ` as ${a.detail}` : ""}`;
    case "member.join":
      return "joined";
    case "member.role":
      return `made ${t}${a.detail ? ` a ${a.detail}` : " another role"}`;
    case "member.disable":
      return `turned off ${t}'s sign-in`;
    case "member.enable":
      return `turned on ${t}'s sign-in`;
    case "member.remove":
      return `removed ${t}`;
    case "account.delete":
      return "deleted their account";
    case "group.create":
      return `created the group ${t}`;
    case "group.delete":
      return `deleted the group ${t}`;
    case "item.add":
      return `published ${t}`;
    case "item.update":
      return `uploaded a new version of ${t}`;
    case "item.edit":
      return `edited the details of ${t}`;
    case "item.share":
      return `shared ${t} with ${a.detail ? accessLabel(a.detail as Access).toLowerCase() : "others"}`;
    case "item.owner":
      return `gave ${t} to ${a.detail ?? "another member"}`;
    case "item.restore":
      return `restored ${t}${a.detail ? ` to version ${a.detail}` : ""}`;
    case "item.style":
      return `saved a style for ${t}`;
    case "item.delete":
      return `deleted ${t}`;
    case "role.save":
      return `saved the role ${t}`;
    case "role.delete":
      return `deleted the role ${t}`;
    case "site.change":
      return "changed the site";
    case "settings.change":
      return "changed who can join and how content starts";
    default:
      return `${a.action}${t ? ` ${t}` : ""}${d}`;
  }
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const PAGE = 20;

/** How far back the log reaches: a busy organization's log runs long, so it opens on the last 30 days. */
const PERIODS = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 90 days" },
  { days: 365, label: "Last year" },
] as const;
const DAY = 86_400_000;

export interface ActivityLogProps {
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Organization > Activity (needs "portal:configure" and the adapter's listActivity): who did what, newest first. */
export function ActivityLog({ headingLevel = 2, className }: ActivityLogProps): ReactElement | null {
  const { adapter, can } = usePortal();
  const portolan = useOptionalPortolan();
  const [days, setDays] = useState(30);
  // Midnight UTC, so the request (and its cache) stays the same for the whole day.
  const since = useMemo(() => new Date(Math.floor(Date.now() / DAY) * DAY - (days - 1) * DAY).toISOString(), [days]);
  const raw = usePortalQuery((a) => (a.listActivity ? a.listActivity({ since }) : Promise.resolve([])), [since]);
  // Items the log names only by id take their title from the catalog.
  const log = useMemo(() => {
    const data = raw.data?.map((a) =>
      a.target?.kind === "item" && !a.target.name ? { ...a, target: { ...a.target, name: portolan?.getCollection(a.target.id)?.title ?? a.target.id } } : a,
    );
    return { ...raw, data };
  }, [raw, portolan]);
  const [text, setText] = useState("");
  const [page, setPage] = useState(0);
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    // Older servers send everything they keep: the period applies here too.
    const all = (log.data ?? []).filter((a) => Date.parse(a.at) >= Date.parse(since));
    return q ? all.filter((a) => `${a.actor?.name ?? ""} ${activitySentence(a)}`.toLowerCase().includes(q)) : all;
  }, [log.data, text, since]);
  if (!adapter.listActivity || !can("portal:configure")) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  return (
    <section className={["rgl-orgmembers rgl-activity", className].filter(Boolean).join(" ")} aria-labelledby="rgl-activity-h">
      <div className="rgl-orgmembers__head">
        <H id="rgl-activity-h" className="rgl-orgmembers__title">
          Activity
        </H>
      </div>
      <div className="rgl-orgmembers__toolbar">
        <Select
          className="rgl-activity__period"
          size="lg"
          hideLabel
          label="Period"
          value={String(days)}
          onChange={(v) => {
            setDays(Number(v));
            setPage(0);
          }}
          options={PERIODS.map((p) => ({ value: String(p.days), label: p.label }))}
        />
        <SearchBox
          label="Search activity"
          value={text}
          onChange={(v) => {
            setText(v);
            setPage(0);
          }}
          placeholder="Search by person or dataset"
        />
      </div>
      {log.error ? <Notice kind="error">{log.error}</Notice> : null}
      {log.loading && !log.data ? (
        <Skeleton shape="rect" height="16rem" />
      ) : shown.length ? (
        <>
          <RowList
            label="Activity"
            items={shown.slice(at * PAGE, at * PAGE + PAGE).map((a, i) => ({
              id: `${a.at}-${i}`,
              lead: <Avatar name={a.actor?.name ?? "Someone"} size="sm" decorative />,
              title: (
                <span className="rgl-activity__line">
                  <span className="rgl-activity__who">{a.actor?.name ?? "Someone"}</span> {activitySentence(a)}
                </span>
              ),
              meta: <time dateTime={a.at}>{when(a.at)}</time>,
            }))}
          />
          {pages > 1 ? <Pagination page={at} pages={pages} onPage={setPage} label="Activity pages" /> : null}
        </>
      ) : (
        <EmptyState
          icon={<History size={20} />}
          heading={text ? "Nothing matches" : `No activity in the ${PERIODS.find((p) => p.days === days)!.label.toLowerCase()}`}
          headingLevel={3}
          compact
        >
          {null}
        </EmptyState>
      )}
    </section>
  );
}
