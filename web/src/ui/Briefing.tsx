import { Bell, Footprints, Layers, MessageCircle } from "lucide-react";
import type { GameState } from "../game/state";
import { Pawn } from "./Portrait";

export function Briefing({ game, onBegin }: { game: GameState; onBegin: () => void }) {
  const c = game.caseData;
  const steps = [
    { icon: Footprints, color: "btn-mustard", title: "Explore", body: "Tap a room to walk there. New rooms get searched for evidence cards." },
    { icon: MessageCircle, color: "btn-cream", title: "Question", body: "Talk to guests in your room. They remember only what they saw — and one lies." },
    { icon: Layers, color: "btn-red", title: "Show cards", body: "The right evidence to the right guest makes their story crack." },
    { icon: Bell, color: "btn-red", title: "Call a meeting", body: "Gather everyone, hear them out, watch them vote — then make your accusation." },
  ];
  return (
    <div className="stage">
      <div className="scroll pt-safe flex-1 px-5 pb-4">
        {/* the case folder */}
        <div className="pop relative mt-4">
          <div className="absolute -top-3 left-6 h-6 w-28 rounded-t-xl border-[2.5px] border-b-0 border-umber bg-[#e3c27a]" />
          <div className="paper relative !rounded-[20px] !bg-[#efd690] px-5 pt-5 pb-5" style={{ background: "linear-gradient(180deg,#f2d98f,#e3c27a)" }}>
            <div className="absolute top-4 right-4 rotate-[8deg] rounded-md border-[3px] border-red px-2 py-0.5">
              <span className="game text-[14px] tracking-wider text-red">CONFIDENTIAL</span>
            </div>
            <p className="game text-[12px] tracking-[.14em] uppercase opacity-60">Case Nº {c.seed}</p>
            <h1 className="display mt-1 max-w-[12ch] text-[34px] leading-[1] font-black">{c.title}</h1>
            <div className="mt-4 rounded-xl border-2 border-umber/60 bg-cream/70 p-3.5">
              <p className="type text-[15px] leading-relaxed">
                VICTIM: <b>{c.victim}</b>
                <br />
                FOUND: 8:41 pm
                <br />
                TIME OF DEATH: 8:30 pm
                <br />
                WEAPON: unknown · ROOM: unknown
              </p>
            </div>
            <p className="mt-3 text-[14px] leading-snug">
              The storm has cut the phone lines and flooded the road. The constable arrives at <b>midnight</b>. Nobody leaves.
            </p>
          </div>
        </div>

        <p className="game mt-7 text-[14px] tracking-[.14em] text-mustard uppercase">The suspects</p>
        <div className="mt-2 flex items-end justify-between px-1">
          {c.suspects.map((s, i) => (
            <div key={s.id} className="rise flex w-[18%] flex-col items-center text-center" style={{ animationDelay: `${i * 60}ms` }}>
              <div className="bob" style={{ animationDelay: `${i * 0.25}s` }}>
                <Pawn suspect={s} size={40} />
              </div>
              <p className="game mt-1.5 text-[11px] leading-tight text-cream">{s.name.replace("Dr. ", "Dr ").split(" ").slice(-1)[0]}</p>
              <p className="text-[10px] leading-tight text-cream/55">{s.role}</p>
            </div>
          ))}
        </div>

        <p className="game mt-7 text-[14px] tracking-[.14em] text-mustard uppercase">How to play</p>
        <div className="mt-3 flex flex-col gap-3">
          {steps.map((r, i) => (
            <div key={r.title} className="rise flex items-center gap-3.5" style={{ animationDelay: `${200 + i * 60}ms` }}>
              <div className={`btn ${r.color} flex h-12 w-12 flex-none items-center justify-center !shadow-[0_3px_0_#2a1a10]`}>
                <r.icon className="h-6 w-6" strokeWidth={2.4} />
              </div>
              <div>
                <p className="game text-[17px] text-cream">{r.title}</p>
                <p className="text-[13px] leading-snug text-cream/70">{r.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="pb-safe px-5 pt-3">
        <button onClick={onBegin} className="btn btn-mustard h-16 w-full text-[22px]">
          START INVESTIGATING
        </button>
      </div>
    </div>
  );
}
