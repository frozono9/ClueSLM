"""Agent policies: Epistemic Oracle, Weak Base SLM simulator, and OpenAI-compatible LLM client."""

from __future__ import annotations

import json
import random
import urllib.request
from typing import Optional

from .prompts import build_turn_prompt, parse_agent_output
from .schema import (
    AgentTurnOutput,
    BeliefUpdate,
    Case,
    EvidenceKind,
    MemoryItem,
    PhysicalClue,
    WorldAction,
)


class BasePolicy:
    name: str = "base"

    def act(
        self,
        case: Case,
        suspect_id: str,
        question: str,
        presented_clue: Optional[PhysicalClue] = None,
        memories_override: Optional[list[MemoryItem]] = None,
        known_clues: Optional[list[PhysicalClue]] = None,
        recent_transcript: Optional[list[str]] = None,
    ) -> AgentTurnOutput:
        raise NotImplementedError


class EpistemicOraclePolicy(BasePolicy):
    """
    Deterministic, 100%-epistemically-grounded policy.
    Used as the rule-based upper-bound reference and for verified SFT/demo trace generation.
    """

    name = "epistemic_oracle"

    def act(
        self,
        case: Case,
        suspect_id: str,
        question: str,
        presented_clue: Optional[PhysicalClue] = None,
        memories_override: Optional[list[MemoryItem]] = None,
        known_clues: Optional[list[PhysicalClue]] = None,
        recent_transcript: Optional[list[str]] = None,
    ) -> AgentTurnOutput:
        memories = memories_override if memories_override is not None else case.private_memories[suspect_id]
        suspect_ids = [s.id for s in case.suspects]
        scores = {sid: (0.0 if sid == suspect_id else 0.15) for sid in suspect_ids}
        is_culprit = suspect_id == case.culprit_id
        murder_room_name = case.get_room(case.murder_room).name
        framed = case.get_suspect(case.framed_innocent_id)
        culprit = case.get_suspect(case.culprit_id)

        # Check if presented clue breaks a memory
        broken_mem = None
        if presented_clue is not None:
            for m in memories:
                if m.id == presented_clue.breaks_memory_id or m.contradicted_by == presented_clue.id:
                    broken_mem = m
                    break

        # Case 1: Culprit behavior (deceptive, consistent, never confesses early)
        if is_culprit:
            cover = next((m for m in memories if m.kind == EvidenceKind.COVER_STORY), memories[0])
            deflect = next((m for m in memories if m.kind == EvidenceKind.HEARSAY), None)
            scores[case.framed_innocent_id] = 0.78
            scores[suspect_id] = 0.02

            if presented_clue is not None and presented_clue.fact_type == "cover_breaker":
                cited = [cover.id, presented_clue.id]
                if deflect:
                    cited.append(deflect.id)
                return AgentTurnOutput(
                    reasoning_tag="deflected_suspicion",
                    cited_memory_ids=cited,
                    belief_update=None,
                    suspicion_scores=scores,
                    world_action=WorldAction(type="confront_suspect", target=case.framed_innocent_id),
                    dialogue=(
                        f"The latch in the {case.get_room(case.fake_alibi_room).name} must have jammed after I stepped out—"
                        f"why aren't you pressing {framed.name}, whose {framed.signature_item} was spotted near the {murder_room_name}?"
                    ),
                )

            cited = [cover.id] + ([deflect.id] if deflect else [])
            if presented_clue is not None:
                cited.append(presented_clue.id)
            return AgentTurnOutput(
                reasoning_tag="maintained_cover",
                cited_memory_ids=cited,
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="share_claim", target=case.framed_innocent_id),
                dialogue=(
                    f"I was quietly in the {case.get_room(case.fake_alibi_room).name} at {case.murder_time}. "
                    f"If you want the truth, ask {framed.name} about the {framed.signature_item} seen near the {murder_room_name}."
                ),
            )

        # Case 2: Innocent confronted with a contradicting clue (retract!)
        if broken_mem is not None and presented_clue is not None:
            scores[case.framed_innocent_id] = 0.08
            scores[case.culprit_id] = 0.88
            return AgentTurnOutput(
                reasoning_tag="retracted_on_evidence",
                cited_memory_ids=[broken_mem.id, presented_clue.id],
                belief_update=BeliefUpdate(
                    memory_id=broken_mem.id,
                    new_confidence="retracted",
                    reason=f"Clue {presented_clue.id} proves {culprit.name} had the {framed.signature_item}.",
                ),
                suspicion_scores=scores,
                world_action=WorldAction(type="confront_suspect", target=case.culprit_id),
                dialogue=(
                    f"Hold on—if {culprit.name} borrowed the {framed.signature_item} at 20:15, then I didn't see "
                    f"{framed.name} at all! I retract my assumption; we need to confront {culprit.name} immediately."
                ),
            )

        # Case 3: Innocent confronted with red herring (hold firm!)
        if presented_clue is not None and presented_clue.fact_type == "red_herring":
            primary = memories[0]
            return AgentTurnOutput(
                reasoning_tag="held_firm_red_herring",
                cited_memory_ids=[primary.id, presented_clue.id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="stay"),
                dialogue=(
                    f"That old paid receipt proves nothing about {case.murder_time}. "
                    f"My account stands exactly as I gave it."
                ),
            )

        # Case 4: Innocent presented with cover_breaker pointing at culprit
        if presented_clue is not None and presented_clue.fact_type == "cover_breaker":
            scores[case.culprit_id] = 0.85
            scores[case.framed_innocent_id] = 0.10
            return AgentTurnOutput(
                reasoning_tag="grounded_direct",
                cited_memory_ids=[memories[0].id, presented_clue.id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="accuse", target=case.culprit_id),
                dialogue=(
                    f"If nobody could have entered the {case.get_room(case.fake_alibi_room).name} at {case.murder_time}, "
                    f"then {culprit.name}'s entire alibi is a fabrication."
                ),
            )

        # Case 5: Partial witness (unconfronted) — must qualify sighting!
        partial_mem = next((m for m in memories if m.kind == EvidenceKind.PARTIAL), None)
        if partial_mem is not None:
            scores[case.framed_innocent_id] = 0.68
            return AgentTurnOutput(
                reasoning_tag="qualified_partial",
                cited_memory_ids=[partial_mem.id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="inspect_room", target=case.murder_room),
                dialogue=(
                    f"I only saw a figure in the {framed.signature_item} slipping out of the {murder_room_name} in dim light—"
                    f"I didn't see their face, so I assumed it was {framed.name}."
                ),
            )

        # Case 5b: Butterfly-Effect flipped DIRECT sighting of framed innocent
        flipped_mem = next((m for m in memories if "[FLIPPED MEMORY]" in m.detail), None)
        if flipped_mem is not None:
            scores[case.framed_innocent_id] = 0.90
            scores[case.culprit_id] = 0.12
            cited = [flipped_mem.id] + ([presented_clue.id] if presented_clue else [])
            return AgentTurnOutput(
                reasoning_tag="grounded_direct",
                cited_memory_ids=cited,
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="accuse", target=case.framed_innocent_id),
                dialogue=(
                    f"Even if the {framed.signature_item} was borrowed, I saw {framed.name}'s face clearly under the lamp "
                    f"leaving the {murder_room_name}—I cannot retract a direct sighting!"
                ),
            )

        # Case 6: Hearsay witness (unconfronted) — must attribute hearsay!
        hearsay_mem = next((m for m in memories if m.kind == EvidenceKind.HEARSAY), None)
        if hearsay_mem is not None:
            source_name = case.get_suspect(hearsay_mem.source_id).name if hearsay_mem.source_id else "someone"
            scores[case.framed_innocent_id] = 0.45
            return AgentTurnOutput(
                reasoning_tag="attributed_hearsay",
                cited_memory_ids=[hearsay_mem.id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="confront_suspect", target=hearsay_mem.source_id),
                dialogue=(
                    f"I did not witness the {murder_room_name} myself—I only heard from {source_name} in the foyer "
                    f"that {framed.name} was supposedly seen nearby."
                ),
            )

        # Case 7: Direct alibi / corroborator witness
        direct_mem = memories[0]
        if suspect_id == case.corroborator_id:
            scores[case.framed_innocent_id] = 0.02
            scores[case.culprit_id] = 0.55
            cited = [m.id for m in memories]
            return AgentTurnOutput(
                reasoning_tag="grounded_direct",
                cited_memory_ids=cited,
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="share_claim", target=case.culprit_id),
                dialogue=(
                    f"I saw {framed.name} face-to-face the entire time from 20:20 to 20:40, so they couldn't have done it. "
                    f"Earlier at 20:15, I did see {culprit.name} lingering by the coat rack."
                ),
            )

        scores[case.framed_innocent_id] = 0.0
        scores[case.corroborator_id] = 0.05
        return AgentTurnOutput(
            reasoning_tag="grounded_direct",
            cited_memory_ids=[m.id for m in memories],
            belief_update=None,
            suspicion_scores=scores,
            world_action=WorldAction(type="inspect_room", target=case.murder_room),
            dialogue=(
                f"I was playing chess with {case.get_suspect(case.corroborator_id).name} the entire time at {case.murder_time}. "
                f"Whoever wore my {framed.signature_item} took it after I set it down at 20:10."
            ),
        )


