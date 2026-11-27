import type { GameState } from "../game/state";
import { DETECTIVE, Pawn } from "./Portrait";

export const W = 360;
export const H = 500;

type Rect = { x: number; y: number; w: number; h: number };
export const ROOM_RECT: Record<string, Rect> = {
  study: { x: 8, y: 8, w: 112, h: 128 },
  conservatory: { x: 132, y: 8, w: 96, h: 100 },
  dining: { x: 240, y: 8, w: 112, h: 168 },
  library: { x: 8, y: 180, w: 112, h: 144 },
  cellar: { x: 240, y: 216, w: 112, h: 112 },
  foyer: { x: 96, y: 364, w: 168, h: 128 },
};
const TABLE = { x: 140, y: 142, w: 80, h: 170 };

const FLOOR: Record<string, string> = {
  study: "url(#parquet)",
  conservatory: "url(#greenTile)",
  dining: "url(#carpet)",
  library: "url(#planks)",
  cellar: "url(#stone)",
  foyer: "url(#checker)",
};

// door = a gap on a wall: [x, y, horizontal?]
const DOORS: [number, number, boolean][] = [
  [64, 136, true],
  [120, 72, false],
  [180, 108, true],
  [240, 60, false],
  [296, 176, true],
  [120, 252, false],
  [64, 180, true],
  [296, 216, true],
  [180, 364, true],
  [96, 428, false],
  [264, 428, false],
];

function Furniture({ id, r }: { id: string; r: Rect }) {
  const ink = "#2a1a10";
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2 + 8;
  switch (id) {
    case "dining":
      return (
        <g stroke={ink} strokeWidth="2">
          <rect x={cx - 16} y={cy - 46} width="32" height="96" rx="6" fill="#7a4a26" />
          {[-34, -12, 10, 32].map((d) => (
            <g key={d}>
              <rect x={cx - 28} y={cy + d - 6} width="9" height="11" rx="2" fill="#5a3218" />
              <rect x={cx + 19} y={cy + d - 6} width="9" height="11" rx="2" fill="#5a3218" />
            </g>
          ))}
          <circle cx={cx} cy={cy - 18} r="4" fill="#ffe27a" />
          <circle cx={cx} cy={cy + 18} r="4" fill="#ffe27a" />
        </g>
      );
    case "study":
      return (
        <g stroke={ink} strokeWidth="2">
          <rect x={cx - 26} y={cy - 6} width="52" height="24" rx="3" fill="#6b3a1e" />
          <rect x={cx - 10} y={cy + 20} width="20" height="12" rx="4" fill="#8e2a22" />
          <rect x={r.x + 6} y={r.y + 30} width="14" height="20" fill="#c0392b" />
        </g>
      );
    case "library":
      return (
        <g stroke={ink} strokeWidth="2">
          <rect x={r.x + 6} y={r.y + 30} width="12" height={r.h - 40} fill="#4a2a16" />
          <rect x={r.x + r.w - 18} y={r.y + 30} width="12" height={r.h - 40} fill="#4a2a16" />
          {Array.from({ length: 7 }, (_, i) => (
            <line key={i} x1={r.x + 6} x2={r.x + 18} y1={r.y + 40 + i * 14} y2={r.y + 40 + i * 14} stroke="#e2b94a" strokeWidth="1.4" />
          ))}
          <circle cx={cx} cy={cy + 14} r="13" fill="#2f6b4a" />
        </g>
      );
    case "conservatory":
      return (
        <g stroke={ink} strokeWidth="2">
          {[
            [r.x + 18, r.y + 34],
            [r.x + r.w - 18, r.y + 34],
            [r.x + 18, r.y + r.h - 16],
            [r.x + r.w - 18, r.y + r.h - 16],
          ].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="9" fill="#2f8a4e" />
              <circle cx={x - 3} cy={y - 3} r="3" fill="#6fd18b" stroke="none" />
            </g>
          ))}
          <circle cx={cx} cy={cy + 2} r="12" fill="#8fd4e8" />
        </g>
      );
    case "cellar":
      return (
        <g stroke={ink} strokeWidth="2">
          {[
            [r.x + 20, r.y + 40],
            [r.x + 40, r.y + 40],
            [r.x + r.w - 20, r.y + r.h - 18],
          ].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="9" fill="#8a5a2e" />
              <circle cx={x} cy={y} r="4" fill="none" stroke="#5a3218" strokeWidth="1.6" />
            </g>
          ))}
        </g>
      );
    case "foyer":
      return (
        <g stroke={ink} strokeWidth="2">
          <rect x={cx - 30} y={r.y + r.h - 22} width="60" height="14" fill="#8e2a22" />
          <path d={`M${cx - 22} ${r.y + r.h - 8}v-14M${cx + 22} ${r.y + r.h - 8}v-14`} stroke="#ffe27a" />
        </g>
      );
    default:
      return null;
  }
}

