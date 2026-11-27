import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Cpu,
  Flame,
  Send,
  ShieldAlert,
  Skull,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  LINEUP_SUSPECTS,
  generateLineupCase,
  type LineupCase,
  type SuspectId,
} from "./lineup/cases";
import { SuspectAvatar } from "./lineup/SuspectAvatar";
import { LabSheet } from "./lineup/LabSheet";
import { webLLMService, type WebLLMStatus } from "./engine/webllm";

type Screen = "title" | "playing" | "verdict";

interface FeedBubble {
  id: string;
  kind: "question" | "answer" | "interrupt";
  suspectId?: SuspectId;
  text: string;
  isContradiction?: boolean;
}

const MAX_QUESTIONS = 3;
const ROUND_SECONDS = 60;

const QUICK_JABS = ["Where were you?", "Who saw you?", "Who's lying?"];

function suspectById(id: SuspectId) {
  return LINEUP_SUSPECTS.find((s) => s.id === id)!;
}

export function App() {
  const [screen, setScreen] = useState<Screen>("title");
  const [streak, setStreak] = useState<number>(() => {
    try {
      return Number(localStorage.getItem("lineup_streak") || "0");
    } catch {
      return 0;
    }
  });
  const [bestStreak, setBestStreak] = useState<number>(() => {
    try {
      return Number(localStorage.getItem("lineup_best") || "0");
    } catch {
      return 0;
    }
  });

  // Active case state
  const [roundCase, setRoundCase] = useState<LineupCase>(() =>
    generateLineupCase(Math.floor(1000 + Math.random() * 90000))
  );
  const [selectedId, setSelectedId] = useState<SuspectId>("vex");
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_SECONDS);
  const [questionsLeft, setQuestionsLeft] = useState<number>(MAX_QUESTIONS);
  const [feed, setFeed] = useState<FeedBubble[]>([]);
  const [inputText, setInputText] = useState<string>("");
  const [talkingId, setTalkingId] = useState<SuspectId | null>(null);
  const [interruptingId, setInterruptingId] = useState<SuspectId | null>(null);
  const [sweatingIds, setSweatingIds] = useState<Set<SuspectId>>(new Set());
  const [busy, setBusy] = useState<boolean>(false);
  const [ejectedId, setEjectedId] = useState<SuspectId | null>(null);

  // SLM Lab Sheet
  const [showLab, setShowLab] = useState(false);
  const [webgpuStatus, setWebgpuStatus] = useState<WebLLMStatus>({
    supported: webLLMService.isWebGPUSupported(),
    state: "idle",
    progress: 0,
    progressText: "",
    modelId: "",
    lastTokPerSec: null,
    lastLatencyMs: null,
  });

  const feedEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll feed
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [feed]);

  // 60-second countdown timer
  useEffect(() => {
    if (screen !== "playing") return;
    if (timeLeft <= 0) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [screen, timeLeft]);

  const startNewRound = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 900000);
    setRoundCase(generateLineupCase(nextSeed));
    setSelectedId(LINEUP_SUSPECTS[Math.floor(Math.random() * LINEUP_SUSPECTS.length)].id);
    setTimeLeft(ROUND_SECONDS);
    setQuestionsLeft(MAX_QUESTIONS);
    setFeed([]);
    setInputText("");
    setTalkingId(null);
    setInterruptingId(null);
    setSweatingIds(new Set());
    setBusy(false);
    setEjectedId(null);
    setScreen("playing");
  };

  const handleLoadWebGPU = async (modelId: string) => {
    setWebgpuStatus((s) => ({ ...s, state: "loading", progress: 0, progressText: "Starting..." }));
    try {
      await webLLMService.loadModel(modelId, (progress, text) => {
        setWebgpuStatus((s) => ({ ...s, progress, progressText: text }));
      });
      setWebgpuStatus((s) => ({ ...s, state: "ready", progress: 1, modelId }));
    } catch (err) {
      setWebgpuStatus((s) => ({
        ...s,
        state: "error",
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  };

  const askSuspect = (rawQuestion?: string) => {
    const q = (rawQuestion ?? inputText).trim();
    if (!q || busy || questionsLeft <= 0 || timeLeft <= 0) return;

    const target = selectedId;
    setBusy(true);
    setQuestionsLeft((n) => n - 1);
    if (!rawQuestion) setInputText("");

    setFeed((prev) => [
      ...prev,
      { id: `q-${Date.now()}`, kind: "question", suspectId: target, text: q },
    ]);

    const reply = roundCase.answer(target, q);

    // Snappy beat for suspect reply
    window.setTimeout(() => {
      setTalkingId(target);
      setInterruptingId(null);
      if (reply.sweating) {
        setSweatingIds((prev) => new Set(prev).add(target));
      }
      setFeed((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          kind: "answer",
          suspectId: target,
          text: reply.text,
        },
      ]);

      // Dramatic live interruption 650ms later!
      if (reply.interruption) {
        const intr = reply.interruption;
        window.setTimeout(() => {
          setTalkingId(null);
          setInterruptingId(intr.speakerId);
          if (intr.targetSweats) {
            setSweatingIds((prev) => new Set(prev).add(intr.targetSweats!));
          }
          if (intr.isContradiction && typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate?.([35, 30, 50]);
          }
          setFeed((prev) => [
            ...prev,
            {
              id: `i-${Date.now()}`,
              kind: "interrupt",
              suspectId: intr.speakerId,
              text: intr.text,
              isContradiction: intr.isContradiction,
            },
          ]);
          setBusy(false);
        }, 680);
      } else {
        window.setTimeout(() => {
          setTalkingId(null);
          setBusy(false);
        }, 350);
      }
    }, 240);
  };

  const handleEject = (targetId: SuspectId) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(60);
    }
    setEjectedId(targetId);
    const won = targetId === roundCase.liarId;
    const nextStreak = won ? streak + 1 : 0;
    const nextBest = Math.max(bestStreak, nextStreak);
    setStreak(nextStreak);
    setBestStreak(nextBest);
    try {
      localStorage.setItem("lineup_streak", String(nextStreak));
      localStorage.setItem("lineup_best", String(nextBest));
    } catch {
      // ignore storage errors
    }
    setScreen("verdict");
  };

  const selectedSuspect = suspectById(selectedId);
  const urgent = timeLeft <= 15;
  const outOfQuestions = questionsLeft === 0 || timeLeft === 0;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#05060a] text-slate-100">
      {/* ================= TITLE SCREEN ================= */}
      {screen === "title" && (
        <div className="safe-top safe-bottom relative flex h-full flex-col items-center justify-between px-6 py-8">
          {/* Subtle top badge */}
          <div className="flex w-full max-w-md items-center justify-between">
            <span className="font-mono text-[11px] font-bold tracking-widest text-slate-500">
              CLUESLM // PWA
            </span>
            <button
              onClick={() => setShowLab(true)}
              className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/80 px-3 py-1 font-mono text-[10px] font-bold text-cyan-300 hover:border-cyan-500/40"
            >
              <Cpu className="h-3 w-3" />
              SLM LAB
            </button>
          </div>

          {/* Center Hero */}
          <div className="flex w-full max-w-md flex-col items-center text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-rose-300">
              <Zap className="h-3 w-3" />
              60 Seconds • 3 Questions • 1 Shot
            </div>

            <h1 className="mt-4 text-5xl font-bold tracking-tight text-white sm:text-6xl">
              LINEUP<span className="text-rose-500">.</span>
            </h1>
            <p className="mt-2 max-w-xs text-sm text-slate-400">
              Four suspects under the lights. Press them, watch them{" "}
              <span className="text-slate-100 font-semibold">interrupt each other</span>, and eject
              the liar.
            </p>

            {/* 4 Silhouettes Preview */}
            <div className="mt-8 grid w-full grid-cols-4 gap-1 rounded-3xl border border-slate-800/80 bg-[#080b12] px-2 pb-4 pt-6 lineup-wall">
              {LINEUP_SUSPECTS.map((s) => (
                <SuspectAvatar
                  key={s.id}
                  suspect={s}
                  focused={false}
                  talking={false}
                  sweating={false}
                  interrupting={false}
                  dimmed={false}
                />
              ))}
            </div>

            {bestStreak > 0 && (
              <div className="mt-4 flex items-center gap-1.5 font-mono text-xs text-amber-300">
                <Flame className="h-4 w-4" />
                BEST STREAK: {bestStreak}
              </div>
            )}
          </div>

          {/* Giant CTA */}
          <div className="w-full max-w-md">
            <button
              onClick={startNewRound}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-500 py-4 text-base font-bold tracking-wide text-white shadow-lg shadow-rose-500/30 transition active:scale-[0.98] hover:bg-rose-400"
            >
              START LINEUP
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* ================= PLAYING SCREEN ================= */}
      {screen === "playing" && (
        <div className="safe-top safe-bottom mx-auto flex h-full w-full max-w-lg flex-col justify-between px-3.5">
          {/* 1. Ultra-clean HUD */}
          <div className="flex items-center justify-between gap-2 pb-2">
            {/* Timer */}
            <div
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-sm font-bold ${
                urgent
                  ? "animate-urgent border-rose-500 bg-rose-500/20 text-rose-200"
                  : "border-slate-800 bg-slate-950 text-slate-100"
              }`}
            >
              0:{String(timeLeft).padStart(2, "0")}
            </div>

            {/* 3 Question Pips */}
            <div className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950 px-3 py-1.5">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className={`h-2.5 w-2.5 rounded-full transition-all ${
                    idx < questionsLeft
                      ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]"
                      : "bg-slate-800"
                  }`}
                />
              ))}
              <span className="ml-1 font-mono text-[10px] font-bold text-slate-400">
                {questionsLeft} Q
              </span>
            </div>

            {/* Streak + SLM Chip */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 rounded-full border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                <Flame className="h-3.5 w-3.5" />
                {streak}
              </div>
              <button
                onClick={() => setShowLab(true)}
                className={`rounded-full border p-1.5 transition ${
                  webgpuStatus.state === "ready"
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-800 bg-slate-950 text-cyan-300"
                }`}
                title="SLM & Benchmarks"
              >
                <Cpu className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 2. 1-Line Crime Strip */}
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-center font-mono text-[10.5px] font-bold tracking-wider text-rose-200">
            {roundCase.time} • {roundCase.crimeHeadline}
          </div>

          {/* 3. Spotlight Lineup Stage */}
          <div className="lineup-wall relative mt-2 grid grid-cols-4 gap-1 overflow-hidden rounded-2xl border border-slate-800/90 bg-[#080b12] px-1.5 pb-3 pt-5">
            {LINEUP_SUSPECTS.map((s) => {
              const isFocused = s.id === selectedId;
              return (
                <button
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className="focus:outline-none"
                >
                  <SuspectAvatar
                    suspect={s}
                    focused={isFocused}
                    talking={talkingId === s.id}
                    sweating={sweatingIds.has(s.id)}
                    interrupting={interruptingId === s.id}
                    dimmed={!isFocused && interruptingId !== s.id}
                  />
                </button>
              );
            })}
          </div>

          {/* 4. Live Interrogation Feed (compact scrollable middle) */}
          <div className="my-2 flex-1 space-y-2 overflow-y-auto px-0.5 py-1">
            {feed.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Sparkles className="h-5 w-5 text-slate-600" />
                <p className="mt-1.5 text-xs text-slate-400">
                  Tap a suspect above and press them.
                </p>
                <p className="font-mono text-[10px] text-slate-500">
                  Listen for contradictions when others cut in.
                </p>
              </div>
            ) : (
              feed.map((b) => {
                if (b.kind === "question") {
                  const target = suspectById(b.suspectId!);
                  return (
                    <div key={b.id} className="animate-pop-in flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs text-slate-200">
                        <span className="mr-1.5 font-mono text-[10px] font-bold text-slate-400">
                          → {target.name}
                        </span>
                        {b.text}
                      </div>
                    </div>
                  );
                }

                const sp = suspectById(b.suspectId!);
                const isIntr = b.kind === "interrupt";
                return (
                  <div key={b.id} className="animate-pop-in flex justify-start">
                    <div
                      className={`max-w-[92%] rounded-2xl rounded-bl-sm border px-3 py-2 text-xs leading-snug ${
                        b.isContradiction
                          ? "border-rose-500/60 bg-rose-950/50 text-rose-50 shadow-md shadow-rose-500/10"
                          : isIntr
                          ? "border-amber-500/40 bg-amber-950/30 text-amber-50"
                          : "border-slate-800 bg-[#0e131f] text-slate-100"
                      }`}
                    >
                      <div className="mb-0.5 flex items-center gap-1.5 font-mono text-[10px] font-bold">
                        <span style={{ color: sp.color }}>{sp.name}</span>
                        {isIntr && (
                          <span
                            className={`rounded px-1 py-0.2 text-[9px] uppercase ${
                              b.isContradiction
                                ? "bg-rose-500 text-white"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {b.isContradiction ? "CONTRADICTION!" : "CUTS IN"}
                          </span>
                        )}
                      </div>
                      <p>“{b.text}”</p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {/* 5. Thumb-Zone Action Dock */}
          <div className="space-y-2 border-t border-slate-800/80 pt-2">
            {!outOfQuestions ? (
              <>
                {/* 1-tap quick jabs */}
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_JABS.map((jab) => (
                    <button
                      key={jab}
                      disabled={busy}
                      onClick={() => askSuspect(jab)}
                      className="truncate rounded-xl border border-slate-800 bg-slate-900/90 px-2 py-2 text-[11px] font-semibold text-slate-200 transition active:scale-95 hover:border-slate-600 disabled:opacity-40"
                    >
                      {jab}
                    </button>
                  ))}
                </div>

                {/* Free-text input */}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") askSuspect();
                    }}
                    disabled={busy}
                    placeholder={`Press ${selectedSuspect.name} in your own words...`}
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-slate-600 focus:outline-none"
                  />
                  <button
                    onClick={() => askSuspect()}
                    disabled={busy || !inputText.trim()}
                    className="flex items-center justify-center rounded-xl bg-slate-100 px-3.5 text-slate-950 transition active:scale-95 disabled:opacity-35"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 py-1.5 text-center font-mono text-[11px] font-bold text-amber-200">
                {timeLeft === 0 ? "TIME'S UP — PICK WHO TO EJECT!" : "OUT OF QUESTIONS — MAKE YOUR CALL!"}
              </div>
            )}

            {/* Big Dramatic EJECT Button */}
            <button
              onClick={() => handleEject(selectedId)}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold tracking-widest uppercase transition active:scale-[0.98] ${
                outOfQuestions
                  ? "animate-urgent bg-rose-500 text-white shadow-lg shadow-rose-500/40"
                  : "border border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500 hover:text-white"
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              EJECT {selectedSuspect.name}
            </button>
          </div>
        </div>
      )}

      {/* ================= DRAMATIC VERDICT SCREEN ================= */}
      {screen === "verdict" && ejectedId && (
        <div
          className={`safe-top safe-bottom relative flex h-full flex-col items-center justify-between px-6 py-8 ${
            ejectedId === roundCase.liarId
              ? "bg-[radial-gradient(circle_at_50%_30%,rgba(16,185,129,0.22),#05060a_65%)]"
              : "bg-[radial-gradient(circle_at_50%_30%,rgba(244,63,94,0.25),#05060a_65%)]"
          }`}
        >
          <div className="font-mono text-xs font-bold tracking-widest text-slate-400">
            VERDICT • {ROUND_SECONDS - timeLeft}s ELAPSED
          </div>

          <div className="animate-slam flex w-full max-w-md flex-col items-center text-center">
            <div className="scale-125">
              <SuspectAvatar
                suspect={suspectById(ejectedId)}
                focused
                talking={false}
                sweating={ejectedId === roundCase.liarId}
                interrupting={false}
                dimmed={false}
              />
            </div>

            <h2
              className={`mt-8 text-3xl font-bold tracking-tight sm:text-4xl ${
                ejectedId === roundCase.liarId ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {ejectedId === roundCase.liarId
                ? `${suspectById(ejectedId).name} WAS THE LIAR`
                : `${suspectById(ejectedId).name} WAS INNOCENT`}
            </h2>

            {ejectedId !== roundCase.liarId && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 font-mono text-xs font-bold text-rose-200">
                <Skull className="h-3.5 w-3.5" />
                {suspectById(roundCase.liarId).name} GOT AWAY WITH IT
              </div>
            )}

            {ejectedId === roundCase.liarId && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-bold text-emerald-200">
                <Flame className="h-3.5 w-3.5" />
                STREAK: {streak} • RANK {timeLeft >= 35 ? "S" : timeLeft >= 18 ? "A" : "B"}
              </div>
            )}

            {/* 1-Line Proof Receipt */}
            <div className="mt-6 w-full rounded-2xl border border-slate-800 bg-[#0b0f19]/90 p-4 text-left">
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300">
                THE CONTRADICTION
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                {roundCase.proofLine}
              </p>
            </div>
          </div>

          <div className="w-full max-w-md space-y-2">
            <button
              onClick={startNewRound}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-base font-bold text-slate-950 shadow-lg transition active:scale-[0.98] hover:bg-slate-200"
            >
              NEXT LINEUP
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {showLab && (
        <LabSheet
          status={webgpuStatus}
          onLoadModel={handleLoadWebGPU}
          onClose={() => setShowLab(false)}
        />
      )}
    </div>
  );
}

export default App;
