"use client";

import { useState } from "react";
import { properCase, todayManila } from "@/lib/format";
import { routeName } from "@/lib/reports";
import { getLayout } from "@/lib/seat-layouts";
import { assignUnit, scopedTrips, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";

// Bus Assignment (entry 71): the Operator Admin sets the bus for each of its trips, which
// decides the seat map tellers sell from. A bus can't run two trips at the same time, and
// a smaller bus is refused while sold seats would not fit.

export default function BusAssignmentPage() {
  const db = useDb();
  const [date, setDate] = useState(todayManila());
  const [error, setError] = useState<string | null>(null);

  const trips = scopedTrips(db)
    .filter((t) => t.date === date && t.status !== "Cancelled")
    .sort((a, b) => a.time.localeCompare(b.time));
  const buses = db.buses
    .filter((b) => b.companyId === db.session?.companyId && b.status === "Active")
    .sort((a, b) => (a.bodyNo || a.plateNo).localeCompare(b.bodyNo || b.plateNo, undefined, { numeric: true }));
  const seatsOf = (busTypeId: string) => getLayout(db.busTypes.find((t) => t.id === busTypeId)?.layoutId)?.seats ?? 0;
  const noBus = trips.filter((t) => !t.busId && t.status !== "Departed").length;

  return (
    <div className="space-y-4">
      <PageTitle sub="Set the bus for each trip. Tellers sell from its seat map.">Bus Assignment</PageTitle>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <p className={`text-sm ${noBus ? "font-semibold text-red-700" : "text-slate-600"}`}>
          {noBus ? `${noBus} trip${noBus === 1 ? "" : "s"} still need a bus: tellers can't sell them.` : "Every trip has a bus."}
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Trip</th>
              <th className="px-3 py-2">Destination</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Sold</th>
              <th className="px-3 py-2">Bus</th>
            </tr>
          </thead>
          <tbody>
            {trips.map((t) => {
              const sold = db.tickets.filter((x) => x.tripId === t.id && x.status !== "Voided").length;
              const route = db.routes.find((r) => r.id === t.routeId);
              const locked = t.status === "Departed";
              return (
                <tr key={t.id} className={`border-t border-slate-100 ${!t.busId && !locked ? "bg-red-50/50" : ""}`}>
                  <td className="px-3 py-2 font-semibold">{t.time}</td>
                  <td className="px-3 py-2">{t.tripNo}</td>
                  <td className="px-3 py-2">{properCase(routeName(route?.description ?? ""))}</td>
                  <td className="px-3 py-2">{t.status}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{sold}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Bus for ${t.tripNo} ${t.time}`}
                      className="!mt-0 min-w-56"
                      value={t.busId}
                      disabled={locked}
                      onChange={(e) => setError(assignUnit(t.id, e.target.value))}
                    >
                      <option value="">No bus yet</option>
                      {buses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bodyNo ? `${b.bodyNo} · ` : ""}
                          {b.plateNo} · {seatsOf(b.busTypeId)} seats
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
            {trips.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                  No trips on this date.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