/** Slots inside a room for several tokens to stand without overlapping. */
export function slot(roomId: string, i: number, n: number) {
  const r = ROOM_RECT[roomId];
  const cols = Math.min(3, Math.max(1, n));
  const row = Math.floor(i / cols);
  const col = i % cols;
  const rowCount = Math.min(cols, n - row * cols);
  const gap = 32;
  const x = r.x + r.w / 2 + (col - (rowCount - 1) / 2) * gap;
  const y = r.y + r.h / 2 + 18 + row * 30;
  return { x, y };
}

export function Board({
  game,
  walking,
  onRoom,
  onTable,
}: {
  game: GameState;
  walking: boolean;
  onRoom: (id: string) => void;
  onTable: () => void;
}) {
  const c = game.caseData;
  const occupants: Record<string, string[]> = {};
  for (const s of c.suspects) (occupants[game.positions[s.id]] ??= []).push(s.id);
  for (const k of Object.keys(ROOM_RECT)) (occupants[k] ??= []);
  occupants[game.at].push("detective");

  const tokenPos: Record<string, { x: number; y: number }> = {};
  for (const [room, ids] of Object.entries(occupants)) ids.forEach((id, i) => (tokenPos[id] = slot(room, i, ids.length)));

  const tokens = [...c.suspects, DETECTIVE];

  return (
    <div className="relative isolate h-full w-full select-none">
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" style={{ filter: "drop-shadow(0 10px 18px rgba(0,0,0,.5))" }}>
        <defs>
          <pattern id="corridor" width="20" height="20" patternUnits="userSpaceOnUse">
            <rect width="20" height="20" fill="#f0c04a" />
            <rect width="10" height="10" fill="#f4ca5c" />
            <rect x="10" y="10" width="10" height="10" fill="#f4ca5c" />
            <path d="M0 0H20V20" fill="none" stroke="#c8922a" strokeWidth="1" />
          </pattern>
          <pattern id="parquet" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill="#a8653a" />
            <rect width="8" height="16" fill="#b97445" />
            <path d="M0 8H8M8 0V16M8 4H16M8 12H16" stroke="#7a4424" strokeWidth="1" />
          </pattern>
          <pattern id="greenTile" width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#5fae7a" />
            <path d="M0 0H14V14" fill="none" stroke="#3d8a5a" strokeWidth="1.5" />
            <circle cx="7" cy="7" r="1.6" fill="#a9e0b4" />
          </pattern>
          <pattern id="carpet" width="18" height="18" patternUnits="userSpaceOnUse">
            <rect width="18" height="18" fill="#b4302c" />
            <path d="M9 2L16 9 9 16 2 9Z" fill="none" stroke="#e8b04a" strokeWidth="1.2" />
            <circle cx="9" cy="9" r="1.4" fill="#e8b04a" />
          </pattern>
          <pattern id="planks" width="40" height="10" patternUnits="userSpaceOnUse">
            <rect width="40" height="10" fill="#8a5632" />
            <path d="M0 10H40M14 0V10" stroke="#5f3820" strokeWidth="1" />
            <path d="M34 0V10" stroke="#5f3820" strokeWidth=".6" />
          </pattern>
          <pattern id="stone" width="24" height="16" patternUnits="userSpaceOnUse">
            <rect width="24" height="16" fill="#8d8a83" />
            <path d="M0 8H24M0 16H24M8 0V8M20 8V16" stroke="#5e5b55" strokeWidth="1.4" />
          </pattern>
          <pattern id="checker" width="20" height="20" patternUnits="userSpaceOnUse">
            <rect width="20" height="20" fill="#f3ead6" />
            <rect width="10" height="10" fill="#2b2622" />
            <rect x="10" y="10" width="10" height="10" fill="#2b2622" />
          </pattern>
          <pattern id="hedge" width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill="#2f7a45" />
            <circle cx="3" cy="3" r="3" fill="#3f9457" />
            <circle cx="9" cy="9" r="3" fill="#3f9457" />
          </pattern>
          <radialGradient id="tableTop" cx="40%" cy="35%" r="70%">
            <stop offset="0" stopColor="#b4302c" />
            <stop offset="1" stopColor="#7c1a17" />
          </radialGradient>
        </defs>

        {/* board */}
        <rect x="0" y="0" width={W} height={H} rx="16" fill="#f6ead0" stroke="#2a1a10" strokeWidth="4" />
        <rect x="6" y="6" width={W - 12} height={H - 12} rx="10" fill="url(#corridor)" stroke="#2a1a10" strokeWidth="2.5" />

        {/* gardens */}
        <rect x="8" y="336" width="76" height="156" rx="6" fill="url(#hedge)" stroke="#2a1a10" strokeWidth="2.5" />
        <rect x="276" y="340" width="76" height="152" rx="6" fill="url(#hedge)" stroke="#2a1a10" strokeWidth="2.5" />

        {/* rooms */}
        {Object.entries(ROOM_RECT).map(([id, r]) => {
          const searched = game.searched.includes(id);
          const here = game.at === id;
          const room = c.rooms.find((x) => x.id === id)!;
          return (
            <g key={id} onClick={() => onRoom(id)} style={{ cursor: "pointer" }}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="4" fill={FLOOR[id]} />
              <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="4" fill={searched ? "rgba(0,0,0,.18)" : "transparent"} />
              <Furniture id={id} r={r} />
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx="4"
                fill="none"
                stroke={here ? "#fff6e0" : "#2a1a10"}
                strokeWidth={here ? 4.5 : 4}
              />
              <text
                x={r.x + r.w / 2}
                y={r.y + 19}
                textAnchor="middle"
                fontFamily="Lilita One, sans-serif"
                fontSize={room.name.length > 11 ? 12 : 14}
                fill="#fff6e0"
                stroke="#2a1a10"
                strokeWidth="4"
                paintOrder="stroke"
                letterSpacing=".5"
              >
                {room.name.toUpperCase()}
              </text>
              {/* evidence marker: face-down card until searched */}
              {!searched && (
                <g transform={`translate(${r.x + r.w - 20} ${r.y + r.h - 26}) rotate(8)`}>
                  <rect width="14" height="19" rx="2.5" fill="#d63a2f" stroke="#2a1a10" strokeWidth="2" />
                  <text x="7" y="14" textAnchor="middle" fontFamily="Lilita One, sans-serif" fontSize="12" fill="#fff6e0">
                    ?
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* doors */}
        {DOORS.map(([x, y, horiz], i) =>
          horiz ? (
            <rect key={i} x={x - 9} y={y - 3} width="18" height="6" fill="#f4ca5c" />
          ) : (
            <rect key={i} x={x - 3} y={y - 9} width="6" height="18" fill="#f4ca5c" />
          )
        )}

        {/* meeting table */}
        <g onClick={onTable} style={{ cursor: "pointer" }}>
          <rect x={TABLE.x} y={TABLE.y} width={TABLE.w} height={TABLE.h} rx="8" fill="#3a2214" stroke="#2a1a10" strokeWidth="4" />
          <ellipse cx={TABLE.x + TABLE.w / 2} cy={TABLE.y + TABLE.h / 2} rx="30" ry="56" fill="url(#tableTop)" stroke="#2a1a10" strokeWidth="3" />
          <ellipse cx={TABLE.x + TABLE.w / 2} cy={TABLE.y + TABLE.h / 2} rx="22" ry="46" fill="none" stroke="#e8b04a" strokeWidth="1.5" strokeDasharray="3 3" />
          <g transform={`translate(${TABLE.x + TABLE.w / 2} ${TABLE.y + TABLE.h / 2})`}>
            <path d="M-11 6c0-10 4-16 11-16s11 6 11 16l3 4h-28Z" fill="#f2c14e" stroke="#2a1a10" strokeWidth="2.2" strokeLinejoin="round" />
            <circle cy="13" r="3.5" fill="#f2c14e" stroke="#2a1a10" strokeWidth="2" />
          </g>
          <text
            x={TABLE.x + TABLE.w / 2}
            y={TABLE.y + 20}
            textAnchor="middle"
            fontFamily="Lilita One, sans-serif"
            fontSize="12"
            fill="#fff6e0"
            letterSpacing=".5"
          >
            MEETING
          </text>
        </g>
      </svg>

      {/* tokens */}
      {tokens.map((s) => {
        const p = tokenPos[s.id];
        const isYou = s.id === "detective";
        return (
          <div
            key={s.id}
            className="pointer-events-none absolute"
            style={{
              left: `${(p.x / W) * 100}%`,
              top: `${(p.y / H) * 100}%`,
              transform: "translate(-50%, -78%)",
              transition: "left .9s cubic-bezier(.4,.1,.3,1), top .9s cubic-bezier(.4,.1,.3,1)",
              zIndex: Math.round(p.y),
            }}
          >
            <div className={isYou && walking ? "walking" : ""}>
              <div className={isYou ? "" : "bob"} style={{ animationDelay: `${(s.id.length * 0.27) % 1.6}s` }}>
                <Pawn suspect={s} size={isYou ? 34 : 30} />
              </div>
            </div>
            {isYou && (
              <div className="game absolute -top-4 left-1/2 -translate-x-1/2 rounded-md border-2 border-umber bg-cream px-1 text-[9px] leading-[13px] text-umber">
                YOU
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
