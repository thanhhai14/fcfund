import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { PlayerPosition, PlayerStrength } from "@/lib/player-profile";
import type { TeamDrawSnapshot } from "@/lib/team-draw-snapshot";
import type { NotificationPresentationData } from "@/lib/notification-presentation";

const auditColumns = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

export const userRole = pgEnum("user_role", ["ADMIN", "TREASURER", "ORGANIZER", "MEMBER"]);
export const memberStatus = pgEnum("member_status", ["ACTIVE", "INACTIVE"]);
export const chargeCalculation = pgEnum("charge_calculation", ["MONTHLY", "OCCURRENCE"]);
export const chargeSource = pgEnum("charge_source", ["AUTO_MONTHLY", "MANUAL", "MATCH", "ADJUSTMENT"]);
export const fundDirection = pgEnum("fund_direction", ["IN", "OUT"]);
export const fundTransactionKind = pgEnum("fund_transaction_kind", [
  "MEMBER_PAYMENT",
  "OTHER_INCOME",
  "EXPENSE",
  "OPENING_BALANCE",
  "ADJUSTMENT",
]);
export const activityAction = pgEnum("activity_action", [
  "CREATE",
  "UPDATE",
  "DELETE",
  "RESTORE",
  "RESET_PASSWORD",
  "COMMENT",
]);
export const jobStatus = pgEnum("job_status", ["RUNNING", "COMPLETED", "FAILED"]);
export const notificationStatus = pgEnum("notification_status", ["PENDING", "SENT", "PARTIAL", "FAILED", "SKIPPED"]);
export const zaloLinkRequestStatus = pgEnum("zalo_link_request_status", ["PENDING", "APPROVED", "REJECTED"]);
export const memberSeedTier = pgEnum("member_seed_tier", [
  "TIER_1",
  "TIER_2",
  "TIER_3",
  "TIER_4",
  "TIER_5",
  "TIER_6",
  "TIER_7",
  "GOALKEEPER",
]);
export const matchRsvpStatus = pgEnum("match_rsvp_status", ["GOING", "NOT_GOING"]);
export const matchRsvpSource = pgEnum("match_rsvp_source", ["SELF", "ORGANIZER"]);
export const matchTeamVersionStatus = pgEnum("match_team_version_status", [
  "DRAFT",
  "CONFIRMED",
  "SUPERSEDED",
]);
export const matchStatResult = pgEnum("match_stat_result", ["WIN", "LOSS", "UNRANKED"]);
export const matchStatSource = pgEnum("match_stat_source", ["RECORDED", "PENALTY_INFERRED"]);

export const clubs = pgTable("clubs", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  logoUrl: text("logo_url"),
  qrUrl: text("qr_url"),
  bankName: varchar("bank_name", { length: 160 }),
  bankCode: varchar("bank_code", { length: 24 }),
  bankBin: varchar("bank_bin", { length: 6 }),
  bankAccountNumber: varchar("bank_account_number", { length: 80 }),
  bankAccountHolder: varchar("bank_account_holder", { length: 160 }),
  timezone: varchar("timezone", { length: 80 }).default("Asia/Ho_Chi_Minh").notNull(),
  ...auditColumns,
});

export const members = pgTable(
  "members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    code: varchar("code", { length: 40 }).notNull(),
    paymentReference: varchar("payment_reference", { length: 6 }).notNull().default(sql`translate(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6), '0123456789abcdef', 'ABCDEFGHJKLMNPQR')`),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 24 }).notNull(),
    status: memberStatus("status").default("ACTIVE").notNull(),
    joinedOn: date("joined_on"),
    leftOn: date("left_on"),
    note: text("note"),
    ...auditColumns,
  },
  (table) => [
    unique("members_club_code_unique").on(table.clubId, table.code),
    unique("members_payment_reference_unique").on(table.paymentReference),
    index("members_club_status_idx").on(table.clubId, table.status),
  ],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    displayName: varchar("display_name", { length: 160 }).notNull(),
    phoneNormalized: varchar("phone_normalized", { length: 24 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex("users_phone_unique").on(table.phoneNormalized),
    uniqueIndex("users_member_unique").on(table.memberId).where(sql`${table.memberId} IS NOT NULL`),
    index("users_club_role_idx").on(table.clubId, table.role),
  ],
);

