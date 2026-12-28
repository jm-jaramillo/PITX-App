"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DEMO_PIN, companyStaff, endShift, openShift, startShift, tellerLabel, unlockShift } from "@/lib/store";
import { ASK_FOR_PASSWORDS } from "@/lib/sign-in";
import type { Db } from "@/lib/types";

// Teller shifts (entry 99): the teller profile is the booth account; the person selling starts a
// shift with their ID no. and PIN. After 10 minutes with no activity the screen locks until the
// same person enters their PIN again.

const IDLE_MS = 10 * 60 * 1000;
const LOCK_KEY = "pitx-tms-shift-locked";

function PinForm({
  title,
  note,
  idNo,
  onSubmit,
  error,
  hint,
}: {
  title: string;
  note: string;
  idNo?: string;
  onSubmit: (idNo: string, pin: string) => void;
  error: string | null;
  hint?: string;
}) {
  const [id, setId] = useState(idNo ?? "");
  const [pin, setPin] = useState("");
  function submit(e?: FormEvent) {
    e?.preventDefault();
    onSubmit(id, pin);
    setPin("");
  }
  /** Keypad tap (entry 101): the 4th digit submits when the ID no. is in. */
  function press(key: string) {
    if (key === "clear") return setPin("");
    if (key === "back") return setPin((p) => p.slice(0, -1));
    const next = (pin + key).slice(0, 4);
    setPin(next);
    if (next.length === 4 && id.trim()) {
      onSubmit(id, next);
      setPin("");
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-8 max-w-sm space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-slate-600">{note}</p>
      <label className="block">
        ID no.
        <input value={id} onChange={(e) => setId(e.target.value)} disabled={!!idNo} autoComplete="off" required autoFocus={!idNo} className="!text-lg" />
      </label>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">PIN</p>
        {/* PIN dots, then a keypad for the touch screen (entry 101). A keyboard still types. */}
        <input
          aria-label="PIN"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          type="password"
          inputMode="none"
          autoComplete="off"
          className="!text-center !text-2xl !tracking-[0.6em]"
          autoFocus={!!idNo}
        />
        <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="PIN keypad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              aria-label={k === "clear" ? "Clear PIN" : k === "back" ? "Delete last digit" : k}
              className={`rounded-xl border-2 border-slate-200 bg-white py-3.5 font-semibold active:bg-slate-100 ${k.length === 1 ? "text-2xl" : "text-sm text-slate-600"}`}
            >
              {k === "clear" ? "Clear" : k === "back" ? "⌫" : k}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button className="w-full rounded-xl bg-brand px-4 py-3.5 text-lg font-semibold text-white">{idNo ? "Unlock" : "Clock in · Start shift"}</button>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </form>
  );
}

/** The same screens with no ID no. or PIN to type (entry 124): tap your name. */
function NamePick({ title, note, people, onPick, error }: { title: string; note: string; people: { idNo: string; label: string }[]; onPick: (idNo: string) => void; error: string | null }) {
  return (
    <div className="mx-auto mt-8 max-w-sm space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-slate-600">{note}</p>
      {people.map((p) => (
        <button key={p.idNo} type="button" onClick={() => onPick(p.idNo)} className="w-full rounded-xl bg-brand px-4 py-3.5 text-lg font-semibold text-white">
          {p.label}
        </button>
      ))}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/** Before any teller page: who is selling at this teller profile. */
export function ShiftGate({ db }: { db: Db }) {
  const [error, setError] = useState<string | null>(null);
  const session = db.session!;
  const staff = companyStaff(db, session.companyId ?? "");
  const sample = db.source !== "pitx" && staff.length > 0;
  if (!ASK_FOR_PASSWORDS) {
    const active = staff.filter((p) => p.active);
    return (
      <NamePick
        title="Start your shift"
        note={`${tellerLabel(db, session.name, session.companyId)} is signed in. Tap your name so your sales are under it.`}
        people={active.map((p) => ({ idNo: p.idNo, label: p.name }))}
        onPick={(id) => {
          const problem = startShift(id, "");
          setError(problem);
          if (!problem) sessionStorage.removeItem(LOCK_KEY);
        }}
        error={error ?? (active.length ? null : "No active staff yet. Your Operator Admin adds you in Teller Access.")}
      />
    );
  }
  return (
    <PinForm
      title="Start your shift"
      note={`${tellerLabel(db, session.name, session.companyId)} is signed in. Enter your own ID no. and PIN so your sales are under your name.`}
      onSubmit={(id, pin) => {
        const problem = startShift(id, pin);
        setError(problem);
        if (!problem) sessionStorage.removeItem(LOCK_KEY);
      }}
      error={error ?? (staff.length ? null : "Your Operator Admin hasn't added any staff yet. They add you in Teller Access.")}
      hint={sample ? `Demo staff: ${staff.slice(0, 3).map((p) => `${p.idNo} (${p.name})`).join(", ")}. PIN ${DEMO_PIN}.` : undefined}
    />
  );
}

/** Locks the teller's screen after 10 idle minutes; the same person unlocks with their PIN. */
export function useShiftLock(active: boolean) {
  const [locked, setLocked] = useState(() => {
    try {
      return sessionStorage.getItem(LOCK_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!active) return;
    let last = Date.now();
    const touch = () => (last = Date.now());
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - last < IDLE_MS) return;
      sessionStorage.setItem(LOCK_KEY, "1");
      setLocked(true);
    }, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      window.clearInterval(timer);
    };
  }, [active]);
  const unlock = () => {
    sessionStorage.removeItem(LOCK_KEY);
    setLocked(false);
  };
  return { locked: active && locked, unlock };
}

export function ShiftLock({ db, onUnlock }: { db: Db; onUnlock: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const shift = openShift(db);
  if (!shift) return null;
  if (!ASK_FOR_PASSWORDS) {
    return (
      <NamePick
        title="Screen locked"
        note={`${shift.staffName} is on shift. Tap to carry on, or end the shift from the menu.`}
        people={[{ idNo: shift.idNo, label: `Continue as ${shift.staffName}` }]}
        onPick={() => {
          const problem = unlockShift("");
          setError(problem);
          if (!problem) onUnlock();
        }}
        error={error}
      />
    );
  }
  return (
    <PinForm
      title="Screen locked"
      note={`${shift.staffName} is on shift. Enter your PIN to carry on, or end the shift from the menu.`}
      idNo={shift.idNo}
      onSubmit={(_, pin) => {
        const problem = unlockShift(pin);
        setError(problem);
        if (!problem) onUnlock();
      }}
      error={error}
    />
  );
}

/** End shift (entry 100): a blind count of the cash taken this shift, then hand over. */
function EndShiftForm({ name, onClose }: { name: string; onClose: () => void }) {
  const [count, setCount] = useState("");
  const [error, setError] = useState<string | null>(null);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (count === "") return setError("Enter the cash you counted.");
    const problem = endShift(Number(count));
    setError(problem);
    if (!problem) onClose();
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-lg font-bold">End {name}&apos;s shift</h2>
        <p className="text-sm text-slate-600">
          Count the cash you took this shift and enter it. Your Operator Admin checks it against the system. Then hand the drawer over.
        </p>
        <label className="block">
          Cash you counted (PHP)
          <input type="number" inputMode="decimal" min={0} step="any" value={count} onChange={(e) => setCount(e.target.value)} autoFocus className="!text-2xl" />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-300 px-4 py-3.5 font-semibold">
            Cancel
          </button>
          <button className="flex-1 rounded-xl bg-brand px-4 py-3.5 font-semibold text-white">Clock out · End shift</button>
        </div>
      </form>
    </div>
  );
}

/** "On shift" line with End shift, for the top bar. */
export function ShiftBadge({ db }: { db: Db }) {
  const [ending, setEnding] = useState(false);
  const shift = openShift(db);
  if (!shift) return null;
  return (
    <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 py-1 pl-3 pr-1 text-xs">
      <span className="text-emerald-900">
        <span className="max-sm:hidden">On shift: </span>
        <b className="max-sm:block max-sm:max-w-24 max-sm:truncate">{shift.staffName}</b>
        <span className="max-sm:hidden"> · {shift.idNo}</span>
      </span>
      <button
        type="button"
        className="whitespace-nowrap rounded-full bg-white px-4 py-2 font-semibold text-slate-700 shadow-sm hover:text-red-700 max-sm:min-h-10 max-sm:px-3"
        onClick={() => setEnding(true)}
      >
        End shift
      </button>
      {ending && <EndShiftForm name={shift.staffName} onClose={() => setEnding(false)} />}
    </div>
  );
}
