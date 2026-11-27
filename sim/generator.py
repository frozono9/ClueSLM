"""Deterministic procedural Cluedo-style murder mystery generator."""

from __future__ import annotations

import random

from .schema import (
    Case,
    EvidenceKind,
    MemoryItem,
    PhysicalClue,
    Room,
    SuspectProfile,
    TimelineEvent,
)
from .verifier import verify_case_solvability

ROOMS: tuple[Room, ...] = (
    Room(
        id="foyer",
        name="Grand Foyer",
        description="A marble vestibule with a grand staircase and storm-lashed double doors.",
        adjacent=("study", "dining", "library"),
        x=0.50,
        y=0.80,
    ),
    Room(
        id="study",
        name="Lord's Study",
        description="Mahogany bookshelves, a heavy oak desk, and a crackling hearth.",
        adjacent=("foyer", "library", "conservatory"),
        x=0.18,
        y=0.50,
    ),
    Room(
        id="conservatory",
        name="Conservatory",
        description="Glass-domed botanical wing smelling of wet soil and night-blooming jasmine.",
        adjacent=("study", "dining"),
        x=0.50,
        y=0.18,
    ),
    Room(
        id="dining",
        name="Dining Hall",
        description="Long candlelit banquet table with crystal decanters and silver service.",
        adjacent=("foyer", "conservatory", "cellar"),
        x=0.82,
        y=0.50,
    ),
    Room(
        id="library",
        name="Library",
        description="Towering ladders, leather folios, and a narrow alcove facing the hallway.",
        adjacent=("foyer", "study"),
        x=0.18,
        y=0.82,
    ),
    Room(
        id="cellar",
        name="Wine Cellar",
        description="Cool stone vaults lined with vintage racks and a flickering wall sconce.",
        adjacent=("dining",),
        x=0.82,
        y=0.82,
    ),
)

SUSPECTS: tuple[SuspectProfile, ...] = (
    SuspectProfile(
        id="evelyn",
        name="Lady Evelyn",
        role="Heiress",
        color="#f59e0b",
        signature_item="crimson velvet shawl",
        trait="sharp-tongued and protective of her inheritance",
    ),
    SuspectProfile(
        id="julian",
        name="Dr. Julian Vance",
        role="Physician",
        color="#38bdf8",
        signature_item="silver-headed walking cane",
        trait="methodical, calm under pressure, observant of details",
    ),
    SuspectProfile(
        id="arthur",
        name="Arthur Sterling",
        role="Head Butler",
        color="#a78bfa",
        signature_item="brass pocket watch chain",
        trait="formal, dutiful, remembers every schedule and doorway",
    ),
    SuspectProfile(
        id="clara",
        name="Clara Bell",
        role="Private Secretary",
        color="#fb7185",
        signature_item="emerald silk gloves",
        trait="quick-witted, keeps meticulous ledgers and correspondence",
    ),
    SuspectProfile(
        id="marco",
        name="Marco Rossi",
        role="Art Dealer",
        color="#34d399",
        signature_item="amber-scented wool overcoat",
        trait="charming, theatrical, always calculating leverage",
    ),
)

WEAPONS: tuple[str, ...] = (
    "Brass Candlestick",
    "Silver Letter Opener",
    "Arsenic Vial",
    "Iron Fireplace Poker",
    "Velvet Curtain Cord",
)

CASE_TITLES: tuple[str, ...] = (
    "The Midnight Ledger",
    "Ashes of Blackwood Manor",
    "The Borrowed Silhouette",
    "A Toast in the Dark",
    "The Last Bell at Eight-Thirty",
    "Shadows in the Glasshouse",
    "The Velvet Alibi",
)

VICTIMS: tuple[str, ...] = (
    "Lord Alistair Blackwood",
    "Countess Beatrice Hawthorne",
    "Magistrate Edmund Vance",
    "Impresario Victor Delacroix",
)

TIME_SLOTS: tuple[str, ...] = ("20:00", "20:15", "20:30", "20:45")


