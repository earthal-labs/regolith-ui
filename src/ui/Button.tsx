import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export type ButtonVariant = "secondary" | "primary" | "quiet" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `secondary` (default) for most actions, `primary` for the one main action, `quiet` for low-key ones, `danger` to delete. */
  variant?: ButtonVariant;
  /** An icon before the label. Give it `aria-hidden`; with no label, give the button an `aria-label`. */
  icon?: ReactNode;
}

/** The library's button, in one of four variants. A square icon button when it has an icon and no label. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", icon, className, children, type = "button", ...rest },
  ref,
) {
  const iconOnly = !!icon && (children === undefined || children === null || children === false);
  const cls = ["rgl-button", variant === "secondary" ? null : `rgl-button--${variant}`, iconOnly ? "rgl-button--icon" : null, className]
    .filter(Boolean)
    .join(" ");
  return (
    <button ref={ref} type={type} className={cls} {...rest}>
      {icon}
      {children}
    </button>
  );
});
