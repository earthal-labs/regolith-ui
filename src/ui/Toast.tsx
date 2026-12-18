import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { CapIcon } from "./CapIcon";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "./Button";
import { useT } from "../i18n/I18n";

export type ToastKind = "info" | "success" | "warning" | "error";

export interface ToastOptions {
  kind?: ToastKind;
  title: ReactNode;
  message?: ReactNode;
  /** One follow-up, e.g. "Undo" or "View". Clicking it also closes the toast. */
  action?: { label: string; onClick: () => void };
  /**
   * Milliseconds before it closes itself; 0 keeps it until dismissed. Default 5000, and 0 for errors so nobody misses
   * one. The countdown pauses while the pointer or focus is on the toast.
   */
  duration?: number;
}

export interface ToastApi {
  /** Show a toast; returns its id. */
  show: (toast: ToastOptions) => string;
  dismiss: (id: string) => void;
  info: (title: ReactNode, message?: ReactNode) => string;
  success: (title: ReactNode, message?: ReactNode) => string;
  warning: (title: ReactNode, message?: ReactNode) => string;
  error: (title: ReactNode, message?: ReactNode) => string;
}

interface Entry extends ToastOptions {
  id: string;
}

const ToastContext = /* @__PURE__ */ createContext<ToastApi | null>(null);
const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle };

export interface ToastProviderProps {
  /** The app; any part of it can then call `useToast`. */
  children?: ReactNode;
  /** Where toasts appear. Default "bottom" (centred; full width on phones). */
  placement?: "bottom" | "bottom-end" | "top-end";
  /** Most shown at once; older ones close first. Default 3. */
  max?: number;
}

let next = 0;

/** Holds the toasts for everything inside it; call `useToast()` anywhere below to show one. */
export function ToastProvider({ children, placement = "bottom", max = 3 }: ToastProviderProps) {
  const t = useT();
  const [toasts, setToasts] = useState<Entry[]>([]);
  const dismiss = useCallback((id: string) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (toast: ToastOptions) => {
      const id = `rgl-toast-${++next}`;
      setToasts((list) => [...list, { ...toast, id }].slice(-max));
      return id;
    },
    [max],
  );
  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      info: (title, message) => show({ kind: "info", title, message }),
      success: (title, message) => show({ kind: "success", title, message }),
      warning: (title, message) => show({ kind: "warning", title, message }),
      error: (title, message) => show({ kind: "error", title, message }),
    }),
    [show, dismiss],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <section className={`rgl-toasts rgl-toasts--${placement}`} aria-label={t("toast.region")}>
        {toasts.map((t) => (
          <Toast key={t.id} {...t} onDismiss={() => dismiss(t.id)} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}

/** Show toasts from anywhere inside a `ToastProvider`. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast needs a <ToastProvider> above it.");
  return api;
}

export interface ToastProps extends ToastOptions {
  /** Called by the close button and when the toast times out. */
  onDismiss: () => void;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** One toast. `ToastProvider` places and times these; render one yourself only for a custom stack. */
export function Toast({ kind = "info", title, message, action, duration, onDismiss, className }: ToastProps) {
  const t = useT();
  const ms = duration ?? (kind === "error" ? 0 : 5000);
  const [paused, setPaused] = useState(false);
  const left = useRef(ms);
  const done = useRef(onDismiss);
  useEffect(() => {
    done.current = onDismiss;
  });
  useEffect(() => {
    if (!ms || paused) return;
    const started = Date.now();
    const timer = setTimeout(() => done.current(), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (Date.now() - started));
    };
  }, [ms, paused]);
  const Icon = ICONS[kind];
  return (
    <div
      className={[`rgl-toast rgl-toast--${kind}`, className].filter(Boolean).join(" ")}
      role={kind === "error" ? "alert" : "status"}
      data-paused={paused || undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setPaused(false)}
      onKeyDown={(e) => e.key === "Escape" && onDismiss()}
    >
      <CapIcon>
        <span className="rgl-toast__icon">
          <Icon size={18} aria-hidden="true" />
        </span>
      </CapIcon>
      <div className="rgl-toast__body">
        <p className="rgl-toast__title rgl-trim">{title}</p>
        {message ? <div className="rgl-toast__message rgl-trim">{message}</div> : null}
      </div>
      {action ? (
        <CapIcon>
          <Button
            variant="quiet"
            className="rgl-toast__action"
            onClick={() => {
              action.onClick();
              onDismiss();
            }}
          >
            <span className="rgl-trim">{action.label}</span>
          </Button>
        </CapIcon>
      ) : null}
      <CapIcon>
        <IconButton label={t("toast.dismiss")} icon={<X size={16} aria-hidden="true" />} className="rgl-toast__close" onClick={onDismiss} />
      </CapIcon>
      {ms ? <span className="rgl-toast__timer" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" /> : null}
    </div>
  );
}
