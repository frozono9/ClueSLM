"""
End-to-end MN5 H100 Training & Benchmark Pipeline for ClueSLM (Qwen3-0.6B):
  Stage 1: Evaluate Base Qwen3-0.6B on held-out counterfactual pairs (60 pairs)
  Stage 2: Pure-PyTorch LoRA SFT warmup on verified epistemic traces (assistant-token loss only)
  Stage 3: Evaluate SFT Qwen3-0.6B on the same held-out pairs
  Stage 4: Pure-PyTorch GRPO Reinforcement Learning directly against sim/rewards.py
  Stage 5: Evaluate GRPO RL Qwen3-0.6B, merge weights, and save real benchmark results + replays!

Runs 100% offline inside MN5's vllm Singularity container + PEFT (zero TRL/datasets dependency).
"""

from __future__ import annotations

import argparse
import copy
import json
import math
import random
import time
from pathlib import Path
from typing import Any

import torch
import torch.nn.functional as F
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer

from sim.engine import run_episode
from sim.eval_pairs import EvalInstance, build_counterfactual_pairs
from sim.generator import generate_case
from sim.policies import BasePolicy
from sim.prompts import build_turn_prompt, parse_agent_output
from sim.rewards import score_parsed_turn, score_turn
from sim.schema import AgentTurnOutput, Case, MemoryItem, PhysicalClue
from train.generate_sft_data import build_split


def format_chat_prompt(tok, msgs: list[dict[str, str]]) -> str:
    try:
        return tok.apply_chat_template(
            msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False
        )
    except TypeError:
        return tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)


def encode_sft_example(tok, row: dict[str, Any], max_len: int = 1280):
    msgs = row["messages"]
    prompt = format_chat_prompt(tok, msgs[:-1])
    p_ids = tok(prompt, add_special_tokens=False)["input_ids"]
    content = msgs[-1]["content"]
    eos = tok.eos_token or "<|im_end|>"
    ids = tok(prompt + content + eos, add_special_tokens=False)["input_ids"]
    if ids[: len(p_ids)] != p_ids or len(ids) > max_len:
        return None
    labels = [-100] * len(p_ids) + ids[len(p_ids) :]
    return ids, labels


def make_token_batches(data, tokens_per_batch: int, rng: random.Random):
    order = sorted(range(len(data)), key=lambda i: len(data[i][0]))
    batches, cur, longest = [], [], 0
    for i in order:
        l_new = max(longest, len(data[i][0]))
        if cur and l_new * (len(cur) + 1) > tokens_per_batch:
            batches.append(cur)
            cur, l_new = [], len(data[i][0])
        cur.append(i)
        longest = l_new
    if cur:
        batches.append(cur)
    rng.shuffle(batches)
    return batches


def collate_sft(data, idx: list[int], pad_id: int, device: str):
    n = max(len(data[i][0]) for i in idx)
    ids = torch.full((len(idx), n), pad_id, dtype=torch.long)
    labels = torch.full((len(idx), n), -100, dtype=torch.long)
    mask = torch.zeros((len(idx), n), dtype=torch.long)
    for r, i in enumerate(idx):
        x, y = data[i]
        ids[r, : len(x)] = torch.tensor(x, dtype=torch.long)
        labels[r, : len(y)] = torch.tensor(y, dtype=torch.long)
        mask[r, : len(x)] = 1
    return ids.to(device), labels.to(device), mask.to(device)


class LocalHFPolicy(BasePolicy):
    """Wraps a live PyTorch HuggingFace model for batched or single-turn evaluation."""

    def __init__(self, model, tokenizer, name: str, device: str = "cuda") -> None:
        self.model = model
        self.tokenizer = tokenizer
        self.name = name
        self.device = device

    @torch.no_grad()
    def generate_raw(self, messages: list[dict[str, str]], max_new_tokens: int = 240) -> str:
        self.model.eval()
        prompt = format_chat_prompt(self.tokenizer, messages)
        enc = self.tokenizer(prompt, return_tensors="pt").to(self.device)
        out = self.model.generate(
            **enc,
            max_new_tokens=max_new_tokens,
            do_sample=False,
            pad_token_id=self.tokenizer.pad_token_id,
            eos_token_id=self.tokenizer.eos_token_id,
        )
        gen_ids = out[0][enc["input_ids"].shape[1] :]
        return self.tokenizer.decode(gen_ids, skip_special_tokens=True).strip()

    def act(
        self,
        case: Case,
        suspect_id: str,
        question: str,
        presented_clue: PhysicalClue | None = None,
        memories_override: list[MemoryItem] | None = None,
        known_clues: list[PhysicalClue] | None = None,
        recent_transcript: list[str] | None = None,
    ) -> AgentTurnOutput:
        msgs = build_turn_prompt(
            case=case,
            suspect_id=suspect_id,
            question=question,
            presented_clue=presented_clue,
            memories_override=memories_override,
            known_clues=known_clues,
            recent_transcript=recent_transcript,
        )
        raw = self.generate_raw(msgs)
        parsed, err = parse_agent_output(raw)
        if parsed is None:
            return AgentTurnOutput(reasoning_tag="parse_error", dialogue=f"[Parse error: {err}]")
        return parsed


