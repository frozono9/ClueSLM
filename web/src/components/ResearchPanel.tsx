import React from "react";
import { Award, Cpu, Flame, GitBranch, Sparkles, Terminal } from "lucide-react";
import rawReport from "../data/benchmark_report.json";

interface BenchmarkEntry {
  model: string;
  num_pairs: number;
  pair_accuracy: number;
  mean_reward: number;
  format_valid_rate: number;
  epistemic_grounding_rate: number;
  epistemic_calibration_rate: number;
  belief_revision_accuracy: number;
  red_herring_hold_rate: number;
  episode_catch_rate: number;
}

const REPORT = rawReport as {
  base_model: string;
  eval_cases: number;
  benchmarks: BenchmarkEntry[];
  grpo_history: { step: number; mean_reward: number; loss: number }[];
};

const COLORS = ["bg-rose-500", "bg-sky-500", "bg-amber-500", "bg-emerald-500"];
const TAGS = [
  "MN5 H100 • Zero-Shot Base",
  "MN5 H100 • 3-Epoch LoRA SFT",
  "MN5 H100 • SFT + GRPO RL",
];

// Real SFT loss curve logged from MN5 H100 job 49462233
const SFT_CURVE = [
  { step: 0, loss: 0.55 },
  { step: 25, loss: 0.3923 },
  { step: 50, loss: 0.2548 },
  { step: 75, loss: 0.1813 },
  { step: 100, loss: 0.1393 },
  { step: 150, loss: 0.0948 },
  { step: 191, loss: 0.0756 },
  { step: 250, loss: 0.003 },
  { step: 382, loss: 0.0031 },
  { step: 573, loss: 0.0019 },
];

