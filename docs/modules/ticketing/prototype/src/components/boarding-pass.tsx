"use client";

import QRCode from "qrcode";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { dateTimeManila, peso, properCase } from "@/lib/format";
import { asset } from "@/lib/paths";
import { routeName } from "@/lib/reports";
import { computeFare, DEFAULT_CHECK_IN_MINUTES } from "@/lib/store";
import { codeOfTripNo, tripCode } from "@/lib/trip-routes";
import type { Db, Ticket } from "@/lib/types";

// E-boarding pass like an airline's (entry 51): PITX logo and a large QR, operator header
// band, passenger, PITX -> destination with codes, class and priority chips, then the trip
// details. Carries every field of the operators' manual ticket (Cagsawa sample, entry 39).
// The invoice part below is the original one (entry 39), BIR details still placeholders.
// The header band takes the operator's ticket color, PITX blue when not set.

const PITX_BLUE = "#1d4f9f";

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="text-sm font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

/** Dashed tear line with half-circle notches, like a boarding pass. */
function Tear() {
  return (
    <div className="relative my-2.5 h-0 border-t-2 border-dashed border-slate-200" aria-hidden>
      <span className="absolute -left-7 -top-3 h-6 w-6 rounded-full bg-slate-100" />
      <span className="absolute -right-7 -top-3 h-6 w-6 rounded-full bg-slate-100" />
    </div>
  );
}

const fmt = (ms: number, opts: Intl.DateTimeFormatOptions) =>
  Number.isNaN(ms) ? "-" : new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", ...opts }).format(ms);

