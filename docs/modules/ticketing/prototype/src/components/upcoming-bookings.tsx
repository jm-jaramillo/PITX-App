"use client";

import { addDays } from "@/lib/seed";
import { scopedTrips, seatCapacity } from "@/lib/store";
import type { Db } from "@/lib/types";

// Advance bookings for the week ahead (entry 66): the Overview is about today, the last week
// and what is already sold ahead. One card per day; click one to see that day above.

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function UpcomingBookings({ db, today, picked, onPick }: { db: Db; today: string; picked: string; onPick: (date: string) => void }) {
  const trips = scopedTrips(db).filter((t) => t.status !== "Cancelled");
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1)).map((date) => {
    const onDay = trips.filter((t) => t.date === date);
    const ids = new Set(onDay.map((t) => t.id));
    const sold = db.tickets.filter((t) => ids.has(t.tripId) && t.status !== "Voided");
    const seats = onDay.reduce((n, t) => n + (t.busId ? seatCapacity(db, t) : 0), 0);
    return { date, trips: onDay.length, seats, sold: sold.length, online: sold.filter((t) => t.source === "Online").length };
  });
  const total = days.reduce((n, d) => n + d.sold, 0);

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="section-head">Advance bookings · next 7 days</p>
        <p className="text-xs text-slate-500">{total.toLocaleString()} tickets already sold ahead. Click a day to see it above.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {days.map((d) => {
          const w = new Date(`${d.date}T12:00:00Z`);
          const load = d.seats ? Math.round((d.sold / d.seats) * 100) : 0;
          const on = picked === d.date;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => onPick(d.date)}
              aria-pressed={on}
              className={`rounded-lg border bg-white p-3 text-left hover:border-brand ${on ? "border-brand ring-1 ring-brand" : "border-slate-200"}`}
              title={`${d.trips} trip${d.trips === 1 ? "" : "s"}, ${d.seats} seats, ${d.sold} sold (${d.online} online)`}
            >
              <div className="text-xs font-semibold text-slate-500">
                {d.date === addDays(today, 1) ? "Tomorrow" : DAYS[w.getUTCDay()]} · {w.getUTCDate()} {MONTHS[w.getUTCMonth()]}
              </div>
              <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{d.sold}</div>
              <div className="text-xs text-slate-500">sold · {d.trips} trip{d.trips === 1 ? "" : "s"}</div>
              <div className="mt-2 h-1.5 rounded bg-slate-100">
                <div className="h-1.5 rounded" style={{ width: `${Math.min(100, load)}%`, background: "var(--color-brand)" }} />
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-slate-600">{d.seats ? `${load}% of seats` : "No seats set"}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
