import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clubs, tournaments } from "@/db/schema";
import { PERMISSIONS } from "@/lib/constants";
import { can, requirePermission } from "@/lib/permissions";
import { formats, schedule } from "@/lib/tournament";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { BannerThumbnail } from "@/components/tournament-banner";
import { Icon } from "@/components/icon";
import { MutationForm } from "@/components/mutation-form";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { updateTournament } from "./actions";
import { CupTeamName } from "./team-name";

export const metadata = { title: "Giải đấu" };

export default async function Cups() {
  const user = await requirePermission(PERMISSIONS.TOURNAMENTS_VIEW);
  const manage = await can(PERMISSIONS.TOURNAMENTS_MANAGE);
  const [club] = await db.select({ name: clubs.name }).from(clubs).where(eq(clubs.id, user.clubId)).limit(1);
  const rows = (
    await db
      .select()
      .from(tournaments)
      .where(eq(tournaments.clubId, user.clubId))
      .orderBy(desc(tournaments.startsOn), desc(tournaments.createdAt))
  ).filter((row) => manage || row.state.confirmed);
  return (
    <>
      <PageHeader
        eyebrow={club?.name ?? "Đội bóng"}
        title="Giải đấu"
        description="Các giải nội bộ của đội bóng"
        action={
          manage ? (
            <Link className="button primary" href="/tournaments/new">
              <Icon name="plus" /> Tạo giải đấu
            </Link>
          ) : null
        }
      />
      <div className="cup-grid">
        {rows.map(({ id, title, startsOn, revision, state: t }) => {
          const { games, complete, champion } = schedule(t);
          const resultCount = Object.keys(t.results).length;
          return (
            <article key={id} className="cup-tile cup-list-tile">
              <Link href={"/tournaments/" + id} className="cup-tile-link">
                {t.banner && <BannerThumbnail key={t.banner.key} id={id} banner={t.banner} />}
                <div className="cup-line">
                  <small>{formatDate(startsOn)}</small>
                  <b>
                    {complete ? "Kết thúc" : games.length ? "Đã xếp lịch" : t.confirmed ? "Đã chốt đội" : "Nháp"}
                  </b>
                </div>
                <h2>{title}</h2>
                <p>
                  {formats[t.rules.format]} · Sân {t.rules.size} · {t.rules.count} đội
                </p>
                <strong>
                  {complete
                    ? <>Vô địch · <CupTeamName tournamentId={id} team={t.teams[champion]} index={champion} /></>
                    : games.length
                      ? resultCount + " / " + games.length + " trận đã đấu"
                      : t.roster.length + " cầu thủ"}
                </strong>
              </Link>
              {manage && !resultCount && (
                <MutationForm className="cup-tile-actions" action={updateTournament.bind(null, id, revision)}>
                  <input type="hidden" name="op" value="delete" />
                  <ConfirmSubmitButton message={`Xóa giải “${title}” và toàn bộ đội hình, lịch đấu của giải? Không thể hoàn tác.`}>
                    <Icon name="trash" /> Xóa giải đấu
                  </ConfirmSubmitButton>
                </MutationForm>
              )}
            </article>
          );
        })}
      </div>
      {!rows.length && (
        <article className="panel empty-state">
          <Icon name="trophy" />
          <h2>Chưa có giải đấu</h2>
        </article>
      )}
    </>
  );
}
