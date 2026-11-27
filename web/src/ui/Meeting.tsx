import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, ChevronLeft, Gavel, X } from "lucide-react";
import type { GameState } from "../game/state";
import { guestVotes } from "../game/state";
import { answer } from "../game/responder";
import { WEAPONS } from "../engine/generator";
import { Portrait } from "./Portrait";
import { ROOM_ICON, Typewriter, haptic, humanize } from "./common";

type Phase = "alarm" | "discuss" | "vote" | "who" | "weapon" | "room" | "confirm";

export function Meeting({
  game,
  setGame,
  forced,
  onClose,
  onDone,
}: {
  game: GameState;
  setGame: (fn: (g: GameState) => GameState) => void;
  forced: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const c = game.caseData;
  const [phase, setPhase] = useState<Phase>("alarm");
  const [speaker, setSpeaker] = useState(0);
  const [typed, setTyped] = useState(false);
  const [who, setWho] = useState<string | null>(null);
  const [weapon, setWeapon] = useState<string | null>(null);
  const [where, setWhere] = useState<string | null>(null);

  const lines = useMemo(
    () =>
      c.suspects.map((s) =>
        humanize(answer(c, s.id, "Who do you think did this?", null, game.memories[s.id] ?? [], "suspect").dialogue)
      ),
    [c, game.memories]
  );
  const votes = useMemo(() => guestVotes(game), [game]);
  const tally: Record<string, number> = {};
  for (const v of Object.values(votes)) if (v !== "skip") tally[v] = (tally[v] ?? 0) + 1;

  useEffect(() => {
    haptic([40, 60, 40, 60, 40]);
    const t = setTimeout(() => setPhase("discuss"), 1700);
    return () => clearTimeout(t);
  }, []);

  const nextSpeaker = () => {
    haptic(5);
    if (speaker < c.suspects.length - 1) {
      setSpeaker(speaker + 1);
      setTyped(false);
    } else {
      setPhase("vote");
      setGame((g) => ({ ...g, votes }));
    }
  };

  const choose = (fn: () => void, next: Phase) => {
    haptic(8);
    fn();
    setTimeout(() => setPhase(next), 200);
  };

  const s = c.suspects[speaker];
  const tableMode = phase === "discuss" || phase === "vote";

  return (
    <div className="stage fade z-40">
      {phase === "alarm" && (
        <div className="alarm absolute inset-0 z-10 flex flex-col items-center justify-center">
          <div className="pop flex flex-col items-center">
            <div className="btn btn-red flex h-28 w-28 items-center justify-center !rounded-full">
              <Bell className="ring-bell h-14 w-14" strokeWidth={2.4} />
            </div>
            <p className="game mt-6 text-[52px] leading-none text-cream outline-text">MEETING!</p>
            <p className="game mt-3 text-[15px] tracking-wider text-mustard uppercase">Everyone to the table</p>
          </div>
        </div>
      )}

      {phase !== "alarm" && (
        <>
          <header className="pt-safe glass border-b-[3px] border-umber px-4 pb-3">
            <div className="flex h-10 items-center justify-between">
              {["weapon", "room", "confirm"].includes(phase) ? (
                <button
                  onClick={() => setPhase(phase === "weapon" ? "who" : phase === "room" ? "weapon" : "room")}
                  className="btn btn-cream flex h-10 items-center pr-3 pl-1.5 text-[15px]"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={3} /> Back
                </button>
              ) : (
                <span className="game flex items-center gap-2 text-[18px] text-cream">
                  <Bell className="h-5 w-5 text-red" strokeWidth={2.6} /> MEETING
                </span>
              )}
              {!forced && (
                <button onClick={onClose} className="btn btn-cream flex h-10 w-10 items-center justify-center" aria-label="Leave meeting">
                  <X className="h-5 w-5" strokeWidth={3} />
                </button>
              )}
            </div>
            {forced && (phase === "discuss" || phase === "who") && (
              <p className="paper mt-3 !rounded-xl px-3 py-2 text-[13px]">
                🕛 Midnight. The constable shakes the rain off his coat: <i>“Well, detective? Name them.”</i>
              </p>
            )}
          </header>

          {tableMode && (
            <div className="flex flex-1 flex-col">
              <RoundTable game={game} speaking={phase === "discuss" ? s.id : null} votes={phase === "vote" ? votes : null} />
              <div className="flex-1 px-4 pb-2">
                {phase === "discuss" && (
                  <div key={s.id} className="pop">
                    <div className="paper relative px-4 pt-3 pb-4">
                      <div
                        className="absolute -top-[11px] left-1/2 h-5 w-5 -translate-x-1/2 rotate-45 border-t-[2.5px] border-l-[2.5px] border-umber"
                        style={{ background: "#fbf1da" }}
                      />
                      <p className="game text-[13px] tracking-wider uppercase" style={{ color: s.color, WebkitTextStroke: "0.4px #2a1a10" }}>
                        {s.name}
                      </p>
                      <p className="display mt-1 text-[18px] leading-snug font-semibold">
                        <Typewriter text={lines[speaker]} onDone={() => setTyped(true)} />
                      </p>
                    </div>
                  </div>
                )}
                {phase === "vote" && (
                  <div className="pop paper px-4 py-3 text-center">
                    <p className="game text-[13px] tracking-wider uppercase opacity-70">The guests have voted</p>
                    <p className="display mt-1 text-[18px] leading-snug font-semibold">
                      {Object.keys(tally).length === 0
                        ? "Nobody will commit."
                        : (() => {
                            const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
                            return `Most suspect ${c.suspects.find((x) => x.id === top[0])!.name} (${top[1]} votes).`;
                          })()}
                    </p>
                    <p className="mt-1 text-[13px] opacity-70">But they only know what they think they saw. The final call is yours.</p>
                  </div>
                )}
              </div>
              <div className="pb-safe px-4 pt-2">
                {phase === "discuss" ? (
                  <button onClick={nextSpeaker} className="btn btn-mustard h-14 w-full text-[18px]">
                    {speaker < c.suspects.length - 1 ? (typed ? "NEXT" : "SKIP") : "CALL THE VOTE"}
                  </button>
                ) : (
                  <div className="flex gap-3">
                    {!forced && (
                      <button onClick={onClose} className="btn btn-cream h-14 flex-1 text-[16px]">
                        Keep looking
                      </button>
                    )}
                    <button onClick={() => (haptic(10), setPhase("who"))} className="btn btn-red flex h-14 flex-[1.4] items-center justify-center gap-2 text-[18px]">
                      <Gavel className="h-5 w-5" /> ACCUSE
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {phase === "who" && (
            <Picker title="Who did it?">
              <div className="grid grid-cols-2 gap-3">
                {c.suspects.map((x, i) => (
                  <button
                    key={x.id}
                    onClick={() => choose(() => setWho(x.id), "weapon")}
                    className={`btn btn-cream rise relative flex flex-col items-center p-3 ${i === 4 ? "col-span-2" : ""} ${who === x.id ? "!bg-mustard" : ""}`}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <Portrait suspect={x} size={76} dim={game.marks[x.id] === "cleared"} />
                    <span className="mt-2 text-[16px] leading-tight">{x.name}</span>
                    {tally[x.id] ? (
                      <span className="absolute top-2 right-2 rounded-full border-2 border-umber bg-red px-1.5 text-[12px] text-cream">{tally[x.id]} 🗳</span>
                    ) : null}
                  </button>
                ))}
              </div>
            </Picker>
          )}
          {phase === "weapon" && (
            <Picker title="With what?">
              <div className="flex flex-col gap-3">
                {WEAPONS.map((w, i) => (
                  <button
                    key={w}
                    onClick={() => choose(() => setWeapon(w), "room")}
                    className={`btn btn-cream rise h-16 px-5 text-left text-[19px] ${weapon === w ? "!bg-mustard" : ""} ${game.crossed.includes(w) ? "opacity-50" : ""}`}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </Picker>
          )}
          {phase === "room" && (
            <Picker title="Where?">
              <div className="grid grid-cols-2 gap-3">
                {c.rooms.map((r, i) => {
                  const Icon = ROOM_ICON[r.id];
                  return (
                    <button
                      key={r.id}
                      onClick={() => choose(() => setWhere(r.id), "confirm")}
                      className={`btn btn-cream rise flex h-24 flex-col items-start justify-between p-3.5 text-left ${where === r.id ? "!bg-mustard" : ""} ${
                        game.crossed.includes(r.id) ? "opacity-50" : ""
                      }`}
                      style={{ animationDelay: `${i * 40}ms` }}
                    >
                      <Icon className="h-6 w-6" strokeWidth={2.4} />
                      <span className="text-[17px] leading-tight">{r.name}</span>
                    </button>
                  );
                })}
              </div>
            </Picker>
          )}
          {phase === "confirm" && who && weapon && where && (
            <Confirm
              game={game}
              who={who}
              weapon={weapon}
              where={where}
              onConfirm={() => {
                setGame((g) => ({ ...g, votes, accusation: { suspectId: who, weapon, roomId: where } }));
                onDone();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function Picker({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="scroll flex-1 px-4 pt-4 pb-8">
      <h2 className="game pop mb-4 text-[38px] leading-none text-cream outline-text">{title}</h2>
      {children}
    </div>
  );
}

/** Guests seated around the table; the speaker leans in, votes appear as pointers. */
function RoundTable({ game, speaking, votes }: { game: GameState; speaking: string | null; votes: Record<string, string> | null }) {
  const c = game.caseData;
  const n = c.suspects.length;
  const seat = (i: number) => {
    const a = Math.PI + (i / (n - 1)) * Math.PI; // upper half-ring, left → right
    return { x: 50 + Math.cos(a) * 40, y: 62 + Math.sin(a) * 44 };
  };
  return (
    <div className="relative mx-4 mt-3 aspect-[16/10]">
      <div
        className="absolute top-[42%] left-1/2 h-[54%] w-[64%] -translate-x-1/2 rounded-[50%] border-[3px] border-umber"
        style={{ background: "radial-gradient(60% 60% at 45% 40%, #c0392b, #7c1a17)", boxShadow: "0 8px 0 #2a1a10, inset 0 0 0 6px rgba(232,176,74,.5)" }}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <Bell className="h-9 w-9 text-mustard" strokeWidth={2.4} />
        </div>
      </div>
      {c.suspects.map((s, i) => {
        const p = seat(i);
        const on = speaking === s.id;
        const target = votes?.[s.id];
        const t = target && target !== "skip" ? c.suspects.find((x) => x.id === target) : null;
        return (
          <div
            key={s.id}
            className="absolute flex flex-col items-center transition-transform duration-300"
            style={{ left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%,-50%) scale(${on ? 1.22 : speaking ? 0.88 : 1})`, zIndex: on ? 2 : 1 }}
          >
            <div className={on ? "bob" : ""} style={{ opacity: speaking && !on ? 0.6 : 1 }}>
              <Portrait suspect={s} size={58} ring={on} />
            </div>
            {votes && (
              <div className="pop mt-1 flex items-center gap-1 rounded-full border-2 border-umber bg-cream px-1.5 py-0.5" style={{ animationDelay: `${i * 220}ms` }}>
                <span className="game text-[10px] text-umber">VOTES</span>
                {t ? <Portrait suspect={t} size={20} /> : <span className="game text-[10px] text-umber/60">SKIP</span>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Confirm({ game, who, weapon, where, onConfirm }: { game: GameState; who: string; weapon: string; where: string; onConfirm: () => void }) {
  const c = game.caseData;
  const s = c.suspects.find((x) => x.id === who)!;
  const room = c.rooms.find((r) => r.id === where)!;
  const [hold, setHold] = useState(0);
  const raf = useRef<number | null>(null);
  const started = useRef(0);
  const fired = useRef(false);

  const begin = () => {
    haptic(10);
    started.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - started.current) / 900);
      setHold(p);
      if (p >= 1 && !fired.current) {
        fired.current = true;
        haptic([30, 50, 80]);
        onConfirm();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const cancel = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    if (!fired.current) setHold(0);
  };

  return (
    <div className="flex flex-1 flex-col items-center px-6 pt-6 text-center">
      <div className="pop">
        <Portrait suspect={s} size={150} ring />
      </div>
      <p className="game pop mt-6 text-[30px] leading-[1.1] text-cream outline-text" style={{ animationDelay: "120ms" }}>
        {s.name.toUpperCase()}
      </p>
      <p className="display rise mt-2 text-[20px] leading-snug text-cream" style={{ animationDelay: "200ms" }}>
        with the <b className="text-mustard">{weapon}</b>
        <br />
        in the <b className="text-mustard">{room.name}</b>
      </p>
      <div className="flex-1" />
      <div className="pb-safe w-full">
        <button
          onPointerDown={begin}
          onPointerUp={cancel}
          onPointerLeave={cancel}
          onPointerCancel={cancel}
          onContextMenu={(e) => e.preventDefault()}
          className="btn btn-cream relative flex h-16 w-full items-center justify-center gap-2 overflow-hidden text-[19px]"
          style={{ touchAction: "none" }}
        >
          <span className="absolute inset-y-0 left-0 bg-red" style={{ width: `${hold * 100}%` }} />
          <Gavel className="relative h-6 w-6" />
          <span className="relative">{hold > 0 ? "HOLD IT…" : "HOLD TO ACCUSE"}</span>
        </button>
        <p className="mt-3 text-[12px] text-cream/60">There's no taking it back.</p>
      </div>
    </div>
  );
}
