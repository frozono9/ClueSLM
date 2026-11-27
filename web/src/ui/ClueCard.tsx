import type { CaseData, PhysicalClue } from "../types";
import { ROOM_ICON, humanize } from "./common";

const fmt = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, "0")}`;
};

const KIND_COLOR: Record<string, string> = {
  cover_breaker: "#d63a2f",
  misid_breaker: "#3f7fd1",
  alibi_corroboration: "#2f9a5e",
  weapon_trace: "#7a3fb8",
  red_herring: "#c8922a",
};

/** An evidence card: cream stock, coloured header band, chunky ink border. */
export function ClueCard({
  clue,
  caseData,
  compact = false,
  tall = false,
  className = "",
}: {
  clue: PhysicalClue;
  caseData: CaseData;
  compact?: boolean;
  tall?: boolean;
  className?: string;
}) {
  const room = caseData.rooms.find((r) => r.id === clue.room_id)!;
  const Icon = ROOM_ICON[room.id];
  const band = KIND_COLOR[clue.fact_type] ?? "#c8922a";
  return (
    <div className={`paper relative overflow-hidden !rounded-[16px] ${tall ? "aspect-[5/6]" : ""} ${className}`}>
      <div className="flex items-center gap-1.5 border-b-[2.5px] border-umber px-3 py-1.5 text-cream" style={{ background: band }}>
        <Icon className="h-3.5 w-3.5" strokeWidth={2.6} />
        <span className="game truncate text-[11px] tracking-[.1em] uppercase">
          {room.name} · {fmt(clue.time_slot)}
        </span>
      </div>
      <div className={compact ? "p-3" : "p-4"}>
        <h3 className={`display leading-tight font-black ${compact ? "text-[16px]" : "text-[24px]"}`}>{clue.title}</h3>
        {!compact && <p className="type mt-3 text-[15px] leading-relaxed">{humanize(clue.description)}</p>}
        {compact && tall && <p className="type mt-2 line-clamp-4 text-[12px] leading-snug opacity-75">{humanize(clue.description)}</p>}
      </div>
    </div>
  );
}

/** Face-down card: evidence still hidden somewhere in the manor. */
export function CardBack({ className = "" }: { className?: string }) {
  return (
    <div
      className={`relative flex aspect-[5/6] items-center justify-center overflow-hidden rounded-[16px] border-[2.5px] border-umber shadow-[0_5px_0_#2a1a10] ${className}`}
      style={{
        background:
          "repeating-linear-gradient(45deg, rgb(255 255 255 / .08) 0 6px, transparent 6px 12px), repeating-linear-gradient(-45deg, rgb(255 255 255 / .08) 0 6px, transparent 6px 12px), linear-gradient(180deg,#d63a2f,#a3241c)",
      }}
    >
      <div className="absolute inset-2 rounded-[10px] border-2 border-cream/60" />
      <span className="game text-[44px] text-cream outline-text">?</span>
    </div>
  );
}

export function clueFact(clue: PhysicalClue, c: CaseData): string | null {
  const n = (id: string) => c.suspects.find((s) => s.id === id)!.name;
  const r = (id: string) => c.rooms.find((x) => x.id === id)!.name;
  const framed = c.suspects.find((s) => s.id === c.framed_innocent_id)!;
  switch (clue.id) {
    case "clue_alibi_corroboration":
      return `${n(c.framed_innocent_id)} and ${n(c.corroborator_id)} were at the chessboard from 8:20 to 8:40.`;
    case "clue_weapon_trace":
      return `The ${c.murder_weapon} was hidden in the ${r(c.murder_room)}, marked by the ${framed.signature_item}.`;
    case "clue_hearsay_origin":
      return `In the dark hallway at 8:30, nobody could have seen a face — only clothing.`;
    case "clue_misid_breaker":
      return `${n(c.culprit_id)} had ${framed.name}'s ${framed.signature_item} at 8:15.`;
    case "clue_cover_breaker":
      return `Nobody was inside the ${r(c.fake_alibi_room)} at 8:30 — it was bolted shut.`;
    default:
      return null;
  }
}
