// Month against month (entry 65): sales per route per day, for this month and the months
// before it. Real tickets count wherever there are any. The sample data only starts today,
// so on sample data the days before it are made up here from each route's fare, the same
// every time (nothing is saved, so it costs no browser storage). On PITX data only real
// tickets count.

import { addDays } from "@/lib/seed";
import { routeName } from "@/lib/reports";
import { scopedTrips } from "@/lib/store";
import type { Db, Route } from "@/lib/types";

export interface Totals {
  tickets: number;
  revenue: number;
}
export interface MonthLine extends Totals {
  month: string; // YYYY-MM
  /** Days 1 to today's day of the month only, to compare with this month so far. */
  sameDays: Totals;
  days: number;
}
export interface RouteRace {
  routeId: string;
  name: string;
  company: string;
  now: Totals;
  before: Totals;
  rank: number;
  lastRank: number;
}

const zero = (): Totals => ({ tickets: 0, revenue: 0 });

/** A small, steady hash: the same text always gives the same number. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

// More travel around Holy Week, summer and the holidays, quieter in the rainy months.
const SEASON = [0.95, 0.85, 0.95, 1.15, 1.2, 1.0, 0.85, 0.85, 0.9, 0.95, 1.05, 1.3];

function madeUp(route: Route, date: string): Totals {
  const base = 18 + hash(route.id) * 34;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const week = weekday === 5 || weekday === 0 ? 1.25 : weekday === 6 ? 1.1 : 0.92;
  const noise = 0.75 + hash(`${route.id}|${date}`) * 0.5;
  const tickets = Math.round(base * SEASON[Number(date.slice(5, 7)) - 1] * week * noise);
  return { tickets, revenue: Math.round(tickets * route.price * 0.93) };
}

const monthOf = (date: string) => date.slice(0, 7);
const firstOf = (month: string) => `${month}-01`;
function lastOf(month: string): string {
  return addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, -1);
}
function prevMonth(month: string): string {
  return monthOf(addDays(firstOf(month), -1));
}

/** Sales per route per day from `from` to `to`, for the routes this person can see. */
function routeDays(db: Db, from: string, to: string, companyId: string): Map<string, Map<string, Totals>> {
  const trips = scopedTrips(db).filter((t) => t.date >= from && t.date <= to && t.status !== "Cancelled");
  const routes = db.routes.filter((r) => !companyId || r.companyId === companyId);
  const out = new Map<string, Map<string, Totals>>(routes.map((r) => [r.id, new Map()]));
  const tripById = new Map(trips.map((t) => [t.id, t]));
  for (const ticket of db.tickets) {
    if (ticket.status === "Voided") continue;
    const trip = tripById.get(ticket.tripId);
    if (!trip) continue;
    const days = out.get(trip.routeId);
    if (!days) continue;
    const day = days.get(trip.date) ?? zero();
    day.tickets++;
    day.revenue += ticket.fare;
    days.set(trip.date, day);
  }
  const sampleStart = db.source === "pitx" ? "" : (db.seededOn ?? "");
  if (sampleStart) {
    for (const route of routes) {
      const days = out.get(route.id)!;
      for (let d = from; d <= to && d < sampleStart; d = addDays(d, 1)) days.set(d, madeUp(route, d));
    }
  }
  return out;
}

function add(into: Totals, x: Totals | undefined) {
  if (!x) return;
  into.tickets += x.tickets;
  into.revenue += x.revenue;
}

/**
 * The last `count` months, oldest first, up to this month (to today). Operators see their own
 * routes; PITX Admin every route.
 */
export function monthHistory(db: Db, today: string, count = 6, companyId = "") {
  const months: string[] = [monthOf(today)];
  while (months.length < count) months.unshift(prevMonth(months[0]));
  const from = firstOf(months[0]);
  const daysByRoute = routeDays(db, from, today, companyId);
  const dayOfMonth = Number(today.slice(8, 10));

  const lines: MonthLine[] = months.map((month) => {
    const end = month === monthOf(today) ? today : lastOf(month);
    const line: MonthLine = { month, ...zero(), sameDays: zero(), days: Number(end.slice(8, 10)) };
    for (const days of daysByRoute.values()) {
      for (const [date, t] of days) {
        if (monthOf(date) !== month || date > end) continue;
        add(line, t);
        if (Number(date.slice(8, 10)) <= dayOfMonth) add(line.sameDays, t);
      }
    }
    return line;
  });

  // Route race: this month so far against the same days last month, ranked by revenue.
  const thisMonth = monthOf(today);
  const lastMonth = prevMonth(thisMonth);
  const race: RouteRace[] = [...daysByRoute.entries()].map(([routeId, days]) => {
    const now = zero();
    const before = zero();
    for (const [date, t] of days) {
      if (Number(date.slice(8, 10)) > dayOfMonth) continue;
      if (monthOf(date) === thisMonth) add(now, t);
      else if (monthOf(date) === lastMonth) add(before, t);
    }
    const route = db.routes.find((r) => r.id === routeId);
    return {
      routeId,
      name: routeName(route?.description ?? "-"),
      company: db.companies.find((c) => c.id === route?.companyId)?.code ?? "-",
      now,
      before,
      rank: 0,
      lastRank: 0,
    };
  });
  [...race].sort((a, b) => b.before.revenue - a.before.revenue).forEach((r, i) => (r.lastRank = i + 1));
  race.sort((a, b) => b.now.revenue - a.now.revenue || b.now.tickets - a.now.tickets).forEach((r, i) => (r.rank = i + 1));

  return { lines, race: race.filter((r) => r.now.tickets || r.before.tickets), dayOfMonth };
}
