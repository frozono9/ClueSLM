import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, DoorOpen, Flower2, LampDesk, UtensilsCrossed, Wine, type LucideIcon } from "lucide-react";

export const haptic = (pattern: number | number[] = 8) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no-op */
  }
};

export const ROOM_ICON: Record<string, LucideIcon> = {
  conservatory: Flower2,
  study: LampDesk,
  dining: UtensilsCrossed,
  library: BookOpen,
  foyer: DoorOpen,
  cellar: Wine,
};

export const TAG_LABEL: Record<string, string> = {
  grounded_direct: "firsthand memory",
  qualified_partial: "admits it was only partial",
  attributed_hearsay: "names the hearsay source",
  retracted_on_evidence: "retracts on evidence",
  held_firm_red_herring: "sees through red herring",
  maintained_cover: "sticks to cover story",
  deflected_suspicion: "deflects suspicion",
};

export function Sheet({
  open,
  onClose,
  children,
  tall = false,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button aria-label="Close" className="fade absolute inset-0 bg-black/55" onClick={onClose} />
      <div
        className={`sheet-up paper relative flex flex-col !rounded-b-none !rounded-t-[28px] !border-b-0 ${tall ? "max-h-[92dvh]" : "max-h-[82dvh]"}`}
        style={{ boxShadow: "0 -12px 40px rgba(0,0,0,.5)" }}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1.5 w-12 rounded-full bg-umber/30" />
        </div>
        <div className="scroll pb-safe px-5">{children}</div>
      </div>
    </div>
  );
}

/** Turns the generator's 24h stamps ("20:30") into the way people talk ("8:30"). */
export const humanize = (text: string) =>
  text.replace(/\b(1[3-9]|2[0-3]):([0-5]\d)\b/g, (_, h, m) => `${Number(h) - 12}:${m}`);

/** Reveals text character by character, the way a suspect chooses their words. Time-based so throttled timers can't stall it. */
export function Typewriter({ text, cps = 90, onDone }: { text: string; cps?: number; onDone?: () => void }) {
  const [n, setN] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const k = Math.min(text.length, Math.floor(((performance.now() - t0) / 1000) * cps));
      setN(k);
      if (k >= text.length) done.current?.();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, cps]);
  return (
    <span>
      {text.slice(0, n)}
      <span className="opacity-0">{text.slice(n)}</span>
    </span>
  );
}

export function Stamp({ event }: { event: "retracted" | "alibi_broken" | "rattled" | "held_firm" }) {
  const cfg = {
    retracted: ["STORY CHANGED!", "#59d29b"],
    alibi_broken: ["ALIBI BROKEN!", "#ff5a4a"],
    rattled: ["RATTLED!", "#ff9a3d"],
    held_firm: ["NOT FOOLED", "#f6ead0"],
  }[event];
  return (
    <div className="flex justify-center py-2">
      <div className="stamp bg-black/30 px-3 py-1 text-[18px]" style={{ color: cfg[1] }}>
        {cfg[0]}
      </div>
    </div>
  );
}

export function Pill({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-dim ${className}`}>
      {children}
    </span>
  );
}
