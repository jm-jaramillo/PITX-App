"use client";

import { peso } from "@/lib/format";
import { routeGroupOf, ROUTE_GROUPS } from "@/lib/places";
import { routeName } from "@/lib/reports";
import { scopedTrips, seatCapacity, tripCompanyId } from "@/lib/store";
import type { Db } from "@/lib/types";

// Sales by route group (entry 77): split the way PITX reports operations, Bicol, Labazon,
// Mindoro, Visayas, Mindanao and Northern Routes, with the total underneath. Trips, seats,
// seat sales, tickets, online, boarded, no-shows, refunds and (when allowed) revenue.

export interface GroupRow {
  group: string;
  trips: number;
  seats: number;
  sold: number;
  online: number;
  boarded: number;
  noShow: number;
  voided: number;
  revenue: number;
}

const blank = (group: string): GroupRow => ({ group, trips: 0, seats: 0, sold: 0, online: 0, boarded: 0, noShow: 0, voided: 0, revenue: 0 });

export function routeGroupRows(db: Db, from: string, to: string, companyId = ""): { rows: GroupRow[]; total: GroupRow } {
  const map = new Map<string, GroupRow>();
  const trips = scopedTrips(db).filter(
    (t) => t.date >= from && t.date <= to && t.status !== "Cancelled" && (!companyId || tripCompanyId(db, t) === companyId),
  );
  for (const trip of trips) {
    const route = db.routes.find((r) => r.id === trip.routeId);
    const group = routeGroupOf(routeName(route?.description ?? "")) ?? "Other";
    const row = map.get(group) ?? blank(group);
    // No-shows only once the bus is marked Departed, the same rule as the manifest.
    const left = trip.status === "Departed";
    row.trips++;
    row.seats += trip.busId ? seatCapacity(db, trip) : 0;
    for (const t of db.tickets) {
      if (t.tripId !== trip.id) continue;
      if (t.status === "Voided") {
        row.voided++;
        continue;
      }
      row.sold++;
      row.revenue += t.fare;
      if (t.source === "Online") row.online++;
      if (t.status === "Boarded") row.boarded++;
      else if (left) row.noShow++;
    }
    map.set(group, row);
  }
  const order = (g: string) => {
    const i = (ROUTE_GROUPS as readonly string[]).indexOf(g);
    return i < 0 ? 99 : i;
  };
  const rows = [...map.values()].sort((a, b) => order(a.group) - order(b.group));
  const total = rows.reduce(
    (t, r) => ({
      ...t,
      trips: t.trips + r.trips,
      seats: t.seats + r.seats,
      sold: t.sold + r.sold,
      online: t.online + r.online,
      boarded: t.boarded + r.boarded,
      noShow: t.noShow + r.noShow,
      voided: t.voided + r.voided,
      revenue: t.revenue + r.revenue,
    }),
    blank("Total"),
  );
  return { rows, total };
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function RouteGroupReport({
  db,
  from,
  to,
  companyId = "",
  money = true,
  title = "Sales by route group",
}: {
  db: Db;
  from: string;
  to: string;
  companyId?: string;
  money?: boolean;
  title?: string;
}) {
  const { rows, total } = routeGroupRows(db, from, to, companyId);
  const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
  const thr = `${th} text-right`;
  const num = "px-3 py-2 text-right tabular-nums";

  const line = (r: GroupRow, isTotal = false) => {
    const fill = pct(r.sold, r.seats);
    return (
      <tr key={r.group} className={isTotal ? "border-t-2 border-slate-300 bg-slate-50 font-semibold" : "border-t border-slate-100"}>
        <td className="px-3 py-2 font-medium">{r.group}</td>
        <td className={num}>{r.trips}</td>
        <td className={num}>{r.seats.toLocaleString()}</td>
        <td className={num}>{r.sold.toLocaleString()}</td>
        <td className="px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="h-2 w-20 rounded-full bg-slate-100">
              <div className="h-2 rounded-full" style={{ width: `${Math.min(100, fill)}%`, background: "var(--color-brand)" }} />
            </div>
            <span className="tabular-nums">{fill}%</span>
          </div>
        </td>
        <td className={num}>{r.online.toLocaleString()}</td>
        <td className={num}>{r.boarded.toLocaleString()}</td>
        <td className={`${num} ${r.noShow ? "text-red-700" : ""}`}>{r.noShow.toLocaleString()}</td>
        <td className={num}>{r.voided.toLocaleString()}</td>
        {money && <td className={num}>{peso(r.revenue)}</td>}
        {money && <td className={num}>{isTotal ? "100%" : `${pct(r.revenue, total.revenue)}%`}</td>}
      </tr>
    );
  };

  return (
    <section className="space-y-2">
      <p className="section-head">{title}</p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className={th}>Route group</th>
              <th className={thr}>Trips</th>
              <th className={thr}>Seats</th>
              <th className={thr}>Sold</th>
              <th className={th}>Seat sales</th>
              <th className={thr}>Online</th>
              <th className={thr}>Boarded</th>
              <th className={thr}>No-show</th>
              <th className={thr}>Refunded / voided</th>
              {money && <th className={thr}>Revenue</th>}
              {money && <th className={thr}>Share</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => line(r))}
            {rows.length > 0 ? (
              line(total, true)
            ) : (
              <tr>
                <td colSpan={money ? 11 : 9} className="px-3 py-6 text-center text-slate-500">
                  No trips in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
