"use server";

import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, sqlClient } from "@/db";
import {
  activityLogs,
  avatars,
  matches,
  matchParticipants,
  matchTeamMembers,
  matchTeams,
  matchTeamVersions,
  memberProfiles,
  members,
} from "@/db/schema";
import { PERMISSIONS, teamColorForIndex } from "@/lib/constants";
import { canCreateTeamVersion, getMatchLifecycle } from "@/lib/match-lifecycle";
import { FORM_SCORE_LOW_THRESHOLD, FORM_SCORE_MIN_SAMPLE, getMatchFormStats } from "@/lib/match-form-stats";
import { requirePermission } from "@/lib/permissions";
import { generateBalancedTeams, type BalanceParticipant } from "@/lib/team-balancer";
import { getPreviousTeamLineup } from "@/lib/previous-team-lineup";
import { isActiveSeedTier, SEED_WEIGHT, type SeedTier } from "@/lib/seed-tier";
import type { PlayerPosition, PlayerStrength } from "@/lib/player-profile";
import type { TeamDrawSnapshot } from "@/lib/team-draw-snapshot";
import { notifyUsers, userIdsForTeamVersion } from "@/lib/push-notifications";

type MutationResult = { ok: boolean; message: string };
type TeamDrawResult = MutationResult & { draw?: TeamDrawSnapshot };

function str(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

async function getManagedMatch(matchId: string, clubId: string) {
  const [match] = await db.select().from(matches).where(and(
    eq(matches.id, matchId),
    eq(matches.clubId, clubId),
    isNull(matches.deletedAt),
  )).limit(1);
  return match;
}

async function currentParticipants(matchId: string) {
  return db.select({
    id: matchParticipants.id,
    memberId: matchParticipants.memberId,
    guestName: matchParticipants.guestName,
    seedTier: matchParticipants.seedTier,
    goalkeeperAvailable: matchParticipants.goalkeeperAvailable,
    memberName: members.fullName,
    desiredPositions: memberProfiles.desiredPositions,
    playerStrength: memberProfiles.playerStrength,
    avatarUpdatedAt: avatars.updatedAt,
  })
    .from(matchParticipants)
    .leftJoin(members, eq(matchParticipants.memberId, members.id))
    .leftJoin(memberProfiles, eq(matchParticipants.memberId, memberProfiles.memberId))
    .leftJoin(avatars, eq(matchParticipants.memberId, avatars.memberId))
    .where(eq(matchParticipants.matchId, matchId));
}

async function draftForMatch(matchId: string) {
  const [draft] = await db.select().from(matchTeamVersions).where(and(
    eq(matchTeamVersions.matchId, matchId),
    eq(matchTeamVersions.status, "DRAFT"),
  )).limit(1);
  return draft;
}

export async function createMatchTeamVersionAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission(PERMISSIONS.MATCH_TEAMS_MANAGE);
  const matchId = str(formData, "matchId");
  const match = await getManagedMatch(matchId, actor.clubId);
  if (!match) return { ok: false, message: "Không tìm thấy trận đấu." };
  const lifecycle = await getMatchLifecycle(matchId, actor.clubId);
  if (!lifecycle || !canCreateTeamVersion(lifecycle)) {
    return {
      ok: false,
      message: lifecycle?.lifecycle === "RESULT_RECORDED"
        ? "Kết quả đã được ghi nhận. Hãy hủy kết quả trước khi tạo phiên bản đội hình mới."
        : "Chỉ tạo phiên bản mới sau khi đã xác nhận đội hình hiện tại.",
    };
  }

  const existingDraft = await draftForMatch(matchId);
  if (existingDraft) return { ok: true, message: `Phiên bản nháp ${existingDraft.version} đã tồn tại.` };

  const [latest] = await db.select().from(matchTeamVersions)
    .where(eq(matchTeamVersions.matchId, matchId))
    .orderBy(desc(matchTeamVersions.version))
    .limit(1);
  if (!latest || latest.status !== "CONFIRMED") {
    return { ok: false, message: "Chỉ tạo phiên bản mới sau khi đã xác nhận đội hình hiện tại." };
  }

  const [created] = await db.insert(matchTeamVersions).values({
    matchId,
    version: latest.version + 1,
    status: "DRAFT",
    teamCount: latest.teamCount,
    lookbackMatches: latest.lookbackMatches,
    createdBy: actor.id,
  }).returning();

  await db.insert(activityLogs).values({
    clubId: actor.clubId,
    entityType: "match_team_version",
    entityId: created.id,
    action: "CREATE",
    actorId: actor.id,
    message: `Tạo phiên bản đội hình ${created.version} từ phiên bản ${latest.version}`,
  });

  revalidatePath(`/matches/${matchId}/teams`);
  return { ok: true, message: `Đã tạo phiên bản ${created.version}. Hãy đánh giá và khóa Seed.` };
}

export async function saveAndLockMatchSeedsAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission(PERMISSIONS.MATCH_SEED_MANAGE);
  const matchId = str(formData, "matchId");
  const match = await getManagedMatch(matchId, actor.clubId);
  if (!match) return { ok: false, message: "Không tìm thấy trận đấu." };
  const lifecycle = await getMatchLifecycle(matchId, actor.clubId);
  if (!lifecycle || lifecycle.lifecycle === "CANCELLED" || lifecycle.lifecycle === "RESULT_RECORDED") {
    return { ok: false, message: "Trạng thái trận hiện tại không cho phép đánh giá lại Seed." };
  }
  if (lifecycle.lifecycle === "TEAM_CONFIRMED") {
    return { ok: false, message: "Hãy tạo phiên bản đội hình mới trước khi đánh giá lại Seed." };
  }

  const participants = await currentParticipants(matchId);
  if (!participants.length) return { ok: false, message: "Trận chưa có người tham gia." };
  const seeds = new Map<string, SeedTier>();
  const goalkeeperAvailability = new Map<string, boolean>();
  for (const participant of participants) {
    const seed = str(formData, `seed_${participant.id}`) as SeedTier;
    if (!isActiveSeedTier(seed)) {
      return { ok: false, message: `Chưa đánh giá Seed cho ${participant.memberName ?? participant.guestName ?? "thành viên"}.` };
    }
    seeds.set(participant.id, seed);
    goalkeeperAvailability.set(participant.id, formData.get(`goalkeeper_${participant.id}`) === "on");
  }

  const existingDraft = await draftForMatch(matchId);
  if (existingDraft && actor.role !== "ADMIN" && (existingDraft.initialDrawSnapshot || existingDraft.randomKey)) {
    return { ok: false, message: "Đội hình đã được bốc thăm. Hãy xác nhận đội hình rồi tạo phiên bản mới nếu cần đánh giá lại Seed." };
  }
  const [latest] = await db.select({ version: matchTeamVersions.version })
    .from(matchTeamVersions)
    .where(eq(matchTeamVersions.matchId, matchId))
    .orderBy(desc(matchTeamVersions.version))
    .limit(1);
  const now = new Date();

  await db.transaction(async (tx) => {
    for (const participant of participants) {
      await tx.update(matchParticipants).set({
        seedTier: seeds.get(participant.id),
        goalkeeperAvailable: goalkeeperAvailability.get(participant.id) ?? false,
        seedEvaluatedAt: now,
        seedEvaluatedBy: actor.id,
      }).where(eq(matchParticipants.id, participant.id));
    }

    let versionId = existingDraft?.id;
    if (existingDraft) {
      await tx.delete(matchTeams).where(eq(matchTeams.versionId, existingDraft.id));
      await tx.update(matchTeamVersions).set({
        tierLockedAt: now,
        tierLockedBy: actor.id,
        randomKey: null,
        initialDrawSnapshot: null,
        metrics: {},
        updatedAt: now,
      }).where(eq(matchTeamVersions.id, existingDraft.id));
    } else {
      const [created] = await tx.insert(matchTeamVersions).values({
        matchId,
        version: (latest?.version ?? 0) + 1,
        status: "DRAFT",
        teamCount: 2,
        lookbackMatches: 10,
        tierLockedAt: now,
        tierLockedBy: actor.id,
        createdBy: actor.id,
      }).returning();
      versionId = created.id;
    }

    await tx.insert(activityLogs).values({
      clubId: actor.clubId,
      entityType: "match_team_version",
      entityId: versionId!,
      action: existingDraft ? "UPDATE" : "CREATE",
      actorId: actor.id,
      message: `Đánh giá và khóa Seed cho ${participants.length} người của trận ${match.playedOn}`,
      afterData: { seeds: Object.fromEntries(seeds), goalkeeperAvailability: Object.fromEntries(goalkeeperAvailability) },
    });
  });

  revalidatePath(`/matches/${matchId}/teams`);
  return { ok: true, message: "Đã lưu và khóa Seed của trận. Có thể tạo đội." };
}

