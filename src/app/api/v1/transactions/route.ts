import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { fundCategories, fundTransactions, members } from "@/db/schema";
import { getTransactionExport } from "@/lib/transaction-export";

export const runtime = "nodejs";

export function GET(request: Request) {
  return getTransactionExport(request, {
    key: process.env.TRANSACTIONS_EXPORT_API_KEY,
    clubId: process.env.TRANSACTIONS_EXPORT_CLUB_ID,
    read: async ({ clubId, from, to, limit }) => db.select({
      id: fundTransactions.id,
      transactionDate: fundTransactions.transactionDate,
      direction: fundTransactions.direction,
      kind: fundTransactions.kind,
      amount: fundTransactions.amount,
      categoryName: fundCategories.name,
      memberName: members.fullName,
      source: fundTransactions.source,
    }).from(fundTransactions)
      .leftJoin(fundCategories, and(eq(fundCategories.id, fundTransactions.categoryId), eq(fundCategories.clubId, clubId)))
      .leftJoin(members, and(eq(members.id, fundTransactions.memberId), eq(members.clubId, clubId)))
      .where(and(eq(fundTransactions.clubId, clubId), isNull(fundTransactions.deletedAt),
        gte(fundTransactions.transactionDate, from), lte(fundTransactions.transactionDate, to)))
      .orderBy(desc(fundTransactions.transactionDate), desc(fundTransactions.createdAt), desc(fundTransactions.id))
      .limit(limit),
  });
}
