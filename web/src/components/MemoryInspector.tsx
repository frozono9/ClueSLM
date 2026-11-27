import React, { useState } from "react";
import { Brain, Code2, Eye, EyeOff, ShieldAlert, ShieldCheck } from "lucide-react";
import type { AgentTurnOutput, CaseData, MemoryItem, RewardBreakdown } from "../types";

interface MemoryInspectorProps {
  caseData: CaseData;
  suspectId: string;
  memories: MemoryItem[];
  latestOutput: AgentTurnOutput | null;
  latestReward: RewardBreakdown | null;
  hideSecretByDefault?: boolean;
}

const KIND_STYLES: Record<string, string> = {
  DIRECT: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  PARTIAL: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  HEARSAY: "border-purple-500/40 bg-purple-500/10 text-purple-300",
  COVER_STORY: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  PHYSICAL_CLUE: "border-sky-500/40 bg-sky-500/10 text-sky-300",
};

export const MemoryInspector: React.FC<MemoryInspectorProps> = ({
  caseData,
  suspectId,
  memories,
  latestOutput,
  latestReward,
  hideSecretByDefault = false,
}) => {
  const [showJson, setShowJson] = useState(false);
  const [revealSecrets, setRevealSecrets] = useState(!hideSecretByDefault);

  const suspect = caseData.suspects.find((s) => s.id === suspectId);
  if (!suspect) return null;

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg border"
            style={{ borderColor: suspect.color, backgroundColor: `${suspect.color}1a` }}
          >
            <Brain className="h-4 w-4" style={{ color: suspect.color }} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Glass-Box Memory: {suspect.name}
            </h3>
            <p className="text-[11px] text-slate-400">
              {suspect.role} • Item: <span className="text-slate-300">{suspect.signature_item}</span>
            </p>
          </div>
        </div>

        {hideSecretByDefault && (
          <button
            onClick={() => setRevealSecrets((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-amber-500/50 hover:text-amber-200"
          >
            {revealSecrets ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {revealSecrets ? "Hide Secrets" : "Peek Mind"}
          </button>
        )}
      </div>

      {/* Private Memory Slice */}
      <div className="mt-3 space-y-2">
        {memories.map((mem) => {
          const isSecret = mem.detail.includes("[SECRET]") || mem.kind === "COVER_STORY";
          const isRetracted = mem.confidence === "retracted";
          const blurred = isSecret && !revealSecrets;

          return (
            <div
              key={mem.id}
              className={`rounded-lg border p-2.5 transition ${
                isRetracted
                  ? "border-slate-800 bg-slate-950/60 opacity-60"
                  : "border-slate-800/80 bg-slate-900/60"
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    KIND_STYLES[mem.kind] ?? "border-slate-700 text-slate-300"
                  }`}
                >
                  {mem.kind}
                </span>
                <span className="font-mono text-[10px] text-slate-500">{mem.id}</span>
                <span className="ml-auto font-mono text-[10px] uppercase text-slate-400">
                  {isRetracted ? (
                    <span className="text-rose-400">RETRACTED</span>
                  ) : (
                    `conf: ${mem.confidence}`
                  )}
                </span>
              </div>
              <p
                className={`mt-1.5 text-xs leading-relaxed ${
                  isRetracted ? "line-through text-slate-500" : "text-slate-300"
                } ${blurred ? "select-none blur-sm" : ""}`}
              >
                {blurred ? "Hidden in Play mode so you can deduce it yourself — click Peek Mind to inspect." : mem.detail}
              </p>
            </div>
          );
        })}
      </div>

      {/* Latest RL Reward Breakdown */}
      {latestReward && (
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/80 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-300">
              {latestReward.total_reward >= 0.65 ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              )}
              GRPO Verifier Score
            </span>
            <span
              className={`font-mono text-xs font-bold ${
                latestReward.total_reward >= 0.65 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {latestReward.total_reward >= 0 ? "+" : ""}
              {latestReward.total_reward.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1 text-center font-mono text-[10px]">
            {[
              ["FMT", latestReward.format_score],
              ["GRD", latestReward.grounding_score],
              ["EPI", latestReward.epistemic_score],
              ["REV", latestReward.revision_score],
              ["STR", latestReward.strategy_score],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded bg-slate-900 px-1 py-1">
                <div className="text-[9px] text-slate-500">{label}</div>
                <div
                  className={
                    Number(val) > 0
                      ? "text-emerald-400"
                      : Number(val) < 0
                      ? "text-rose-400"
                      : "text-slate-400"
                  }
                >
                  {Number(val) > 0 ? `+${Number(val).toFixed(2)}` : Number(val).toFixed(2)}
                </div>
              </div>
            ))}
          </div>
          {latestReward.notes.length > 0 && (
            <p className="mt-1.5 text-[11px] text-slate-400">{latestReward.notes[0]}</p>
          )}
        </div>
      )}

      {/* Raw JSON Decision Trace */}
      {latestOutput && (
        <div className="mt-3">
          <button
            onClick={() => setShowJson((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 font-mono text-[11px] text-slate-300 hover:border-amber-500/40"
          >
            <span className="flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-amber-400" />
              Structured SLM Output ({latestOutput.reasoning_tag})
            </span>
            <span className="text-slate-500">{showJson ? "Hide" : "Expand"}</span>
          </button>
          {showJson && (
            <pre className="mt-2 max-h-48 overflow-auto rounded-lg border border-slate-800 bg-[#06080d] p-2.5 font-mono text-[10.5px] leading-relaxed text-sky-200">
              {JSON.stringify(latestOutput, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
