import { ChevronRight } from "lucide-react";
import { useId, useState, type ElementType, type ReactNode } from "react";

export interface AccordionItemProps {
  /** The text of the button that opens and closes the section. */
  heading: ReactNode;
  /** Small text at the right of the heading, e.g. a count. */
  meta?: ReactNode;
  /** Start open. Default true. */
  defaultOpen?: boolean;
  /** Heading level of the button's heading (2 to 6). Default 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** The section's content. */
  children?: ReactNode;
}

/** One collapsible section: a heading button that shows and hides its content. Stack several for an accordion. */
export function AccordionItem({ heading, meta, defaultOpen = true, headingLevel = 3, children }: AccordionItemProps) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const Heading = `h${headingLevel}` as ElementType;
  return (
    <div className="rgl-accordion__item" data-open={open || undefined}>
      <Heading className="rgl-accordion__heading">
        <button type="button" className="rgl-accordion__button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          <ChevronRight size={16} aria-hidden="true" className="rgl-accordion__chevron" />
          <span className="rgl-accordion__label">{heading}</span>
          {meta !== undefined ? <span className="rgl-accordion__meta">{meta}</span> : null}
        </button>
      </Heading>
      <div id={id} className="rgl-accordion__content" hidden={!open}>
        {children}
      </div>
    </div>
  );
}

/** A list of `AccordionItem`s that reads as one group, with a rule between items. Each item opens on its own. */
export function Accordion({ children, className }: { children?: ReactNode; className?: string }) {
  return <div className={["rgl-accordion", className].filter(Boolean).join(" ")}>{children}</div>;
}
