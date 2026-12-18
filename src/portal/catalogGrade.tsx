import type { ReactElement } from "react";
import type { CatalogGrade } from "../catalog/grade";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface CatalogGradeCardProps {
  /** From `gradeCatalog(catalog, findings)`. */
  grade: CatalogGrade;
  /** A dataset's title from its id ("" is the catalog itself). */
  titleOf: (id: string) => string;
  /** Heading level for its title. */
  headingLevel?: 3 | 4;
}

/** The catalog's automatic grade, with each area's letter and what kept it from an A. */
export function CatalogGradeCard({ grade, titleOf, headingLevel = 3 }: CatalogGradeCardProps): ReactElement {
  const t = useT();
  const H = `h${headingLevel}` as "h3" | "h4";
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
          <p className="rgl-grade__note rgl-muted">{t("portal.grade.partial")}</p>
        </div>
      </div>
      <ul className="rgl-grade__areas">
        {grade.areas.map((a) => (
          <li key={a.area} className="rgl-grade__area">
            <span className="rgl-grade__areaname">{t(`portal.grade.area_${a.area}` as MessageKey)}</span>
            <span className={`rgl-grade__arealetter rgl-grade__letter--${a.grade.toLowerCase()}`}>{a.grade}</span>
            <ul className="rgl-grade__notes">
              {a.notes.length ? (
                a.notes.map((n) => (
                  <li key={n.note}>
                    {t(`portal.grade.${n.note}` as MessageKey, { n: n.datasets.length })}
                    {n.datasets.length ? <span className="rgl-muted"> ({names(n.datasets)})</span> : null}
                  </li>
                ))
              ) : (
                <li className="rgl-muted">{t("portal.grade.allGood")}</li>
              )}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
