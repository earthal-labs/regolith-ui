import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { useId, type HTMLInputTypeAttribute, type ReactNode } from "react";
import { CapIcon } from "./CapIcon";
import { Spinner } from "./Spinner";

export type FieldStatus = "idle" | "invalid" | "valid" | "warning";

export interface InputMessageProps {
  status?: FieldStatus;
  children: ReactNode;
  id?: string;
  className?: string;
}

const MESSAGE_ICONS = { idle: Info, invalid: XCircle, valid: CheckCircle2, warning: AlertTriangle };

/** A short line under a field: why it's invalid, a warning, or that it checks out. Icon and words, never colour alone. */
export function InputMessage({ status = "idle", children, id, className }: InputMessageProps) {
  const Icon = MESSAGE_ICONS[status];
  return (
    <p id={id} className={[`rgl-inputmsg rgl-inputmsg--${status}`, className].filter(Boolean).join(" ")}>
      <CapIcon>
        <Icon size={14} aria-hidden="true" />
      </CapIcon>
      <span className="rgl-trim">{children}</span>
    </p>
  );
}

export interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  /** Help under the label, always shown. */
  hint?: ReactNode;
  /** How the value checks out. "invalid" also sets aria-invalid. */
  status?: FieldStatus;
  /** Shown under the field with the status's icon. */
  message?: ReactNode;
  /** A check is running (a name being looked up, a URL being tried): a spinner shows in the field. */
  loading?: boolean;
  /** Icon or text inside the field, before the value. */
  prefix?: ReactNode;
  /** Icon, unit or button inside the field, after the value. */
  suffix?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  hideLabel?: boolean;
  name?: string;
  autoComplete?: string;
  inputMode?: "text" | "url" | "email" | "numeric" | "decimal" | "search" | "tel";
  onBlur?: () => void;
  id?: string;
  className?: string;
}

const STATUS_ICONS = { invalid: XCircle, valid: CheckCircle2, warning: AlertTriangle };

/** A labelled text input with hint, validation state and message, in the manner of Calcite's input. */
export function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  hint,
  status = "idle",
  message,
  loading,
  prefix,
  suffix,
  required,
  disabled,
  readOnly,
  hideLabel,
  name,
  autoComplete,
  inputMode,
  onBlur,
  id: givenId,
  className,
}: TextFieldProps) {
  const auto = useId();
  const id = givenId ?? auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const msgId = message ? `${id}-msg` : undefined;
  const StatusIcon = status === "idle" ? null : STATUS_ICONS[status];
  return (
    <div className={[`rgl-textfield rgl-textfield--${status}`, disabled ? "rgl-textfield--disabled" : "", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-textfield__label"}>
        {label}
        {required ? (
          <span className="rgl-textfield__required" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {hint ? (
        <p id={hintId} className="rgl-textfield__hint">
          {hint}
        </p>
      ) : null}
      <div className="rgl-textfield__box">
        {prefix ? <CapIcon className="rgl-textfield__affix">{prefix}</CapIcon> : null}
        <input
          id={id}
          name={name}
          type={type}
          value={value}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete={autoComplete}
          inputMode={inputMode}
          aria-invalid={status === "invalid" || undefined}
          aria-describedby={[hintId, msgId].filter(Boolean).join(" ") || undefined}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
        {loading || StatusIcon ? (
          <CapIcon className="rgl-textfield__state">
            {loading ? <Spinner size="sm" /> : StatusIcon ? <StatusIcon size={16} aria-hidden="true" /> : null}
          </CapIcon>
        ) : null}
        {suffix ? <span className="rgl-textfield__affix rgl-textfield__suffix">{suffix}</span> : null}
      </div>
      <div aria-live="polite">
        {message ? (
          <InputMessage id={msgId} status={status}>
            {message}
          </InputMessage>
        ) : null}
      </div>
    </div>
  );
}
