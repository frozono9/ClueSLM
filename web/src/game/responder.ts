import type { AgentTurnOutput, CaseData, MemoryItem, PhysicalClue } from "../types";
import { runEpistemicResponder } from "../engine/interrogator";

export type Intent = "alibi" | "witness" | "face" | "suspect" | "evidence";

export const QUICK_QUESTIONS: { intent: Intent; label: string; text: string }[] = [
  { intent: "alibi", label: "Your alibi", text: "Where were you at half past eight?" },
  { intent: "witness", label: "What you saw", text: "What did you see tonight?" },
  { intent: "face", label: "Their face?", text: "Did you actually see their face?" },
  { intent: "suspect", label: "Who did it?", text: "Who do you think did this?" },
];

export function classifyIntent(q: string): Intent {
  const s = q.toLowerCase();
  if (/(where were you|alibi|8:30|20:30|half past|where.*you)/.test(s)) return "alibi";
  if (/(face|sure|certain|positive|clearly)/.test(s)) return "face";
  if (/(who (do|did|was|would)|suspect|killer|murderer|blame|think did)/.test(s)) return "suspect";
  return "witness";
}

const t = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const hh = h > 12 ? h - 12 : h;
  return m === 0 ? `${hh} o'clock` : `${hh}:${String(m).padStart(2, "0")}`;
};

/**
 * Deterministic, memory-grounded suspect. Mirrors the reward rules the SLM was trained on:
 * suspects only cite their own memories, qualify partial sightings, attribute hearsay, retract on
 * contradicting evidence — and the culprit lies, sticking to the cover story.
 */
export function answer(
  c: CaseData,
  suspectId: string,
  question: string,
  clue: PhysicalClue | null,
  memories: MemoryItem[],
  intent: Intent
): AgentTurnOutput {
  const base = runEpistemicResponder(c, suspectId, question, clue, memories);
  if (clue) return base;

  const name = (id: string) => c.suspects.find((s) => s.id === id)!.name;
  const room = (id: string) => c.rooms.find((r) => r.id === id)!.name;
  const framed = c.suspects.find((s) => s.id === c.framed_innocent_id)!;
  const culprit = name(c.culprit_id);
  const isCulprit = suspectId === c.culprit_id;
  const self = memories.find((m) => m.kind === "DIRECT" && m.subject_id === suspectId);
  const partial = memories.find((m) => m.kind === "PARTIAL");
  const hearsay = memories.find((m) => m.kind === "HEARSAY" && !isCulprit);
  const retracted = memories.some((m) => m.confidence === "retracted");
  const out = (dialogue: string, tag: string, cited: string[]): AgentTurnOutput => ({
    ...base,
    dialogue,
    reasoning_tag: tag,
    cited_memory_ids: cited.filter(Boolean),
  });

  // Post-retraction: the witness now tells the corrected story whatever you ask.
  if (retracted && partial && intent !== "alibi") {
    return out(
      `I've thought of nothing else. The figure in the ${framed.signature_item} wasn't ${framed.name} at all — it was ${culprit} wearing it. I was wrong, and I said so.`,
      "retracted_on_evidence",
      [partial.id]
    );
  }
  if (retracted && hearsay && intent !== "alibi") {
    return out(
      `I only ever repeated what ${name(hearsay.source_id ?? "")} told me — and that's been overturned. I no longer believe ${framed.name} was anywhere near the ${room(c.murder_room)}.`,
      "retracted_on_evidence",
      [hearsay.id]
    );
  }

  if (intent === "alibi") {
    if (isCulprit) {
      const cover = memories.find((m) => m.kind === "COVER_STORY")!;
      return out(
        `In the ${room(c.fake_alibi_room)}, alone, with a book. I didn't stir until I heard the screaming. Surely you don't think…`,
        "maintained_cover",
        [cover.id]
      );
    }
    if (suspectId === c.framed_innocent_id || suspectId === c.corroborator_id) {
      const other = suspectId === c.framed_innocent_id ? c.corroborator_id : c.framed_innocent_id;
      const mem = memories.find((m) => m.room_id && m.time_slot === "20:30");
      const alibiRoom = mem ? room(mem.room_id) : "the parlour";
      return out(
        `At the chessboard in the ${alibiRoom}, with ${name(other)}. We played from 8:20 until well after 8:40 — every move is written down.`,
        "grounded_direct",
        [mem?.id ?? ""]
      );
    }
    if (self) {
      const extra =
        suspectId === c.partial_witness_id
          ? " The hallway lights had just started flickering."
          : " The storm was battering the shutters and I was checking the latches.";
      return out(`I was in the ${room(self.room_id)} at ${t("20:30")}.${extra}`, "grounded_direct", [self.id]);
    }
  }

  if (intent === "suspect") {
    if (isCulprit) {
      return out(
        `Isn't it obvious? Someone saw ${framed.name}'s ${framed.signature_item} leaving the ${room(c.murder_room)}. I'd start there.`,
        "deflected_suspicion",
        base.cited_memory_ids
      );
    }
    if (suspectId === c.framed_innocent_id) {
      return out(
        `Whoever took my ${framed.signature_item} off that chair. Someone wanted me to hang for this — find who had it at 8:15.`,
        "grounded_direct",
        base.cited_memory_ids
      );
    }
    if (suspectId === c.corroborator_id) {
      return out(
        `Not ${framed.name} — I was staring at them across a chessboard. But I did notice ${culprit} lingering by the coat rack around 8:15. Make of that what you will.`,
        "grounded_direct",
        base.cited_memory_ids
      );
    }
    if (partial) {
      return out(
        `I… assumed it was ${framed.name}. The ${framed.signature_item} is hard to mistake. But I'll admit I never saw a face.`,
        "qualified_partial",
        [partial.id]
      );
    }
    if (hearsay) {
      return out(
        `People are saying ${framed.name}. But that's only what ${name(hearsay.source_id ?? "")} told me — I didn't see a thing myself.`,
        "attributed_hearsay",
        [hearsay.id]
      );
    }
  }

  if (intent === "face" && !partial) {
    if (hearsay) {
      return out(
        `Me? I saw nobody. I'm only repeating what ${name(hearsay.source_id ?? "")} said in the foyer.`,
        "attributed_hearsay",
        [hearsay.id]
      );
    }
    if (isCulprit) {
      return out(`How could I have? I was nowhere near the ${room(c.murder_room)}.`, "maintained_cover", base.cited_memory_ids);
    }
  }

  return base;
}
