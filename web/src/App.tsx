import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Cpu,
  Dice5,
  Eye,
  Gavel,
  GitFork,
  Loader2,
  Paperclip,
  Pause,
  Play,
  Search,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Users,
} from "lucide-react";
import rawReplays from "./data/replays.json";
import type {
  AgentTurnOutput,
  CaseData,
  MemoryItem,
  PhysicalClue,
  ReplayBundle,
} from "./types";
import { generateClientCase } from "./engine/generator";
import { webLLMService, type WebLLMStatus } from "./engine/webllm";
import { MansionMap } from "./components/MansionMap";
import { MemoryInspector } from "./components/MemoryInspector";
import { ResearchPanel } from "./components/ResearchPanel";
import { AccusationModal } from "./components/AccusationModal";
import { WebGPUModal } from "./components/WebGPUModal";

const REPLAY_BUNDLES = rawReplays as unknown as ReplayBundle[];

type AppMode = "spectate" | "play" | "research";
type SpectateVariant = "rl_grpo" | "base_slm" | "butterfly_direct";

interface ChatEntry {
  id: string;
  role: "detective" | "suspect";
  suspectId: string;
  text: string;
  clueTitle?: string;
  tag?: string;
  source?: "webgpu" | "epistemic_engine";
  latencyMs?: number;
}

function initSuspicionMatrix(caseData: CaseData): Record<string, Record<string, number>> {
  const mat: Record<string, Record<string, number>> = {};
  for (const s of caseData.suspects) {
    mat[s.id] = {};
    for (const o of caseData.suspects) {
      mat[s.id][o.id] = s.id === o.id ? 0.0 : 0.15;
    }
  }
  return mat;
}

function initPositions(caseData: CaseData): Record<string, string> {
  const roomIds = caseData.rooms.map((r) => r.id);
  const pos: Record<string, string> = {};
  caseData.suspects.forEach((s, idx) => {
    pos[s.id] = roomIds[idx % roomIds.length];
  });
  return pos;
}

