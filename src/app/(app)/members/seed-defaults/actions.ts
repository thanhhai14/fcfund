"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, memberDefaultSeeds, members } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { canManageDefaultSeeds } from "@/lib/permissions";
import { ACTIVE_SEED_TIERS } from "@/lib/seed-tier";
import { lockPollClub, seedEditingLocked } from "@/lib/seed-polls";

const changesSchema = z.array(z.object({
  memberId: z.uuid(),
  tier: z.enum(ACTIVE_SEED_TIERS).nullable(),
  revision: z.iso.datetime().nullable(),
})).min(1).max(500);

export async function saveMemberDefaultSeeds(formData: FormData) {
  const actor = await requireUser();
  if (!(await canManageDefaultSeeds(actor.role))) return { ok: false, message: "Bạn không có quyền chỉnh Seed mặc định." };

  const raw = formData.get("changes");
  if (typeof raw !== "string" || raw.length > 100_000) return { ok: false, message: "Dữ liệu Seed không hợp lệ." };
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return { ok: false, message: "Dữ liệu Seed không hợp lệ." }; }
  const parsed = changesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Hãy chọn Seed Tier 1–7 hoặc để trống." };
  const ids = parsed.data.map((row) => row.memberId);
  if (new Set(ids).size !== ids.length) return { ok: false, message: "Danh sách có thành viên trùng." };
  const result = await db.transaction(async (tx) => {
    await lockPollClub(tx, actor.clubId);
    if (await seedEditingLocked(tx, actor.clubId))
      return { ok: false, message: "Hạt giống đang khóa đến khi tổng kết bình chọn." };
    // Lock existing members in a stable order, including those without a default row yet.
    const valid = await tx.select({ id: members.id }).from(members)
      .where(and(eq(members.clubId, actor.clubId), eq(members.status, "ACTIVE"), inArray(members.id, ids)))
      .orderBy(asc(members.id)).for("update");
    if (valid.length !== ids.length) return { ok: false, message: "Có thành viên không hợp lệ hoặc đã ngừng hoạt động." };
    const saved = await tx.select().from(memberDefaultSeeds).where(inArray(memberDefaultSeeds.memberId, ids));
    const current = new Map(saved.map((row) => [row.memberId, row]));
    if (parsed.data.some((row) => (current.get(row.memberId)?.updatedAt.toISOString() ?? null) !== row.revision)) {
      return { ok: false, message: "Seed đã được chỉnh ở nơi khác. Hãy tải lại trang rồi thử lại." };
    }
    const changes = parsed.data.filter((row) => !current.has(row.memberId) || current.get(row.memberId)?.seedTier !== row.tier);
    for (const { memberId, tier } of changes) {
      const before = current.get(memberId);
      const updatedAt = new Date(Math.max(Date.now(), (before?.updatedAt.getTime() ?? 0) + 1));
      await tx.insert(memberDefaultSeeds).values({ memberId, seedTier: tier, updatedAt, updatedBy: actor.id })
        .onConflictDoUpdate({
          target: memberDefaultSeeds.memberId,
          set: { seedTier: tier, updatedAt, updatedBy: actor.id, sourcePollId: null },
        });
      await tx.insert(activityLogs).values({
        clubId: actor.clubId, entityType: "member_default_seed", entityId: memberId,
        action: before ? "UPDATE" : "CREATE", actorId: actor.id,
        message: "Cập nhật Seed mặc định của thành viên",
        beforeData: before ? { seedTier: before.seedTier } : null,
        afterData: { seedTier: tier },
      });
    }
    return { ok: true, message: changes.length ? `Đã lưu Seed mặc định cho ${changes.length} thành viên.` : "Không có thay đổi." };
  });
  if (result.ok) revalidatePath("/members/seed-defaults");
  return result;
}
