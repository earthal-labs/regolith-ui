import { History, RotateCcw } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { formatBytes } from "../catalog/render";
import type { PortolanCollection } from "../catalog/types";
import { resolveHref } from "../catalog/url";
import { usePortolan } from "../context/PortolanContext";
import type { ItemVersion } from "../portal/types";
import { Chip } from "../ui/Chip";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { RowList } from "../ui/RowList";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { Button } from "../ui/Button";
import { useI18n } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";

/**
 * A dataset's versions from the `versions.json` Portolan keeps beside its collection.json, newest first. Answers null
 * when the file isn't there or isn't the expected shape.
 */
export function parseVersions(json: unknown): ItemVersion[] | null {
  if (!json || typeof json !== "object") return null;
  const doc = json as { current_version?: unknown; versions?: unknown };
  if (!Array.isArray(doc.versions)) return null;
  const current = typeof doc.current_version === "string" ? doc.current_version : undefined;
  const out: ItemVersion[] = [];
  for (const v of doc.versions as Record<string, unknown>[]) {
    if (!v || typeof v.version !== "string" || typeof v.created !== "string") continue;
    const assets = v.assets && typeof v.assets === "object" ? Object.values(v.assets as Record<string, { size_bytes?: unknown }>) : [];
    const size = assets.reduce((n, a) => n + (typeof a?.size_bytes === "number" ? a.size_bytes : 0), 0);
    out.push({
      version: v.version,
      created: v.created,
      changes: Array.isArray(v.changes) ? v.changes.filter((c): c is string => typeof c === "string") : [],
      ...(size ? { size } : {}),
      ...(typeof v.message === "string" && v.message.trim() ? { message: v.message.trim() } : {}),
      ...(v.breaking === true ? { breaking: true } : {}),
      ...(v.version === current ? { current: true } : {}),
    });
  }
  return out.reverse();
}

/** The versions of a collection, read from the catalog; null while loading or when it keeps none. */
export function useItemVersions(collection: PortolanCollection | undefined): { versions: ItemVersion[] | null; loading: boolean } {
  const { fetch } = usePortolan();
  const url = collection ? resolveHref("versions.json", collection.url) : undefined;
  const [state, setState] = useState<{ key?: unknown; url?: string; versions: ItemVersion[] | null }>({ versions: null });
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => live && setState({ key: collection, url, versions: parseVersions(json) }))
      .catch(() => live && setState({ key: collection, url, versions: null }));
    return () => {
      live = false;
    };
    // The collection object changes when the catalog is read again (after a restore or an upload).
  }, [url, fetch, collection]);
  // While the same dataset is read again, the list it had stays up.
  return { versions: state.url === url ? state.versions : null, loading: !!url && state.key !== collection };
}

/** Plain words for what changed: data, thumbnail, source file, by the files' names. */
export function describeChanges(changes: string[], t: Translate = english, locale = "en"): string {
  const kinds = new Set(
    changes.map((name) => {
      const n = name.toLowerCase();
      if (/\.thumb\.|thumbnail|\.(jpe?g|png|gif|webp)$/.test(n)) return "thumbnail";
      if (/\.(parquet|pmtiles|tiff?|zarr|las|laz|copc)$/.test(n)) return "data";
      if (/\.(json|md|ya?ml)$/.test(n)) return "details";
      return "source";
    }),
  );
  const order = (["data", "source", "details", "thumbnail"] as const).filter((k) => kinds.has(k));
  if (!order.length) return t("history.noChanges");
  const words = order.map((k) => t(`history.${k}`));
  const list = new Intl.ListFormat(locale, { type: "conjunction" }).format(words);
  return list.charAt(0).toLocaleUpperCase(locale) + list.slice(1);
}

function formatWhen(iso: string, locale?: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export interface ItemHistoryProps {
  /** The item's versions, newest first, or null while they load. */
  versions: ItemVersion[] | null;
  /** Show placeholders while the versions load. */
  loading?: boolean;
  /** Restores a version. Without it, the list has no Restore buttons. */
  onRestore?: (version: string) => Promise<void>;
  /** The dataset's title, for the confirmation. */
  title?: string;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4;
}

/** The History tab: every version, newest first, with Restore on the older ones. */
export function ItemHistory({ versions, loading, onRestore, title, headingLevel = 3 }: ItemHistoryProps): ReactElement {
  const { t, locale } = useI18n();
  const [asking, setAsking] = useState<ItemVersion | null>(null);
  if (loading && !versions) return <Skeleton lines={4} />;
  if (!versions?.length)
    return (
      <EmptyState icon={<History size={20} />} heading={t("history.none")} headingLevel={headingLevel} compact>
        {null}
      </EmptyState>
    );
  const first = versions.at(-1)?.version;
  return (
    <>
      <RowList
        label={t("history.versions")}
        className="rgl-history"
        items={versions.map((v) => ({
          id: v.version,
          title: t("history.version", { version: v.version }),
          badge: v.current ? (
            <Chip kind="success" size="sm">
              {t("history.current")}
            </Chip>
          ) : undefined,
          meta: [
            formatWhen(v.created, locale),
            v.message ?? (v.version === first ? t("history.first") : describeChanges(v.changes, t, locale)),
            v.size ? formatBytes(v.size) : "",
          ]
            .filter(Boolean)
            .join(" · "),
          action:
            onRestore && !v.current ? (
              <Button onClick={() => setAsking(v)} icon={<RotateCcw size={14} aria-hidden="true" />}>
                {t("history.restore")}
              </Button>
            ) : undefined,
        }))}
      />
      {onRestore && asking ? (
        <ConfirmDialog
          open
          onClose={() => setAsking(null)}
          heading={t("history.restoreQ", { version: asking.version })}
          confirmLabel={t("history.restore")}
          onConfirm={() => onRestore(asking.version)}
        >
          <p>{t("history.restoreText", { name: title ? `\u201c${title}\u201d` : t("history.theDataset"), when: formatWhen(asking.created, locale) })}</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
