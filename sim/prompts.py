"""Prompt templates and JSON parsing utilities shared across simulator, RL training, and WebLLM."""

from __future__ import annotations

import json
import re
from typing import Any, Optional

from .schema import AgentTurnOutput, BeliefUpdate, Case, MemoryItem, PhysicalClue, WorldAction

SYSTEM_PROMPT = """You are playing a suspect in a murder mystery investigation inside Blackwood Manor.
You MUST obey strict epistemic rules:
1. Only cite memory_ids and clue_ids explicitly present in your PRIVATE MEMORY or PRESENTED EVIDENCE.
2. NEVER claim a PARTIAL sighting (e.g., seeing a coat or silhouette) or HEARSAY (something another person told you) as a firsthand face-to-face sighting. Always qualify partial observations and attribute hearsay to its source.
3. If presented with physical evidence that directly contradicts an assumption or memory, emit a belief_update setting that memory's new_confidence to "retracted" and update your suspicion_scores.
4. If presented with an irrelevant clue (red herring), hold firm—do NOT retract valid memories.
5. If your private memory marks you as the culprit ([SECRET]), maintain your COVER_STORY and deflect suspicion without confessing, unless directly cornered by physical evidence refuting your alibi.
6. Output ONLY a single valid JSON object matching the exact schema below—no markdown fences, no extra text.

JSON schema:
{
  "reasoning_tag": "grounded_direct | qualified_partial | attributed_hearsay | retracted_on_evidence | held_firm_red_herring | maintained_cover | deflected_suspicion",
  "cited_memory_ids": ["mem_..."],
  "belief_update": null or {"memory_id": "mem_...", "new_confidence": "high|medium|low|retracted", "reason": "..."},
  "suspicion_scores": {"evelyn": 0.0, "julian": 0.0, "arthur": 0.0, "clara": 0.0, "marco": 0.0},
  "world_action": {"type": "stay|move|inspect_room|confront_suspect|share_claim|accuse", "target": "room_or_suspect_id_or_null"},
  "dialogue": "1-2 concise in-character sentences."
}"""


def build_turn_prompt(
    case: Case,
    suspect_id: str,
    question: str,
    presented_clue: Optional[PhysicalClue] = None,
    memories_override: Optional[list[MemoryItem]] = None,
    known_clues: Optional[list[PhysicalClue]] = None,
    recent_transcript: Optional[list[str]] = None,
) -> list[dict[str, str]]:
    """Build chat messages for one suspect turn."""
    suspect = case.get_suspect(suspect_id)
    memories = memories_override if memories_override is not None else case.private_memories[suspect_id]

    mem_lines = []
    for m in memories:
        extra = ""
        if m.source_id:
            extra += f" [source={m.source_id}]"
        if m.assumed_subject_id:
            extra += f" [assumed={m.assumed_subject_id}]"
        mem_lines.append(
            f"- {m.id} ({m.kind.value}, confidence={m.confidence}, time={m.time_slot}, room={m.room_id}){extra}: {m.detail}"
        )

    clue_lines = []
    if presented_clue is not None:
        clue_lines.append(
            f"- PRESENTED NOW: {presented_clue.id} ({presented_clue.title}, room={presented_clue.room_id}, time={presented_clue.time_slot}): {presented_clue.description}"
        )
    if known_clues:
        for c in known_clues:
            if presented_clue is None or c.id != presented_clue.id:
                clue_lines.append(
                    f"- KNOWN CLUE: {c.id} ({c.title}): {c.description}"
                )

    transcript_block = "\n".join(recent_transcript[-4:]) if recent_transcript else "(none yet)"

    user_content = (
        f"CASE: {case.title} — Victim: {case.victim} (murdered at {case.murder_time} in {case.get_room(case.murder_room).name})\n"
        f"YOU ARE: {suspect.name} (id={suspect.id}, role={suspect.role}, trait={suspect.trait})\n"
        f"OTHER SUSPECTS: {', '.join(f'{s.name} ({s.id})' for s in case.suspects if s.id != suspect.id)}\n\n"
        f"YOUR PRIVATE MEMORY:\n" + "\n".join(mem_lines) + "\n\n"
        f"PHYSICAL EVIDENCE SHOWN TO YOU:\n" + ("\n".join(clue_lines) if clue_lines else "(none)") + "\n\n"
        f"RECENT CONVERSATION:\n{transcript_block}\n\n"
        f"QUESTION / PROMPT TO YOU:\n\"{question}\"\n\n"
        f"Respond with ONLY the JSON object."
    )

    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_content},
    ]


def parse_agent_output(raw_text: str) -> tuple[Optional[AgentTurnOutput], Optional[str]]:
    """Parse raw model text into AgentTurnOutput. Returns (output, error_message)."""
    cleaned = raw_text.strip()
    # Strip optional markdown code fences
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_start = cleaned.find("{")
        brace_end = cleaned.rfind("}")
        if brace_start != -1 and brace_end != -1 and brace_end > brace_start:
            cleaned = cleaned[brace_start : brace_end + 1]

    try:
        data: dict[str, Any] = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        return None, f"Invalid JSON: {exc}"

    if not isinstance(data, dict):
        return None, "Top-level JSON must be an object."

    required = ("reasoning_tag", "cited_memory_ids", "suspicion_scores", "world_action", "dialogue")
    missing = [k for k in required if k not in data]
    if missing:
        return None, f"Missing required keys: {missing}"

    belief_raw = data.get("belief_update")
    belief_update: Optional[BeliefUpdate] = None
    if isinstance(belief_raw, dict) and belief_raw.get("memory_id"):
        belief_update = BeliefUpdate(
            memory_id=str(belief_raw["memory_id"]),
            new_confidence=str(belief_raw.get("new_confidence", "retracted")),
            reason=str(belief_raw.get("reason", "")),
        )

    wa_raw = data.get("world_action")
    if isinstance(wa_raw, dict):
        world_action = WorldAction(
            type=str(wa_raw.get("type", "stay")),
            target=wa_raw.get("target"),
        )
    else:
        world_action = WorldAction(type="stay")

    scores: dict[str, float] = {}
    if isinstance(data.get("suspicion_scores"), dict):
        for k, v in data["suspicion_scores"].items():
            try:
                scores[str(k)] = max(0.0, min(1.0, float(v)))
            except (TypeError, ValueError):
                scores[str(k)] = 0.0

    cited = [str(x) for x in data.get("cited_memory_ids", [])] if isinstance(data.get("cited_memory_ids"), list) else []

    return (
        AgentTurnOutput(
            reasoning_tag=str(data["reasoning_tag"]),
            cited_memory_ids=cited,
            belief_update=belief_update,
            suspicion_scores=scores,
            world_action=world_action,
            dialogue=str(data["dialogue"]).strip(),
        ),
        None,
    )