export function BoardingPass({ db, ticket, className = "" }: { db: Db; ticket: Ticket; className?: string }) {
  const [qr, setQr] = useState("");
  const ticketNo = ticket.ticketNo;

  useEffect(() => {
    // Ticket number only, no passenger details in the code.
    QRCode.toDataURL(ticketNo, { width: 240, margin: 1 }).then(setQr);
  }, [ticketNo]);

  const trip = db.trips.find((t) => t.id === ticket.tripId);
  const route = db.routes.find((r) => r.id === trip?.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const bus = db.buses.find((b) => b.id === trip?.busId);
  const counter = db.counters.find((c) => c.id === ticket.counterId);
  const color = company?.ticketColor || PITX_BLUE;

  const destination = routeName(route?.description ?? "") || "-";
  const [town, province] = destination.split(",").map((s) => s.trim());
  const destCode = tripCode(destination) ?? codeOfTripNo(trip?.tripNo) ?? destination.replace(/[^A-Z]/gi, "").slice(0, 3).toUpperCase();

  const departs = trip ? Date.parse(`${trip.date}T${trip.time}:00+08:00`) : NaN;
  const checkIn = company?.checkInMinutes ?? DEFAULT_CHECK_IN_MINUTES;
  const time = (ms: number) => fmt(ms, { hour: "numeric", minute: "2-digit", hour12: true });
  const boarding = time(departs - checkIn * 60_000);

  const priority = ticket.fareType === "Senior" || ticket.fareType === "PWD";
  const state =
    ticket.status === "Voided"
      ? { label: "Voided", tone: "bg-red-600 text-white" }
      : ticket.status === "Boarded"
        ? { label: "Boarded", tone: "bg-slate-700 text-white" }
        : trip?.status === "Cancelled"
          ? { label: "Trip cancelled", tone: "bg-red-600 text-white" }
          : trip?.status === "Departed"
            ? { label: "Departed", tone: "bg-slate-700 text-white" }
            : trip?.status === "Boarding"
              ? { label: "Boarding now", tone: "bg-amber-400 text-slate-900" }
              : { label: "Scheduled", tone: "bg-green-700 text-white" };

  const refundPercent = company?.refundPercent;
  const restrictions = [
    refundPercent === 0 ? "Non-refundable" : refundPercent !== undefined ? `Refundable at ${refundPercent}% before departure` : "",
    company?.transferable === false ? "Non-transferable" : "",
  ].filter(Boolean);

  // BIR invoice part: placeholders until Finance confirms (entry 39). VAT status, ATP and
  // approved series differ per operator, so nothing here is final.
  const regular = route ? computeFare(route, "Adult", ticket.counterId) : ticket.fare;
  const discount = Math.max(0, regular - ticket.fare);
  const total = ticket.fare + (ticket.insurance ?? 0);
  const invoice: [string, string][] = [
    ["Regular fare", peso(regular)],
    ...(discount > 0 ? ([[`Less ${ticket.fareType} discount`, `-${peso(discount)}`]] as [string, string][]) : []),
    ...(ticket.insurance ? ([["Insurance", peso(ticket.insurance)]] as [string, string][]) : []),
    ["Total amount due", peso(total)],
    ["VAT breakdown", "To follow"],
  ];
  const vatStatus = company?.vatRegistered === undefined ? "Not set" : company.vatRegistered ? "VAT-registered" : "Non-VAT";
  const reprints = ticket.reprints ?? [];
  const lastReprint = reprints.at(-1);

  return (
    <div className={`mx-auto w-full max-w-[400px] space-y-3 ${className}`}>
    {/* The pass is a phone-shaped card, 9 by 19.5 like a phone screen (entry 55). */}
    <article
      className="flex w-full flex-col rounded-[28px] border border-slate-200 bg-white text-slate-900 shadow-sm"
      style={{ "--tk": color, aspectRatio: "9 / 19.5", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as CSSProperties}
    >
      {/* Operator band */}
      <header className="flex items-center gap-3 rounded-t-[27px] px-4 py-3 text-white" style={{ background: `linear-gradient(90deg, ${color}, ${color}cc)` }}>
        <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-md bg-white p-1">
          <CompanyLogo company={company} className="h-full w-full text-xs font-black text-[color:var(--tk)]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{properCase(company?.name) || "Bus operator"}</span>
          <span className="block text-[11px] font-semibold tracking-[0.18em] opacity-90">BOARDING PASS</span>
        </span>
        <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${state.tone}`}>{state.label}</span>
      </header>

      <div className="flex flex-1 flex-col justify-between px-5 pb-5 pt-4">
        {lastReprint && ticket.status !== "Voided" && (
          <div className="mb-3 rounded border-2 border-dashed border-red-600 px-2 py-1 text-center text-red-700">
            <div className="text-sm font-extrabold tracking-widest">REPRINT · COPY {reprints.length + 1}</div>
            <div className="text-[11px]">
              Not the original. Reprinted {dateTimeManila(lastReprint.at)} by {lastReprint.by} ({lastReprint.category})
            </div>
          </div>
        )}

        {/* PITX logo and the large QR */}
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/brand/pitx-stacked-on-light.png")} alt="PITX" className="mx-auto w-24" />
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={`QR code for ticket ${ticket.ticketNo}`} className="mx-auto mt-1" width={196} height={196} />
          ) : (
            <div className="mx-auto mt-1 h-[196px] w-[196px]" />
          )}
          <div className="mt-1 font-mono text-sm font-semibold">{ticket.ticketNo}</div>
          <div className="mt-2 text-lg font-bold uppercase leading-tight">{ticket.passengerName}</div>
          <div className="text-xs text-slate-500">
            {company?.transferable === false ? "Non-transferable · " : ""}
            {ticket.bookingRef ? `Booking ref ${ticket.bookingRef}` : `Ticket no. ${ticket.ticketNo}`}
          </div>
        </div>

        <Tear />

        {/* PITX -> destination */}
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3" style={{ gap: "0.75rem" }}>
          <div>
            <div className="text-3xl font-black leading-none">PITX</div>
            <div className="mt-1 text-[11px] text-slate-500">Parañaque</div>
          </div>
          <div className="flex items-center gap-1 text-[color:var(--tk)]" aria-hidden>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            <span className="flex-1 border-t-2 border-dotted border-current" />
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <rect x="4" y="3" width="16" height="15" rx="3" />
              <path d="M4 11h16M8 18v2.5M16 18v2.5" />
            </svg>
            <span className="flex-1 border-t-2 border-dotted border-current" />
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
          </div>
          <div className="text-right">
            <div className="text-3xl font-black leading-none">{destCode}</div>
            <div className="mt-1 text-[11px] text-slate-500">{province ? `${town}, ${province}` : town}</div>
          </div>
        </div>
        <div className="mt-2 flex justify-between text-sm font-semibold">
          <span>{time(departs)}</span>
          <span className="text-slate-500">{trip?.bay || "Bay to follow"}</span>
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {bus?.busClass && (
            <span className="rounded-md px-2.5 py-1 text-xs font-bold text-white" style={{ background: color }}>
              {bus.busClass}
            </span>
          )}
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
            {ticket.fareType === "Adult" ? "Regular" : ticket.fareType === "Senior" ? "Senior citizen" : ticket.fareType}
          </span>
          {priority && <span className="rounded-md bg-violet-600 px-2.5 py-1 text-xs font-bold text-white">Priority seat · rows 1 and 2</span>}
        </div>

        <Tear />

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3" style={{ gap: "0.6rem 1rem" }}>
          <Field label="Departure date">{fmt(departs, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</Field>
          <Field label="Be at the boarding gate before">
            <span className="border-b-2 pb-0.5" style={{ borderColor: color }}>
              {boarding}
            </span>
          </Field>
          <Field label="Trip no.">{trip?.tripNo ?? "-"}</Field>
          <Field label="Boarding gate">{trip?.bay || "Check the monitors"}</Field>
          <Field label="Bus no.">
            {bus?.bodyNo || "-"}
            <span className="block text-[11px] font-normal text-slate-500">Plate {bus?.plateNo ?? "-"}</span>
          </Field>
          <Field label="Seat">
            <span className="text-2xl font-black leading-none">{ticket.seatNo}</span>
          </Field>
          <Field label="Fare">{peso(ticket.fare)}</Field>
          <Field label="Mode of payment">{ticket.paymentMethod}</Field>
          <Field label="Issued at">
            {counter ? `${counter.description} (${counter.code})` : "Online"}
            <span className="block text-[11px] font-normal text-slate-500">{ticket.soldBy ?? "Online booking"}</span>
          </Field>
          <Field label="Date of issue">{dateTimeManila(ticket.issuedAt)}</Field>
        </dl>

        <p className="mt-3 text-center text-xs text-slate-600">
          Please check in not later than <b>{checkIn} minutes</b> before departure.
          {ticket.fareType !== "Adult" ? ` Bring your ${ticket.fareType === "Senior" ? "senior citizen" : ticket.fareType} ID.` : ""}
        </p>
        {restrictions.length > 0 && (
          <p className="mt-1 text-center text-xs font-bold uppercase tracking-wide" style={{ color }}>
            {restrictions.join(" · ")}
          </p>
        )}

      </div>
    </article>

    {/* Invoice: the original part (entry 39), under the pass */}
    <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
        <div className="text-xs">
          <div className="text-center font-bold tracking-widest">INVOICE</div>
          <div className="text-center text-[10px] text-slate-500">BIR details are placeholders, to be confirmed by Finance</div>
          <div className="mt-1 text-center">
            {company?.name}
            <br />
            {company?.address}
            <br />
            TIN {company?.tin || "Not set"} · {vatStatus}
          </div>
          <dl className="mt-2 space-y-0.5">
            {[
              ["Invoice no.", ticket.ticketNo],
              ["ATP no.", company?.atpNo || "Not set"],
              ["Approved series", company?.approvedSeries || "Not set"],
              ["MIN", company?.minNo || "Not set"],
              ["Serial no.", company?.serialNo || "Not set"],
              ["PTU no.", company?.ptuNo || "Not set"],
              ...invoice,
            ].map(([label, value]) => (
              <div key={label} className={`flex justify-between gap-4 ${label === "Total amount due" ? "font-bold" : ""}`}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
          {ticket.fareType !== "Adult" && (
            <p className="mt-1">
              {ticket.fareType} ID {ticket.idNo ? "on file" : "-"} · Name and signature: ____________
            </p>
          )}
          <p className="mt-2 text-center font-semibold">Invoice wording to follow (BIR)</p>
        </div>
        {route?.message && <p className="mt-3 border-t border-dashed border-slate-300 pt-3 text-center text-xs">{route.message}</p>}
    </section>
    </div>
  );
}
