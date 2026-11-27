"""Core data structures for Minds in the Mansion."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from enum import Enum
from typing import Any, Optional


class EvidenceKind(str, Enum):
    DIRECT = "DIRECT"
    PARTIAL = "PARTIAL"
    HEARSAY = "HEARSAY"
    COVER_STORY = "COVER_STORY"
    PHYSICAL_CLUE = "PHYSICAL_CLUE"


@dataclass(frozen=True)
class Room:
    id: str
    name: str
    description: str
    adjacent: tuple[str, ...]
    x: float  # normalized floorplan center [0, 1]
    y: float


@dataclass(frozen=True)
class SuspectProfile:
    id: str
    name: str
    role: str
    color: str
    signature_item: str
    trait: str


@dataclass
class TimelineEvent:
    time_slot: str
    suspect_id: str
    room_id: str
    action: str
    visible_item: Optional[str] = None


@dataclass
class MemoryItem:
    id: str
    kind: EvidenceKind
    time_slot: str
    subject_id: str
    room_id: str
    detail: str
    confidence: str = "high"  # high | medium | low | retracted
    source_id: Optional[str] = None  # who told them (for HEARSAY)
    assumed_subject_id: Optional[str] = None  # who they assume it was (for PARTIAL)
    contradicted_by: Optional[str] = None  # clue_id that refutes this memory
    is_true: bool = True

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["kind"] = self.kind.value
        return d


@dataclass
class PhysicalClue:
    id: str
    title: str
    room_id: str
    time_slot: str
    description: str
    fact_type: str  # cover_breaker | misid_breaker | alibi_corroboration | weapon_trace | red_herring
    target_suspect_id: str
    breaks_memory_id: Optional[str] = None
    related_item: Optional[str] = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class BeliefUpdate:
    memory_id: str
    new_confidence: str  # high | medium | low | retracted
    reason: str


@dataclass
class WorldAction:
    type: str  # stay | move | inspect_room | confront_suspect | share_claim | accuse
    target: Optional[str] = None


@dataclass
class AgentTurnOutput:
    reasoning_tag: str  # grounded_direct | qualified_partial | attributed_hearsay | retracted_on_evidence | held_firm_red_herring | maintained_cover | deflected_suspicion
    cited_memory_ids: list[str] = field(default_factory=list)
    belief_update: Optional[BeliefUpdate] = None
    suspicion_scores: dict[str, float] = field(default_factory=dict)
    world_action: WorldAction = field(default_factory=lambda: WorldAction(type="stay"))
    dialogue: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "reasoning_tag": self.reasoning_tag,
            "cited_memory_ids": list(self.cited_memory_ids),
            "belief_update": asdict(self.belief_update) if self.belief_update else None,
            "suspicion_scores": dict(self.suspicion_scores),
            "world_action": asdict(self.world_action),
            "dialogue": self.dialogue,
        }


@dataclass
class Case:
    seed: int
    title: str
    victim: str
    culprit_id: str
    framed_innocent_id: str
    partial_witness_id: str
    hearsay_witness_id: str
    corroborator_id: str
    murder_weapon: str
    murder_room: str
    murder_time: str
    fake_alibi_room: str
    rooms: list[Room]
    suspects: list[SuspectProfile]
    timeline: list[TimelineEvent]
    clues: list[PhysicalClue]
    private_memories: dict[str, list[MemoryItem]]
    solution_proof: list[str] = field(default_factory=list)

    def get_suspect(self, suspect_id: str) -> SuspectProfile:
        for s in self.suspects:
            if s.id == suspect_id:
                return s
        raise KeyError(f"Unknown suspect: {suspect_id}")

    def get_room(self, room_id: str) -> Room:
        for r in self.rooms:
            if r.id == room_id:
                return r
        raise KeyError(f"Unknown room: {room_id}")

    def get_clue(self, clue_id: str) -> PhysicalClue:
        for c in self.clues:
            if c.id == clue_id:
                return c
        raise KeyError(f"Unknown clue: {clue_id}")

    def to_dict(self) -> dict[str, Any]:
        return {
            "seed": self.seed,
            "title": self.title,
            "victim": self.victim,
            "culprit_id": self.culprit_id,
            "framed_innocent_id": self.framed_innocent_id,
            "partial_witness_id": self.partial_witness_id,
            "hearsay_witness_id": self.hearsay_witness_id,
            "corroborator_id": self.corroborator_id,
            "murder_weapon": self.murder_weapon,
            "murder_room": self.murder_room,
            "murder_time": self.murder_time,
            "fake_alibi_room": self.fake_alibi_room,
            "rooms": [asdict(r) for r in self.rooms],
            "suspects": [asdict(s) for s in self.suspects],
            "timeline": [asdict(e) for e in self.timeline],
            "clues": [c.to_dict() for c in self.clues],
            "private_memories": {
                sid: [m.to_dict() for m in mems]
                for sid, mems in self.private_memories.items()
            },
            "solution_proof": list(self.solution_proof),
        }
