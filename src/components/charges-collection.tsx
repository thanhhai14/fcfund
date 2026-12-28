"use client";
import { PagePin } from "@/components/page-pin";
import { ListPhoto } from "./list-photo";
import { ListViewport } from "@/components/list-viewport";
import { MoneyInput } from "@/components/money-input";

import { useMemo, useState } from "react";
import { CollectionPlaceholder, CollectionToolbar, ColumnVisibilityMenu, normalizeSearch, useColumnVisibility, useResponsiveView, type CollectionColumn } from "./collection-controls";
import { Disclosure } from "./disclosure";
import { Icon } from "./icon";
import { MutationForm, PendingButton, SubmitButton } from "./mutation-form";
import { formatDate, formatMoney } from "@/lib/format";
import { softDeleteFinancialAction, updateMemberChargeAction } from "@/app/(app)/mutations";
import { MemberIdentity } from "./member-identity";
import { CompactDateRangeFilter } from "./compact-date-range-filter";

export type ChargeCollectionRow = {
  id: string;
  memberName: string;
  memberId: string;
  avatarUpdatedAt: Date | null;
  typeName: string;
  iconName: string;
  color: string | null;
  source: string;
  date: string;
  quantity: number;
  unitAmount: number;
  totalAmount: number;
  note: string | null;
};

const SOURCE_LABELS: Record<string, string> = { AUTO_MONTHLY: "Theo tháng", MANUAL: "Nhập tay", MATCH: "Trận đấu", ADJUSTMENT: "Điều chỉnh" };
const CHARGE_COLUMNS: CollectionColumn[] = [
  { id: "member", label: "Thành viên", required: true }, { id: "source", label: "Nguồn phát sinh" },
  { id: "date", label: "Ngày" }, { id: "type", label: "Loại thu" },
  { id: "quantity", label: "Số lượng" }, { id: "amount", label: "Số tiền" },
];

function ChargeTypeBadge({ row }: { row: ChargeCollectionRow }) {
  return <span className="category-pill charge-type-badge" style={{ borderLeftColor: row.color ?? undefined }}>
    <span style={{ color: row.color ?? undefined }}><Icon name={row.iconName} /></span>
    {row.typeName}
  </span>;
}

function ChargeActions({ row }: { row: ChargeCollectionRow }) {
  return <Disclosure label="•••" triggerTooltip="Thao tác khoản phải thu" className="row-disclosure">
    <MutationForm action={updateMemberChargeAction} className="form-stack compact">
      <input type="hidden" name="id" value={row.id} />
      <label>Số lượng<input name="quantity" type="number" min="1" defaultValue={row.quantity} /></label>
      <label>Đơn giá<MoneyInput name="unitAmount" allowZero defaultValue={row.unitAmount} /></label>
      <label>Ngày<input name="chargeDate" type="date" defaultValue={row.date} /></label>
      <label>Ghi chú<input name="note" defaultValue={row.note ?? ""} /></label>
      <SubmitButton>Lưu thay đổi</SubmitButton>
    </MutationForm>
    <MutationForm action={softDeleteFinancialAction} confirmLabel="Xóa khoản phải thu" confirmMessage={`Xóa khoản ${row.typeName} của ${row.memberName} · ${formatMoney(row.totalAmount)} ngày ${formatDate(row.date)}? Công nợ sẽ được tính lại.`}><input type="hidden" name="id" value={row.id} /><input type="hidden" name="entity" value="charge" /><PendingButton className="button danger wide small" pendingLabel="Đang xóa…">Xóa khoản này</PendingButton></MutationForm>
  </Disclosure>;
}

