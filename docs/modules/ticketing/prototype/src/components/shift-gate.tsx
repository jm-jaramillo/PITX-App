"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DEMO_PIN, companyStaff, endShift, openShift, startShift, unlockShift } from "@/lib/store";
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
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(id, pin);
    setPin("");
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-8 max-w-sm space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-slate-600">{note}</p>
      <label className="block">
        ID no.
        <input value={id} onChange={(e) => setId(e.target.value)} disabled={!!idNo} autoComplete="off" required autoFocus={!idNo} />
      </label>
      <label className="block">
        PIN
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          required
          autoFocus={!!idNo}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white">{idNo ? "Unlock" : "Start shift"}</button>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </form>
  );
}

/** Before any teller page: who is selling at this teller profile. */
export function ShiftGate({ db }: { db: Db }) {
  const [error, setError] = useState<string | null>(null);
  const session = db.session!;
  const staff = companyStaff(db, session.companyId ?? "");
  const sample = db.source !== "pitx" && staff.length > 0;
  return (
    <PinForm
      title="Start your shift"
      note={`${session.name} is signed in. Enter your own ID no. and PIN so your sales are under your name.`}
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

/** "On shift" line with End shift, for the top bar. */
export function ShiftBadge({ db }: { db: Db }) {
  const shift = openShift(db);
  if (!shift) return null;
  return (
    <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 py-1 pl-3 pr-1 text-xs">
      <span className="text-emerald-900">
        On shift: <b>{shift.staffName}</b> · {shift.idNo}
      </span>
      <button
        type="button"
        className="rounded-full bg-white px-2.5 py-1 font-semibold text-slate-700 shadow-sm hover:text-red-700"
        onClick={() => {
          if (window.confirm(`End ${shift.staffName}'s shift? The next teller signs in with their own ID no. and PIN.`)) endShift();
        }}
      >
        End shift
      </button>
    </div>
  );
}
