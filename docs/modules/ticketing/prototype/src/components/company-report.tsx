"use client";

import { Fragment, useState } from "react";
import { CompanyMark } from "@/components/company-logo";
import { peso, properCase } from "@/lib/format";
import { routeName } from "@/lib/reports";
import { seatCapacity, tripCompanyId } from "@/lib/store";
import type { Company, Db, Ticket, Trip } from "@/lib/types";

// Report per bus company (entry 63): one row per company with its logo, opening to the
// company's per-route report. Operators see their own company, already open.

interface Line {
  trips: number;
  seats: number;
  tickets: number;
  revenue: number;
}
interface RouteLine extends Line {
  id: string;
  name: string;
}
interface CompanyLine extends Line {
  company: Company;
  routes: RouteLine[];
}

const blank = (): Line => ({ trips: 0, seats: 0, tickets: 0, revenue: 0 });
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 1000) / 10}%` : "0%");

export function companyReport(db: Db, trips: Trip[], tickets: Ticket[]): CompanyLine[] {
  const byCompany = new Map<string, CompanyLine>();
  const routeLines = new Map<string, RouteLine>();
  const lineFor = (trip: Trip) => {
    const companyId = tripCompanyId(db, trip);
    const company = db.companies.find((c) => c.id === companyId);
    if (!company) return null;
    const c = byCompany.get(company.id) ?? { company, routes: [], ...blank() };
    byCompany.set(company.id, c);
    let r = routeLines.get(trip.routeId);
    if (!r) {
      r = { id: trip.routeId, name: properCase(routeName(db.routes.find((x) => x.id === trip.routeId)?.description ?? "-")), ...blank() };
      routeLines.set(trip.routeId, r);
      c.routes.push(r);
    }
    return { c, r };
  };
  for (const trip of trips) {
    const hit = lineFor(trip);
    if (!hit) continue;
    const seats = trip.busId ? seatCapacity(db, trip) : 0;
    for (const x of [hit.c, hit.r]) {
      x.trips++;
      x.seats += seats;
    }
  }
  const tripById = new Map(trips.map((t) => [t.id, t]));
  for (const ticket of tickets) {
    const trip = tripById.get(ticket.tripId);
    const hit = trip && lineFor(trip);
    if (!hit) continue;
    for (const x of [hit.c, hit.r]) {
      x.tickets++;
      x.revenue += ticket.fare;
    }
  }
  const lines = [...byCompany.values()];
  for (const c of lines) c.routes.sort((a, b) => b.revenue - a.revenue || b.tickets - a.tickets || a.name.localeCompare(b.name));
  return lines.sort((a, b) => b.revenue - a.revenue || b.tickets - a.tickets || a.company.name.localeCompare(b.company.name));
}

export function CompanyRouteReport({
  db,
  trips,
  tickets,
  money,
  single,
}: {
  db: Db;
  trips: Trip[];
  tickets: Ticket[];
  money: boolean;
  /** An operator's own report: one company, opened. */
  single: boolean;
}) {
  const lines = companyReport(db, trips, tickets);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const isOpen = (id: string) => single || open.has(id);
  const toggle = (id: string) => setOpen((o) => {
    const next = new Set(o);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const measure = (l: Line) => (money ? l.revenue : l.tickets);
  const total = lines.reduce((n, l) => n + measure(l), 0);
  const totals = lines.reduce((t, l) => ({ trips: t.trips + l.trips, seats: t.seats + l.seats, tickets: t.tickets + l.tickets, revenue: t.revenue + l.revenue }), blank());

  if (lines.length === 0) return <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No trips match these filters.</p>;

  const cells = (l: Line, whole: number, strong = false) => (
    <>
      <td className="px-3 py-2 text-right tabular-nums">{l.trips}</td>
      <td className={`px-3 py-2 text-right tabular-nums ${strong ? "font-semibold" : ""}`}>{l.tickets}</td>
      {money && <td className={`px-3 py-2 text-right tabular-nums ${strong ? "font-semibold" : ""}`}>{peso(l.revenue)}</td>}
      {money && <td className="px-3 py-2 text-right tabular-nums text-slate-600">{l.tickets ? peso(l.revenue / l.tickets) : "-"}</td>}
      <td className="px-3 py-2 text-right tabular-nums text-slate-600" title="Tickets sold over seats available">{l.seats ? pct(l.tickets, l.seats) : "-"}</td>
      <td className="w-40 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 flex-1 rounded-r bg-slate-100">
            <span className="block h-2.5 rounded-r" style={{ width: `${whole ? (measure(l) / whole) * 100 : 0}%`, background: "var(--color-brand)" }} />
          </span>
          <span className="w-12 text-right text-xs tabular-nums text-slate-600">{pct(measure(l), whole)}</span>
        </div>
      </td>
    </>
  );

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {single
            ? "Your company's report, per route. Share is of your company's " + (money ? "revenue." : "tickets.")
            : `Every bus company, highest ${money ? "revenue" : "tickets"} first. Click a company to see its report per route.`}
        </p>
        {!single && (
          <button
            type="button"
            className="text-xs font-medium text-[var(--color-brand)] underline"
            onClick={() => setOpen(open.size === lines.length ? new Set() : new Set(lines.map((l) => l.company.id)))}
          >
            {open.size === lines.length ? "Close all" : "Open all"}
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">Bus company / route</th>
              <th className="px-3 py-2 text-right">Trips</th>
              <th className="px-3 py-2 text-right">Tickets sold</th>
              {money && <th className="px-3 py-2 text-right">Farebox revenue</th>}
              {money && <th className="px-3 py-2 text-right">Avg fare</th>}
              <th className="px-3 py-2 text-right">Seats sold</th>
              <th className="px-3 py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <Fragment key={l.company.id}>
                <tr
                  className={`border-t border-slate-200 ${single ? "" : "cursor-pointer hover:bg-slate-50"} ${isOpen(l.company.id) ? "bg-slate-50" : ""}`}
                  onClick={single ? undefined : () => toggle(l.company.id)}
                  aria-expanded={isOpen(l.company.id)}
                >
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-3">
                      {!single && <span className="w-3 text-slate-400">{isOpen(l.company.id) ? "▾" : "▸"}</span>}
                      <CompanyMark company={l.company} size={36} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{properCase(l.company.name)}</p>
                        <p className="text-xs text-slate-500">
                          {l.company.code} · {l.routes.length} route{l.routes.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                  </td>
                  {cells(l, total, true)}
                </tr>
                {isOpen(l.company.id) &&
                  l.routes.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100 text-slate-700">
                      <td className="py-1.5 pl-16 pr-3">{r.name}</td>
                      {cells(r, measure(l))}
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
          {!single && (
            <tfoot>
              <tr className="border-t border-slate-300 font-semibold text-slate-900">
                <td className="px-3 py-2">All {lines.length} bus companies</td>
                {cells(totals, total)}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!single && <p className="text-xs text-slate-500">A route&apos;s share is of its own company. Seats sold is tickets sold over seats available.</p>}
    </section>
  );
}
