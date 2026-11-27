import type { AgentTurnOutput, CaseData, MemoryItem, PhysicalClue } from "../types";
import { buildTurnMessages, parseModelJson, runEpistemicResponder } from "./interrogator";

export interface WebLLMStatus {
  supported: boolean;
  state: "idle" | "loading" | "ready" | "error";
  progress: number;
  progressText: string;
  modelId: string;
  lastTokPerSec: number | null;
  lastLatencyMs: number | null;
  error?: string;
}

export const PRESET_WEBGPU_MODELS = [
  {
    id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    label: "Qwen2.5 0.5B (Fast • ~380 MB)",
  },
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    label: "Qwen2.5 1.5B (Balanced • ~950 MB)",
  },
];

// Replace with your Hugging Face MLC repo after running export/export_webllm.sh on your MN5 GRPO checkpoint
export const CUSTOM_RL_MODEL_URL = "";

class LocalWebLLMService {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private engine: any = null;
  private loadedModelId = "";

  public isWebGPUSupported(): boolean {
    return typeof navigator !== "undefined" && "gpu" in navigator;
  }

  public async loadModel(
    modelId: string,
    onProgress: (progress: number, text: string) => void
  ): Promise<void> {
    if (!this.isWebGPUSupported()) {
      throw new Error("WebGPU is not available in this browser. Try Chrome, Edge, or Arc on desktop.");
    }
    const webllm = await import("@mlc-ai/web-llm");
    this.engine = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback: (report) => {
        onProgress(report.progress ?? 0, report.text ?? "Initializing WebGPU weights...");
      },
    });
    this.loadedModelId = modelId;
  }

  public isReady(): boolean {
    return this.engine !== null;
  }

  public getModelId(): string {
    return this.loadedModelId;
  }

  public async interrogate(
    caseData: CaseData,
    suspectId: string,
    question: string,
    presentedClue: PhysicalClue | null,
    memories: MemoryItem[]
  ): Promise<{ output: AgentTurnOutput; latencyMs: number; tokPerSec: number; source: "webgpu" | "epistemic_engine" }> {
    const t0 = performance.now();
    if (!this.engine) {
      const output = runEpistemicResponder(caseData, suspectId, question, presentedClue, memories);
      return {
        output,
        latencyMs: Math.max(4, Math.round(performance.now() - t0)),
        tokPerSec: 0,
        source: "epistemic_engine",
      };
    }

    const messages = buildTurnMessages(caseData, suspectId, question, presentedClue, memories);
    const reply = await this.engine.chat.completions.create({
      messages,
      temperature: 0.25,
      max_tokens: 260,
    });
    const latencyMs = Math.round(performance.now() - t0);
    const raw = reply?.choices?.[0]?.message?.content ?? "";
    const completionTokens = reply?.usage?.completion_tokens ?? Math.max(12, Math.round(raw.length / 4));
    const tokPerSec = Math.round((completionTokens / Math.max(latencyMs / 1000, 0.05)) * 10) / 10;

    const parsed = parseModelJson(raw);
    if (parsed) {
      return { output: parsed, latencyMs, tokPerSec, source: "webgpu" };
    }

    // Fallback to grounded responder if a tiny model produces broken JSON, while preserving its dialogue
    const fallback = runEpistemicResponder(caseData, suspectId, question, presentedClue, memories);
    return {
      output: {
        ...fallback,
        dialogue: raw.trim().slice(0, 260) || fallback.dialogue,
      },
      latencyMs,
      tokPerSec,
      source: "webgpu",
    };
  }
}

export const webLLMService = new LocalWebLLMService();
