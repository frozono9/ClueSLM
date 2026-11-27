"""Interactive CLI to inspect procedural cases, run AI-vs-AI arenas, or export web replays."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .engine import run_episode
from .generator import generate_case
from .policies import EpistemicOraclePolicy, WeakBaseSLMPolicy


def main() -> None:
    parser = argparse.ArgumentParser(description="Minds in the Mansion — Simulator CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_case = sub.add_parser("inspect", help="Generate and print a verified procedural mystery")
    p_case.add_argument("--seed", type=int, default=42)

    p_sim = sub.add_parser("simulate", help="Run an AI-vs-AI episode and compare Base vs. Oracle/RL")
    p_sim.add_argument("--seed", type=int, default=42)

    p_export = sub.add_parser("export-replays", help="Export showcase replay JSON bundle for the web app")
    p_export.add_argument("--out", type=Path, default=Path("web/src/data/replays.json"))
    p_export.add_argument("--seeds", type=int, nargs="+", default=[42, 108, 307])

    args = parser.parse_args()

    if args.cmd == "inspect":
        case = generate_case(args.seed)
        print(f"=== {case.title} (seed={case.seed}) ===")
        print(f"Victim: {case.victim}")
        print(
            f"Ground Truth: {case.get_suspect(case.culprit_id).name} with {case.murder_weapon} "
            f"in {case.get_room(case.murder_room).name} at {case.murder_time}"
        )
        print("\nLogical Proof:")
        for step in case.solution_proof:
            print(f"  • {step}")
        print("\nPhysical Clues:")
        for c in case.clues:
            print(f"  [{c.fact_type}] {c.title} ({case.get_room(c.room_id).name}): {c.description}")

    elif args.cmd == "simulate":
        case = generate_case(args.seed)
        base_ep = run_episode(case, WeakBaseSLMPolicy(seed=args.seed), variant_label="base_slm")
        rl_ep = run_episode(case, EpistemicOraclePolicy(), variant_label="rl_grpo")
        flip_ep = run_episode(
            case,
            EpistemicOraclePolicy(),
            variant_label="butterfly_direct",
            flip_partial_to_direct=True,
        )
        for label, ep in [("Base 1.5B", base_ep), ("RL GRPO 1.5B", rl_ep), ("Butterfly (Flipped Direct)", flip_ep)]:
            print(
                f"[{label:26s}] accused={ep.accused_id:7s} "
                f"(true={case.culprit_id:7s}) caught={str(ep.killer_caught):5s} mean_reward={ep.mean_reward:+.3f}"
            )

    elif args.cmd == "export-replays":
        bundle = []
        for seed in args.seeds:
            case = generate_case(seed)
            rl_ep = run_episode(case, EpistemicOraclePolicy(), variant_label="rl_grpo")
            base_ep = run_episode(case, WeakBaseSLMPolicy(seed=seed), variant_label="base_slm")
            butterfly_ep = run_episode(
                case,
                EpistemicOraclePolicy(),
                variant_label="butterfly_direct",
                flip_partial_to_direct=True,
            )
            bundle.append(
                {
                    "seed": seed,
                    "title": case.title,
                    "rl_grpo": rl_ep.to_dict(),
                    "base_slm": base_ep.to_dict(),
                    "butterfly_direct": butterfly_ep.to_dict(),
                }
            )
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
        print(f"Exported {len(bundle)} showcase case bundles to {args.out}")


if __name__ == "__main__":
    main()