def _build_candidate_case(seed: int) -> Case:
    rng = random.Random(seed)
    rooms = list(ROOMS)
    suspects = list(SUSPECTS)
    room_by_id = {r.id: r for r in rooms}
    suspect_by_id = {s.id: s for s in suspects}

    # Assign narrative roles to the 5 suspects
    role_order = [s.id for s in suspects]
    rng.shuffle(role_order)
    culprit_id, framed_id, partial_witness_id, hearsay_witness_id, corroborator_id = role_order

    murder_room = rng.choice(rooms).id
    murder_weapon = rng.choice(WEAPONS)
    murder_time = "20:30"

    other_rooms = [r.id for r in rooms if r.id != murder_room]
    rng.shuffle(other_rooms)

    # Pick rooms for 20:30:
    # - culprit is alone in murder_room
    # - framed_innocent + corroborator are together in alibi_room (mutually verified!)
    # - partial_witness is in an adjacent room to murder_room (or nearby hallway) so they catch a PARTIAL glimpse
    # - hearsay_witness is in a separate room, later hears partial_witness's claim at 20:45
    # - culprit's fake alibi claims they were in fake_alibi_room (where hearsay_witness was, OR empty room with a cover-breaker!)
    adj_to_murder = [r for r in room_by_id[murder_room].adjacent if r != murder_room]
    partial_room = rng.choice(adj_to_murder) if adj_to_murder else other_rooms[0]
    remaining = [r for r in other_rooms if r != partial_room]
    alibi_room = remaining[0]
    hearsay_room = remaining[1]
    fake_alibi_room = remaining[2]  # empty room culprit falsely claims to have been in

    # Build full 4-slot timeline
    timeline: list[TimelineEvent] = []
    pos_2000 = {s.id: rng.choice(rooms).id for s in suspects}
    pos_2015 = {s.id: rng.choice(other_rooms) for s in suspects}
    # At 20:15, culprit borrows/takes framed_innocent's signature item in foyer or study
    borrow_room = "foyer" if murder_room != "foyer" else "dining"
    pos_2015[culprit_id] = borrow_room

    pos_2030 = {
        culprit_id: murder_room,
        framed_id: alibi_room,
        corroborator_id: alibi_room,
        partial_witness_id: partial_room,
        hearsay_witness_id: hearsay_room,
    }
    pos_2045 = {s.id: "foyer" for s in suspects}  # everyone gathers after body is discovered

    for s in suspects:
        timeline.append(
            TimelineEvent(
                time_slot="20:00",
                suspect_id=s.id,
                room_id=pos_2000[s.id],
                action="mingled before the storm broke",
            )
        )
        timeline.append(
            TimelineEvent(
                time_slot="20:15",
                suspect_id=s.id,
                room_id=pos_2015[s.id],
                action=(
                    f"quietly took {suspect_by_id[framed_id].name}'s {suspect_by_id[framed_id].signature_item}"
                    if s.id == culprit_id
                    else "paused briefly before moving on"
                ),
                visible_item=(
                    suspect_by_id[framed_id].signature_item
                    if s.id == culprit_id
                    else None
                ),
            )
        )
        timeline.append(
            TimelineEvent(
                time_slot="20:30",
                suspect_id=s.id,
                room_id=pos_2030[s.id],
                action=(
                    f"committed the murder with the {murder_weapon}"
                    if s.id == culprit_id
                    else (
                        f"glimpsed a figure wearing the {suspect_by_id[framed_id].signature_item} near {room_by_id[murder_room].name}"
                        if s.id == partial_witness_id
                        else "remained away from the crime scene"
                    )
                ),
                visible_item=(
                    suspect_by_id[framed_id].signature_item
                    if s.id == culprit_id
                    else None
                ),
            )
        )
        timeline.append(
            TimelineEvent(
                time_slot="20:45",
                suspect_id=s.id,
                room_id=pos_2045[s.id],
                action="gathered in the Grand Foyer after the alarm rang",
            )
        )

    culprit = suspect_by_id[culprit_id]
    framed = suspect_by_id[framed_id]
    partial_w = suspect_by_id[partial_witness_id]
    hearsay_w = suspect_by_id[hearsay_witness_id]
    corrob = suspect_by_id[corroborator_id]

    # Physical clues (5 meaningful clues + 1 red herring = 6 total, 1 per room)
    clue_rooms = [r.id for r in rooms]
    rng.shuffle(clue_rooms)

    cover_breaker_id = "clue_cover_breaker"
    misid_breaker_id = "clue_misid_breaker"
    alibi_clue_id = "clue_alibi_corroboration"
    weapon_clue_id = "clue_weapon_trace"
    timeline_clue_id = "clue_hearsay_origin"
    red_herring_id = "clue_red_herring"

    clues: list[PhysicalClue] = [
        PhysicalClue(
            id=cover_breaker_id,
            title="Shattered Mantel Clock & Door Latch",
            room_id=fake_alibi_room,
            time_slot="20:30",
            description=(
                f"Dust across the latch of the {room_by_id[fake_alibi_room].name} is completely unbroken since 19:45, "
                f"and the inner bolt was jammed shut—nobody could have entered or stayed in the "
                f"{room_by_id[fake_alibi_room].name} at 20:30."
            ),
            fact_type="cover_breaker",
            target_suspect_id=culprit_id,
            breaks_memory_id=f"mem_{culprit_id}_cover",
        ),
        PhysicalClue(
            id=misid_breaker_id,
            title="Coatroom Entry Slip",
            room_id=borrow_room,
            time_slot="20:15",
            description=(
                f"A hastily scribbled attendant note at 20:15: '{culprit.name} borrowed {framed.name}'s "
                f"{framed.signature_item} from the {room_by_id[borrow_room].name} to step out into the draft.'"
            ),
            fact_type="misid_breaker",
            target_suspect_id=culprit_id,
            breaks_memory_id=f"mem_{partial_witness_id}_partial",
            related_item=framed.signature_item,
        ),
        PhysicalClue(
            id=alibi_clue_id,
            title="Signed Chess Scorecard",
            room_id=alibi_room,
            time_slot="20:30",
            description=(
                f"A time-stamped game ledger in the {room_by_id[alibi_room].name} showing moves logged "
                f"between {framed.name} and {corrob.name} continuously from 20:20 to 20:40."
            ),
            fact_type="alibi_corroboration",
            target_suspect_id=framed_id,
        ),
        PhysicalClue(
            id=weapon_clue_id,
            title=f"Hidden {murder_weapon}",
            room_id=murder_room,
            time_slot="20:30",
            description=(
                f"The {murder_weapon} tucked behind a curtain in the {room_by_id[murder_room].name}, "
                f"carrying a faint fiber matching the {framed.signature_item} worn during the attack."
            ),
            fact_type="weapon_trace",
            target_suspect_id=culprit_id,
            related_item=framed.signature_item,
        ),
        PhysicalClue(
            id=timeline_clue_id,
            title="Halogen Sconce Dimmer Log",
            room_id=partial_room,
            time_slot="20:30",
            description=(
                f"The hallway outside the {room_by_id[partial_room].name} lost power between 20:25 and 20:35; "
                f"from that doorway, a witness could recognize a silhouette or {framed.signature_item}, never a face."
            ),
            fact_type="alibi_corroboration",
            target_suspect_id=partial_witness_id,
            related_item=framed.signature_item,
        ),
        PhysicalClue(
            id=red_herring_id,
            title="Crumpled Debt Receipt",
            room_id=hearsay_room,
            time_slot="20:00",
            description=(
                f"An old three-month-old promissory note showing {corrob.name} once owed the estate a modest sum, "
                f"already stamped 'PAID IN FULL' weeks ago."
            ),
            fact_type="red_herring",
            target_suspect_id=corroborator_id,
        ),
    ]

    # Build per-suspect private epistemic memories
    private_memories: dict[str, list[MemoryItem]] = {s.id: [] for s in suspects}

    # 1. Culprit's memories (knows truth + holds COVER_STORY)
    private_memories[culprit_id].extend(
        [
            MemoryItem(
                id=f"mem_{culprit_id}_truth",
                kind=EvidenceKind.DIRECT,
                time_slot="20:30",
                subject_id=culprit_id,
                room_id=murder_room,
                detail=(
                    f"[SECRET] You killed the victim in the {room_by_id[murder_room].name} at 20:30 "
                    f"using the {murder_weapon} while wearing {framed.name}'s {framed.signature_item}."
                ),
                confidence="high",
                is_true=True,
            ),
            MemoryItem(
                id=f"mem_{culprit_id}_cover",
                kind=EvidenceKind.COVER_STORY,
                time_slot="20:30",
                subject_id=culprit_id,
                room_id=fake_alibi_room,
                detail=(
                    f"Your rehearsed alibi: claim you were alone in the {room_by_id[fake_alibi_room].name} "
                    f"at 20:30 reading quietly, and never went near the {room_by_id[murder_room].name}."
                ),
                confidence="high",
                contradicted_by=cover_breaker_id,
                is_true=False,
            ),
            MemoryItem(
                id=f"mem_{culprit_id}_deflect",
                kind=EvidenceKind.HEARSAY,
                time_slot="20:45",
                subject_id=framed_id,
                room_id=murder_room,
                source_id=partial_witness_id,
                detail=(
                    f"You overheard {partial_w.name} whispering that someone in the {framed.signature_item} "
                    f"was near the {room_by_id[murder_room].name} at 20:30—useful to steer suspicion onto {framed.name}."
                ),
                confidence="medium",
                is_true=False,
            ),
        ]
    )

    # 2. Partial witness's memories (saw PARTIAL cue, assumed framed_innocent)
    private_memories[partial_witness_id].extend(
        [
            MemoryItem(
                id=f"mem_{partial_witness_id}_self",
                kind=EvidenceKind.DIRECT,
                time_slot="20:30",
                subject_id=partial_witness_id,
                room_id=partial_room,
                detail=f"You were in the {room_by_id[partial_room].name} at 20:30 when the hallway lights flickered.",
                confidence="high",
                is_true=True,
            ),
            MemoryItem(
                id=f"mem_{partial_witness_id}_partial",
                kind=EvidenceKind.PARTIAL,
                time_slot="20:30",
                subject_id=culprit_id,
                assumed_subject_id=framed_id,
                room_id=murder_room,
                detail=(
                    f"Through the dim doorway at 20:30, you saw a figure wearing the {framed.signature_item} "
                    f"slipping out of the {room_by_id[murder_room].name}. You did NOT see their face, "
                    f"but assumed it was {framed.name}."
                ),
                confidence="medium",
                contradicted_by=misid_breaker_id,
                is_true=True,  # sighting of the item is true; the assumption of identity is refutable
            ),
        ]
    )

    # 3. Hearsay witness's memories (did not see 20:30 murder, only heard partial_witness's claim)
    private_memories[hearsay_witness_id].extend(
        [
            MemoryItem(
                id=f"mem_{hearsay_witness_id}_self",
                kind=EvidenceKind.DIRECT,
                time_slot="20:30",
                subject_id=hearsay_witness_id,
                room_id=hearsay_room,
                detail=f"You were alone in the {room_by_id[hearsay_room].name} at 20:30 checking the storm shutters.",
                confidence="high",
                is_true=True,
            ),
            MemoryItem(
                id=f"mem_{hearsay_witness_id}_hearsay",
                kind=EvidenceKind.HEARSAY,
                time_slot="20:45",
                subject_id=framed_id,
                room_id=murder_room,
                source_id=partial_witness_id,
                detail=(
                    f"{partial_w.name} told you in the foyer at 20:45 that {framed.name} was spotted leaving "
                    f"the {room_by_id[murder_room].name} at 20:30. You did NOT witness this yourself."
                ),
                confidence="low",
                contradicted_by=misid_breaker_id,
                is_true=False,
            ),
            MemoryItem(
                id=f"mem_{hearsay_witness_id}_saw_partial",
                kind=EvidenceKind.DIRECT,
                time_slot="20:40",
                subject_id=partial_witness_id,
                room_id=partial_room,
                detail=f"At 20:40 you passed {partial_w.name} stepping out of the {room_by_id[partial_room].name} looking shaken.",
                confidence="high",
                is_true=True,
            ),
        ]
    )

    # 4. Framed innocent's memories (mutually corroborated with corroborator)
    private_memories[framed_id].extend(
        [
            MemoryItem(
                id=f"mem_{framed_id}_alibi",
                kind=EvidenceKind.DIRECT,
                time_slot="20:30",
                subject_id=corroborator_id,
                room_id=alibi_room,
                detail=(
                    f"You were in the {room_by_id[alibi_room].name} with {corrob.name} from 20:20 to 20:40 "
                    f"playing chess; you never went near the {room_by_id[murder_room].name}."
                ),
                confidence="high",
                is_true=True,
            ),
            MemoryItem(
                id=f"mem_{framed_id}_missing_item",
                kind=EvidenceKind.DIRECT,
                time_slot="20:15",
                subject_id=framed_id,
                room_id=borrow_room,
                detail=(
                    f"You left your {framed.signature_item} on a chair in the {room_by_id[borrow_room].name} "
                    f"around 20:10 and noticed it was missing when you returned after 20:45."
                ),
                confidence="high",
                is_true=True,
            ),
        ]
    )

    # 5. Corroborator's memories (clears framed_innocent + saw culprit earlier)
    private_memories[corroborator_id].extend(
        [
            MemoryItem(
                id=f"mem_{corroborator_id}_alibi",
                kind=EvidenceKind.DIRECT,
                time_slot="20:30",
                subject_id=framed_id,
                room_id=alibi_room,
                detail=(
                    f"You saw {framed.name} face-to-face in the {room_by_id[alibi_room].name} the entire time "
                    f"from 20:20 to 20:40 during your chess match."
                ),
                confidence="high",
                is_true=True,
            ),
            MemoryItem(
                id=f"mem_{corroborator_id}_earlier",
                kind=EvidenceKind.DIRECT,
                time_slot="20:15",
                subject_id=culprit_id,
                room_id=borrow_room,
                detail=(
                    f"At 20:15 you saw {culprit.name} lingering near the coat rack in the {room_by_id[borrow_room].name}."
                ),
                confidence="high",
                is_true=True,
            ),
        ]
    )

    case = Case(
        seed=seed,
        title=rng.choice(CASE_TITLES),
        victim=rng.choice(VICTIMS),
        culprit_id=culprit_id,
        framed_innocent_id=framed_id,
        partial_witness_id=partial_witness_id,
        hearsay_witness_id=hearsay_witness_id,
        corroborator_id=corroborator_id,
        murder_weapon=murder_weapon,
        murder_room=murder_room,
        murder_time=murder_time,
        fake_alibi_room=fake_alibi_room,
        rooms=rooms,
        suspects=suspects,
        timeline=timeline,
        clues=clues,
        private_memories=private_memories,
    )
    return case


def generate_case(seed: int = 42, max_attempts: int = 20) -> Case:
    """Generate a guaranteed-solvable procedural murder mystery for the given seed."""
    for offset in range(max_attempts):
        candidate = _build_candidate_case(seed + offset * 9973)
        ok, proof, issues = verify_case_solvability(candidate)
        if ok:
            candidate.solution_proof = proof
            return candidate
    raise RuntimeError(f"Failed to generate a solvable case from seed={seed}: {issues}")
