// The map viewer's way to put data on a map: a Layers panel that starts with the map's own layers (none, for a new map)
// and an "Add data" button that opens a picker: search the catalog, or add a STAC collection by its URL.
import { Check, Layers as LayersIcon, Plus } from "lucide-react";
import { useMemo, useState, type ReactElement } from "react";
import { datasetFacts, discover, isListed } from "../catalog/discovery";
import { zoomToBBox } from "../catalog/geo";
import { renderPath } from "../catalog/render";
import type { PortolanCollection } from "../catalog/types";
import { isWebMap } from "../catalog/webmap";
import { usePortolan } from "../context/PortolanContext";
import { LayerList } from "../tools/LayerList";
import { ActionButton } from "../ui/ActionButton";
import { CapIcon } from "../ui/CapIcon";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { Dialog } from "../ui/Dialog";
import { SearchBox } from "../ui/SearchBox";
import { SegmentedControl } from "../ui/SegmentedControl";
import { EmptyState } from "../ui/Skeleton";
import { TextField } from "../ui/TextField";
import { useWebMapSession } from "./session";

/** Datasets that can go on a map: listed, drawable, not web maps themselves. */
function addable(collections: PortolanCollection[], getCollection: (id: string) => PortolanCollection | undefined): PortolanCollection[] {
  return collections.filter((c) => isListed(c) && !isWebMap(c) && renderPath(c, getCollection).kind !== "none");
}

function Row({ c, added, onAdd }: { c: PortolanCollection; added: boolean; onAdd: () => void }) {
  const f = datasetFacts(c);
  const meta = [f.kind, f.providers[0]].filter(Boolean).join(" · ");
  return (
    <li className="rgl-adddata__row">
      <CollectionThumbnail className="rgl-adddata__thumb" collection={c} loading="lazy" />
      <span className="rgl-adddata__text">
        <span className="rgl-adddata__title">{c.title}</span>
        {meta ? <span className="rgl-adddata__meta">{meta}</span> : null}
      </span>
      {added ? (
        <span className="rgl-adddata__added">
          <CapIcon>
            <Check size={16} aria-hidden="true" />
          </CapIcon>
          <span className="rgl-trim">Added</span>
        </span>
      ) : (
        <button type="button" className="rgl-button" onClick={onAdd} aria-label={`Add ${c.title}`}>
          <CapIcon>
            <Plus size={16} aria-hidden="true" />
          </CapIcon>
          <span className="rgl-trim">Add</span>
        </button>
      )}
    </li>
  );
}

export interface AddDataDialogProps {
  open: boolean;
  onClose: () => void;
  /** Offer "From a URL" (a STAC collection or catalog). Default true. */
  fromUrl?: boolean;
}

/** Pick data for the map: search the catalog, or add a STAC collection by URL. Added layers go on the map at once. */
export function AddDataDialog({ open, onClose, fromUrl = true }: AddDataDialogProps): ReactElement {
  const { collections, getCollection, visible, setVisible, map, addFromUrl } = usePortolan();
  const session = useWebMapSession();
  const [tab, setTab] = useState<"catalog" | "url">("catalog");
  const [query, setQuery] = useState("");
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [fromAddress, setFromAddress] = useState<PortolanCollection[]>([]);
  const [reading, setReading] = useState(false);
  const inMap = new Set(session?.layers ?? visible);
  const all = useMemo(() => addable(collections, getCollection), [collections, getCollection]);
  const hits = useMemo(() => (query.trim() ? discover(all, { query }) : [...all].sort((a, b) => a.title.localeCompare(b.title))), [all, query]);

  const add = (c: PortolanCollection) => {
    const first = inMap.size === 0;
    setVisible(c.id, true);
    // The first layer of an empty map brings the map to it.
    if (first && c.bbox) zoomToBBox(map, c.bbox, { padding: 40 });
  };
  // The field shows what went wrong, so the button only shows that it is reading and keeps its label.
  const loadUrl = async () => {
    if (reading) return;
    setUrlError(null);
    setReading(true);
    try {
      const found = await addFromUrl(url);
      setFromAddress(found);
      if (found.length === 1) add(found[0]!);
    } catch (e) {
      setUrlError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} heading="Add data" size="lg" className="rgl-adddata">
      {fromUrl ? (
        <SegmentedControl
          label="Add from"
          hideLabel
          value={tab}
          onChange={setTab}
          options={[
            { value: "catalog", label: "Catalog" },
            { value: "url", label: "URL" },
          ]}
        />
      ) : null}
      {tab === "catalog" ? (
        <div className="rgl-adddata__pane">
          <SearchBox label="Search the catalog" placeholder={`Search ${all.length} datasets`} value={query} onChange={setQuery} />
          {hits.length ? (
            <ul className="rgl-plain-list rgl-adddata__list" aria-label="Datasets">
              {hits.map((c) => (
                <Row key={c.id} c={c} added={inMap.has(c.id)} onAdd={() => add(c)} />
              ))}
            </ul>
          ) : (
            <p className="rgl-muted">{query.trim() ? <>No datasets match &ldquo;{query}&rdquo;.</> : "The catalog has no datasets to map yet."}</p>
          )}
        </div>
      ) : (
        <div className="rgl-adddata__pane">
          <form
            className="rgl-adddata__urlform"
            onSubmit={(e) => {
              e.preventDefault();
              void loadUrl();
            }}
          >
            <TextField
              label="URL"
              value={url}
              onChange={setUrl}
              type="url"
              inputMode="url"
              placeholder="https://example.org/stac/roads/collection.json"
              hint="A STAC collection.json, or a catalog.json to pick from. The server must allow this site to read it."
              status={urlError ? "invalid" : undefined}
              message={urlError ?? undefined}
            />
            <ActionButton kind="primary" type="submit" status={reading ? "busy" : "idle"} disabled={!url.trim()} busyLabel="Reading">
              Add
            </ActionButton>
          </form>
          {fromAddress.length > 1 ? (
            <ul className="rgl-plain-list rgl-adddata__list" aria-label="Collections at that address">
              {fromAddress.map((c) => (
                <Row key={c.id} c={c} added={inMap.has(c.id)} onAdd={() => add(c)} />
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

/**
 * The map viewer's Layers panel: "Add data" first, then the map's layers (switch, reorder, rename, restyle, remove).
 * A new map starts empty.
 */
export function MapLayersPanel({ fromUrl = true }: { fromUrl?: boolean }): ReactElement {
  const session = useWebMapSession();
  const [adding, setAdding] = useState(false);
  const empty = !session || session.layers.length === 0;
  const addButton = (
    <button type="button" className="rgl-button rgl-button--primary rgl-maplayers__add" onClick={() => setAdding(true)}>
      <CapIcon>
        <Plus size={16} aria-hidden="true" />
      </CapIcon>
      <span className="rgl-trim">Add data</span>
    </button>
  );
  if (session?.status === "loading") {
    return (
      <p className="rgl-muted" role="status">
        Opening the map&hellip;
      </p>
    );
  }
  return (
    <div className="rgl-maplayers">
      {empty ? (
        <EmptyState compact icon={<LayersIcon size={22} aria-hidden="true" />} heading="No layers yet" headingLevel={3} action={addButton}>
          Add data from the catalog or a URL to start this map.
        </EmptyState>
      ) : (
        <>
          {addButton}
          <LayerList choices={session.layers} onRemove={session.remove} />
        </>
      )}
      <AddDataDialog open={adding} onClose={() => setAdding(false)} fromUrl={fromUrl} />
    </div>
  );
}
