import { AlertCircle, ChevronDown } from "lucide-react";
import { useId, useState, type ElementType, type ReactElement, type ReactNode } from "react";
import { useT } from "../i18n/I18n";

export interface FormSection {
  id: string;
  title: string;
  /** A small icon before the title (a severity, a status). */
  icon?: ReactNode;
  /** What the section holds now, in a few words, shown while it is closed ("Not set" when empty). */
  preview?: string | null;
  /** Something in it needs fixing: it says so while closed. */
  invalid?: boolean;
  children: ReactNode;
}

export interface FormSectionsProps {
  /** The sections, each with a title, a short preview of its value and its fields. */
  sections: FormSection[];
  /** The section open at first. Default none: every section starts closed. */
  defaultOpen?: string | null;
  /** Level of the section headings. Default 3. */
  headingLevel?: 2 | 3 | 4;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A long form as a stack of sections, one open at a time: each closed one shows its name and what it holds now, so a
 * person opens only what they want to change.
 */
export function FormSections({ sections, defaultOpen = null, headingLevel = 3, className }: FormSectionsProps): ReactElement {
  const t = useT();
  const [open, setOpen] = useState<string | null>(defaultOpen);
  const base = useId();
  const H = `h${headingLevel}` as ElementType;
  return (
    <div className={["rgl-formsections", className].filter(Boolean).join(" ")}>
      {sections.map((s) => {
        const on = open === s.id;
        const panel = `${base}-${s.id}`;
        return (
          <section key={s.id} className="rgl-formsections__item" data-open={on || undefined} data-invalid={s.invalid || undefined}>
            <H className="rgl-formsections__heading">
              <button type="button" className="rgl-formsections__button" aria-expanded={on} aria-controls={panel} onClick={() => setOpen(on ? null : s.id)}>
                {s.icon ? <span className="rgl-formsections__icon">{s.icon}</span> : null}
                <span className="rgl-formsections__title">{s.title}</span>
                {!on ? (
                  <span className="rgl-formsections__preview">
                    {s.invalid ? <AlertCircle size={14} aria-label={t("form.needsFixing")} /> : null}
                    <span className="rgl-formsections__previewtext">{s.preview?.trim() || t("form.notSet")}</span>
                  </span>
                ) : null}
                <ChevronDown size={18} aria-hidden="true" className="rgl-formsections__chevron" />
              </button>
            </H>
            <div id={panel} className="rgl-formsections__panel" hidden={!on}>
              {s.children}
            </div>
          </section>
        );
      })}
    </div>
  );
}
