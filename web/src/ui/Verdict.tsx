import { useEffect, useState } from "react";
import { Check, Share2, Star, X } from "lucide-react";
import type { GameState } from "../game/state";
import { MAX_MINUTES, rankFor } from "../game/state";
import { Pawn, Portrait } from "./Portrait";
import { haptic, humanize } from "./common";

/** Letter-by-letter reveal line, the big dramatic beat of the game. */
function Reveal({ text, onDone }: { text: string; onDone: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t0 = performance.now() + 1500; // let the pawn fly in first
    let raf = 0;
    const tick = () => {
      const k = Math.max(0, Math.min(text.length, Math.floor((performance.now() - t0) / 55)));
      setN(k);
      if (k < text.length) raf = requestAnimationFrame(tick);
      else onDone();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return (
    <span>
      {text.slice(0, n)}
      <span className="opacity-0">{text.slice(n)}</span>
    </span>
  );
}

export function Verdict({ game, onNew, onHome }: { game: GameState; onNew: () => void; onHome: () => void }) {
  const c = game.caseData;
  const a = game.accusation!;
  const rank = rankFor(game);
  const won = a.suspectId === c.culprit_id;
  const culprit = c.suspects.find((s) => s.id === c.culprit_id)!;
  const accused = c.suspects.find((s) => s.id === a.suspectId)!;
  const room = (id: string) => c.rooms.find((r) => r.id === id)!.name;
  const [revealed, setRevealed] = useState(false);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    if (revealed) haptic(won ? [20, 40, 20, 40, 80] : [120]);
  }, [revealed]);

  const rows = [
    { label: "WHO", guess: accused.name, truth: culprit.name, ok: won },
    { label: "WEAPON", guess: a.weapon, truth: c.murder_weapon, ok: a.weapon === c.murder_weapon },
    { label: "ROOM", guess: room(a.roomId), truth: room(c.murder_room), ok: a.roomId === c.murder_room },
  ];
  const broken = Object.values(game.chats)
    .flat()
    .filter((e) => e.event === "retracted" || e.event === "alibi_broken").length;

  const share = async () => {
    const text = `Minds in the Mansion · Case Nº ${c.seed}\n${"⭐".repeat(rank.stars)}${"▫️".repeat(3 - rank.stars)} ${rank.title}\n${game.minutes} min · ${game.clues.length}/6 cards · ${broken} stories cracked\n${location.href.split("#")[0]}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setShared(true);
      }
    } catch {
      /* cancelled */
    }
  };

  const line = won ? `${accused.name} was the killer.` : `${accused.name} was not the killer.`;

  return (
    <div className="stage">
      <div className="scroll pt-safe relative flex-1 px-5 pb-6">
        {/* the big reveal */}
        <div className="relative flex min-h-[46vh] flex-col items-center justify-center text-center">
          <div className="spin-in">
            <Pawn suspect={accused} size={92} />
          </div>
          <p className="game mt-6 min-h-[2.3em] max-w-[16ch] text-[34px] leading-[1.08] text-cream outline-text">
            <Reveal text={line.toUpperCase()} onDone={() => setRevealed(true)} />
          </p>
          {revealed && !won && (
            <p className="pop mt-2 text-[15px] text-cream/80">
              The real killer was <b className="text-mustard">{culprit.name}</b>.
            </p>
          )}
        </div>

        {revealed && (
          <>
            <div className="pop paper relative px-5 pt-5 pb-4 text-center">
              <div className="flex justify-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <Star
                    key={i}
                    className={`pop h-9 w-9 ${i < rank.stars ? "fill-mustard text-umber" : "text-umber/25"}`}
                    strokeWidth={2.2}
                    style={{ animationDelay: `${300 + i * 180}ms` }}
                  />
                ))}
              </div>
              <p className="display mt-2 text-[28px] leading-none font-black italic">{rank.title}</p>
              <p className="mx-auto mt-2 max-w-[30ch] text-[14px] leading-snug opacity-80">{rank.line}</p>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {rows.map((r, i) => (
                  <div
                    key={r.label}
                    className={`flip-in rounded-xl border-[2.5px] border-umber px-1.5 py-2.5 ${r.ok ? "bg-[#bfe8c9]" : "bg-[#f6c3bb]"}`}
                    style={{ animationDelay: `${500 + i * 150}ms` }}
                  >
                    <div className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full border-2 border-umber ${r.ok ? "bg-mint" : "bg-red text-cream"}`}>
                      {r.ok ? <Check className="h-4 w-4" strokeWidth={3.5} /> : <X className="h-4 w-4" strokeWidth={3.5} />}
                    </div>
                    <p className="game mt-1.5 text-[10px] tracking-wider opacity-60">{r.label}</p>
                    <p className="text-[12px] leading-tight font-semibold">{r.truth}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  [`${Math.min(game.minutes, MAX_MINUTES)}m`, "used"],
                  [`${game.clues.length}/6`, "cards"],
                  [`${broken}`, "cracked"],
                ].map(([v, l]) => (
                  <div key={l}>
                    <p className="game text-[22px] leading-none">{v}</p>
                    <p className="text-[11px] opacity-60">{l}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rise mt-5 flex items-center gap-3 px-1" style={{ animationDelay: "700ms" }}>
              <Portrait suspect={culprit} size={44} ring />
              <p className="game text-[16px] tracking-wider text-mustard uppercase">What really happened</p>
            </div>
            <ol className="mt-3 flex flex-col gap-3 px-1">
              {c.solution_proof.map((p, i) => (
                <li key={i} className="rise flex gap-3 text-[14px] leading-relaxed text-cream/85" style={{ animationDelay: `${800 + i * 80}ms` }}>
                  <span className="game flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 border-umber bg-mustard text-[13px] text-umber">
                    {i + 1}
                  </span>
                  {humanize(p)}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
      <div className="pb-safe flex gap-3 px-5 pt-3">
        <button onClick={share} className="btn btn-cream flex h-14 w-14 flex-none items-center justify-center" aria-label="Share">
          {shared ? <Check className="h-5 w-5" strokeWidth={3} /> : <Share2 className="h-5 w-5" strokeWidth={2.6} />}
        </button>
        <button onClick={onNew} className="btn btn-red h-14 flex-1 text-[19px]">
          NEXT CASE
        </button>
        <button onClick={onHome} className="btn btn-cream h-14 px-4 text-[16px]">
          Home
        </button>
      </div>
    </div>
  );
}
