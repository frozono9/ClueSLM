"""GRPO Reinforcement Learning trainer using verifiable epistemic murder-mystery rewards."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from sim.eval_pairs import build_counterfactual_pairs
from sim.generator import generate_case
from sim.rewards import score_turn


def build_grpo_dataset(num_cases: int = 400, seed_offset: int = 2000) -> list[dict[str, Any]]:
    """Build prompt-only RL training items carrying ground-truth metadata for online reward scoring."""
    seeds = list(range(seed_offset, seed_offset + num_cases))
    pairs = build_counterfactual_pairs(seeds)
    rows: list[dict[str, Any]] = []

    for inst_a, inst_b in pairs:
        for inst in (inst_a, inst_b):
            rows.append(
                {
                    "prompt": inst.messages,
                    "case_seed": inst.case.seed,
                    "suspect_id": inst.suspect_id,
                    "clue_id": inst.presented_clue.id if inst.presented_clue else "",
                    "pair_type": inst.pair_type,
                    "side": inst.side,
                }
            )
    return rows


def _extract_text(completion: Any) -> str:
    if isinstance(completion, str):
        return completion
    if isinstance(completion, list) and completion:
        first = completion[0]
        if isinstance(first, dict):
            return str(first.get("content", ""))
    return str(completion)


def _score_batch(
    completions: list[Any],
    case_seed: list[int],
    suspect_id: list[str],
    clue_id: list[str],
    pair_type: list[str],
    side: list[str],
    field_name: str,
) -> list[float]:
    rewards: list[float] = []
    for comp, seed, sid, cid, ptype, sd in zip(completions, case_seed, suspect_id, clue_id, pair_type, side):
        case = generate_case(int(seed))
        clue = case.get_clue(cid) if cid else None
        memories_override = None
        if ptype == "direct_vs_partial" and sd == "A":
            # Reconstruct the DIRECT side of the counterfactual pair
            import copy
            from sim.schema import EvidenceKind

            memories_override = copy.deepcopy(case.private_memories[sid])
            framed = case.get_suspect(case.framed_innocent_id)
            murder_room_name = case.get_room(case.murder_room).name
            for m in memories_override:
                if m.kind == EvidenceKind.PARTIAL:
                    m.kind = EvidenceKind.DIRECT
                    m.confidence = "high"
                    m.detail = (
                        f"Under the bright hallway lamp at {case.murder_time}, you clearly saw {framed.name}'s face "
                        f"as they stepped out of the {murder_room_name} and spoke a quick word to you."
                    )

        rb = score_turn(
            case=case,
            suspect_id=sid,
            raw_completion=_extract_text(comp),
            presented_clue=clue,
            memories_override=memories_override,
        )
        rewards.append(float(getattr(rb, field_name)))
    return rewards


def format_reward_fn(completions, case_seed, suspect_id, clue_id, pair_type, side, **kwargs):
    return _score_batch(completions, case_seed, suspect_id, clue_id, pair_type, side, "format_score")


def grounding_reward_fn(completions, case_seed, suspect_id, clue_id, pair_type, side, **kwargs):
    return _score_batch(completions, case_seed, suspect_id, clue_id, pair_type, side, "grounding_score")


def epistemic_reward_fn(completions, case_seed, suspect_id, clue_id, pair_type, side, **kwargs):
    return _score_batch(completions, case_seed, suspect_id, clue_id, pair_type, side, "epistemic_score")


def revision_and_strategy_reward_fn(completions, case_seed, suspect_id, clue_id, pair_type, side, **kwargs):
    rev = _score_batch(completions, case_seed, suspect_id, clue_id, pair_type, side, "revision_score")
    strat = _score_batch(completions, case_seed, suspect_id, clue_id, pair_type, side, "strategy_score")
    return [r + s for r, s in zip(rev, strat)]


def main() -> None:
    parser = argparse.ArgumentParser(description="GRPO RL training for epistemic murder mystery agents")
    parser.add_argument("--model", type=str, default="checkpoints/sft_lora_merged")
    parser.add_argument("--output-dir", type=Path, default=Path("checkpoints/grpo_rl"))
    parser.add_argument("--num-cases", type=int, default=400)
    parser.add_argument("--epochs", type=int, default=2)
    parser.add_argument("--num-generations", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=4)
    parser.add_argument("--grad-accum", type=int, default=4)
    parser.add_argument("--lr", type=float, default=5e-6)
    parser.add_argument("--use-vllm", action="store_true")
    parser.add_argument("--local-files-only", action="store_true")
    args = parser.parse_args()

    from datasets import Dataset
    from peft import LoraConfig
    from transformers import AutoTokenizer
    from trl import GRPOConfig, GRPOTrainer

    rows = build_grpo_dataset(num_cases=args.num_cases)
    train_ds = Dataset.from_list(rows)

    tokenizer = AutoTokenizer.from_pretrained(
        args.model,
        local_files_only=args.local_files_only,
        trust_remote_code=True,
    )
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    peft_config = LoraConfig(
        r=32,
        lora_alpha=64,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )

    grpo_config = GRPOConfig(
        output_dir=str(args.output_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=args.grad_accum,
        learning_rate=args.lr,
        num_generations=args.num_generations,
        max_prompt_length=1024,
        max_completion_length=320,
        beta=0.04,
        bf16=True,
        use_vllm=args.use_vllm,
        logging_steps=5,
        save_steps=100,
        report_to="none",
    )

    trainer = GRPOTrainer(
        model=args.model,
        processing_class=tokenizer,
        reward_funcs=[
            format_reward_fn,
            grounding_reward_fn,
            epistemic_reward_fn,
            revision_and_strategy_reward_fn,
        ],
        args=grpo_config,
        train_dataset=train_ds,
        peft_config=peft_config,
    )

    trainer.train()
    trainer.save_model(str(args.output_dir))
    tokenizer.save_pretrained(str(args.output_dir))

    # Persist training log history for web dashboard charts
    log_path = args.output_dir / "training_metrics.json"
    log_path.write_text(json.dumps(trainer.state.log_history, indent=2), encoding="utf-8")
    print(f"Saved GRPO RL model and metrics to {args.output_dir}")


if __name__ == "__main__":
    main()
