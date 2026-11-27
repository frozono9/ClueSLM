import type { SuspectProfile } from "../types";

const INK = "#2a1a10";

export const DETECTIVE: SuspectProfile = {
  id: "detective",
  name: "You",
  role: "Detective",
  color: "#c9a36a",
  signature_item: "deerstalker",
  trait: "",
};

/** Hats & accessories drawn on a 60×80 pawn whose head is centred at (30,26) r=12. */
function Hat({ id, color }: { id: string; color: string }) {
  switch (id) {
    case "evelyn": // high bun with a jewelled pin
      return (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M18 24c0-9 5-14 12-14s12 5 12 14c-3-5-7-7-12-7s-9 2-12 7Z" fill="#3a2215" />
          <circle cx="30" cy="9" r="5.5" fill="#3a2215" />
          <circle cx="35" cy="7" r="2" fill="#ffe27a" />
        </g>
      );
    case "julian": // top hat
      return (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
          <rect x="21" y="-2" width="18" height="16" rx="1.5" fill="#1d1d24" />
          <rect x="21" y="9" width="18" height="3.5" fill="#c0392b" />
          <path d="M14 16c4-2.5 28-2.5 32 0-1 2.5-30 2.5-32 0Z" fill="#1d1d24" />
        </g>
      );
    case "arthur": // bowler
      return (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M20 17c0-8 4.5-12 10-12s10 4 10 12Z" fill="#2b2b2b" />
          <path d="M15 18c4-2.5 26-2.5 30 0-2 2.5-28 2.5-30 0Z" fill="#2b2b2b" />
        </g>
      );
    case "clara": // beret with a quill
      return (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M40 9c3 -6 6-8 9-8-1 4-4 8-9 10" fill="#fff6e0" />
          <ellipse cx="29" cy="15" rx="14" ry="6" fill="#7a1f3d" />
          <circle cx="29" cy="9.5" r="2" fill="#7a1f3d" />
        </g>
      );
    case "marco": // wide fedora
      return (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M21 16c0-8 4-11 9-11s9 3 9 11Z" fill="#6b4a2b" />
          <rect x="21" y="12" width="18" height="3" fill="#2a1a10" stroke="none" />
          <path d="M11 17c6-3 32-3 38 0-3 3-35 3-38 0Z" fill="#6b4a2b" />
        </g>
      );
    case "detective": // deerstalker
      return (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M18 20c0-9 5-13 12-13s12 4 12 13Z" fill="#a0784a" />
          <path d="M20 12l20 0M19 16h22" stroke="#7a5530" strokeWidth="1.4" />
          <path d="M40 18l9 2-9 2Z M20 18l-9 2 9 2Z" fill="#a0784a" />
          <circle cx="30" cy="6.5" r="2" fill="#7a5530" />
        </g>
      );
    default:
      return null;
  }
}

function Accessory({ id }: { id: string }) {
  switch (id) {
    case "arthur":
      return <path d="M24 39l6 3 6-3v6l-6-3-6 3Z" fill="#c0392b" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />;
    case "evelyn":
      return <path d="M22 43c5 4 11 4 16 0" fill="none" stroke="#fff6e0" strokeWidth="2.6" strokeDasharray="0.1 4" strokeLinecap="round" />;
    case "julian":
      return <path d="M30 41v10" stroke="#e9e9ef" strokeWidth="2.2" strokeLinecap="round" />;
    case "clara":
      return <path d="M23 41h14" stroke="#fff6e0" strokeWidth="2.6" strokeLinecap="round" />;
    case "marco":
      return <path d="M25 40l5 8 5-8" fill="none" stroke="#fff6e0" strokeWidth="2.2" strokeLinejoin="round" />;
    case "detective":
      return <path d="M23 41l7 7 7-7" fill="none" stroke="#7a5530" strokeWidth="2.2" strokeLinejoin="round" />;
    default:
      return null;
  }
}

/** A chunky board-game token with a personality. */
export function Pawn({ suspect, size = 40, className = "" }: { suspect: SuspectProfile; size?: number; className?: string }) {
  const gid = `pw-${suspect.id}`;
  return (
    <svg viewBox="0 -4 60 86" width={size} height={size * (86 / 60)} className={className} style={{ overflow: "visible", flex: "none" }} aria-label={suspect.name}>
      <defs>
        <radialGradient id={gid} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".55" />
          <stop offset=".35" stopColor={suspect.color} stopOpacity="1" />
          <stop offset="1" stopColor={suspect.color} />
        </radialGradient>
        <linearGradient id={`${gid}-shade`} x1="0" x2="1">
          <stop offset=".55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".28" />
        </linearGradient>
      </defs>
      <ellipse cx="30" cy="77" rx="18" ry="4.5" fill="#000" opacity=".35" />
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <ellipse cx="30" cy="70" rx="18" ry="6.5" fill={suspect.color} />
        <path d="M13 70c0-13 7-24 11-30h12c4 6 11 17 11 30Z" fill={`url(#${gid})`} />
        <path d="M13 70c0-13 7-24 11-30h12c4 6 11 17 11 30Z" fill={`url(#${gid}-shade)`} stroke="none" />
        <ellipse cx="30" cy="40" rx="11" ry="3.6" fill={suspect.color} />
        <circle cx="30" cy="26" r="12.5" fill={`url(#${gid})`} />
      </g>
      {/* face */}
      <ellipse cx="25.5" cy="27" rx="1.9" ry="2.4" fill={INK} />
      <ellipse cx="34.5" cy="27" rx="1.9" ry="2.4" fill={INK} />
      <circle cx="26.1" cy="26.2" r=".7" fill="#fff" />
      <circle cx="35.1" cy="26.2" r=".7" fill="#fff" />
      <Hat id={suspect.id} color={suspect.color} />
      <Accessory id={suspect.id} />
    </svg>
  );
}

/** Head-and-shoulders cameo of the pawn, for lists, chat and cards. */
export function Portrait({
  suspect,
  size = 64,
  dim = false,
  ring = false,
  className = "",
}: {
  suspect: SuspectProfile;
  size?: number;
  dim?: boolean;
  ring?: boolean;
  className?: string;
}) {
  const gid = `pt-${suspect.id}`;
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      style={{ filter: dim ? "grayscale(1) brightness(.7)" : undefined, flex: "none" }}
      aria-label={suspect.name}
      role="img"
    >
      <defs>
        <radialGradient id={`${gid}-bg`} cx="50%" cy="35%" r="70%">
          <stop offset="0" stopColor="#fff6e0" />
          <stop offset="1" stopColor="#e9d6a8" />
        </radialGradient>
        <clipPath id={`${gid}-c`}>
          <circle cx="60" cy="60" r="56" />
        </clipPath>
      </defs>
      <circle cx="60" cy="60" r="56" fill={`url(#${gid}-bg)`} />
      <circle cx="60" cy="60" r="56" fill={suspect.color} opacity=".22" />
      <g clipPath={`url(#${gid}-c)`}>
        <g transform="translate(9 14) scale(1.7)">
          <Pawn suspect={suspect} size={60} />
        </g>
      </g>
      <circle cx="60" cy="60" r="56" fill="none" stroke={INK} strokeWidth={ring ? 6 : 4.5} />
      {ring && <circle cx="60" cy="60" r="50" fill="none" stroke={suspect.color} strokeWidth="3" />}
    </svg>
  );
}
