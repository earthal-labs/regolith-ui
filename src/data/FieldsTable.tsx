import type { ReactElement } from "react";
import type { TableColumn } from "../catalog/types";
import { useT } from "../i18n/I18n";

export interface FieldsTableProps {
  /** The table's columns: name, type and description each. */
  columns: TableColumn[];
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A collection's columns (name, type, description) from its `table:columns`, as a compact table. */
export function FieldsTable({ columns, className }: FieldsTableProps): ReactElement {
  const t = useT();
  return (
    <table className={["rgl-table rgl-table--compact", className].filter(Boolean).join(" ")}>
      <thead>
        <tr>
          <th scope="col">{t("fields.name")}</th>
          <th scope="col">{t("fields.type")}</th>
          <th scope="col">{t("fields.description")}</th>
        </tr>
      </thead>
      <tbody>
        {columns.map((col) => (
          <tr key={col.name}>
            <th scope="row">
              <code>{col.name}</code>
            </th>
            <td>{col.type}</td>
            <td>{col.description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