export const authIdentities = pgTable(
  "auth_identities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    provider: varchar("provider", { length: 30 }).default("ZALO").notNull(),
    providerUserId: varchar("provider_user_id", { length: 160 }).notNull(),
    displayName: varchar("display_name", { length: 160 }),
    avatarUrl: text("avatar_url"),
    linkedAt: timestamp("linked_at", { withTimezone: true }).defaultNow().notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    unique("auth_identities_provider_user_unique").on(table.provider, table.providerUserId),
    unique("auth_identities_user_provider_unique").on(table.userId, table.provider),
    index("auth_identities_user_idx").on(table.userId),
  ],
);

export const zaloLinkRequests = pgTable(
  "zalo_link_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    providerUserId: varchar("provider_user_id", { length: 160 }).notNull(),
    displayName: varchar("display_name", { length: 160 }).notNull(),
    avatarUrl: text("avatar_url"),
    status: zaloLinkRequestStatus("status").default("PENDING").notNull(),
    approvedUserId: uuid("approved_user_id").references(() => users.id, { onDelete: "set null" }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex("zalo_link_requests_pending_provider_unique")
      .on(table.providerUserId)
      .where(sql`${table.status} = 'PENDING'`),
    index("zalo_link_requests_club_status_idx").on(table.clubId, table.status),
    index("zalo_link_requests_provider_idx").on(table.providerUserId),
  ],
);

export const zaloAuthHandoffs = pgTable(
  "zalo_auth_handoffs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientSecretHash: varchar("client_secret_hash", { length: 64 }).notNull(),
    oauthState: varchar("oauth_state", { length: 160 }).notNull(),
    pkceVerifier: varchar("pkce_verifier", { length: 160 }).notNull(),
    status: varchar("status", { length: 32 }).default("PENDING").notNull(),
    providerUserId: varchar("provider_user_id", { length: 160 }),
    displayName: varchar("display_name", { length: 160 }),
    avatarUrl: text("avatar_url"),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }),
    candidateUserId: uuid("candidate_user_id").references(() => users.id, { onDelete: "set null" }),
    linkRequestId: uuid("link_request_id").references(() => zaloLinkRequests.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    failureMessage: text("failure_message"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex("zalo_auth_handoffs_state_unique").on(table.oauthState),
    index("zalo_auth_handoffs_status_expires_idx").on(table.status, table.expiresAt),
  ],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    expirationTime: bigint("expiration_time", { mode: "number" }),
    platform: varchar("platform", { length: 40 }),
    userAgent: text("user_agent"),
    deviceLabel: varchar("device_label", { length: 120 }),
    enabled: boolean("enabled").default(true).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    failureCount: integer("failure_count").default(0).notNull(),
    ...auditColumns,
  },
  (table) => [
    unique("push_subscriptions_endpoint_unique").on(table.endpoint),
    index("push_subscriptions_user_enabled_idx").on(table.userId, table.enabled),
  ],
);

export const notificationEvents = pgTable(
  "notification_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    type: varchar("type", { length: 80 }).notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    url: text("url").notNull(),
    presentationData: jsonb("presentation_data").$type<NotificationPresentationData | null>(),
    entityType: varchar("entity_type", { length: 80 }),
    entityId: uuid("entity_id"),
    dedupeKey: varchar("dedupe_key", { length: 255 }).notNull(),
    status: notificationStatus("status").default("PENDING").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    unique("notification_events_dedupe_unique").on(table.dedupeKey),
    index("notification_events_user_status_idx").on(table.userId, table.status),
    index("notification_events_created_idx").on(table.createdAt),
  ],
);