export async function unlockMatchSeedsAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission(PERMISSIONS.MATCH_SEED_MANAGE);
  const matchId = str(formData, "matchId");
  const match = await getManagedMatch(matchId, actor.clubId);
  if (!match) return { ok: false, message: "Không tìm thấy trận đấu." };
  const lifecycle = await getMatchLifecycle(matchId, actor.clubId);
  if (!lifecycle || lifecycle.lifecycle !== "TEAM_DRAFT") {
    return { ok: false, message: "Chỉ có thể mở khóa Seed khi đang có phiên bản nháp." };
  }
  const draft = await draftForMatch(matchId);
  if (!draft) return { ok: false, message: "Chưa có phiên bản nháp để mở khóa." };
  if ((draft.initialDrawSnapshot || draft.randomKey) && actor.role !== "ADMIN") {
    return { ok: false, message: "Seed đã được dùng để bốc thăm. Chỉ Admin có thể mở khóa trước khi xác nhận đội hình." };
  }

  await db.transaction(async (tx) => {
    await tx.delete(matchTeams).where(eq(matchTeams.versionId, draft.id));
    await tx.update(matchTeamVersions).set({
      tierLockedAt: null,
      tierLockedBy: null,
      randomKey: null,
      initialDrawSnapshot: null,
      metrics: {},
      updatedAt: new Date(),
    }).where(eq(matchTeamVersions.id, draft.id));
    await tx.insert(activityLogs).values({
      clubId: actor.clubId,
      entityType: "match_team_version",
      entityId: draft.id,
      action: "UPDATE",
      actorId: actor.id,
      message: "Mở khóa Seed và xóa đội hình nháp",
    });
  });
  revalidatePath(`/matches/${matchId}/teams`);
  return { ok: true, message: "Đã mở khóa Seed. Đội hình nháp cũ đã được xóa." };
}

