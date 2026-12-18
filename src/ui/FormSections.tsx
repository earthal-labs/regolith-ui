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
  /** The group it belongs to. Sections in a row with the same group sit together in their own box, under its name. */
  group?: string;
  children: ReactNode;
}

export interface FormSectionsProps {
  /** The sections, each with a title, a short preview of its value and its fields. */
  sections: FormSection[];
  /** The section open at first. Default none: every section starts closed. */
  defaultOpen?: string | null;
  /** Level of the section headings, or of the group headings when sections are grouped (sections then one below). Default 3. */
  headingLevel?: 2 | 3 | 4;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A long form as a stack of sections, one open at a time: each closed one shows its name and what it holds now, so a
 * person opens only what they want to change. Sections with a `group` are boxed by group, each under its name, so a
 * long settings page reads as a few topics rather than one list.
 */
export function FormSections({ sections, defaultOpen = null, headingLevel = 3, className }: FormSectionsProps): ReactElement {
  const t = useT();
  const [open, setOpen] = useState<string | null>(defaultOpen);
  const base = useId();
  const grouped = sections.some((s) => s.group);
  const H = `h${grouped ? headingLevel + 1 : headingLevel}` as ElementType;
  const G = `h${headingLevel}` as ElementType;
  const item = (s: FormSection) => {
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
  };
  const cls = ["rgl-formsections", className].filter(Boolean).join(" ");
  if (!grouped) return <div className={cls}>{sections.map(item)}</div>;
  // Runs of sections with the same group, in order.
  const runs: { group?: string; sections: FormSection[] }[] = [];
  for (const s of sections) {
    const last = runs.at(-1);
    if (last && last.group === s.group) last.sections.push(s);
    else runs.push({ group: s.group, sections: [s] });
  }
  return (
    <div className={["rgl-formsections__groups", className].filter(Boolean).join(" ")}>
      {runs.map((r, i) => (
        <section key={`${r.group ?? ""}-${i}`} className="rgl-formsections__group" aria-labelledby={r.group ? `${base}-g${i}` : undefined}>
          {r.group ? (
            <G id={`${base}-g${i}`} className="rgl-formsections__grouptitle">
              {r.group}
            </G>
          ) : null}
          <div className="rgl-formsections">{r.sections.map(item)}</div>
        </section>
      ))}
    </div>
  );
}
