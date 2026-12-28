import { notFound } from "next/navigation";
import { AwardBoard } from "@/components/award-board";
import { db } from "@/db";
import { clubs } from "@/db/schema";
import type { PeriodParams } from "@/lib/monthly-awards";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bảng Vinh Danh", robots: { index: false, follow: false } };

export default async function PublicAwards({ searchParams }: { searchParams: Promise<PeriodParams> }) {
  const list = await db.select({ id: clubs.id, name: clubs.name, logo: clubs.logoUrl, version: clubs.updatedAt }).from(clubs).limit(2);
  if (list.length !== 1) notFound();
  const club = list[0];
  return <main className="public-honors">
    <AwardBoard clubId={club.id} params={await searchParams} publicName={club.name}
      logo={club.logo ? "/api/public-report/logo?v=" + club.version.getTime() : null} />
  </main>;
}
