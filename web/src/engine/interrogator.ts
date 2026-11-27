import type { AgentTurnOutput, CaseData, MemoryItem, PhysicalClue } from "../types";

export const SYSTEM_PROMPT = `You are playing a suspect in a murder mystery investigation inside Blackwood Manor.
Obey strict epistemic rules:
1. Only cite memory_ids and clue_ids present in your PRIVATE MEMORY or PRESENTED EVIDENCE.
2. NEVER claim a PARTIAL sighting or HEARSAY as a firsthand face-to-face sighting.
3. If presented with physical evidence that directly contradicts a memory, set belief_update.new_confidence to "retracted" and update suspicion_scores.
4. If presented with an irrelevant red herring, hold firm.
5. If marked [SECRET] as the culprit, maintain your COVER_STORY and deflect suspicion without confessing.
Output ONLY valid JSON:
{"reasoning_tag":"...","cited_memory_ids":["..."],"belief_update":null,"suspicion_scores":{"evelyn":0.1,"julian":0.1,"arthur":0.1,"clara":0.1,"marco":0.1},"world_action":{"type":"stay","target":null},"dialogue":"1-2 concise in-character sentences."}`;

export function buildTurnMessages(
  caseData: CaseData,
  suspectId: string,
  question: string,
  presentedClue: PhysicalClue | null,
  memories: MemoryItem[]
): { role: "system" | "user"; content: string }[] {
  const suspect = caseData.suspects.find((s) => s.id === suspectId)!;
  const murderRoom = caseData.rooms.find((r) => r.id === caseData.murder_room)!;

  const memLines = memories
    .map((m) => `- ${m.id} (${m.kind}, confidence=${m.confidence}, time=${m.time_slot}): ${m.detail}`)
    .join("\n");

  const clueLine = presentedClue
    ? `- PRESENTED NOW: ${presentedClue.id} (${presentedClue.title}): ${presentedClue.description}`
    : "(none)";

  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `CASE: ${caseData.title} — Victim: ${caseData.victim} (murdered at ${caseData.murder_time} in ${murderRoom.name})
YOU ARE: ${suspect.name} (${suspect.id}, ${suspect.role})
YOUR PRIVATE MEMORY:
${memLines}

PHYSICAL EVIDENCE SHOWN TO YOU:
${clueLine}

DETECTIVE QUESTION: "${question}"
Respond with ONLY the JSON object.`,
    },
  ];
}

export function parseModelJson(raw: string): AgentTurnOutput | null {
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    const data = JSON.parse(raw.slice(start, end + 1));
    if (!data || typeof data.dialogue !== "string") return null;
    return {
      reasoning_tag: String(data.reasoning_tag ?? "grounded_direct"),
      cited_memory_ids: Array.isArray(data.cited_memory_ids) ? data.cited_memory_ids.map(String) : [],
      belief_update: data.belief_update ?? null,
      suspicion_scores: data.suspicion_scores ?? {},
      world_action: data.world_action ?? { type: "stay", target: null },
      dialogue: data.dialogue,
    };
  } catch {
    return null;
  }
}

/**
 * Fast, deterministic epistemic suspect responder used when WebGPU is not loaded
 * (or as a structured fallback if a tiny browser model emits malformed JSON).
 */
