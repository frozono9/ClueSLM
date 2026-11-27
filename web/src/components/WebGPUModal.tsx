import React, { useState } from "react";
import { Cpu, Download, Loader2, ShieldCheck, X } from "lucide-react";
import { PRESET_WEBGPU_MODELS, type WebLLMStatus } from "../engine/webllm";

interface WebGPUModalProps {
  status: WebLLMStatus;
  onLoadModel: (modelId: string) => void;
  onClose: () => void;
}

export const WebGPUModal: React.FC<WebGPUModalProps> = ({
  status,
  onLoadModel,
  onClose,
}) => {
  const [selectedModel, setSelectedModel] = useState(PRESET_WEBGPU_MODELS[0].id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-sky-500/30 bg-[#0d121d] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-sky-300">
            <Cpu className="h-5 w-5" />
            Local Browser SLM (WebGPU)
          </h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Run a quantized Small Language Model <strong>100% locally on your GPU</strong> inside this
          GitHub Pages app—zero backend, zero API keys. Weights cache in your browser after the
          first download.
        </p>

        {!status.supported ? (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            WebGPU is not detected in this browser. You can still play and spectate using the
            instant Epistemic Engine, or switch to desktop Chrome / Edge / Arc for WebGPU.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Select WebGPU Model
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={status.state === "loading"}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              {PRESET_WEBGPU_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            {status.state === "loading" && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="flex items-center justify-between font-mono text-[11px] text-sky-300">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Downloading &amp; compiling shaders...
                  </span>
                  <span>{Math.round(status.progress * 100)}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all"
                    style={{ width: `${Math.max(4, Math.round(status.progress * 100))}%` }}
                  />
                </div>
                <p className="mt-1.5 truncate font-mono text-[10px] text-slate-500">
                  {status.progressText}
                </p>
              </div>
            )}

            {status.state === "ready" && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <div className="font-semibold">Loaded: {status.modelId}</div>
                  {status.lastTokPerSec !== null && (
                    <div className="font-mono text-[10px] text-emerald-300/80">
                      Last turn: {status.lastTokPerSec} tok/s ({status.lastLatencyMs} ms)
                    </div>
                  )}
                </div>
              </div>
            )}

            {status.error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                {status.error}
              </div>
            )}

            <button
              onClick={() => onLoadModel(selectedModel)}
              disabled={status.state === "loading"}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {status.state === "ready" ? "Reload / Switch Model" : "Load Model on My GPU"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
