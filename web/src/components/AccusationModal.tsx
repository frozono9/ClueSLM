import React, { useState } from "react";
import { CheckCircle2, Gavel, RefreshCw, X, XCircle } from "lucide-react";
import type { CaseData } from "../types";
import { WEAPONS } from "../engine/generator";

interface AccusationModalProps {
  caseData: CaseData;
  onClose: () => void;
  onNewMystery: () => void;
}

export const AccusationModal: React.FC<AccusationModalProps> = ({
  caseData,
  onClose,
  onNewMystery,
}) => {
  const [culpritId, setCulpritId] = useState(caseData.suspects[0].id);
  const [weapon, setWeapon] = useState(WEAPONS[0]);
  const [roomId, setRoomId] = useState(caseData.rooms[0].id);
  const [submitted, setSubmitted] = useState(false);

  const isCorrect =
    culpritId === caseData.culprit_id &&
    weapon === caseData.murder_weapon &&
    roomId === caseData.murder_room;

  const trueCulprit = caseData.suspects.find((s) => s.id === caseData.culprit_id)!;
  const trueRoom = caseData.rooms.find((r) => r.id === caseData.murder_room)!;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/30 bg-[#0d121d] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display flex items-center gap-2 text-lg font-bold text-amber-300">
            <Gavel className="h-5 w-5" />
            Final Accusation
          </h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!submitted ? (
          <div className="mt-4 space-y-4">
            <p className="text-xs text-slate-400">
              Name the killer, murder weapon, and crime scene for{" "}
              <span className="font-semibold text-slate-200">{caseData.title}</span>.
            </p>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Suspect
              </label>
              <select
                value={culpritId}
                onChange={(e) => setCulpritId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {caseData.suspects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Murder Weapon
              </label>
              <select
                value={weapon}
                onChange={(e) => setWeapon(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {WEAPONS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Room
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {caseData.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setSubmitted(true)}
              className="mt-2 w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
            >
              Deliver Verdict
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              className={`rounded-xl border p-4 ${
                isCorrect
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-rose-500/40 bg-rose-500/10"
              }`}
            >
              <div className="flex items-center gap-2">
                {isCorrect ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-400" />
                )}
                <span className="font-display text-base font-bold text-slate-100">
                  {isCorrect ? "Case Solved!" : "The Killer Escaped"}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">
                Ground truth: <strong>{trueCulprit.name}</strong> with the{" "}
                <strong>{caseData.murder_weapon}</strong> in the <strong>{trueRoom.name}</strong> at{" "}
                {caseData.murder_time}.
              </p>
            </div>

            <div>
              <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Symbolic Logical Proof
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                {caseData.solution_proof.map((step, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-amber-400">{i + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={onNewMystery}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <RefreshCw className="h-4 w-4" />
                Generate New Mystery
              </button>
              <button
                onClick={onClose}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
