import { useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { MapOverlay, type OverlayPosition } from "../layout/MapOverlay";

export interface MapProblemsProps {
  /** Corner of the map. Default top-left. */
  position?: OverlayPosition;
}

/**
 * A small warning over the map for each layer that is on but not drawn, with the reason the layer gave (a projection
 * the catalog doesn't list, a file that can't be read), so a layer never fails without a word. Each can be dismissed.
 */
export function MapProblems({ position = "top-left" }: MapProblemsProps): ReactElement | null {
  const { map, visible, problems, renderedLayers, titleOf } = usePortolan();
  // Dismissed by what it said: a new reason for the same layer shows again.
  const [dismissed, setDismissed] = useState<Record<string, string>>({});
  const shown = visible.filter((id) => problems[id] && !renderedLayers[id] && dismissed[id] !== problems[id]);
  if (!map || shown.length === 0) return null;
  return (
    <MapOverlay position={position} className="rgl-mapproblems">
      {shown.map((id) => (
        <Notice key={id} kind="warning" title={titleOf(id)} onDismiss={() => setDismissed((d) => ({ ...d, [id]: problems[id]! }))}>
          {problems[id]}
        </Notice>
      ))}
    </MapOverlay>
  );
}
