"use client";

import { useState, type FormEvent } from "react";
import {
  companyStaff,
  companyTellers,
  resetStaffPin,
  resolveFlag,
  saveStaff,
  saveTellerAccess,
  setStaffActive,
  shiftAt,
  shiftCash,
  shiftTickets,
  useDb,
  tellerShort,
} from "@/lib/store";
import { ASK_FOR_PASSWORDS } from "@/lib/sign-in";
import { dateTimeManila, peso, todayManila } from "@/lib/format";
import type { TellerAccess } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

// Teller Access (entries 70, 97, 99), for the Operator Admin:
//   Teller profiles: the booth accounts PITX made for this operator. Can sell (refunds and voids come with it, entry 106).
//   Staff: the people who sell, each with an ID no. and a 4-digit PIN. Reset PIN unlocks.
//   Shifts today: who sold at which teller profile, from when to when, how many tickets.

const time = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" }) : "-";

/** A teller profile sells only when on and allowed to sell. */
const selling = (t: TellerAccess) => t.active && !!t.sell && !t.closed;

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full !p-0 transition disabled:opacity-40 ${on ? "bg-emerald-600" : "bg-slate-300"}`}
    >
      <span className={`inline-block h-5 w-5 shrink-0 rounded-full bg-white shadow transition ${on ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

const card = "overflow-x-auto rounded-lg border border-slate-200 bg-white";
const head = "border-b border-slate-100 px-4 py-3";

export default function TellerAccessPage() {
  const db = useDb();
  const companyId = db.session?.companyId ?? "";
  const today = todayManila();
  const tellers = companyTellers(db, companyId);
  const staff = companyStaff(db, companyId);
  const shifts = (db.shifts ?? []).filter((x) => x.companyId === companyId && (x.date === today || !x.endedAt)).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const flags = (db.counterFlags ?? []).filter((f) => f.companyId === companyId && !f.resolvedAt);
  const [form, setForm] = useState({ idNo: "", name: "", pin: "" });
  const [error, setError] = useState<string | null>(null);
  const booth = (id?: string) => db.counters.find((c) => c.id === id)?.code ?? "Any booth";

  function addStaff(event: FormEvent) {
    event.preventDefault();
    if (staff.some((p) => p.idNo === form.idNo.trim().toUpperCase())) return setError("That ID no. is already on the list.");
    const problem = saveStaff({ companyId, ...form });
    setError(problem);
    if (!problem) setForm({ idNo: "", name: "", pin: "" });
  }

  return (
    <div className="space-y-4">
      <PageTitle sub={`Your teller profiles (set up by PITX, one per booth account), the staff who sell on them${ASK_FOR_PASSWORDS ? " with their ID no. and PIN" : ""}, and who was on shift today.`}>
        Teller Access
      </PageTitle>

      {flags.length > 0 && (
        <section className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">Flagged by the PITX Cashier · {flags.length}</h2>
          <ul className="space-y-2 text-sm">
            {flags.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <b>{tellerShort(db, f.teller)}</b>: {f.note}
                  <span className="text-xs text-slate-500"> · {f.by}, {dateTimeManila(f.at)}</span>
                </span>
                <button className="rounded border border-amber-400 bg-white px-3 py-1 text-xs font-semibold" onClick={() => setError(resolveFlag(f.id))}>
                  Mark handled
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <section className={card}>
        <div className={head}>
          <h2 className="font-semibold">Teller profiles</h2>
          <p className="text-xs text-slate-500">Made by PITX for each booth account you lease. Turn one off to stop all selling on it.</p>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Teller profile</th>
              <th className="px-3 py-2">Booth</th>
              <th className="px-3 py-2">On shift now</th>
              <th className="px-3 py-2 text-center" title="Selling includes refunds and voids">Can sell, refund, void</th>
            </tr>
          </thead>
          <tbody>
            {tellers.map((t) => {
              const on = selling(t);
              const now = shiftAt(db, companyId, t.name);
              return (
                <tr key={t.name} className={`border-t border-slate-100 ${on ? "" : "bg-slate-50 text-slate-500"}`}>
                  <td className="px-3 py-2 font-medium">
                    {tellerShort(db, t.name, t.companyId)}
                    <div className="text-[11px] font-normal text-slate-500">{t.closed ? "Closed by PITX" : on ? "Selling" : "Stopped"}</div>
                  </td>
                  <td className="px-3 py-2">{booth(t.counterId)}</td>
                  <td className="px-3 py-2">{now ? `${now.staffName} · ${now.idNo} since ${time(now.startedAt)}` : <span className="text-slate-400">Nobody</span>}</td>
                  <td className="px-3 py-2 text-center">
                    <Switch on={on} label={`${tellerShort(db, t.name, t.companyId)} can sell`} disabled={t.closed} onChange={(v) => setError(saveTellerAccess({ ...t, active: v, sell: v }))} />
                  </td>
                </tr>
              );
            })}
            {tellers.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                  No teller profiles yet. PITX makes them for your booths.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className={card}>
        <div className={head}>
          <h2 className="font-semibold">Staff</h2>
          <p className="text-xs text-slate-500">
            {ASK_FOR_PASSWORDS
              ? "Each person starts a shift with their ID no. and 4-digit PIN. Five wrong PINs lock them: reset the PIN to unlock."
              : "Each person starts a shift by tapping their name. No PIN for now."}
          </p>
        </div>
        <form onSubmit={addStaff} className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
          <label className="min-w-32">
            ID no.
            <input value={form.idNo} onChange={(e) => setForm({ ...form, idNo: e.target.value })} />
          </label>
          <label className="min-w-48 flex-1">
            Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          {ASK_FOR_PASSWORDS && (
            <label className="w-28">
              PIN
              <input
                value={form.pin}
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              />
            </label>
          )}
          <button className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white">Add staff</button>
        </form>
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">ID no.</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Status</th>
              {ASK_FOR_PASSWORDS && <th className="px-3 py-2">PIN</th>}
              <th className="px-3 py-2 text-center">On</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((p) => {
              const lockedOut = ASK_FOR_PASSWORDS && p.failedTries >= 5;
              const now = (db.shifts ?? []).find((x) => !x.endedAt && x.companyId === companyId && x.idNo === p.idNo);
              return (
                <tr key={p.id} className={`border-t border-slate-100 ${p.active ? "" : "bg-slate-50 text-slate-500"}`}>
                  <td className="px-3 py-2 font-mono text-xs">{p.idNo}</td>
                  <td className="px-3 py-2 font-medium">{p.name}</td>
                  <td className="px-3 py-2">
                    {lockedOut ? (
                      <span className="font-semibold text-red-700">Locked: wrong PIN</span>
                    ) : !p.active ? (
                      "Off"
                    ) : now ? (
                      <span className="text-emerald-800">On shift at {tellerShort(db, now.teller, now.companyId)}</span>
                    ) : (
                      "Off shift"
                    )}
                  </td>
                  {ASK_FOR_PASSWORDS && (<td className="px-3 py-2">
                    <button
                      type="button"
                      className={`rounded border px-2.5 py-1 text-xs font-semibold ${lockedOut ? "border-red-300 text-red-700" : "border-slate-300"}`}
                      onClick={() => {
                        const pin = window.prompt(`New 4-digit PIN for ${p.name}`, "");
                        if (pin !== null) setError(resetStaffPin(p.id, pin.trim()));
                      }}
                    >
                      {lockedOut ? "Reset PIN to unlock" : "Reset PIN"}
                    </button>
                  </td>)}
                  <td className="px-3 py-2 text-center">
                    <Switch on={p.active} label={`${p.name} on`} onChange={(v) => setError(setStaffActive(p.id, v))} />
                  </td>
                </tr>
              );
            })}
            {staff.length === 0 && (
              <tr>
                <td colSpan={ASK_FOR_PASSWORDS ? 5 : 4} className="px-3 py-6 text-center text-slate-500">
                  No staff yet. Add the people who sell for you above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className={card}>
        <div className={head}>
          <h2 className="font-semibold">Shifts today · time log</h2>
          <p className="text-xs text-slate-500">
            Who sold at which counter. Start shift is their clock in and End shift their clock out. Each person counts their cash at End shift without seeing the system figure. Tickets count those not voided.
          </p>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Counter</th>
              <th className="px-3 py-2">Staff</th>
              <th className="px-3 py-2">Clock in</th>
              <th className="px-3 py-2">Clock out</th>
              <th className="px-3 py-2 text-right">Hours</th>
              <th className="px-3 py-2 text-right">Tickets</th>
              <th className="px-3 py-2 text-right">Cash counted</th>
              <th className="px-3 py-2 text-right">System cash</th>
              <th className="px-3 py-2 text-right">Over / short</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((x) => (
              <tr key={x.id} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  {tellerShort(db, x.teller, x.companyId)}
                </td>
                <td className="px-3 py-2">
                  {x.staffName} <span className="font-mono text-xs text-slate-500">{x.idNo}</span>
                </td>
                <td className="px-3 py-2 tabular-nums">{time(x.startedAt)}</td>
                <td className="px-3 py-2 tabular-nums">
                  {x.endedAt ? time(x.endedAt) : <span className="font-semibold text-emerald-800">On shift</span>}
                  {x.leftOpen && <span className="ml-1 text-xs font-semibold text-amber-800">left open</span>}
                </td>
                {/* Start and End shift double as the person's clock in and clock out (entry 105). */}
                <td className="px-3 py-2 text-right tabular-nums">{hoursWorked(x.startedAt, x.endedAt)}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{shiftTickets(db, x)}</td>
                {(() => {
                  // Entry 100: the blind count against the system's cash for the shift.
                  const expected = x.cashExpected ?? shiftCash(db, x);
                  const diff = x.cashCounted === undefined ? undefined : Math.round((x.cashCounted - expected) * 100) / 100;
                  return (
                    <>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {x.cashCounted !== undefined ? peso(x.cashCounted) : <span className="text-slate-400">{x.endedAt ? "Not counted" : "-"}</span>}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{peso(expected)}</td>
                      <td className={`px-3 py-2 text-right font-semibold tabular-nums ${diff === undefined ? "" : diff < 0 ? "text-red-700" : diff > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                        {diff === undefined ? "-" : diff === 0 ? "Exact" : `${diff > 0 ? "+" : "-"}${peso(Math.abs(diff))}`}
                      </td>
                    </>
                  );
                })()}
              </tr>
            ))}
            {shifts.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                  No shifts yet today.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

/** Hours and minutes between clock in and clock out (or now, while on shift). */
function hoursWorked(from: string, to?: string): string {
  const mins = Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}