export function ChargesCollection({ header, rows, canManage, defaultDateFrom, defaultDateTo }: { header: React.ReactNode; rows: ChargeCollectionRow[]; canManage: boolean; defaultDateFrom: string; defaultDateTo: string }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(defaultDateTo);
  const [sort, setSort] = useState("DATE_DESC");
  const [view, setView] = useResponsiveView("fcfund:charges:view");
  const columns = useColumnVisibility("fcfund:charges:columns", CHARGE_COLUMNS, ["source"]);
  const types = useMemo(() => [...new Set(rows.map((row) => row.typeName))].sort((a, b) => a.localeCompare(b, "vi")), [rows]);
  const visible = useMemo(() => {
    const search = normalizeSearch(query);
    const result = rows.filter((row) => {
      if (search && !normalizeSearch(`${row.memberName} ${row.note ?? ""}`).includes(search)) return false;
      if (type !== "ALL" && row.typeName !== type) return false;
      if (source !== "ALL" && row.source !== source) return false;
      if (dateFrom && row.date < dateFrom) return false;
      if (dateTo && row.date > dateTo) return false;
      return true;
    });
    result.sort((a, b) => {
      if (sort === "DATE_ASC") return a.date.localeCompare(b.date);
      if (sort === "NAME") return a.memberName.localeCompare(b.memberName, "vi");
      if (sort === "AMOUNT_DESC") return b.totalAmount - a.totalAmount;
      if (sort === "AMOUNT_ASC") return a.totalAmount - b.totalAmount;
      if (sort === "QUANTITY") return b.quantity - a.quantity;
      return b.date.localeCompare(a.date);
    });
    return result;
  }, [dateFrom, dateTo, query, rows, sort, source, type]);

  return <>
    <PagePin finance>
      {header}
      <section className="mini-stat-grid" aria-label="Khoản phải thu theo bộ lọc" aria-live="polite">
        <article><span className="stat-icon green"><Icon name="receipt" /></span><div><small>Khoản theo bộ lọc</small><strong>{visible.length}</strong></div></article>
        <article><span className="stat-icon orange"><Icon name="coins" /></span><div><small>Tổng phát sinh theo bộ lọc</small><strong>{formatMoney(visible.reduce((sum, row) => sum + row.totalAmount, 0))}</strong></div></article>
        <article><span className="stat-icon green"><Icon name="users" /></span><div><small>Thành viên có phát sinh</small><strong>{new Set(visible.map(row => row.memberId)).size}</strong></div></article>
      </section>
      <CollectionToolbar photo={<ListPhoto rows={visible} isVisible={columns.isVisible} columns={CHARGE_COLUMNS} title="Khoản phải thu" period={[dateFrom && "Từ " + formatDate(dateFrom), dateTo && "Đến " + formatDate(dateTo)].filter(Boolean).join(" · ")}
        summary={columns.isVisible("amount") ? "Tổng cộng: " + formatMoney(visible.reduce((sum,r) => sum+r.totalAmount,0)) : undefined}
        fields={{
          member: r => <MemberIdentity compact memberId={r.memberId} name={r.memberName} avatarVersion={r.avatarUpdatedAt} />,
          source: r => SOURCE_LABELS[r.source] ?? r.source, date: r => formatDate(r.date),
          type: r => <ChargeTypeBadge row={r} />, quantity: r => r.quantity,
          amount: r => <strong className="money-out">{formatMoney(r.totalAmount)}</strong>
        }} />} query={query} onQueryChange={setQuery} placeholder="Tìm thành viên hoặc ghi chú..." count={visible.length} view={view} onViewChange={setView}>
        <select value={type} aria-label="Loại thu" onChange={(event) => setType(event.target.value)}><option value="ALL">Mọi loại thu</option>{types.map((name) => <option key={name}>{name}</option>)}</select>
        <select value={source} aria-label="Nguồn phát sinh" onChange={(event) => setSource(event.target.value)}><option value="ALL">Mọi nguồn</option>{Object.entries(SOURCE_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
        <CompactDateRangeFilter dateFrom={dateFrom} dateTo={dateTo} today={defaultDateTo} onChange={(range) => { setDateFrom(range.dateFrom); setDateTo(range.dateTo); }} />
        <select value={sort} aria-label="Sắp xếp" onChange={(event) => setSort(event.target.value)}><option value="DATE_DESC">Mới nhất</option><option value="DATE_ASC">Cũ nhất</option><option value="NAME">Tên thành viên</option><option value="AMOUNT_DESC">Tiền cao nhất</option><option value="AMOUNT_ASC">Tiền thấp nhất</option><option value="QUANTITY">Số lần nhiều nhất</option></select>
        {view === "list" && <ColumnVisibilityMenu columns={CHARGE_COLUMNS} hidden={columns.hidden} onToggle={columns.toggle} onReset={columns.reset} />}
      </CollectionToolbar>
    </PagePin>
    {!view ? <CollectionPlaceholder /> : view === "list" ? <article className="panel table-panel"><ListViewport className="data-table-wrap" followPage><table className="data-table ledger-list charges-list-table"><thead><tr><th>Thành viên</th>{columns.isVisible("source") && <th>Nguồn phát sinh</th>}{!columns.compact && columns.isVisible("date") && <th>Ngày</th>}{!columns.compact && columns.isVisible("type") && <th>Loại thu</th>}{!columns.compact && columns.isVisible("quantity") && <th className="align-right">Số lượng</th>}{columns.isVisible("amount") && <th className="align-right">Số tiền</th>}{canManage && <th aria-label="Thao tác" />}</tr></thead><tbody>{visible.map((row) => <tr key={row.id}><td><MemberIdentity memberId={row.memberId} name={row.memberName} avatarVersion={row.avatarUpdatedAt} compact secondary={columns.compact && [
  columns.isVisible("type") && row.typeName, columns.isVisible("quantity") && "×" + row.quantity,
  columns.isVisible("date") && formatDate(row.date),
].filter(Boolean).join(" · ")} /></td>{columns.isVisible("source") && <td>{SOURCE_LABELS[row.source] ?? row.source}</td>}{!columns.compact && columns.isVisible("date") && <td>{formatDate(row.date)}</td>}{!columns.compact && columns.isVisible("type") && <td><ChargeTypeBadge row={row} /></td>}{!columns.compact && columns.isVisible("quantity") && <td className="align-right">×{row.quantity}</td>}{columns.isVisible("amount") && <td className="align-right"><strong className="money-out">{formatMoney(row.totalAmount)}</strong></td>}{canManage && <td><ChargeActions row={row} /></td>}</tr>)}</tbody></table></ListViewport></article> : <div className="financial-card-grid">{visible.map((row) => <article className="financial-card" key={row.id}><header><MemberIdentity memberId={row.memberId} name={row.memberName} avatarVersion={row.avatarUpdatedAt} secondary={`${SOURCE_LABELS[row.source] ?? row.source} · ${formatDate(row.date)}`} />{canManage && <ChargeActions row={row} />}</header><ChargeTypeBadge row={row} /><p>{row.note || "Không có ghi chú"}</p><footer><span>{row.quantity} × {formatMoney(row.unitAmount)}</span><strong className="money-out">{formatMoney(row.totalAmount)}</strong></footer></article>)}</div>}
    {!visible.length && <div className="panel collection-empty">Không có khoản phải thu phù hợp.</div>}
  </>;
}
