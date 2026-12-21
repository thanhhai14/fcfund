"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { teamInitials } from "@/lib/tournament";

export function CupShield({ name, color }: { name: string; color: string }) {
  return <svg className="cup-logo" aria-hidden="true" viewBox="0 0 32 32" width="20" height="20">
    <path d="M16 1L30 5V14Q30 25 16 31Q2 25 2 14V5Z" fill={color} stroke="#102e49" strokeWidth="1.4" />
    <text x="16" y="20" fontSize="13" fontWeight="900" textAnchor="middle" fill="white"
      stroke="#102e49" strokeWidth="2.5" paintOrder="stroke">{teamInitials(name)}</text>
  </svg>;
}

export function CupLogo({ name, color, imageKey, tournamentId }: {
  name: string; color: string; imageKey?: string; tournamentId?: string;
}) {
  const { token, id } = useParams<{ token?: string; id?: string }>();
  const [failed, setFailed] = useState("");
  const src = token ? `/api/public-tournaments/${token}/team-${imageKey}`
    : `/api/tournaments/${tournamentId ?? id}/banner?logo=${imageKey}`;
  if (!imageKey || failed === src) return <CupShield name={name} color={color} />;
  // Private image routes must receive the viewer's credentials.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="cup-logo" src={src} alt="" width="20" height="20" onError={() => setFailed(src)} />;
}
