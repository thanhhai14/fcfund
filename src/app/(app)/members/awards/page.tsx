import { redirect } from "next/navigation";
import { AwardBoard } from "@/components/award-board";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import type { PeriodParams } from "@/lib/monthly-awards";
import { can } from "@/lib/permissions";

export const metadata = { title: "Bảng Vinh Danh" };

export default async function AwardsPage({ searchParams }: { searchParams: Promise<PeriodParams> }) {
  const user = await requireUser();
  if (!(await can(PERMISSIONS.MEMBERS_VIEW))) redirect("/dashboard");
  if (!(await can(PERMISSIONS.MATCH_FORM_REPORT_VIEW))) redirect("/members");
  return <AwardBoard clubId={user.clubId} params={await searchParams} viewer={user.memberId} />;
}
