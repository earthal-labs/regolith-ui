import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { useId, type HTMLInputTypeAttribute, type KeyboardEvent, type ReactNode, type Ref } from "react";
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

export type FieldSize = "sm" | "md" | "lg";

export interface FieldProps {
  label: string;
  /** Help under the label, always shown. */
  hint?: ReactNode;
  /** How the value checks out. "invalid" also sets aria-invalid on the control. */
  status?: FieldStatus;
  /** Shown under the field with the status's icon. */
  message?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
  /** `md` (default, 2.25rem) for forms; `sm` (2rem, smaller label) for tool panels; `lg` (2.5rem) for page toolbars. */
  size?: FieldSize;
  id?: string;
  className?: string;
}

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  required?: boolean;
  disabled?: boolean;
}

/**
 * The frame every form control shares: label, hint, the control's box, and a message under it. `TextField`, `Select` and
 * `ColorInput` are built on it; use it to give a control of your own the same label, spacing and states.
 */
export function Field({
  label,
  hint,
  status = "idle",
  message,
  required,
  disabled,
  hideLabel,
  size = "md",
  id: givenId,
  className,
  boxClassName,
  children,
}: FieldProps & { boxClassName?: string; children: (control: FieldControlProps) => ReactNode }) {
  const auto = useId();
  const id = givenId ?? auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const msgId = message ? `${id}-msg` : undefined;
  const control: FieldControlProps = {
    id,
    "aria-describedby": [hintId, msgId].filter(Boolean).join(" ") || undefined,
    "aria-invalid": status === "invalid" || undefined,
    required,
    disabled,
  };
  return (
    <div
      className={[
        `rgl-textfield rgl-textfield--${status}`,
        size === "md" ? null : `rgl-textfield--${size}`,
        disabled ? "rgl-textfield--disabled" : null,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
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
      <div className={["rgl-textfield__box", boxClassName].filter(Boolean).join(" ")}>{children(control)}</div>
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

export interface TextFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  /** A check is running (a name being looked up, a URL being tried): a spinner shows in the field. */
  loading?: boolean;
  /** Icon or text inside the field, before the value. */
  prefix?: ReactNode;
  /** Icon, unit or button inside the field, after the value. */
  suffix?: ReactNode;
  readOnly?: boolean;
  /** Several lines: a text area this many rows tall that the reader can make taller. */
  multiline?: boolean;
  rows?: number;
  /** Select the whole value when the field gets focus (a code snippet to copy). */
  selectOnFocus?: boolean;
  maxLength?: number;
  name?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  inputMode?: "text" | "url" | "email" | "numeric" | "decimal" | "search" | "tel";
  min?: number | string;
  max?: number | string;
  step?: number | string;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  /** The input (or text area) element, to focus it yourself. */
  inputRef?: Ref<HTMLInputElement & HTMLTextAreaElement>;
}

const STATUS_ICONS = { invalid: XCircle, valid: CheckCircle2, warning: AlertTriangle };

/** A labelled text input (or text area with `multiline`) with hint, validation state and message. */
export function TextField({
  value,
  onChange,
  type = "text",
  placeholder,
  loading,
  prefix,
  suffix,
  readOnly,
  multiline,
  rows = 3,
  selectOnFocus,
  maxLength,
  name,
  autoComplete,
  autoFocus,
  inputMode,
  min,
  max,
  step,
  onBlur,
  onKeyDown,
  inputRef,
  ...field
}: TextFieldProps) {
  const status = field.status ?? "idle";
  const StatusIcon = status === "idle" ? null : STATUS_ICONS[status];
  const onFocus = selectOnFocus ? (e: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => e.currentTarget.select() : undefined;
  return (
    <Field {...field} boxClassName={multiline ? "rgl-textfield__box--multiline" : undefined}>
      {(control) => (
        <>
          {prefix ? <CapIcon className="rgl-textfield__affix">{prefix}</CapIcon> : null}
          {multiline ? (
            <textarea
              {...control}
              name={name}
              rows={rows}
              value={value}
              placeholder={placeholder}
              readOnly={readOnly}
              maxLength={maxLength}
              autoFocus={autoFocus}
              onChange={(e) => onChange(e.target.value)}
              onFocus={onFocus}
              onBlur={onBlur}
              onKeyDown={onKeyDown}
              ref={inputRef}
            />
          ) : (
            <input
              {...control}
              name={name}
              type={type}
              value={value}
              placeholder={placeholder}
              readOnly={readOnly}
              maxLength={maxLength}
              autoComplete={autoComplete}
              autoFocus={autoFocus}
              inputMode={inputMode}
              min={min}
              max={max}
              step={step}
              onChange={(e) => onChange(e.target.value)}
              onFocus={onFocus}
              onBlur={onBlur}
              onKeyDown={onKeyDown}
              ref={inputRef}
            />
          )}
          {loading || StatusIcon ? (
            <CapIcon className="rgl-textfield__state">
              {loading ? <Spinner size="sm" /> : StatusIcon ? <StatusIcon size={16} aria-hidden="true" /> : null}
            </CapIcon>
          ) : null}
          {suffix ? <span className="rgl-textfield__affix rgl-textfield__suffix">{suffix}</span> : null}
        </>
      )}
    </Field>
  );
}
