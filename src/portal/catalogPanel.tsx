import { AlertTriangle, CheckCircle2, Info, RefreshCw, XCircle } from "lucide-react";
import { useEffect, type ReactElement } from "react";
import { formatBytes } from "../catalog/render";
import { useOptionalPortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
import { FormSections } from "../ui/FormSections";
import { RowList } from "../ui/RowList";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { HealthFinding, HealthReport } from "./types";

const SEVERITY = { error: 0, warning: 1, info: 2 } as const;
const ICONS = {
  error: <XCircle size={18} className="rgl-health__icon rgl-health__icon--error" aria-label="Error" />,
  warning: <AlertTriangle size={18} className="rgl-health__icon rgl-health__icon--warning" aria-label="Warning" />,
  info: <Info size={18} className="rgl-health__icon rgl-health__icon--info" aria-label="Note" />,
};

function checkedLabel(report: HealthReport | undefined): string {
  if (!report) return "";
  if (report.state === "running") return "Checking…";
  if (!report.checked) return report.state === "failed" ? "" : "Never checked";
  const d = new Date(report.checked);
  return `Checked ${d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
}

/** A finding's message with its specifics ('blockgroups', a host name) taken out, so like findings group together. */
const general = (message: string) => message.replace(/'[^']*'/g, "'…'");

/** Plain names for the findings a catalog most often has; anything else keeps the checker's own words. */
function groupTitle(f: HealthFinding): string {
  const m = f.message;
  switch (f.rule) {
    case "PTL-LIV-001":
      return "Host doesn't offer range reads";
    case "PTL-PRV-001":
      return "No providers";
    case "PTL-VIZ-001":
      return "No thumbnail";
    case "PTL-AST-010":
      return m.endsWith("description") ? "Files without a description" : "Files without a title";
    case "PTL-FIL-005":
      return m.includes("provenance") ? "README doesn't give the source" : "README doesn't give the licence";
    case "PTL-PRO-001":
      return "No link back to the original source";
    case "PTL-PRO-002":
      return "No link to the source's own catalog";
    case "PTL-PRO-003":
      return "No last-updated date";
    case "PTL-CAT-001":
      return "Long flat list of items";
  }
  // The checker's own words, without the advice it adds after a semicolon.
  const g = m.split(";")[0]!.trim().replace(/\.$/, "");
  return g.charAt(0).toUpperCase() + g.slice(1);
}

interface FindingGroup {
  severity: HealthFinding["severity"];
  title: string;
  /** The checker's advice, the one most of the group shares. */
  fix?: string;
  findings: HealthFinding[];
}

/** Findings grouped by rule and message, worst first, then the biggest groups. */
function groupFindings(findings: HealthFinding[]): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const f of findings) {
    const key = `${f.rule ?? ""}|${f.severity}|${general(f.message)}`;
    const g = groups.get(key) ?? { severity: f.severity, title: groupTitle(f), findings: [] };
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
  headingLevel?: 2 | 3;
  className?: string;
}

/**
 * Organization > Catalog (needs "portal:configure"): what the organization holds (the adapter's usage) and the last
 * Portolan check of the catalog, with Check now (catalogHealth and checkCatalog). Each part shows only when the
 * adapter offers it.
 */
export function CatalogPanel({ headingLevel = 2, className }: CatalogPanelProps): ReactElement | null {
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
  const stats: [string, string | ReactElement | undefined][] = u
    ? [
        ["Datasets", u.datasets?.toLocaleString()],
        ["Maps", u.maps?.toLocaleString()],
        ["Members", u.members?.toLocaleString()],
        ["Groups", u.groups?.toLocaleString()],
        ["Storage", formatBytes(u.storageBytes)],
      ]
    : [];
  const title = (id?: string) => (id ? (portolan?.getCollection(id)?.title ?? id) : "Catalog");
  const findings = [...(health.data?.findings ?? [])].sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity]);
  // Kinds of finding an administrator accepted for this catalog: listed apart, out of the counts.
  const accepted = settings.data?.acceptedFindings ?? [];
  const canAccept = !!adapter.getSettings && !!adapter.setSettings && !!settings.data;
  const setAccepted = async (rules: string[]) => {
    await adapter.setSettings!({ ...settings.data, acceptedFindings: rules.length ? rules : undefined });
    settings.reload();
  };
  const open = findings.filter((f) => !f.rule || !accepted.includes(f.rule));
  const acceptedGroups = groupFindings(findings.filter((f) => f.rule && accepted.includes(f.rule)));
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
  const preview = (names: string[]) => (names.length > 2 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", "));
  return (
    <div className={["rgl-catalogpanel", className].filter(Boolean).join(" ")}>
      {adapter.usage ? (
        <section className="rgl-catalogpanel__section" aria-labelledby="rgl-usage-h">
          <div className="rgl-orgmembers__head">
            <H id="rgl-usage-h" className="rgl-orgmembers__title">
              Usage
            </H>
            {u?.billingHref ? (
              <a className="rgl-button" href={u.billingHref} target="_blank" rel="noreferrer">
                <span className="rgl-trim">Billing</span>
              </a>
            ) : null}
          </div>
          {usage.error ? <Notice kind="error">{usage.error}</Notice> : null}
          {usage.loading && !u ? (
            <Skeleton shape="rect" height="4.75rem" />
          ) : (
            <dl className="rgl-statstrip">
              {stats.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v ?? "–"}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ) : null}
      {adapter.catalogHealth ? (
        <section className="rgl-catalogpanel__section" aria-labelledby="rgl-health-h">
          <div className="rgl-orgmembers__head">
            <span className="rgl-catalogpanel__heading">
              <H id="rgl-health-h" className="rgl-orgmembers__title">
                Health
              </H>
              <span className="rgl-muted">{checkedLabel(health.data ?? undefined)}</span>
            </span>
            {adapter.checkCatalog ? (
              <ActionButton
                icon={<RefreshCw size={16} aria-hidden="true" />}
                disabled={running}
                busyLabel="Starting"
                successLabel="Started"
                errorLabel="Couldn't start"
                onClick={async () => {
                  await adapter.checkCatalog!();
                  health.reload();
                }}
              >
                {running ? "Checking" : "Check now"}
              </ActionButton>
            ) : null}
          </div>
          {health.error ? <Notice kind="error">{health.error}</Notice> : null}
          {health.data?.state === "failed" && health.data.error ? <Notice kind="error">{health.data.error}</Notice> : null}
          {health.loading && !health.data ? (
            <Skeleton shape="rect" height="10rem" />
          ) : findings.length ? (
            <>
              {open.length ? (
                <p className="rgl-health__summary">
                  {counts
                    .map(
                      ([s, n]) =>
                        `${n} ${s === "error" ? (n === 1 ? "error" : "errors") : s === "warning" ? (n === 1 ? "warning" : "warnings") : n === 1 ? "note" : "notes"}`,
                    )
                    .join(", ")}
                </p>
              ) : (
                <EmptyState icon={<CheckCircle2 size={20} />} heading="No problems found" headingLevel={3} compact>
                  {null}
                </EmptyState>
              )}
              <FormSections
                className="rgl-health"
                headingLevel={headingLevel === 2 ? 3 : 4}
                sections={[
                  ...groupFindings(open).map((g, i) => {
                    const rows = datasetRows(g);
                    const rule = g.findings[0]?.rule;
                    return {
                      // The id lands in element ids: the group's key has spaces and quotes, its place doesn't.
                      id: `group-${i}`,
                      icon: ICONS[g.severity],
                      title: g.title,
                      preview: preview(rows.map((r) => r.title)),
                      children: (
                        <>
                          {g.fix ? <p className="rgl-health__fix">{g.fix}</p> : null}
                          <RowList label={g.title} items={rows} />
                          {canAccept && rule ? (
                            <div className="rgl-health__accept">
                              <ActionButton busyLabel="Accepting" errorLabel="Couldn't accept" onClick={() => setAccepted([...accepted, rule])}>
                                Accept
                              </ActionButton>
                            </div>
                          ) : null}
                        </>
                      ),
                    };
                  }),
                  ...(acceptedGroups.length
                    ? [
                        {
                          id: "accepted",
                          icon: <CheckCircle2 size={18} className="rgl-health__icon rgl-health__icon--accepted" aria-label="Accepted" />,
                          title: "Accepted",
                          preview: acceptedGroups.map((g) => g.title).join(", "),
                          children: (
                            <RowList
                              label="Accepted"
                              items={acceptedGroups.map((g, i) => {
                                const rule = g.findings[0]?.rule;
                                return {
                                  id: `accepted-${i}`,
                                  title: g.title,
                                  meta: preview(datasetRows(g).map((r) => r.title)),
                                  action:
                                    canAccept && rule ? (
                                      <ActionButton
                                        busyLabel="Undoing"
                                        errorLabel="Couldn't undo"
                                        onClick={() => setAccepted(accepted.filter((r) => r !== rule))}
                                      >
                                        Undo
                                      </ActionButton>
                                    ) : undefined,
                                };
                              })}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </>
          ) : health.data?.state === "failed" && !health.data.checked ? null : health.data?.checked ? (
            <EmptyState icon={<CheckCircle2 size={20} />} heading="No problems found" headingLevel={3} compact>
              {null}
            </EmptyState>
          ) : (
            <EmptyState icon={<Info size={20} />} heading="Not checked yet" headingLevel={3} compact>
              {null}
            </EmptyState>
          )}
        </section>
      ) : null}
    </div>
  );
}
