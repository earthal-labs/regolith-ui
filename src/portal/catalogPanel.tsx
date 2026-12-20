import { AlertTriangle, CheckCircle2, Info, RefreshCw, XCircle } from "lucide-react";
import { useEffect, type ReactElement } from "react";
import { findingArea, gradeCatalog, type GradeArea } from "../catalog/grade";
import { autoThumbnail } from "../catalog/thumbnails";
import { formatBytes } from "../catalog/render";
import { CatalogGradeCard } from "./catalogGrade";
import { useOptionalPortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
import { FormSections, type FormSection } from "../ui/FormSections";
import { usePaged } from "../ui/Pagination";
import { RowList, type RowListItem } from "../ui/RowList";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { HealthFinding, HealthReport } from "./types";
import { ButtonLink } from "../ui/Button";
import type { ThumbnailUpload } from "./types";
import { safeHref } from "../catalog/url";
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";

const SEVERITY = { error: 0, warning: 1, info: 2 } as const;
const ICONS = (t: Translate) => ({
  error: <XCircle size={18} className="rgl-health__icon rgl-health__icon--error" aria-label={t("portal.catalogPanel.error")} />,
  warning: <AlertTriangle size={18} className="rgl-health__icon rgl-health__icon--warning" aria-label={t("banner.warning")} />,
  info: <Info size={18} className="rgl-health__icon rgl-health__icon--info" aria-label={t("portal.catalogPanel.note")} />,
});

function checkedLabel(report: HealthReport | undefined, t: Translate = english): string {
  if (!report) return "";
  if (report.state === "running") return t("portal.catalogPanel.checking");
  if (!report.checked) return report.state === "failed" ? "" : t("portal.catalogPanel.neverChecked");
  const d = new Date(report.checked);
  return t("portal.catalogPanel.checkedAt", { when: d.toLocaleString(t.locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) });
}

/** A finding's message with its specifics ('blockgroups', a host name) taken out, so like findings group together. */
const general = (message: string) => message.replace(/'[^']*'/g, "'…'");

/** Plain names for the findings a catalog most often has; anything else keeps the checker's own words. */
function groupTitle(f: HealthFinding, t: Translate = english): string {
  const m = f.message;
  switch (f.rule) {
    case "PTL-LIV-001":
      return t("portal.catalogPanel.hostDoesntOfferRange");
    case "PTL-PRV-001":
      return t("portal.catalogPanel.noProviders");
    case "PTL-VIZ-001":
      return t("portal.catalogPanel.noThumbnail");
    case "PTL-AST-010":
      return m.endsWith("description") ? t("portal.catalogPanel.filesWithoutADescription") : t("portal.catalogPanel.filesWithoutATitle");
    case "PTL-FIL-005":
      return m.includes("provenance") ? t("portal.catalogPanel.readmeDoesntGiveThe") : t("portal.catalogPanel.readmeDoesntGiveThe2");
    case "PTL-PRO-001":
      return t("portal.catalogPanel.noLinkBackTo");
    case "PTL-PRO-002":
      return t("portal.catalogPanel.noLinkToThe");
    case "PTL-PRO-003":
      return t("portal.catalogPanel.noLastUpdatedDate");
    case "PTL-CAT-001":
      return t("portal.catalogPanel.longFlatListOf");
  }
  // The checker's own words, without the advice it adds after a semicolon.
  const g = m.split(";")[0]!.trim().replace(/\.$/, "");
  return g.charAt(0).toUpperCase() + g.slice(1);
}

/** A finding's datasets, a page at a time: a big catalog can list hundreds under one kind of finding. */
function PagedRows({ label, items }: { label: string; items: RowListItem[] }) {
  const page = usePaged(items, 20, `${label}: pages`);
  return (
    <>
      <RowList label={label} items={page.items} />
      {page.pagination}
    </>
  );
}

interface FindingGroup {
  severity: HealthFinding["severity"];
  title: string;
  /** The checker's advice, the one most of the group shares. */
  fix?: string;
  findings: HealthFinding[];
}

/** Findings grouped by rule and message, worst first, then the biggest groups. */
function groupFindings(findings: HealthFinding[], t: Translate): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const f of findings) {
    const key = `${f.rule ?? ""}|${f.severity}|${general(f.message)}`;
    const g = groups.get(key) ?? { severity: f.severity, title: groupTitle(f, t), findings: [] };
    g.findings.push(f);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    const fixes = new Map<string, number>();
    for (const f of g.findings) if (f.fix) fixes.set(f.fix, (fixes.get(f.fix) ?? 0) + 1);
    g.fix = [...fixes].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  return [...groups.values()].sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity] || b.findings.length - a.findings.length);
}

