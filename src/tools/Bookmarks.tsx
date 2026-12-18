import { PanelBox } from "../layout/Panel";
import { TextField } from "../ui/TextField";
import { BookmarkPlus, Bookmark as BookmarkIcon, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { BBox } from "../catalog/types";
import { zoomToBBox } from "../catalog/geo";
import { usePortolan } from "../context/PortolanContext";
import { EmptyState } from "../ui/Skeleton";
import { Button, IconButton } from "../ui/Button";
import { useT } from "../i18n/I18n";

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
  /** Extra class names on the outer element, for your own styles. */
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
  const t = useT();
  const [saved, setSaved] = useState<Bookmark[]>(() => load(storageKey));
  const [name, setName] = useState("");
  // Saving a view is an action: a button first, then the name field once it is pressed.
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (storageKey && typeof localStorage !== "undefined") localStorage.setItem(storageKey, JSON.stringify(saved));
  }, [saved, storageKey]);

  const go = (b: Bookmark) => zoomToBBox(map, b.bbox, { padding: 16, maxZoom: 22 });

  const all = [...bookmarks.map((b) => ({ ...b, fixed: true })), ...saved.map((b) => ({ ...b, fixed: false }))];
  const addButton =
    allowAdd && !adding ? (
      <Button className="rgl-bookmarks__new" onClick={() => setAdding(true)} disabled={!viewBBox} icon={<BookmarkPlus size={16} aria-hidden="true" />}>
        {t("bookmarks.add")}
      </Button>
    ) : null;
  const close = () => {
    setAdding(false);
    setName("");
  };
  return (
    <PanelBox className={["rgl-bookmarks", className].filter(Boolean).join(" ")}>
      {all.length === 0 && !adding ? (
        <EmptyState compact icon={<BookmarkIcon size={22} />} heading={t("bookmarks.none")} headingLevel={3} action={addButton} />
      ) : null}
      {all.length ? (
        <ul className="rgl-bookmarks__list">
          {all.map((b, i) => (
            <li key={`${b.name}-${i}`}>
              <Button variant="quiet" className="rgl-bookmarks__go" onClick={() => go(b)} disabled={!map} icon={<BookmarkIcon size={16} aria-hidden="true" />}>
                {b.name}
              </Button>
              {!b.fixed ? (
                <IconButton
                  label={t("ui.deleteName", { name: b.name })}
                  icon={<Trash2 size={16} aria-hidden="true" />}
                  onClick={() => setSaved((s) => s.filter((x) => x !== saved[i - bookmarks.length]))}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {all.length ? addButton : null}
      {allowAdd && adding ? (
        <form
          className="rgl-bookmarks__add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!viewBBox || !name.trim()) return;
            setSaved((s) => [...s, { name: name.trim(), bbox: viewBBox }]);
            close();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
          }}
        >
          <TextField size="sm" label={t("bookmarks.name")} value={name} onChange={setName} autoFocus />
          <div className="rgl-bookmarks__formactions">
            <Button onClick={close}>{t("ui.cancel")}</Button>
            <Button variant="primary" type="submit" disabled={!viewBBox || !name.trim()}>
              {t("form.save")}
            </Button>
          </div>
        </form>
      ) : null}
    </PanelBox>
  );
}
