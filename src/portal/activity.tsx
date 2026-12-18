import { Select } from "../ui/Select";
import { Download, History } from "lucide-react";
import { Button } from "../ui/Button";
import { downloadCsv, toCsv } from "./csv";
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
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";
import type { MessageKey } from "../i18n/messages";

/** One activity entry as a sentence, e.g. "invited Ann Lee as Publisher". */
export function activitySentence(a: ActivityEntry, t: Translate = english): string {
  const name = a.target?.name || a.target?.id || "";
  const detail = a.detail ?? "";
  switch (a.action) {
    case "member.invite":
      return detail ? t("portal.activity.invitedAs", { name, detail }) : t("portal.activity.invited", { name });
    case "member.join":
      return t("portal.activity.joined");
    case "member.role":
      return detail ? t("portal.activity.madeRole", { name, detail }) : t("portal.activity.madeAnotherRole", { name });
    case "member.disable":
      return t("portal.activity.turnedOffSignIn", { name });
    case "member.enable":
      return t("portal.activity.turnedOnSignIn", { name });
    case "member.remove":
      return t("portal.activity.removed", { name });
    case "account.delete":
      return t("portal.activity.deletedTheirAccount");
    case "group.create":
      return t("portal.activity.createdTheGroup", { name });
    case "group.delete":
      return t("portal.activity.deletedTheGroup", { name });
    case "item.add":
      return t("portal.activity.published", { name });
    case "item.update":
      return t("portal.activity.uploadedANewVersion", { name });
    case "item.edit":
      return t("portal.activity.editedTheDetailsOf", { name });
    case "item.share":
      return detail
        ? t("portal.activity.sharedWith", { name, who: accessLabel(detail as Access, "item", t) })
        : t("portal.activity.sharedWithOthers", { name });
    case "item.owner":
      return detail ? t("portal.activity.gaveTo", { name, detail }) : t("portal.activity.gaveToAnother", { name });
    case "item.links":
      return t("portal.activity.madeFileLinks", { name, days: Number(detail) || 0 });
    case "token.create":
      return t("portal.activity.madeToken", { name });
    case "token.revoke":
      return t("portal.activity.revokedToken", { name });
    case "item.restore":
      return detail ? t("portal.activity.restoredTo", { name, detail }) : t("portal.activity.restored", { name });
    case "item.style":
      return t("portal.activity.savedAStyleFor", { name });
    case "item.delete":
      return t("portal.activity.deleted", { name });
    case "role.save":
      return t("portal.activity.savedTheRole", { name });
    case "role.delete":
      return t("portal.activity.deletedTheRole", { name });
    case "site.change":
      return t("portal.activity.changedTheSite");
    case "settings.change":
      return t("portal.activity.changedWhoCanJoin");
    default:
      // i18n: an unknown action from a newer server is shown by its code.
      return [a.action, name, detail].filter(Boolean).join(" ");
  }
}

/**
 * Activity as a CSV file, one row per entry: the time (ISO, UTC), who, what happened (its code and as a sentence) and
 * to what. For keeping outside the portal, or handing to an auditor.
 */
export function activityCsv(entries: ActivityEntry[], t: Translate = english): string {
  return toCsv([
    ["time", "actor", "actor_id", "action", "target", "target_id", "target_kind", "detail", "summary"],
    ...entries.map((a) => [
      a.at,
      a.actor?.name,
      a.actor?.id,
      a.action,
      a.target?.name,
      a.target?.id,
      a.target?.kind,
      a.detail,
      `${a.actor?.name ?? t("portal.activity.someone")} ${activitySentence(a, t)}`,
    ]),
  ]);
}

function when(iso: string, t: Translate = english): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return t("portal.activity.justNow");
  if (mins < 60) return t("portal.activity.minAgo", { mins });
  if (mins < 24 * 60) return t("portal.activity.hoursAgo", { hours: Math.round(mins / 60) });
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
const PERIODS: { days: number; label: MessageKey }[] = [
  { days: 7, label: "portal.activity.last7Days" },
  { days: 30, label: "portal.activity.last30Days" },
  { days: 90, label: "portal.activity.last90Days" },
  { days: 365, label: "portal.activity.lastYear" },
];
const DAY = 86_400_000;

export interface ActivityLogProps {
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Organization > Activity (needs "portal:configure" and the adapter's listActivity): who did what, newest first. */
export function ActivityLog({ headingLevel = 2, className }: ActivityLogProps): ReactElement | null {
  const t = useT();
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
    return q ? all.filter((a) => `${a.actor?.name ?? ""} ${activitySentence(a, t)}`.toLowerCase().includes(q)) : all;
  }, [log.data, text, since, t]);
  if (!adapter.listActivity || !can("portal:configure")) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  return (
    <section className={["rgl-orgmembers rgl-activity", className].filter(Boolean).join(" ")} aria-labelledby="rgl-activity-h">
      <div className="rgl-orgmembers__head">
        <H id="rgl-activity-h" className="rgl-orgmembers__title">
          {t("portal.activity.activity")}
        </H>
        <Button
          variant="secondary"
          icon={<Download size={16} aria-hidden="true" />}
          disabled={!shown.length}
          onClick={() => downloadCsv(`activity-${new Date().toISOString().slice(0, 10)}.csv`, activityCsv(shown, t))}
        >
          {t("portal.activity.downloadCsv")}
        </Button>
      </div>
      <div className="rgl-orgmembers__toolbar">
        <Select
          className="rgl-activity__period"
          size="lg"
          hideLabel
          label={t("portal.activity.period")}
          value={String(days)}
          onChange={(v) => {
            setDays(Number(v));
            setPage(0);
          }}
          options={PERIODS.map((p) => ({ value: String(p.days), label: t(p.label) }))}
        />
        <SearchBox
          label={t("portal.activity.searchActivity")}
          value={text}
          onChange={(v) => {
            setText(v);
            setPage(0);
          }}
          placeholder={t("portal.activity.searchByPersonOr")}
        />
      </div>
      {log.error ? <Notice kind="error">{log.error}</Notice> : null}
      {log.loading && !log.data ? (
        <Skeleton shape="rect" height="16rem" />
      ) : shown.length ? (
        <>
          <RowList
            label={t("portal.activity.activity")}
            items={shown.slice(at * PAGE, at * PAGE + PAGE).map((a, i) => ({
              id: `${a.at}-${i}`,
              lead: <Avatar name={a.actor?.name ?? t("portal.activity.someone")} size="sm" decorative />,
              title: (
                <span className="rgl-activity__line">
                  <span className="rgl-activity__who">{a.actor?.name ?? t("portal.activity.someone")}</span> {activitySentence(a, t)}
                </span>
              ),
              meta: <time dateTime={a.at}>{when(a.at, t)}</time>,
            }))}
          />
          {pages > 1 ? <Pagination page={at} pages={pages} onPage={setPage} label={t("portal.activity.activityPages")} /> : null}
        </>
      ) : (
        <EmptyState
          icon={<History size={20} />}
          heading={
            text ? t("portal.activity.nothingMatches") : days === 365 ? t("portal.activity.noActivityInYear") : t("portal.activity.noActivityInDays", { days })
          }
          headingLevel={3}
          compact
        >
          {null}
        </EmptyState>
      )}
    </section>
  );
}
