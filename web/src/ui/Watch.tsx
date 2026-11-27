import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Pause, Play, RotateCcw } from "lucide-react";
import rawReplays from "../data/replays.json";
import type { EpisodeReplay, ReplayBundle } from "../types";
import { Portrait } from "./Portrait";
import { Stamp, TAG_LABEL, haptic, humanize } from "./common";

const BUNDLES = rawReplays as unknown as ReplayBundle[];
const isReal = (e: EpisodeReplay) => /qwen/i.test(e.policy_name);

export function Watch({ onBack }: { onBack: () => void }) {
  const [bi, setBi] = useState(0);
  const [variant, setVariant] = useState<"base_slm" | "rl_grpo">("rl_grpo");
  const [shown, setShown] = useState(1);
  const [playing, setPlaying] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const ep = BUNDLES[bi][variant];
  const c = ep.case;
  const sus = (id: string | null | undefined) => c.suspects.find((s) => s.id === id);
  const done = shown > ep.turns.length;

  useEffect(() => {
    setShown(1);
    setPlaying(true);
  }, [bi, variant]);

  useEffect(() => {
    if (!playing || done) return;
    const id = window.setTimeout(() => setShown((n) => n + 1), 2600);
    return () => window.clearTimeout(id);
  }, [playing, shown, done]);

  useEffect(() => {
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: 1e6, behavior: "smooth" }));
  }, [shown]);

  return (
    <div className="stage">
      <header className="pt-safe glass z-10 border-b border-line px-4 pb-3">
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="btn btn-cream flex h-10 items-center pr-3 pl-1.5 text-[15px]">
            <ChevronLeft className="h-5 w-5" strokeWidth={3} /> Home
          </button>
          <button
            onClick={() => (done ? setShown(1) : setPlaying((p) => !p))}
            className="press flex h-9 w-9 items-center justify-center rounded-full bg-panel text-brass"
            aria-label={done ? "Replay" : playing ? "Pause" : "Play"}
          >
            {done ? <RotateCcw className="h-4 w-4" /> : playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
        </div>
        <h1 className="display mt-1 text-[26px] leading-tight font-semibold">Watch the AIs play</h1>
        <p className="mt-1 text-[13px] leading-snug text-dim">Five language-model suspects question each other, then vote on who did it.</p>
        <div className="scroll -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {BUNDLES.map((b, i) => (
            <button
              key={i}
              onClick={() => (haptic(4), setBi(i))}
              className={`flex h-8 flex-none items-center gap-1.5 rounded-full border px-3 text-[12px] ${
                bi === i ? "border-brass bg-brass/15 text-paper" : "border-line text-dim"
              }`}
            >
              Case {b.seed}
              {isReal(b.rl_grpo) && <span className="rounded bg-verdigris/20 px-1 font-mono text-[9px] text-verdigris">REAL</span>}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 rounded-full border border-line bg-panel p-1">
          {(
            [
              ["base_slm", "Untrained"],
              ["rl_grpo", "Fine-tuned"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              onClick={() => (haptic(4), setVariant(v))}
              className={`h-8 rounded-full text-[13px] font-semibold transition ${variant === v ? "bg-brass text-ink" : "text-dim"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <p className="mt-2 text-center font-mono text-[10px] text-faint">
          {isReal(ep) ? `${ep.policy_name} · real outputs from the MareNostrum 5 run` : "Scripted illustration — not live model output"}
        </p>
      </header>

      <div ref={scroller} className="scroll flex-1 px-4 pt-4 pb-10" onClick={() => !done && setShown((n) => n + 1)}>
        <div className="card mb-4 p-4">
          <p className="eyebrow">Case Nº {c.seed}</p>
          <p className="display mt-1 text-[20px] font-semibold">{c.title.replace(/\s*\(.*\)$/, "")}</p>
          <p className="mt-1 text-[13px] text-dim">
            {c.victim} lies dead. Every suspect holds a different, partial memory of 8:30 pm.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          {ep.turns.slice(0, shown).map((t) => {
            const sp = sus(t.speaker_id)!;
            const ls = sus(t.listener_id);
            const retracted = t.output.belief_update?.new_confidence === "retracted";
            return (
              <div key={`${variant}-${t.turn}`} className="rise">
                {retracted && <Stamp event="retracted" />}
                <div className="card p-4">
                  <div className="flex items-center gap-2.5">
                    <Portrait suspect={sp} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] leading-tight font-semibold">
                        {sp.name}
                        {ls && <span className="font-normal text-faint"> → {ls.name}</span>}
                      </p>
                      <p className="font-mono text-[10px] text-faint">
                        turn {t.turn} · {t.phase.replace(/_/g, " ")}
                      </p>
                    </div>
                    <RewardMeter value={t.reward.total_reward} />
                  </div>
                  {t.question && <p className="mt-3 text-[13px] text-faint italic">“{humanize(t.question)}”</p>}
                  <p className="display mt-2 text-[16px] leading-snug">{humanize(t.output.dialogue)}</p>
                  <p className="mt-2 font-mono text-[10px] text-faint">mind · {TAG_LABEL[t.output.reasoning_tag] ?? t.output.reasoning_tag.replace(/_/g, " ")}</p>
                </div>
              </div>
            );
          })}
        </div>
        {done && (
          <div className="rise card mt-5 p-5 text-center">
            <p className="eyebrow">The vote</p>
            <div className="mt-3 flex justify-center gap-2">
              {Object.entries(ep.votes).map(([voter, target]) => (
                <div key={voter} className="flex flex-col items-center gap-1">
                  <Portrait suspect={sus(voter)!} size={30} />
                  <span className="text-[10px] text-faint">↓</span>
                  <Portrait suspect={sus(target)!} size={30} />
                </div>
              ))}
            </div>
            <p className={`display mt-4 text-[24px] font-semibold ${ep.killer_caught ? "text-verdigris" : "text-blood"}`}>
              {ep.killer_caught ? "Killer caught" : "Killer escaped"}
            </p>
            <p className="mt-1 text-[13px] text-dim">
              They accused {sus(ep.accused_id)?.name}. The killer was {sus(c.culprit_id)?.name}.
            </p>
            <p className="mt-2 font-mono text-[11px] text-faint">mean reward {ep.mean_reward.toFixed(2)}</p>
          </div>
        )}
        {!done && <p className="mt-4 text-center text-[12px] text-faint">Tap to skip ahead</p>}
      </div>
    </div>
  );
}

function RewardMeter({ value }: { value: number }) {
  return (
    <div className="flex flex-col items-end">
      <span className="font-mono text-[11px] text-dim tabular-nums">{value.toFixed(2)}</span>
      <div className="mt-1 h-1 w-12 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-brass" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
    </div>
  );
}
