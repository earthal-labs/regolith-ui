import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactElement } from "react";

export interface PaginationProps {
  /** The page shown, from 0. */
  page: number;
  /** How many pages there are. Nothing is drawn for one page or none. */
  pages: number;
  onPage: (page: number) => void;
  /** What the pages hold, for the control's name: "Dataset pages". */
  label?: string;
  className?: string;
}

/** Page numbers to show: always the first and last, the current one and its neighbours, and gaps as null. */
export function pageList(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i);
  const keep = new Set([0, pages - 1, page - 1, page, page + 1].filter((p) => p >= 0 && p < pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1]! > 1) out.push(null);
    out.push(p);
  });
  return out;
}

/** Previous, the page numbers and Next, centred under a list of results. */
export function Pagination({ page, pages, onPage, label = "Pages", className }: PaginationProps): ReactElement | null {
  if (pages <= 1) return null;
  return (
    <nav className={["rgl-pagination", className].filter(Boolean).join(" ")} aria-label={label}>
      <button type="button" className="rgl-icon-button rgl-pagination__step" aria-label="Previous page" onClick={() => onPage(page - 1)} disabled={page <= 0}>
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <ul className="rgl-pagination__pages">
        {pageList(page, pages).map((p, i) =>
          p === null ? (
            <li key={`gap${i}`} className="rgl-pagination__gap" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                className="rgl-pagination__page"
                aria-current={p === page ? "page" : undefined}
                aria-label={`Page ${p + 1}`}
                onClick={() => onPage(p)}
              >
                <span className="rgl-trim">{p + 1}</span>
              </button>
            </li>
          ),
        )}
      </ul>
      <button
        type="button"
        className="rgl-icon-button rgl-pagination__step"
        aria-label="Next page"
        onClick={() => onPage(page + 1)}
        disabled={page >= pages - 1}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );
}
