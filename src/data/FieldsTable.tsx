import type { ReactElement } from "react";
import type { TableColumn } from "../catalog/types";

export interface FieldsTableProps {
  /** The table's columns: name, type and description each. */
  columns: TableColumn[];
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A collection's columns (name, type, description) from its `table:columns`, as a compact table. */
export function FieldsTable({ columns, className }: FieldsTableProps): ReactElement {
  return (
    <table className={["rgl-table rgl-table--compact", className].filter(Boolean).join(" ")}>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Type</th>
          <th scope="col">Description</th>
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
