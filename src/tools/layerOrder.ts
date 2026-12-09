/**
 * The Layers panel's order (top first, switched-off layers included), brought up to date with what is on the map.
 *
 * - Layers keep their places: switching one on or off never moves it.
 * - The places held by layers on the map are filled in their draw order, so a reorder made elsewhere shows here.
 * - A layer that appears on the map from elsewhere (the Data panel) goes just above the layer it is drawn above.
 * - New switched-off choices go at the end.
 */
export function reconcileOrder(prev: string[], onTopFirst: string[], off: string[]): string[] {
  const all = new Set([...onTopFirst, ...off]);
  const kept = [...new Set(prev)].filter((id) => all.has(id));
  const known = new Set(kept);
  const on = new Set(onTopFirst);
  const onKnown = onTopFirst.filter((id) => known.has(id));
  let k = 0;
  const out = kept.map((id) => (on.has(id) ? onKnown[k++]! : id));
  onTopFirst.forEach((id, i) => {
    if (known.has(id)) return;
    const above = onTopFirst
      .slice(0, i)
      .reverse()
      .find((x) => out.includes(x));
    out.splice(above ? out.indexOf(above) + 1 : 0, 0, id);
  });
  for (const id of off) if (!out.includes(id)) out.push(id);
  return out;
}

/** The draw order (bottom first) that matches the panel's order, for the layers that are on. */
export function drawOrderFor(order: string[], on: Set<string>): string[] {
  return order.filter((id) => on.has(id)).reverse();
}

/** `order` with `id` moved to index `to`. */
export function moveTo(order: string[], id: string, to: number): string[] {
  const next = order.filter((x) => x !== id);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, id);
  return next;
}
