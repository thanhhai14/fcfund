"use server";

import { and, eq, inArray, or } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { finishOverdue } from "@/lib/seed-poll-close";
import { activityLogs, avatars, memberDefaultSeeds, members, tournaments, tournamentLinks } from "@/db/schema";
import { newTournamentCode } from "@/lib/tournament-code";
import { tournamentView } from "@/lib/tournament-profiles";
import { removeBanner, uploadBanner } from "@/lib/tournament-banner";
import { can, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { isActiveSeedTier } from "@/lib/seed-tier";
import { MAX_TOURNAMENT_FINE, parsePositiveVnd } from "@/lib/positive-vnd";
import { sanitizeTournamentRegulations } from "@/lib/sanitize-tournament-regulations";
import { googleDocumentId } from "@/lib/tournament-regulations";
import { changeTeamPlayer, configureTeams, cupSnapshot, drawTeams, manualScheduleOrder, record, rulesSchema, RuleError, shuffle, undo, type Tournament } from "@/lib/tournament";

const random = () => randomInt(2 ** 32) / 2 ** 32;
const error = (message: string) => ({ ok: false, message });
const invalidFees = "Mức phạt mỗi loại phải là số nguyên từ 1 đến 1.000.000.000 ₫.";

function readFees(form: FormData) {
  const yellow = parsePositiveVnd(form.get("yellow"), MAX_TOURNAMENT_FINE);
  const red = parsePositiveVnd(form.get("red"), MAX_TOURNAMENT_FINE);
  return yellow === null || red === null ? null : { yellow, red };
}

async function manager() {
  const actor = await requirePermission(PERMISSIONS.TOURNAMENTS_MANAGE);
  if (!(await can(PERMISSIONS.TOURNAMENTS_VIEW))) throw new Error("Không có quyền xem giải.");
  return actor;
}

export async function createTournament(form: FormData) {
  const actor = await manager();
  if ((await finishOverdue(actor.clubId))?.ok)
    return error("Hạt giống vừa được tổng kết. Hãy tải lại để kiểm tra Tier trước khi tạo giải.");
  const title = String(form.get("title") ?? "").trim();
  const date = z.iso.date().safeParse(form.get("date"));
  const fees = readFees(form);
  if (!fees) return error(invalidFees);
  const rules = rulesSchema.safeParse({
    format: form.get("format"),
    size: Number(form.get("size")),
    count: Number(form.get("count")),
    minimum: Number(form.get("minimum")),
    third: form.has("third"),
    suspendNext: form.has("suspendNext"),
    legs: Number(form.get("legs") ?? 1),
    ...fees,
    venue: form.get("venue"),
  });
  if (!title || title.length > 120 || !date.success || !rules.success)
    return error("Kiểm tra thông tin giải, quân số tối thiểu và mức phạt.");
  const ids = z.array(z.uuid()).max(500).safeParse(form.getAll("player"));
  if (!ids.success || ids.data.length < rules.data.size * rules.data.count)
    return error("Chưa đủ người tham gia.");
  const rows = await db
    .select({ id: members.id, name: members.fullName, avatar: avatars.updatedAt })
    .from(members)
    .leftJoin(avatars, eq(avatars.memberId, members.id))
    .where(and(eq(members.clubId, actor.clubId), eq(members.status, "ACTIVE"), inArray(members.id, ids.data)));
  if (rows.length !== ids.data.length) return error("Danh sách đã thay đổi. Vui lòng tải lại.");
  const roster: Tournament["roster"] = [];
  for (const row of rows) {
    const tier = form.get("tier_" + row.id);
    if (!isActiveSeedTier(tier)) return error("Chưa chọn Tier cho " + row.name);
    roster.push({ ...row, tier, keeper: form.has("gk_" + row.id), avatar: row.avatar?.getTime() ?? null });
  }
  if (roster.filter((p) => p.keeper).length < rules.data.count) return error("Chưa đủ GK cho từng đội.");
  const file = form.get("banner");
  let banner: Tournament["banner"];
  if (file instanceof File && file.size) {
    try { banner = await uploadBanner(file); }
    catch (e) {
      if (e instanceof RuleError) return error(e.message);
      throw e;
    }
  }
  const id = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(tournaments)
      .values({
        title,
        clubId: actor.clubId,
        createdBy: actor.id,
        startsOn: date.data,
        state: { banner, rules: rules.data, roster, teams: [], draw: [], confirmed: false, order: [], results: {} },
      })
      .returning({ id: tournaments.id });
    await tx.insert(activityLogs).values({
      entityType: "tournament",
      entityId: created.id,
      action: "CREATE",
      actorId: actor.id,
      clubId: actor.clubId,
      message: "Tạo giải " + title,
    });
    return created.id;
  }).catch(async (e) => {
    await removeBanner(banner);
    throw e;
  });
  revalidatePath("/tournaments");
  redirect("/tournaments/" + id);
}

