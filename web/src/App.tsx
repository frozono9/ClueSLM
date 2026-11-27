import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Cpu, Home, Loader2, Play, RotateCcw, Zap } from "lucide-react";
import { type GameState, loadGame, newGame, saveGame } from "./game/state";
import { PRESET_WEBGPU_MODELS, webLLMService } from "./engine/webllm";
import { Title } from "./ui/Title";
import { Briefing } from "./ui/Briefing";
import { Game } from "./ui/Game";
import { Verdict } from "./ui/Verdict";
import { Sheet, haptic } from "./ui/common";

const Watch = lazy(() => import("./ui/Watch").then((m) => ({ default: m.Watch })));
const Lab = lazy(() => import("./ui/Lab").then((m) => ({ default: m.Lab })));

type Screen = "title" | "brief" | "game" | "verdict" | "watch" | "lab";

export function App() {
  const [game, setGameRaw] = useState<GameState | null>(() => loadGame());
  const [screen, setScreen] = useState<Screen>("title");
  const [menu, setMenu] = useState(false);

  const setGame = useCallback((fn: (g: GameState) => GameState) => {
    setGameRaw((g) => (g ? fn(g) : g));
  }, []);

  useEffect(() => {
    saveGame(game && !game.accusation ? game : null);
  }, [game]);

  const startNew = () => {
    haptic(10);
    setGameRaw(newGame());
    setScreen("brief");
  };

  return (
    <div className="grain">
      {screen === "title" && (
        <Title
          hasSave={!!game && !game.accusation}
          onContinue={() => setScreen("game")}
          onNew={startNew}
          onWatch={() => setScreen("watch")}
          onLab={() => setScreen("lab")}
        />
      )}
      {screen === "brief" && game && <Briefing game={game} onBegin={() => setScreen("game")} />}
      {screen === "game" && game && (
        <Game game={game} setGame={setGame} onMenu={() => setMenu(true)} onVerdict={() => setScreen("verdict")} />
      )}
      {screen === "verdict" && game?.accusation && <Verdict game={game} onNew={startNew} onHome={() => setScreen("title")} />}
      <Suspense fallback={<div className="stage" />}>
        {screen === "watch" && <Watch onBack={() => setScreen("title")} />}
        {screen === "lab" && <Lab onBack={() => setScreen("title")} />}
      </Suspense>

      <Sheet open={menu} onClose={() => setMenu(false)}>
        <GameMenu
          onResume={() => setMenu(false)}
          onBrief={() => {
            setMenu(false);
            setScreen("brief");
          }}
          onHome={() => {
            setMenu(false);
            setScreen("title");
          }}
          onRestart={() => {
            setMenu(false);
            startNew();
          }}
        />
      </Sheet>
    </div>
  );
}

function GameMenu({
  onResume,
  onBrief,
  onHome,
  onRestart,
}: {
  onResume: () => void;
  onBrief: () => void;
  onHome: () => void;
  onRestart: () => void;
}) {
  const supported = webLLMService.isWebGPUSupported();
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">(webLLMService.isReady() ? "ready" : "idle");
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState("");

  const load = async (id: string) => {
    setState("loading");
    setProgress(0);
    try {
      await webLLMService.loadModel(id, (p, t) => {
        setProgress(p);
        setMsg(t);
      });
      setState("ready");
    } catch (e) {
      setState("error");
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const items = [
    { icon: Play, label: "Resume", onClick: onResume },
    { icon: RotateCcw, label: "Reread the case file", onClick: onBrief },
    { icon: Home, label: "Save & quit to title", onClick: onHome },
  ];

  return (
    <div className="pt-2 pb-4">
      <div className="flex flex-col gap-3">
        {items.map((it, i) => (
          <button key={it.label} onClick={it.onClick} className={`btn ${i === 0 ? "btn-mustard" : "btn-cream"} flex h-14 w-full items-center gap-3 px-4 text-left text-[17px]`}>
            <it.icon className="h-5 w-5" strokeWidth={2.6} /> {it.label}
          </button>
        ))}
      </div>

      <p className="game mt-6 text-[13px] tracking-wider uppercase opacity-70">The guests' minds</p>
      <div className="mt-2 rounded-2xl border-[2.5px] border-umber bg-cream-deep/40 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border-[2.5px] border-umber bg-mustard">
            {state === "ready" ? <Cpu className="h-5 w-5" /> : <Zap className="h-5 w-5" />}
          </div>
          <div className="flex-1">
            <p className="game text-[17px]">{state === "ready" ? "On-device LLM" : "Built-in engine"}</p>
            <p className="mt-0.5 text-[13px] leading-snug opacity-75">
              {state === "ready"
                ? `${webLLMService.getModelId()} is answering on your GPU. Slower, less predictable, more alive.`
                : "Instant and offline. Follows the same epistemic rules the model was trained on."}
            </p>
          </div>
        </div>
        {state !== "ready" &&
          (supported ? (
            <div className="mt-4 flex flex-col gap-2">
              {state === "loading" ? (
                <div>
                  <div className="h-3 overflow-hidden rounded-full border-2 border-umber bg-umber/10">
                    <div className="h-full bg-mustard transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-[12px] opacity-70">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span className="line-clamp-2">{msg || "Loading weights…"}</span>
                  </p>
                </div>
              ) : (
                PRESET_WEBGPU_MODELS.map((m) => (
                  <button key={m.id} onClick={() => load(m.id)} className="btn btn-cream h-11 px-4 text-left text-[14px]">
                    Load {m.label}
                  </button>
                ))
              )}
              {state === "error" && <p className="text-[12px] text-red">{msg}</p>}
            </div>
          ) : (
            <p className="mt-3 text-[12px] opacity-70">This browser doesn't expose WebGPU, so the built-in engine plays every guest.</p>
          ))}
      </div>

      <button onClick={onRestart} className="game mt-5 h-12 w-full text-[15px] text-red">
        Abandon this case and start another
      </button>
    </div>
  );
}
