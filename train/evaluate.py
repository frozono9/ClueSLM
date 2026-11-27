"""Head-to-head benchmark suite: Counterfactual Pair Accuracy + Multi-Agent Episodes."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from sim.engine import run_episode
from sim.eval_pairs import build_counterfactual_pairs
from sim.generator import generate_case
from sim.policies import BasePolicy, EpistemicOraclePolicy, OpenAICompatiblePolicy, WeakBaseSLMPolicy
from sim.rewards import score_parsed_turn


def evaluate_policy(policy: BasePolicy, eval_seeds: list[int]) -> dict[str, Any]:
    pairs = build_counterfactual_pairs(eval_seeds)

    pair_passes = 0
    total_turns = 0
    format_ok = 0
    grounding_ok = 0
    epistemic_ok = 0
    revision_hits = 0
    revision_total = 0
    herring_holds = 0
    herring_total = 0
    rewards: list[float] = []

    for inst_a, inst_b in pairs:
        side_pass = []
        for inst in (inst_a, inst_b):
            out = policy.act(
                inst.case,
                inst.suspect_id,
                inst.question,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            rb = score_parsed_turn(
                inst.case,
                inst.suspect_id,
                out,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            rewards.append(rb.total_reward)
            total_turns += 1
            if rb.format_score > 0:
                format_ok += 1
            if rb.grounding_score > 0:
                grounding_ok += 1
            if rb.epistemic_score > 0:
                epistemic_ok += 1
            if inst.pair_type == "contradict_vs_red_herring":
                if inst.side == "A":
                    revision_total += 1
                    if rb.revision_score > 0:
                        revision_hits += 1
                else:
                    herring_total += 1
                    if rb.revision_score > 0:
                        herring_holds += 1

            side_pass.append(rb.total_reward >= 0.65)

        if all(side_pass):
            pair_passes += 1

    # Full multi-agent episode eval
    episodes_caught = 0
    for seed in eval_seeds[:10]:
        ep = run_episode(generate_case(seed), policy)
        if ep.killer_caught:
            episodes_caught += 1

    return {
        "policy": policy.name,
        "num_pairs": len(pairs),
        "pair_accuracy": round(pair_passes / max(1, len(pairs)), 4),
        "mean_reward": round(sum(rewards) / max(1, len(rewards)), 4),
        "format_valid_rate": round(format_ok / max(1, total_turns), 4),
        "epistemic_grounding_rate": round(grounding_ok / max(1, total_turns), 4),
        "epistemic_calibration_rate": round(epistemic_ok / max(1, total_turns), 4),
        "belief_revision_accuracy": round(revision_hits / max(1, revision_total), 4),
        "red_herring_hold_rate": round(herring_holds / max(1, herring_total), 4),
        "episode_catch_rate": round(episodes_caught / max(1, min(10, len(eval_seeds))), 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate policies on held-out counterfactual pairs")
    parser.add_argument("--policy", choices=["oracle", "weak_base", "openai"], default="oracle")
    parser.add_argument("--model", type=str, default="Qwen/Qwen2.5-1.5B-Instruct")
    parser.add_argument("--base-url", type=str, default="http://localhost:8000/v1")
    parser.add_argument("--num-cases", type=int, default=30)
    parser.add_argument("--out", type=Path, default=Path("outputs/eval_results.json"))
    args = parser.parse_args()

    seeds = list(range(5001, 5001 + args.num_cases))
    if args.policy == "oracle":
        policy: BasePolicy = EpistemicOraclePolicy()
    elif args.policy == "weak_base":
        policy = WeakBaseSLMPolicy(seed=42)
    else:
        policy = OpenAICompatiblePolicy(model=args.model, base_url=args.base_url)

    res = evaluate_policy(policy, seeds)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(res, indent=2), encoding="utf-8")
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