export async function updateTournament(id: string, revision: number, form: FormData) {
  const actor = await manager();
  if (!z.uuid().safeParse(id).success) return error("Giải không hợp lệ.");
  const op = form.get("op");
  const game = String(form.get("game") ?? "");
  let uploaded: Tournament["banner"];
  const logos = new Map<number, NonNullable<Tournament["banner"]>>();
  const retired: Tournament["banner"][] = [];
  let captainRemoved = false;
  try {
    if (op === "configure-teams" && Array.from(form.keys()).some(k => k.startsWith("logo-"))) {
      const [existing] = await db.select({ state: tournaments.state }).from(tournaments)
        .where(and(eq(tournaments.id, id), eq(tournaments.clubId, actor.clubId), eq(tournaments.revision, revision)));
      if (!existing) throw new RuleError("Giải đã thay đổi. Tải lại trang trước khi tiếp tục.");
      const state = existing.state;
      configureTeams(state, form);
      for (const i of state.teams.keys()) {
        const file = form.get("logo-" + i);
        if (!(file instanceof File) || !file.size) continue;
        if (form.has("clear-" + i)) throw new RuleError("Chỉ chọn thay hoặc xóa logo.");
        logos.set(i, await uploadBanner(file, "logo"));
      }
    }
    if (op === "banner") {
      const [existing] = await db.select({ id: tournaments.id }).from(tournaments)
        .where(and(eq(tournaments.id, id), eq(tournaments.clubId, actor.clubId), eq(tournaments.revision, revision)));
      if (!existing) return error("Giải đã thay đổi. Tải lại trang trước khi tiếp tục.");
      uploaded = await uploadBanner(form.get("banner"));
    }
    const draw = await db.transaction(async (tx) => {
      const where = and(
        eq(tournaments.id, id),
        eq(tournaments.clubId, actor.clubId),
        eq(tournaments.revision, revision),
      );
      const [row] = await tx.select().from(tournaments).where(where).for("update");
      if (!row) throw new RuleError("Giải đã thay đổi. Tải lại trang trước khi tiếp tục.");
      const t = structuredClone(row.state);
      let message: string;
      if (op === "delete") {
        retired.push(t.banner, ...t.teams.map(team => team.logo));
        if (Object.keys(t.results).length) throw new RuleError("Không thể xóa giải đã có kết quả.");
        await tx.insert(activityLogs).values({
          clubId: actor.clubId, entityType: "tournament", entityId: id, actorId: actor.id,
          action: "DELETE", message: "Xóa giải " + row.title,
        });
        await tx.delete(tournaments).where(where);
        return null;
      } else if (op === "banner" || op === "remove-banner") {
        retired.push(t.banner);
        t.banner = uploaded;
        message = uploaded ? "Cập nhật banner giải đấu" : "Xóa banner giải đấu";
      } else if (op === "publish") {
        const [link] = await tx.select().from(tournamentLinks).where(eq(tournamentLinks.tournamentId, id));
        if (link) throw new RuleError("Giải đã được chia sẻ.");
        let created = false;
        for (let attempt = 0; attempt < 20 && !created; attempt++) {
          const rows = await tx.insert(tournamentLinks).values({
            tournamentId: id, code: newTournamentCode(), publishedBy: actor.id,
          }).onConflictDoNothing().returning();
          created = rows.length === 1;
        }
        if (!created) throw new RuleError("Không tạo được mã chia sẻ. Vui lòng thử lại.");
        message = "Công khai giải đấu";
      } else if (op === "unpublish") {
        await tx.update(tournamentLinks).set({ tournamentId: null }).where(eq(tournamentLinks.tournamentId, id));
        message = "Tắt chia sẻ giải đấu";
      } else if (op === "regulations") {
        const source = form.get("regulationsSource") ?? "html";
        if (source === "google_docs") {
          const documentId = googleDocumentId(form.get("documentUrl"));
          if (!documentId) throw new RuleError("Dùng liên kết gốc Google Docs hoặc Drive, không dùng bản công bố /pub.");
          t.regulationsDocumentId = documentId;
        } else if (source === "html") {
          const html = sanitizeTournamentRegulations(form.get("regulationsHtml"));
          if (html === null) throw new RuleError("Nội dung điều lệ quá dài hoặc không hợp lệ.");
          t.regulationsHtml = html;
        } else throw new RuleError("Nguồn điều lệ không hợp lệ.");
        t.regulationsSource = source;
        message = "Cập nhật nội dung điều lệ giải";
      } else if (op === "discipline") {
        t.rules.suspendNext = form.has("suspendNext");
        message = (t.rules.suspendNext ? "Bật" : "Tắt") + " treo giò trận kế tiếp";
      } else if (op === "fees") {
        const fees = readFees(form);
        if (!fees) throw new RuleError(invalidFees);
        t.rules = { ...t.rules, ...fees };
        message = "Cập nhật mức phạt thẻ toàn giải";
      } else if (op === "change-player" && t.confirmed && t.order.length) {
        const id = z.uuid().safeParse(form.get("incoming"));
        const index = String(form.get("teamIndex") ?? "");
        const outgoing = String(form.get("outgoing") ?? "");
        if (!id.success || !/^\d{1,2}$/.test(index) || (outgoing && !z.uuid().safeParse(outgoing).success))
          throw new RuleError("Kiểm tra lại đội và cầu thủ được chọn.");
        const [player] = await tx.select({ id: members.id, name: members.fullName,
          avatar: avatars.updatedAt, tier: memberDefaultSeeds.seedTier })
          .from(members).leftJoin(avatars, eq(avatars.memberId, members.id))
          .leftJoin(memberDefaultSeeds, eq(memberDefaultSeeds.memberId, members.id))
          .where(and(eq(members.id, id.data), eq(members.clubId, actor.clubId), eq(members.status, "ACTIVE")));
        if (!player) throw new RuleError("Chỉ chọn thành viên đang hoạt động cùng CLB.");
        const tier = form.get("tier") || player.tier;
        if (!isActiveSeedTier(tier)) throw new RuleError("Cầu thủ chưa có Seed mặc định. Hãy chọn Tier của giải.");
        const team = t.teams[Number(index)];
        const removed = team?.players.find(p => p.id === outgoing);
        captainRemoved = !!removed && removed.id === team.captainId;
        changeTeamPlayer(t, Number(index), { ...player, tier, avatar: player.avatar?.getTime() ?? null, keeper: false }, outgoing || undefined);
        message = (removed ? "Thay " + removed.name + " bằng " : "Bổ sung ") + player.name + " vào " + team.name;
      } else if (op === "roster" && !t.confirmed) {
        const ids = z.array(z.uuid()).max(500).safeParse(form.getAll("player"));
        if (!ids.success || ids.data.length < t.rules.size * t.rules.count)
          throw new RuleError("Chưa đủ người tham gia.");
        const old = new Set(t.roster.map(p => p.id));
        if (old.size === ids.data.length && ids.data.every(id => old.has(id)))
          throw new RuleError("Danh sách thành viên chưa thay đổi.");
        const rows = await tx.select({id: members.id, name: members.fullName, avatar: avatars.updatedAt})
          .from(members).leftJoin(avatars, eq(avatars.memberId, members.id))
          .where(and(eq(members.clubId, actor.clubId), inArray(members.id, ids.data),
            or(eq(members.status, "ACTIVE"), inArray(members.id, [...old]))));
        if (rows.length !== ids.data.length) throw new RuleError("Danh sách thành viên không hợp lệ.");
        t.roster = rows.map(row => {
          const tier = form.get("tier_" + row.id);
          if (!isActiveSeedTier(tier)) throw new RuleError("Chưa chọn Tier cho " + row.name);
          return {...row, tier, keeper: form.has("gk_" + row.id), avatar: row.avatar?.getTime() ?? null};
        });
        if (t.roster.filter(p => p.keeper).length < t.rules.count)
          throw new RuleError("Chưa đủ GK cho từng đội.");
        t.teams = [];
        t.draw = [];
        t.drawRevision = revision + 1;
        message = "Cập nhật thành viên tham gia; đặt lại đội hình nháp";
      } else if ((op === "draw" || op === "seeds") && !t.confirmed && (!t.teams.length || actor.role === "ADMIN")) {
        for (const player of t.roster) {
          const tier = form.get("tier_" + player.id);
          if (!isActiveSeedTier(tier)) throw new RuleError("Thiếu Tier của " + player.name);
          player.tier = tier;
          player.keeper = form.has("gk_" + player.id);
        }
        if (op === "seeds") {
          message = "Lưu Tier và GK của giải";
        } else {
          t.teams = drawTeams(t.roster, t.rules, random);
          t.draw = structuredClone(t.teams);
          t.drawRevision = revision + 1;
          message = "Bốc thăm chia đội";
        }
      } else if ((op === "confirm" || op === "save-lineup") && !t.confirmed && t.teams.length) {
        const players = t.teams.flatMap((team) => team.players);
        t.teams = t.teams.map((team, i) => {
          const squad = players.filter((p) => form.get("team_" + p.id) === String(i));
          if (
            squad.length < t.rules.size ||
            squad.filter((p) => p.keeper).length !== 1
          )
            throw new RuleError("Mỗi đội cần đủ quân số và đúng một GK chính.");
          return { ...team, players: squad };
        });
        if (
          t.teams.flatMap((team) => team.players).length !== players.length
        )
          throw new RuleError("Thiếu cầu thủ trong đội hình.");
        t.confirmed = op === "confirm";
        message = t.confirmed ? "Chốt đội hình" : "Lưu đội hình nháp";
      } else if (op === "configure-teams") {
        configureTeams(t, form);
        t.teams.forEach((team, i) => {
          if (!logos.has(i) && !form.has("clear-" + i)) return;
          retired.push(team.logo);
          team.logo = logos.get(i);
        });
        message = "Cập nhật tên, logo, màu áo và đội trưởng";
      } else if ((op === "schedule" || op === "manual-schedule") && t.confirmed && !t.order.length) {
        t.order = op === "manual-schedule"
          ? manualScheduleOrder(form.getAll("slot"), t.teams.length)
          : shuffle(
          t.teams.map((_, i) => i),
          random,
        );
        message = op === "manual-schedule" ? "Lưu lịch thi đấu tự chọn" : "Bốc thăm lịch thi đấu";
      } else if (op === "result" && t.order.length) {
        let payload;
        try {
          payload = JSON.parse(String(form.get("payload")));
        } catch {
          throw new RuleError("Dữ liệu kết quả không hợp lệ.");
        }
        record(t, game, payload);
        const loser = t.results[game].forfeit;
        message = loser === undefined ? "Ghi kết quả " + game : "Xử thua 0–3 · " + game + " · bên " + (loser + 1);
      } else if (op === "undo" && actor.role === "ADMIN") {
        undo(t, game);
        message = "Hủy kết quả " + game;
      } else throw new RuleError("Không thể thực hiện thao tác này.");
      await tx
        .update(tournaments)
        .set({ state: t, revision: revision + 1, updatedAt: new Date() })
        .where(where);
      await tx.insert(activityLogs).values({
        clubId: actor.clubId,
        entityType: "tournament",
        entityId: id,
        actorId: actor.id,
        action: "UPDATE",
        message,
        beforeData: {
          revision,
          teamSettings: op === "configure-teams" || op === "change-player" ? row.state.teams.map(({ name, color, captainId, logo }) => ({ name, color, captainId, logo: logo?.key })) : undefined,
          regulationsHtml: op === "regulations" ? row.state.regulationsHtml ?? "" : undefined,
          regulationsSource: op === "regulations" ? row.state.regulationsSource ?? "html" : undefined,
          regulationsDocumentId: op === "regulations" ? row.state.regulationsDocumentId : undefined,
          suspendNext: op === "discipline" ? row.state.rules.suspendNext !== false : undefined,
          fees: op === "fees" ? { yellow: row.state.rules.yellow, red: row.state.rules.red } : undefined,
          result: op === "undo" ? row.state.results[game] : undefined,
          seeds:
            op === "seeds" ? row.state.roster.map(({ id, tier, keeper }) => ({ id, tier, keeper })) : undefined,
        },
        afterData: {
          revision: revision + 1,
          teamSettings: op === "configure-teams" || op === "change-player" ? t.teams.map(({ name, color, captainId, logo }) => ({ name, color, captainId, logo: logo?.key })) : undefined,
          regulationsHtml: op === "regulations" ? t.regulationsHtml : undefined,
          regulationsSource: op === "regulations" ? t.regulationsSource : undefined,
          regulationsDocumentId: op === "regulations" ? t.regulationsDocumentId : undefined,
          order: op === "schedule" || op === "manual-schedule" ? t.order : undefined,
          suspendNext: op === "discipline" ? t.rules.suspendNext : undefined,
          fees: op === "fees" ? { yellow: t.rules.yellow, red: t.rules.red } : undefined,
          game,
          result: op === "result" ? t.results[game] : undefined,
          seeds: op === "seeds" ? t.roster.map(({ id, tier, keeper }) => ({ id, tier, keeper })) : undefined,
        },
      });
      return op === "draw" ? cupSnapshot((await tournamentView(t, actor.clubId, tx)).t) : null;
    });
    // Refreshing the keyed board now would unmount the presentation. Refresh on close instead.
    if (draw) return { ok: true, message: "Đã bốc thăm chia đội.", draw };
  } catch (e) {
    await Promise.all([uploaded, ...logos.values()].map(removeBanner));
    if (e instanceof RuleError) return error(e.message);
    throw e;
  }
  await Promise.all(retired.map(removeBanner));
  revalidatePath("/tournaments/" + id);
  revalidatePath("/tournaments");
  if (op === "delete") redirect("/tournaments");
  if (captainRemoved) return { ok: true, message: "Đã thay đội trưởng ra sân. Hãy chọn đội trưởng mới trong Thiết lập đội bóng." };
  return { ok: true, message: op === "seeds" ? "Đã lưu Tier và GK của giải."
    : op === "save-lineup" ? "Đã lưu đội hình nháp."
    : op === "discipline" ? "Đã cập nhật quy định treo giò."
    : op === "fees" ? "Đã áp dụng mức phạt mới cho toàn giải."
    : op === "regulations" ? "Đã lưu nội dung điều lệ."
    : op === "configure-teams" ? "Đã lưu thiết lập đội." : "Đã cập nhật giải đấu." };
}