export async function generateMatchTeamsAction(formData: FormData): Promise<TeamDrawResult> {
  const actor = await requirePermission(PERMISSIONS.MATCH_TEAMS_MANAGE);
  const matchId = str(formData, "matchId");
  const match = await getManagedMatch(matchId, actor.clubId);
  if (!match) return { ok: false, message: "Không tìm thấy trận đấu." };
  const lifecycle = await getMatchLifecycle(matchId, actor.clubId);
  if (!lifecycle || lifecycle.lifecycle !== "TEAM_DRAFT") {
    return { ok: false, message: "Chỉ có thể tạo đội khi trận đang ở phiên bản nháp." };
  }
  const draft = await draftForMatch(matchId);
  if (!draft?.tierLockedAt) return { ok: false, message: "Hãy lưu và khóa Seed trước khi tạo đội." };
  const existingTeams = await db.select({ id: matchTeams.id }).from(matchTeams)
    .where(eq(matchTeams.versionId, draft.id)).limit(1);
  if (actor.role !== "ADMIN" && (draft.initialDrawSnapshot || draft.randomKey || existingTeams.length > 0)) {
    return { ok: false, message: "Đội hình đã được bốc thăm. Hãy điều chỉnh cầu thủ và xác nhận; muốn bốc thăm lại, hãy tạo phiên bản mới sau khi xác nhận." };
  }

  const teamCount = Number(str(formData, "teamCount"));
  const lookbackMatches = Math.min(30, Math.max(1, Number(str(formData, "lookbackMatches") || 10)));
  const participants = await currentParticipants(matchId);
  if (!Number.isInteger(teamCount) || teamCount < 2) return { ok: false, message: "Số đội phải là số nguyên từ 2 trở lên." };
  if (participants.length < 10) return { ok: false, message: "Cần ít nhất 10 người tham gia để tạo đội." };
  if (teamCount > participants.length) return { ok: false, message: "Số đội không được vượt quá số người tham gia." };
  const missingSeed = participants.find((row) => !isActiveSeedTier(row.seedTier));
  if (missingSeed) return { ok: false, message: `Thiếu Seed của ${missingSeed.memberName ?? missingSeed.guestName ?? "thành viên"}.` };

  const memberIds = participants.flatMap((row) => row.memberId ? [row.memberId] : []);
  const stats = await getMatchFormStats({ clubId: actor.clubId, playedOn: match.playedOn, memberIds, lookbackMatches });
  const existingAssignments = await db.select({
    participantId: matchTeamMembers.participantId,
    isLocked: matchTeamMembers.isLocked,
    assignedAsGoalkeeper: matchTeamMembers.assignedAsGoalkeeper,
    teamIndex: matchTeams.teamIndex,
  }).from(matchTeamMembers)
    .innerJoin(matchTeams, eq(matchTeamMembers.teamId, matchTeams.id))
    .where(eq(matchTeamMembers.versionId, draft.id));
  const lockedMap = new Map(existingAssignments.flatMap((row) => row.isLocked && row.participantId
    ? [[row.participantId, row.teamIndex] as const]
    : []));
  const lockedGoalkeeperMap = new Map(existingAssignments.flatMap((row) => row.isLocked && row.participantId
    ? [[row.participantId, row.assignedAsGoalkeeper] as const]
    : []));

  const balanceRows: BalanceParticipant[] = participants.map((row) => {
    const stat = row.memberId ? stats.get(row.memberId) : undefined;
    return {
      participantId: row.id,
      memberId: row.memberId,
      name: row.memberName ?? row.guestName ?? "Khách",
      seedTier: row.seedTier as SeedTier,
      goalkeeperAvailable: row.goalkeeperAvailable,
      recentMatchCount: stat?.matchCount ?? 0,
      recentLossCount: stat?.lossCount ?? 0,
      recentLossRate: stat?.lossRate ?? null,
      formScore: stat?.formScore ?? 5000,
      formConfidence: stat?.formConfidence ?? 0,
      inferredMatchCount: stat?.inferredMatchCount ?? 0,
      lowForm: stat?.lowForm ?? false,
      desiredPositions: (row.desiredPositions ?? []) as PlayerPosition[],
      playerStrength: (row.playerStrength ?? null) as PlayerStrength | null,
      lockedTeamIndex: lockedMap.get(row.id),
      lockedAsGoalkeeper: lockedGoalkeeperMap.get(row.id),
    };
  });

  const randomKey = randomUUID();
  let result;
  try {
    const previous = await getPreviousTeamLineup(sqlClient, actor.clubId, matchId);
    result = generateBalancedTeams(balanceRows, teamCount, randomKey, previous.teamsByMember);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không thể tạo đội hình hợp lệ." };
  }

  const drawTeams = await db.transaction(async (tx) => {
    await tx.delete(matchTeams).where(eq(matchTeams.versionId, draft.id));
    const payload: TeamDrawSnapshot["teams"] = [];
    for (const team of result.teams) {
      const color = teamColorForIndex(team.index);
      const [createdTeam] = await tx.insert(matchTeams).values({
        versionId: draft.id,
        teamIndex: team.index,
        name: `Đội ${String.fromCharCode(64 + team.index)}`,
        color,
        memberCount: team.memberCount,
        goalkeeperCount: team.goalkeeperCount,
        outfieldSkillScore: Math.round(team.skillScore),
        recentLossScore: team.recentLossScore,
        formScoreTotal: team.formScoreTotal,
        lowFormCount: team.lowFormCount,
      }).returning();
      await tx.insert(matchTeamMembers).values(team.members.map((member, displayOrder) => ({
        versionId: draft.id,
        teamId: createdTeam.id,
        participantId: member.participantId,
        memberId: member.memberId,
        displayNameSnapshot: member.name,
        seedTierSnapshot: member.seedTier,
        goalkeeperAvailableSnapshot: member.goalkeeperAvailable,
        assignedAsGoalkeeper: Boolean(member.assignedAsGoalkeeper),
        recentMatchCountSnapshot: member.recentMatchCount,
        recentLossCountSnapshot: member.recentLossCount,
        recentLossRateSnapshot: member.recentLossRate,
        formScoreSnapshot: member.formScore,
        formConfidenceSnapshot: member.formConfidence,
        inferredMatchCountSnapshot: member.inferredMatchCount,
        desiredPositionsSnapshot: member.desiredPositions,
        playerStrengthSnapshot: member.playerStrength,
        isLocked: Boolean(member.lockedTeamIndex),
        displayOrder,
      })));
      payload.push({
        id: createdTeam.id,
        index: team.index,
        name: createdTeam.name,
        color,
        goalkeeperCount: team.goalkeeperCount,
        members: team.members.map((member) => ({
          participantId: member.participantId,
          memberId: member.memberId,
          name: member.name,
          avatarVersion: participants.find((participant) => participant.id === member.participantId)?.avatarUpdatedAt?.getTime() ?? null,
          seedTier: member.seedTier,
          assignedAsGoalkeeper: Boolean(member.assignedAsGoalkeeper),
          isLocked: Boolean(member.lockedTeamIndex),
        })),
      });
    }
    const initialDrawSnapshot: TeamDrawSnapshot = { runId: randomKey, source: "ORIGINAL_DRAW", teams: payload };
    await tx.update(matchTeamVersions).set({
      randomKey,
      initialDrawSnapshot,
      teamCount,
      lookbackMatches,
      metrics: { cost: result.cost },
      updatedAt: new Date(),
    }).where(eq(matchTeamVersions.id, draft.id));
    await tx.insert(activityLogs).values({
      clubId: actor.clubId,
      entityType: "match_team_version",
      entityId: draft.id,
      action: "UPDATE",
      actorId: actor.id,
      message: `Chia ${participants.length} người thành ${teamCount} đội`,
      afterData: { randomKey, cost: result.cost, repeatedPairs: result.repeatedPairs, eligibleCandidateCount: result.eligibleCandidateCount },
    });
    return payload;
  });

  revalidatePath(`/matches/${matchId}/teams`);
  return {
    ok: true,
    message: "Đã tạo đội hình cân bằng. Kiểm tra và xác nhận bản cuối.",
    draw: { runId: randomKey, teams: drawTeams },
  };
}

