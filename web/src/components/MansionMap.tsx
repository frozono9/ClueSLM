import React from "react";
import type { CaseData, PhysicalClue, SuspectProfile } from "../types";

interface MansionMapProps {
  caseData: CaseData;
  positions: Record<string, string>;
  suspicionMatrix: Record<string, Record<string, number>>;
  discoveredClues: string[];
  activeSpeakerId: string | null;
  activeDialogue: string | null;
  selectedSuspectId: string | null;
  selectedRoomId: string | null;
  showSuspicionGraph: boolean;
  revealTruth?: boolean;
  onSelectSuspect: (suspectId: string) => void;
  onSelectRoom: (roomId: string) => void;
  onClickClue?: (clue: PhysicalClue) => void;
}

interface RoomRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

const ROOM_LAYOUT: Record<string, RoomRect> = {
  conservatory: { x: 245, y: 24, w: 310, h: 132, cx: 400, cy: 90 },
  study: { x: 28, y: 186, w: 235, h: 152, cx: 145, cy: 262 },
  dining: { x: 537, y: 186, w: 235, h: 152, cx: 655, cy: 262 },
  library: { x: 28, y: 368, w: 235, h: 148, cx: 145, cy: 442 },
  foyer: { x: 288, y: 350, w: 224, h: 166, cx: 400, cy: 433 },
  cellar: { x: 537, y: 368, w: 235, h: 148, cx: 655, cy: 442 },
};

const CORRIDORS: [string, string][] = [
  ["conservatory", "study"],
  ["conservatory", "dining"],
  ["study", "foyer"],
  ["dining", "foyer"],
  ["study", "library"],
  ["library", "foyer"],
  ["dining", "cellar"],
];

