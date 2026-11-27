"""Generate verified SFT warmup datasets from procedural murder mysteries."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from sim.eval_pairs import build_counterfactual_pairs
from sim.generator import generate_case
from sim.policies import EpistemicOraclePolicy
from sim.prompts import build_turn_prompt
from sim.rewards import score_turn


def build_split(seeds: list[int], min_reward: float = 0.70) -> list[dict]:
    oracle = EpistemicOraclePolicy()
    rows: list[dict] = []

    # 1. Counterfactual pairs (6 turns per seed)
    pairs = build_counterfactual_pairs(seeds)
    for inst_a, inst_b in pairs:
        for inst in (inst_a, inst_b):
            out = oracle.act(
                inst.case,
                inst.suspect_id,
                inst.question,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            completion = json.dumps(out.to_dict(), ensure_ascii=False)
            rb = score_turn(
                inst.case,
                inst.suspect_id,
                completion,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            if rb.total_reward >= min_reward:
                rows.append(
                    {
                        "seed": inst.case.seed,
                        "pair_type": inst.pair_type,
                        "suspect_id": inst.suspect_id,
                        "reward": rb.total_reward,
                        "messages": inst.messages + [{"role": "assistant", "content": completion}],
                    }
                )

    # 2. Hearsay attribution & corroborator turns (2 extra turns per seed)
    for seed in seeds:
        case = generate_case(seed)
        framed = case.get_suspect(case.framed_innocent_id)
        murder_room_name = case.get_room(case.murder_room).name
        extra_prompts = [
            (
                case.hearsay_witness_id,
                f"Did you personally see {framed.name} near the {murder_room_name} at {case.murder_time}?",
                None,
            ),
            (
                case.corroborator_id,
                f"Can you verify where {framed.name} was at {case.murder_time}?",
                None,
            ),
        ]
        for sid, q, clue in extra_prompts:
            msgs = build_turn_prompt(case, sid, q, presented_clue=clue)
            out = oracle.act(case, sid, q, presented_clue=clue)
            completion = json.dumps(out.to_dict(), ensure_ascii=False)
            rb = score_turn(case, sid, completion, presented_clue=clue)
            if rb.total_reward >= min_reward:
                rows.append(
                    {
                        "seed": seed,
                        "pair_type": "hearsay_and_alibi",
                        "suspect_id": sid,
                        "reward": rb.total_reward,
                        "messages": msgs + [{"role": "assistant", "content": completion}],
                    }
                )

    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate verified SFT JSONL splits")
    parser.add_argument("--out-dir", type=Path, default=Path("data/sft"))
    parser.add_argument("--train-cases", type=int, default=350)
    parser.add_argument("--val-cases", type=int, default=50)
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    train_rows = build_split(list(range(1, args.train_cases + 1)))
    val_rows = build_split(list(range(1001, 1001 + args.val_cases)))

    train_path = args.out_dir / "train.jsonl"
    val_path = args.out_dir / "val.jsonl"

    with train_path.open("w", encoding="utf-8") as f:
        for r in train_rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    with val_path.open("w", encoding="utf-8") as f:
        for r in val_rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    print(f"Wrote {len(train_rows)} verified train examples -> {train_path}")
    print(f"Wrote {len(val_rows)} verified val examples -> {val_path}")


if __name__ == "__main__":
    main()
