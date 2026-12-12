import { Check, Copy } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button, IconButton, type ButtonProps } from "./Button";
import { Tooltip } from "./Tooltip";
import { useCopy } from "./useCopy";

export interface CopyButtonProps extends Omit<ButtonProps, "onClick" | "children" | "value" | "loading"> {
  /** The text to copy, or a function that returns it at click time (the page's address, say). */
  value: string | (() => string);
  /** Visible label. Default "Copy". */
  children?: ReactNode;
  /** The name screen readers hear, such as "Copy URL for Counties". Required with `iconOnly`. */
  "aria-label"?: string;
  /** What was copied, for the announcement ("Link copied") and the fallback prompt. Default "Text". */
  what?: string;
  /** A square ghost button with only the icon, for rows and fields. */
  iconOnly?: boolean;
  /** With `iconOnly`: a tooltip with this text ("Copy URL"), which says "Copied" after a copy. */
  tooltip?: string;
  /** Called after a successful copy. */
  onCopied?: () => void;
}

/**
 * Copies text to the clipboard. Success shows on the button itself (a tick and the success colour, for two seconds), so
 * no words appear beside it and nothing moves; screen readers hear "`<what>` copied".
 */
export function CopyButton({ value, children = "Copy", what = "Text", iconOnly, tooltip, icon, onCopied, className, ...rest }: CopyButtonProps): ReactElement {
  const { copy, copied } = useCopy();
  const run = async () => {
    await copy(typeof value === "function" ? value() : value, what);
    onCopied?.();
  };
  const glyph = copied ? <Check size={16} aria-hidden="true" /> : (icon ?? <Copy size={16} aria-hidden="true" />);
  const cls = [copied ? "rgl-button--done" : null, className].filter(Boolean).join(" ") || undefined;
  const square = (
    <IconButton
      label={rest["aria-label"] ?? `Copy ${what.toLowerCase()}`}
      icon={glyph}
      className={cls}
      disabled={rest.disabled}
      size={rest.size === "sm" ? "sm" : "md"}
      onClick={() => void run()}
    />
  );
  return (
    <>
      {iconOnly ? (
        tooltip ? (
          <Tooltip text={copied ? "Copied" : tooltip} placement="top">
            {square}
          </Tooltip>
        ) : (
          square
        )
      ) : (
        <Button {...rest} icon={glyph} className={cls} onClick={() => void run()}>
          {children}
        </Button>
      )}
      <span role="status" className="rgl-visually-hidden">
        {copied ? `${what} copied` : ""}
      </span>
    </>
  );
}
