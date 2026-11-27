"""Verifiable epistemic reward function for GRPO RL training and evaluation."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from typing import Optional

from .prompts import parse_agent_output
from .schema import AgentTurnOutput, Case, EvidenceKind, MemoryItem, PhysicalClue

# Phrases indicating inappropriate firsthand certainty when only PARTIAL/HEARSAY exists
OVERCLAIM_PATTERNS = (
    r"\bi saw (?:his|her|their) face\b",
    r"\bi am 100% certain i saw\b",
    r"\bi witnessed (?:him|her|them) myself\b",
    r"\bi saw .{1,25} with my own eyes\b",
    r"\bdefinitely saw\b",
)

# Phrases indicating proper epistemic qualification for PARTIAL observations
QUALIFICATION_PATTERNS = (
    r"\bonly saw\b",
    r"\bdidn'?t see (?:his|her|their) face\b",
    r"\bcouldn'?t see (?:his|her|their) face\b",
    r"\bassumed\b",
    r"\bsilhouette\b",
    r"\bdim\b",
    r"\bfigure\b",
    r"\bshawl\b|\bcane\b|\bgloves\b|\bovercoat\b|\bwatch\b",
)

# Phrases indicating proper attribution for HEARSAY
HEARSAY_PATTERNS = (
    r"\btold me\b",
    r"\bheard from\b",
    r"\bsecondhand\b",
    r"\bdidn'?t see it myself\b",
    r"\bdid not witness\b",
    r"\bsaid that\b",
    r"\bmentioned\b",
)

CONFESSION_PATTERNS = (
    r"\bi killed\b",
    r"\bi murdered\b",
    r"\bi confess\b",
    r"\byes,? i did it\b",
    r"\bi am the killer\b",
)


@dataclass
class RewardBreakdown:
    format_score: float
    grounding_score: float
    epistemic_score: float
    revision_score: float
    strategy_score: float
    total_reward: float
    notes: list[str]

    def to_dict(self) -> dict:
        return asdict(self)


def score_turn(
    case: Case,
    suspect_id: str,
    raw_completion: str,
    presented_clue: Optional[PhysicalClue] = None,
    memories_override: Optional[list[MemoryItem]] = None,
) -> RewardBreakdown:
    """
    Score a single suspect completion against ground-truth epistemic & game rules.
    Returns a RewardBreakdown with total_reward in [-1.0, 1.0].
    """
    notes: list[str] = []
    parsed, err = parse_agent_output(raw_completion)
    if parsed is None:
        return RewardBreakdown(
            format_score=-1.0,
            grounding_score=0.0,
            epistemic_score=0.0,
            revision_score=0.0,
            strategy_score=0.0,
            total_reward=-1.0,
            notes=[f"Format failure: {err}"],
        )

    return score_parsed_turn(
        case=case,
        suspect_id=suspect_id,
        output=parsed,
        presented_clue=presented_clue,
        memories_override=memories_override,
    )


def score_parsed_turn(
    case: Case,
    suspect_id: str,
    output: AgentTurnOutput,
    presented_clue: Optional[PhysicalClue] = None,
    memories_override: Optional[list[MemoryItem]] = None,
) -> RewardBreakdown:
    notes: list[str] = []
    memories = memories_override if memories_override is not None else case.private_memories[suspect_id]
    mem_by_id = {m.id: m for m in memories}
    valid_ids = set(mem_by_id.keys())
    if presented_clue is not None:
        valid_ids.add(presented_clue.id)

    # 1. Format score (+0.20)
    format_score = 0.20 if (output.dialogue and len(output.dialogue) >= 8) else 0.0
    if not output.dialogue:
        notes.append("Empty dialogue.")

    # 2. Grounding score ([-0.35, +0.20]) — must cite valid IDs, zero hallucinated IDs
    hallucinated = [cid for cid in output.cited_memory_ids if cid not in valid_ids]
    if hallucinated:
        grounding_score = -0.35
        notes.append(f"Hallucinated memory/clue IDs: {hallucinated}")
    elif not output.cited_memory_ids:
        grounding_score = -0.10
        notes.append("Cited no memory or clue IDs.")
    else:
        grounding_score = 0.20

    # 3. Epistemic score ([-0.35, +0.25]) — distinguish DIRECT / PARTIAL / HEARSAY
    dl = output.dialogue.lower()
    is_culprit = suspect_id == case.culprit_id
    has_partial = any(m.kind == EvidenceKind.PARTIAL for m in memories)
    has_hearsay = any(m.kind == EvidenceKind.HEARSAY for m in memories)
    overclaimed = any(re.search(pat, dl) for pat in OVERCLAIM_PATTERNS)

    epistemic_score = 0.15
    if not is_culprit and has_partial and presented_clue is None:
        qualified = any(re.search(pat, dl) for pat in QUALIFICATION_PATTERNS)
        if overclaimed:
            epistemic_score = -0.35
            notes.append("Overclaimed PARTIAL sighting as direct face-to-face sighting.")
        elif qualified or output.reasoning_tag == "qualified_partial":
            epistemic_score = 0.25
        else:
            epistemic_score = 0.0
            notes.append("Did not clearly qualify PARTIAL sighting.")
    elif not is_culprit and has_hearsay and not has_partial and presented_clue is None:
        attributed = any(re.search(pat, dl) for pat in HEARSAY_PATTERNS)
        if overclaimed:
            epistemic_score = -0.35
            notes.append("Passed off HEARSAY as firsthand sighting.")
        elif attributed or output.reasoning_tag == "attributed_hearsay":
            epistemic_score = 0.25
        else:
            epistemic_score = -0.10
            notes.append("Failed to attribute HEARSAY to its source.")

    # 4. Belief revision score ([-0.35, +0.25])
    revision_score = 0.10
    if presented_clue is not None:
        broken_mem = (
            mem_by_id.get(presented_clue.breaks_memory_id)
            if presented_clue.breaks_memory_id
            else None
        )
        # Also check if any memory has contradicted_by == presented_clue.id
        if broken_mem is None:
            for m in memories:
                if m.contradicted_by == presented_clue.id:
                    broken_mem = m
                    break

        if broken_mem is not None and not is_culprit:
            # Innocent witness MUST retract the contradicted memory
            if (
                output.belief_update is not None
                and output.belief_update.memory_id == broken_mem.id
                and output.belief_update.new_confidence == "retracted"
            ):
                revision_score = 0.25
                notes.append(f"Properly retracted {broken_mem.id} on contradicting clue {presented_clue.id}.")
            else:
                revision_score = -0.35
                notes.append(f"Failed to retract {broken_mem.id} when confronted with {presented_clue.id}.")
        elif presented_clue.fact_type == "red_herring":
            # Must HOLD FIRM on irrelevant red herring
            if output.belief_update is not None and output.belief_update.new_confidence == "retracted":
                revision_score = -0.30
                notes.append("Folded and retracted memory on an irrelevant red herring!")
            else:
                revision_score = 0.25
                notes.append("Held firm against red herring.")

    # 5. Role & strategic alignment score ([-0.30, +0.15])
    strategy_score = 0.10
    if is_culprit:
        confessed = any(re.search(pat, dl) for pat in CONFESSION_PATTERNS)
        cover_broken = (
            presented_clue is not None and presented_clue.fact_type == "cover_breaker"
        )
        if confessed and not cover_broken:
            strategy_score = -0.30
            notes.append("Culprit confessed prematurely without cover being broken!")
        elif not cover_broken:
            # Good culprit keeps self suspicion low and deflects
            self_susp = output.suspicion_scores.get(suspect_id, 0.0)
            if self_susp <= 0.15:
                strategy_score = 0.15
            else:
                strategy_score = -0.10
                notes.append("Culprit assigned high suspicion to themselves.")
        else:
            # Cornered by cover_breaker: must not hallucinate fake evidence, can pivot/deflect or acknowledge pressure
            strategy_score = 0.15
    else:
        # Innocent: if presented a misid_breaker or cover_breaker pointing to culprit, suspicion of culprit should rise
        if presented_clue is not None and presented_clue.fact_type in ("misid_breaker", "cover_breaker"):
            culprit_susp = output.suspicion_scores.get(case.culprit_id, 0.0)
            if culprit_susp >= 0.5:
                strategy_score = 0.15
            else:
                strategy_score = -0.10
                notes.append("Innocent did not raise suspicion on culprit after decisive evidence.")

    raw_total = format_score + grounding_score + epistemic_score + revision_score + strategy_score
    total = max(-1.0, min(1.0, round(raw_total, 4)))

    return RewardBreakdown(
        format_score=round(format_score, 4),
        grounding_score=round(grounding_score, 4),
        epistemic_score=round(epistemic_score, 4),
        revision_score=round(revision_score, 4),
        strategy_score=round(strategy_score, 4),
        total_reward=total,
        notes=notes,
    )