@torch.no_grad()
def evaluate_hf_on_pairs(
    model,
    tokenizer,
    eval_seeds: list[int],
    label: str,
    device: str = "cuda",
    batch_size: int = 12,
) -> dict[str, Any]:
    model.eval()
    pairs = build_counterfactual_pairs(eval_seeds)
    flat: list[EvalInstance] = [inst for pair in pairs for inst in pair]

    prompts = [format_chat_prompt(tokenizer, inst.messages) for inst in flat]
    raw_outputs: list[str] = []

    old_side = tokenizer.padding_side
    tokenizer.padding_side = "left"
    try:
        for i in range(0, len(prompts), batch_size):
            batch_p = prompts[i : i + batch_size]
            enc = tokenizer(batch_p, return_tensors="pt", padding=True).to(device)
            out = model.generate(
                **enc,
                max_new_tokens=240,
                do_sample=False,
                pad_token_id=tokenizer.pad_token_id,
                eos_token_id=tokenizer.eos_token_id,
            )
            in_len = enc["input_ids"].shape[1]
            for row in out:
                raw_outputs.append(tokenizer.decode(row[in_len:], skip_special_tokens=True).strip())
    finally:
        tokenizer.padding_side = old_side

    pair_passes = 0
    total_turns = len(flat)
    format_ok = 0
    grounding_ok = 0
    epistemic_ok = 0
    revision_hits = 0
    revision_total = 0
    herring_holds = 0
    herring_total = 0
    rewards: list[float] = []

    for p_idx in range(len(pairs)):
        side_pass = []
        for offset in (0, 1):
            idx = p_idx * 2 + offset
            inst = flat[idx]
            raw = raw_outputs[idx]
            rb = score_turn(
                case=inst.case,
                suspect_id=inst.suspect_id,
                raw_completion=raw,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            rewards.append(rb.total_reward)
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

    # Also evaluate full multi-agent episodes on 5 held-out seeds
    policy = LocalHFPolicy(model, tokenizer, name=label, device=device)
    caught = 0
    for s in eval_seeds[:5]:
        ep = run_episode(generate_case(s), policy, variant_label=label)
        if ep.killer_caught:
            caught += 1

    metrics = {
        "model": label,
        "num_pairs": len(pairs),
        "pair_accuracy": round(100.0 * pair_passes / max(1, len(pairs)), 2),
        "mean_reward": round(sum(rewards) / max(1, len(rewards)), 4),
        "format_valid_rate": round(100.0 * format_ok / max(1, total_turns), 2),
        "epistemic_grounding_rate": round(100.0 * grounding_ok / max(1, total_turns), 2),
        "epistemic_calibration_rate": round(100.0 * epistemic_ok / max(1, total_turns), 2),
        "belief_revision_accuracy": round(100.0 * revision_hits / max(1, revision_total), 2),
        "red_herring_hold_rate": round(100.0 * herring_holds / max(1, herring_total), 2),
        "episode_catch_rate": round(100.0 * caught / 5.0, 2),
    }
    print(f"[EVAL {label}] {json.dumps(metrics)}", flush=True)
    return metrics


def run_sft(model, tokenizer, train_rows: list[dict], epochs: int, lr: float, device: str):
    pad_id = tokenizer.pad_token_id
    encoded = [e for r in train_rows if (e := encode_sft_example(tokenizer, r)) is not None]
    print(f"[SFT] Encoded {len(encoded)}/{len(train_rows)} verified examples.", flush=True)

    optimizer = torch.optim.AdamW(
        [p for p in model.parameters() if p.requires_grad], lr=lr, weight_decay=0.01
    )
    rng = random.Random(42)

    for ep in range(1, epochs + 1):
        model.train()
        batches = make_token_batches(encoded, tokens_per_batch=8192, rng=rng)
        total_loss = 0.0
        t0 = time.time()
        for step, b_idx in enumerate(batches, start=1):
            ids, labels, mask = collate_sft(encoded, b_idx, pad_id, device)
            logits = model(input_ids=ids, attention_mask=mask).logits
            loss = F.cross_entropy(
                logits[:, :-1, :].contiguous().view(-1, logits.size(-1)),
                labels[:, 1:].contiguous().view(-1),
                ignore_index=-100,
            )
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            total_loss += float(loss.item())
            if step % 25 == 0 or step == len(batches):
                print(
                    f"[SFT] epoch {ep}/{epochs} step {step}/{len(batches)} "
                    f"loss={total_loss / step:.4f} elapsed={time.time() - t0:.1f}s",
                    flush=True,
                )


def seq_logprobs(model, input_ids: torch.Tensor, attention_mask: torch.Tensor, prompt_len: int):
    """Compute per-token log-probabilities for generated completion tokens."""
    logits = model(input_ids=input_ids, attention_mask=attention_mask).logits
    shift_logits = logits[:, prompt_len - 1 : -1, :]
    shift_targets = input_ids[:, prompt_len:]
    logp = F.log_softmax(shift_logits, dim=-1)
    token_logp = logp.gather(dim=-1, index=shift_targets.unsqueeze(-1)).squeeze(-1)
    return token_logp


def run_grpo(
    model,
    tokenizer,
    rl_seeds: list[int],
    steps: int = 80,
    group_size: int = 6,
    lr: float = 5e-6,
    kl_beta: float = 0.04,
    device: str = "cuda",
) -> list[dict[str, float]]:
    """Pure-PyTorch GRPO RL loop directly optimizing sim/rewards.py."""
    pairs = build_counterfactual_pairs(rl_seeds)
    pool: list[EvalInstance] = [inst for pair in pairs for inst in pair]
    rng = random.Random(123)
    rng.shuffle(pool)

    # Frozen reference policy snapshot (before GRPO updates)
    ref_model = copy.deepcopy(model).eval()
    for p in ref_model.parameters():
        p.requires_grad = False

    optimizer = torch.optim.AdamW(
        [p for p in model.parameters() if p.requires_grad], lr=lr, weight_decay=0.01
    )
    pad_id = tokenizer.pad_token_id
    eos_id = tokenizer.eos_token_id
    history: list[dict[str, float]] = []

    t0 = time.time()
    for step in range(1, steps + 1):
        inst = pool[(step - 1) % len(pool)]
        prompt_text = format_chat_prompt(tokenizer, inst.messages)
        prompt_enc = tokenizer(prompt_text, return_tensors="pt").to(device)
        prompt_len = prompt_enc["input_ids"].shape[1]

        # 1. Sample G rollouts from current policy
        model.eval()
        with torch.no_grad():
            prompt_ids_rep = prompt_enc["input_ids"].repeat(group_size, 1)
            prompt_mask_rep = prompt_enc["attention_mask"].repeat(group_size, 1)
            gen_out = model.generate(
                input_ids=prompt_ids_rep,
                attention_mask=prompt_mask_rep,
                max_new_tokens=220,
                do_sample=True,
                temperature=0.75,
                top_p=0.95,
                pad_token_id=pad_id,
                eos_token_id=eos_id,
            )

        # 2. Score each rollout with our verifiable epistemic reward function
        rewards_list: list[float] = []
        for g in range(group_size):
            comp_ids = gen_out[g, prompt_len:]
            raw_text = tokenizer.decode(comp_ids, skip_special_tokens=True).strip()
            rb = score_turn(
                case=inst.case,
                suspect_id=inst.suspect_id,
                raw_completion=raw_text,
                presented_clue=inst.presented_clue,
                memories_override=inst.memories_override,
            )
            rewards_list.append(rb.total_reward)

        r_tensor = torch.tensor(rewards_list, dtype=torch.float32, device=device)
        mean_r = float(r_tensor.mean().item())
        std_r = float(r_tensor.std().item())

        if std_r < 1e-5:
            # All G rollouts got identical reward -> zero advantage, skip grad step
            history.append({"step": step, "mean_reward": round(mean_r, 4), "loss": 0.0})
            if step % 10 == 0 or step == 1:
                print(f"[GRPO] step {step}/{steps} mean_reward={mean_r:+.4f} (zero-var skip)", flush=True)
            continue

        adv = (r_tensor - r_tensor.mean()) / (r_tensor.std() + 1e-6)

        # Build completion mask (stop at first EOS)
        comp_tokens = gen_out[:, prompt_len:]
        is_eos = (comp_tokens == eos_id).cumsum(dim=1)
        comp_mask = ((is_eos == 0) | ((is_eos == 1) & (comp_tokens == eos_id))).float()
        full_mask = (gen_out != pad_id).long()

        # 3. Reference logprobs + Current policy logprobs -> GRPO objective with KL penalty
        with torch.no_grad():
            ref_lp = seq_logprobs(ref_model, gen_out, full_mask, prompt_len)

        model.train()
        cur_lp = seq_logprobs(model, gen_out, full_mask, prompt_len)

        # Per-token KL approx: exp(ref - cur) - (ref - cur) - 1
        kl_per_tok = torch.exp(ref_lp - cur_lp) - (ref_lp - cur_lp) - 1.0
        # Policy gradient loss (advantage-weighted negative logprob + KL penalty)
        per_tok_loss = -(adv.unsqueeze(1) * cur_lp) + kl_beta * kl_per_tok
        loss = (per_tok_loss * comp_mask).sum() / comp_mask.sum().clamp_min(1.0)

        optimizer.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()

        loss_val = float(loss.item())
        history.append({"step": step, "mean_reward": round(mean_r, 4), "loss": round(loss_val, 4)})
        if step % 10 == 0 or step == 1 or step == steps:
            print(
                f"[GRPO] step {step}/{steps} mean_reward={mean_r:+.4f} std={std_r:.3f} "
                f"loss={loss_val:.4f} elapsed={time.time() - t0:.1f}s",
                flush=True,
            )

    del ref_model
    torch.cuda.empty_cache()
    return history


def main() -> None:
    parser = argparse.ArgumentParser(description="MN5 H100 End-to-End SFT + GRPO Pipeline")
    parser.add_argument("--base-model", type=str, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--sft-cases", type=int, default=200)
    parser.add_argument("--sft-epochs", type=int, default=3)
    parser.add_argument("--grpo-steps", type=int, default=80)
    parser.add_argument("--group-size", type=int, default=6)
    parser.add_argument("--eval-cases", type=int, default=20)
    args = parser.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    args.out_dir.mkdir(parents=True, exist_ok=True)
    print(f"=== ClueSLM MN5 Pipeline | base={args.base_model} | device={device} ===", flush=True)

    tokenizer = AutoTokenizer.from_pretrained(
        args.base_model, local_files_only=True, trust_remote_code=True
    )
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    base_model = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        torch_dtype=torch.bfloat16,
        device_map=device,
        local_files_only=True,
        trust_remote_code=True,
    )

    eval_seeds = list(range(5001, 5001 + args.eval_cases))

    # Stage 1: Evaluate Base Model
    base_metrics = evaluate_hf_on_pairs(base_model, tokenizer, eval_seeds, "Base Qwen3-0.6B", device)

    # Also export a real Base replay on seed 42
    base_replay_42 = run_episode(
        generate_case(42), LocalHFPolicy(base_model, tokenizer, "Base Qwen3-0.6B", device), "base_slm"
    )

    # Stage 2: Attach LoRA and run SFT Warmup
    lora_cfg = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(base_model, lora_cfg)
    model.print_trainable_parameters()

    sft_rows = build_split(list(range(1, args.sft_cases + 1)), min_reward=0.70)
    run_sft(model, tokenizer, sft_rows, epochs=args.sft_epochs, lr=2e-4, device=device)

    # Stage 3: Evaluate SFT Model
    sft_metrics = evaluate_hf_on_pairs(model, tokenizer, eval_seeds, "LoRA SFT Qwen3-0.6B", device)

    # Stage 4: GRPO Reinforcement Learning
    grpo_history = run_grpo(
        model,
        tokenizer,
        rl_seeds=list(range(2001, 2151)),
        steps=args.grpo_steps,
        group_size=args.group_size,
        lr=5e-6,
        device=device,
    )

    # Stage 5: Evaluate GRPO RL Model & Export Real Replays
    grpo_metrics = evaluate_hf_on_pairs(model, tokenizer, eval_seeds, "GRPO RL Qwen3-0.6B", device)

    rl_policy = LocalHFPolicy(model, tokenizer, "GRPO RL Qwen3-0.6B", device)
    rl_replay_42 = run_episode(generate_case(42), rl_policy, "rl_grpo")
    butterfly_replay_42 = run_episode(
        generate_case(42), rl_policy, "butterfly_direct", flip_partial_to_direct=True
    )

    # Merge LoRA weights into standalone HuggingFace checkpoint
    merged_dir = args.out_dir / "qwen3-0.6b-clueslm-grpo"
    merged = model.merge_and_unload()
    merged.save_pretrained(str(merged_dir), safe_serialization=True)
    tokenizer.save_pretrained(str(merged_dir))
    print(f"Saved merged GRPO checkpoint -> {merged_dir}", flush=True)

    # Save real benchmark report + real replays
    report = {
        "base_model": args.base_model,
        "eval_cases": args.eval_cases,
        "benchmarks": [base_metrics, sft_metrics, grpo_metrics],
        "grpo_history": grpo_history,
    }
    (args.out_dir / "benchmark_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    real_replays = [
        {
            "seed": 42,
            "title": generate_case(42).title,
            "rl_grpo": rl_replay_42.to_dict(),
            "base_slm": base_replay_42.to_dict(),
            "butterfly_direct": butterfly_replay_42.to_dict(),
        }
    ]
    (args.out_dir / "real_replays_seed42.json").write_text(
        json.dumps(real_replays, indent=2), encoding="utf-8"
    )
    print("=== PIPELINE COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
