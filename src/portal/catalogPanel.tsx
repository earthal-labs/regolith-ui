import { AlertTriangle, CheckCircle2, Info, RefreshCw, XCircle } from "lucide-react";
import { useEffect, type ReactElement } from "react";
import { formatBytes } from "../catalog/render";
import { useOptionalPortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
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
  const counts = (["error", "warning", "info"] as HealthFinding["severity"][])
    .map((s) => [s, findings.filter((f) => f.severity === s).length] as const)
    .filter(([, n]) => n);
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
              <p className="rgl-health__summary">
                {counts
                  .map(
                    ([s, n]) =>
                      `${n} ${s === "error" ? (n === 1 ? "error" : "errors") : s === "warning" ? (n === 1 ? "warning" : "warnings") : n === 1 ? "note" : "notes"}`,
                  )
                  .join(", ")}
              </p>
              <RowList
                label="Findings"
                className="rgl-health"
                items={findings.slice(0, 200).map((f, i) => ({
                  id: `${f.dataset ?? ""}-${f.rule ?? ""}-${i}`,
                  lead: ICONS[f.severity],
                  title: f.message,
                  meta: [title(f.dataset), f.fix].filter(Boolean).join(" · "),
                }))}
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
