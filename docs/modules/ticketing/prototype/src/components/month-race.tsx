"use client";

import { useState } from "react";
import { peso } from "@/lib/format";
import { monthHistory, type Totals } from "@/lib/history";
import type { Db } from "@/lib/types";

// This month vs other months (entry 65): a scoreboard. This month so far against the same
// days of last month, the pace for the whole month, where the month ranks among the last six
// by sales per day, and the route race with each route's rank change.

const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m: string, long = true) => (long ? LONG : SHORT)[Number(m.slice(5, 7)) - 1];
const daysIn = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

function Change({ now, before, small = false }: { now: number; before: number; small?: boolean }) {
  if (!before) return <span className="text-slate-500">{now ? "new" : "-"}</span>;
  const pct = ((now - before) / before) * 100;
  const flat = Math.abs(pct) < 0.5;
  const up = pct > 0;
  return (
    <span className={`font-semibold tabular-nums ${flat ? "text-slate-600" : up ? "text-emerald-700" : "text-red-700"} ${small ? "text-xs" : ""}`}>
      {flat ? "● same" : `${up ? "▲ up" : "▼ down"} ${Math.abs(pct).toFixed(1)}%`}
    </span>
  );
}

export function MonthRace({ db, today, companyId, showCompany }: { db: Db; today: string; companyId: string; showCompany: boolean }) {
  const [by, setBy] = useState<keyof Totals>("revenue");
  const { lines, race, dayOfMonth } = monthHistory(db, today, 6, companyId);
  const fmt = (v: number) => (by === "revenue" ? peso(v) : `${Math.round(v).toLocaleString()} tickets`);
  const current = lines[lines.length - 1];
  const last = lines[lines.length - 2];
  const perDay = (l: (typeof lines)[number]) => (l.days ? l[by] / l.days : 0);
  const ranked = [...lines].sort((a, b) => perDay(b) - perDay(a));
  const rank = ranked.indexOf(current) + 1;
  const pace = perDay(current) * daysIn(current.month);
  const maxDay = Math.max(1, ...lines.map(perDay));
  const avgOthers = lines.slice(0, -1).reduce((s, l) => s + perDay(l), 0) / Math.max(1, lines.length - 1);
  const top = [...race].sort((a, b) => b.now[by] - a.now[by] || b.now.tickets - a.now.tickets).slice(0, 8);
  const lastRanks = new Map([...race].sort((a, b) => b.before[by] - a.before[by]).map((r, i) => [r.routeId, i + 1]));
  const label = (r: (typeof race)[number]) => (showCompany ? `${r.company} · ${r.name}` : r.name);
  const range = `${monthName(current.month, false)} 1${dayOfMonth > 1 ? `–${dayOfMonth}` : ""}`;
  const lastRange = `${monthName(last.month, false)} 1${dayOfMonth > 1 ? `–${dayOfMonth}` : ""}`;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="section-head">This month vs other months</p>
          <p className="text-xs text-slate-500">Always {monthName(current.month)} so far against the 5 months before, whatever period is picked above.</p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 p-0.5 text-xs" role="group" aria-label="Measure">
          {(["revenue", "tickets"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setBy(m)}
              aria-pressed={by === m}
              className={`rounded px-2.5 py-1 font-medium ${by === m ? "bg-[var(--color-brand)] text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {m === "revenue" ? "Revenue" : "Tickets"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md bg-slate-50 px-3 py-2">
          <div className="text-xs text-slate-500">{monthName(current.month)} so far ({range})</div>
          <div className="text-lg font-bold text-slate-900">{fmt(current[by])}</div>
        </div>
        <div className="rounded-md bg-slate-50 px-3 py-2">
          <div className="text-xs text-slate-500">vs same days last month ({lastRange})</div>
          <div className="text-lg">
            <Change now={current.sameDays[by]} before={last.sameDays[by]} />
          </div>
          <div className="text-xs text-slate-500">{fmt(last.sameDays[by])} then</div>
        </div>
        <div className="rounded-md bg-slate-50 px-3 py-2">
          <div className="text-xs text-slate-500">On pace for, whole month</div>
          <div className="text-lg font-bold text-slate-900">{fmt(pace)}</div>
          <div className="text-xs text-slate-500">
            {monthName(last.month)} closed at {fmt(last[by])} · <Change now={pace} before={last[by]} small />
          </div>
        </div>
        <div className={`rounded-md px-3 py-2 ${rank === 1 ? "bg-amber-50 ring-1 ring-amber-300" : "bg-slate-50"}`}>
          <div className="text-xs text-slate-500">Month rank, by sales per day</div>
          <div className="text-lg font-bold text-slate-900">
            {rank === 1 ? "🏆 " : ""}#{rank} of {lines.length}
          </div>
          <div className="text-xs text-slate-500">
            {rank === 1 ? "Best month in the last six" : `Best: ${monthName(ranked[0].month)}`} · <Change now={perDay(current)} before={avgOthers} small /> vs average
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <p className="mb-2 text-xs font-semibold text-slate-600">{by === "revenue" ? "Revenue" : "Tickets"} per day, by month</p>
          <div className="flex h-40 items-end gap-2 border-b border-slate-200" role="img" aria-label="Sales per day by month">
            {lines.map((l) => {
              const v = perDay(l);
              const now = l === current;
              return (
                <div key={l.month} className="group flex h-full flex-1 flex-col items-center justify-end" title={`${monthName(l.month)}: ${fmt(v)} a day${now ? " so far" : ""}`}>
                  <span className={`mb-0.5 text-[10px] tabular-nums ${now ? "font-bold text-slate-900" : "text-slate-500"}`}>
                    {by === "revenue" ? `₱${Math.round(v / 1000)}k` : Math.round(v)}
                  </span>
                  <div
                    className="w-full max-w-10 rounded-t"
                    style={{ height: `${(v / maxDay) * 100}%`, minHeight: v ? 2 : 0, background: "var(--color-brand)", opacity: now ? 1 : 0.35 }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-2">
            {lines.map((l) => (
              <span key={l.month} className={`flex-1 text-center text-[11px] ${l === current ? "font-bold text-slate-900" : "text-slate-500"}`}>
                {monthName(l.month, false)}
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto lg:col-span-3">
          <p className="mb-2 text-xs font-semibold text-slate-600">
            Route race · {range} vs {lastRange}
          </p>
          <table className="w-full min-w-[440px] text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="w-10 pb-1 font-medium">Rank</th>
                <th className="w-12 pb-1 font-medium">Move</th>
                <th className="pb-1 font-medium">Route</th>
                <th className="pb-1 text-right font-medium">This month</th>
                <th className="pb-1 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody>
              {top.map((r, i) => {
                const was = lastRanks.get(r.routeId) ?? 0;
                const move = r.before.tickets ? was - (i + 1) : null;
                return (
                  <tr key={r.routeId} className="border-t border-slate-100">
                    <td className="py-1.5 font-bold tabular-nums text-slate-900">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}</td>
                    <td className="py-1.5 text-xs font-semibold tabular-nums">
                      {move === null ? (
                        <span className="text-slate-500">new</span>
                      ) : move > 0 ? (
                        <span className="text-emerald-700" title={`Was #${was}`}>▲{move}</span>
                      ) : move < 0 ? (
                        <span className="text-red-700" title={`Was #${was}`}>▼{-move}</span>
                      ) : (
                        <span className="text-slate-500">–</span>
                      )}
                    </td>
                    <td className="max-w-[14rem] truncate py-1.5 pr-2 text-slate-800">{label(r)}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-800">{fmt(r.now[by])}</td>
                    <td className="py-1.5 text-right">
                      <Change now={r.now[by]} before={r.before[by]} small />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {race.length > 8 && <p className="mt-1 text-xs text-slate-500">Top 8 of {race.length} routes. Move is the change in rank from the same days last month.</p>}
        </div>
      </div>
      {db.source !== "pitx" && (
        <p className="mt-3 text-xs text-slate-500">Demo: the sample data starts today, so days before it are made-up sales from each route&apos;s fare.</p>
      )}
    </section>
  );
}
