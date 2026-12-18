import type { ReactElement, ReactNode } from "react";
import type { CatalogGrade, GradeArea, GradeNote } from "../catalog/grade";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";
import { FormSections, type FormSection } from "../ui/FormSections";

export interface CatalogGradeCardProps {
  /** From `gradeCatalog(catalog, findings)`. */
  grade: CatalogGrade;
  /** A dataset's title from its id ("" is the catalog itself). */
  titleOf: (id: string) => string;
  /** Heading level for its title. */
  headingLevel?: 3 | 4;
  /**
   * The check's findings, each kind as a section to open, under the area it counts against. With them, the card is the
   * whole health report: the area's "Check warnings" line gives way to the findings themselves.
   */
  findings?: Partial<Record<GradeArea, FormSection[]>>;
  /** An action beside a note, such as a button that fixes it. */
  fixes?: Partial<Record<GradeNote, ReactNode>>;
  /** A line under the intro, such as how many warnings and notes the check found. */
  summary?: ReactNode;
}

const CHECK_NOTES: GradeNote[] = ["validatorWarnings", "validatorWarningsMost"];

/** The catalog's grade, with each area's letter, what kept it from an A and, when given, the check's own findings. */
export function CatalogGradeCard({ grade, titleOf, headingLevel = 3, findings, fixes, summary }: CatalogGradeCardProps): ReactElement {
  const t = useT();
  const H = `h${headingLevel}` as "h3" | "h4";
  const sub = Math.min(headingLevel + 1, 4) as 4;
  const names = (ids: string[]) => {
    const list = ids.map(titleOf);
    return list.length > 3 ? `${list.slice(0, 3).join(", ")} …` : list.join(", ");
  };
  return (
    <div className="rgl-grade">
      <div className="rgl-grade__head">
        <span
          className={`rgl-grade__letter rgl-grade__letter--${grade.grade.toLowerCase()}`}
          role="img"
          aria-label={t("portal.grade.letter", { grade: grade.grade })}
        >
          {grade.grade}
        </span>
        <div className="rgl-grade__intro">
          <H className="rgl-grade__title">{t("portal.grade.title")}</H>
          {grade.ceiling ? <p className="rgl-grade__note">{t(`portal.grade.ceiling${grade.ceiling}` as MessageKey)}</p> : null}
          <p className="rgl-grade__note rgl-muted">{t(findings ? "portal.grade.partialWithChecks" : "portal.grade.partial")}</p>
          {summary ? <p className="rgl-grade__note rgl-grade__summary">{summary}</p> : null}
        </div>
      </div>
      <ul className="rgl-grade__areas">
        {grade.areas.map((a) => {
          const notes = findings ? a.notes.filter((n) => !CHECK_NOTES.includes(n.note)) : a.notes;
          const checks = findings?.[a.area] ?? [];
          return (
            <li key={a.area} className="rgl-grade__area">
              <span className="rgl-grade__areaname">{t(`portal.grade.area_${a.area}` as MessageKey)}</span>
              <span className={`rgl-grade__arealetter rgl-grade__letter--${a.grade.toLowerCase()}`}>{a.grade}</span>
              <ul className="rgl-grade__notes">
                {notes.map((n) => (
                  <li key={n.note}>
                    {t(`portal.grade.${n.note}` as MessageKey, { n: n.datasets.length })}
                    {n.datasets.length ? <span className="rgl-muted"> ({names(n.datasets)})</span> : null}
                    {fixes?.[n.note] ? <div className="rgl-grade__fix">{fixes[n.note]}</div> : null}
                  </li>
                ))}
                {!notes.length && !checks.length ? <li className="rgl-muted">{t("portal.grade.allGood")}</li> : null}
              </ul>
              {checks.length ? <FormSections className="rgl-health rgl-grade__checks" headingLevel={sub} sections={checks} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