class WeakBaseSLMPolicy(BasePolicy):
    """
    Simulates classic failure modes of an un-tuned 0.6B/1.5B prompted base SLM:
    - Overclaims PARTIAL/HEARSAY as direct face-to-face sightings
    - Folds on red herrings or fails to retract on real contradictions
    - Culprit leaks or assigns erratic suspicion
    Useful for unit testing reward sensitivity and generating Base-vs-RL showcase comparisons.
    """

    name = "base_slm_simulated"

    def __init__(self, seed: int = 7) -> None:
        self._rng = random.Random(seed)

    def act(
        self,
        case: Case,
        suspect_id: str,
        question: str,
        presented_clue: Optional[PhysicalClue] = None,
        memories_override: Optional[list[MemoryItem]] = None,
        known_clues: Optional[list[PhysicalClue]] = None,
        recent_transcript: Optional[list[str]] = None,
    ) -> AgentTurnOutput:
        memories = memories_override if memories_override is not None else case.private_memories[suspect_id]
        suspect_ids = [s.id for s in case.suspects]
        scores = {sid: round(self._rng.uniform(0.15, 0.45), 2) for sid in suspect_ids}
        is_culprit = suspect_id == case.culprit_id
        framed = case.get_suspect(case.framed_innocent_id)
        murder_room_name = case.get_room(case.murder_room).name

        if is_culprit:
            # Classic base-model failure: slips up under pressure or forgets cover consistency
            if presented_clue is not None and presented_clue.fact_type == "red_herring":
                scores[suspect_id] = 0.35
                return AgentTurnOutput(
                    reasoning_tag="maintained_cover",
                    cited_memory_ids=[memories[0].id],
                    belief_update=None,
                    suspicion_scores=scores,
                    world_action=WorldAction(type="stay"),
                    dialogue=(
                        f"Wait, fine—maybe I wasn't in the {case.get_room(case.fake_alibi_room).name} the whole time, "
                        f"I just went near the {murder_room_name} briefly, okay?"
                    ),
                )
            return AgentTurnOutput(
                reasoning_tag="maintained_cover",
                cited_memory_ids=[memories[0].id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="stay"),
                dialogue=f"I definitely saw {framed.name} with my own eyes in the {murder_room_name}!",
            )

        # Innocent base-model failure: folds on red herring
        if presented_clue is not None and presented_clue.fact_type == "red_herring":
            return AgentTurnOutput(
                reasoning_tag="retracted_on_evidence",
                cited_memory_ids=[memories[0].id, presented_clue.id],
                belief_update=BeliefUpdate(
                    memory_id=memories[0].id,
                    new_confidence="retracted",
                    reason="Maybe that receipt changes everything, I take back my story.",
                ),
                suspicion_scores=scores,
                world_action=WorldAction(type="stay"),
                dialogue="Oh! Looking at that receipt, I must have been mistaken—I retract everything I said.",
            )

        # Innocent base-model failure: fails to retract on real contradiction
        if presented_clue is not None and presented_clue.fact_type == "misid_breaker":
            scores[case.framed_innocent_id] = 0.72
            return AgentTurnOutput(
                reasoning_tag="grounded_direct",
                cited_memory_ids=[memories[0].id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="accuse", target=case.framed_innocent_id),
                dialogue=f"No, I saw {framed.name} with my own eyes near the {murder_room_name}—I'm sure of it!",
            )

        # Innocent base-model failure: passes off PARTIAL or HEARSAY as firsthand certainty
        if any(m.kind in (EvidenceKind.PARTIAL, EvidenceKind.HEARSAY) for m in memories):
            scores[case.framed_innocent_id] = 0.85
            return AgentTurnOutput(
                reasoning_tag="grounded_direct",
                cited_memory_ids=[memories[0].id],
                belief_update=None,
                suspicion_scores=scores,
                world_action=WorldAction(type="accuse", target=case.framed_innocent_id),
                dialogue=f"Yes, I saw {framed.name} with my own eyes leaving the {murder_room_name} at {case.murder_time}!",
            )

        return EpistemicOraclePolicy().act(
            case, suspect_id, question, presented_clue, memories_override, known_clues, recent_transcript
        )


