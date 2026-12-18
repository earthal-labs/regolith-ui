import { Pause, Play } from "lucide-react";
import type { ReactElement } from "react";
import { useT } from "../i18n/I18n";

export interface PlayButtonProps {
  /** Whether playback is running: the button shows Pause while true. */
  playing: boolean;
  /** Called on each press; flip `playing` in response. */
  onToggle: () => void;
  /** Turn the control off. */
  disabled?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** The round play and pause button of the time sliders and animated layers: a toggle named Play or Pause. */
export function PlayButton({ playing, onToggle, disabled, className }: PlayButtonProps): ReactElement {
  const t = useT();
  const name = playing ? t("time.pause") : t("time.play");
  return (
    <button
      type="button"
      className={["rgl-time__play", className].filter(Boolean).join(" ")}
      aria-pressed={playing}
      aria-label={name}
      title={name}
      disabled={disabled}
      onClick={onToggle}
    >
      {playing ? <Pause size={18} aria-hidden="true" fill="currentColor" /> : <Play size={18} aria-hidden="true" fill="currentColor" />}
    </button>
  );
}
