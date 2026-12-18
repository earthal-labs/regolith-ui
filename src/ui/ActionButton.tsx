import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./Button";
import { useT } from "../i18n/I18n";

export type ActionStatus = "idle" | "busy" | "success" | "error";

export interface ActionButtonProps {
  /** The button's label. */
  children: ReactNode;
  /** Return a promise and the button shows busy, then success or failure, by itself. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  /** Drive the state yourself instead (it wins over the promise's). */
  status?: ActionStatus;
  /** Default "secondary", as on `Button`. */
  variant?: ButtonVariant;
  /** @deprecated Use `variant`. */
  kind?: ButtonVariant;
  /** "sm", "md" (default) or "lg". */
  size?: ButtonSize;
  /** Icon before the label while idle. */
  icon?: ReactNode;
  /** Label while busy; default the normal label. */
  busyLabel?: ReactNode;
  /** Default "Done". */
  successLabel?: ReactNode;
  /** Default "Failed". */
  errorLabel?: ReactNode;
  /** Milliseconds a success or failure shows before going back to idle. Default 2500. 0 keeps it. */
  resetAfter?: number;
  /** Turn the control off. */
  disabled?: boolean;
  /** "button" (default) or "submit" for a form's main action. */
  type?: "button" | "submit";
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A button for an action that takes a moment (save, publish, export): it shows busy, then whether it worked. */
export function ActionButton({
  children,
  onClick,
  status: controlled,
  variant,
  kind,
  size,
  icon,
  busyLabel,
  successLabel: successLabelGiven,
  errorLabel: errorLabelGiven,
  resetAfter = 2500,
  disabled,
  type = "button",
  className,
}: ActionButtonProps) {
  const t = useT();
  const successLabel = successLabelGiven ?? t("ui.done");
  const errorLabel = errorLabelGiven ?? t("ui.failed");
  const [own, setOwn] = useState<ActionStatus>("idle");
  const status = controlled ?? own;
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    if (controlled || !resetAfter || (own !== "success" && own !== "error")) return;
    const t = setTimeout(() => live.current && setOwn("idle"), resetAfter);
    return () => clearTimeout(t);
  }, [own, controlled, resetAfter]);

  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    if (status === "busy") return;
    const result = onClick?.(e);
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setOwn("busy");
      (result as Promise<unknown>).then(
        () => live.current && setOwn("success"),
        () => live.current && setOwn("error"),
      );
    }
  };

  const lead = status === "success" ? <Check size={16} aria-hidden="true" /> : status === "error" ? <X size={16} aria-hidden="true" /> : icon;
  const label = status === "busy" ? (busyLabel ?? children) : status === "success" ? successLabel : status === "error" ? errorLabel : children;
  return (
    <Button
      type={type}
      variant={variant ?? kind}
      size={size}
      className={["rgl-actionbtn", className].filter(Boolean).join(" ")}
      data-status={status}
      icon={status === "busy" ? undefined : lead}
      loading={status === "busy"}
      aria-disabled={status === "busy" || undefined}
      disabled={disabled}
      onClick={handle}
    >
      <span className="rgl-trim">{label}</span>
      <span className="rgl-visually-hidden" aria-live="polite">
        {status === "success" ? successLabel : status === "error" ? errorLabel : ""}
      </span>
    </Button>
  );
}
