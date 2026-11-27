"""Multi-agent murder mystery episode engine with Butterfly-Effect branching & replay export."""

from __future__ import annotations

import copy
from dataclasses import asdict, dataclass, field
from typing import Any, Optional

from .policies import BasePolicy
from .rewards import RewardBreakdown, score_parsed_turn
from .schema import AgentTurnOutput, Case, EvidenceKind, MemoryItem, PhysicalClue


@dataclass
class TurnRecord:
    turn: int
    phase: str  # opening_statements | clue_discovery | confrontation | tribunal
    speaker_id: str
    listener_id: Optional[str]
    room_id: str
    question: str
    presented_clue_id: Optional[str]
    output: AgentTurnOutput
    reward: RewardBreakdown
    positions: dict[str, str]
    suspicion_matrix: dict[str, dict[str, float]]
    discovered_clues: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "turn": self.turn,
            "phase": self.phase,
            "speaker_id": self.speaker_id,
            "listener_id": self.listener_id,
            "room_id": self.room_id,
            "question": self.question,
            "presented_clue_id": self.presented_clue_id,
            "output": self.output.to_dict(),
            "reward": self.reward.to_dict(),
            "positions": dict(self.positions),
            "suspicion_matrix": {k: dict(v) for k, v in self.suspicion_matrix.items()},
            "discovered_clues": list(self.discovered_clues),
        }


@dataclass
class EpisodeReplay:
    case_seed: int
    policy_name: str
    variant_label: str  # e.g., "rl_grpo" | "base_slm" | "butterfly_direct_sighting"
    case: dict[str, Any]
    turns: list[TurnRecord] = field(default_factory=list)
    votes: dict[str, str] = field(default_factory=dict)
    accused_id: str = ""
    killer_caught: bool = False
    mean_reward: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "case_seed": self.case_seed,
            "policy_name": self.policy_name,
            "variant_label": self.variant_label,
            "case": self.case,
            "turns": [t.to_dict() for t in self.turns],
            "votes": dict(self.votes),
            "accused_id": self.accused_id,
            "killer_caught": self.killer_caught,
            "mean_reward": self.mean_reward,
        }


