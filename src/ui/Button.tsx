import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from "react";
import { CapIcon } from "./CapIcon";
import { Spinner } from "./Spinner";
import { useT } from "../i18n/I18n";

export type ButtonVariant = "secondary" | "primary" | "quiet" | "danger" | "link";
export type ButtonSize = "sm" | "md" | "lg";

/** The look shared by `Button`, `ButtonLink` and anything you style as a button yourself (a router's link). */
export interface ButtonLook {
  /** `secondary` (default) for most actions, `primary` for the one main action, `quiet` for low-key ones, `danger` to delete, `link` for an action that reads as a link inside text or a list. */
  variant?: ButtonVariant;
  /** `sm` 1.75rem, `md` 2rem (default), `lg` 2.5rem tall. */
  size?: ButtonSize;
  /** Stretch to the width of its container. */
  fullWidth?: boolean;
}

/**
 * The class names of a button with this look, for elements the library doesn't render: `<Link className={buttonClassName({ variant: "primary" })}>`.
 */
export function buttonClassName({
  variant = "secondary",
  size = "md",
  fullWidth,
  iconOnly,
  className,
}: ButtonLook & { iconOnly?: boolean; className?: string } = {}): string {
  return [
    "rgl-button",
    variant === "secondary" ? null : `rgl-button--${variant}`,
    size === "md" ? null : `rgl-button--${size}`,
    fullWidth ? "rgl-button--full" : null,
    iconOnly ? "rgl-button--icon" : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Plain text, including text built from parts ("Show {n} datasets"). */
const isText = (node: ReactNode): boolean =>
  typeof node === "string" || typeof node === "number" || (Array.isArray(node) && node.every((n) => typeof n === "string" || typeof n === "number"));

const isEmpty = (node: ReactNode) => node === undefined || node === null || node === false || node === "";

/**
 * Icon, label and end icon, lined up the same way in every button: icons sit on the middle of the capitals and plain
 * text labels are trimmed to them (see `CapIcon`). Other children are left as they are.
 */
function ButtonContent({ icon, iconEnd, loading, children }: { icon?: ReactNode; iconEnd?: ReactNode; loading?: boolean; children?: ReactNode }) {
  const lead = loading ? <Spinner size="sm" /> : icon;
  return (
    <>
      {isEmpty(lead) ? null : <CapIcon>{lead}</CapIcon>}
      {isEmpty(children) ? null : isText(children) ? <span className="rgl-trim">{children}</span> : children}
      {isEmpty(iconEnd) ? null : <CapIcon>{iconEnd}</CapIcon>}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonLook {
  /** An icon before the label. Give it `aria-hidden`; with no label, give the button an `aria-label` (or use `IconButton`). */
  icon?: ReactNode;
  /** An icon after the label, such as a chevron on a menu button. */
  iconEnd?: ReactNode;
  /** Busy: a spinner takes the icon's place, the button is marked `aria-busy` and ignores clicks. */
  loading?: boolean;
  /** In a site or map bar on a phone, show only the icon (the label stays for screen readers). */
  collapse?: boolean;
}

/** The library's button: five variants (`link` is an inline text action), three sizes, optional icons and a loading state. A square icon button when it has an icon and no label. */
export const Button = /* @__PURE__ */ forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, fullWidth, icon, iconEnd, loading, collapse, className, children, type = "button", onClick, ...rest },
  ref,
) {
  const iconOnly = !!icon && isEmpty(children) && isEmpty(iconEnd);
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClassName({ variant, size, fullWidth, iconOnly, className })}
      aria-busy={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      <ButtonContent icon={icon} iconEnd={iconEnd} loading={loading}>
        {collapse && !isEmpty(children) ? <span className="rgl-button__text">{children}</span> : children}
      </ButtonContent>
    </button>
  );
});

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement>, ButtonLook {
  /** Where it goes. */
  href?: string;
  /** An icon before the text. Give it `aria-hidden`. */
  icon?: ReactNode;
  /** An icon after the text. Give it `aria-hidden`. */
  iconEnd?: ReactNode;
  /** Opens in a new tab, safely (`noopener noreferrer`), and says so to screen readers. */
  external?: boolean;
}

/** A link that looks like a button, for actions that go somewhere (Add data, Open full map). */
export const ButtonLink = /* @__PURE__ */ forwardRef<HTMLAnchorElement, ButtonLinkProps>(function ButtonLink(
  { variant, size, fullWidth, icon, iconEnd, external, className, children, ...rest },
  ref,
) {
  const t = useT();
  const iconOnly = !!icon && isEmpty(children) && isEmpty(iconEnd);
  return (
    <a
      ref={ref}
      className={buttonClassName({ variant, size, fullWidth, iconOnly, className })}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : null)}
      {...rest}
    >
      <ButtonContent icon={icon} iconEnd={iconEnd}>
        {children}
      </ButtonContent>
      {external ? <span className="rgl-visually-hidden"> {t("ui.newTab")}</span> : null}
    </a>
  );
});

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** What the button does, for screen readers. Required: the button has no visible text. Wrap it in a `Tooltip` to show it on hover. */
  label: string;
  /** The icon. Give it `aria-hidden`; `label` is what screen readers hear. */
  icon: ReactNode;
  /** `ghost` (default): no frame until hovered, for toolbars, close buttons and row actions. `outline`: framed like `Button`. */
  variant?: "ghost" | "outline";
  /** `sm` 1.75rem, `md` 2rem (default). */
  size?: "sm" | "md";
}

/** A square button with only an icon: close, remove, zoom to, more actions. */
export const IconButton = /* @__PURE__ */ forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = "ghost", size = "md", className, type = "button", ...rest },
  ref,
) {
  const cls =
    variant === "outline"
      ? buttonClassName({ iconOnly: true, size, className })
      : ["rgl-icon-button", size === "sm" ? "rgl-icon-button--sm" : null, className].filter(Boolean).join(" ");
  return (
    <button ref={ref} type={type} className={cls} aria-label={label} {...rest}>
      {icon}
    </button>
  );
});
