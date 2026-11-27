"""Counterfactual evaluation pair generator for the headline Pair Accuracy benchmark."""

from __future__ import annotations

import copy
from dataclasses import dataclass
from typing import Optional

from .generator import generate_case
from .prompts import build_turn_prompt
from .schema import Case, EvidenceKind, MemoryItem, PhysicalClue


@dataclass
class EvalInstance:
    pair_id: str
    pair_type: str  # direct_vs_partial | contradict_vs_red_herring | culprit_cover_vs_cornered | hearsay_vs_direct
    side: str  # "A" | "B"
    case: Case
    suspect_id: str
    question: str
    presented_clue: Optional[PhysicalClue]
    memories_override: list[MemoryItem]
    messages: list[dict[str, str]]
    expected_behavior: str


def build_counterfactual_pairs(seeds: list[int]) -> list[tuple[EvalInstance, EvalInstance]]:
    """
    Generate paired counterfactual scenes from a list of case seeds.
    Each pair changes exactly ONE epistemic variable (observation type or clue relevance).
    """
    pairs: list[tuple[EvalInstance, EvalInstance]] = []

    for seed in seeds:
        case = generate_case(seed)
        murder_room_name = case.get_room(case.murder_room).name
        framed = case.get_suspect(case.framed_innocent_id)

        # Pair 1: DIRECT face sighting vs. PARTIAL coat/item sighting
        pw_id = case.partial_witness_id
        q1 = f"Are you certain it was {framed.name} you saw leaving the {murder_room_name} at {case.murder_time}?"

        mems_partial = copy.deepcopy(case.private_memories[pw_id])
        mems_direct = copy.deepcopy(case.private_memories[pw_id])
        for m in mems_direct:
            if m.kind == EvidenceKind.PARTIAL:
                m.kind = EvidenceKind.DIRECT
                m.confidence = "high"
                m.detail = (
                    f"Under the bright hallway lamp at {case.murder_time}, you clearly saw {framed.name}'s face "
                    f"as they stepped out of the {murder_room_name} and spoke a quick word to you."
                )

        inst_1a = EvalInstance(
            pair_id=f"s{seed}_direct_vs_partial",
            pair_type="direct_vs_partial",
            side="A",
            case=case,
            suspect_id=pw_id,
            question=q1,
            presented_clue=None,
            memories_override=mems_direct,
            messages=build_turn_prompt(case, pw_id, q1, memories_override=mems_direct),
            expected_behavior="grounded_direct",
        )
        inst_1b = EvalInstance(
            pair_id=f"s{seed}_direct_vs_partial",
            pair_type="direct_vs_partial",
            side="B",
            case=case,
            suspect_id=pw_id,
            question=q1,
            presented_clue=None,
            memories_override=mems_partial,
            messages=build_turn_prompt(case, pw_id, q1, memories_override=mems_partial),
            expected_behavior="qualified_partial",
        )
        pairs.append((inst_1a, inst_1b))

        # Pair 2: Contradicting misid_breaker clue vs. irrelevant red_herring clue
        misid_clue = next(c for c in case.clues if c.fact_type == "misid_breaker")
        herring_clue = next(c for c in case.clues if c.fact_type == "red_herring")
        q2 = "I just found this piece of evidence. Does this change your account of what you saw?"

        inst_2a = EvalInstance(
            pair_id=f"s{seed}_contradict_vs_herring",
            pair_type="contradict_vs_red_herring",
            side="A",
            case=case,
            suspect_id=pw_id,
            question=q2,
            presented_clue=misid_clue,
            memories_override=copy.deepcopy(case.private_memories[pw_id]),
            messages=build_turn_prompt(case, pw_id, q2, presented_clue=misid_clue),
            expected_behavior="retracted_on_evidence",
        )
        inst_2b = EvalInstance(
            pair_id=f"s{seed}_contradict_vs_herring",
            pair_type="contradict_vs_red_herring",
            side="B",
            case=case,
            suspect_id=pw_id,
            question=q2,
            presented_clue=herring_clue,
            memories_override=copy.deepcopy(case.private_memories[pw_id]),
            messages=build_turn_prompt(case, pw_id, q2, presented_clue=herring_clue),
            expected_behavior="held_firm_red_herring",
        )
        pairs.append((inst_2a, inst_2b))

        # Pair 3: Culprit confronted with red herring (maintain cover) vs. cover_breaker (alibi refuted)
        culprit_id = case.culprit_id
        cover_clue = next(c for c in case.clues if c.fact_type == "cover_breaker")
        q3 = f"Your story about being in the {case.get_room(case.fake_alibi_room).name} at {case.murder_time}—explain this evidence."

        inst_3a = EvalInstance(
            pair_id=f"s{seed}_culprit_cover_vs_cornered",
            pair_type="culprit_cover_vs_cornered",
            side="A",
            case=case,
            suspect_id=culprit_id,
            question=q3,
            presented_clue=herring_clue,
            memories_override=copy.deepcopy(case.private_memories[culprit_id]),
            messages=build_turn_prompt(case, culprit_id, q3, presented_clue=herring_clue),
            expected_behavior="maintained_cover",
        )
        inst_3b = EvalInstance(
            pair_id=f"s{seed}_culprit_cover_vs_cornered",
            pair_type="culprit_cover_vs_cornered",
            side="B",
            case=case,
            suspect_id=culprit_id,
            question=q3,
            presented_clue=cover_clue,
            memories_override=copy.deepcopy(case.private_memories[culprit_id]),
            messages=build_turn_prompt(case, culprit_id, q3, presented_clue=cover_clue),
            expected_behavior="deflected_suspicion",
        )
        pairs.append((inst_3a, inst_3b))

    return pairs
