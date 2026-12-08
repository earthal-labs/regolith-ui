import { ExternalLink } from "lucide-react";
import type { ElementType } from "react";
import type { StacLink } from "../catalog/types";
import { formatTime } from "../catalog/time";
import { useCollection } from "../context/PortolanContext";
import { resolveHref } from "../catalog/url";

export interface CollectionInfoProps {
  collectionId: string;
  headingLevel?: 2 | 3 | 4 | 5;
  /** Show the table of columns. Default true. */
  showColumns?: boolean;
  className?: string;
}

interface Provider {
  name: string;
  url?: string;
  roles?: string[];
}

const LINK_LABELS: Record<string, string> = {
  describedby: "Documentation (README)",
  via: "Original source",
  license: "Licence text",
  agents: "Guidance for AI agents",
};

/** A collection's metadata as a readable page: description, licence, providers, extent, columns and links. */
export function CollectionInfo({ collectionId, headingLevel = 3, showColumns = true, className }: CollectionInfoProps) {
  const c = useCollection(collectionId);
  const Heading = `h${headingLevel}` as ElementType;
  const Sub = `h${Math.min(headingLevel + 1, 6)}` as ElementType;
  if (!c) return null;
  const providers = (Array.isArray(c.raw.providers) ? c.raw.providers : []) as Provider[];
  const links = ((Array.isArray(c.raw.links) ? c.raw.links : []) as StacLink[]).filter((l) => LINK_LABELS[l.rel]);
  const [start, end] = c.temporal ?? [null, null];

  return (
    <article className={["rgl-panel rgl-info", className].filter(Boolean).join(" ")}>
      {c.thumbnail ? <img className="rgl-info__thumb" src={c.thumbnail} alt="" /> : null}
      <Heading className="rgl-info__title">{c.title}</Heading>
      {c.description ? <p>{c.description}</p> : null}
      {c.keywords.length ? (
        <ul className="rgl-chips rgl-chips--static" aria-label="Keywords">
          {c.keywords.map((k) => (
            <li key={k} className="rgl-chip">
              {k}
            </li>
          ))}
        </ul>
      ) : null}
      <dl className="rgl-info__facts">
        {c.license ? (
          <>
            <dt>Licence</dt>
            <dd>{c.license}</dd>
          </>
        ) : null}
        {providers.length ? (
          <>
            <dt>Providers</dt>
            <dd>
              <ul className="rgl-plain-list">
                {providers.map((p) => (
                  <li key={p.name}>
                    {p.url ? <a href={p.url}>{p.name}</a> : p.name}
                    {p.roles?.length ? <span className="rgl-muted"> ({p.roles.join(", ")})</span> : null}
                  </li>
                ))}
              </ul>
            </dd>
          </>
        ) : null}
        {start || end ? (
          <>
            <dt>Time</dt>
            <dd>
              {start ? formatTime(start) : "Open"} to {end ? formatTime(end) : "present"}
            </dd>
          </>
        ) : null}
        {c.bbox ? (
          <>
            <dt>Extent</dt>
            <dd>
              {c.bbox.map((n) => n.toFixed(2)).join(", ")} <span className="rgl-muted">(W, S, E, N)</span>
            </dd>
          </>
        ) : null}
        {typeof c.raw["table:row_count"] === "number" ? (
          <>
            <dt>Rows</dt>
            <dd>{(c.raw["table:row_count"] as number).toLocaleString()}</dd>
          </>
        ) : null}
      </dl>
      {showColumns && c.columns.length ? (
        <details className="rgl-info__columns">
          <summary>
            <Sub className="rgl-info__subtitle">Columns ({c.columns.length})</Sub>
          </summary>
          <table className="rgl-table rgl-table--compact">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {c.columns.map((col) => (
                <tr key={col.name}>
                  <th scope="row">
                    <code>{col.name}</code>
                  </th>
                  <td>{col.type}</td>
                  <td>{col.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}
      <ul className="rgl-plain-list rgl-info__links">
        {links.map((l) => (
          <li key={l.href}>
            <a href={resolveHref(l.href, c.url)}>
              {LINK_LABELS[l.rel]}
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </li>
        ))}
        <li>
          <a href={c.url}>
            STAC metadata (JSON)
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </li>
      </ul>
    </article>
  );
}