export const ResearchPanel: React.FC = () => {
  const width = 560;
  const height = 200;
  const pad = { l: 44, r: 18, t: 18, b: 30 };

  const xScale = (step: number) => pad.l + (step / 573) * (width - pad.l - pad.r);
  const yScale = (val: number) => height - pad.b - (val / 0.6) * (height - pad.t - pad.b);

  const sftPath = SFT_CURVE.map(
    (p, i) => `${i === 0 ? "M" : "L"} ${xScale(p.step)} ${yScale(p.loss)}`
  ).join(" ");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#121622] via-[#0d121d] to-[#17120c] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              VERIFIED MARENOSTRUM 5 H100 RESULTS • JOB #49462233
            </span>
            <h2 className="font-display mt-3 text-2xl font-bold tracking-wide text-slate-100">
              Real H100 Benchmarks: Qwen3-0.6B Epistemic Training
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
              Trained on MareNostrum 5 (<code className="font-mono text-amber-300">acc_training</code>,
              NVIDIA H100) across 1,600 verified counterfactual traces and 80 GRPO RL steps. Base{" "}
              <code className="font-mono text-sky-300">Qwen3-0.6B</code> scores{" "}
              <strong className="text-rose-300">0.0%</strong> on belief revision (never retracting a
              false assumption when shown contradicting evidence), while our fine-tuned model hits{" "}
              <strong className="text-emerald-300">100.0%</strong> Counterfactual Pair Accuracy on 60
              unseen held-out pairs.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
              <div className="font-mono text-2xl font-bold text-amber-400">0.6B</div>
              <div className="text-[11px] text-slate-400">Qwen3 LoRA + GRPO</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
              <div className="font-mono text-2xl font-bold text-emerald-400">+66.7%</div>
              <div className="text-[11px] text-slate-400">Pair Accuracy Gain</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Real Counterfactual Pair Accuracy Comparison */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d121d] p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Award className="h-4 w-4 text-amber-400" />
              Held-Out Counterfactual Pair Benchmark (Real MN5)
            </h3>
            <span className="font-mono text-[10px] text-slate-500">
              60 unseen pairs (seeds 5001–5020)
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            A model only scores a point when it handles <em>both</em> sides of a flipped observation
            pair correctly (e.g., retracting on a real contradiction and holding firm on a red herring).
          </p>

          <div className="mt-4 space-y-4">
            {REPORT.benchmarks.map((row, idx) => (
              <div key={row.model}>
                <div className="flex items-baseline justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-100">{row.model}</span>
                    <span className="ml-2 font-mono text-[10px] text-slate-500">
                      {TAGS[idx] ?? "MN5 H100"}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-slate-200">
                    {row.pair_accuracy.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className={`h-full rounded-full ${COLORS[idx % COLORS.length]}`}
                    style={{ width: `${row.pair_accuracy}%` }}
                  />
                </div>
                <div className="mt-1 flex flex-wrap gap-3 font-mono text-[10px] text-slate-400">
                  <span>Reward: +{row.mean_reward.toFixed(3)}</span>
                  <span>Revision: {row.belief_revision_accuracy}%</span>
                  <span>Calibration: {row.epistemic_calibration_rate}%</span>
                  <span>Catch Rate: {row.episode_catch_rate}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Real MN5 SFT Loss Convergence Curve */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d121d] p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Flame className="h-4 w-4 text-amber-400" />
              MN5 H100 Training Convergence (Job #49462233)
            </h3>
            <span className="font-mono text-[10px] text-amber-300">
              25m 02s total • 10.1M LoRA params (1.67%)
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Assistant-token cross-entropy loss across 3 epochs (573 steps), followed by 80 GRPO
            rollout steps maintaining <span className="text-emerald-300">+0.85–0.95</span> reward.
          </p>

          <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
            {[0.0, 0.15, 0.3, 0.45, 0.6].map((v) => (
              <g key={v}>
                <line
                  x1={pad.l}
                  y1={yScale(v)}
                  x2={width - pad.r}
                  y2={yScale(v)}
                  stroke="rgba(148,163,184,0.12)"
                />
                <text
                  x={pad.l - 8}
                  y={yScale(v) + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {v.toFixed(2)}
                </text>
              </g>
            ))}
            {[0, 150, 300, 450, 573].map((step) => (
              <text
                key={step}
                x={xScale(step)}
                y={height - 8}
                textAnchor="middle"
                fill="#64748b"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {step}
              </text>
            ))}
            <path d={sftPath} fill="none" stroke="#f59e0b" strokeWidth="3" />
            {SFT_CURVE.map((p) => (
              <circle key={p.step} cx={xScale(p.step)} cy={yScale(p.loss)} r="3.5" fill="#fbbf24" />
            ))}
          </svg>

          <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-4 rounded bg-amber-500" /> SFT Loss (0.392 → 0.002)
            </span>
            <span className="text-slate-500">Optimizer Steps (H100 bf16)</span>
          </div>
        </div>
      </div>

      {/* Key Empirical Findings & MN5 Reproducibility */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <GitBranch className="h-4 w-4" />
            Finding #1: Stubborn Base Models (0% Revision)
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Prompted <code className="text-sky-300">Qwen3-0.6B</code> achieves 100% JSON validity
            but <strong>0.0% belief revision</strong>—it refuses to emit a retraction even when
            shown physical evidence disproving its partial sighting.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <Cpu className="h-4 w-4" />
            Finding #2: SFT Saturation &amp; Next RL Frontier
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            LoRA SFT on verified counterfactual pairs reached <strong>100% pair accuracy</strong>,
            causing zero-variance GRPO groups on single-turn prompts—while multi-agent episode catch
            rate rose <strong>40% → 60%</strong>, pointing directly to multi-turn episode-level GRPO
            as the next experiment.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
            <Terminal className="h-4 w-4" />
            Reproduce on MareNostrum 5
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[10px] text-slate-300">
{`sbatch --qos=acc_training \\
  train/mn5/run_all_mn5.slurm
# Checkpoint saved to:
# out/qwen3-0.6b-clueslm-grpo`}
          </pre>
        </div>
      </div>
    </div>
  );
};
