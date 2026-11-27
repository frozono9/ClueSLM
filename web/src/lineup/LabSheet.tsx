import React, { useState } from "react";
import { Award, Cpu, Download, Loader2, ShieldCheck, X } from "lucide-react";
import rawReport from "../data/benchmark_report.json";
import { PRESET_WEBGPU_MODELS, type WebLLMStatus } from "../engine/webllm";

interface LabSheetProps {
  status: WebLLMStatus;
  onLoadModel: (modelId: string) => void;
  onClose: () => void;
}

const REPORT = rawReport as {
  benchmarks: {
    model: string;
    pair_accuracy: number;
    belief_revision_accuracy: number;
    mean_reward: number;
  }[];
};

export const LabSheet: React.FC<LabSheetProps> = ({ status, onLoadModel, onClose }) => {
  const [selectedModel, setSelectedModel] = useState(PRESET_WEBGPU_MODELS[0].id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-slate-800 bg-[#0b0e16] p-5 pb-7 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-slate-100">
              ClueSLM • On-Device &amp; MN5 H100
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-slate-900 p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Real MN5 H100 Proof */}
        <div className="mt-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
              <Award className="h-3.5 w-3.5" />
              MareNostrum 5 H100 Eval (Job #49462233)
            </span>
            <span className="font-mono text-[10px] text-slate-400">60 unseen pairs</span>
          </div>

          <div className="mt-2.5 space-y-2">
            {REPORT.benchmarks.slice(0, 2).map((b, i) => (
              <div key={b.model}>
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-slate-200">{b.model}</span>
                  <span className={i === 1 ? "font-bold text-emerald-300" : "text-rose-300"}>
                    {b.pair_accuracy.toFixed(1)}% pair • {b.belief_revision_accuracy}% rev
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className={`h-full rounded-full ${i === 1 ? "bg-emerald-400" : "bg-rose-500"}`}
                    style={{ width: `${b.pair_accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* WebGPU On-Device Model Loader */}
        <div className="mt-4 space-y-2.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Optional: Run Live Local SLM on Your GPU (WebGPU)
          </div>

          {!status.supported ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-400">
              WebGPU isn’t active in this mobile browser—using the instant zero-latency Epistemic
              Engine. Open on desktop Chrome/Edge to run weights on-device.
            </div>
          ) : (
            <>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                disabled={status.state === "loading"}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              >
                {PRESET_WEBGPU_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              {status.state === "loading" && (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <div className="flex items-center justify-between font-mono text-[10px] text-cyan-300">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Loading weights...
                    </span>
                    <span>{Math.round(status.progress * 100)}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-cyan-400 transition-all"
                      style={{ width: `${Math.max(4, Math.round(status.progress * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {status.state === "ready" && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-2.5 font-mono text-[11px] text-emerald-200">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  Live on GPU: {status.modelId}
                </div>
              )}

              <button
                onClick={() => onLoadModel(selectedModel)}
                disabled={status.state === "loading"}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {status.state === "ready" ? "Switch GPU Model" : "Load Local SLM (WebGPU)"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
