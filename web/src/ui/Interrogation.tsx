import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronLeft, Layers, Paperclip, X } from "lucide-react";
import type { GameState } from "../game/state";
import { QUICK_QUESTIONS, classifyIntent, type Intent } from "../game/responder";
import { Pawn, Portrait } from "./Portrait";
import { ClueCard } from "./ClueCard";
import { ROOM_ICON, Stamp, TAG_LABEL, Typewriter, haptic, humanize } from "./common";

export function Interrogation({
  game,
  suspectId,
  presetClueId,
  thinking,
  outOfTime,
  onAsk,
  onClose,
}: {
  game: GameState;
  suspectId: string;
  presetClueId?: string;
  thinking: boolean;
  outOfTime: boolean;
  onAsk: (text: string, intent: Intent, clueId?: string) => void;
  onClose: () => void;
}) {
  const c = game.caseData;
  const s = c.suspects.find((x) => x.id === suspectId)!;
  const chat = game.chats[suspectId] ?? [];
  const [attached, setAttached] = useState<string | undefined>(presetClueId);
  const [tray, setTray] = useState(false);
  const [input, setInput] = useState("");
  const [animatedId, setAnimatedId] = useState<string | null>(null);
  const seen = useRef(new Set(chat.map((e) => e.id)));
  const scroller = useRef<HTMLDivElement>(null);
  const room = c.rooms.find((r) => r.id === game.at)!;
  const RoomIcon = ROOM_ICON[room.id];
  const last = chat[chat.length - 1];
  const mood = last?.event === "alibi_broken" || last?.event === "rattled" ? "shake" : "";

  useEffect(() => {
    if (last && !seen.current.has(last.id)) {
      seen.current.add(last.id);
      if (last.role === "them") setAnimatedId(last.id);
    }
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: 1e6, behavior: "smooth" }));
  }, [chat.length, thinking]);

  const send = (text: string, intent?: Intent) => {
    if (!text.trim() || thinking || outOfTime) return;
    onAsk(text.trim(), intent ?? (attached ? "evidence" : classifyIntent(text)), attached);
    setAttached(undefined);
    setInput("");
  };
  const attachedClue = attached ? c.clues.find((k) => k.id === attached) : undefined;

  return (
    <div className="stage fade z-30">
      {/* spotlight header with the guest's pawn */}
      <div className="glass relative overflow-hidden border-b-[3px] border-umber">
        <div className="absolute inset-0" style={{ background: `radial-gradient(70% 120% at 72% 10%, ${s.color}66, transparent 70%)` }} />
        <div className="pt-safe relative px-4 pb-3">
          <div className="flex items-center justify-between">
            <button onClick={onClose} className="btn btn-cream flex h-10 items-center gap-0.5 pr-3 pl-1.5 text-[15px]" aria-label="Back">
              <ChevronLeft className="h-5 w-5" strokeWidth={3} /> Board
            </button>
            <span className="game flex items-center gap-1.5 rounded-full border-2 border-umber bg-black/25 px-3 py-1 text-[12px] text-cream">
              <RoomIcon className="h-3.5 w-3.5" /> {room.name.toUpperCase()}
            </span>
          </div>
          <div className="mt-2 flex items-end gap-4">
            <div className="flex-1 pb-1">
              <p className="game text-[12px] tracking-[.14em] text-mustard uppercase">{s.role}</p>
              <h2 className="display text-[30px] leading-[1.02] font-black text-cream">{s.name}</h2>
              <p className="mt-1 text-[12px] leading-snug text-cream/70 italic">Always with the {s.signature_item}</p>
            </div>
            <div className={`-mb-3 ${mood}`} key={last?.id}>
              <Pawn suspect={s} size={70} className="bob" />
            </div>
          </div>
        </div>
      </div>

      {/* transcript */}
      <div ref={scroller} className="scroll flex-1 px-4 pt-4 pb-4">
        {chat.length === 0 && (
          <div className="pop mx-auto mt-4 max-w-[30ch] text-center">
            <p className="display text-[22px] font-bold text-cream italic">“Ask what you like, detective.”</p>
            <p className="mt-3 text-[13px] text-cream/60">Questions cost 5 minutes. Show evidence to test their story.</p>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {chat.map((e) =>
            e.role === "you" ? (
              <div key={e.id} className="rise flex flex-col items-end gap-1.5">
                {e.clueId && (
                  <div className="game flex items-center gap-1.5 rounded-lg border-2 border-umber bg-cream px-2 py-0.5 text-[12px] text-umber">
                    <Paperclip className="h-3 w-3" /> {c.clues.find((k) => k.id === e.clueId)?.title}
                  </div>
                )}
                <div className="max-w-[80%] rounded-[18px] rounded-br-[4px] border-[2.5px] border-umber bg-mustard px-4 py-2.5 text-[15px] leading-snug font-semibold text-umber shadow-[0_3px_0_#2a1a10]">
                  {e.text}
                </div>
              </div>
            ) : (
              <div key={e.id} className="rise flex flex-col gap-1">
                {e.event && <Stamp event={e.event} />}
                <div className="flex items-end gap-2">
                  <Portrait suspect={s} size={34} />
                  <div className="paper max-w-[82%] !rounded-[18px] !rounded-bl-[4px] px-4 py-3 !shadow-[0_3px_0_#2a1a10]">
                    <p className="display text-[16.5px] leading-snug font-semibold">
                      {animatedId === e.id ? <Typewriter text={humanize(e.text)} onDone={() => setAnimatedId(null)} /> : humanize(e.text)}
                    </p>
                  </div>
                </div>
                {e.tag && (
                  <p className="game ml-11 text-[11px] tracking-wide text-cream/50 uppercase">
                    🧠 {TAG_LABEL[e.tag] ?? e.tag.replace(/_/g, " ")}
                    {e.source === "webgpu" ? " · on-device LLM" : ""}
                  </p>
                )}
              </div>
            )
          )}
          {thinking && (
            <div className="flex items-end gap-2">
              <Portrait suspect={s} size={34} />
              <div className="paper typing !rounded-[18px] !rounded-bl-[4px] px-4 py-2.5 text-[20px] leading-none">
                <span>•</span>
                <span>•</span>
                <span>•</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* composer */}
      <div className="glass pb-safe border-t-[3px] border-umber pt-3">
        {outOfTime ? (
          <p className="game px-5 pb-2 text-center text-[16px] text-blood">MIDNIGHT — NO MORE QUESTIONS</p>
        ) : (
          <>
            {attachedClue && (
              <div className="mx-4 mb-2.5 flex items-center gap-2 rounded-xl border-[2.5px] border-umber bg-cream py-1.5 pr-1.5 pl-3 text-umber">
                <Paperclip className="h-4 w-4 flex-none" />
                <span className="game flex-1 truncate text-[14px]">{attachedClue.title}</span>
                <button onClick={() => setAttached(undefined)} className="flex h-7 w-7 items-center justify-center rounded-full bg-umber/10" aria-label="Remove">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <div className="scroll flex gap-2 overflow-x-auto px-4 pt-0.5 pb-3.5">
              {attachedClue ? (
                <button onClick={() => send("What do you make of this?", "evidence")} disabled={thinking} className="btn btn-red h-11 flex-none px-4 text-[15px]">
                  SHOW IT: “Explain this!”
                </button>
              ) : (
                <>
                  <button
                    onClick={() => (haptic(5), setTray(true))}
                    disabled={game.clues.length === 0}
                    className="btn btn-red flex h-11 flex-none items-center gap-1.5 px-3.5 text-[15px]"
                  >
                    <Layers className="h-4 w-4" strokeWidth={2.6} /> Show card
                  </button>
                  {QUICK_QUESTIONS.map((q) => (
                    <button key={q.intent} onClick={() => send(q.text, q.intent)} disabled={thinking} className="btn btn-cream h-11 flex-none px-3.5 text-[15px]">
                      {q.label}
                    </button>
                  ))}
                </>
              )}
            </div>
            <form
              className="flex items-center gap-2 px-4"
              onSubmit={(ev) => {
                ev.preventDefault();
                send(input);
              }}
            >
              <input
                value={input}
                onChange={(ev) => setInput(ev.target.value)}
                placeholder={`Ask ${s.name} anything…`}
                className="h-12 flex-1 rounded-2xl border-[2.5px] border-umber bg-cream px-4 font-semibold text-umber outline-none placeholder:font-normal placeholder:text-umber/45"
                enterKeyHint="send"
              />
              <button type="submit" disabled={!input.trim() || thinking} className="btn btn-mustard flex h-12 w-12 flex-none items-center justify-center" aria-label="Send">
                <ArrowUp className="h-6 w-6" strokeWidth={3} />
              </button>
            </form>
          </>
        )}
      </div>

      {tray && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end">
          <button aria-label="Close" className="fade absolute inset-0 bg-black/55" onClick={() => setTray(false)} />
          <div className="sheet-up paper pb-safe relative max-h-[75dvh] !rounded-b-none !rounded-t-[28px] px-5 pt-4">
            <p className="game text-[14px] tracking-wider uppercase">Show a card to {s.name}</p>
            <div className="scroll mt-3 grid max-h-[60dvh] grid-cols-2 gap-3 pb-3">
              {c.clues
                .filter((k) => game.clues.includes(k.id))
                .map((k) => (
                  <button
                    key={k.id}
                    className="press text-left"
                    onClick={() => {
                      haptic(8);
                      setAttached(k.id);
                      setTray(false);
                    }}
                  >
                    <ClueCard clue={k} caseData={c} compact tall />
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
