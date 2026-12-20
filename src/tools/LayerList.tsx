import { TextField } from "../ui/TextField";
import { Slider } from "../ui/Slider";
import { PanelBox } from "../layout/Panel";
import { Eye, EyeOff, GripVertical, Layers, MoreHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { zoomToBBox } from "../catalog/geo";
import { usePortolan } from "../context/PortolanContext";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { Switch } from "../ui/Switch";
import { Flow } from "../ui/Flow";
import { EmptyState } from "../ui/Skeleton";
import { SymbologyPanel } from "./SymbologyPanel";
import { drawOrderFor, moveTo, reconcileOrder } from "./layerOrder";
import { IconButton } from "../ui/Button";
import { useT } from "../i18n/I18n";

export interface LayerListProps {
  /** Offer Opacity in each layer's ⋯ menu. Default true. */
  opacity?: boolean;
  /** Offer "Remove from map" in each layer's ⋯ menu. Default true. Ignored with `choices`, which use a switch instead. */
  removable?: boolean;
  /** Offer Symbology in each layer's ⋯ menu, which opens the Symbology panel in place. Default true. */
  symbology?: boolean;
  /** Offer Rename in each layer's ⋯ menu. Default true. */
  rename?: boolean;
  /** Let people change the order: the drag handle on each row. Default true. */
  reorder?: boolean;
  /**
   * Collection ids people can switch on and off here, for apps without a catalog browser. Each row gets a switch, and
   * switching a layer on or off keeps its place in the list.
   */
  choices?: string[];
  /**
   * Take a layer out of the list for good, for lists with `choices` such as a web map's layers: adds "Remove from map"
   * to the ⋯ menu beside the switch. Without `choices`, Remove just switches the layer off.
   */
  onRemove?: (id: string) => void;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

interface Drag {
  id: string;
  from: number;
  startY: number;
  dy: number;
  to: number;
  /** Where every row sat when the drag began, so the target doesn't move while the rows slide. */
  mids: number[];
  /** Where the dragged row's top edge was when the drag began. */
  top: number;
  /** How far the other rows slide to open a gap: the dragged row's height. */
  size: number;
  minDy: number;
  maxDy: number;
}

/** How far a row slides while another is dragged: rows between the old and new place make room. */
function shiftOf(drag: Drag | null, index: number): number {
  if (!drag || index === drag.from) return 0;
  if (drag.from < drag.to && index > drag.from && index <= drag.to) return -drag.size;
  if (drag.to < drag.from && index >= drag.to && index < drag.from) return drag.size;
  return 0;
}

interface RowProps {
  id: string;
  on: boolean;
  index: number;
  count: number;
  showOpacity: boolean;
  renamable: boolean;
  sortable: boolean;
  removable: boolean;
  onRemove?: () => void;
  onSymbology?: () => void;
  toggle: boolean;
  drag: Drag | null;
  onSwitch: (on: boolean) => void;
  onHandleDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onHandleMove: (e: PointerEvent<HTMLButtonElement>) => void;
  onHandleUp: (e: PointerEvent<HTMLButtonElement>) => void;
  move: (to: number) => void;
}

function LayerRow({
  id,
  on,
  index,
  count,
  showOpacity,
  renamable,
  sortable,
  removable,
  onRemove,
  onSymbology,
  toggle,
  drag,
  onSwitch,
  onHandleDown,
  onHandleMove,
  onHandleUp,
  move,
}: RowProps) {
  const { getCollection, opacity, setOpacity, setVisible, problems, map, titleOf, setLayerTitle } = usePortolan();
  const t = useT();
  const collection = getCollection(id);
  const [hidden, setHidden] = useState(false);
  const [lastOpacity, setLastOpacity] = useState(1);
  const [showSlider, setShowSlider] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const title = titleOf(id);
  const value = opacity[id] ?? 1;
  const dragging = drag?.id === id;
  const shift = shiftOf(drag, index);
  const bbox = collection?.bbox;

  const onHandleKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" && index > 0) move(index - 1);
    else if (e.key === "ArrowDown" && index < count - 1) move(index + 1);
    else return;
    e.preventDefault();
  };

  const items: MenuItem[] = [
    { label: t("ui.zoomTo"), onSelect: () => zoomToBBox(map, bbox, { padding: 40 }), disabled: !map || !bbox },
    ...(renamable ? [{ label: t("layers.rename"), onSelect: () => setRenaming(true) }] : []),
    ...(onSymbology ? [{ label: t("layers.symbology"), onSelect: onSymbology, disabled: !on }] : []),
    ...(showOpacity ? [{ label: showSlider ? t("layers.hideOpacity") : t("layers.opacity"), onSelect: () => setShowSlider(!showSlider), disabled: !on }] : []),
    ...(removable && (onRemove || !toggle) ? [{ label: t("layers.remove"), onSelect: onRemove ?? (() => setVisible(id, false)) }] : []),
  ];

  return (
    <li
      className="rgl-layerrow"
      data-off={on ? undefined : ""}
      data-dragging={dragging || undefined}
      style={dragging ? { transform: `translateY(${drag.dy}px)` } : shift ? { transform: `translateY(${shift}px)` } : undefined}
    >
      <div className="rgl-layerrow__head">
        {sortable && count > 1 ? (
          <IconButton
            label={t("layers.reorder", { name: title })}
            icon={<GripVertical size={16} aria-hidden="true" />}
            className="rgl-layerrow__handle"
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
            onKeyDown={onHandleKey}
          />
        ) : null}
        {renaming ? (
          <RenameField
            initial={title}
            onDone={(name) => {
              setRenaming(false);
              if (name === null) return;
              setLayerTitle(id, name && name !== collection?.title ? name : null);
            }}
          />
        ) : (
          <span className="rgl-layerrow__title">{title}</span>
        )}
        <div className="rgl-layerrow__buttons">
          {toggle ? null : (
            <IconButton
              label={hidden ? t("layers.show", { name: title }) : t("layers.hide", { name: title })}
              icon={hidden ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              aria-pressed={hidden}
              onClick={() => {
                if (hidden) setOpacity(id, lastOpacity || 1);
                else {
                  setLastOpacity(value);
                  setOpacity(id, 0);
                }
                setHidden(!hidden);
              }}
            />
          )}
          <Dropdown trigger={<MoreHorizontal size={16} aria-hidden="true" />} label={t("layers.options", { name: title })} items={items} />
          {toggle ? <Switch checked={on} onChange={onSwitch} aria-label={t("browser.show", { name: title })} /> : null}
        </div>
      </div>
      {on && problems[id] ? <p className="rgl-collection__note">{problems[id]}</p> : null}
      {showOpacity && showSlider && on ? (
        <Slider
          className="rgl-layerrow__opacity"
          label={t("layers.opacity")}
          min={0}
          max={100}
          step={5}
          value={Math.round(value * 100)}
          format={(v) => `${v}%`}
          onChange={(v) => setOpacity(id, v / 100)}
        />
      ) : null}
    </li>
  );
}

/** An inline name field: Enter or leaving it keeps the name, Escape cancels (null). An empty name restores the original. */
function RenameField({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const t = useT();
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  return (
    <TextField
      inputRef={ref}
      size="sm"
      hideLabel
      className="rgl-layerrow__rename"
      label={t("layers.name")}
      value={text}
      onChange={setText}
      onBlur={() => finish(text.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(text.trim());
        else if (e.key === "Escape") finish(null);
        else return;
        e.preventDefault();
      }}
    />
  );
}

/**
 * The layers on the map, top first: drag the handle (or use its arrow keys) to reorder, and ⋯ for Zoom to, Rename,
 * Opacity and Remove. With `choices`, every choice is listed with a switch, and a layer keeps its place in the list
 * when it is switched on or off.
 */
export function LayerList({ opacity = true, removable = true, symbology = true, rename = true, reorder = true, choices, onRemove, className }: LayerListProps) {
  const [styling, setStyling] = useState<string | null>(null);
  const { visible, getCollection, setVisible, setVisibleOrder, layerOrder, setLayerOrder } = usePortolan();
  const t = useT();
  // The provider lists draw order bottom first; people expect the top layer first.
  const topFirst = useMemo(() => [...visible].reverse(), [visible]);
  const off = useMemo(
    () => (choices ? [...new Set(choices)].filter((id) => !visible.includes(id) && getCollection(id)) : []),
    [choices, visible, getCollection],
  );
  const order = useMemo(() => reconcileOrder(layerOrder, topFirst, off), [layerOrder, topFirst, off]);
  useEffect(() => setLayerOrder(order), [order, setLayerOrder]);
  const onSet = useMemo(() => new Set(visible), [visible]);
  const toggle = choices !== undefined;
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  // Moving a row moves the layer in the draw order too: higher in the list is drawn on top.
  const move = (id: string, from: number, to: number) => {
    if (to === from) return;
    const next = moveTo(order, id, to);
    setLayerOrder(next);
    setVisibleOrder(drawOrderFor(next, onSet));
  };
  // Switching a layer on draws it where its row is; switching it off leaves the row where it is.
  const switchLayer = (id: string, on: boolean) => {
    if (on) setVisibleOrder(drawOrderFor(order, new Set([...onSet, id])));
    else setVisible(id, false);
  };

  // The new place is decided against where the other rows' middles were when the drag began (measuring the rows as
  // they slide made the target flip back and forth). Going up, the dragged row passes a row once its top edge is above
  // that row's middle; going down, once its bottom edge is below it. Its middle would not do: a tall row stopped at
  // the end of the list never got its middle past a shorter row's, so it couldn't reach the top or bottom.
  const targetOf = (d: Drag, dy: number): number => {
    const top = d.top + dy;
    const bottom = d.top + d.size + dy;
    let to = d.from;
    d.mids.forEach((mid, i) => {
      if (i < d.from && top <= mid) to--;
      else if (i > d.from && bottom >= mid) to++;
    });
    return to;
  };

  const handlers = (id: string, index: number) => ({
    onHandleDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button > 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const rows = [...(list.current?.querySelectorAll<HTMLElement>(":scope > .rgl-layerrow") ?? [])].map((row) => row.getBoundingClientRect());
      const own = rows[index];
      const first = rows[0];
      const last = rows[rows.length - 1];
      setDrag({
        id,
        from: index,
        startY: e.clientY,
        dy: 0,
        to: index,
        mids: rows.map((r) => r.top + r.height / 2),
        top: own?.top ?? 0,
        size: own?.height ?? 0,
        // The row stays inside the list: no dragging it off into the rest of the panel.
        minDy: own && first ? first.top - own.top : -Infinity,
        maxDy: own && last ? last.bottom - own.bottom : Infinity,
      });
    },
    onHandleMove: (e: PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      const dy = Math.max(d.minDy, Math.min(d.maxDy, e.clientY - d.startY));
      setDrag({ ...d, dy, to: targetOf(d, dy) });
    },
    onHandleUp: () => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      setDrag(null);
      move(id, d.from, d.to);
    },
    move: (to: number) => move(id, index, to),
  });

  // A layer switched off or removed while its symbology is open closes the panel.
  const stylingId = styling && onSet.has(styling) ? styling : null;
  const { titleOf } = usePortolan();

  return (
    <PanelBox className={["rgl-layerlist", className].filter(Boolean).join(" ")}>
      <Flow
        onBack={() => setStyling(null)}
        backLabel={t("layers.label")}
        detailTitle={stylingId ? t("layers.symbologyFor", { name: titleOf(stylingId) }) : undefined}
        detail={stylingId ? <SymbologyPanel collectionId={stylingId} /> : undefined}
      >
        {order.length === 0 ? (
          <EmptyState compact icon={<Layers size={22} />} heading={t("legend.empty")} headingLevel={3} />
        ) : (
          <ol className="rgl-layerlist__list" ref={list} data-dragging={drag ? "" : undefined}>
            {order.map((id, i) => (
              <LayerRow
                key={id}
                id={id}
                on={onSet.has(id)}
                index={i}
                count={order.length}
                showOpacity={opacity}
                renamable={rename}
                sortable={reorder}
                removable={removable}
                onRemove={onRemove ? () => onRemove(id) : undefined}
                onSymbology={symbology ? () => setStyling(id) : undefined}
                toggle={toggle}
                drag={drag}
                onSwitch={(v) => switchLayer(id, v)}
                {...handlers(id, i)}
              />
            ))}
          </ol>
        )}
      </Flow>
    </PanelBox>
  );
}
