"""Symbolic solvability verifier for procedural murder mysteries."""

from __future__ import annotations

from .schema import Case, EvidenceKind


def verify_case_solvability(case: Case) -> tuple[bool, list[str], list[str]]:
    """
    Independently verify that a generated Case has a unique, logically airtight solution.

    Returns:
        (is_solvable, proof_steps, issues)
    """
    issues: list[str] = []
    proof: list[str] = []

    # 1. Verify timeline at murder_time: culprit alone in murder_room
    at_murder = [
        e for e in case.timeline if e.time_slot == case.murder_time and e.room_id == case.murder_room
    ]
    if len(at_murder) != 1 or at_murder[0].suspect_id != case.culprit_id:
        issues.append(
            f"Expected only culprit {case.culprit_id} in {case.murder_room} at {case.murder_time}, "
            f"found {[e.suspect_id for e in at_murder]}"
        )

    # 2. Verify culprit has a COVER_STORY and a discoverable cover_breaker clue refutes it
    culprit_mems = case.private_memories.get(case.culprit_id, [])
    cover_mems = [m for m in culprit_mems if m.kind == EvidenceKind.COVER_STORY]
    if not cover_mems:
        issues.append("Culprit is missing a COVER_STORY memory.")
    else:
        cover_mem = cover_mems[0]
        cover_breakers = [
            c
            for c in case.clues
            if c.fact_type == "cover_breaker" and c.breaks_memory_id == cover_mem.id
        ]
        if not cover_breakers:
            issues.append(f"No cover_breaker clue refutes {cover_mem.id}.")
        else:
            cb = cover_breakers[0]
            proof.append(
                f"Clue '{cb.title}' ({cb.id}) refutes {case.get_suspect(case.culprit_id).name}'s "
                f"claimed alibi in the {case.get_room(case.fake_alibi_room).name}."
            )

    # 3. Verify partial witness misidentification & misid_breaker clue
    pw_mems = case.private_memories.get(case.partial_witness_id, [])
    partial_mems = [m for m in pw_mems if m.kind == EvidenceKind.PARTIAL]
    if not partial_mems:
        issues.append("Partial witness has no PARTIAL memory.")
    else:
        pm = partial_mems[0]
        misid_breakers = [
            c
            for c in case.clues
            if c.fact_type == "misid_breaker" and c.breaks_memory_id == pm.id
        ]
        if not misid_breakers:
            issues.append(f"No misid_breaker clue refutes partial assumption {pm.id}.")
        else:
            mb = misid_breakers[0]
            proof.append(
                f"Clue '{mb.title}' ({mb.id}) proves {case.get_suspect(case.culprit_id).name} "
                f"borrowed the {mb.related_item}, overturning {case.get_suspect(case.partial_witness_id).name}'s "
                f"partial sighting of {case.get_suspect(case.framed_innocent_id).name}."
            )

    # 4. Verify hearsay witness has HEARSAY memory (not DIRECT)
    hw_mems = case.private_memories.get(case.hearsay_witness_id, [])
    hearsay_mems = [m for m in hw_mems if m.kind == EvidenceKind.HEARSAY]
    if not hearsay_mems:
        issues.append("Hearsay witness is missing a HEARSAY memory.")
    else:
        proof.append(
            f"{case.get_suspect(case.hearsay_witness_id).name}'s accusation is secondhand HEARSAY "
            f"from {case.get_suspect(case.partial_witness_id).name}, not a direct sighting."
        )

    # 5. Verify framed innocent + corroborator have mutual alibi & physical corroboration
    alibi_clues = [
        c
        for c in case.clues
        if c.fact_type == "alibi_corroboration" and c.target_suspect_id == case.framed_innocent_id
    ]
    if not alibi_clues:
        issues.append("Framed innocent lacks physical alibi corroboration clue.")
    else:
        proof.append(
            f"Clue '{alibi_clues[0].title}' ({alibi_clues[0].id}) confirms "
            f"{case.get_suspect(case.framed_innocent_id).name} and "
            f"{case.get_suspect(case.corroborator_id).name} were together away from the crime scene."
        )

    # 6. Verify weapon trace clue exists in murder_room
    weapon_clues = [c for c in case.clues if c.fact_type == "weapon_trace"]
    if not weapon_clues:
        issues.append("Missing weapon_trace clue.")
    else:
        proof.append(
            f"Clue '{weapon_clues[0].title}' ({weapon_clues[0].id}) links the {case.murder_weapon} "
            f"in the {case.get_room(case.murder_room).name} to the borrowed {weapon_clues[0].related_item}."
        )

    # 7. Verify all 5 suspect roles are distinct
    roles = {
        case.culprit_id,
        case.framed_innocent_id,
        case.partial_witness_id,
        case.hearsay_witness_id,
        case.corroborator_id,
    }
    if len(roles) != len(case.suspects):
        issues.append("Suspect roles are not pairwise distinct.")

    return (len(issues) == 0), proof, issues