export const debtReminders = pgTable("debt_reminders", {
  id: uuid("id").defaultRandom().primaryKey(),
  clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
  memberId: uuid("member_id").references(() => members.id, { onDelete: "restrict" }).notNull(),
  recipientUserId: uuid("recipient_user_id").references(() => users.id, { onDelete: "restrict" }).notNull(),
  createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  reportFromMonth: date("report_from_month").notNull(),
  reportToMonth: date("report_to_month").notNull(),
  balanceSnapshot: bigint("balance_snapshot", { mode: "number" }).notNull(),
  debtAmountSnapshot: bigint("debt_amount_snapshot", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("debt_reminders_member_created_idx").on(table.clubId, table.memberId, table.createdAt)]);

export const memberProfiles = pgTable("member_profiles", {
  memberId: uuid("member_id").primaryKey().references(() => members.id, { onDelete: "cascade" }),
  bio: text("bio"),
  nickname: varchar("nickname", { length: 100 }),
  preferredPosition: varchar("preferred_position", { length: 100 }),
  desiredPositions: jsonb("desired_positions").$type<PlayerPosition[]>().default([]).notNull(),
  playerStrength: varchar("player_strength", { length: 20 }).$type<PlayerStrength>(),
  preferredFoot: varchar("preferred_foot", { length: 20 }),
  shirtNumber: integer("shirt_number"),
  ...auditColumns,
}, (table) => [
  check("member_profiles_shirt_number_range", sql`${table.shirtNumber} IS NULL OR (${table.shirtNumber} >= 0 AND ${table.shirtNumber} <= 99)`),
]);

export const seedPolls = pgTable("seed_polls", {
  id: uuid("id").defaultRandom().primaryKey(),
  clubId: uuid("club_id").notNull().references(() => clubs.id),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  title: text("title").notNull(),
  instructions: text("instructions").default("").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  closedBy: uuid("closed_by").references(() => users.id),
  cancelReason: text("cancel_reason"),
  ...auditColumns,
}, t => [
  uniqueIndex("seed_polls_one_pending").on(t.clubId).where(sql`${t.closedAt} is null`),
  check("seed_polls_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("seed_polls_check1", sql`${t.cancelReason} is null or ${t.closedAt} is not null`),
]);

export const seedPollMembers = pgTable("seed_poll_members", {
  pollId: uuid("poll_id").notNull().references(() => seedPolls.id),
  memberId: uuid("member_id").notNull().references(() => members.id),
  name: text("name").notNull(),
  goalkeeper: boolean("goalkeeper").notNull(),
  previousTier: memberSeedTier("previous_tier"),
  result: jsonb("result").$type<ReturnType<typeof import("../lib/seed-poll-score").scoreSeed> & {
    reason: string | null; previous: string | null;
  }>(),
}, t => [primaryKey({ columns: [t.pollId, t.memberId] })]);

export const seedPollBallots = pgTable("seed_poll_ballots", {
  pollId: uuid("poll_id").notNull(),
  voterId: uuid("voter_id").notNull(),
  revision: integer("revision").notNull().default(1),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [
  primaryKey({ columns: [t.pollId, t.voterId] }),
  foreignKey({ columns: [t.pollId, t.voterId], foreignColumns: [seedPollMembers.pollId, seedPollMembers.memberId] }),
]);

export const seedPollRatings = pgTable("seed_poll_ratings", {
  pollId: uuid("poll_id").notNull(),
  voterId: uuid("voter_id").notNull(),
  memberId: uuid("member_id").notNull(),
  tier: integer("tier").notNull(), // 0 = Chưa rõ; missing row = chưa chọn
}, t => [
  primaryKey({ columns: [t.pollId, t.voterId, t.memberId] }),
  foreignKey({ columns: [t.pollId, t.voterId], foreignColumns: [seedPollBallots.pollId, seedPollBallots.voterId] }),
  foreignKey({ columns: [t.pollId, t.memberId], foreignColumns: [seedPollMembers.pollId, seedPollMembers.memberId] }),
  check("seed_poll_ratings_tier_check", sql`${t.tier} between 0 and 7`),
]);

export const memberDefaultSeeds = pgTable("member_default_seeds", {
  sourcePollId: uuid("source_poll_id").references(() => seedPolls.id),
  memberId: uuid("member_id").primaryKey().references(() => members.id, { onDelete: "cascade" }),
  seedTier: memberSeedTier("seed_tier"),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  ...auditColumns,
}, (table) => [
  check("member_default_seeds_active_tier", sql`${table.seedTier} IS NULL OR ${table.seedTier} <> 'GOALKEEPER'`),
]);

export const avatars = pgTable("avatars", {
  id: uuid("id").defaultRandom().primaryKey(),
  clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
  memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  blobUrl: text("blob_url").notNull(),
  pathname: text("pathname").notNull(),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  fileSize: integer("file_size").notNull(),
  ...auditColumns,
}, (table) => [
  uniqueIndex("avatars_member_unique").on(table.memberId).where(sql`${table.memberId} IS NOT NULL`),
  uniqueIndex("avatars_user_unique").on(table.userId).where(sql`${table.userId} IS NOT NULL`),
  index("avatars_club_idx").on(table.clubId),
  check("avatars_owner_required", sql`${table.memberId} IS NOT NULL OR ${table.userId} IS NOT NULL`),
  check("avatars_file_size_positive", sql`${table.fileSize} > 0`),
]);

export const permissions = pgTable("permissions", {
  key: varchar("key", { length: 100 }).primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description"),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: userRole("role").notNull(),
    permissionKey: varchar("permission_key", { length: 100 })
      .references(() => permissions.key, { onDelete: "cascade" })
      .notNull(),
    allowed: boolean("allowed").default(false).notNull(),
  },
  (table) => [primaryKey({ columns: [table.role, table.permissionKey] })],
);

export const userPermissionOverrides = pgTable(
  "user_permission_overrides",
  {
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    permissionKey: varchar("permission_key", { length: 100 })
      .references(() => permissions.key, { onDelete: "cascade" })
      .notNull(),
    allowed: boolean("allowed").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.permissionKey] })],
);

