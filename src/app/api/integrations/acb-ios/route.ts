import { createHash, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { acbEmailSettings, members } from "@/db/schema";
import { parseAcbNotification } from "@/lib/acb-notification-parser";

export const runtime = "nodejs";

const bodySchema = z.object({ notification: z.string().trim().min(1).max(4096) });

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function POST(request: Request) {
  const key = process.env.ACB_IOS_API_KEY;
  const clubId = z.uuid().safeParse(process.env.ACB_IOS_CLUB_ID);
  const authorization = request.headers.get("authorization");
  if (!key || !/^[a-f0-9]{64}$/i.test(key) || !clubId.success || !authorization
    || !timingSafeEqual(digest(authorization), digest("Bearer " + key))) {
    return Response.json({ status: "UNAUTHORIZED" }, { status: 401 });
  }

  const reader = request.body?.getReader();
  if (!reader) return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 });
  const decoder = new TextDecoder();
  let raw = "";
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel().catch(() => undefined);
      return Response.json({ status: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    }
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 }); }
  const input = bodySchema.safeParse(json);
  if (!input.success) return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 });

  const payment = parseAcbNotification(input.data.notification);
  if (!payment) return Response.json({ status: "IGNORED", reason: "INVALID_CREDIT_OR_REFERENCE" });

  const [settings] = await db.select({ account: acbEmailSettings.accountPattern })
    .from(acbEmailSettings).where(eq(acbEmailSettings.clubId, clubId.data)).limit(1);
  // iOS uses the ACB account even when the email importer is disabled.
  const expectedAccount = settings?.account.replace(/\s/g, "") ?? "";
  if (!/^[0-9]+$/.test(expectedAccount)) {
    return Response.json({ status: "CONFIGURATION_REQUIRED", reason: "ACB_ACCOUNT_REQUIRED" }, { status: 409 });
  }
  if (payment.account !== expectedAccount) {
    return Response.json({ status: "IGNORED", reason: "ACCOUNT_MISMATCH" });
  }

  const [member] = await db.select({ name: members.fullName }).from(members).where(and(
    eq(members.clubId, clubId.data), eq(members.status, "ACTIVE"), eq(members.paymentReference, payment.reference),
  )).limit(1);
  if (!member) return Response.json({ status: "IGNORED", reason: "UNKNOWN_MEMBER" });

  return Response.json({
    status: "SIMULATED",
    member: member.name,
    amount: payment.amount,
    transactionDate: payment.transactionDate,
    transactionTime: payment.transactionTime,
  });
}
