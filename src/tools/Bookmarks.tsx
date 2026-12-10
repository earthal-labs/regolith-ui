import { Bookmark as BookmarkIcon, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { BBox } from "../catalog/types";
import { zoomToBBox } from "../catalog/geo";
import { usePortolan } from "../context/PortolanContext";
import { EmptyState } from "../ui/Skeleton";

export interface Bookmark {
  name: string;
  bbox: BBox;
}

export interface BookmarksProps {
  /** Fixed bookmarks, e.g. a client's service area. */
  bookmarks?: Bookmark[];
  /** Let people save the current view. Default true. */
  allowAdd?: boolean;
  /** Keep saved views in localStorage under this key. Off by default. */
  storageKey?: string;
  className?: string;
}

function load(key?: string): Bookmark[] {
  if (!key || typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as Bookmark[];
  } catch {
    return [];
  }
}

/** Named views to jump to: fixed ones from props, plus views people save. */
export function Bookmarks({ bookmarks = [], allowAdd = true, storageKey, className }: BookmarksProps) {
  const { map, viewBBox } = usePortolan();
  const [saved, setSaved] = useState<Bookmark[]>(() => load(storageKey));
  const [name, setName] = useState("");
  const inputId = useId();

  useEffect(() => {
    if (storageKey && typeof localStorage !== "undefined") localStorage.setItem(storageKey, JSON.stringify(saved));
  }, [saved, storageKey]);

  const go = (b: Bookmark) => zoomToBBox(map, b.bbox, { padding: 16, maxZoom: 22 });

  const all = [...bookmarks.map((b) => ({ ...b, fixed: true })), ...saved.map((b) => ({ ...b, fixed: false }))];
  return (
    <div className={["rgl-panel rgl-bookmarks", className].filter(Boolean).join(" ")}>
      {all.length === 0 ? (
        <EmptyState compact icon={<BookmarkIcon size={22} />} heading="No saved views yet" headingLevel={3}>
          <p>Move the map to a place you come back to, then save it here.</p>
        </EmptyState>
      ) : null}
      <ul className="rgl-bookmarks__list">
        {all.map((b, i) => (
          <li key={`${b.name}-${i}`}>
            <button type="button" className="rgl-bookmarks__go" onClick={() => go(b)} disabled={!map}>
              <BookmarkIcon size={16} aria-hidden="true" />
              {b.name}
            </button>
            {!b.fixed ? (
              <button
                type="button"
                className="rgl-icon-button"
                aria-label={`Delete ${b.name}`}
                onClick={() => setSaved((s) => s.filter((x) => x !== saved[i - bookmarks.length]))}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {allowAdd ? (
        <form
          className="rgl-bookmarks__add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!viewBBox || !name.trim()) return;
            setSaved((s) => [...s, { name: name.trim(), bbox: viewBBox }]);
            setName("");
          }}
        >
          <div className="rgl-field rgl-field--block">
            <label htmlFor={inputId}>Name for the current view</label>
            <input id={inputId} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button type="submit" className="rgl-button" disabled={!viewBBox || !name.trim()}>
            <span className="rgl-trim">Save view</span>
          </button>
        </form>
      ) : null}
    </div>
  );
}