export async function saveManualTeamsAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission(PERMISSIONS.MATCH_TEAMS_MANAGE);
  const matchId = str(formData, "matchId");
  const match = await getManagedMatch(matchId, actor.clubId);
  if (!match) return { ok: false, message: "Không tìm thấy trận đấu." };
  const lifecycle = await getMatchLifecycle(matchId, actor.clubId);
  if (!lifecycle || lifecycle.lifecycle !== "TEAM_DRAFT") {
    return { ok: false, message: "Chỉ có thể chỉnh đội hình khi đang có phiên bản nháp." };
  }
  const draft = await draftForMatch(matchId);
  if (draft && draft.id !== str(formData, "versionId")) return { ok: false, message: "Phiên bản đã thay đổi. Hãy tải lại trang." };
  if (!draft) return { ok: false, message: "Không có đội hình nháp." };

  const teams = await db.select().from(matchTeams).where(eq(matchTeams.versionId, draft.id));
  const teamIds = new Set(teams.map((team) => team.id));
  const rows = await db.select().from(matchTeamMembers).where(eq(matchTeamMembers.versionId, draft.id));
  if (!rows.length) return { ok: false, message: "Hãy tạo đội trước khi điều chỉnh." };

  const assignments = rows.map((row) => ({
    row,
    teamId: str(formData, `team_${row.id}`),
    isLocked: actor.role === "ADMIN" ? formData.get(`locked_${row.id}`) === "on" : row.isLocked,
  }));
  if (assignments.some((assignment) => !teamIds.has(assignment.teamId))) {
    return { ok: false, message: "Đội được chọn không hợp lệ." };
  }

  await db.transaction(async (tx) => {
    for (const assignment of assignments) {
      await tx.update(matchTeamMembers).set({
        teamId: assignment.teamId,
        isLocked: assignment.isLocked,
      }).where(eq(matchTeamMembers.id, assignment.row.id));
    }
    for (const team of teams) {
      const teamRows = assignments.filter((assignment) => assignment.teamId === team.id).map((assignment) => assignment.row);
      await tx.update(matchTeams).set({
        memberCount: teamRows.length,
        goalkeeperCount: teamRows.filter((row) => row.assignedAsGoalkeeper).length,
        outfieldSkillScore: Math.round(teamRows.reduce((sum, row) => sum + (isActiveSeedTier(row.seedTierSnapshot) ? SEED_WEIGHT[row.seedTierSnapshot] * (row.assignedAsGoalkeeper ? 0.1 : 1) : 0), 0)),
        recentLossScore: teamRows.reduce((sum, row) => sum + (10_000 - row.formScoreSnapshot), 0),
        formScoreTotal: teamRows.reduce((sum, row) => sum + row.formScoreSnapshot, 0),
        lowFormCount: teamRows.filter((row) => row.recentMatchCountSnapshot >= FORM_SCORE_MIN_SAMPLE && row.formScoreSnapshot < FORM_SCORE_LOW_THRESHOLD).length,
      }).where(eq(matchTeams.id, team.id));
    }
    await tx.insert(activityLogs).values({
      clubId: actor.clubId,
      entityType: "match_team_version",
      entityId: draft.id,
      action: "UPDATE",
      actorId: actor.id,
      message: actor.role === "ADMIN" ? "Điều chỉnh đội hình thủ công và cập nhật người được khóa" : "Điều chỉnh đội hình thủ công",
    });
  });
  revalidatePath(`/matches/${matchId}/teams`);
  return { ok: true, message: "Đã lưu điều chỉnh đội hình." };
}

