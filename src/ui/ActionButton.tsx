import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { CapIcon } from "./CapIcon";
import { Spinner } from "./Spinner";

export type ActionStatus = "idle" | "busy" | "success" | "error";

export interface ActionButtonProps {
  children: ReactNode;
  /** Return a promise and the button shows busy, then success or failure, by itself. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  /** Drive the state yourself instead (it wins over the promise's). */
  status?: ActionStatus;
  /** Default "secondary". */
  kind?: "primary" | "secondary" | "danger" | "quiet";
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
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}

const KIND = { primary: "rgl-button--primary", secondary: "", danger: "rgl-button--danger", quiet: "rgl-button--quiet" };

/** A button for an action that takes a moment (save, publish, export): it shows busy, then whether it worked. */
export function ActionButton({
  children,
  onClick,
  status: controlled,
  kind = "secondary",
  icon,
  busyLabel,
  successLabel = "Done",
  errorLabel = "Failed",
  resetAfter = 2500,
  disabled,
  type = "button",
  className,
}: ActionButtonProps) {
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

  const content =
    status === "busy" ? (
      <>
        <CapIcon>
          <Spinner size="sm" />
        </CapIcon>
        <span className="rgl-trim">{busyLabel ?? children}</span>
      </>
    ) : status === "success" ? (
      <>
        <CapIcon>
          <Check size={16} aria-hidden="true" />
        </CapIcon>
        <span className="rgl-trim">{successLabel}</span>
      </>
    ) : status === "error" ? (
      <>
        <CapIcon>
          <X size={16} aria-hidden="true" />
        </CapIcon>
        <span className="rgl-trim">{errorLabel}</span>
      </>
    ) : (
      <>
        {icon ? <CapIcon>{icon}</CapIcon> : null}
        <span className="rgl-trim">{children}</span>
      </>
    );
  return (
    <button
      type={type}
      className={["rgl-button rgl-actionbtn", KIND[kind], className].filter(Boolean).join(" ")}
      data-status={status}
      aria-busy={status === "busy" || undefined}
      aria-disabled={status === "busy" || undefined}
      disabled={disabled}
      onClick={handle}
    >
      {content}
      <span className="rgl-visually-hidden" aria-live="polite">
        {status === "success" ? successLabel : status === "error" ? errorLabel : ""}
      </span>
    </button>
  );
}