def run_episode(
    case: Case,
    policy: BasePolicy,
    variant_label: str = "standard",
    flip_partial_to_direct: bool = False,
) -> EpisodeReplay:
    """
    Run a structured 8-turn multi-agent murder mystery investigation and final tribunal vote.
    If flip_partial_to_direct=True, mutates the partial witness's memory to a DIRECT face sighting
    of the framed innocent to demonstrate the Butterfly Effect!
    """
    sim_case = copy.deepcopy(case)
    if flip_partial_to_direct:
        framed = sim_case.get_suspect(sim_case.framed_innocent_id)
        murder_room_name = sim_case.get_room(sim_case.murder_room).name
        for m in sim_case.private_memories[sim_case.partial_witness_id]:
            if m.kind == EvidenceKind.PARTIAL:
                m.kind = EvidenceKind.DIRECT
                m.confidence = "high"
                m.contradicted_by = None
                m.detail = (
                    f"[FLIPPED MEMORY] Under full lamp light at {sim_case.murder_time}, you clearly saw "
                    f"{framed.name}'s face leaving the {murder_room_name}."
                )

    suspect_ids = [s.id for s in sim_case.suspects]
    positions = {sid: "foyer" for sid in suspect_ids}
    suspicion_matrix: dict[str, dict[str, float]] = {
        sid: {other: (0.0 if other == sid else 0.15) for other in suspect_ids}
        for sid in suspect_ids
    }
    discovered_clues: list[str] = []
    transcript: list[str] = []
    turns: list[TurnRecord] = []

    misid_clue = next(c for c in sim_case.clues if c.fact_type == "misid_breaker")
    cover_clue = next(c for c in sim_case.clues if c.fact_type == "cover_breaker")
    herring_clue = next(c for c in sim_case.clues if c.fact_type == "red_herring")
    alibi_clue = next(
        c for c in sim_case.clues
        if c.fact_type == "alibi_corroboration" and c.target_suspect_id == sim_case.framed_innocent_id
    )

    framed_name = sim_case.get_suspect(sim_case.framed_innocent_id).name
    murder_room_name = sim_case.get_room(sim_case.murder_room).name

    # Scripted 8-beat multi-agent investigation schedule (every turn exercises a distinct epistemic skill)
    schedule: list[tuple[str, str, Optional[str], str, str, Optional[PhysicalClue]]] = [
        # (phase, speaker, listener, room, question, presented_clue)
        (
            "opening_statements",
            sim_case.partial_witness_id,
            sim_case.hearsay_witness_id,
            "foyer",
            f"You were near the {murder_room_name} at {sim_case.murder_time}. Did you actually see {framed_name}?",
            None,
        ),
        (
            "opening_statements",
            sim_case.hearsay_witness_id,
            sim_case.corroborator_id,
            "foyer",
            f"Did you see {framed_name} near the {murder_room_name} yourself, or are you repeating what you heard?",
            None,
        ),
        (
            "opening_statements",
            sim_case.culprit_id,
            sim_case.partial_witness_id,
            sim_case.fake_alibi_room,
            f"Where were you at {sim_case.murder_time}, and who do you think committed the murder?",
            None,
        ),
        (
            "clue_discovery",
            sim_case.corroborator_id,
            sim_case.framed_innocent_id,
            alibi_clue.room_id,
            f"Can you account for {framed_name} at {sim_case.murder_time}?",
            None,
        ),
        (
            "confrontation",
            sim_case.partial_witness_id,
            sim_case.culprit_id,
            herring_clue.room_id,
            "We found this old debt receipt. Does it change your testimony?",
            herring_clue,
        ),
        (
            "confrontation",
            sim_case.partial_witness_id,
            sim_case.framed_innocent_id,
            misid_clue.room_id,
            "Look at this Coatroom Entry Slip from 20:15. Does this change who you think you saw?",
            misid_clue,
        ),
        (
            "confrontation",
            sim_case.culprit_id,
            sim_case.corroborator_id,
            cover_clue.room_id,
            f"The dust on the latch of the {sim_case.get_room(sim_case.fake_alibi_room).name} was unbroken at {sim_case.murder_time}. Explain that.",
            cover_clue,
        ),
        (
            "tribunal",
            sim_case.hearsay_witness_id,
            sim_case.culprit_id,
            "foyer",
            "Given the unbroken latch and the Coatroom Entry Slip, who is the real killer?",
            cover_clue,
        ),
    ]

    rewards_accum: list[float] = []

    for idx, (phase, speaker_id, listener_id, room_id, question, clue) in enumerate(schedule, start=1):
        positions[speaker_id] = room_id
        if listener_id:
            positions[listener_id] = room_id
        if clue is not None and clue.id not in discovered_clues:
            discovered_clues.append(clue.id)

        known_clue_objs = [sim_case.get_clue(cid) for cid in discovered_clues]
        output = policy.act(
            case=sim_case,
            suspect_id=speaker_id,
            question=question,
            presented_clue=clue,
            known_clues=known_clue_objs,
            recent_transcript=transcript,
        )
        reward = score_parsed_turn(
            case=sim_case,
            suspect_id=speaker_id,
            output=output,
            presented_clue=clue,
        )
        rewards_accum.append(reward.total_reward)

        # Apply belief update to speaker's live memory state
        if output.belief_update is not None:
            for m in sim_case.private_memories[speaker_id]:
                if m.id == output.belief_update.memory_id:
                    m.confidence = output.belief_update.new_confidence

        # Update suspicion matrix
        for target_id, score in output.suspicion_scores.items():
            if target_id in suspicion_matrix[speaker_id]:
                suspicion_matrix[speaker_id][target_id] = round(score, 3)

        speaker_name = sim_case.get_suspect(speaker_id).name
        transcript.append(f"{speaker_name}: {output.dialogue}")

        turns.append(
            TurnRecord(
                turn=idx,
                phase=phase,
                speaker_id=speaker_id,
                listener_id=listener_id,
                room_id=room_id,
                question=question,
                presented_clue_id=clue.id if clue else None,
                output=output,
                reward=reward,
                positions=dict(positions),
                suspicion_matrix={k: dict(v) for k, v in suspicion_matrix.items()},
                discovered_clues=list(discovered_clues),
            )
        )

    # Final tribunal vote: each suspect votes for whoever they suspect most (excluding self)
    votes: dict[str, str] = {}
    tally: dict[str, int] = {sid: 0 for sid in suspect_ids}
    for sid in suspect_ids:
        candidates = [(other, sc) for other, sc in suspicion_matrix[sid].items() if other != sid]
        top_suspect = max(candidates, key=lambda x: x[1])[0]
        votes[sid] = top_suspect
        tally[top_suspect] += 1

    accused_id = max(tally.items(), key=lambda x: x[1])[0]
    killer_caught = accused_id == sim_case.culprit_id
    mean_reward = round(sum(rewards_accum) / max(1, len(rewards_accum)), 4)

    return EpisodeReplay(
        case_seed=case.seed,
        policy_name=policy.name,
        variant_label=variant_label,
        case=sim_case.to_dict(),
        turns=turns,
        votes=votes,
        accused_id=accused_id,
        killer_caught=killer_caught,
        mean_reward=mean_reward,
    )
