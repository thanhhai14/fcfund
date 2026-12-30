"use client";
import { bankSource, displayTransactionNote, paymentSource, sourceLabels } from "@/lib/banking/source";
import { PagePin } from "@/components/page-pin";
import { ListPhoto } from "./list-photo";
import { ListViewport } from "@/components/list-viewport";
import { MoneyInput } from "@/components/money-input";

import { useMemo, useState } from "react";
import { CollectionPlaceholder, CollectionToolbar, ColumnVisibilityMenu, normalizeSearch, useColumnVisibility, useResponsiveView, type CollectionColumn } from "./collection-controls";
import { Disclosure } from "./disclosure";
import { MutationForm, PendingButton, SubmitButton } from "./mutation-form";
import { formatDate, formatMoney } from "@/lib/format";
import { softDeleteFinancialAction, updateFundTransactionAction } from "@/app/(app)/mutations";
import { MemberIdentity } from "./member-identity";
import { CompactDateRangeFilter } from "./compact-date-range-filter";
import { SearchableMemberSelect } from "./searchable-member-select";
import { Icon } from "./icon";

export type TransactionCollectionRow = {
  id: string;
  direction: "IN" | "OUT";
  kind: string;
  source: string;
  hasCreator: boolean;
  creatorName: string | null;
  importedAt: Date | null;
  emailReceivedAt: Date | null;
  amount: number;
  date: string;
  note: string | null;
  memberName: string | null;
  memberCode: string | null;
  memberId: string | null;
  avatarUpdatedAt: Date | null;
  categoryName: string | null;
  matchDate: string | null;
};

const KIND_LABELS: Record<string, string> = { MEMBER_PAYMENT: "Thành viên nộp", OTHER_INCOME: "Thu khác", EXPENSE: "Khoản chi", OPENING_BALANCE: "Số dư đầu kỳ", ADJUSTMENT: "Điều chỉnh" };
const TRANSACTION_COLUMNS: CollectionColumn[] = [
  { id: "content", label: "Nội dung", required: true }, { id: "category", label: "Danh mục" },
  { id: "source", label: "Nguồn" },
  { id: "date", label: "Ngày" }, { id: "member", label: "Thành viên" }, { id: "amount", label: "Số tiền" },
];

function TransactionSource({ row }: { row: TransactionCollectionRow }) {
  const source = paymentSource(row.source, row.hasCreator);
  const label = sourceLabels[source];
  const attributedTo = source === "AUTOMATIC" ? "Hệ thống" : row.creatorName ?? "—";
  return <span className="transaction-source"><strong>{label}</strong><small>{attributedTo}</small></span>;
}