export const chargeTypes = pgTable(
  "charge_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    calculation: chargeCalculation("calculation").notNull(),
    defaultAmount: bigint("default_amount", { mode: "number" }).default(0).notNull(),
    iconName: varchar("icon_name", { length: 100 }).default("wallet").notNull(),
    iconStyle: varchar("icon_style", { length: 40 }).default("solid").notNull(),
    color: varchar("color", { length: 20 }).default("#2e7d58"),
    reportAsIcon: boolean("report_as_icon").default(false).notNull(),
    isLossPenalty: boolean("is_loss_penalty").default(false).notNull(),
    reportNextMonth: boolean("report_next_month").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    ...auditColumns,
  },
  (table) => [
    unique("charge_types_club_name_unique").on(table.clubId, table.name),
    check("charge_types_amount_nonnegative", sql`${table.defaultAmount} >= 0`),
  ],
);

export const memberChargeAssignments = pgTable(
  "member_charge_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
    chargeTypeId: uuid("charge_type_id").references(() => chargeTypes.id, { onDelete: "restrict" }).notNull(),
    customAmount: bigint("custom_amount", { mode: "number" }),
    autoOnMatch: boolean("auto_on_match").default(false).notNull(),
    validFrom: date("valid_from").notNull(),
    validUntil: date("valid_until"),
    isActive: boolean("is_active").default(true).notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...auditColumns,
  },
  (table) => [
    index("assignments_member_idx").on(table.memberId),
    index("assignments_effective_idx").on(table.validFrom, table.validUntil, table.isActive),
    check("assignments_amount_nonnegative", sql`${table.customAmount} IS NULL OR ${table.customAmount} >= 0`),
    check("assignments_valid_range", sql`${table.validUntil} IS NULL OR ${table.validUntil} >= ${table.validFrom}`),
  ],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    playedOn: date("played_on").notNull(),
    note: text("note"),
    publicLineupEnabled: boolean("public_lineup_enabled").default(false).notNull(),
    publicLineupToken: varchar("public_lineup_token", { length: 64 }),
    publicLineupPublishedAt: timestamp("public_lineup_published_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...auditColumns,
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    hiddenBy: uuid("hidden_by").references(() => users.id, { onDelete: "set null" }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("matches_club_date_idx").on(table.clubId, table.playedOn),
    uniqueIndex("matches_public_lineup_token_unique")
      .on(table.publicLineupToken)
      .where(sql`${table.publicLineupToken} IS NOT NULL`),
  ],
);

