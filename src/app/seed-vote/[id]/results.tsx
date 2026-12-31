"use client";

import { useMemo, useState } from "react";
import { CollectionToolbar, normalizeSearch } from "@/components/collection-controls";
import { Icon } from "@/components/icon";
import { ListPhoto } from "@/components/list-photo";
import { MemberAvatar, MemberIdentity } from "@/components/member-identity";
import { SeedTierBadge } from "@/components/seed-tier-badge";
import { SettingsSubgroup } from "@/components/settings-group";
import { MIN_RATINGS } from "@/lib/seed-poll-score";
import { resultDisplay, type PollRating } from "@/lib/seed-poll-preview";
import { RatingLine, type Player } from "./submitted";

const categories = ["Tăng","Giảm","Giữ nguyên","Cấp mới","Thiếu phiếu","Ngừng hoạt động"];

export function Results({ players, ratings, preview, title, updated, pending, refresh }: {
  players: Player[]; ratings: PollRating[]; preview: boolean; title: string; updated: string;
  pending: boolean; refresh: () => void;
}) {
  const [query,search] = useState("");
  const [filter,setFilter] = useState("");
  const [sort,setSort] = useState("tier");
  const [expanded,expand] = useState("");
  const heading = preview ? "Kết quả dự kiến" : "Kết quả Hạt giống";
  const label = preview ? "Tier dự kiến" : "Tier chính thức";
  const { rows, senders, votes } = useMemo(()=>{
    const senders = new Map(players.map(p=>[p.id,p]));
    const votes = new Map<string,PollRating[]>();
    for (const vote of ratings) {
      const list=votes.get(vote.target) ?? [];
      list.push(vote);
      votes.set(vote.target,list);
    }
    const rows=players.flatMap(p=>{
      const r=p.result;
      if (!r) return [];
      const {previous,tier,delta,status}=resultDisplay(r,preview);
      const average=r.count ? (r.sum/r.count).toLocaleString("vi-VN",{maximumFractionDigits:4}) : "—";
      const progress=status==="Thiếu phiếu" ? r.count+"/"+MIN_RATINGS : String(r.count);
      const movement=r.reason ? status : delta ? (delta>0?"↑ ":"↓ ")+Math.abs(delta) : status;
      return [{...p,r,previous,tier,delta,status,average,progress,movement}];
    });
    return {rows,senders,votes};
  },[players,ratings,preview]);
  const visible=rows.filter(p=>(!filter || p.status===filter) && normalizeSearch(p.name).includes(normalizeSearch(query)))
    .sort((a,b)=>(sort==="tier" ? (a.tier??8)-(b.tier??8) : sort==="count" ? b.r.count-a.r.count : 0) || a.name.localeCompare(b.name,"vi"));
  const total = new Set(ratings.map(v=>v.voter)).size;
  return <section className="panel form-stack seed-badges poll-results">
    <div className="poll-result-heading">
      <h2>{heading}</h2>
      <button type="button" className="button secondary icon-only" disabled={pending} title="Làm mới kết quả" aria-label="Làm mới kết quả" onClick={refresh}><Icon name="refresh" /></button>
    </div>
    <small role="status">{total} phiếu đã gửi · {pending ? "Đang cập nhật…" : "Cập nhật "+updated}</small>
    {preview && <p className="poll-advisory">Tier dự kiến có thể thay đổi. Nếu còn dưới {MIN_RATINGS} đánh giá hợp lệ khi tổng kết, Hạt giống hiện tại sẽ được giữ nguyên.</p>}
    <div className="poll-metrics">
      {categories.map(status=>{
        const count=rows.filter(r=>r.status===status).length;
        if (!count && status==="Ngừng hoạt động") return null;
        return <div key={status}><b className={status==="Tăng"?"money-in":status==="Giảm"?"money-out":""}>{count}</b><small>{status}</small></div>;
      })}
    </div>
    <CollectionToolbar query={query} onQueryChange={search} placeholder="Tìm cầu thủ…" count={visible.length}
      photo={<ListPhoto title={heading} period={title+" · "+updated} rows={visible} isVisible={()=>true}
        columns={[{id:"member",label:"Cầu thủ"},{id:"previous",label:"Tier trước"},{id:"average",label:"Trung bình"},
          {id:"count",label:"Phiếu hợp lệ"},{id:"tier",label},{id:"change",label:"Thay đổi"}]}
        fields={{
          member:p=><MemberIdentity name={p.name} memberId={p.id} avatarVersion={p.avatar} compact secondary={p.goalkeeper?"GK":undefined}/>,
          previous:p=>p.previous?"Tier "+p.previous:"Chưa có", average:p=>p.average, count:p=>p.progress,
          tier:p=>p.tier?"Tier "+p.tier:preview?"—":p.previous?"Tier "+p.previous:"Chưa có",
          change:p=>p.movement,
        }} summary={preview?"Dự kiến · Dưới 10 đánh giá hợp lệ: không cập nhật Hạt giống.":total+" phiếu đã gửi"} />}>
      <select aria-label="Lọc kết quả" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">Tất cả kết quả</option>
        {categories.map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="Sắp xếp kết quả" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="tier">Tier 1 → 7</option><option value="name">Tên A–Z</option><option value="count">Nhiều phiếu trước</option>
      </select>
    </CollectionToolbar>
    {!visible.length && <p className="collection-empty">Không tìm thấy cầu thủ phù hợp.</p>}
    {visible.map(p=>{
      const {id,name,avatar,goalkeeper,r,previous,tier,delta,progress,average,movement}=p;
      const received=votes.get(id)??[];
      const self=received.some(v=>v.voter===id);
      const unknown=received.filter(v=>v.voter!==id && !v.tier).length;
      return <SettingsSubgroup key={id} name="seed-results" onToggle={e=>{
        const open=e.currentTarget.open;
        expand(old=>open?id:old===id?"":old);
      }}
        icon={<MemberAvatar memberId={id} name={name} avatarVersion={avatar} />}
        title={<>{name}{goalkeeper && <span className="poll-gk">GK</span>}</>}
        description={<>
          <span className="poll-change">
            <SeedTierBadge tier={previous} />
            {tier && <><span>→</span><SeedTierBadge tier={tier} /></>}
            <b className={r.reason?"poll-insufficient":delta>0?"money-in":delta<0?"money-out":""}>{movement}</b>
          </span>
          {preview && tier && <b>Tier dự kiến: {tier} · </b>}TB: {average} · {progress} phiếu hợp lệ
          {preview && p.status==="Thiếu phiếu" && <span className="poll-shortfall">
            <progress max={MIN_RATINGS} value={r.count} aria-label="Số đánh giá hợp lệ" /> Còn thiếu {MIN_RATINGS-r.count}
          </span>}
        </>}>
        {expanded===id && <>
          <p>{received.length} phiếu · Tự đánh giá: {Number(self)} · Chưa rõ: {unknown} · Điểm lệch: {r.flagged.length} · Hợp lệ: {r.count}</p>
          <div className="poll-bars">{r.distribution.map((count,i)=>
            <div key={i} data-seed-tier={i+1}><SeedTierBadge tier={i+1} />
              <progress aria-label={"Tier "+(i+1)} value={count} max={r.count||1} /> <b>{count}</b>
            </div>)}</div>
          {r.flagged.length>0 && <small>{preview?"Tạm không tính":"Không tính"} {r.flagged.length} điểm cách mốc {r.median} từ 3 Tier vì ít nhất 80% điểm nằm trong khoảng ±1 Tier quanh mốc này.</small>}
          {received.length>0 && <SettingsSubgroup icon="users" title="Người đánh giá" badge={String(received.length)}>
            <div className="poll-status-list">{received.map(v=>{
              const sender=senders.get(v.voter);
              return sender && <RatingLine key={v.voter} player={sender} target={p} senderId={sender.id} tier={v.tier} preview={preview} />;
            })}</div>
          </SettingsSubgroup>}
        </>}
      </SettingsSubgroup>;
    })}
  </section>;
}
