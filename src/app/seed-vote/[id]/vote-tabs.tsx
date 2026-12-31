"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { PagePin } from "@/components/page-pin";
import { Icon } from "@/components/icon";
import type { PollRating } from "@/lib/seed-poll-preview";
import { SubmittedBallots, type Player } from "./submitted";
import { Results } from "./results";

type Phase = "closed" | "open" | "scheduled" | "cancelled" | "waiting";
type Tab = "vote" | "submitted" | "results";

export function VoteTabs({ phase, manager, submitted, viewer, title, info, children, ratings, players, updated }: {
  phase: Phase; manager: boolean; submitted: boolean; viewer: string | null; title: string;
  info: ReactNode; children: ReactNode; ratings: PollRating[]; players: Player[]; updated: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [choice, choose] = useState<{phase: Phase; tab: Tab}>();
  const preview = phase === "open" || phase === "waiting";
  const tab = choice?.phase === phase ? choice.tab : phase === "closed" || phase === "waiting" ? "results" : "vote";
  const refresh = () => start(() => router.refresh());
  const tabs: [Tab, string, string][] = [
    ["vote", "calendar-check", submitted ? "Phiếu của tôi" : phase === "open" && children ? "Bình chọn" : "Thông tin"],
    ["submitted","list","Phiếu đã gửi"],
  ];
  if (preview || phase === "closed") tabs.push(["results","chart",preview ? "Kết quả dự kiến" : "Kết quả"]);
  return <div className="poll-page">
    <PagePin>
      <PageHeader eyebrow="Thành viên" title="Bình chọn Hạt giống" action={
        <Link className="button secondary" href={manager?"/members/seed-defaults?tab=polls":"/dashboard"}>
          ← {manager?"Hạt giống":"Tổng quan"}
        </Link>} />
      {phase !== "scheduled" && <nav className="poll-tabs vote-tabs" aria-label="Nội dung bình chọn">
        {tabs.map(([id,icon,label]) => <button key={id} type="button" aria-pressed={tab===id}
          onClick={()=>{
            choose({phase,tab:id});
            if (id!=="vote") refresh();
            window.scrollTo(0,0);
          }}><Icon name={icon} />{label}</button>)}
      </nav>}
    </PagePin>
    <div className="poll-overview" hidden={tab!=="vote"}>{info}</div>
    {tab!=="vote" && <strong className="poll-context">{title}</strong>}
    <div hidden={tab!=="vote"}>{children}</div>
    {tab==="submitted" && (ratings.length
      ? <SubmittedBallots viewer={viewer} players={players} ratings={ratings} preview={preview} />
      : <p className="panel collection-empty">Chưa có phiếu nào được gửi.</p>)}
    {tab==="results" && <Results players={players} ratings={ratings} title={title} preview={preview}
      updated={updated} refresh={refresh} pending={pending} />}
  </div>;
}
