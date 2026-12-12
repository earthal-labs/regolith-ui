import { ImageDown } from "lucide-react";
import { useState } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Button } from "../ui/Button";

export interface ExportImageProps {
  /** File name without extension. Default "map". */
  fileName?: string;
  /** The button's text. Default "Download map image". */
  label?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Download the current map view as a PNG. */
export function ExportImage({ fileName = "map", label = "Download map image", className }: ExportImageProps) {
  const { map } = usePortolan();
  const [status, setStatus] = useState<string | null>(null);

  const run = () => {
    if (!map) return;
    // Read the canvas inside a render, before the drawing buffer is cleared.
    map.once("render", () => {
      try {
        const url = map.getCanvas().toDataURL("image/png");
        const a = document.createElement("a");
        a.href = url;
        a.download = `${fileName}.png`;
        a.click();
        setStatus("Map image downloaded.");
      } catch {
        setStatus("This map can't be exported: one of its layers comes from a server that doesn't allow it.");
      }
    });
    map.triggerRepaint();
  };

  return (
    <>
      <Button collapse className={className} onClick={run} disabled={!map} icon={<ImageDown size={16} aria-hidden="true" />}>
        {label}
      </Button>
      <span className="rgl-visually-hidden" role="status">
        {status}
      </span>
    </>
  );
}
