import { useEffect, useState } from "react";
import { Cpu, Eye, Play, Plus, Share } from "lucide-react";
import { SUSPECTS } from "../engine/generator";
import { DETECTIVE, Pawn } from "./Portrait";

export function Title({
  hasSave,
  onContinue,
  onNew,
  onWatch,
  onLab,
}: {
  hasSave: boolean;
  onContinue: () => void;
  onNew: () => void;
  onWatch: () => void;
  onLab: () => void;
}) {
  const [standalone, setStandalone] = useState(true);
  useEffect(() => {
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  }, []);

  const cast = [SUSPECTS[0], SUSPECTS[1], DETECTIVE, SUSPECTS[2], SUSPECTS[3], SUSPECTS[4]];

  return (
    <div className="stage">
      <div className="pt-safe flex flex-1 flex-col px-5">
        {/* the box lid */}
        <div className="my-auto" />
        <div className="pop paper relative overflow-hidden !rounded-[26px] px-5 pt-6 pb-5 text-center">
          <div
            className="pointer-events-none absolute inset-0 opacity-[.12]"
            style={{ background: "repeating-linear-gradient(45deg,#d63a2f 0 10px,transparent 10px 20px)" }}
          />
          <div className="absolute inset-2.5 rounded-[18px] border-2 border-umber/40" />
          <div className="relative">
            <div className="mx-auto inline-block -rotate-2 rounded-lg border-[2.5px] border-umber bg-red px-3 py-1 shadow-[0_3px_0_#2a1a10]">
              <span className="game text-[12px] tracking-[.18em] text-cream">A GAME OF DEDUCTION</span>
            </div>
            <h1 className="display mt-4 text-[50px] leading-[.9] font-black text-umber italic">
              Minds in
              <br />
              the <span className="text-red">Mansion</span>
            </h1>
            <p className="mx-auto mt-3 max-w-[28ch] text-[14px] leading-snug text-umber/80">
              Five guests. Five imperfect memories. One of them is lying — catch them before midnight.
            </p>
            <div className="mt-5 flex items-end justify-center gap-1.5">
              {cast.map((s, i) => (
                <div key={s.id} className="bob" style={{ animationDelay: `${i * 0.2}s` }}>
                  <Pawn suspect={s} size={s.id === "detective" ? 46 : 38} />
                </div>
              ))}
            </div>
            <div className="mx-auto -mt-1 h-3 w-[86%] rounded-full bg-umber/15" />
          </div>
        </div>

        <div className="my-auto" />
        <div className="flex flex-col gap-3.5 pb-4">
          {hasSave && (
            <button onClick={onContinue} className="btn btn-mustard flex h-16 items-center justify-center gap-2 text-[22px]">
              <Play className="h-5 w-5 fill-current" /> CONTINUE
            </button>
          )}
          <button onClick={onNew} className="btn btn-red flex h-16 items-center justify-center gap-2 text-[22px]">
            <Plus className="h-6 w-6" strokeWidth={3} /> NEW CASE
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={onWatch} className="btn btn-cream flex h-13 items-center justify-center gap-2 py-3 text-[16px]">
              <Eye className="h-5 w-5" strokeWidth={2.4} /> Watch AIs
            </button>
            <button onClick={onLab} className="btn btn-cream flex h-13 items-center justify-center gap-2 py-3 text-[16px]">
              <Cpu className="h-5 w-5" strokeWidth={2.4} /> The model
            </button>
          </div>
          {!standalone && (
            <p className="mt-1 flex items-center justify-center gap-1.5 text-center text-[12px] text-cream/60">
              Play full screen: tap <Share className="h-3.5 w-3.5" /> → “Add to Home Screen”
            </p>
          )}
        </div>
      </div>
      <div className="pb-safe" />
    </div>
  );
}