export interface CatalogPanelProps {
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * Organization > Status (needs "portal:configure"): what the organization holds (the adapter's usage), and one health
 * card: the catalog's grade with the last Portolan check's findings under the area each counts against, Check now
 * (catalogHealth and checkCatalog), and Save drawn thumbnails (updateItemThumbnail). Each part shows only when the
 * adapter offers it.
 */
export function CatalogPanel({ headingLevel = 2, className }: CatalogPanelProps): ReactElement | null {
  const t = useT();
  const { adapter, can } = usePortal();
  const portolan = useOptionalPortolan();
  const usage = usePortalQuery((a) => (a.usage ? a.usage() : Promise.resolve(null)), []);
  const health = usePortalQuery((a) => (a.catalogHealth ? a.catalogHealth() : Promise.resolve(null)), []);
  const settings = usePortalQuery((a) => (a.getSettings ? a.getSettings() : Promise.resolve(null)), []);
  const running = health.data?.state === "running";
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(health.reload, 4000);
    return () => clearTimeout(t);
  }, [running, health.reload, health.data]);
  if (!can("portal:configure") || (!adapter.usage && !adapter.catalogHealth)) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const u = usage.data;
  // The same five tiles while the figures are on their way, each with a placeholder, so the section under them stays put
  // (on a phone the strip is three rows tall, and a short grey block in its place pushed Health down when it filled).
  const usagePending = usage.loading && !u;
  const stats: [string, string | ReactElement | undefined][] = [
    [t("catalog.datasets"), u?.datasets?.toLocaleString(t.locale)],
    [t("portal.site.maps"), u?.maps?.toLocaleString(t.locale)],
    [t("portal.organization.members"), u?.members?.toLocaleString(t.locale)],
    [t("app.groups"), u?.groups?.toLocaleString(t.locale)],
    [t("portal.catalogPanel.storage"), u ? formatBytes(u.storageBytes) : undefined],
  ];
  const title = (id?: string) => (id ? (portolan?.getCollection(id)?.title ?? id) : t("site.catalog"));
  const findings = [...(health.data?.findings ?? [])].sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity]);
  // Kinds of finding an administrator accepted for this catalog: listed apart, out of the counts.
  const accepted = settings.data?.acceptedFindings ?? [];
  const canAccept = !!adapter.getSettings && !!adapter.setSettings && !!settings.data;
  const setAccepted = async (rules: string[]) => {
    await adapter.setSettings!({ ...settings.data, acceptedFindings: rules.length ? rules : undefined });
    settings.reload();
  };
  const open = findings.filter((f) => !f.rule || !accepted.includes(f.rule));
  const counts = (["error", "warning", "info"] as HealthFinding["severity"][])
    .map((s) => [s, open.filter((f) => f.severity === s).length] as const)
    .filter(([, n]) => n);
  // One row per dataset, naming the files or the host a finding is about.
  const datasetRows = (g: FindingGroup) => {
    const byDataset = new Map<string, string[]>();
    for (const f of g.findings) {
      const id = f.dataset ?? "";
      const what = /^(?:asset|host) '([^']*)'/.exec(f.message)?.[1];
      const list = byDataset.get(id) ?? [];
      if (what && !list.includes(what)) list.push(what);
      byDataset.set(id, list);
    }
    return [...byDataset].map(([id, what]) => ({ id: id || "catalog", title: title(id || undefined), meta: what.join(", ") || undefined }));
  };
  const preview = (names: string[]) =>
    names.length > 2 ? t("portal.catalogPanel.andMore", { names: names.slice(0, 2).join(", "), n: names.length - 2 }) : names.join(", ");
  // Each kind of finding as a section to open: what to do, the rule, the datasets, and Accept.
  const findingSections = (groups: FindingGroup[]): FormSection[] =>
    groups.map((g, i) => {
      const rows = datasetRows(g);
      const rule = g.findings[0]?.rule;
      return {
        // The id lands in element ids: the group's key has spaces and quotes, its place doesn't.
        id: `group-${i}`,
        icon: ICONS(t)[g.severity],
        title: g.title,
        preview: preview(rows.map((r) => r.title)),
        children: (
          <>
            {g.fix ? <p className="rgl-health__fix">{g.fix}</p> : null}
            {g.findings[0]?.requirement ? (
              <p className="rgl-health__rule rgl-muted">
                {t("portal.grade.rule", { requirement: g.findings[0].requirement })}
                {rule ? ` (${rule})` : ""}
              </p>
            ) : null}
            <PagedRows label={g.title} items={rows} />
            {canAccept && rule ? (
              <div className="rgl-health__accept">
                <ActionButton
                  busyLabel={t("portal.catalogPanel.accepting")}
                  errorLabel={t("portal.catalogPanel.couldntAccept")}
                  onClick={() => setAccepted([...accepted, rule])}
                >
                  {t("portal.catalogPanel.accept")}
                </ActionButton>
              </div>
            ) : null}
          </>
        ),
      };
    });
  const groups = groupFindings(open, t);
  const byArea: Partial<Record<GradeArea, FormSection[]>> = {};
  findingSections(groups).forEach((section, i) => (byArea[findingArea(groups[i]!.findings[0]?.rule)] ??= []).push(section));
  const summary = counts
    .map(([s, n]) => t(s === "error" ? "portal.catalogPanel.errors" : s === "warning" ? "portal.catalogPanel.warnings" : "portal.catalogPanel.notes", { n }))
    .join(", ");
  // Draws the missing thumbnails the way the cards do, and saves each into the catalog as the dataset's own picture.
  const saveThumbnails = async (ids: string[]) => {
    if (!portolan || !adapter.updateItemThumbnail) return;
    let saved = 0;
    for (const id of ids) {
      const c = portolan.getCollection(id);
      const url = c ? await autoThumbnail(c, { getCollection: portolan.getCollection, getItems: portolan.getItems }) : null;
      const m = url ? /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(url) : null;
      if (!m) continue;
      await adapter.updateItemThumbnail(id, { contentType: m[1] as ThumbnailUpload["contentType"], data: m[2]! });
      saved += 1;
    }
    if (!saved) throw new Error(t("portal.catalogPanel.nothingToDraw"));
    await portolan.refreshCatalog();
  };
  const graded = !!portolan?.catalog && !!health.data && !running;
  const grade = graded ? gradeCatalog(portolan!.catalog!, health.data!.checked ? open : null) : null;
  const noThumb = grade?.areas.flatMap((a) => a.notes).find((n) => n.note === "thumbnailMissing")?.datasets ?? [];
  return (
    <div className={["rgl-catalogpanel", className].filter(Boolean).join(" ")}>
      {adapter.usage ? (
        <section className="rgl-catalogpanel__section" aria-labelledby="rgl-usage-h">
          <div className="rgl-orgmembers__head">
            <H id="rgl-usage-h" className="rgl-orgmembers__title">
              {t("portal.catalogPanel.usage")}
            </H>
            {u?.billingHref ? (
              <ButtonLink href={safeHref(u.billingHref)} external>
                {t("portal.catalogPanel.billing")}
              </ButtonLink>
            ) : null}
          </div>
          {usage.error ? <Notice kind="error">{usage.error}</Notice> : null}
          <dl className="rgl-statstrip" aria-busy={usagePending || undefined}>
            {stats.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{usagePending ? <Skeleton inline width="2.5em" /> : (v ?? "–")}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {adapter.catalogHealth ? (
        <section className="rgl-catalogpanel__section" aria-labelledby="rgl-health-h">
          <div className="rgl-orgmembers__head">
            <span className="rgl-catalogpanel__heading">
              <H id="rgl-health-h" className="rgl-orgmembers__title">
                {t("portal.catalogPanel.health")}
              </H>
              {/* A placeholder for "Checked ..." while it is on its way: on a narrow phone it wraps the row, and the button
                  under it stays where it is when the words land. */}
              <span className="rgl-muted">{health.loading && !health.data ? <Skeleton inline width="6em" /> : checkedLabel(health.data ?? undefined, t)}</span>
            </span>
            {adapter.checkCatalog ? (
              <ActionButton
                icon={<RefreshCw size={16} aria-hidden="true" />}
                disabled={running}
                busyLabel={t("portal.catalogPanel.starting")}
                successLabel={t("portal.catalogPanel.started")}
                errorLabel={t("portal.catalogPanel.couldntStart")}
                onClick={async () => {
                  // A new check asks again about every kind of finding: what was accepted comes back to accept or fix.
                  if (canAccept && accepted.length) await setAccepted([]);
                  await adapter.checkCatalog!();
                  health.reload();
                }}
              >
                {running ? t("portal.catalogPanel.checking2") : t("portal.catalogPanel.checkNow")}
              </ActionButton>
            ) : null}
          </div>
          {health.error ? <Notice kind="error">{health.error}</Notice> : null}
          {grade ? (
            <CatalogGradeCard
              grade={grade}
              titleOf={(id) => title(id || undefined)}
              headingLevel={headingLevel === 2 ? 3 : 4}
              findings={byArea}
              summary={health.data?.checked ? summary || t("portal.catalogPanel.noProblemsFound") : null}
              fixes={
                adapter.updateItemThumbnail && noThumb.length
                  ? {
                      thumbnailMissing: (
                        <ActionButton
                          busyLabel={t("portal.catalogPanel.drawing")}
                          successLabel={t("portal.catalogPanel.saved")}
                          errorLabel={t("portal.catalogPanel.couldntSave")}
                          onClick={() => saveThumbnails(noThumb)}
                        >
                          {t("portal.catalogPanel.saveThumbnails")}
                        </ActionButton>
                      ),
                    }
                  : undefined
              }
            />
          ) : null}
          {health.data?.state === "failed" && health.data.error ? <Notice kind="error">{health.data.error}</Notice> : null}
          {health.loading && !health.data ? (
            <Skeleton shape="rect" height="10rem" />
          ) : grade ? null : open.length ? (
            <>
              <p className="rgl-health__summary">{summary}</p>
              <FormSections className="rgl-health" headingLevel={headingLevel === 2 ? 3 : 4} sections={findingSections(groups)} />
            </>
          ) : health.data?.state === "failed" && !health.data.checked ? null : health.data?.checked ? (
            <EmptyState icon={<CheckCircle2 size={20} />} heading={t("portal.catalogPanel.noProblemsFound")} headingLevel={3} compact>
              {null}
            </EmptyState>
          ) : (
            <EmptyState icon={<Info size={20} />} heading={t("portal.catalogPanel.notCheckedYet")} headingLevel={3} compact>
              {null}
            </EmptyState>
          )}
        </section>
      ) : null}
    </div>
  );
}
