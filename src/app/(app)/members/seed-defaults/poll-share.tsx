"use client";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { showNotice } from "@/components/ui-feedback";

export function PollShare({id,title,closed}: {id:string;title:string;closed:boolean}) {
  const path="/seed-vote/"+id;
  async function share(copy:boolean) {
    const url=location.origin+path;
    try {
      if (!copy && navigator.share) await navigator.share({title,url});
      else { await navigator.clipboard.writeText(url); await showNotice("Đã sao chép liên kết."); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name==="AbortError")) await showNotice(url);
    }
  }
  return <div className="poll-share">
    <Link className="button primary" href={path}><Icon name="calendar-check" /> {closed ? "Xem kết quả" : "Xem bình chọn"}</Link>
    <button type="button" className="button secondary" title="Chia sẻ" aria-label="Chia sẻ" onClick={()=>share(false)}><Icon name="share" /></button>
    <button type="button" className="button secondary" title="Sao chép liên kết" aria-label="Sao chép liên kết" onClick={()=>share(true)}><Icon name="copy" /></button>
  </div>;
}
