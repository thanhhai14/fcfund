import type { ReactNode } from "react";
import type { CollectionColumn } from "./collection-controls";
import { ReportImageExporter } from "./report-image-exporter";

type Props<T> = {
  title: string;
  period?: string;
  rows: T[];
  columns: CollectionColumn[];
  isVisible: (id: string) => boolean;
  fields: Record<string, (row: T, index: number) => ReactNode>;
  summary?: string;
};

function Grid<T extends {id: string}>({ rows, columns, fields, summary }: Props<T>) {
  return <table className="photo-grid">
    <thead><tr>{columns.map(c => <th key={c.id}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((row,i) => <tr key={row.id}>
      {columns.map(c => <td key={c.id} data-field={c.id}>{fields[c.id](row,i) ?? "—"}</td>)}
    </tr>)}</tbody>
    {summary && <tfoot><tr><td colSpan={columns.length}>{summary}</td></tr></tfoot>}
  </table>;
}

export function ListPhoto<T extends {id: string}>(props: Props<T>) {
  const columns = props.columns.filter(c => props.isVisible(c.id));
  return <ReportImageExporter title={props.title} disabled={!props.rows.length}
    subtitle={[props.period, props.rows.length + " dòng"].filter(Boolean).join(" · ")}
    width={Math.max(1060, 400 + columns.length * 136)} filename={props.title + ".png"}>
    <Grid {...props} columns={columns} />
  </ReportImageExporter>;
}