export const matchParticipants = pgTable(
  "match_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "cascade" }).notNull(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    guestName: varchar("guest_name", { length: 160 }),
    seedTier: memberSeedTier("seed_tier"),
    goalkeeperAvailable: boolean("goalkeeper_available").default(false).notNull(),
    seedEvaluatedAt: timestamp("seed_evaluated_at", { withTimezone: true }),
    seedEvaluatedBy: uuid("seed_evaluated_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
  },
  (table) => [
    index("match_participants_match_idx").on(table.matchId),
    uniqueIndex("match_participant_member_unique")
      .on(table.matchId, table.memberId)
      .where(sql`${table.memberId} IS NOT NULL`),
    check("participant_identity_required", sql`${table.memberId} IS NOT NULL OR ${table.guestName} IS NOT NULL`),
  ],
);

export const matchRsvps = pgTable(
  "match_rsvps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "cascade" }).notNull(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
    status: matchRsvpStatus("status").notNull(),
    goalkeeperAvailable: boolean("goalkeeper_available").default(false).notNull(),
    source: matchRsvpSource("source").default("SELF").notNull(),
    respondedBy: uuid("responded_by").references(() => users.id, { onDelete: "set null" }),
    respondedAt: timestamp("responded_at", { withTimezone: true }).defaultNow().notNull(),
    ...auditColumns,
  },
  (table) => [
    unique("match_rsvps_match_member_unique").on(table.matchId, table.memberId),
    index("match_rsvps_match_status_idx").on(table.matchId, table.status),
    index("match_rsvps_member_idx").on(table.memberId),
  ],
);

export const matchTeamVersions = pgTable(
  "match_team_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "cascade" }).notNull(),
    version: integer("version").notNull(),
    status: matchTeamVersionStatus("status").default("DRAFT").notNull(),
    randomKey: varchar("random_key", { length: 100 }),
    initialDrawSnapshot: jsonb("initial_draw_snapshot").$type<TeamDrawSnapshot>(),
    teamCount: integer("team_count").default(2).notNull(),
    lookbackMatches: integer("lookback_matches").default(10).notNull(),
    tierLockedAt: timestamp("tier_locked_at", { withTimezone: true }),
    tierLockedBy: uuid("tier_locked_by").references(() => users.id, { onDelete: "set null" }),
    metrics: jsonb("metrics").default({}).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    unique("match_team_version_number_unique").on(table.matchId, table.version),
    uniqueIndex("match_team_one_draft_unique").on(table.matchId).where(sql`${table.status} = 'DRAFT'`),
    uniqueIndex("match_team_one_confirmed_unique").on(table.matchId).where(sql`${table.status} = 'CONFIRMED'`),
    check("match_team_version_number_positive", sql`${table.version} > 0`),
    check("match_team_count_minimum", sql`${table.teamCount} >= 2`),
    check("match_team_lookback_positive", sql`${table.lookbackMatches} > 0`),
  ],
);

export const matchTeams = pgTable(
  "match_teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    versionId: uuid("version_id").references(() => matchTeamVersions.id, { onDelete: "cascade" }).notNull(),
    teamIndex: integer("team_index").notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    color: varchar("color", { length: 20 }),
    memberCount: integer("member_count").default(0).notNull(),
    goalkeeperCount: integer("goalkeeper_count").default(0).notNull(),
    outfieldSkillScore: integer("outfield_skill_score").default(0).notNull(),
    recentLossScore: integer("recent_loss_score").default(0).notNull(),
    formScoreTotal: integer("form_score_total").default(0).notNull(),
    lowFormCount: integer("low_form_count").default(0).notNull(),
  },
  (table) => [
    unique("match_team_index_unique").on(table.versionId, table.teamIndex),
    check("match_team_index_positive", sql`${table.teamIndex} > 0`),
    check("match_team_counts_nonnegative", sql`${table.memberCount} >= 0 AND ${table.goalkeeperCount} >= 0 AND ${table.formScoreTotal} >= 0 AND ${table.lowFormCount} >= 0`),
  ],
);

