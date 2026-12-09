import { Eye, EyeOff, GripVertical, MoreHorizontal, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Switch } from "../ui/Switch";

export interface LayerListProps {
  /** Offer an opacity slider for each layer (in its ⋯ options). Default true. */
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

interface Drag {
  id: string;
  from: number;
  startY: number;
  dy: number;
  to: number;
}

function LayerRow({
  id,
  index,
  count,
  showOpacity,
  removable,
  toggle,
  drag,
  onHandleDown,
  onHandleMove,
  onHandleUp,
  move,
}: {
  id: string;
  index: number;
  count: number;
  showOpacity: boolean;
  removable: boolean;
  toggle: boolean;
  drag: Drag | null;
  onHandleDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onHandleMove: (e: PointerEvent<HTMLButtonElement>) => void;
  onHandleUp: (e: PointerEvent<HTMLButtonElement>) => void;
  move: (to: number) => void;
}) {
  const { getCollection, opacity, setOpacity, setVisible, problems } = usePortolan();
  const collection = getCollection(id);
  const sliderId = useId();
  const optionsId = useId();
  const [hidden, setHidden] = useState(false);
  const [lastOpacity, setLastOpacity] = useState(1);
  const [open, setOpen] = useState(false);
  const title = collection?.title ?? id;
  const value = opacity[id] ?? 1;
  const dragging = drag?.id === id;
  const dropHere = drag && !dragging && drag.to === index;

  const onHandleKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" && index > 0) move(index - 1);
    else if (e.key === "ArrowDown" && index < count - 1) move(index + 1);
    else return;
    e.preventDefault();
  };

  return (
    <li
      className="rgl-layerrow"
      data-dragging={dragging || undefined}
      data-drop={dropHere ? (drag.to < drag.from ? "before" : "after") : undefined}
      style={dragging ? { transform: `translateY(${drag.dy}px)` } : undefined}
    >
      <div className="rgl-layerrow__head">
        {count > 1 ? (
          <button
            type="button"
            className="rgl-icon-button rgl-layerrow__handle"
            aria-label={`Reorder ${title}: drag, or use the up and down arrow keys`}
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
            onKeyDown={onHandleKey}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
        ) : null}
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
          {showOpacity ? (
            <button
              type="button"
              className="rgl-icon-button"
              aria-label={`Options for ${title}`}
              aria-expanded={open}
              aria-controls={optionsId}
              onClick={() => setOpen(!open)}
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>
          ) : null}
          {toggle ? <Switch checked onChange={(v) => setVisible(id, v)} aria-label={`Show ${title} on the map`} /> : null}
          {removable && !toggle ? (
            <button type="button" className="rgl-icon-button" aria-label={`Remove ${title} from the map`} onClick={() => setVisible(id, false)}>
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      {problems[id] ? <p className="rgl-collection__note">{problems[id]}</p> : null}
      {showOpacity && open ? (
        <div className="rgl-layerrow__opacity" id={optionsId}>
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

/**
 * The layers on the map, top first: drag the handle (or use its arrow keys) to reorder, ⋯ for opacity, hide or remove;
 * with `choices`, also switch layers on and off.
 */
export function LayerList({ opacity = true, removable = true, choices, className }: LayerListProps) {
  const { visible, getCollection, moveVisible } = usePortolan();
  // The provider lists draw order bottom first; people expect the top layer first.
  const topFirst = [...visible].reverse();
  const off = choices ? [...new Set(choices)].filter((id) => !visible.includes(id) && getCollection(id)) : [];
  const toggle = choices !== undefined;
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  // Display index i to j: moving up the list draws the layer higher, which is later in the provider's order.
  const move = (id: string, from: number, to: number) => {
    if (to !== from) moveVisible(id, from - to);
  };

  const targetAt = (y: number): number => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>(":scope > .rgl-layerrow:not([data-off])") ?? [])];
    let to = 0;
    rows.forEach((row, i) => {
      const r = row.getBoundingClientRect();
      if (y > r.top + r.height / 2) to = i;
    });
    return Math.min(to, topFirst.length - 1);
  };

  const handlers = (id: string, index: number) => ({
    onHandleDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDrag({ id, from: index, startY: e.clientY, dy: 0, to: index });
    },
    onHandleMove: (e: PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (d && d.id === id) setDrag({ ...d, dy: e.clientY - d.startY, to: targetAt(e.clientY) });
    },
    onHandleUp: () => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      setDrag(null);
      move(id, d.from, d.to);
    },
    move: (to: number) => move(id, index, to),
  });

  return (
    <div className={["rgl-panel rgl-layerlist", className].filter(Boolean).join(" ")}>
      {topFirst.length === 0 && off.length === 0 ? (
        <p className="rgl-muted">No layers on the map yet.</p>
      ) : (
        <ol className="rgl-layerlist__list" ref={list} data-dragging={drag ? "" : undefined}>
          {topFirst.map((id, i) => (
            <LayerRow
              key={id}
              id={id}
              index={i}
              count={topFirst.length}
              showOpacity={opacity}
              removable={removable}
              toggle={toggle}
              drag={drag}
              {...handlers(id, i)}
            />
          ))}
          {off.map((id) => (
            <OffRow key={id} id={id} />
          ))}
        </ol>
      )}
    </div>
  );
}