function TransactionActions({ row, memberOptions }: { row: TransactionCollectionRow; memberOptions: Array<{ id: string; name: string }> }) {
  const automatic = bankSource(row.source);
  return <Disclosure label="•••" triggerTooltip="Thao tác giao dịch" className="row-disclosure">{automatic && <p className="panel-note">Nguồn: <TransactionSource row={row} /><br />Nhận: {row.emailReceivedAt ? new Date(row.emailReceivedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—"}<br />Ghi nhận: {row.importedAt ? new Date(row.importedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—"}</p>}<MutationForm action={updateFundTransactionAction} className="form-stack compact"><input type="hidden" name="id" value={row.id} />{automatic && <label>Thành viên<select name="memberId" defaultValue={row.memberId ?? ""}>{memberOptions.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>}<label>Số tiền<MoneyInput name="amount" defaultValue={row.amount} /></label><label>Ngày<input name="transactionDate" type="date" defaultValue={row.date} /></label><label>{row.kind === "ADJUSTMENT" ? "Lý do điều chỉnh" : "Ghi chú"}<input name="note" required={row.kind === "ADJUSTMENT"} defaultValue={row.note ?? ""} /></label><SubmitButton>Lưu thay đổi</SubmitButton></MutationForm><MutationForm action={softDeleteFinancialAction} confirmLabel="Xóa giao dịch" confirmMessage={`Xóa giao dịch ${row.direction === "IN" ? "thu" : "chi"} · ${row.memberName ?? row.categoryName ?? KIND_LABELS[row.kind]} · ${formatMoney(row.amount)} ngày ${formatDate(row.date)}? Số dư quỹ sẽ được tính lại.`}><input type="hidden" name="id" value={row.id} /><input type="hidden" name="entity" value="transaction" />{automatic && <label>Lý do hủy<input name="reason" required maxLength={500} /></label>}<PendingButton className="button danger wide small" pendingLabel="Đang xóa…">Xóa giao dịch</PendingButton></MutationForm></Disclosure>;
}

function TransactionCard({ row, canManage, memberOptions }: {
  row: TransactionCollectionRow;
  canManage: boolean;
  memberOptions: Array<{ id: string; name: string }>;
}) {
  const income = row.direction === "IN";
  const { memberName, memberId } = row;
  const hasMember = !!memberName && !!memberId;
  const summaryLabel = !income ? "Chi tiền" : row.kind === "MEMBER_PAYMENT" ? "Nộp tiền" : "Thu tiền";
  const title = displayTransactionNote(row)?.trim() || KIND_LABELS[row.kind] || (income ? "Khoản thu" : "Khoản chi");
  const category = row.categoryName?.trim();

  return <article className={`financial-card transaction-card ${row.direction.toLowerCase()}`}>
    <header>
      <div className="transaction-card-heading">
        {hasMember && <MemberIdentity memberId={memberId} name={memberName} avatarVersion={row.avatarUpdatedAt} compact />}
        <small>{hasMember && <span aria-hidden="true">– </span>}<time dateTime={row.date}>{formatDate(row.date)}</time></small>
      </div>
      {canManage && <TransactionActions row={row} memberOptions={memberOptions} />}
    </header>
    <div className="transaction-card-block">
      <h2>{title}</h2>
      {category && category !== title && <small>{category}</small>}
      {row.matchDate && <small>Trận ngày {formatDate(row.matchDate)}</small>}
    </div>
    <div className="transaction-card-block"><TransactionSource row={row} /></div>
    <footer>
      <strong>{summaryLabel}</strong>
      <strong className={income ? "money-in" : "money-out"}>{income ? "+" : "-"}{formatMoney(row.amount)}</strong>
    </footer>
  </article>;
}

export function TransactionsCollection({ header, rows, canManage, memberOptions, defaultDateFrom, defaultDateTo }: { header: React.ReactNode; rows: TransactionCollectionRow[]; canManage: boolean; memberOptions: Array<{ id: string; name: string }>; defaultDateFrom: string; defaultDateTo: string }) {
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("ALL");
  const [kind, setKind] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [member, setMember] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(defaultDateTo);
  const [sort, setSort] = useState("DATE_DESC");
  const [view, setView] = useResponsiveView("fcfund:transactions:view");
  const columns = useColumnVisibility("fcfund:transactions:columns", TRANSACTION_COLUMNS, ["source"]);
  const categories = useMemo(() => [...new Set(rows.flatMap((row) => row.categoryName ? [row.categoryName] : []))].sort((a, b) => a.localeCompare(b, "vi")), [rows]);
  const kinds = useMemo(() => [...new Set(rows.map((row) => row.kind))], [rows]);
  const filterMembers = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; code: string | null; avatarVersion: Date | null }>();
    for (const row of rows) {
      if (row.memberId && row.memberName) byId.set(row.memberId, {
        id: row.memberId, name: row.memberName, code: row.memberCode, avatarVersion: row.avatarUpdatedAt,
      });
    }
    return [...byId.values()].sort((a,b) => a.name.localeCompare(b.name, "vi"));
  }, [rows]);
  const filterCount = [direction, kind, category, source].filter(v => v !== "ALL").length + Number(!!member);
  const visible = useMemo(() => {
    const search = normalizeSearch(query);
    const result = rows.filter((row) => {
      if (search && !normalizeSearch(`${displayTransactionNote(row) ?? ""} ${row.memberName ?? ""} ${row.categoryName ?? ""}`).includes(search)) return false;
      if (direction !== "ALL" && row.direction !== direction) return false;
      if (kind !== "ALL" && row.kind !== kind) return false;
      if (source !== "ALL" && paymentSource(row.source, row.hasCreator) !== source) return false;
      if (category !== "ALL" && row.categoryName !== category) return false;
      if (member && row.memberId !== member) return false;
      if (dateFrom && row.date < dateFrom) return false;
      if (dateTo && row.date > dateTo) return false;
      return true;
    });
    result.sort((a, b) => {
      if (sort === "DATE_ASC") return a.date.localeCompare(b.date);
      if (sort === "AMOUNT_DESC") return b.amount - a.amount;
      if (sort === "AMOUNT_ASC") return a.amount - b.amount;
      if (sort === "MEMBER") return (a.memberName ?? "zzz").localeCompare(b.memberName ?? "zzz", "vi");
      return b.date.localeCompare(a.date);
    });
    return result;
  }, [category, dateFrom, dateTo, direction, kind, member, query, rows, sort, source]);
  const totals = useMemo(() => visible.reduce((result, row) => {
    result[row.direction === "IN" ? "income" : "expense"] += row.amount;
    return result;
  }, { income: 0, expense: 0 }), [visible]);

  return <>
    <PagePin finance>
      {header}
      <section className="mini-stat-grid" aria-live="polite">
        <article><span className="stat-icon green"><Icon name="money-bill-wave" /></span><div><small>Thực thu theo bộ lọc</small><strong>{formatMoney(totals.income)}</strong></div></article>
        <article><span className="stat-icon orange"><Icon name="transactions" /></span><div><small>Thực chi theo bộ lọc</small><strong>{formatMoney(totals.expense)}</strong></div></article>
        <article><span className="stat-icon green"><Icon name="wallet" /></span><div><small>Chênh lệch theo bộ lọc</small><strong className={totals.income - totals.expense < 0 ? "money-out" : "money-in"}>{formatMoney(totals.income - totals.expense)}</strong></div></article>
      </section>
      <CollectionToolbar photo={<ListPhoto rows={visible} isVisible={columns.isVisible} columns={TRANSACTION_COLUMNS} title="Thu & chi" period={[dateFrom && "Từ " + formatDate(dateFrom), dateTo && "Đến " + formatDate(dateTo)].filter(Boolean).join(" · ")}
        summary={columns.isVisible("amount") ? `Thu: ${formatMoney(totals.income)} · Chi: ${formatMoney(totals.expense)} · Chênh lệch: ${formatMoney(totals.income-totals.expense)}` : undefined}
        fields={{
          content: r => <>{displayTransactionNote(r) || (r.direction === "IN" ? "Khoản thu" : "Khoản chi")}{r.matchDate && <small>Trận ngày {formatDate(r.matchDate)}</small>}</>,
          category: r => (r.direction === "IN" ? "Thu · " : "Chi · ") + (r.categoryName ?? KIND_LABELS[r.kind] ?? r.kind),
          source: r => <TransactionSource row={r} />, date: r => formatDate(r.date),
          member: r => r.memberName && r.memberId ? <MemberIdentity memberId={r.memberId} name={r.memberName} avatarVersion={r.avatarUpdatedAt} compact /> : "—",
          amount: r => <strong className={r.direction === "IN" ? "money-in" : "money-out"}>{r.direction === "IN" ? "+" : "-"}{formatMoney(r.amount)}</strong>
        }} />} query={query} onQueryChange={setQuery} placeholder="Tìm nội dung, thành viên, danh mục..." count={visible.length} view={view} onViewChange={setView}>
        <CompactDateRangeFilter dateFrom={dateFrom} dateTo={dateTo} today={defaultDateTo} onChange={(range) => { setDateFrom(range.dateFrom); setDateTo(range.dateTo); }} />
        <Disclosure label={<><Icon name="list" /> Bộ lọc{filterCount > 0 && <b>{filterCount}</b>}</>} className="toolbar-filters transaction-filters">
          <div className="form-stack">
            <label>Thu / Chi<select value={direction} aria-label="Thu / Chi" onChange={(event) => setDirection(event.target.value)}><option value="ALL">Tất cả Thu/Chi</option><option value="IN">Khoản thu</option><option value="OUT">Khoản chi</option></select></label>
            <label>Loại giao dịch<select value={kind} aria-label="Loại giao dịch" onChange={(event) => setKind(event.target.value)}><option value="ALL">Mọi loại giao dịch</option>{kinds.map((value) => <option value={value} key={value}>{KIND_LABELS[value] ?? value}</option>)}</select></label>
            <label>Nguồn<select value={source} aria-label="Nguồn" onChange={(event) => setSource(event.target.value)}><option value="ALL">Mọi nguồn</option>{Object.entries(sourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Danh mục<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="ALL">Mọi danh mục</option>{categories.map((value) => <option key={value}>{value}</option>)}</select></label>
            <SearchableMemberSelect key={resetKey} name="filterMember" options={filterMembers}
              emptyLabel="Mọi thành viên" placeholder="Tìm tên hoặc mã…" defaultValue={member} onSelectionChange={setMember} />
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => {
                setCategory("ALL"); setKind("ALL"); setDirection("ALL"); setMember(""); setSource("ALL"); setResetKey(n => n + 1);
              }}>Đặt lại</button>
              <button type="button" className="button primary" onClick={event => event.currentTarget.closest("details")?.removeAttribute("open")}>Xem {visible.length} kết quả</button>
            </div>
          </div>
        </Disclosure>
        <select value={sort} aria-label="Sắp xếp" onChange={(event) => setSort(event.target.value)}><option value="DATE_DESC">Mới nhất</option><option value="DATE_ASC">Cũ nhất</option><option value="AMOUNT_DESC">Tiền cao nhất</option><option value="AMOUNT_ASC">Tiền thấp nhất</option><option value="MEMBER">Tên thành viên</option></select>
        {view === "list" && <ColumnVisibilityMenu columns={TRANSACTION_COLUMNS} hidden={columns.hidden} onToggle={columns.toggle} onReset={columns.reset} />}
      </CollectionToolbar>
    </PagePin>
    {!view ? <CollectionPlaceholder /> : view === "list" ? <article className="panel table-panel"><ListViewport className="data-table-wrap" followPage><table className="data-table ledger-list"><thead><tr><th>{columns.compact ? "Giao dịch" : "Nội dung"}</th>{!columns.compact && columns.isVisible("category") && <th>Danh mục</th>}{columns.isVisible("source") && <th>Nguồn</th>}{!columns.compact && columns.isVisible("date") && <th>Ngày</th>}{!columns.compact && columns.isVisible("member") && <th>Thành viên</th>}{columns.isVisible("amount") && <th className="align-right">Số tiền</th>}{canManage && <th aria-label="Thao tác" />}</tr></thead><tbody>{visible.map((row) => <tr key={row.id}><td>{columns.compact && columns.isVisible("member") && row.memberName && <MemberIdentity compact name={row.memberName} memberId={row.memberId} avatarVersion={row.avatarUpdatedAt} />}<strong>{displayTransactionNote(row) || (row.direction === "IN" ? "Khoản thu" : "Khoản chi")}</strong>{columns.compact && <small>{[columns.isVisible("date") && formatDate(row.date), columns.isVisible("category") && (row.categoryName || KIND_LABELS[row.kind] || row.kind)].filter(Boolean).join(" · ")}</small>}{row.matchDate && <small>Trận ngày {formatDate(row.matchDate)}</small>}</td>{!columns.compact && columns.isVisible("category") && <td><span className={`direction-pill ${row.direction.toLowerCase()}`}>{row.direction === "IN" ? "Thu" : "Chi"} · {row.categoryName ?? KIND_LABELS[row.kind] ?? row.kind}</span></td>}{columns.isVisible("source") && <td><TransactionSource row={row} /></td>}{!columns.compact && columns.isVisible("date") && <td>{formatDate(row.date)}</td>}{!columns.compact && columns.isVisible("member") && <td>{row.memberName && row.memberId ? <MemberIdentity memberId={row.memberId} name={row.memberName} avatarVersion={row.avatarUpdatedAt} compact /> : "—"}</td>}{columns.isVisible("amount") && <td className="align-right"><strong className={row.direction === "IN" ? "money-in" : "money-out"}>{row.direction === "IN" ? "+" : "-"}{formatMoney(row.amount)}</strong></td>}{canManage && <td><TransactionActions row={row} memberOptions={memberOptions} /></td>}</tr>)}</tbody></table></ListViewport></article> : (
      <div className="financial-card-grid">{visible.map((row) => (
        <TransactionCard key={row.id} row={row} canManage={canManage} memberOptions={memberOptions} />
      ))}</div>
    )}
    {!visible.length && <div className="panel collection-empty">Không có giao dịch phù hợp.</div>}
  </>;
}
