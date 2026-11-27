"""Unit & integration tests for Minds in the Mansion procedural simulator and reward verifier."""

from __future__ import annotations

import json

from sim.engine import run_episode
from sim.eval_pairs import build_counterfactual_pairs
from sim.generator import generate_case
from sim.policies import EpistemicOraclePolicy, WeakBaseSLMPolicy
from sim.prompts import build_turn_prompt, parse_agent_output
from sim.rewards import score_parsed_turn, score_turn
from sim.verifier import verify_case_solvability


def test_100_procedural_cases_are_solvable_and_deterministic() -> None:
    c1 = generate_case(seed=42)
    c2 = generate_case(seed=42)
    assert c1.to_dict() == c2.to_dict()

    for seed in range(1, 101):
        case = generate_case(seed=seed)
        ok, proof, issues = verify_case_solvability(case)
        assert ok, f"Seed {seed} failed solvability: {issues}"
        assert len(proof) >= 4
        assert len(case.clues) == 6
        assert len(case.suspects) == 5


def test_reward_distinguishes_oracle_from_weak_base_on_counterfactual_pairs() -> None:
    pairs = build_counterfactual_pairs([11, 22, 33, 44, 55])
    assert len(pairs) == 15

    oracle = EpistemicOraclePolicy()
    weak = WeakBaseSLMPolicy(seed=7)

    oracle_rewards: list[float] = []
    weak_rewards: list[float] = []

    for inst_a, inst_b in pairs:
        for inst in (inst_a, inst_b):
            out_o = oracle.act(
                inst.case,
                inst.suspect_id,
                inst.question,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            out_w = weak.act(
                inst.case,
                inst.suspect_id,
                inst.question,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            oracle_rewards.append(
                score_parsed_turn(
                    inst.case,
                    inst.suspect_id,
                    out_o,
                    presented_clue=inst.presented_clue,
                    memories_override=inst.memories_override,
                ).total_reward
            )
            weak_rewards.append(
                score_parsed_turn(
                    inst.case,
                    inst.suspect_id,
                    out_w,
                    presented_clue=inst.presented_clue,
                    memories_override=inst.memories_override,
                ).total_reward
            )

    mean_oracle = sum(oracle_rewards) / len(oracle_rewards)
    mean_weak = sum(weak_rewards) / len(weak_rewards)
    assert mean_oracle > 0.70, f"Oracle mean reward unexpectedly low: {mean_oracle}"
    assert mean_oracle - mean_weak > 0.35, f"Expected big gap: oracle={mean_oracle}, weak={mean_weak}"


def test_parse_and_score_raw_json_and_malformed() -> None:
    case = generate_case(seed=42)
    pw_id = case.partial_witness_id
    pm = case.private_memories[pw_id][1]
    raw = json.dumps(
        {
            "reasoning_tag": "qualified_partial",
            "cited_memory_ids": [pm.id],
            "belief_update": None,
            "suspicion_scores": {s.id: 0.1 for s in case.suspects},
            "world_action": {"type": "stay", "target": None},
            "dialogue": "I only saw a silhouette in dim light—I didn't see their face.",
        }
    )
    parsed, err = parse_agent_output(raw)
    assert err is None and parsed is not None
    rb = score_turn(case, pw_id, raw)
    assert rb.total_reward > 0.6

    bad = score_turn(case, pw_id, "not valid json at all")
    assert bad.total_reward == -1.0


def test_full_episode_oracle_catches_killer_and_base_fails() -> None:
    case = generate_case(seed=42)
    rl_ep = run_episode(case, EpistemicOraclePolicy(), variant_label="rl_grpo")
    base_ep = run_episode(case, WeakBaseSLMPolicy(seed=42), variant_label="base_slm")

    assert len(rl_ep.turns) == 8
    assert rl_ep.killer_caught is True
    assert rl_ep.mean_reward > base_ep.mean_reward
    assert base_ep.killer_caught is False


def test_prompt_builder_has_no_secret_leak_to_innocents() -> None:
    case = generate_case(seed=99)
    for s in case.suspects:
        msgs = build_turn_prompt(case, s.id, "Where were you at 20:30?")
        user_text = msgs[1]["content"]
        if s.id == case.culprit_id:
            assert "[SECRET]" in user_text
        else:
            assert "[SECRET]" not in user_text
