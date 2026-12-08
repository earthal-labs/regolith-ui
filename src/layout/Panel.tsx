import { ChevronDown, X } from "lucide-react";
import { useId, useState, type ElementType, type ReactNode } from "react";

export interface PanelProps {
  heading?: ReactNode;
  /** Heading level. Default 2. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** A line under the heading. */
  description?: ReactNode;
  /** Buttons or other controls shown at the right of the header. */
  actions?: ReactNode;
  /** Show a close button that calls this. */
  onClose?: () => void;
  /** Let the reader fold the body away. */
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  /** Pinned below the scrolling body. */
  footer?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** A titled container with optional close and collapse, the building block of sidebars and tool panels. */
export function Panel({
  heading,
  headingLevel = 2,
  description,
  actions,
  onClose,
  collapsible,
  defaultCollapsed = false,
  footer,
  className,
  children,
}: PanelProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const bodyId = useId();
  const headingId = useId();
  const Heading = `h${headingLevel}` as ElementType;
  const showHeader = heading || actions || onClose;
  return (
    <section className={["rgl-panel rgl-panel--framed", className].filter(Boolean).join(" ")} data-collapsed={collapsed || undefined}>
      {showHeader ? (
        <header className="rgl-panel__header">
          <div className="rgl-panel__heading">
            {heading ? (
              <Heading className="rgl-panel__title" id={headingId}>
                {collapsible ? (
                  <button type="button" className="rgl-panel__toggle" aria-expanded={!collapsed} aria-controls={bodyId} onClick={() => setCollapsed((c) => !c)}>
                    <ChevronDown aria-hidden="true" size={16} className="rgl-panel__chevron" />
                    {heading}
                  </button>
                ) : (
                  heading
                )}
              </Heading>
            ) : null}
            {description && !collapsed ? <p className="rgl-muted rgl-panel__description">{description}</p> : null}
          </div>
          {actions}
          {onClose ? (
            <button type="button" className="rgl-icon-button" onClick={onClose} aria-label="Close panel">
              <X aria-hidden="true" size={18} />
            </button>
          ) : null}
        </header>
      ) : null}
      {/* Focusable so keyboard users can scroll a long panel. */}
      <div
        id={bodyId}
        className="rgl-panel__body"
        hidden={collapsed}
        tabIndex={0}
        role="region"
        aria-labelledby={heading ? headingId : undefined}
        aria-label={heading ? undefined : "Panel"}
      >
        {children}
      </div>
      {footer && !collapsed ? <footer className="rgl-panel__footer">{footer}</footer> : null}
    </section>
  );
}
