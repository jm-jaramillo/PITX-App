"use client";

import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { todayManila } from "@/lib/format";
import { addDays } from "@/lib/seed";
import { companyShifts, companyStaff, shiftMinutes, shiftTickets, tellerShort, useDb } from "@/lib/store";
import type { TellerShift } from "@/lib/types";

// Timekeeping (entry 107), for the Operator Admin. Start shift is a person's clock in and
// End shift their clock out, so the shift log is the time log. Totals per person for a
// period, every shift with its counter, and a CSV for payroll.

const PRESETS = [
  { label: "Today", days: 0 },
  { label: "Last 7 days", days: 6 },
  { label: "Last 15 days", days: 14 },
  { label: "Last 30 days", days: 29 },
] as const;

const hm = (mins: number) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
const day = (d: string) => new Date(`${d}T12:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" });

export default function TimekeepingPage() {
  const db = useDb();
  const today = todayManila();
  const companyId = db.session?.companyId ?? "";
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [who, setWho] = useState("");

  const staff = companyStaff(db, companyId);
  const shifts = companyShifts(db, companyId, from, to).filter((x) => !who || x.idNo === who);

  // Totals per person.
  const people = [...new Set(shifts.map((x) => x.idNo))].map((idNo) => {
    const mine = shifts.filter((x) => x.idNo === idNo);
    return {
      idNo,
      name: mine[0].staffName,
      shifts: mine.length,
      days: new Set(mine.map((x) => x.date)).size,
      minutes: mine.reduce((n, x) => n + shiftMinutes(x), 0),
      open: mine.some((x) => !x.endedAt),
      flagged: mine.filter((x) => x.leftOpen).length,
      tickets: mine.reduce((n, x) => n + shiftTickets(db, x), 0),
    };
  }).sort((a, b) => b.minutes - a.minutes);
  const total = people.reduce((n, p) => n + p.minutes, 0);

  function exportCsv() {
    const rows = [
      ["Date", "ID no.", "Name", "Counter", "Clock in", "Clock out", "Hours", "Tickets", "Note"],
      ...[...shifts].reverse().map((x: TellerShift) => [
        x.date,
        x.idNo,
        x.staffName,
        tellerShort(db, x.teller, x.companyId),
        clock(x.startedAt),
        x.endedAt ? clock(x.endedAt) : "On shift",
        (shiftMinutes(x) / 60).toFixed(2),
        String(shiftTickets(db, x)),
        x.leftOpen ? "Left open, ended by next shift" : "",
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `timekeeping-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-4">
      <PageTitle sub="Start shift is each person's clock in and End shift their clock out. Totals per person, every shift, and a CSV for payroll.">Timekeeping</PageTitle>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Period">
          {PRESETS.map((p) => {
            const on = from === addDays(today, -p.days) && to === today;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setFrom(addDays(today, -p.days));
                  setTo(today);
                }}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white"}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <label>
          From
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value || from)} />
        </label>
        <label>
          To
          <input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value || to)} />
        </label>
        <label className="min-w-48">
          Staff
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {staff.map((p) => (
              <option key={p.idNo} value={p.idNo}>
                {p.name} · {p.idNo}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={exportCsv} disabled={shifts.length === 0} className="ml-auto rounded border border-brand px-4 py-2 text-sm font-semibold text-brand disabled:opacity-40">
          Download CSV
        </button>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-semibold text-slate-600">Hours worked</p>
          <p className="text-3xl font-bold tabular-nums">{hm(total)}</p>
          <p className="text-xs text-slate-500">{people.length} {people.length === 1 ? "person" : "people"} · {shifts.length} shifts</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-semibold text-slate-600">On shift now</p>
          <p className="text-3xl font-bold tabular-nums">{shifts.filter((x) => !x.endedAt).length}</p>
          <p className="text-xs text-slate-500">Clocked in, not yet out</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-semibold text-slate-600">Left open</p>
          <p className={`text-3xl font-bold tabular-nums ${shifts.some((x) => x.leftOpen) ? "text-amber-700" : ""}`}>{shifts.filter((x) => x.leftOpen).length}</p>
          <p className="text-xs text-slate-500">No clock out; ended when the next shift started. Check the hours.</p>
        </div>
      </section>

      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <h2 className="px-4 pt-3 text-sm font-semibold">Per person</h2>
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Staff</th>
              <th className="px-3 py-2 text-right">Days</th>
              <th className="px-3 py-2 text-right">Shifts</th>
              <th className="px-3 py-2 text-right">Hours</th>
              <th className="px-3 py-2 text-right">Avg per shift</th>
              <th className="px-3 py-2 text-right">Tickets</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.idNo} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <span className="font-medium">{p.name}</span> <span className="font-mono text-xs text-slate-500">{p.idNo}</span>
                  {p.open && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">On shift</span>}
                  {p.flagged > 0 && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">{p.flagged} left open</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{p.days}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.shifts}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{hm(p.minutes)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{hm(Math.round(p.minutes / p.shifts))}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.tickets}</td>
              </tr>
            ))}
            {people.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                  No shifts in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <h2 className="px-4 pt-3 text-sm font-semibold">Every shift</h2>
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Staff</th>
              <th className="px-3 py-2">Counter</th>
              <th className="px-3 py-2">Clock in</th>
              <th className="px-3 py-2">Clock out</th>
              <th className="px-3 py-2 text-right">Hours</th>
              <th className="px-3 py-2 text-right">Tickets</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((x) => (
              <tr key={x.id} className="border-t border-slate-100">
                <td className="px-3 py-2 whitespace-nowrap">{day(x.date)}</td>
                <td className="px-3 py-2">
                  {x.staffName} <span className="font-mono text-xs text-slate-500">{x.idNo}</span>
                </td>
                <td className="px-3 py-2">{tellerShort(db, x.teller, x.companyId)}</td>
                <td className="px-3 py-2 tabular-nums">{clock(x.startedAt)}</td>
                <td className="px-3 py-2 tabular-nums">
                  {x.endedAt ? clock(x.endedAt) : <span className="font-semibold text-emerald-800">On shift</span>}
                  {x.leftOpen && <span className="ml-1 text-xs font-semibold text-amber-800">left open</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{hm(shiftMinutes(x))}</td>
                <td className="px-3 py-2 text-right tabular-nums">{shiftTickets(db, x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
