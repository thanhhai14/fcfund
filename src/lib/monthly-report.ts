import "server-only";

import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { memberCharges } from "@/db/schema";

type Member = { id: string; name: string; code?: string; avatarUpdatedAt: Date | null };
type ChargeType = { id: string; name: string; iconName: string; color: string | null; reportAsIcon: boolean; isActive: boolean };

// Use the original charge date. Carry-forward and payments belong only to the balance report.
export async function monthlyReport(clubId: string, start: string, end: string, roster: Member[], definitions: ChargeType[]) {
  const rows = await db.select({
    memberId: memberCharges.memberId, typeId: memberCharges.chargeTypeId,
    quantity: memberCharges.quantity, amount: memberCharges.totalAmount,
  }).from(memberCharges).where(and(
    eq(memberCharges.clubId, clubId), isNull(memberCharges.deletedAt),
    gte(memberCharges.chargeDate, start), lt(memberCharges.chargeDate, end),
  ));
  const totals = new Map(roster.map(m => [m.id, 0]));
  const used = new Set<string>();
  const cells = new Map<string, { typeId: string; quantity: number; total: number }>();
  let total = 0;
  for (const row of rows) {
    if (!totals.has(row.memberId)) continue;
    used.add(row.typeId);
    const key = row.memberId + "|" + row.typeId;
    const cell = cells.get(key) ?? { typeId: row.typeId, quantity: 0, total: 0 };
    cell.quantity += row.quantity;
    cell.total += row.amount;
    cells.set(key, cell);
    totals.set(row.memberId, totals.get(row.memberId)! + row.amount);
    total += row.amount;
  }
  const types = definitions.filter(t => t.isActive || used.has(t.id))
    .map(({ id, name, iconName, color, reportAsIcon }) => ({ id, name, iconName, color, reportAsIcon }));
  const members = roster.map(m => ({
    id: m.id, name: m.name, code: m.code, avatarVersion: m.avatarUpdatedAt?.getTime() ?? null,
    total: totals.get(m.id)!, cells: types.flatMap(t => cells.get(m.id + "|" + t.id) ?? []),
  }));
  return { total, types, members };
}
