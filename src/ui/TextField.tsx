import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { useId, type HTMLInputTypeAttribute, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { CapIcon } from "./CapIcon";
import { Spinner } from "./Spinner";

export type FieldStatus = "idle" | "invalid" | "valid" | "warning";

export interface InputMessageProps {
  /** Its colour and icon: an error, a warning or a success. */
  status?: FieldStatus;
  /** The message. */
  children: ReactNode;
  /** An id, so the field can point `aria-describedby` at it. */
  id?: string;
  /** Extra class names on the outer element, for your own styles. */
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
  /** Visible label. Required: hide it with `hideLabel` rather than leaving it out. */
  label: string;
  /** Help under the label, always shown. */
  hint?: ReactNode;
  /** How the value checks out. "invalid" also sets aria-invalid on the control. */
  status?: FieldStatus;
  /** Shown under the field with the status's icon. */
  message?: ReactNode;
  /** Mark the field required, with an asterisk on the label. */
  required?: boolean;
  /** Turn the control off. */
  disabled?: boolean;
  /** Hide the label visually; screen readers still announce it. */
  hideLabel?: boolean;
  /** `md` (default, 2.25rem) for forms; `sm` (2rem, smaller label) for tool panels; `lg` (2.5rem) for page toolbars. */
  size?: FieldSize;
  /** The control's id. Default: a generated one. */
  id?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

export interface FieldControlProps {
  /** Put this on the control, so the label points at it. */
  id: string;
  /** Put this on the control: the ids of the hint and the message. */
  "aria-describedby"?: string;
  /** Put this on the control: set when the message is an error. */
  "aria-invalid"?: true;
  /** Put this on the control. */
  required?: boolean;
  /** Turn the control off. */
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
  /** The text in the box. */
  value: string;
  /** Called with the new text on every keystroke. */
  onChange: (value: string) => void;
  /** The input's type: "text" (default), "email", "url", "password", "number" and so on. */
  type?: HTMLInputTypeAttribute;
  /** Hint text in the empty box. Not a replacement for the label. */
  placeholder?: string;
  /** A check is running (a name being looked up, a URL being tried): a spinner shows in the field. */
  loading?: boolean;
  /** Icon or text inside the field, before the value. */
  prefix?: ReactNode;
  /** Icon, unit or button inside the field, after the value. */
  suffix?: ReactNode;
  /** Show the value without letting it change; it can still be selected and copied. */
  readOnly?: boolean;
  /** Several lines: a text area this many rows tall that the reader can make taller. */
  multiline?: boolean;
  /** Make it a multi-line text area this many rows tall. */
  rows?: number;
  /** Select the whole value when the field gets focus (a code snippet to copy). */
  selectOnFocus?: boolean;
  /** Most characters allowed. */
  maxLength?: number;
  /** Form field name, for a native form submit. */
  name?: string;
  /** The browser's autofill hint, such as "email" or "off". */
  autoComplete?: string;
  /** Focus it when it appears. Use only where it is plainly the next thing to do (a dialog's first field). */
  autoFocus?: boolean;
  /** Which phone keyboard to show. */
  inputMode?: "text" | "url" | "email" | "numeric" | "decimal" | "search" | "tel";
  /** Lowest value, for number and date types. */
  min?: number | string;
  /** Highest value, for number and date types. */
  max?: number | string;
  /** Step size, for number types. */
  step?: number | string;
  /** Called when focus leaves the box. */
  onBlur?: () => void;
  /** Called on each key press, such as to apply on Enter. */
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
