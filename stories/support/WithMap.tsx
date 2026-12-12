import type { ReactNode } from "react";
import { CatalogLayers, FeatureInfo, Map, PortolanProvider } from "../../src";
import { CATALOG_URL } from "../catalog";

/** A tool panel beside a live map, so each story shows the tool doing its job. */
export function WithMap({
  visible,
  side,
  bottom,
  bounds,
}: {
  visible: string[];
  side: ReactNode;
  bottom?: ReactNode;
  bounds?: [number, number, number, number];
}) {
  return (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
      <style>{`
        .tool-demo { display: grid; grid-template-columns: minmax(260px, 340px) 1fr; grid-template-rows: 1fr auto; height: 100vh; font-family: system-ui, sans-serif; }
        .tool-demo > aside { grid-row: 1 / span 2; overflow: auto; padding: 12px; background: #e4e8ee; display: grid; grid-auto-rows: max-content; gap: 12px; align-content: start; }
        .tool-demo > main { position: relative; min-height: 300px; }
        .tool-demo > .tool-demo__bottom { max-height: 45vh; overflow: auto; }
        @media (max-width: 700px) { .tool-demo { grid-template-columns: 1fr; grid-template-rows: 55vh auto auto; height: auto; } .tool-demo > aside { grid-row: 2; } .tool-demo > main { grid-row: 1; } }
      `}</style>
      <div className="tool-demo">
        <aside>{side}</aside>
        <main>
          <Map label="Map" bounds={bounds}>
            <CatalogLayers />
            <FeatureInfo />
          </Map>
        </main>
        {bottom ? <div className="tool-demo__bottom">{bottom}</div> : null}
      </div>
    </PortolanProvider>
  );
}