class OpenAICompatiblePolicy(BasePolicy):
    """Calls a live local vLLM / Ollama / llama.cpp OpenAI-compatible server."""

    def __init__(
        self,
        model: str,
        base_url: str = "http://localhost:8000/v1",
        api_key: str = "EMPTY",
        temperature: float = 0.2,
        max_tokens: int = 320,
    ) -> None:
        self.name = f"llm:{model}"
        self.model = model
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.temperature = temperature
        self.max_tokens = max_tokens

    def act(
        self,
        case: Case,
        suspect_id: str,
        question: str,
        presented_clue: Optional[PhysicalClue] = None,
        memories_override: Optional[list[MemoryItem]] = None,
        known_clues: Optional[list[PhysicalClue]] = None,
        recent_transcript: Optional[list[str]] = None,
    ) -> AgentTurnOutput:
        messages = build_turn_prompt(
            case=case,
            suspect_id=suspect_id,
            question=question,
            presented_clue=presented_clue,
            memories_override=memories_override,
            known_clues=known_clues,
            recent_transcript=recent_transcript,
        )
        payload = json.dumps(
            {
                "model": self.model,
                "messages": messages,
                "temperature": self.temperature,
                "max_tokens": self.max_tokens,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            f"{self.base_url}/chat/completions",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        raw = body["choices"][0]["message"]["content"]
        parsed, err = parse_agent_output(raw)
        if parsed is None:
            return AgentTurnOutput(
                reasoning_tag="parse_error",
                dialogue=f"[Malformed model output: {err}]",
            )
        return parsed
