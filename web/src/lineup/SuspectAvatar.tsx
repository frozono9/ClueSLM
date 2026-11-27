import React from "react";
import type { LineupSuspect } from "./cases";

interface SuspectAvatarProps {
  suspect: LineupSuspect;
  focused: boolean;
  talking: boolean;
  sweating: boolean;
  interrupting: boolean;
  dimmed: boolean;
}

export const SuspectAvatar: React.FC<SuspectAvatarProps> = ({
  suspect,
  focused,
  talking,
  sweating,
  interrupting,
  dimmed,
}) => {
  const accent = suspect.color;

  return (
    <div
      className={`relative flex flex-col items-center transition-all duration-300 ${
        dimmed ? "opacity-45 scale-95" : "opacity-100 scale-100"
      }`}
    >
      {/* Overhead Spotlight Cone */}
      <div
        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-36 w-28 transition-opacity duration-300"
        style={{
          opacity: focused || interrupting ? 0.9 : 0.22,
          background: `radial-gradient(ellipse at 50% 0%, ${suspect.glow}, transparent 72%)`,
          clipPath: "polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)",
        }}
      />

      {/* Stylized Noir Bust SVG */}
      <svg
        viewBox="0 0 96 108"
        className={`relative z-10 h-24 w-20 sm:h-28 sm:w-24 drop-shadow-2xl transition-transform duration-200 ${
          talking || interrupting ? "-translate-y-1 scale-105" : ""
        }`}
      >
        <defs>
          <linearGradient id={`grad-${suspect.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Shoulders / Coat silhouette */}
        <path
          d="M14 104 C16 74, 28 66, 48 66 C68 66, 80 74, 82 104 Z"
          fill="#111520"
          stroke={focused || interrupting ? accent : "#334155"}
          strokeWidth={focused || interrupting ? "2.4" : "1.5"}
        />

        {/* Collar accent */}
        <path
          d="M34 68 L48 86 L62 68"
          fill="none"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Neck */}
        <rect x="41" y="54" width="14" height="16" rx="5" fill="#1e2433" />

        {/* Head */}
        <ellipse
          cx="48"
          cy="38"
          rx="18"
          ry="21"
          fill="#1e2433"
          stroke={focused || interrupting ? accent : "#475569"}
          strokeWidth={focused || interrupting ? "2.2" : "1.4"}
        />

        {/* Distinct Character Hair / Accessory */}
        {suspect.id === "vex" && (
          <>
            {/* Sharp swept hair + dark shades */}
            <path d="M29 33 C30 16, 48 12, 66 24 C63 17, 46 11, 31 21 Z" fill="#0b0e14" />
            <rect x="33" y="33" width="13" height="7" rx="2" fill="#05060a" stroke={accent} strokeWidth="1.4" />
            <rect x="50" y="33" width="13" height="7" rx="2" fill="#05060a" stroke={accent} strokeWidth="1.4" />
            <line x1="46" y1="36" x2="50" y2="36" stroke={accent} strokeWidth="1.4" />
          </>
        )}

        {suspect.id === "nova" && (
          <>
            {/* Sleek hood + glowing cyan cyber visor */}
            <path
              d="M24 44 C24 16, 72 16, 72 44 C70 28, 60 20, 48 20 C36 20, 26 28, 24 44 Z"
              fill="#0b101b"
              stroke={accent}
              strokeWidth="1.4"
            />
            <rect
              x="33"
              y="33"
              width="30"
              height="6"
              rx="3"
              fill={accent}
              opacity={focused || talking ? "0.95" : "0.65"}
            />
          </>
        )}

        {suspect.id === "knox" && (
          <>
            {/* Buzz cut + intense brows */}
            <path d="M31 28 C33 17, 63 17, 65 28 C58 23, 38 23, 31 28 Z" fill="#0b0e14" />
            <line x1="35" y1="32" x2="44" y2="34" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="61" y1="32" x2="52" y2="34" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx={sweating ? 42 : 40} cy="38" r="2.2" fill="#f8fafc" />
            <circle cx={sweating ? 58 : 56} cy="38" r="2.2" fill="#f8fafc" />
          </>
        )}

        {suspect.id === "iris" && (
          <>
            {/* Sharp noir bob */}
            <path
              d="M27 48 C25 18, 42 13, 48 14 C54 13, 71 18, 69 48 C67 30, 62 22, 48 22 C34 22, 29 30, 27 48 Z"
              fill="#0b0e14"
              stroke={accent}
              strokeWidth="1.2"
            />
            <circle cx={sweating ? 42 : 40} cy="37" r="2.2" fill="#f8fafc" />
            <circle cx={sweating ? 58 : 56} cy="37" r="2.2" fill="#f8fafc" />
          </>
        )}

        {/* Mouth expression */}
        {talking || interrupting ? (
          <ellipse cx="48" cy="49" rx="5.5" ry="3.2" fill={accent} />
        ) : sweating ? (
          <path d="M42 50 Q48 47 54 50" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
        ) : (
          <line x1="43" y1="49" x2="53" y2="49" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
        )}

        {/* Animated Sweat Drop when caught in contradiction */}
        {sweating && (
          <path
            d="M66 26 C66 26 70 32 70 34.5 A4 4 0 1 1 62 34.5 C62 32 66 26 66 26 Z"
            fill="#38bdf8"
            className="animate-sweat"
          />
        )}
      </svg>

      {/* Nameplate */}
      <div
        className={`mt-1 flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider transition-all ${
          interrupting
            ? "border-rose-400 bg-rose-500/25 text-rose-100"
            : focused
            ? "bg-slate-900/95 text-white"
            : "border-slate-800 bg-slate-950/80 text-slate-400"
        }`}
        style={focused && !interrupting ? { borderColor: accent } : undefined}
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: accent }}
        />
        {suspect.name}
      </div>
      <span className="mt-0.5 text-[9.5px] uppercase tracking-widest text-slate-500">
        {sweating ? (
          <span className="font-bold text-rose-400">SWEATING</span>
        ) : interrupting ? (
          <span className="font-bold text-amber-300">CUT IN</span>
        ) : (
          suspect.codename
        )}
      </span>
    </div>
  );
};
