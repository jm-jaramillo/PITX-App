"use client";

import Link from "next/link";
import { useState } from "react";
import { OVERVIEW_CHOICES, PeriodPicker, periodLabel, periodTitle, type Period } from "@/components/period-picker";
import { UpcomingBookings } from "@/components/upcoming-bookings";
import { peso, properCase, todayManila } from "@/lib/format";
import { ticketHref } from "@/lib/paths";
import { averageTicketTime, minSec } from "@/lib/reports";
import type { ReactNode } from "react";
import { departurePassed, openShift, routeDemand, scopedTickets, scopedTrips, seatCapacity, ticketAvailability, ticketProblems, tripCompanyId, useDb } from "@/lib/store";
import { routeName } from "@/lib/reports";
import { BoardedIcon, GlobeIcon, PesoIcon, RefundIcon, SeatIcon, TicketIcon } from "@/components/ui-icons";
import { RouteDemandTable } from "@/components/route-demand";
import { RouteSales } from "@/components/route-sales";
import { RouteGroupReport } from "@/components/route-group-report";
import { PageTitle } from "@/components/page-title";
import { BarList, HourBars } from "@/components/charts";
import { PAYMENT_METHODS, paymentLabel } from "@/lib/types";

export default function OverviewPage() {
  const db = useDb();
  const today = todayManila();
  // Opens on today; pick another period for the same dashboard (entry 58).
  const [period, setPeriod] = useState<Period>(() => ({ from: today, to: today }));
  const { from, to } = period;
  const dates = from === to ? from : `${from} to ${to}`;
  const trips = scopedTrips(db)
    .filter((t) => t.date >= from && t.date <= to)
    .sort((a, b) => a.time.localeCompare(b.time));
  const tripIds = new Set(trips.map((t) => t.id));
  const tickets = scopedTickets(db).filter((t) => tripIds.has(t.tripId));
  const sold = tickets.filter((t) => t.status !== "Voided");
  const problems = ticketProblems(db, today);
  const company = db.companies.find((c) => c.id === db.session?.companyId);

  // Seat sales against actual revenue, first on the page (entry 69): seats sold over seats on
  // trips with a unit, and the fares taken over the full-fare value of those seats.
  const running = trips.filter((t) => t.status !== "Cancelled");
  const runningIds = new Set(running.map((t) => t.id));
  // Open seats only count on trips still to leave, like POS and the availability board (entry 72).
  // Empty seats on trips that already left went unsold.
  const gone = (t: (typeof running)[number]) => t.status === "Departed" || departurePassed(t);
  const soldOn = (list: typeof running) => {
    const ids = new Set(list.map((t) => t.id));
    return sold.filter((t) => ids.has(t.tripId)).length;
  };
  const toLeave = running.filter((t) => !gone(t));
  const left = running.filter(gone);
  const openSeats = Math.max(0, toLeave.reduce((n, t) => n + seatCapacity(db, t), 0) - soldOn(toLeave));
  const unsoldSeats = Math.max(0, left.reduce((n, t) => n + seatCapacity(db, t), 0) - soldOn(left));
  const trips_ = (n: number) => `${n} trip${n === 1 ? "" : "s"}`;
  const seatsOffered = running.reduce((n, t) => n + seatCapacity(db, t), 0);
  const seatsSold = sold.filter((t) => runningIds.has(t.tripId)).length;
  const fullValue = running.reduce((n, t) => n + seatCapacity(db, t) * (db.routes.find((r) => r.id === t.routeId)?.price ?? 0), 0);
  const revenue = sold.reduce((sum, t) => sum + t.fare, 0);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const isTeller = db.session?.role === "Teller";
  const isAdmin = db.session?.role === "PITX Admin";

  // KPI 11: average ticket time, on-site (first seat picked to payment) and online (first
  // seat held to payment). Tellers see their own on-site time.
  const target = db.settings.issueTargetSeconds;
  const scope = { companyId: db.session?.companyId ?? "", teller: isTeller ? db.session?.name : "" };
  const onSite = averageTicketTime(db, from, to, "Counter", scope);
  const online = averageTicketTime(db, from, to, "Online", scope);
  const times = isTeller ? [{ label: "Your average ticket time · On-site", t: onSite }] : [
    { label: "Average ticket time · On-site", t: onSite },
    { label: "Average ticket time · Online", t: online },
  ];
  const demand = isTeller ? [] : routeDemand(db, from, to);

  // The teller's own counter (entry 104): their sales, this shift and refunds.
  const shift = openShift(db);
  const mine = tickets.filter((t) => t.source === "Counter" && t.soldBy === db.session?.name);
  const mineSold = mine.filter((t) => t.status !== "Voided");
  const shiftSold = shift ? mineSold.filter((t) => t.staffIdNo === shift.idNo && t.issuedAt >= shift.startedAt).length : 0;
  const online_ = sold.filter((t) => t.source === "Online").length;
  const boarded = tickets.filter((t) => t.status === "Boarded").length;
  const voided = tickets.length - sold.length;
  // Next trips to sell today, soonest first, for the teller (entry 104).
  const nextTrips = from === today
    ? toLeave
        .filter((t) => t.date === today)
        .map((t) => ({ trip: t, a: ticketAvailability(db, t) }))
        .filter(({ a }) => a.left > 0)
        .slice(0, 8)
    : [];
  const timeTone = (sec: number) => (sec <= target ? "text-emerald-700" : "text-red-700");
  const timeNote = (sec: number) => (sec <= target ? "On target" : `${minSec(sec - target)} over target`);

  // Graphs: tickets sold by departure hour, how people paid, and (PITX Admin) by company.
  const hours = new Map<number, number>();
  for (const trip of trips) {
    const hour = Number(trip.time.slice(0, 2));
    hours.set(hour, (hours.get(hour) ?? 0) + (isTeller ? mineSold : sold).filter((t) => t.tripId === trip.id).length);
  }
  const byPayment = PAYMENT_METHODS.map((m) => {
    const rows = (isTeller ? mineSold : sold).filter((t) => t.paymentMethod === m);
    // Tellers count their cash blind at Close Sales, so they see ticket counts, not pesos.
    return { label: paymentLabel(m), value: isTeller ? rows.length : rows.reduce((sum, t) => sum + t.fare, 0) };
  });
  const companyTotals = db.companies
    .map((c) => ({
      label: c.code,
      title: properCase(c.name),
      value: sold.filter((t) => tripCompanyId(db, trips.find((x) => x.id === t.tripId)!) === c.id).length,
    }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  const topCompanies = companyTotals.length > 10
    ? [...companyTotals.slice(0, 9), { label: "Other", title: `${companyTotals.length - 9} other companies`, value: companyTotals.slice(9).reduce((s2, c) => s2 + c.value, 0), muted: true }]
    : companyTotals;

  return (
    <div className="space-y-6">
      <PageTitle sub={`${company ? `${properCase(company.name)} · ` : ""}${periodLabel(period, today)}${periodLabel(period, today) === dates ? "" : `, ${dates}`}. The details are in Reports.`}
        when={periodTitle(period, today)}
        aside={<PeriodPicker value={period} today={today} onChange={setPeriod} choices={OVERVIEW_CHOICES} allowCustom={false} />}
      >
        Overview
      </PageTitle>

      {/* One KPI strip for the day (entry 104): seats, money, tickets, ticket time. */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key figures">
        <Kpi icon={<SeatIcon />} tone="bg-blue-50 text-blue-700" label="Seat sales">
          <p className="text-3xl font-bold tabular-nums text-slate-900">
            {pct(seatsSold, seatsOffered)}% <span className="text-sm font-medium text-slate-500">{seatsSold.toLocaleString()} of {seatsOffered.toLocaleString()}</span>
          </p>
          <Meter value={pct(seatsSold, seatsOffered)} color="var(--color-brand)" />
          <p className="text-xs text-slate-600">
            {toLeave.length > 0 ? <>{openSeats.toLocaleString()} open on {trips_(toLeave.length)} to leave</> : "No more trips to sell"}
            {left.length > 0 && unsoldSeats > 0 && <> · {unsoldSeats.toLocaleString()} unsold on {trips_(left.length)} gone</>}
          </p>
        </Kpi>

        {isTeller ? (
          <>
            <Kpi icon={<TicketIcon className="h-5 w-5" />} tone="bg-sky-50 text-sky-700" label="Your tickets">
              <p className="text-3xl font-bold tabular-nums text-slate-900">
                {mineSold.length} <span className="text-sm font-medium text-slate-500">sold at this teller</span>
              </p>
              <p className="text-xs text-slate-600">
                {shift ? <>This shift ({shift.staffName}): <b>{shiftSold}</b></> : "No shift open"}
                {from === today && <> · <Link className="text-brand underline" href="/my-sales">My Sales</Link></>}
              </p>
            </Kpi>
            <Kpi icon={<RefundIcon className="h-5 w-5" />} tone="bg-red-50 text-red-700" label="Refunded / voided">
              <p className="text-3xl font-bold tabular-nums text-slate-900">
                {mine.length - mineSold.length} <span className="text-sm font-medium text-slate-500">of your tickets</span>
              </p>
            </Kpi>
          </>
        ) : (
          <>
            <Kpi icon={<PesoIcon />} tone="bg-emerald-50 text-emerald-700" label="Actual revenue">
              <p className="text-3xl font-bold tabular-nums text-slate-900">{peso(revenue)}</p>
              <Meter value={pct(revenue, fullValue)} color="#047857" />
              <p className="text-xs text-slate-600" title="The value if every seat sold at the regular fare">
                {pct(revenue, fullValue)}% of {peso(fullValue)} full-fare value · avg {sold.length ? peso(revenue / sold.length) : "-"}
              </p>
            </Kpi>
            <Kpi icon={<TicketIcon className="h-5 w-5" />} tone="bg-sky-50 text-sky-700" label="Tickets sold">
              <p className="text-3xl font-bold tabular-nums text-slate-900">{sold.length.toLocaleString()}</p>
              <ul className="grid grid-cols-3 gap-1 text-xs text-slate-600">
                <li className="flex items-center gap-1" title="Bought online"><GlobeIcon className="h-3.5 w-3.5 text-sky-700" /> {online_.toLocaleString()} online</li>
                <li className="flex items-center gap-1" title="Passengers boarded"><BoardedIcon className="h-3.5 w-3.5 text-emerald-700" /> {boarded.toLocaleString()} boarded</li>
                <li className="flex items-center gap-1" title="Refunded or voided"><RefundIcon className="h-3.5 w-3.5 text-red-700" /> {voided.toLocaleString()} void</li>
              </ul>
            </Kpi>
          </>
        )}

        <Kpi icon={<BoardedIcon className="h-5 w-5" />} tone="bg-violet-50 text-violet-700" label={isTeller ? "Your ticket time (KPI 11)" : "Ticket time (KPI 11)"}>
          <ul className="space-y-1.5" title="KPI 11: on-site from the first seat picked to payment, online from the first seat held to payment">
            {times.map(({ label, t }) => (
              <li key={label} className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-xs text-slate-500">{label.replace(/^.*· /, "")}</span>
                <span className="text-xl font-bold tabular-nums text-slate-900">{t.payments ? minSec(t.avgSeconds) : "-"}</span>
                <span className={`w-full text-xs font-semibold ${t.payments ? timeTone(t.avgSeconds) : "text-slate-400"}`}>
                  {t.payments ? `${timeNote(t.avgSeconds)} · ${t.payments} payments` : "No payments yet"}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">Target {minSec(target)}</p>
        </Kpi>
      </section>

      {/* Tellers: the next trips with seats to sell (entry 104). */}
      {isTeller && from === today && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <p className="section-head">Next trips to sell</p>
            <Link href="/pos" className="text-sm font-semibold text-brand underline">Onsite Ticketing</Link>
          </div>
          {nextTrips.length === 0 ? (
            <p className="text-sm text-slate-500">No more trips with open seats today.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {nextTrips.map(({ trip, a }) => (
                <li key={trip.id}>
                  <Link href="/pos" className="block rounded-xl border-2 border-slate-200 p-3 hover:border-brand">
                    <span className="block text-2xl font-bold tabular-nums">{trip.time.slice(0, 5)}</span>
                    <span className="block truncate text-sm font-semibold">{routeName(db.routes.find((r) => r.id === trip.routeId)?.description ?? "")}</span>
                    <span className={`block text-xs ${a.status === "Available" ? "text-slate-500" : "font-semibold text-amber-700"}`}>
                      {a.left} seats left{a.status === "Available" ? "" : ` · ${a.status}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Split the way PITX reports operations, with the total (entry 77). Company-wide, so not for tellers. */}
      {!isTeller && <RouteGroupReport db={db} from={from} to={to} money />}

      {/* What is already sold for the week ahead (entry 66). */}
      <UpcomingBookings db={db} today={today} picked={from === to ? from : ""} onPick={(d) => setPeriod({ from: d, to: d })} />

      {/* Operators run many routes: how the period's sales split across them (entry 61). */}
      {!isTeller && <RouteSales db={db} from={from} to={to} showCompany={isAdmin} />}

      <section className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-2">
          <p className="section-head mb-3">{isTeller ? "Your tickets by departure hour" : "Tickets sold by departure hour"}</p>
          <HourBars data={hours} unit="tickets" />
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="section-head mb-3">{isTeller ? "Your tickets by payment mode" : "Farebox revenue by payment mode"}</p>
          <BarList data={byPayment} format={isTeller ? (v) => `${v} tickets` : peso} />
        </div>
        {isAdmin && topCompanies.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-3">
            <p className="section-head mb-3">Tickets sold by bus company</p>
            <BarList data={topCompanies} format={(v) => `${v} tickets`} />
          </div>
        )}
      </section>

      {demand.length > 0 && (
        <section className="space-y-2">
          <p className="section-head">Passengers served by route</p>
          <RouteDemandTable rows={demand} top={5} showCompany={isAdmin} />
          <p className="text-xs text-slate-500">Click a group to see its top 5 routes. Load factor is boarded over seats available.</p>
        </section>
      )}

      {/* Passengers needing attention are about today, whatever period is picked. */}
      {problems.length > 0 && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4">
          <h2 className="text-sm font-semibold text-red-900">
            {problems.length} passenger{problems.length > 1 ? "s" : ""} need attention today
          </h2>
          <ul className="mt-2 space-y-1 text-sm text-red-900">
            {problems.map(({ ticket, trip, reason }) => (
              <li key={ticket.id}>
                <Link className="underline" href={ticketHref(ticket.id)}>
                  {ticket.ticketNo}
                </Link>{" "}
                · {ticket.passengerName} · {trip.tripNo} seat {ticket.seatNo} · {reason}
              </li>
            ))}
          </ul>
        </div>
      )}

    </div>
  );
}

/** One card in the KPI strip (entry 104). */
function Kpi({ icon, tone, label, children }: { icon: ReactNode; tone: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone}`}>{icon}</span>
        {label}
      </div>
      {children}
    </div>
  );
}

/** A thin progress bar, 0 to 100. */
function Meter({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-2 rounded-full bg-slate-100" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2 rounded-full" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  );
}
