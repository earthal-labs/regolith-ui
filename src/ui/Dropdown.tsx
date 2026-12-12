import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { safeHref } from "../catalog/url";
import { buttonClassName, type ButtonVariant } from "./Button";

export interface MenuItem {
  label: string;
  /** What picking it does. With `href` too, it runs instead of following the link on a plain click. */
  onSelect?: () => void;
  /** Makes the item a link (another page): it opens in a new tab with Ctrl or Cmd, like any link. */
  href?: string;
  /** A link item for the page you are on (`aria-current="page"`). */
  current?: boolean;
  disabled?: boolean;
  /** Marks the current choice in a list of options. */
  selected?: boolean;
}

export interface DropdownProps {
  /** Content of the trigger button (an icon, text). */
  trigger: ReactNode;
  /** Accessible name for the trigger when it shows only an icon. */
  label: string;
  /** Items, or groups of items with a heading. */
  items: (MenuItem | { group: string; items: MenuItem[] })[];
  /** Which edge of the trigger the menu lines up with. Default "end". */
  align?: "start" | "end";
  /**
   * The trigger's look: `ghost` (default) a borderless icon button, a `Button` variant for a bordered one, or `none` for a
   * trigger you style yourself (an avatar).
   */
  triggerVariant?: "ghost" | "none" | ButtonVariant;
  /** Classes added to the trigger, for its place in your layout. */
  triggerClassName?: string;
  /**
   * Name the trigger with visually hidden text instead of `aria-label`. Use it when the trigger shows something that
   * looks like text but isn't its name (an avatar's initials), so the visible text never contradicts the spoken name.
   */
  labelAsText?: boolean;
}

/** A menu button (WAI-ARIA menu pattern): arrow keys move, Enter picks, Escape closes and returns focus. */
export function Dropdown({ trigger, label, items, align = "end", triggerVariant = "ghost", triggerClassName, labelAsText = false }: DropdownProps) {
  const triggerClasses =
    triggerVariant === "none"
      ? triggerClassName
      : triggerVariant === "ghost"
        ? ["rgl-icon-button", triggerClassName].filter(Boolean).join(" ")
        : buttonClassName({ variant: triggerVariant, className: triggerClassName });
  const [open, setOpen] = useState(false);
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const flat = items.flatMap((i) => ("group" in i ? i.items : [i]));

  useEffect(() => {
    if (!open) return;
    // Start on the page you are on (or the checked choice), so the highlight says where you are, not just "first".
    const menu = menuRef.current;
    const enabled = '[role^="menuitem"]:not([aria-disabled="true"])';
    (
      menu?.querySelector<HTMLElement>(`${enabled}[aria-current="page"], ${enabled}[aria-checked="true"]`) ?? menu?.querySelector<HTMLElement>(enabled)
    )?.focus();
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    const nodes = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])];
    const i = nodes.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") nodes[(i + 1) % nodes.length]?.focus();
    else if (e.key === "ArrowUp") nodes[(i - 1 + nodes.length) % nodes.length]?.focus();
    else if (e.key === "Home") nodes[0]?.focus();
    else if (e.key === "End") nodes[nodes.length - 1]?.focus();
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") close(false);
    else return;
    e.preventDefault();
  };

  const renderItem = (item: MenuItem, key: string) => {
    const hasSelection = flat.some((f) => f.selected !== undefined);
    const common = {
      role: hasSelection ? "menuitemradio" : "menuitem",
      "aria-checked": hasSelection ? !!item.selected : undefined,
      "aria-disabled": item.disabled || undefined,
      tabIndex: -1,
      className: "rgl-menu__item",
    } as const;
    if (item.href !== undefined && !item.disabled) {
      return (
        <a
          key={key}
          {...common}
          href={safeHref(item.href)}
          aria-current={item.current ? "page" : undefined}
          onClick={(e) => {
            if (item.onSelect && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) {
              e.preventDefault();
              item.onSelect();
            }
            close(false);
          }}
          onKeyDown={(e) => {
            if (e.key === " ") {
              e.preventDefault();
              e.currentTarget.click();
            }
          }}
        >
          {item.label}
        </a>
      );
    }
    return (
      <div
        key={key}
        {...common}
        onClick={() => {
          if (item.disabled) return;
          item.onSelect?.();
          close();
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !item.disabled) {
            e.preventDefault();
            item.onSelect?.();
            close();
          }
        }}
      >
        {item.label}
      </div>
    );
  };

  return (
    <div className="rgl-dropdown">
      <button
        ref={triggerRef}
        type="button"
        className={triggerClasses}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={labelAsText ? undefined : label}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {trigger}
        {labelAsText ? <span className="rgl-visually-hidden">{label}</span> : null}
      </button>
      {open ? (
        <div ref={menuRef} id={id} role="menu" aria-label={label} className={`rgl-menu rgl-menu--${align}`} onKeyDown={onKey}>
          {items.map((entry, i) =>
            "group" in entry ? (
              <div key={i} role="group" aria-label={entry.group} className="rgl-menu__group">
                <div className="rgl-menu__heading" aria-hidden="true">
                  {entry.group}
                </div>
                {entry.items.map((item, j) => renderItem(item, `${i}-${j}`))}
              </div>
            ) : (
              renderItem(entry, String(i))
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
