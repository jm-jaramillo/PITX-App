"use client";

import Link from "next/link";
import { useState } from "react";
import { OVERVIEW_CHOICES, PeriodPicker, periodLabel, periodTitle, type Period } from "@/components/period-picker";
import { UpcomingBookings } from "@/components/upcoming-bookings";
import { peso, properCase, todayManila } from "@/lib/format";
import { ticketHref } from "@/lib/paths";
import { averageTicketTime, minSec } from "@/lib/reports";
import { departurePassed, routeDemand, scopedTickets, scopedTrips, seatCapacity, ticketProblems, tripCompanyId, useDb } from "@/lib/store";
import { BoardedIcon, GlobeIcon, PesoIcon, RefundIcon, SeatIcon, TicketIcon } from "@/components/ui-icons";
import { RouteDemandTable } from "@/components/route-demand";
import { RouteSales } from "@/components/route-sales";
import { RouteGroupReport } from "@/components/route-group-report";
import { PageTitle } from "@/components/page-title";
import { BarList, HourBars } from "@/components/charts";
import { PAYMENT_METHODS } from "@/lib/types";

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

  // Ticket counts with an icon each (entry 69). Revenue is in the headline cards above them.
  const ticketGroups = [
    { label: "Tickets sold", value: String(sold.length), unit: "tickets", Icon: TicketIcon, tone: "bg-blue-50 text-blue-700" },
    { label: "Online", value: String(sold.filter((t) => t.source === "Online").length), unit: "tickets", Icon: GlobeIcon, tone: "bg-sky-50 text-sky-700" },
    { label: "Boarded", value: String(tickets.filter((t) => t.status === "Boarded").length), unit: "passengers", Icon: BoardedIcon, tone: "bg-emerald-50 text-emerald-700" },
    { label: "Refunded / voided", value: String(tickets.length - sold.length), unit: "tickets", Icon: RefundIcon, tone: "bg-red-50 text-red-700" },
  ];
  // Seat sales against actual revenue, first on the page (entry 69): seats sold over seats on
  // trips with a unit, and the fares taken over the full-fare value of those seats.
  const running = trips.filter((t) => t.status !== "Cancelled" && t.busId);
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

  // Graphs: tickets sold by departure hour, how people paid, and (PITX Admin) by company.
  const hours = new Map<number, number>();
  for (const trip of trips) {
    const hour = Number(trip.time.slice(0, 2));
    hours.set(hour, (hours.get(hour) ?? 0) + sold.filter((t) => t.tripId === trip.id).length);
  }
  const byPayment = PAYMENT_METHODS.map((m) => {
    const rows = sold.filter((t) => t.paymentMethod === m);
    // Tellers count their cash blind at Close Sales, so they see ticket counts, not pesos.
    return { label: m, value: isTeller ? rows.length : rows.reduce((sum, t) => sum + t.fare, 0) };
  });
  const companyTotals = db.companies
    .map((c) => ({
      label: c.code,
      title: properCase(c.name),
      value: sold.filter((t) => tripCompanyId(db, trips.find((x) => x.id === t.tripId)!) === c.id).length,
    }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  const topCompanies = companyTotals.length > 8
    ? [...companyTotals.slice(0, 7), { label: "Other", title: "Other companies", value: companyTotals.slice(7).reduce((s2, c) => s2 + c.value, 0) }]
    : companyTotals;

  return (
    <div className="space-y-6">
      <PageTitle sub={`${company ? `${properCase(company.name)} · ` : ""}${periodLabel(period, today)}${periodLabel(period, today) === dates ? "" : `, ${dates}`}. The details are in Reports.`}
        when={periodTitle(period, today)}
        aside={<PeriodPicker value={period} today={today} onChange={setPeriod} choices={OVERVIEW_CHOICES} allowCustom={false} />}
      >
        Overview
      </PageTitle>

      <section className={`grid gap-3 ${isTeller ? "" : "md:grid-cols-2"}`}>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-blue-50 text-blue-700">
              <SeatIcon />
            </span>
            Seat sales
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900">
            {seatsSold.toLocaleString()} <span className="text-base font-medium text-slate-500">of {seatsOffered.toLocaleString()} seats</span>
          </p>
          <div className="mt-3 h-3 rounded-full bg-slate-100">
            <div className="h-3 rounded-full" style={{ width: `${Math.min(100, pct(seatsSold, seatsOffered))}%`, background: "var(--color-brand)" }} />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            <b className="text-slate-900">{pct(seatsSold, seatsOffered)}% sold</b> {toLeave.length > 0 && <> · {openSeats.toLocaleString()} still open on {trips_(toLeave.length)} to leave</>}
            {left.length > 0 && unsoldSeats > 0 && <> · {unsoldSeats.toLocaleString()} went unsold on {trips_(left.length)} that left</>}
            {toLeave.length === 0 && <> · no more trips to sell</>}
          </p>
        </div>
        {/* Tellers count their cash blind at Close Sales, so they don't see the sales total. */}
        {!isTeller && (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 text-emerald-700">
                <PesoIcon />
              </span>
              Actual revenue
            </div>
            <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900">{peso(revenue)}</p>
            <div className="mt-3 h-3 rounded-full bg-slate-100">
              <div className="h-3 rounded-full bg-emerald-600" style={{ width: `${Math.min(100, pct(revenue, fullValue))}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-600">
              <b className="text-slate-900">{pct(revenue, fullValue)}% of {peso(fullValue)}</b>, the value if every seat sold at the regular fare · average fare{" "}
              {sold.length ? peso(revenue / sold.length) : "-"}
            </p>
          </div>
        )}
      </section>

      {/* Split the way PITX reports operations, with the total (entry 77). */}
      <RouteGroupReport db={db} from={from} to={to} money={!isTeller} />

      <section className="space-y-2">
        <p className="section-head">Tickets</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {ticketGroups.map((s) => (
            <div key={s.label} className="kpi">
              <div className="flex items-center gap-2">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${s.tone}`}>
                  <s.Icon className="h-4 w-4" />
                </span>
                <div className="kpi-label">{s.label}</div>
              </div>
              <div className="kpi-value">
                <strong>{s.value}</strong>
                {s.unit && <span>{s.unit}</span>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <p className="section-head">Ticketing and Boarding KPIs</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {times.map(({ label, t }) => (
            <div key={label} className="kpi" title="KPI 11: on-site from the first seat picked to payment, online from the first seat held to payment">
              <div className="kpi-label">{label}</div>
              <div className="kpi-value">
                <strong>{t.payments ? minSec(t.avgSeconds) : "-"}</strong>
                <span>{t.payments ? `${t.payments} payments · target ${minSec(target)}` : `target ${minSec(target)}`}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* What is already sold for the week ahead (entry 66). */}
      <UpcomingBookings db={db} today={today} picked={from === to ? from : ""} onPick={(d) => setPeriod({ from: d, to: d })} />

      {/* Operators run many routes: how the period's sales split across them (entry 61). */}
      {!isTeller && <RouteSales db={db} from={from} to={to} showCompany={isAdmin} />}

      <section className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-2">
          <p className="section-head mb-3">Tickets sold by departure hour</p>
          <HourBars data={hours} unit="tickets" />
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="section-head mb-3">{isTeller ? "Tickets by payment mode" : "Farebox revenue by payment mode"}</p>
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