export const matchTeamMembers = pgTable(
  "match_team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    versionId: uuid("version_id").references(() => matchTeamVersions.id, { onDelete: "cascade" }).notNull(),
    teamId: uuid("team_id").references(() => matchTeams.id, { onDelete: "cascade" }).notNull(),
    participantId: uuid("participant_id").references(() => matchParticipants.id, { onDelete: "set null" }),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    displayNameSnapshot: varchar("display_name_snapshot", { length: 160 }).notNull(),
    seedTierSnapshot: memberSeedTier("seed_tier_snapshot").notNull(),
    goalkeeperAvailableSnapshot: boolean("goalkeeper_available_snapshot").default(false).notNull(),
    assignedAsGoalkeeper: boolean("assigned_as_goalkeeper").default(false).notNull(),
    recentMatchCountSnapshot: integer("recent_match_count_snapshot").default(0).notNull(),
    recentLossCountSnapshot: integer("recent_loss_count_snapshot").default(0).notNull(),
    recentLossRateSnapshot: integer("recent_loss_rate_snapshot"),
    formScoreSnapshot: integer("form_score_snapshot").default(5000).notNull(),
    formConfidenceSnapshot: integer("form_confidence_snapshot").default(0).notNull(),
    inferredMatchCountSnapshot: integer("inferred_match_count_snapshot").default(0).notNull(),
    desiredPositionsSnapshot: jsonb("desired_positions_snapshot").$type<PlayerPosition[]>().default([]).notNull(),
    playerStrengthSnapshot: varchar("player_strength_snapshot", { length: 20 }).$type<PlayerStrength>(),
    isLocked: boolean("is_locked").default(false).notNull(),
    displayOrder: integer("display_order").default(0).notNull(),
  },
  (table) => [
    uniqueIndex("match_team_participant_version_unique")
      .on(table.versionId, table.participantId)
      .where(sql`${table.participantId} IS NOT NULL`),
    index("match_team_members_team_idx").on(table.teamId),
    check("match_team_member_history_nonnegative", sql`${table.recentMatchCountSnapshot} >= 0 AND ${table.recentLossCountSnapshot} >= 0 AND ${table.inferredMatchCountSnapshot} >= 0`),
    check("match_team_member_loss_rate_range", sql`${table.recentLossRateSnapshot} IS NULL OR (${table.recentLossRateSnapshot} >= 0 AND ${table.recentLossRateSnapshot} <= 10000)`),
    check("match_team_member_form_score_range", sql`${table.formScoreSnapshot} >= 0 AND ${table.formScoreSnapshot} <= 10000`),
    check("match_team_member_form_confidence_range", sql`${table.formConfidenceSnapshot} >= 0 AND ${table.formConfidenceSnapshot} <= 10000`),
  ],
);

export const memberMatchStats = pgTable(
  "member_match_stats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "cascade" }).notNull(),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "cascade" }).notNull(),
    teamVersionId: uuid("team_version_id").references(() => matchTeamVersions.id, { onDelete: "set null" }),
    teamId: uuid("team_id").references(() => matchTeams.id, { onDelete: "set null" }),
    playedOn: date("played_on").notNull(),
    teamCount: integer("team_count"),
    placement: integer("placement"),
    isTied: boolean("is_tied").default(false).notNull(),
    result: matchStatResult("result").notNull(),
    source: matchStatSource("source").notNull(),
    placementScore: integer("placement_score").notNull(),
    formulaVersion: integer("formula_version").default(1).notNull(),
    calculatedAt: timestamp("calculated_at", { withTimezone: true }).defaultNow().notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...auditColumns,
  },
  (table) => [
    unique("member_match_stats_member_match_unique").on(table.memberId, table.matchId),
    index("member_match_stats_member_date_idx").on(table.memberId, table.playedOn),
    index("member_match_stats_club_match_idx").on(table.clubId, table.matchId),
    check("member_match_stats_team_placement_valid", sql`(${table.teamCount} IS NULL AND ${table.placement} IS NULL) OR (${table.teamCount} IS NOT NULL AND ${table.placement} IS NOT NULL AND ${table.teamCount} >= 2 AND ${table.placement} >= 1 AND ${table.placement} <= ${table.teamCount})`),
    check("member_match_stats_score_range", sql`${table.placementScore} >= 0 AND ${table.placementScore} <= 10000`),
    check("member_match_stats_formula_positive", sql`${table.formulaVersion} > 0`),
  ],
);

