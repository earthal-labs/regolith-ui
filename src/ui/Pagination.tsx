import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactElement } from "react";
import { IconButton } from "./Button";
import { useT } from "../i18n/I18n";

export interface PaginationProps {
  /** The page shown, from 0. */
  page: number;
  /** How many pages there are. Nothing is drawn for one page or none. */
  pages: number;
  /** Called with the page chosen, from 0. */
  onPage: (page: number) => void;
  /** What the pages hold, for the control's name: "Dataset pages". */
  label?: string;
  /** Extra class names on the outer element, for your own styles. */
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
export function Pagination({ page, pages, onPage, label: labelGiven, className }: PaginationProps): ReactElement | null {
  const t = useT();
  const label = labelGiven ?? t("page.pages");
  if (pages <= 1) return null;
  return (
    <nav className={["rgl-pagination", className].filter(Boolean).join(" ")} aria-label={label}>
      <IconButton
        label={t("page.previous")}
        icon={<ChevronLeft size={18} aria-hidden="true" className="rgl-mirror" />}
        className="rgl-pagination__step"
        onClick={() => onPage(page - 1)}
        disabled={page <= 0}
      />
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
                aria-label={t("page.number", { page: p + 1 })}
                onClick={() => onPage(p)}
              >
                {/* Written as its name says it ("Page 48,000"), or speech input can't find the button. */}
                <span className="rgl-trim">{(p + 1).toLocaleString(t.locale)}</span>
              </button>
            </li>
          ),
        )}
      </ul>
      <IconButton
        label={t("page.next")}
        icon={<ChevronRight size={18} aria-hidden="true" className="rgl-mirror" />}
        className="rgl-pagination__step"
        onClick={() => onPage(page + 1)}
        disabled={page >= pages - 1}
      />
    </nav>
  );
}

export interface Paged<T> {
  /** The items on the page shown. */
  items: T[];
  /** The page control, or null when everything fits on one page. */
  pagination: ReactElement | null;
  /** The page shown, from 0, and how many there are. */
  page: number;
  pages: number;
}

/**
 * One page of a long list, and its control: members, groups, content, findings. `reset` is anything that changes
 * what the list holds (a search, a filter): when it changes the list goes back to its first page. A page past the end
 * (after items were removed) shows the last page.
 */
export function usePaged<T>(all: readonly T[], size: number, label: string, reset?: unknown): Paged<T> {
  const [state, setState] = useState<{ page: number; reset: unknown }>({ page: 0, reset });
  const wanted = Object.is(state.reset, reset) ? state.page : 0;
  if (!Object.is(state.reset, reset)) setState({ page: 0, reset });
  const pages = Math.max(1, Math.ceil(all.length / Math.max(1, size)));
  const page = Math.min(wanted, pages - 1);
  return {
    items: all.slice(page * size, page * size + size),
    pagination: pages > 1 ? <Pagination page={page} pages={pages} onPage={(p) => setState({ page: p, reset })} label={label} /> : null,
    page,
    pages,
  };
}
