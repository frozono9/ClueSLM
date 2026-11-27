import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import report from "../data/benchmark_report.json";

type Bench = (typeof report.benchmarks)[number];
const base = report.benchmarks.find((b) => /base/i.test(b.model)) as Bench;
const tuned = report.benchmarks.find((b) => /grpo/i.test(b.model)) as Bench;

const METRICS: { key: keyof Bench; label: string; what: string }[] = [
  { key: "belief_revision_accuracy", label: "Changes its mind on proof", what: "Retracts a memory when shown evidence that contradicts it." },
  { key: "pair_accuracy", label: "Counterfactual pairs", what: "Same story, one fact flipped — does the answer flip with it?" },
  { key: "epistemic_calibration_rate", label: "Knows what it didn't see", what: "Qualifies partial sightings and attributes hearsay." },
  { key: "episode_catch_rate", label: "Full games: killer caught", what: "Five suspects play a whole episode and vote." },
];

const BASE_COLOR = "#8a7f70";
const TUNED_COLOR = "#d9ab5b";

export function Lab({ onBack }: { onBack: () => void }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="stage">
      <div className="scroll pt-safe flex-1 px-5 pb-10">
        <button onClick={onBack} className="btn btn-cream flex h-10 items-center pr-3 pl-1.5 text-[15px]">
          <ChevronLeft className="h-5 w-5" strokeWidth={3} /> Home
        </button>
        <p className="eyebrow mt-2">Under the hood</p>
        <h1 className="display mt-1 text-[34px] leading-tight font-semibold">A small mind that knows what it didn't see</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-dim">
          Each guest is played by <b className="text-paper">Qwen3-0.6B</b> — a 600M-parameter model — fine-tuned with LoRA and then GRPO
          reinforcement learning on procedurally generated mysteries, using an H100 on the MareNostrum 5 supercomputer.
        </p>
        <p className="mt-3 text-[15px] leading-relaxed text-dim">
          The reward doesn't care who wins. It pays for honest epistemics: citing only real memories, saying “I didn't see their face”, and
          retracting when the evidence says so.
        </p>

        <div className="card mt-7 p-5">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-semibold">Held-out evaluation</p>
            <div className="flex gap-3 text-[11px] text-dim">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: BASE_COLOR }} /> Base
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: TUNED_COLOR }} /> Fine-tuned
              </span>
            </div>
          </div>
          <p className="mt-1 text-[12px] text-faint">
            {base.num_pairs} unseen counterfactual pairs · {report.eval_cases} unseen cases
          </p>
          <div className="mt-5 flex flex-col gap-6">
            {METRICS.map((m) => {
              const b = Number(base[m.key]);
              const t = Number(tuned[m.key]);
              return (
                <button key={m.key} className="text-left" onClick={() => setHover(hover === m.key ? null : m.key)}>
                  <p className="text-[14px] font-semibold">{m.label}</p>
                  <p className="text-[12px] leading-snug text-faint">{m.what}</p>
                  {[
                    ["Base", b, BASE_COLOR],
                    ["Fine-tuned", t, TUNED_COLOR],
                  ].map(([l, v, col]) => (
                    <div key={l as string} className="mt-2 flex items-center gap-3">
                      <div className="h-2.5 flex-1 rounded-full bg-line">
                        <div
                          className="h-full rounded-r-[4px] rounded-l-full transition-[width] duration-700"
                          style={{ width: `${Math.max(1.5, v as number)}%`, background: col as string }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono text-[12px] text-paper tabular-nums">{(v as number).toFixed(0)}%</span>
                    </div>
                  ))}
                  {hover === m.key && (
                    <p className="fade mt-2 text-[12px] text-dim">
                      {base.model}: {b.toFixed(1)}% · {tuned.model}: {t.toFixed(1)}%
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card mt-4 p-5">
          <p className="text-[15px] font-semibold">The honest footnote</p>
          <p className="mt-2 text-[14px] leading-relaxed text-dim">
            The untrained model formats JSON perfectly but <b className="text-paper">never</b> retracts a mistaken sighting, even with
            proof in hand. A short LoRA fine-tune fixes that completely — so completely that GRPO had little left to improve on single
            turns. Whole-game play is still the hard part: the killer was caught in 60% of full episodes, up from 40%.
          </p>
        </div>

        <p className="mt-6 text-center text-[12px] leading-relaxed text-faint">
          In the game, suspects run on a fast built-in engine that follows the same rules. You can switch them to an on-device LLM from the
          in-game menu if your phone supports WebGPU.
        </p>
      </div>
    </div>
  );
}