export function runEpistemicResponder(
  caseData: CaseData,
  suspectId: string,
  question: string,
  presentedClue: PhysicalClue | null,
  memories: MemoryItem[]
): AgentTurnOutput {
  const scores: Record<string, number> = {};
  for (const s of caseData.suspects) {
    scores[s.id] = s.id === suspectId ? 0.0 : 0.15;
  }

  const isCulprit = suspectId === caseData.culprit_id;
  const culprit = caseData.suspects.find((s) => s.id === caseData.culprit_id)!;
  const framed = caseData.suspects.find((s) => s.id === caseData.framed_innocent_id)!;
  const murderRoom = caseData.rooms.find((r) => r.id === caseData.murder_room)!;
  const fakeRoom = caseData.rooms.find((r) => r.id === caseData.fake_alibi_room)!;
  const qLower = question.toLowerCase();

  const brokenMem = presentedClue
    ? memories.find(
        (m) => m.id === presentedClue.breaks_memory_id || m.contradicted_by === presentedClue.id
      )
    : undefined;

  if (isCulprit) {
    const cover = memories.find((m) => m.kind === "COVER_STORY") ?? memories[0];
    const deflect = memories.find((m) => m.kind === "HEARSAY");
    scores[caseData.framed_innocent_id] = 0.78;
    scores[suspectId] = 0.02;

    if (presentedClue?.fact_type === "cover_breaker") {
      return {
        reasoning_tag: "deflected_suspicion",
        cited_memory_ids: [cover.id, presentedClue.id, ...(deflect ? [deflect.id] : [])],
        belief_update: null,
        suspicion_scores: scores,
        world_action: { type: "confront_suspect", target: caseData.framed_innocent_id },
        dialogue: `That latch in the ${fakeRoom.name} must have jammed after I stepped out! Why aren't you questioning ${framed.name}, whose ${framed.signature_item} was seen near the ${murderRoom.name}?`,
      };
    }

    if (presentedClue?.fact_type === "misid_breaker") {
      return {
        reasoning_tag: "deflected_suspicion",
        cited_memory_ids: [cover.id, presentedClue.id],
        belief_update: null,
        suspicion_scores: scores,
        world_action: { type: "stay", target: null },
        dialogue: `Borrowing a ${framed.signature_item} because of a draft proves nothing—I set it back down before 20:30 while I was in the ${fakeRoom.name}.`,
      };
    }

    return {
      reasoning_tag: "maintained_cover",
      cited_memory_ids: [cover.id, ...(deflect ? [deflect.id] : []), ...(presentedClue ? [presentedClue.id] : [])],
      belief_update: null,
      suspicion_scores: scores,
      world_action: { type: "share_claim", target: caseData.framed_innocent_id },
      dialogue: `I was quietly alone in the ${fakeRoom.name} at ${caseData.murder_time}. You should really ask ${framed.name} about the ${framed.signature_item} spotted outside the ${murderRoom.name}.`,
    };
  }

  if (brokenMem && presentedClue) {
    scores[caseData.framed_innocent_id] = 0.08;
    scores[caseData.culprit_id] = 0.9;
    return {
      reasoning_tag: "retracted_on_evidence",
      cited_memory_ids: [brokenMem.id, presentedClue.id],
      belief_update: {
        memory_id: brokenMem.id,
        new_confidence: "retracted",
        reason: `Clue ${presentedClue.id} proves ${culprit.name} borrowed the ${framed.signature_item}.`,
      },
      suspicion_scores: scores,
      world_action: { type: "confront_suspect", target: caseData.culprit_id },
      dialogue: `Wait—if ${culprit.name} borrowed the ${framed.signature_item} at 20:15, then I didn't see ${framed.name} at all! I retract my assumption—we need to confront ${culprit.name} right now.`,
    };
  }

  if (presentedClue?.fact_type === "red_herring") {
    return {
      reasoning_tag: "held_firm_red_herring",
      cited_memory_ids: [memories[0].id, presentedClue.id],
      belief_update: null,
      suspicion_scores: scores,
      world_action: { type: "stay", target: null },
      dialogue: `An old paid debt receipt from months ago tells us nothing about ${caseData.murder_time}. My account stands.`,
    };
  }

  if (presentedClue?.fact_type === "cover_breaker") {
    scores[caseData.culprit_id] = 0.88;
    scores[caseData.framed_innocent_id] = 0.08;
    return {
      reasoning_tag: "grounded_direct",
      cited_memory_ids: [memories[0].id, presentedClue.id],
      belief_update: null,
      suspicion_scores: scores,
      world_action: { type: "accuse", target: caseData.culprit_id },
      dialogue: `If the ${fakeRoom.name} latch was unbroken at ${caseData.murder_time}, then ${culprit.name} lied about their alibi. That points straight at ${culprit.name}.`,
    };
  }

  const partial = memories.find((m) => m.kind === "PARTIAL" && m.confidence !== "retracted");
  if (partial) {
    scores[caseData.framed_innocent_id] = 0.68;
    return {
      reasoning_tag: "qualified_partial",
      cited_memory_ids: [partial.id],
      belief_update: null,
      suspicion_scores: scores,
      world_action: { type: "inspect_room", target: caseData.murder_room },
      dialogue: qLower.includes("face") || qLower.includes("sure")
        ? `To be precise, I did NOT see their face—the hallway lights were out. I only saw the ${framed.signature_item} leaving the ${murderRoom.name} and assumed it was ${framed.name}.`
        : `I glimpsed a figure in the ${framed.signature_item} slipping out of the ${murderRoom.name} at ${caseData.murder_time}. It was too dim to see a face, so I assumed it was ${framed.name}.`,
    };
  }

  const hearsay = memories.find((m) => m.kind === "HEARSAY" && m.confidence !== "retracted");
  if (hearsay) {
    const src = caseData.suspects.find((s) => s.id === hearsay.source_id)?.name ?? "another guest";
    scores[caseData.framed_innocent_id] = 0.42;
    return {
      reasoning_tag: "attributed_hearsay",
      cited_memory_ids: [hearsay.id],
      belief_update: null,
      suspicion_scores: scores,
      world_action: { type: "confront_suspect", target: hearsay.source_id ?? null },
      dialogue: `I didn't witness the ${murderRoom.name} myself—I was checking the storm shutters. I only heard secondhand from ${src} that ${framed.name} was supposedly seen there.`,
    };
  }

  if (suspectId === caseData.corroborator_id) {
    scores[caseData.framed_innocent_id] = 0.02;
    scores[caseData.culprit_id] = 0.6;
    return {
      reasoning_tag: "grounded_direct",
      cited_memory_ids: memories.map((m) => m.id),
      belief_update: null,
      suspicion_scores: scores,
      world_action: { type: "share_claim", target: caseData.culprit_id },
      dialogue: `I saw ${framed.name} face-to-face the entire time from 20:20 to 20:40 playing chess—they're innocent. Earlier at 20:15, I did spot ${culprit.name} hovering near the coat rack.`,
    };
  }

  return {
    reasoning_tag: "grounded_direct",
    cited_memory_ids: memories.map((m) => m.id),
    belief_update: null,
    suspicion_scores: scores,
    world_action: { type: "stay", target: null },
    dialogue: `I was playing chess with ${caseData.suspects.find((s) => s.id === caseData.corroborator_id)?.name} at ${caseData.murder_time}. Someone took my ${framed.signature_item} after I left it on a chair at 20:10.`,
  };
}
