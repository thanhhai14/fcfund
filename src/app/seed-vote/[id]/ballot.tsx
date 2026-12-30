"use client";
import { useRef, useState } from "react";
import { normalizeSearch } from "@/components/collection-controls";
import { MemberIdentity } from "@/components/member-identity";
import { Icon } from "@/components/icon";
import { saveBallot } from "./actions";

type Candidate = { id:string; name:string; goalkeeper:boolean; avatar:number|null; search:string };

export function Ballot({ rows, pollId, voterId, initial, revision, submitted }: {
  rows:Candidate[]; pollId:string; voterId:string; initial:Record<string,number>; revision:number; submitted:boolean;
}) {
  const [choices,setChoices] = useState(initial);
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState(revision ? "Đã lưu nháp" : "");
  const [sent,setSent] = useState(submitted);
  const version = useRef(revision);
  const sequence = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(initial);
  const count = Object.keys(choices).length;

  function save(values:Record<string,number>, submit:boolean) {
    if (timer.current) clearTimeout(timer.current);
    if (submit) setBusy(true);
    setMessage(submit ? "Đang gửi…" : "Đang lưu nháp…");
    function enqueue() {
      sequence.current = sequence.current.then(async () => {
        try {
          const result = await saveBallot({pollId,revision:version.current,choices:values,submit});
          if (result.revision) version.current = result.revision;
          if (submit && result.revision) setSent(true);
          if (latest.current === values) setMessage(result.error ?? (submit ? "Đã gửi phiếu" : "Đã lưu nháp"));
        } catch {
          setMessage("Chưa xác nhận lưu. Kiểm tra kết nối và tải lại trước khi tiếp tục.");
        } finally { if (submit) setBusy(false); }
      });
    }
    if (submit) enqueue(); else timer.current = setTimeout(enqueue,350);
  }

  return <section className="panel poll-ballot tier-history">
    <div className="poll-tools">
      <strong>{sent ? "Phiếu của bạn · Đã gửi" : `Đã đánh giá ${count}/${rows.length}`}</strong>
      <progress value={count} max={rows.length} aria-label="Tiến độ" />
      <input type="search" placeholder="Tìm tên, biệt danh, số áo…" aria-label="Tìm thành viên" value={query} onChange={e=>setQuery(e.target.value)} />
      <select aria-label="Lọc phiếu" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">Tất cả</option><option value="todo">Chưa đánh giá</option><option value="done">Đã đánh giá</option><option value="gk">GK</option>
      </select>
    </div>
    {rows.filter(r=>normalizeSearch(r.search).includes(normalizeSearch(query)) &&
      (filter==="gk"?r.goalkeeper:filter==="todo"?choices[r.id]===undefined:filter==="done"?choices[r.id]!==undefined:true))
      .map(r=><div key={r.id} className="poll-player">
        <div>
          <MemberIdentity name={r.name} memberId={r.id} avatarVersion={r.avatar}
            secondary={r.id===voterId?"Bạn · Chỉ tham khảo":r.goalkeeper?"GK":undefined} />
          {r.goalkeeper && <small>Đây là GK, hãy bình chọn theo GK, khi đá sẽ được cân đối lại</small>}
        </div>
        <div role="group" aria-label={"Đánh giá "+r.name} className="poll-options">
          {[1,2,3,4,5,6,7,0].map(tier=><button type="button" key={tier} data-seed-tier={tier}
            disabled={sent||busy} aria-pressed={choices[r.id]===tier} aria-label={tier?"Tier "+tier:"Chưa rõ"}
            onClick={()=>{
              const next={...latest.current,[r.id]:tier};
              latest.current=next; setChoices(next); save(next,false);
            }}>{tier||"Chưa rõ"}</button>)}
        </div>
      </div>)}
    {!sent && <footer className="poll-submit">
      <small role="status">{message}</small>
      <button className="button primary" disabled={count!==rows.length||busy} onClick={()=>{
        if(window.confirm("Mọi thành viên đã đăng nhập cùng đội sẽ thấy ngay tên bạn và từng lựa chọn. Không thể sửa sau khi gửi. Xác nhận gửi?")) save(choices,true);
      }}><Icon name="check" /> Gửi bình chọn</button>
    </footer>}
  </section>;
}
