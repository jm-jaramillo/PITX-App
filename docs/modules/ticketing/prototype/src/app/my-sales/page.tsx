"use client";

import Link from "next/link";
import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { peso, todayManila } from "@/lib/format";
import { ticketHref } from "@/lib/paths";
import { routeName } from "@/lib/reports";
import { addDays } from "@/lib/seed";
import { openShift, scopedTickets, useDb } from "@/lib/store";
import type { Ticket } from "@/lib/types";

// My Sales (entry 103): the seats this teller profile sold, big and tappable, so the teller
// can open one to refund, reprint or move it. Same 3 days back as the teller's reports.
const manilaDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
const time12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const shortDate = (d: string) =>
  new Date(`${d}T12:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" });

function statusOf(t: Ticket): { label: string; tone: string } {
  if (t.status === "Voided") return t.refundAmount ? { label: "Refunded", tone: "bg-rose-50 text-rose-700" } : { label: "Voided", tone: "bg-slate-100 text-slate-600" };
  if (t.status === "Boarded") return { label: "Boarded", tone: "bg-sky-50 text-sky-700" };
  return { label: "Ticketed", tone: "bg-emerald-50 text-emerald-700" };
}

export default function MySalesPage() {
  const db = useDb();
  const today = todayManila();
  const [day, setDay] = useState(today);
  const [shiftOnly, setShiftOnly] = useState(false);
  const [query, setQuery] = useState("");
  const session = db.session;
  const shift = openShift(db);

  const q = query.trim().toLowerCase();
  const mine = scopedTickets(db)
    .filter((t) => t.source === "Counter" && t.soldBy === session?.name)
    .filter((t) => (shiftOnly && shift ? t.staffIdNo === shift.idNo && t.issuedAt >= shift.startedAt : manilaDay(t.issuedAt) === day))
    .filter((t) => !q || String(t.seatNo) === q || t.ticketNo.toLowerCase().includes(q) || t.passengerName.toLowerCase().includes(q));

  // Grouped by trip, earliest departure first.
  const byTrip = new Map<string, Ticket[]>();
  for (const t of mine) byTrip.set(t.tripId, [...(byTrip.get(t.tripId) ?? []), t]);
  const groups = [...byTrip]
    .map(([tripId, tickets]) => ({ trip: db.trips.find((x) => x.id === tripId), tickets: tickets.sort((a, b) => a.seatNo - b.seatNo) }))
    .sort((a, b) => `${a.trip?.date}${a.trip?.time}`.localeCompare(`${b.trip?.date}${b.trip?.time}`));

  const live = mine.filter((t) => t.status !== "Voided");
  const amount = live.reduce((sum, t) => sum + t.fare + (t.insurance ?? 0), 0);

  return (
    <div className="space-y-4">
      <PageTitle sub="Tap a seat to open its ticket, then refund, reprint or move it.">My Sales</PageTitle>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sold on">
          {[0, -1, -2, -3].map((n) => {
            const d = addDays(today, n);
            const on = !shiftOnly && day === d;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setShiftOnly(false);
                  setDay(d);
                }}
                className={`min-w-28 rounded-xl border-2 px-4 py-2.5 text-left ${on ? "border-brand bg-brand text-white" : "border-slate-200 bg-white"}`}
              >
                <span className="block text-base font-bold">{n === 0 ? "Today" : n === -1 ? "Yesterday" : `${-n} days ago`}</span>
                <span className={`block text-xs ${on ? "text-white/80" : "text-slate-500"}`}>{shortDate(d)}</span>
              </button>
            );
          })}
          {shift && (
            <button
              type="button"
              aria-pressed={shiftOnly}
              onClick={() => setShiftOnly(true)}
              className={`min-w-28 rounded-xl border-2 px-4 py-2.5 text-left ${shiftOnly ? "border-brand bg-brand text-white" : "border-slate-200 bg-white"}`}
            >
              <span className="block text-base font-bold">My shift</span>
              <span className={`block text-xs ${shiftOnly ? "text-white/80" : "text-slate-500"}`}>{shift.staffName}</span>
            </button>
          )}
        </div>
        <label className="block max-w-md">
          Find a seat, ticket no. or name
          <input value={query} inputMode="search" placeholder="e.g. 11" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <p className="text-sm text-slate-600">
          <b>{live.length}</b> seat{live.length === 1 ? "" : "s"} sold · <b>{peso(amount)}</b>
          {mine.length > live.length && <> · {mine.length - live.length} refunded or voided</>}
        </p>
      </div>

      {groups.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">No seats sold here yet.</p>}

      {groups.map(({ trip, tickets }) => (
        <section key={trip?.id ?? tickets[0].tripId} className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 flex flex-wrap items-baseline gap-x-3 text-base font-semibold">
            <span className="text-xl font-bold tabular-nums">{trip ? time12(trip.time) : "Trip"}</span>
            <span>{routeName(db.routes.find((r) => r.id === trip?.routeId)?.description ?? "")}</span>
            {trip && <span className="text-sm font-normal text-slate-500">{shortDate(trip.date)}</span>}
            <span className="text-sm font-normal text-slate-500">· {tickets.length} seat{tickets.length === 1 ? "" : "s"}</span>
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {tickets.map((t) => {
              const s = statusOf(t);
              return (
                <li key={t.id}>
                  <Link
                    href={ticketHref(t.id)}
                    className="flex min-h-20 items-center gap-3 rounded-xl border-2 border-slate-200 p-3 hover:border-brand active:bg-slate-50"
                  >
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-slate-100 text-2xl font-bold tabular-nums">{t.seatNo}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t.passengerName || "No name"}</span>
                      <span className="block text-xs text-slate-500">
                        {t.fareType} · {peso(t.fare + (t.insurance ?? 0))} · {clock(t.issuedAt)}
                        {t.staffName ? ` · ${t.staffName}` : ""}
                      </span>
                      <span className="block font-mono text-xs text-slate-400">{t.ticketNo}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${s.tone}`}>{s.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
