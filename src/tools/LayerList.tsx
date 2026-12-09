import { ArrowDown, ArrowUp, Eye, EyeOff, X } from "lucide-react";
import { useId, useState } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Switch } from "../ui/Switch";

export interface LayerListProps {
  /** Show the opacity slider for each layer. Default true. */
  opacity?: boolean;
  /** Show a remove button for each layer. Default true. Ignored with `choices`, which use a switch instead. */
  removable?: boolean;
  /**
   * Collection ids people can switch on and off here, for apps without a catalog browser. Layers on the map come
   * first (top first, reorderable), then the rest of the choices, switched off. Each row gets a switch.
   */
  choices?: string[];
  className?: string;
}

function LayerRow({
  id,
  index,
  count,
  showOpacity,
  removable,
  toggle,
}: {
  id: string;
  index: number;
  count: number;
  showOpacity: boolean;
  removable: boolean;
  toggle: boolean;
}) {
  const { getCollection, opacity, setOpacity, moveVisible, setVisible, problems } = usePortolan();
  const collection = getCollection(id);
  const sliderId = useId();
  const [hidden, setHidden] = useState(false);
  const [lastOpacity, setLastOpacity] = useState(1);
  const title = collection?.title ?? id;
  const value = opacity[id] ?? 1;

  return (
    <li className="rgl-layerrow">
      <div className="rgl-layerrow__head">
        <span className="rgl-layerrow__title">{title}</span>
        <div className="rgl-layerrow__buttons">
          {toggle ? null : (
            <button
              type="button"
              className="rgl-icon-button"
              aria-label={hidden ? `Show ${title}` : `Hide ${title}`}
              aria-pressed={hidden}
              onClick={() => {
                if (hidden) setOpacity(id, lastOpacity || 1);
                else {
                  setLastOpacity(value);
                  setOpacity(id, 0);
                }
                setHidden(!hidden);
              }}
            >
              {hidden ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          )}
          <button type="button" className="rgl-icon-button" aria-label={`Move ${title} up`} disabled={index === 0} onClick={() => moveVisible(id, 1)}>
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rgl-icon-button"
            aria-label={`Move ${title} down`}
            disabled={index === count - 1}
            onClick={() => moveVisible(id, -1)}
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          {toggle ? <Switch checked onChange={(v) => setVisible(id, v)} aria-label={`Show ${title} on the map`} /> : null}
          {removable && !toggle ? (
            <button type="button" className="rgl-icon-button" aria-label={`Remove ${title} from the map`} onClick={() => setVisible(id, false)}>
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      {problems[id] ? <p className="rgl-collection__note">{problems[id]}</p> : null}
      {showOpacity && !hidden ? (
        <div className="rgl-layerrow__opacity">
          <label htmlFor={sliderId}>Opacity</label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(value * 100)}
            aria-valuetext={`${Math.round(value * 100)}%`}
            onChange={(e) => setOpacity(id, Number(e.target.value) / 100)}
          />
          <span className="rgl-muted">{Math.round(value * 100)}%</span>
        </div>
      ) : null}
    </li>
  );
}

function OffRow({ id }: { id: string }) {
  const { getCollection, setVisible } = usePortolan();
  const title = getCollection(id)?.title ?? id;
  return (
    <li className="rgl-layerrow" data-off="">
      <div className="rgl-layerrow__head">
        <span className="rgl-layerrow__title">{title}</span>
        <Switch checked={false} onChange={(v) => setVisible(id, v)} aria-label={`Show ${title} on the map`} />
      </div>
    </li>
  );
}

/** The layers on the map, top first: hide, reorder, change opacity, remove; with `choices`, also switch layers on. */
export function LayerList({ opacity = true, removable = true, choices, className }: LayerListProps) {
  const { visible, getCollection } = usePortolan();
  // The provider lists draw order bottom first; people expect the top layer first.
  const topFirst = [...visible].reverse();
  const off = choices ? [...new Set(choices)].filter((id) => !visible.includes(id) && getCollection(id)) : [];
  const toggle = choices !== undefined;
  return (
    <div className={["rgl-panel rgl-layerlist", className].filter(Boolean).join(" ")}>
      {topFirst.length === 0 && off.length === 0 ? (
        <p className="rgl-muted">No layers on the map yet.</p>
      ) : (
        <ol className="rgl-layerlist__list">
          {topFirst.map((id, i) => (
            <LayerRow key={id} id={id} index={i} count={topFirst.length} showOpacity={opacity} removable={removable} toggle={toggle} />
          ))}
          {off.map((id) => (
            <OffRow key={id} id={id} />
          ))}
        </ol>
      )}
    </div>
  );
}
