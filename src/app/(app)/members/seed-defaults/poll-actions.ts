"use server";

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, memberDefaultSeeds, memberProfiles, members, seedPollMembers, seedPolls } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { canManageDefaultSeeds } from "@/lib/permissions";
import { lockPollClub } from "@/lib/seed-polls";
import { MIN_RATINGS } from "@/lib/seed-poll-score";
import { finishPoll } from "@/lib/seed-poll-close";

const path = "/members/seed-defaults";
const fail = (message: string) => ({ ok: false, message });
const slot = z.iso.datetime({ local: true, precision: -1 }).refine(v => v.length === 16);
const setup = z.object({
  title: z.string().trim().min(1).max(120), instructions: z.string().trim().max(1500),
  startsAt: slot, endsAt: slot, ids: z.array(z.uuid()).min(MIN_RATINGS + 1).max(500),
});

export async function createSeedPoll(form: FormData) {
  const actor = await requireUser();
  if (!await canManageDefaultSeeds(actor.role)) return fail("Bạn không có quyền tạo bình chọn.");
  const parsed = setup.safeParse({ ...Object.fromEntries(form), ids: form.getAll("memberId") });
  if (!parsed.success) return fail("Kiểm tra tên, lịch và chọn ít nhất 11 thành viên khác nhau.");
  const { ids, title, instructions, startsAt, endsAt } = parsed.data;
  const { clubId } = actor;
  const result = await db.transaction(async tx => {
    const { timezone } = await lockPollClub(tx, clubId);
    const [pending] = await tx.select({ id: seedPolls.id }).from(seedPolls)
      .where(and(eq(seedPolls.clubId, clubId), isNull(seedPolls.closedAt)));
    if (pending) return fail("Đội đang có một đợt bình chọn chưa kết thúc.");
    const [times] = await tx.select({
      start: sql<number>`extract(epoch from (${startsAt}::timestamp at time zone ${timezone}))`.mapWith(Number),
      end: sql<number>`extract(epoch from (${endsAt}::timestamp at time zone ${timezone}))`.mapWith(Number),
      now: sql<number>`extract(epoch from clock_timestamp())`.mapWith(Number),
    }).from(members).where(eq(members.clubId,clubId)).limit(1);
    if (!times || times.end <= Math.max(times.start, times.now)) return fail("Giờ kết thúc phải sau giờ bắt đầu và thời điểm hiện tại.");
    const roster = await tx.select({ memberId: members.id, name: members.fullName,
      positions: memberProfiles.desiredPositions, previousTier: memberDefaultSeeds.seedTier })
      .from(members).leftJoin(memberProfiles, eq(memberProfiles.memberId, members.id))
      .leftJoin(memberDefaultSeeds, eq(memberDefaultSeeds.memberId, members.id))
      .where(and(eq(members.clubId, clubId), eq(members.status, "ACTIVE"), inArray(members.id, ids)))
      .orderBy(asc(members.id)).for("update", { of: members });
    if (roster.length !== ids.length) return fail("Danh sách đã thay đổi hoặc trùng thành viên, hãy tải lại.");
    const [poll] = await tx.insert(seedPolls).values({ clubId, title, instructions, createdBy: actor.id,
      startsAt: new Date(times.start*1000), endsAt: new Date(times.end*1000) }).returning();
    await tx.insert(seedPollMembers).values(roster.map(({ positions,...row }) =>
      ({ ...row, pollId: poll.id, goalkeeper: positions?.includes("GOALKEEPER") ?? false })));
    await tx.insert(activityLogs).values({ clubId, actorId: actor.id, action: "CREATE",
      entityType: "seed_poll", entityId: poll.id, message: "Tạo bình chọn Hạt giống", afterData: { title, startsAt, endsAt, ids } });
    return { ok: true, message: "Đã tạo đợt bình chọn và chốt danh sách." };
  });
  if (result.ok) revalidatePath(path);
  return result;
}

export async function cancelSeedPoll(form: FormData) {
  const actor = await requireUser();
  if (!await canManageDefaultSeeds(actor.role)) return fail("Bạn không có quyền hủy.");
  const id = z.uuid().safeParse(form.get("pollId"));
  const reason = z.string().trim().min(1).max(500).safeParse(form.get("reason"));
  if (!id.success || !reason.success) return fail("Hãy nhập lý do hủy (tối đa 500 ký tự).");
  const { clubId } = actor;
  const result = await db.transaction(async tx => {
    await lockPollClub(tx, clubId);
    const [poll] = await tx.update(seedPolls).set({ closedAt: sql`clock_timestamp()`, updatedAt: new Date(),
      closedBy: actor.id, cancelReason: reason.data }).where(and(eq(seedPolls.id,id.data),
      eq(seedPolls.clubId,clubId), isNull(seedPolls.closedAt), sql`${seedPolls.endsAt} > clock_timestamp()`)).returning();
    if (!poll) return fail("Đợt không tồn tại hoặc đã kết thúc.");
    await tx.insert(activityLogs).values({ clubId, actorId: actor.id, action: "UPDATE",
      entityType: "seed_poll", entityId: poll.id, message: "Hủy bình chọn Hạt giống: " + reason.data });
    return { ok: true, message: "Đã hủy đợt. Hạt giống không thay đổi." };
  });
  if (result.ok) revalidatePath(path);
  return result;
}

export async function closeSeedPoll(form:FormData) {
  const actor=await requireUser();
  const id=z.uuid().safeParse(form.get("pollId"));
  if (!id.success || !await canManageDefaultSeeds(actor.role)) return fail("Không được phép tổng kết.");
  const result=await db.transaction(tx=>finishPoll(tx,actor.clubId,id.data,actor.id));
  if(result.ok) {
    revalidatePath(path);
    revalidatePath("/seed-vote/"+id.data);
  }
  return result;
}
