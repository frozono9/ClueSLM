import type { AgentTurnOutput, CaseData, MemoryItem } from "../types";
import { generateClientCase } from "../engine/generator";

export const MAX_MINUTES = 180; // 9 pm → midnight
export const MOVE_COST = 10;
export const ASK_COST = 5;

export type Mark = "none" | "cleared" | "suspicious" | "guilty";

export interface ChatEntry {
  id: string;
  role: "you" | "them";
  text: string;
  clueId?: string;
  tag?: string;
  event?: "retracted" | "alibi_broken" | "rattled" | "held_firm";
  source?: "webgpu" | "engine";
}

export interface Lead {
  id: string;
  text: string;
  kind: "breakthrough" | "fact" | "claim";
}

export interface Accusation {
  suspectId: string;
  weapon: string;
  roomId: string;
}

export interface GameState {
  v: 3;
  seed: number;
  caseData: CaseData;
  memories: Record<string, MemoryItem[]>;
  positions: Record<string, string>;
  at: string; // the detective's room
  searched: string[];
  clues: string[];
  minutes: number;
  chats: Record<string, ChatEntry[]>;
  leads: Lead[];
  marks: Record<string, Mark>;
  crossed: string[];
  votes: Record<string, string> | null;
  accusation: Accusation | null;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newGame(seed = Math.floor(1000 + Math.random() * 8999)): GameState {
  const caseData = generateClientCase(seed);
  const r = rng(seed * 7 + 1);
  const rooms = caseData.rooms.map((x) => x.id).filter((id) => id !== "foyer");
  const positions: Record<string, string> = {};
  caseData.suspects.forEach((s) => (positions[s.id] = rooms[Math.floor(r() * rooms.length)]));
  return {
    v: 3,
    seed,
    caseData,
    memories: structuredClone(caseData.private_memories),
    positions,
    at: "foyer",
    searched: [],
    clues: [],
    minutes: 0,
    chats: {},
    leads: [],
    marks: Object.fromEntries(caseData.suspects.map((s) => [s.id, "none" as Mark])),
    crossed: [],
    votes: null,
    accusation: null,
  };
}

/** Guests drift between adjacent rooms as the night wears on. Deterministic per case + clock. */
export function wander(g: GameState): Record<string, string> {
  const r = rng(g.seed * 131 + g.minutes * 17);
  const next = { ...g.positions };
  for (const s of g.caseData.suspects) {
    if (r() < 0.3) {
      const room = g.caseData.rooms.find((x) => x.id === next[s.id])!;
      next[s.id] = room.adjacent[Math.floor(r() * room.adjacent.length)];
    }
  }
  return next;
}

/** Who each guest votes for at the meeting — driven by their *current* beliefs. */
export function guestVotes(g: GameState): Record<string, string> {
  const c = g.caseData;
  const retracted = (sid: string) => (g.memories[sid] ?? []).some((m) => m.confidence === "retracted");
  const alibiBroken = g.leads.some((l) => l.id === "b-alibi");
  const votes: Record<string, string> = {};
  votes[c.culprit_id] = c.framed_innocent_id;
  votes[c.partial_witness_id] = retracted(c.partial_witness_id) || alibiBroken ? c.culprit_id : c.framed_innocent_id;
  votes[c.hearsay_witness_id] = retracted(c.hearsay_witness_id) || alibiBroken ? c.culprit_id : c.framed_innocent_id;
  votes[c.corroborator_id] = c.culprit_id;
  votes[c.framed_innocent_id] = alibiBroken || retracted(c.partial_witness_id) ? c.culprit_id : "skip";
  return votes;
}

const KEY = "mim.save.v3";

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as GameState;
    return g.v === 3 ? g : null;
  } catch {
    return null;
  }
}

export function saveGame(g: GameState | null) {
  try {
    if (g) localStorage.setItem(KEY, JSON.stringify(g));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode — play on without saving */
  }
}

export function clockLabel(minutes: number) {
  const mins = 21 * 60 + Math.min(minutes, MAX_MINUTES);
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const hh = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${hh}:${String(m).padStart(2, "0")}`;
}

export function eventFor(output: AgentTurnOutput, clueFact?: string): ChatEntry["event"] {
  if (output.belief_update?.new_confidence === "retracted") return "retracted";
  if (output.reasoning_tag === "held_firm_red_herring") return "held_firm";
  if (output.reasoning_tag === "deflected_suspicion" && clueFact === "cover_breaker") return "alibi_broken";
  if (output.reasoning_tag === "deflected_suspicion" && clueFact === "misid_breaker") return "rattled";
  return undefined;
}

export interface Rank {
  title: string;
  stars: number;
  line: string;
}

export function rankFor(g: GameState): Rank {
  const a = g.accusation!;
  const c = g.caseData;
  const who = a.suspectId === c.culprit_id;
  const what = a.weapon === c.murder_weapon;
  const where = a.roomId === c.murder_room;
  const stars = (who ? 1 : 0) + (what ? 1 : 0) + (where ? 1 : 0);
  if (!who) return { title: "Case Lost", stars, line: "An innocent guest is led away in irons. The real killer smiles from the stairs." };
  const left = MAX_MINUTES - g.minutes;
  if (stars === 3 && left >= 60) return { title: "Master Sleuth", stars, line: "Swift, clean and utterly correct. They'll write novels about tonight." };
  if (stars === 3) return { title: "Chief Inspector", stars, line: "Every detail in its place. The constable tips his hat." };
  return { title: "Detective", stars, line: "You caught the killer — though a few details slipped through your fingers." };
}