export async function confirmMatchTeamsAction(formData: FormData): Promise<MutationResult> {
  const actor = await requirePermission(PERMISSIONS.MATCH_TEAMS_MANAGE);
  const matchId = str(formData, "matchId");
  const match = await getManagedMatch(matchId, actor.clubId);
  if (!match) return { ok: false, message: "Không tìm thấy trận đấu." };
  const lifecycle = await getMatchLifecycle(matchId, actor.clubId);
  if (!lifecycle || lifecycle.lifecycle !== "TEAM_DRAFT") {
    return { ok: false, message: "Chỉ có thể xác nhận đội hình khi trận đang có phiên bản nháp." };
  }
  const draft = await draftForMatch(matchId);
  if (draft && draft.id !== str(formData, "versionId")) return { ok: false, message: "Phiên bản đã thay đổi. Hãy tải lại trang." };
  if (!draft) return { ok: false, message: "Không có đội hình nháp để xác nhận." };
  const teams = await db.select().from(matchTeams).where(eq(matchTeams.versionId, draft.id));
  const participants = await currentParticipants(matchId);
  const teamMemberRows = await db.select().from(matchTeamMembers).where(eq(matchTeamMembers.versionId, draft.id));
  if (teamMemberRows.some(row => str(formData, `team_${row.id}`) !== row.teamId ||
    (actor.role === "ADMIN" && (formData.get(`locked_${row.id}`) === "on") !== row.isLocked))) {
    return { ok: false, message: "Đội hình đang xem khác bản đã lưu. Hãy lưu hoặc tải lại trước khi chốt." };
  }
  if (teams.length !== draft.teamCount || teamMemberRows.length !== participants.length) {
    return { ok: false, message: "Đội hình không còn khớp danh sách tham gia. Hãy chia lại." };
  }
  const sizes = teams.map((team) => team.memberCount);
  const goalkeeperCounts = teams.map((team) => team.goalkeeperCount);
  if (participants.length < 10) {
    return { ok: false, message: "Cần ít nhất 10 người tham gia để xác nhận đội hình." };
  }
  if (sizes.some((size) => size < 1) || Math.max(...sizes) - Math.min(...sizes) > 1) {
    return { ok: false, message: "Mỗi đội phải có người và quân số chênh tối đa 1." };
  }
  const totalGoalkeepers = goalkeeperCounts.reduce((sum, count) => sum + count, 0);
  if (goalkeeperCounts.some((count) => count > 1) || totalGoalkeepers < 2) {
    return { ok: false, message: "Mỗi đội chỉ có tối đa một GK và toàn đội hình cần ít nhất hai GK để luân phiên." };
  }
  if (participants.length < teams.length * 4 + totalGoalkeepers) {
    return { ok: false, message: `Đội hình ${teams.length} đội với ${totalGoalkeepers} GK cần ít nhất ${teams.length * 4 + totalGoalkeepers} người.` };
  }
  if (teams.some((team) => team.memberCount - team.goalkeeperCount < 4)) {
    return { ok: false, message: "Mỗi đội cần ít nhất 4 cầu thủ sân; đội không có GK sẽ mượn từ đội nghỉ." };
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(matchTeamVersions).set({ status: "SUPERSEDED", updatedAt: now }).where(and(
      eq(matchTeamVersions.matchId, matchId),
      eq(matchTeamVersions.status, "CONFIRMED"),
    ));
    await tx.update(matchTeamVersions).set({
      status: "CONFIRMED",
      confirmedAt: now,
      updatedAt: now,
    }).where(eq(matchTeamVersions.id, draft.id));
    await tx.insert(activityLogs).values({
      clubId: actor.clubId,
      entityType: "match_team_version",
      entityId: draft.id,
      action: "UPDATE",
      actorId: actor.id,
      message: `Xác nhận đội hình phiên bản ${draft.version}`,
    });
  });
  try {
    const recipientIds = await userIdsForTeamVersion(actor.clubId, draft.id);
    await notifyUsers({
      clubId: actor.clubId,
      userIds: recipientIds,
      type: "MATCH_TEAM_CONFIRMED",
      title: "Đội hình đã được chốt",
      body: "Đội hình trận sắp tới đã được xác nhận. Xem đội của bạn trong ứng dụng.",
      url: `/matches/${matchId}/teams`,
      entityType: "match_team_version",
      entityId: draft.id,
      dedupeKey: `MATCH_TEAM_CONFIRMED:${draft.id}`,
    });
  } catch {
    // Push failures must not affect lineup confirmation.
  }
  revalidatePath(`/matches/${matchId}/teams`);
  revalidatePath("/matches");
  return { ok: true, message: `Đã xác nhận đội hình phiên bản ${draft.version}.` };
}
