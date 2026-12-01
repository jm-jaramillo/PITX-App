"use client";

import { useState } from "react";
import { peso } from "@/lib/format";
import { routeName } from "@/lib/reports";
import { scopedTrips, seatCapacity } from "@/lib/store";
import type { Db } from "@/lib/types";

// Sales distribution by route (entry 61): an operator runs many routes, so the Overview shows
// how the period's sales split across them. Ranked bars in the PITX blue, one per route, with
// the share of the total, revenue, tickets, average fare and how full the buses were.

interface RouteSale {
  routeId: string;
  route: string;
  company: string;
  trips: number;
  seats: number;
  tickets: number;
  revenue: number;
}

export function routeSales(db: Db, from: string, to: string): RouteSale[] {
  const rows = new Map<string, RouteSale>();
  for (const trip of scopedTrips(db).filter((t) => t.date >= from && t.date <= to && t.status !== "Cancelled")) {
    const route = db.routes.find((r) => r.id === trip.routeId);
    const row = rows.get(trip.routeId) ?? {
      routeId: trip.routeId,
      route: routeName(route?.description ?? "-"),
      company: db.companies.find((c) => c.id === route?.companyId)?.code ?? "-",
      trips: 0,
      seats: 0,
      tickets: 0,
      revenue: 0,
    };
    const sold = db.tickets.filter((t) => t.tripId === trip.id && t.status !== "Voided");
    row.trips++;
    row.seats += trip.busId ? seatCapacity(db, trip) : 0;
    row.tickets += sold.length;
    row.revenue += sold.reduce((sum, t) => sum + t.fare, 0);
    rows.set(trip.routeId, row);
  }
  return [...rows.values()];
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 1000) / 10}%` : "0%");

export function RouteSales({ db, from, to, showCompany }: { db: Db; from: string; to: string; showCompany: boolean }) {
  const [by, setBy] = useState<"revenue" | "tickets">("revenue");
  const [all, setAll] = useState(false);
  const rows = routeSales(db, from, to).sort((a, b) => b[by] - a[by] || b.tickets - a.tickets);
  const selling = rows.filter((r) => r.tickets > 0);
  const total = rows.reduce((s, r) => s + r[by], 0);
  const max = Math.max(1, ...rows.map((r) => r[by]));
  const top3 = selling.slice(0, 3).reduce((s, r) => s + r[by], 0);
  const shown = all ? rows : rows.slice(0, 8);
  const revenue = rows.reduce((s2, r) => s2 + r.revenue, 0);
  const tickets = rows.reduce((s2, r) => s2 + r.tickets, 0);
  const fmt = (v: number) => (by === "revenue" ? peso(v) : `${v} tickets`);
  const name = (r: RouteSale) => (showCompany ? `${r.company} · ${r.route}` : r.route);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="section-head">Sales distribution by route</p>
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

      {selling.length === 0 ? (
        <p className="text-sm text-slate-500">No tickets sold on any route in this period.</p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-md bg-slate-50 px-3 py-2">
              <div className="text-xs text-slate-500">Top route</div>
              <div className="truncate text-sm font-semibold text-slate-900" title={name(selling[0])}>{name(selling[0])}</div>
              <div className="text-xs text-slate-600">{pct(selling[0][by], total)} of {by === "revenue" ? "revenue" : "tickets"} · {fmt(selling[0][by])}</div>
            </div>
            {selling.length > 3 ? (
              <div className="rounded-md bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-500">Top 3 routes</div>
                <div className="text-sm font-semibold text-slate-900">{pct(top3, total)}</div>
                <div className="text-xs text-slate-600">of the period&apos;s {by === "revenue" ? "revenue" : "tickets"}</div>
              </div>
            ) : (
              <div className="rounded-md bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-500">Average fare</div>
                <div className="text-sm font-semibold text-slate-900">{peso(revenue / Math.max(1, tickets))}</div>
                <div className="text-xs text-slate-600">across {tickets} tickets</div>
              </div>
            )}
            <div className="rounded-md bg-slate-50 px-3 py-2">
              <div className="text-xs text-slate-500">Routes with sales</div>
              <div className="text-sm font-semibold text-slate-900">{selling.length} of {rows.length}</div>
              <div className="text-xs text-slate-600">{rows.length - selling.length ? `${rows.length - selling.length} ran with no ticket sold` : "every route sold"}</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="w-8 pb-2 font-medium">#</th>
                  <th className="pb-2 font-medium">Route</th>
                  <th className="w-[26%] pb-2 font-medium">Share of {by === "revenue" ? "revenue" : "tickets"}</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                  <th className="pb-2 text-right font-medium">Tickets</th>
                  <th className="pb-2 text-right font-medium">Avg fare</th>
                  <th className="pb-2 text-right font-medium" title="Tickets sold over seats available">Seats sold</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={r.routeId} className="group border-t border-slate-100" title={`${name(r)}: ${fmt(r[by])}, ${pct(r[by], total)}`}>
                    <td className="py-1.5 tabular-nums text-slate-500">{i + 1}</td>
                    <td className="max-w-[16rem] truncate py-1.5 pr-2 text-slate-800">{name(r)}</td>
                    <td className="py-1.5 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="h-3 flex-1 rounded-r bg-slate-100">
                          <span
                            className="block h-3 rounded-r opacity-90 group-hover:opacity-100"
                            style={{ width: `${(r[by] / max) * 100}%`, minWidth: r[by] ? 2 : 0, background: "var(--color-brand)" }}
                          />
                        </span>
                        <span className="w-12 text-right tabular-nums text-slate-700">{pct(r[by], total)}</span>
                      </div>
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-slate-800">{peso(r.revenue)}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-800">{r.tickets}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-600">{r.tickets ? peso(r.revenue / r.tickets) : "-"}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-600">{r.seats ? pct(r.tickets, r.seats) : "-"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 font-semibold text-slate-900">
                  <td />
                  <td className="py-1.5">All {rows.length} routes</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-slate-700">100%</td>
                  <td className="py-1.5 text-right tabular-nums">{peso(revenue)}</td>
                  <td className="py-1.5 text-right tabular-nums">{tickets}</td>
                  <td />
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          {rows.length > 8 && (
            <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs font-medium text-[var(--color-brand)] underline">
              {all ? "Show top 8 only" : `Show all ${rows.length} routes`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
