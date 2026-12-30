"use client";
import { useEffect } from "react";
import { seedVoteLink } from "@/lib/seed-vote-link";

// Zalo can complete through a callback or PWA handoff back to the dashboard.
export function SeedVoteReturn({remember, clear}: {remember?:string; clear?:boolean}) {
  useEffect(()=>{
    try {
      const key = "fcfund:seed-vote-next";
      if (seedVoteLink(remember)) {
        sessionStorage.setItem(key, JSON.stringify({ path:remember, expires:Date.now()+600000 }));
        return;
      }
      const raw=sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      if (!clear && raw) {
        const { path, expires } = JSON.parse(raw);
        if (seedVoteLink(path) && expires>Date.now()) location.replace(path);
      }
    } catch { /* The original link remains usable when storage is disabled. */ }
  },[remember,clear]);
  return null;
}