export const memberCharges = pgTable(
  "member_charges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "restrict" }).notNull(),
    chargeTypeId: uuid("charge_type_id").references(() => chargeTypes.id, { onDelete: "restrict" }).notNull(),
    assignmentId: uuid("assignment_id").references(() => memberChargeAssignments.id, { onDelete: "set null" }),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
    source: chargeSource("source").notNull(),
    chargeDate: date("charge_date").notNull(),
    periodMonth: date("period_month"),
    quantity: integer("quantity").default(1).notNull(),
    unitAmount: bigint("unit_amount", { mode: "number" }).notNull(),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
    isLossPenaltySnapshot: boolean("is_loss_penalty_snapshot").default(false).notNull(),
    reportNextMonthSnapshot: boolean("report_next_month_snapshot").default(false).notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...auditColumns,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("member_charges_member_date_idx").on(table.memberId, table.chargeDate),
    index("member_charges_type_period_idx").on(table.chargeTypeId, table.periodMonth),
    uniqueIndex("member_charges_auto_month_unique")
      .on(table.assignmentId, table.periodMonth)
      .where(sql`${table.source} = 'AUTO_MONTHLY' AND ${table.deletedAt} IS NULL`),
    uniqueIndex("member_charges_auto_match_unique")
      .on(table.matchId, table.memberId, table.chargeTypeId)
      .where(sql`${table.source} = 'MATCH' AND ${table.assignmentId} IS NOT NULL AND ${table.deletedAt} IS NULL`),
    check("member_charges_quantity_positive", sql`${table.quantity} > 0`),
    check("member_charges_amount_nonnegative", sql`${table.unitAmount} >= 0 AND ${table.totalAmount} >= 0`),
  ],
);

export const fundCategories = pgTable(
  "fund_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    direction: fundDirection("direction").notNull(),
    isSystem: boolean("is_system").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    ...auditColumns,
  },
  (table) => [unique("fund_categories_club_name_direction_unique").on(table.clubId, table.name, table.direction)],
);

export const fundTransactions = pgTable(
  "fund_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    direction: fundDirection("direction").notNull(),
    kind: fundTransactionKind("kind").notNull(),
    source: varchar("source", { length: 20 }).default("MANUAL").notNull(),
    categoryId: uuid("category_id").references(() => fundCategories.id, { onDelete: "set null" }),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "restrict" }),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    transactionDate: date("transaction_date").notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...auditColumns,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("fund_transactions_member_date_idx").on(table.memberId, table.transactionDate),
    index("fund_transactions_club_date_direction_idx").on(table.clubId, table.transactionDate, table.direction),
    check("fund_transactions_amount_positive", sql`${table.amount} > 0`),
    check(
      "member_payment_identity",
      sql`${table.kind} <> 'MEMBER_PAYMENT' OR (${table.memberId} IS NOT NULL AND ${table.direction} = 'IN')`,
    ),
  ],
);

import { defaultRules, type Rules } from "../lib/banking/rules";

