import { desc, eq, and } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, avatars, members, users } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { addCommentAction } from "@/app/(app)/mutations";
import { MemberIdentity } from "./member-identity";
import { PendingButton } from "./mutation-form";

const actionLabels = {
  CREATE: "đã tạo",
  UPDATE: "đã cập nhật",
  DELETE: "đã xóa",
  RESTORE: "đã khôi phục",
  RESET_PASSWORD: "đã đặt lại mật khẩu",
  COMMENT: "đã bình luận",
};

export async function Chatter({
  clubId,
  entityType,
  entityId,
  path,
  hideHeading = false,
}: {
  clubId: string;
  entityType: string;
  entityId: string;
  path: string;
  hideHeading?: boolean;
}) {
  const logs = await db
    .select({
      id: activityLogs.id,
      action: activityLogs.action,
      message: activityLogs.message,
      createdAt: activityLogs.createdAt,
      actorDisplayName: users.displayName,
      actorName: members.fullName,
      actorPhone: users.phoneNormalized,
      actorUserId: users.id,
      actorMemberId: users.memberId,
      avatarUpdatedAt: avatars.updatedAt,
    })
    .from(activityLogs)
    .leftJoin(users, eq(activityLogs.actorId, users.id))
    .leftJoin(members, eq(users.memberId, members.id))
    .leftJoin(avatars, eq(users.id, avatars.userId))
    .where(
      and(
        eq(activityLogs.clubId, clubId),
        eq(activityLogs.entityType, entityType),
        eq(activityLogs.entityId, entityId),
      ),
    )
    .orderBy(desc(activityLogs.createdAt))
    .limit(30);

  return (
    <section className="chatter">
      {!hideHeading && <div className="panel-heading">
        <div><span className="eyebrow">Tracking log</span><h2>Chatter</h2></div>
      </div>}
      <form action={addCommentAction} className="comment-form">
        <input type="hidden" name="entityType" value={entityType} />
        <input type="hidden" name="entityId" value={entityId} />
        <input type="hidden" name="path" value={path} />
        <input name="message" placeholder="Thêm ghi chú..." required />
        <PendingButton className="button secondary small" pendingLabel="Đang gửi…">Gửi</PendingButton>
      </form>
      <div className="timeline">
        {logs.map((log) => (
          <div key={log.id}>
            <span className="timeline-dot" />
            <div>
              <p className="chatter-actor"><MemberIdentity memberId={log.actorMemberId} userId={log.actorUserId} name={log.actorDisplayName ?? log.actorName ?? log.actorPhone ?? "Hệ thống"} avatarVersion={log.avatarUpdatedAt} compact /><span>{actionLabels[log.action]}</span></p>
              {log.message && <blockquote>{log.message}</blockquote>}
              <time>{formatDateTime(log.createdAt)}</time>
            </div>
          </div>
        ))}
        {!logs.length && <p className="muted">Chưa có hoạt động.</p>}
      </div>
    </section>
  );
}
