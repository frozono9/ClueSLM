import { useEffect, useRef, useState } from "react";
import { Bell, Footprints, Menu, NotebookPen, Users, Layers } from "lucide-react";
import type { GameState, Lead, Mark } from "../game/state";
import { ASK_COST, MAX_MINUTES, MOVE_COST, clockLabel, eventFor, wander } from "../game/state";
import { answer, type Intent } from "../game/responder";
import { webLLMService } from "../engine/webllm";
import { WEAPONS } from "../engine/generator";
import { Portrait } from "./Portrait";
import { ClueCard, CardBack, clueFact } from "./ClueCard";
import { Interrogation } from "./Interrogation";
import { Meeting } from "./Meeting";
import { Board } from "./Board";
import { ROOM_ICON, Sheet, haptic } from "./common";

type SetGame = (fn: (g: GameState) => GameState) => void;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addLead = (leads: Lead[], lead: Lead) => (leads.some((l) => l.id === lead.id) ? leads : [...leads, lead]);

export function Game({
  game,
  setGame,
  onMenu,
  onVerdict,
}: {
  game: GameState;
  setGame: SetGame;
  onMenu: () => void;
  onVerdict: () => void;
}) {
  const c = game.caseData;
  const [sheet, setSheet] = useState<null | "room" | "guests" | "cards" | "notes">(null);
  const [clueSheet, setClueSheet] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{ clueId: string | null; roomId: string } | null>(null);
  const [talkingTo, setTalkingTo] = useState<{ id: string; clueId?: string } | null>(null);
  const [meeting, setMeeting] = useState(false);
  const [thinking, setThinking] = useState<string | null>(null);
  const [walking, setWalking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const afterReveal = useRef<(() => void) | null>(null);

  const left = MAX_MINUTES - game.minutes;
  const outOfTime = left <= 0;
  const name = (id: string) => c.suspects.find((s) => s.id === id)!.name;
  const roomName = (id: string) => c.rooms.find((r) => r.id === id)!.name;
  const here = c.suspects.filter((s) => game.positions[s.id] === game.at);

  const say = (t: string) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    if (outOfTime && !talkingTo && !reveal && !walking) setMeeting(true);
  }, [outOfTime, talkingTo, reveal, walking]);

  /** Walk to a room; arriving in an unsearched room searches it. */
  const walkTo = async (roomId: string, then?: () => void, pin?: string) => {
    if (walking) return;
    if (roomId === game.at) {
      then ? then() : setSheet("room");
      return;
    }
    if (outOfTime) return;
    haptic(6);
    setSheet(null);
    setWalking(true);
    const before = game.positions;
    const firstVisit = !game.searched.includes(roomId);
    const clue = firstVisit ? c.clues.find((k) => k.room_id === roomId) ?? null : null;
    let moved: string[] = [];
    setGame((g) => {
      const positions = wander(g);
      if (pin) positions[pin] = roomId;
      moved = c.suspects.filter((s) => positions[s.id] !== before[s.id]).map((s) => s.id);
      let leads = g.leads;
      if (clue) {
        const fact = clueFact(clue, g.caseData);
        if (fact) leads = addLead(leads, { id: `f-${clue.id}`, text: fact, kind: "fact" });
      }
      return {
        ...g,
        at: roomId,
        minutes: g.minutes + MOVE_COST,
        positions,
        searched: firstVisit ? [...g.searched, roomId] : g.searched,
        clues: clue ? [...g.clues, clue.id] : g.clues,
        leads,
      };
    });
    await sleep(950);
    setWalking(false);
    if (moved.length) say(moved.length === 1 ? `${name(moved[0])} wandered off…` : `${moved.length} guests wandered off…`);
    if (firstVisit) {
      haptic(clue ? [10, 40, 20] : 8);
      afterReveal.current = then ?? null;
      setReveal({ clueId: clue?.id ?? null, roomId });
    } else if (then) then();
    else setSheet("room");
  };

  const ask = async (sid: string, text: string, intent: Intent, clueId?: string) => {
    if (thinking || outOfTime) return;
    const clue = clueId ? c.clues.find((k) => k.id === clueId) ?? null : null;
    haptic(6);
    setGame((g) => ({
      ...g,
      minutes: g.minutes + ASK_COST,
      chats: { ...g.chats, [sid]: [...(g.chats[sid] ?? []), { id: `q${Date.now()}`, role: "you", text, clueId }] },
    }));
    setThinking(sid);
    const pause = sleep(650 + Math.random() * 700);
    const mems = game.memories[sid] ?? [];
    let output;
    let source: "webgpu" | "engine" = "engine";
    try {
      if (webLLMService.isReady()) {
        output = (await webLLMService.interrogate(c, sid, text, clue, mems)).output;
        source = "webgpu";
      }
    } catch {
      /* fall back to the built-in mind */
    }
    if (!output) output = answer(c, sid, text, clue, mems, intent);
    await pause;
    const event = eventFor(output, clue?.fact_type);
    if (event === "retracted" || event === "alibi_broken") haptic([20, 60, 30]);

    setGame((g) => {
      const memories = structuredClone(g.memories);
      const bu = output.belief_update;
      if (bu) {
        const m = memories[sid]?.find((x) => x.id === bu.memory_id);
        if (m) m.confidence = bu.new_confidence;
      }
      const cd = g.caseData;
      const framed = cd.suspects.find((s) => s.id === cd.framed_innocent_id)!;
      let leads = g.leads;
      if (event === "retracted" && sid === cd.partial_witness_id)
        leads = addLead(leads, {
          id: "b-partial",
          kind: "breakthrough",
          text: `${name(sid)} retracts: the figure in the ${framed.signature_item} was ${name(cd.culprit_id)}, not ${framed.name}.`,
        });
      if (event === "retracted" && sid === cd.hearsay_witness_id)
        leads = addLead(leads, { id: "b-hearsay", kind: "breakthrough", text: `${name(sid)} withdraws the rumour about ${framed.name}.` });
      if (event === "alibi_broken")
        leads = addLead(leads, {
          id: "b-alibi",
          kind: "breakthrough",
          text: `${name(sid)}'s alibi is a lie — nobody was in the ${roomName(cd.fake_alibi_room)} at 8:30.`,
        });
      if (intent === "alibi" && !clue && sid === cd.culprit_id)
        leads = addLead(leads, { id: `c-${sid}`, kind: "claim", text: `${name(sid)} claims to have been alone in the ${roomName(cd.fake_alibi_room)}.` });
      if (intent === "witness" && !clue && sid === cd.partial_witness_id && !event)
        leads = addLead(leads, {
          id: `c-${sid}-saw`,
          kind: "claim",
          text: `${name(sid)} saw someone in the ${framed.signature_item} leave the ${roomName(cd.murder_room)}.`,
        });
      return {
        ...g,
        memories,
        leads,
        chats: {
          ...g.chats,
          [sid]: [...(g.chats[sid] ?? []), { id: `a${Date.now()}`, role: "them", text: output.dialogue, tag: output.reasoning_tag, event, source }],
        },
      };
    });
    setThinking(null);
  };

  const cycleMark = (sid: string) => {
    const order: Mark[] = ["none", "suspicious", "cleared", "guilty"];
    haptic(5);
    setGame((g) => ({ ...g, marks: { ...g.marks, [sid]: order[(order.indexOf(g.marks[sid]) + 1) % order.length] } }));
  };
  const toggleCross = (key: string) => {
    haptic(5);
    setGame((g) => ({ ...g, crossed: g.crossed.includes(key) ? g.crossed.filter((k) => k !== key) : [...g.crossed, key] }));
  };

  const pct = Math.max(0, left / MAX_MINUTES);

  return (
    <div className="stage">
      {/* HUD */}
      <header className="pt-safe glass z-20 border-b-[3px] border-umber px-4 pb-3 shadow-[0_6px_16px_rgba(0,0,0,.35)]">
        <div className="flex items-center gap-3">
          <button onClick={onMenu} className="btn btn-cream flex h-10 w-10 items-center justify-center !rounded-xl" aria-label="Menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="game truncate text-[11px] tracking-[.12em] text-mustard/80 uppercase">Case Nº {c.seed}</p>
            <p className="display truncate text-[18px] leading-tight font-black text-cream">{c.title}</p>
          </div>
          <div className={`paper flex flex-col items-center !rounded-xl px-2.5 py-1 ${left <= 30 ? "!bg-red !text-cream" : ""}`}>
            <span className="game text-[20px] leading-none tabular-nums">{clockLabel(game.minutes)}</span>
            <span className="game text-[9px] tracking-wider opacity-70">{game.minutes >= MAX_MINUTES ? "MIDNIGHT" : "PM"}</span>
          </div>
        </div>
        <div className="mt-2.5 h-3 overflow-hidden rounded-full border-2 border-umber bg-umber/60">
          <div
            className="h-full rounded-full transition-[width] duration-700"
            style={{ width: `${pct * 100}%`, background: pct < 0.2 ? "#d63a2f" : "linear-gradient(90deg,#f2c14e,#ffd56a)" }}
          />
        </div>
      </header>

      {/* Board */}
      <main className="relative flex-1 px-3 py-3" style={{ containerType: "size" }}>
        <div className="mx-auto aspect-[360/500] w-[min(100cqw,calc(100cqh*0.72))]">
          <Board game={game} walking={walking} onRoom={(id) => walkTo(id)} onTable={() => (haptic(12), setMeeting(true))} />
        </div>
        {toast && (
          <div className="pop pointer-events-none absolute right-0 bottom-4 left-0 flex justify-center px-6">
            <div className="paper game !rounded-full px-4 py-1.5 text-[13px]">{toast}</div>
          </div>
        )}
      </main>

      {/* Action bar */}
      <nav className="glass pb-safe z-20 border-t-[3px] border-umber px-3 pt-3">
        <div className="grid grid-cols-[1fr_1fr_1.35fr_1fr] gap-2.5">
          <ActionButton icon={Users} label="Guests" onClick={() => setSheet("guests")} badge={here.length || undefined} />
          <ActionButton icon={Layers} label="Cards" onClick={() => setSheet("cards")} badge={game.clues.length || undefined} />
          <button
            onClick={() => (haptic(12), setMeeting(true))}
            className={`btn btn-red flex h-[60px] flex-col items-center justify-center ${outOfTime ? "glow-pulse" : ""}`}
          >
            <Bell className="h-6 w-6" strokeWidth={2.6} />
            <span className="text-[13px] leading-none">MEETING</span>
          </button>
          <ActionButton icon={NotebookPen} label="Notes" onClick={() => setSheet("notes")} badge={game.leads.length || undefined} />
        </div>
      </nav>

      {/* Sheets */}
      <Sheet open={sheet === "room"} onClose={() => setSheet(null)}>
        <RoomSheet
          game={game}
          onTalk={(id) => {
            setSheet(null);
            setTalkingTo({ id });
          }}
          onClue={(id) => setClueSheet(id)}
        />
      </Sheet>
      <Sheet open={sheet === "guests"} onClose={() => setSheet(null)}>
        <GuestsSheet
          game={game}
          outOfTime={outOfTime}
          onTalk={(id) => {
            setSheet(null);
            setTalkingTo({ id });
          }}
          onWalk={(id) => walkTo(game.positions[id], () => setTalkingTo({ id }), id)}
        />
      </Sheet>
      <Sheet open={sheet === "cards"} onClose={() => setSheet(null)}>
        <CardsSheet game={game} onClue={(id) => setClueSheet(id)} />
      </Sheet>
      <Sheet open={sheet === "notes"} onClose={() => setSheet(null)} tall>
        <NotesSheet game={game} onMark={cycleMark} onCross={toggleCross} />
      </Sheet>

      <Sheet open={!!clueSheet} onClose={() => setClueSheet(null)}>
        {clueSheet && (
          <div className="pt-1 pb-4">
            <ClueCard clue={c.clues.find((k) => k.id === clueSheet)!} caseData={c} />
            <p className="game mt-6 text-[13px] tracking-wider uppercase opacity-70">Show it to someone in the {roomName(game.at)}</p>
            {here.length === 0 ? (
              <p className="mt-2 text-[14px] opacity-70">Nobody's here. Walk to a room with a guest first.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3">
                {here.map((s) => (
                  <button
                    key={s.id}
                    disabled={outOfTime}
                    onClick={() => {
                      const id = clueSheet;
                      setClueSheet(null);
                      setSheet(null);
                      setTalkingTo({ id: s.id, clueId: id });
                    }}
                    className="press flex flex-col items-center gap-1 disabled:opacity-40"
                  >
                    <Portrait suspect={s} size={58} />
                    <span className="game text-[12px]">{s.name.split(" ").slice(-1)[0]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Sheet>

      {reveal && (
        <SearchReveal
          game={game}
          reveal={reveal}
          onClose={() => {
            setReveal(null);
            const next = afterReveal.current;
            afterReveal.current = null;
            if (next) next();
            else setSheet("room");
          }}
        />
      )}

      {talkingTo && (
        <Interrogation
          game={game}
          suspectId={talkingTo.id}
          presetClueId={talkingTo.clueId}
          thinking={thinking === talkingTo.id}
          outOfTime={outOfTime}
          onAsk={(text, intent, clueId) => ask(talkingTo.id, text, intent, clueId)}
          onClose={() => setTalkingTo(null)}
        />
      )}

      {meeting && (
        <Meeting
          game={game}
          setGame={setGame}
          forced={outOfTime}
          onClose={() => setMeeting(false)}
          onDone={() => {
            setMeeting(false);
            onVerdict();
          }}
        />
      )}
    </div>
  );
}

function ActionButton({ icon: Icon, label, onClick, badge }: { icon: typeof Users; label: string; onClick: () => void; badge?: number }) {
  return (
    <button onClick={() => (haptic(5), onClick())} className="btn btn-cream relative flex h-[60px] flex-col items-center justify-center gap-0.5">
      <Icon className="h-[22px] w-[22px]" strokeWidth={2.4} />
      <span className="text-[13px] leading-none">{label}</span>
      {badge ? (
        <span className="game absolute -top-2 -right-2 min-w-[22px] rounded-full border-2 border-umber bg-mustard px-1 text-[12px] leading-[18px] text-umber">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

/* ------------------------------------------------------------------ */

function RoomSheet({ game, onTalk, onClue }: { game: GameState; onTalk: (id: string) => void; onClue: (id: string) => void }) {
  const c = game.caseData;
  const room = c.rooms.find((r) => r.id === game.at)!;
  const Icon = ROOM_ICON[room.id];
  const clue = c.clues.find((k) => k.room_id === room.id && game.clues.includes(k.id));
  const here = c.suspects.filter((s) => game.positions[s.id] === room.id);
  return (
    <div className="pt-1 pb-4">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[2.5px] border-umber bg-mustard">
          <Icon className="h-6 w-6" strokeWidth={2.4} />
        </div>
        <div>
          <p className="game text-[11px] tracking-[.14em] uppercase opacity-60">You are in the</p>
          <h3 className="display text-[28px] leading-none font-black">{room.name}</h3>
        </div>
      </div>
      <p className="display mt-3 text-[15px] leading-snug italic opacity-80">{room.description}</p>

      <p className="game mt-5 text-[13px] tracking-wider uppercase opacity-70">Who's here</p>
      {here.length === 0 ? (
        <p className="mt-2 text-[14px] opacity-70">Nobody. Guests wander — check the Guests list to find them.</p>
      ) : (
        <div className="mt-2 flex flex-col gap-2.5">
          {here.map((s) => (
            <button key={s.id} onClick={() => onTalk(s.id)} className="btn btn-cream flex items-center gap-3 p-2.5 pr-4 text-left">
              <Portrait suspect={s} size={46} />
              <div className="flex-1">
                <p className="text-[17px] leading-tight">{s.name}</p>
                <p className="font-sans text-[12px] opacity-60">{s.role}</p>
              </div>
              <span className="rounded-lg border-2 border-umber bg-mustard px-2.5 py-1 text-[13px]">Question</span>
            </button>
          ))}
        </div>
      )}

      <p className="game mt-5 text-[13px] tracking-wider uppercase opacity-70">Found here</p>
      {clue ? (
        <button onClick={() => onClue(clue.id)} className="press mt-2 w-full text-left">
          <ClueCard clue={clue} caseData={c} compact />
        </button>
      ) : (
        <p className="mt-2 text-[14px] opacity-70">Nothing but dust.</p>
      )}
    </div>
  );
}

function GuestsSheet({
  game,
  outOfTime,
  onTalk,
  onWalk,
}: {
  game: GameState;
  outOfTime: boolean;
  onTalk: (id: string) => void;
  onWalk: (id: string) => void;
}) {
  const c = game.caseData;
  return (
    <div className="pt-1 pb-4">
      <h3 className="display text-[28px] leading-none font-black">The Guests</h3>
      <p className="mt-1 text-[13px] opacity-70">You can only question someone in the same room.</p>
      <div className="mt-4 flex flex-col gap-2.5">
        {c.suspects.map((s) => {
          const r = c.rooms.find((x) => x.id === game.positions[s.id])!;
          const sameRoom = r.id === game.at;
          const chat = game.chats[s.id] ?? [];
          const broken = chat.find((e) => e.event === "retracted" || e.event === "alibi_broken");
          return (
            <div key={s.id} className="flex items-center gap-3 rounded-2xl border-[2.5px] border-umber bg-cream-deep/40 p-2.5">
              <Portrait suspect={s} size={52} dim={game.marks[s.id] === "cleared"} />
              <div className="min-w-0 flex-1">
                <p className="game truncate text-[16px] leading-tight">{s.name}</p>
                <p className="truncate text-[12px] opacity-70">
                  {s.role} · {sameRoom ? "here with you" : `in the ${r.name}`}
                </p>
                {broken && (
                  <p className={`game mt-0.5 text-[11px] uppercase ${broken.event === "alibi_broken" ? "text-red" : "text-[#1f8a5a]"}`}>
                    {broken.event === "alibi_broken" ? "Alibi broken" : "Story changed"}
                  </p>
                )}
              </div>
              {sameRoom ? (
                <button onClick={() => onTalk(s.id)} className="btn btn-mustard h-10 px-3 text-[14px]">
                  Talk
                </button>
              ) : (
                <button disabled={outOfTime} onClick={() => onWalk(s.id)} className="btn btn-cream flex h-10 items-center gap-1 px-3 text-[14px]">
                  <Footprints className="h-4 w-4" /> Go
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CardsSheet({ game, onClue }: { game: GameState; onClue: (id: string) => void }) {
  const c = game.caseData;
  return (
    <div className="pt-1 pb-4">
      <h3 className="display text-[28px] leading-none font-black">Evidence</h3>
      <p className="mt-1 text-[13px] opacity-70">
        {game.clues.length} of {c.clues.length} found. One is a red herring.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {c.clues.map((k) =>
          game.clues.includes(k.id) ? (
            <button key={k.id} onClick={() => onClue(k.id)} className="press text-left">
              <ClueCard clue={k} caseData={c} compact tall />
            </button>
          ) : (
            <CardBack key={k.id} />
          )
        )}
      </div>
    </div>
  );
}

function NotesSheet({ game, onMark, onCross }: { game: GameState; onMark: (id: string) => void; onCross: (k: string) => void }) {
  const c = game.caseData;
  const symbol = (m: Mark) => ({ none: "", suspicious: "?", cleared: "✕", guilty: "★" })[m];
  return (
    <div className="type pt-1 pb-6">
      <div className="flex items-baseline justify-between border-b-2 border-red pb-1">
        <h3 className="display text-[26px] font-black text-red">DETECTIVE'S NOTES</h3>
        <span className="text-[12px] opacity-60">Nº {c.seed}</span>
      </div>

      <Section title="SUSPECTS" hint="tap: ? → ✕ → ★">
        {c.suspects.map((s) => (
          <Row key={s.id} onClick={() => onMark(s.id)} mark={symbol(game.marks[s.id])} struck={game.marks[s.id] === "cleared"}>
            <span className="mr-2 inline-block h-3 w-3 rounded-full border-2 border-umber align-[-1px]" style={{ background: s.color }} />
            {s.name}
          </Row>
        ))}
      </Section>
      <Section title="WEAPONS" hint="tap to cross off">
        {WEAPONS.map((w) => (
          <Row key={w} onClick={() => onCross(w)} mark={game.crossed.includes(w) ? "✕" : ""} struck={game.crossed.includes(w)}>
            {w}
          </Row>
        ))}
      </Section>
      <Section title="ROOMS" hint="tap to cross off">
        {c.rooms.map((r) => (
          <Row key={r.id} onClick={() => onCross(r.id)} mark={game.crossed.includes(r.id) ? "✕" : ""} struck={game.crossed.includes(r.id)}>
            {r.name}
          </Row>
        ))}
      </Section>

      <Section title="CASE LOG">
        {game.leads.length === 0 ? (
          <p className="py-2 text-[14px] opacity-60">Nothing yet. Search rooms. Question guests.</p>
        ) : (
          game.leads.map((l) => (
            <p key={l.id} className="border-b border-[#9cb6d8] py-2 text-[14px] leading-snug">
              <span className={l.kind === "breakthrough" ? "text-red" : "opacity-60"}>
                {l.kind === "breakthrough" ? "!! " : l.kind === "claim" ? "“ " : "• "}
              </span>
              {l.text}
            </p>
          ))
        )}
      </Section>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between">
        <p className="game text-[14px] tracking-[.12em] text-red">{title}</p>
        {hint && <p className="text-[11px] opacity-50">{hint}</p>}
      </div>
      <div className="mt-1 border-t border-[#9cb6d8]">{children}</div>
    </div>
  );
}

function Row({ children, onClick, mark, struck }: { children: React.ReactNode; onClick: () => void; mark: string; struck: boolean }) {
  return (
    <button onClick={onClick} className="flex min-h-11 w-full items-center border-b border-[#9cb6d8] text-left">
      <span className={`flex-1 text-[15px] ${struck ? "line-through opacity-45" : ""}`}>{children}</span>
      <span className="flex h-8 w-8 items-center justify-center border-l-2 border-red/50 text-[20px] text-red">{mark}</span>
    </button>
  );
}

function SearchReveal({ game, reveal, onClose }: { game: GameState; reveal: { clueId: string | null; roomId: string }; onClose: () => void }) {
  const c = game.caseData;
  const clue = reveal.clueId ? c.clues.find((k) => k.id === reveal.clueId)! : null;
  const room = c.rooms.find((r) => r.id === reveal.roomId)!;
  return (
    <div className="fade fixed inset-0 z-50 flex flex-col bg-black/75 backdrop-blur-[3px]" onClick={onClose}>
      <div className="pt-safe flex flex-1 flex-col items-center justify-center px-6">
        {clue ? (
          <>
            <p className="game pop text-[34px] leading-none text-mustard outline-text">EVIDENCE!</p>
            <p className="game mt-2 text-[13px] tracking-wider text-cream/80 uppercase">Found in the {room.name}</p>
            <ClueCard clue={clue} caseData={c} className="flip-in mt-5 w-full max-w-sm" />
            {clueFact(clue, c) && (
              <p className="rise mt-5 max-w-sm text-center text-[14px] leading-snug text-cream/85" style={{ animationDelay: "500ms" }}>
                <span className="game text-mustard">NOTED · </span>
                {clueFact(clue, c)}
              </p>
            )}
          </>
        ) : (
          <div className="pop text-center">
            <p className="game text-[34px] leading-none text-cream outline-text">NOTHING HERE</p>
            <p className="mt-3 text-[15px] text-cream/80">You turn the {room.name} upside down. Just dust.</p>
          </div>
        )}
      </div>
      <div className="pb-safe px-6">
        <button className="btn btn-mustard h-14 w-full text-[18px]" onClick={onClose}>
          CONTINUE
        </button>
      </div>
    </div>
  );
}