function initials(name: string): string {
  return name
    .replace(/^(Lady|Dr\.|Lord)\s+/i, "")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export const MansionMap: React.FC<MansionMapProps> = ({
  caseData,
  positions,
  suspicionMatrix,
  discoveredClues,
  activeSpeakerId,
  activeDialogue,
  selectedSuspectId,
  selectedRoomId,
  showSuspicionGraph,
  revealTruth = false,
  onSelectSuspect,
  onSelectRoom,
  onClickClue,
}) => {
  // Compute pixel coordinates for each suspect inside their current room
  const suspectsByRoom: Record<string, SuspectProfile[]> = {};
  for (const s of caseData.suspects) {
    const rid = positions[s.id] || "foyer";
    if (!suspectsByRoom[rid]) suspectsByRoom[rid] = [];
    suspectsByRoom[rid].push(s);
  }

  const suspectCoords: Record<string, { x: number; y: number }> = {};
  for (const [rid, list] of Object.entries(suspectsByRoom)) {
    const rect = ROOM_LAYOUT[rid] ?? ROOM_LAYOUT.foyer;
    const n = list.length;
    list.forEach((s, idx) => {
      if (n === 1) {
        suspectCoords[s.id] = { x: rect.cx, y: rect.cy + 8 };
      } else {
        const angle = (idx / n) * Math.PI * 2 - Math.PI / 2;
        const rx = Math.min(62, rect.w * 0.28);
        const ry = Math.min(34, rect.h * 0.23);
        suspectCoords[s.id] = {
          x: rect.cx + Math.cos(angle) * rx,
          y: rect.cy + 8 + Math.sin(angle) * ry,
        };
      }
    });
  }

  // Build suspicion edges >= 0.35
  const edges: { from: string; to: string; score: number }[] = [];
  if (showSuspicionGraph) {
    for (const [fromId, row] of Object.entries(suspicionMatrix)) {
      for (const [toId, score] of Object.entries(row)) {
        if (fromId !== toId && score >= 0.35) {
          edges.push({ from: fromId, to: toId, score });
        }
      }
    }
  }

  const activeSpeaker = caseData.suspects.find((s) => s.id === activeSpeakerId) ?? null;
  const activePos = activeSpeakerId ? suspectCoords[activeSpeakerId] : null;

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0c1018] shadow-2xl shadow-black/60">
      {/* Subtle ambient vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(245, 158, 11, 0.06), transparent 65%)",
        }}
      />

      <svg
        viewBox="0 0 800 540"
        className="block h-auto w-full select-none"
        role="img"
        aria-label="Blackwood Manor Floorplan and Suspicion Graph"
      >
        <defs>
          <pattern id="floorGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="rgba(148,163,184,0.06)"
              strokeWidth="1"
            />
          </pattern>
          <marker
            id="arrow-amber"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f59e0b" />
          </marker>
          <marker
            id="arrow-crimson"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f43f5e" />
          </marker>
          <filter id="glowSoft" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Background blueprint grid */}
        <rect x="0" y="0" width="800" height="540" fill="url(#floorGrid)" />

        {/* Central Manor Hallway Emblem */}
        <g opacity="0.55">
          <circle
            cx="400"
            cy="252"
            r="68"
            fill="rgba(15, 23, 42, 0.7)"
            stroke="rgba(245, 158, 11, 0.22)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text
            x="400"
            y="246"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="10"
            letterSpacing="3"
            fontWeight="600"
          >
            BLACKWOOD
          </text>
          <text
            x="400"
            y="262"
            textAnchor="middle"
            fill="#f59e0b"
            fontSize="11"
            letterSpacing="2.5"
            fontWeight="700"
          >
            MANOR
          </text>
        </g>

        {/* Corridors connecting rooms */}
        {CORRIDORS.map(([a, b]) => {
          const ra = ROOM_LAYOUT[a];
          const rb = ROOM_LAYOUT[b];
          return (
            <line
              key={`${a}-${b}`}
              x1={ra.cx}
              y1={ra.cy}
              x2={rb.cx}
              y2={rb.cy}
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth="8"
              strokeLinecap="round"
            />
          );
        })}

        {/* Rooms */}
        {caseData.rooms.map((room) => {
          const rect = ROOM_LAYOUT[room.id];
          if (!rect) return null;
          const isCrimeScene = room.id === caseData.murder_room;
          const isSelected = room.id === selectedRoomId;
          const clueInRoom = caseData.clues.find((c) => c.room_id === room.id);
          const clueDiscovered = clueInRoom ? discoveredClues.includes(clueInRoom.id) : false;

          return (
            <g
              key={room.id}
              onClick={() => onSelectRoom(room.id)}
              className="cursor-pointer transition-opacity"
            >
              <rect
                x={rect.x}
                y={rect.y}
                width={rect.w}
                height={rect.h}
                rx="14"
                fill={
                  isSelected
                    ? "rgba(30, 41, 59, 0.92)"
                    : isCrimeScene
                    ? "rgba(40, 14, 22, 0.72)"
                    : "rgba(15, 23, 42, 0.82)"
                }
                stroke={
                  isSelected
                    ? "#f59e0b"
                    : isCrimeScene
                    ? "rgba(244, 63, 94, 0.55)"
                    : "rgba(148, 163, 184, 0.24)"
                }
                strokeWidth={isSelected ? 2.2 : 1.3}
              />

              {/* Room Title */}
              <text
                x={rect.x + 14}
                y={rect.y + 22}
                fill={isCrimeScene ? "#fda4af" : "#e2e8f0"}
                fontSize="12"
                fontWeight="700"
                letterSpacing="0.6"
              >
                {room.name.toUpperCase()}
              </text>

              {/* Crime scene tag */}
              {isCrimeScene && (
                <g transform={`translate(${rect.x + rect.w - 94}, ${rect.y + 9})`}>
                  <rect
                    width="82"
                    height="18"
                    rx="9"
                    fill="rgba(244, 63, 94, 0.22)"
                    stroke="rgba(244, 63, 94, 0.6)"
                    strokeWidth="1"
                  />
                  <text
                    x="41"
                    y="12.5"
                    textAnchor="middle"
                    fill="#fda4af"
                    fontSize="8.5"
                    fontWeight="700"
                    letterSpacing="0.8"
                  >
                    CRIME SCENE
                  </text>
                </g>
              )}

              {/* Clue token in bottom-right corner of room */}
              {clueInRoom && (
                <g
                  transform={`translate(${rect.x + rect.w - 30}, ${rect.y + rect.h - 28})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onClickClue) onClickClue(clueInRoom);
                    else onSelectRoom(room.id);
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx="10"
                    cy="10"
                    r="11"
                    fill={clueDiscovered ? "rgba(16, 185, 129, 0.2)" : "rgba(245, 158, 11, 0.22)"}
                    stroke={clueDiscovered ? "#10b981" : "#f59e0b"}
                    strokeWidth="1.4"
                    className={clueDiscovered ? "" : "animate-soft-pulse"}
                  />
                  <text
                    x="10"
                    y="14"
                    textAnchor="middle"
                    fill={clueDiscovered ? "#6ee7b7" : "#fcd34d"}
                    fontSize="11"
                    fontWeight="700"
                  >
                    {clueDiscovered ? "✓" : "?"}
                  </text>
                  <title>
                    {clueDiscovered
                      ? `Collected: ${clueInRoom.title}`
                      : `Uninspected clue in ${room.name}`}
                  </title>
                </g>
              )}
            </g>
          );
        })}

        {/* Live Theory-of-Mind Suspicion Edges */}
        {edges.map(({ from, to, score }) => {
          const p1 = suspectCoords[from];
          const p2 = suspectCoords[to];
          if (!p1 || !p2) return null;

          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.hypot(dx, dy) || 1;
          const pad = 25;
          const sx = p1.x + (dx / dist) * pad;
          const sy = p1.y + (dy / dist) * pad;
          const ex = p2.x - (dx / dist) * (pad + 4);
          const ey = p2.y - (dy / dist) * (pad + 4);

          // Curve offset perpendicular to segment
          const mx = (sx + ex) / 2 - (dy / dist) * 28;
          const my = (sy + ey) / 2 + (dx / dist) * 28;

          const isHigh = score >= 0.7;
          const strokeColor = isHigh ? "#f43f5e" : "#f59e0b";
          const strokeWidth = 1.5 + score * 2.4;

          return (
            <g key={`${from}->${to}`} opacity={0.45 + score * 0.55}>
              <path
                d={`M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray="6 6"
                className="animate-dash-flow"
                markerEnd={isHigh ? "url(#arrow-crimson)" : "url(#arrow-amber)"}
                filter={isHigh ? "url(#glowSoft)" : undefined}
              />
              {isHigh && (
                <g transform={`translate(${mx}, ${my})`}>
                  <rect
                    x="-17"
                    y="-9"
                    width="34"
                    height="17"
                    rx="8"
                    fill="#090d16"
                    stroke={strokeColor}
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#fecdd3"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {Math.round(score * 100)}%
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Suspect Avatars */}
        {caseData.suspects.map((s) => {
          const pos = suspectCoords[s.id];
          if (!pos) return null;
          const isSpeaker = s.id === activeSpeakerId;
          const isSelected = s.id === selectedSuspectId;
          const isCulprit = revealTruth && s.id === caseData.culprit_id;

          return (
            <g
              key={s.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSuspect(s.id);
              }}
              className="cursor-pointer"
              style={{ transition: "transform 500ms cubic-bezier(0.22, 1, 0.36, 1)" }}
            >
              {/* Active speaker halo */}
              {isSpeaker && (
                <circle
                  r="25"
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2"
                  opacity="0.7"
                  className="animate-soft-pulse"
                />
              )}

              {/* Selection ring */}
              {isSelected && (
                <circle
                  r="22"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.6"
                  strokeDasharray="3 3"
                />
              )}

              <circle
                r="17"
                fill="#111827"
                stroke={isCulprit ? "#f43f5e" : s.color}
                strokeWidth={isSpeaker || isSelected ? 3 : 2}
              />
              <text
                y="4.5"
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="Inter, sans-serif"
              >
                {initials(s.name)}
              </text>

              {/* Name pill */}
              <g transform="translate(0, 26)">
                <rect
                  x="-36"
                  y="-9"
                  width="72"
                  height="16"
                  rx="8"
                  fill="rgba(9, 13, 22, 0.92)"
                  stroke={isSelected ? s.color : "rgba(148,163,184,0.28)"}
                  strokeWidth="1"
                />
                <text
                  y="2.5"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="9"
                  fontWeight="600"
                >
                  {s.name.replace("Dr. ", "").replace("Lady ", "")}
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      {/* Live Dialogue Banner Overlay at bottom of map */}
      {activeSpeaker && activeDialogue && (
        <div className="border-t border-slate-800/80 bg-[#0b0f18]/95 px-4 py-3 backdrop-blur">
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold text-white"
              style={{
                borderColor: activeSpeaker.color,
                backgroundColor: `${activeSpeaker.color}22`,
              }}
            >
              {initials(activeSpeaker.name)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold tracking-wide text-amber-300">
                  {activeSpeaker.name}
                </span>
                <span className="text-[11px] text-slate-500">{activeSpeaker.role}</span>
                {activePos && (
                  <span className="ml-auto font-mono text-[10px] text-slate-500">
                    SPEAKING LIVE
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-100">“{activeDialogue}”</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
