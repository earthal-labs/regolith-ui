import { useEffect, useState, type ReactElement } from "react";
import { TextField, type FieldProps } from "./TextField";

export interface NumberFieldProps extends FieldProps {
  /** The number shown, or undefined for an empty box. */
  value: number | undefined;
  /** Called with a new number on Enter or when the field loses focus; half-typed text ("-", "1.") never reaches it. */
  onCommit: (value: number) => void;
}

/** A number box that applies its value on Enter or blur, and goes back to the last good value when the text isn't a number. */
export function NumberField({ value, onCommit, ...field }: NumberFieldProps): ReactElement {
  const shown = value === undefined ? "" : String(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const n = Number(text);
    if (text.trim() !== "" && Number.isFinite(n) && n !== value) onCommit(n);
    else setText(shown);
  };
  return (
    <TextField
      {...field}
      inputMode="decimal"
      value={text}
      onChange={setText}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
}