export const bankReceiptSettings = pgTable("acb_email_settings", {
  exclusionRules: jsonb("exclusion_rules").$type<Rules>().default(defaultRules).notNull(),
  clubId: uuid("club_id").primaryKey().references(() => clubs.id, { onDelete: "cascade" }),
  mode: varchar("mode", { length: 16 }).default("OFF").notNull(),
  emailEnabled: boolean("email_enabled").default(false).notNull(),
  notificationKeyHash: text("notification_key_hash").unique(),
  receiptChannel: varchar("receipt_channel", { length: 16 }).default("NOTIFICATION").notNull(),
  directKeyHash: text("direct_key_hash").unique(),
  legacyIosEnabled: boolean("legacy_ios_enabled").default(false).notNull(),
  receiptActivatedAt: timestamp("ios_activated_at", { withTimezone: true }),
  mailbox: text("mailbox").notNull(),
  sender: text("sender").default("mailalert@acb.com.vn").notNull(),
  subject: text("subject").default("ACB-Dich vu bao so du tu dong").notNull(),
  accountPattern: text("account_pattern").notNull(),
  keyHash: text("key_hash"),
  activatedAt: timestamp("activated_at", { withTimezone: true }),
  lastReceivedAt: timestamp("last_received_at", { withTimezone: true }),
  ...auditColumns,
});

export const bankReceipts = pgTable("acb_email_imports", {
  id: uuid("id").defaultRandom().primaryKey(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  messageId: text("message_id").notNull(),
  source: varchar("source", { length: 20 }).default("ACB_EMAIL").notNull(),
  mailbox: text("mailbox").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
  status: varchar("status", { length: 24 }).notNull(),
  reason: text("reason").notNull(),
  fingerprint: text("fingerprint"),
  amount: bigint("amount", { mode: "number" }),
  transactionDate: date("transaction_date"),
  content: text("content"),
  memberId: uuid("member_id").references(() => members.id),
  transactionId: uuid("transaction_id").references(() => fundTransactions.id),
  accountSuffix: varchar("account_suffix", { length: 4 }),
  bankCode: varchar("bank_code", { length: 24 }),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  linkedManual: boolean("linked_manual").default(false).notNull(),
  ...auditColumns,
}, (table) => [
  unique("acb_email_message_unique").on(table.clubId, table.mailbox, table.messageId),
  uniqueIndex("bank_manual_link_unique").on(table.transactionId).where(sql`${table.linkedManual}`),
  index("acb_email_fingerprint_idx").on(table.clubId, table.fingerprint),
]);

export const tournaments = pgTable("tournaments", {
  id: uuid("id").defaultRandom().primaryKey(),
  clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  startsOn: date("starts_on").notNull(),
  revision: integer("revision").default(1).notNull(),
  state: jsonb("state").$type<import("@/lib/tournament").Tournament>().notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  ...auditColumns,
}, (table) => [index("tournament_club_date_idx").on(table.clubId, table.startsOn)]);

// Keep retired short codes reserved, even if the tournament is deleted.
export const tournamentLinks = pgTable("tournament_links", {
  code: varchar("code", { length: 3 }).primaryKey(),
  tournamentId: uuid("tournament_id").references(() => tournaments.id, { onDelete: "set null" }).unique(),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
  publishedBy: uuid("published_by").references(() => users.id, { onDelete: "set null" }),
});

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clubId: uuid("club_id").references(() => clubs.id, { onDelete: "cascade" }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    action: activityAction("action").notNull(),
    message: text("message"),
    beforeData: jsonb("before_data"),
    afterData: jsonb("after_data"),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("activity_entity_date_idx").on(table.entityType, table.entityId, table.createdAt)],
);

export const monthlyJobRuns = pgTable("monthly_job_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  periodMonth: date("period_month").unique().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: jobStatus("status").default("RUNNING").notNull(),
  createdCount: integer("created_count").default(0).notNull(),
  errorMessage: text("error_message"),
});

export type Club = typeof clubs.$inferSelect;
export type Member = typeof members.$inferSelect;
export type User = typeof users.$inferSelect;
export type ChargeType = typeof chargeTypes.$inferSelect;
export type MemberCharge = typeof memberCharges.$inferSelect;
export type FundTransaction = typeof fundTransactions.$inferSelect;