export function App() {
  const [mode, setMode] = useState<AppMode>("spectate");
  const [showSuspicionGraph, setShowSuspicionGraph] = useState(true);
  const [showWebGPUModal, setShowWebGPUModal] = useState(false);

  // WebGPU status
  const [webgpuStatus, setWebgpuStatus] = useState<WebLLMStatus>({
    supported: webLLMService.isWebGPUSupported(),
    state: "idle",
    progress: 0,
    progressText: "",
    modelId: "",
    lastTokPerSec: null,
    lastLatencyMs: null,
  });

  // ===== SPECTATE ARENA STATE =====
  const [bundleIdx, setBundleIdx] = useState(0);
  const [variant, setVariant] = useState<SpectateVariant>("rl_grpo");
  const [turnIdx, setTurnIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [spectateSelectedSuspect, setSpectateSelectedSuspect] = useState<string | null>(null);

  const currentBundle = REPLAY_BUNDLES[bundleIdx];
  const currentEpisode = currentBundle[variant];
  const currentTurn = currentEpisode.turns[Math.min(turnIdx, currentEpisode.turns.length - 1)];

  // Auto-advance spectate playback
  useEffect(() => {
    if (mode !== "spectate" || !isPlaying) return;
    const timer = window.setInterval(() => {
      setTurnIdx((prev) => {
        if (prev >= currentEpisode.turns.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 3400);
    return () => window.clearInterval(timer);
  }, [mode, isPlaying, currentEpisode.turns.length]);

  const spectateInspectedSuspectId = spectateSelectedSuspect ?? currentTurn.speaker_id;

  // Compute live memory state for inspected suspect up to currentTurn
  const spectateMemories = useMemo(() => {
    const baseMems = currentEpisode.case.private_memories[spectateInspectedSuspectId] ?? [];
    const cloned: MemoryItem[] = baseMems.map((m) => ({ ...m }));
    for (let i = 0; i <= turnIdx; i++) {
      const t = currentEpisode.turns[i];
      if (t && t.speaker_id === spectateInspectedSuspectId && t.output.belief_update) {
        const bu = t.output.belief_update;
        const target = cloned.find((m) => m.id === bu.memory_id);
        if (target) target.confidence = bu.new_confidence;
      }
    }
    return cloned;
  }, [currentEpisode, spectateInspectedSuspectId, turnIdx]);

  // ===== PLAY AS DETECTIVE STATE =====
  const [playSeed, setPlaySeed] = useState(() => Math.floor(1000 + Math.random() * 8999));
  const [playCase, setPlayCase] = useState<CaseData>(() => generateClientCase(playSeed));
  const [playMemories, setPlayMemories] = useState<Record<string, MemoryItem[]>>(() =>
    structuredClone(playCase.private_memories)
  );
  const [playPositions, setPlayPositions] = useState<Record<string, string>>(() =>
    initPositions(playCase)
  );
  const [playSuspicion, setPlaySuspicion] = useState<Record<string, Record<string, number>>>(() =>
    initSuspicionMatrix(playCase)
  );
  const [collectedClues, setCollectedClues] = useState<string[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>("foyer");
  const [playSuspectId, setPlaySuspectId] = useState<string>(playCase.suspects[0].id);
  const [attachedClueId, setAttachedClueId] = useState<string>("");
  const [questionInput, setQuestionInput] = useState<string>("");
  const [playChat, setPlayChat] = useState<ChatEntry[]>([]);
  const [latestPlayOutput, setLatestPlayOutput] = useState<AgentTurnOutput | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [showAccuseModal, setShowAccuseModal] = useState(false);
  const [roomToast, setRoomToast] = useState<string | null>(null);

  const startNewMystery = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 8999);
    const nextCase = generateClientCase(nextSeed);
    setPlaySeed(nextSeed);
    setPlayCase(nextCase);
    setPlayMemories(structuredClone(nextCase.private_memories));
    setPlayPositions(initPositions(nextCase));
    setPlaySuspicion(initSuspicionMatrix(nextCase));
    setCollectedClues([]);
    setSelectedRoomId("foyer");
    setPlaySuspectId(nextCase.suspects[0].id);
    setAttachedClueId("");
    setPlayChat([]);
    setLatestPlayOutput(null);
    setShowAccuseModal(false);
    setRoomToast(`Generated solvable mystery #${nextSeed}: "${nextCase.title}"`);
  };

  const handleLoadWebGPU = async (modelId: string) => {
    setWebgpuStatus((s) => ({
      ...s,
      state: "loading",
      progress: 0,
      progressText: "Starting WebGPU initialization...",
      error: undefined,
    }));
    try {
      await webLLMService.loadModel(modelId, (progress, text) => {
        setWebgpuStatus((s) => ({ ...s, progress, progressText: text }));
      });
      setWebgpuStatus((s) => ({
        ...s,
        state: "ready",
        progress: 1,
        modelId,
        progressText: "Ready on local GPU",
      }));
    } catch (err) {
      setWebgpuStatus((s) => ({
        ...s,
        state: "error",
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  };

  const handleInspectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    const room = playCase.rooms.find((r) => r.id === roomId);
    const clue = playCase.clues.find((c) => c.room_id === roomId);
    if (clue && !collectedClues.includes(clue.id)) {
      setCollectedClues((prev) => [...prev, clue.id]);
      setRoomToast(`Found clue in ${room?.name}: "${clue.title}"`);
    } else if (room) {
      setRoomToast(`Searched ${room.name} — ${clue ? `already collected "${clue.title}"` : "no new clues"}.`);
    }
  };

  const handleAskSuspect = async (customQuestion?: string) => {
    const q = (customQuestion ?? questionInput).trim();
    if (!q || isThinking) return;

    const clue: PhysicalClue | null =
      playCase.clues.find((c) => c.id === attachedClueId) ?? null;

    setPlayChat((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}`,
        role: "detective",
        suspectId: playSuspectId,
        text: q,
        clueTitle: clue?.title,
      },
    ]);
    if (!customQuestion) setQuestionInput("");
    setIsThinking(true);

    try {
      const mems = playMemories[playSuspectId] ?? [];
      const res = await webLLMService.interrogate(playCase, playSuspectId, q, clue, mems);

      if (res.source === "webgpu") {
        setWebgpuStatus((s) => ({
          ...s,
          lastTokPerSec: res.tokPerSec,
          lastLatencyMs: res.latencyMs,
        }));
      }

      // Apply belief update to suspect's live memory
      if (res.output.belief_update) {
        const bu = res.output.belief_update;
        setPlayMemories((prev) => {
          const next = structuredClone(prev);
          const m = next[playSuspectId]?.find((x) => x.id === bu.memory_id);
          if (m) m.confidence = bu.new_confidence;
          return next;
        });
      }

      // Update suspicion matrix
      setPlaySuspicion((prev) => {
        const next = structuredClone(prev);
        for (const [k, v] of Object.entries(res.output.suspicion_scores)) {
          if (next[playSuspectId] && k in next[playSuspectId]) {
            next[playSuspectId][k] = v;
          }
        }
        return next;
      });

      setLatestPlayOutput(res.output);
      setPlayChat((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "suspect",
          suspectId: playSuspectId,
          text: res.output.dialogue,
          tag: res.output.reasoning_tag,
          source: res.source,
          latencyMs: res.latencyMs,
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const latestPlaySuspectReply = [...playChat].reverse().find((c) => c.role === "suspect");

  return (
    <div className="min-h-screen bg-[#080a0f] text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080a0f]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-400 shadow-inner shadow-amber-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold tracking-wider text-slate-100 sm:text-lg">
                MINDS IN THE MANSION
              </h1>
              <p className="font-mono text-[10px] text-slate-400">
                Procedural Cluedo • GRPO RL Epistemic Agents • Local WebGPU
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <nav className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            {(
              [
                ["spectate", "Spectate Arena", Users],
                ["play", "Play as Detective", Search],
                ["research", "Research & Evals", BarChart3],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === id
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </nav>

          {/* WebGPU Engine Trigger */}
          <button
            onClick={() => setShowWebGPUModal(true)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition ${
              webgpuStatus.state === "ready"
                ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                : "border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            {webgpuStatus.state === "ready"
              ? `WebGPU Live${webgpuStatus.lastTokPerSec ? ` • ${webgpuStatus.lastTokPerSec} t/s` : ""}`
              : "Load Local SLM (WebGPU)"}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-5">
        {mode === "research" ? (
          <ResearchPanel />
        ) : mode === "spectate" ? (
          /* ================= SPECTATE ARENA ================= */
          <div className="space-y-4">
            {/* Control Strip: Case Seed + Base vs RL vs Butterfly Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d121d] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] uppercase text-slate-500">Mystery:</span>
                {REPLAY_BUNDLES.map((b, idx) => (
                  <button
                    key={b.seed}
                    onClick={() => {
                      setBundleIdx(idx);
                      setTurnIdx(0);
                      setSpectateSelectedSuspect(null);
                      setIsPlaying(true);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      bundleIdx === idx
                        ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    #{b.seed} {b.title}
                  </button>
                ))}
              </div>

              {/* Policy / Butterfly Effect Toggle */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["rl_grpo", "GRPO RL 1.5B", "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"],
                    ["base_slm", "Base 1.5B (Un-tuned)", "border-rose-500/50 bg-rose-500/15 text-rose-300"],
                    ["butterfly_direct", "Butterfly Flip (Direct Sighting)", "border-purple-500/50 bg-purple-500/15 text-purple-300"],
                  ] as const
                ).map(([vKey, label, activeCls]) => (
                  <button
                    key={vKey}
                    onClick={() => setVariant(vKey)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      variant === vKey
                        ? activeCls
                        : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {vKey === "butterfly_direct" && <GitFork className="h-3 w-3" />}
                    {label}
                  </button>
                ))}
                <button
                  onClick={() => setShowSuspicionGraph((v) => !v)}
                  className={`ml-1 flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    showSuspicionGraph
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                      : "border-slate-800 bg-slate-900 text-slate-400"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Mind Web
                </button>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left: Animated Mansion + Timeline Scrubber */}
              <div className="space-y-3 lg:col-span-8">
                <MansionMap
                  caseData={currentEpisode.case}
                  positions={currentTurn.positions}
                  suspicionMatrix={currentTurn.suspicion_matrix}
                  discoveredClues={currentTurn.discovered_clues}
                  activeSpeakerId={currentTurn.speaker_id}
                  activeDialogue={currentTurn.output.dialogue}
                  selectedSuspectId={spectateInspectedSuspectId}
                  selectedRoomId={currentTurn.room_id}
                  showSuspicionGraph={showSuspicionGraph}
                  revealTruth={turnIdx === currentEpisode.turns.length - 1}
                  onSelectSuspect={(id) => setSpectateSelectedSuspect(id)}
                  onSelectRoom={() => {}}
                />

                {/* Timeline Scrubber Bar */}
                <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setTurnIdx((t) => Math.max(0, t - 1));
                        }}
                        className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-amber-500/40"
                        title="Previous turn"
                      >
                        <SkipBack className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (turnIdx >= currentEpisode.turns.length - 1) setTurnIdx(0);
                          setIsPlaying((p) => !p);
                        }}
                        className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {isPlaying ? "Pause" : "Play"}
                      </button>
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setTurnIdx((t) => Math.min(currentEpisode.turns.length - 1, t + 1));
                        }}
                        className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-amber-500/40"
                        title="Next turn"
                      >
                        <SkipForward className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="font-mono text-xs text-slate-400">
                      Turn{" "}
                      <span className="font-bold text-amber-300">
                        {currentTurn.turn}/{currentEpisode.turns.length}
                      </span>{" "}
                      • <span className="uppercase text-slate-300">{currentTurn.phase.replace("_", " ")}</span>
                    </div>

                    <div className="font-mono text-xs">
                      Episode Mean Reward:{" "}
                      <span
                        className={
                          currentEpisode.mean_reward >= 0.7 ? "font-bold text-emerald-400" : "font-bold text-rose-400"
                        }
                      >
                        {currentEpisode.mean_reward >= 0 ? "+" : ""}
                        {currentEpisode.mean_reward.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Clickable Turn Pills */}
                  <div className="mt-3 grid grid-cols-8 gap-1.5">
                    {currentEpisode.turns.map((t, idx) => {
                      const active = idx === turnIdx;
                      const good = t.reward.total_reward >= 0.65;
                      return (
                        <button
                          key={t.turn}
                          onClick={() => {
                            setIsPlaying(false);
                            setTurnIdx(idx);
                            setSpectateSelectedSuspect(null);
                          }}
                          className={`rounded-lg border px-1.5 py-1.5 text-center font-mono text-[10px] transition ${
                            active
                              ? "border-amber-400 bg-amber-500/20 text-amber-200"
                              : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700"
                          }`}
                        >
                          <div>T{t.turn}</div>
                          <div className={good ? "text-emerald-400" : "text-rose-400"}>
                            {t.reward.total_reward >= 0 ? "+" : ""}
                            {t.reward.total_reward.toFixed(2)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right: Glass-Box Inspector & Tribunal Verdict */}
              <div className="space-y-4 lg:col-span-4">
                {/* Current Question & Clue Card */}
                <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                      Turn {currentTurn.turn} Prompt
                    </span>
                    {currentTurn.presented_clue_id && (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                        Clue Presented
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                    “{currentTurn.question}”
                  </p>
                  {currentTurn.presented_clue_id && (
                    <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2 text-[11px] text-amber-200">
                      <strong>
                        {
                          currentEpisode.case.clues.find(
                            (c) => c.id === currentTurn.presented_clue_id
                          )?.title
                        }
                        :
                      </strong>{" "}
                      {
                        currentEpisode.case.clues.find(
                          (c) => c.id === currentTurn.presented_clue_id
                        )?.description
                      }
                    </div>
                  )}
                </div>

                {/* Glass-Box Memory Inspector */}
                <MemoryInspector
                  caseData={currentEpisode.case}
                  suspectId={spectateInspectedSuspectId}
                  memories={spectateMemories}
                  latestOutput={
                    spectateInspectedSuspectId === currentTurn.speaker_id
                      ? currentTurn.output
                      : null
                  }
                  latestReward={
                    spectateInspectedSuspectId === currentTurn.speaker_id
                      ? currentTurn.reward
                      : null
                  }
                />

                {/* Final Tribunal Verdict */}
                {turnIdx === currentEpisode.turns.length - 1 && (
                  <div
                    className={`rounded-xl border p-4 ${
                      currentEpisode.killer_caught
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-rose-500/40 bg-rose-500/10"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-slate-100">
                        {currentEpisode.killer_caught
                          ? "TRIBUNAL: KILLER CAUGHT ✓"
                          : "TRIBUNAL: WRONG ACCUSATION ✗"}
                      </span>
                      <span className="font-mono text-[10px] text-slate-300">
                        Accused:{" "}
                        {
                          currentEpisode.case.suspects.find(
                            (s) => s.id === currentEpisode.accused_id
                          )?.name
                        }
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      True Culprit:{" "}
                      <strong>
                        {
                          currentEpisode.case.suspects.find(
                            (s) => s.id === currentEpisode.case.culprit_id
                          )?.name
                        }
                      </strong>{" "}
                      ({currentEpisode.case.murder_weapon})
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ================= PLAY AS DETECTIVE ================= */
          <div className="space-y-4">
            {/* Case Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0d121d] px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-amber-300">
                    {playCase.title}
                  </span>
                  <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    Seed #{playSeed} • Verified Solvable
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Victim: <strong className="text-slate-200">{playCase.victim}</strong> • Murdered
                  at {playCase.murder_time} • Click rooms to search clues, then interrogate suspects.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={startNewMystery}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50 hover:text-amber-200"
                >
                  <Dice5 className="h-4 w-4 text-amber-400" />
                  New Mystery
                </button>
                <button
                  onClick={() => setShowAccuseModal(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow hover:bg-amber-400"
                >
                  <Gavel className="h-4 w-4" />
                  Make Accusation
                </button>
              </div>
            </div>

            {roomToast && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
                {roomToast}
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left: Interactive Mansion + Evidence Satchel */}
              <div className="space-y-4 lg:col-span-7">
                <MansionMap
                  caseData={playCase}
                  positions={playPositions}
                  suspicionMatrix={playSuspicion}
                  discoveredClues={collectedClues}
                  activeSpeakerId={latestPlaySuspectReply?.suspectId ?? null}
                  activeDialogue={latestPlaySuspectReply?.text ?? null}
                  selectedSuspectId={playSuspectId}
                  selectedRoomId={selectedRoomId}
                  showSuspicionGraph={showSuspicionGraph}
                  onSelectSuspect={(id) => setPlaySuspectId(id)}
                  onSelectRoom={handleInspectRoom}
                  onClickClue={(clue) => handleInspectRoom(clue.room_id)}
                />

                {/* Evidence Satchel */}
                <div className="rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-amber-300">
                      Evidence Satchel ({collectedClues.length}/{playCase.clues.length})
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Click any room on the map to search for clues
                    </span>
                  </div>
                  {collectedClues.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No physical clues collected yet. Click a room with a glowing{" "}
                      <span className="text-amber-400">?</span> token to inspect it.
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {collectedClues.map((cid) => {
                        const c = playCase.clues.find((x) => x.id === cid)!;
                        const attached = attachedClueId === cid;
                        return (
                          <button
                            key={cid}
                            onClick={() => setAttachedClueId(attached ? "" : cid)}
                            className={`rounded-lg border p-2.5 text-left transition ${
                              attached
                                ? "border-amber-400 bg-amber-500/15"
                                : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-slate-100">
                                {c.title}
                              </span>
                              <span className="font-mono text-[9px] text-amber-300">
                                {attached ? "ATTACHED" : "ATTACH"}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-slate-400">
                              {c.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Interrogation Console + Glass-Box Inspector */}
              <div className="space-y-4 lg:col-span-5">
                <div className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0d121d] p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">
                      Interrogate{" "}
                      <span className="text-amber-300">
                        {playCase.suspects.find((s) => s.id === playSuspectId)?.name}
                      </span>
                    </h3>
                    <span className="font-mono text-[10px] text-slate-400">
                      {webgpuStatus.state === "ready" ? "⚡ WebGPU SLM" : "Epistemic Engine"}
                    </span>
                  </div>

                  {/* Suspect Quick Selector */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {playCase.suspects.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setPlaySuspectId(s.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                          playSuspectId === s.id
                            ? "border-amber-400 bg-amber-500/15 text-amber-200"
                            : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>

                  {/* Transcript */}
                  <div className="mt-3 h-56 space-y-2.5 overflow-y-auto rounded-lg border border-slate-800/80 bg-[#070a10] p-3">
                    {playChat.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Ask a suspect where they were at {playCase.murder_time}, press them on
                        whether they actually saw a face, or attach a collected clue to confront
                        them.
                      </p>
                    ) : (
                      playChat.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-lg p-2.5 text-xs ${
                            m.role === "detective"
                              ? "ml-6 border border-amber-500/30 bg-amber-500/10 text-amber-100"
                              : "mr-4 border border-slate-800 bg-slate-900/90 text-slate-200"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-slate-400">
                            <span>
                              {m.role === "detective"
                                ? "YOU (DETECTIVE)"
                                : playCase.suspects
                                    .find((s) => s.id === m.suspectId)
                                    ?.name.toUpperCase()}
                            </span>
                            {m.tag && <span className="text-emerald-400">{m.tag}</span>}
                          </div>
                          {m.clueTitle && (
                            <div className="mb-1 inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                              <Paperclip className="h-3 w-3" />
                              Presented: {m.clueTitle}
                            </div>
                          )}
                          <p className="leading-relaxed">{m.text}</p>
                        </div>
                      ))
                    )}
                    {isThinking && (
                      <div className="flex items-center gap-2 text-xs text-sky-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Suspect is reasoning over private memories...
                      </div>
                    )}
                  </div>

                  {/* Quick Prompts */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {[
                      "Where were you at 20:30?",
                      "Did you actually see their face?",
                      "Does this evidence change your story?",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        onClick={() => handleAskSuspect(prompt)}
                        className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[10.5px] text-slate-300 hover:border-amber-500/40 hover:text-amber-200"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  {/* Input + Clue Attachment */}
                  <div className="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      value={questionInput}
                      onChange={(e) => setQuestionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAskSuspect();
                      }}
                      placeholder="Ask in your own words..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      onClick={() => handleAskSuspect()}
                      disabled={isThinking || !questionInput.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Ask
                    </button>
                  </div>
                </div>

                {/* Glass-Box Inspector (secrets hidden by default in Play mode!) */}
                <MemoryInspector
                  caseData={playCase}
                  suspectId={playSuspectId}
                  memories={playMemories[playSuspectId] ?? []}
                  latestOutput={latestPlayOutput}
                  latestReward={null}
                  hideSecretByDefault
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {showAccuseModal && (
        <AccusationModal
          caseData={playCase}
          onClose={() => setShowAccuseModal(false)}
          onNewMystery={startNewMystery}
        />
      )}

      {showWebGPUModal && (
        <WebGPUModal
          status={webgpuStatus}
          onLoadModel={handleLoadWebGPU}
          onClose={() => setShowWebGPUModal(false)}
        />
      )}
    </div>
  );
}

export default App;
