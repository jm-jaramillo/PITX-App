"use client";

import QRCode from "qrcode";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { dateTimeManila, peso, properCase } from "@/lib/format";
import { asset } from "@/lib/paths";
import { routeName } from "@/lib/reports";
import { computeFare, DEFAULT_CHECK_IN_MINUTES } from "@/lib/store";
import type { Db, Ticket } from "@/lib/types";

// The ticket, boarding pass and invoice in one, laid out like the operators' own coupon
// (Cagsawa manual ticket no. 130233 C, entries 39 and 50): operator header with TIN, ticket
// number in red, ruled boxes for passenger, origin and destination, date, time, seat, class,
// boarding, fare, then restrictions, check-in notice and the BIR fine print. Lines and headings
// take the operator's ticket color (Cagsawa green), PITX blue when not set.

const PITX_BLUE = "#1d4f9f";
const PAPER = "#fbfbea";
const INK = "#18306b";

function Box({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 border-[color:var(--tk)] px-1.5 py-1 ${className}`}>
      <div className="text-[9px] font-bold uppercase leading-tight tracking-wide text-[color:var(--tk)]">{label}</div>
      <div className="mt-0.5 break-words text-[13px] font-semibold leading-tight" style={{ color: INK }}>
        {children}
      </div>
    </div>
  );
}

function time12(time: string | undefined): string {
  if (!time) return "-";
  const [h, m] = time.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function BoardingPass({ db, ticket, className = "" }: { db: Db; ticket: Ticket; className?: string }) {
  const [qr, setQr] = useState("");
  const ticketNo = ticket.ticketNo;

  useEffect(() => {
    // Ticket number only, no passenger details in the code.
    QRCode.toDataURL(ticketNo, { width: 200, margin: 1 }).then(setQr);
  }, [ticketNo]);

  const trip = db.trips.find((t) => t.id === ticket.tripId);
  const route = db.routes.find((r) => r.id === trip?.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const bus = db.buses.find((b) => b.id === trip?.busId);
  const counter = db.counters.find((c) => c.id === ticket.counterId);
  const color = company?.ticketColor || PITX_BLUE;

  const departs = trip ? Date.parse(`${trip.date}T${trip.time}:00+08:00`) : NaN;
  const checkIn = company?.checkInMinutes ?? DEFAULT_CHECK_IN_MINUTES;
  const boarding = Number.isNaN(departs)
    ? "-"
    : new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", hour12: true }).format(
        departs - checkIn * 60_000,
      );
  const date = trip
    ? new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(departs)
    : "-";

  // The operator's own class names (e.g. Cagsawa: Royale, Royale Elite), this bus's ticked.
  const classes = [
    ...new Set(db.buses.filter((b) => b.companyId === company?.id && b.busClass).map((b) => b.busClass as string)),
  ].sort();
  if (bus?.busClass && !classes.includes(bus.busClass)) classes.push(bus.busClass);

  const refundPercent = company?.refundPercent;
  const restrictions = [
    refundPercent === 0 ? "Non-refundable" : refundPercent !== undefined ? `Refundable at ${refundPercent}% before departure` : "",
    company?.transferable === false ? "Non-transferable" : "",
  ].filter(Boolean);

  // BIR invoice part: placeholders until Finance confirms (entry 39).
  const regular = route ? computeFare(route, "Adult", ticket.counterId) : ticket.fare;
  const discount = Math.max(0, regular - ticket.fare);
  const total = ticket.fare + (ticket.insurance ?? 0);
  const vatStatus = company?.vatRegistered === undefined ? "VAT status not set" : company.vatRegistered ? "VAT Reg." : "Non-VAT Reg.";
  const reprints = ticket.reprints ?? [];
  const lastReprint = reprints.at(-1);
  const remarks = [
    ticket.fareType === "Adult" ? "Regular fare" : `${ticket.fareType} fare${ticket.idNo ? " (ID on file)" : ""}`,
    `Paid by ${ticket.paymentMethod.toLowerCase()}`,
    ticket.bookingRef ? `Ref ${ticket.bookingRef}` : "",
  ].filter(Boolean);

  return (
    <article
      className={`mx-auto w-full max-w-xl rounded-md border-2 p-2.5 text-slate-900 shadow-sm ${className}`}
      style={{ "--tk": color, borderColor: color, background: PAPER, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as CSSProperties}
    >
      {/* Operator header */}
      <header className="flex flex-wrap items-start gap-x-3 gap-y-1 border-b-2 border-[color:var(--tk)] pb-2">
        <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded bg-white p-1">
          <CompanyLogo company={company} className="h-full w-full text-sm font-black text-[color:var(--tk)]" />
        </span>
        <div className="min-w-0 flex-1 basis-40">
          <div className="text-sm font-black uppercase leading-tight text-[color:var(--tk)] sm:text-base">{company?.name ?? "Bus operator"}</div>
          <div className="text-[10px] leading-snug text-slate-600">
            {company?.address && company.address !== "Not set" ? `${company.address} · ` : ""}
            {vatStatus} TIN {company?.tin && company.tin !== "Not set" ? company.tin : "to follow"}
          </div>
          <div className="mt-0.5 text-[10px] font-bold tracking-wider text-[color:var(--tk)]">PASSENGER TICKET · BOARDING PASS · INVOICE</div>
        </div>
        <div className="flex w-full items-baseline gap-1.5 sm:block sm:w-auto sm:shrink-0 sm:text-right">
          <div className="text-[10px] font-bold text-[color:var(--tk)]">No.</div>
          <div className="font-mono text-base font-bold leading-tight text-red-600">{ticket.ticketNo}</div>
        </div>
      </header>

      {ticket.status === "Voided" && (
        <div className="mt-2 rounded border-2 border-red-600 py-1 text-center text-lg font-black tracking-[0.3em] text-red-700">VOIDED</div>
      )}
      {lastReprint && ticket.status !== "Voided" && (
        <div className="mt-2 rounded border-2 border-dashed border-red-600 px-2 py-1 text-center text-red-700">
          <div className="text-sm font-extrabold tracking-widest">REPRINT · COPY {reprints.length + 1}</div>
          <div className="text-[11px]">
            Not the original. Reprinted {dateTimeManila(lastReprint.at)} by {lastReprint.by} ({lastReprint.category})
          </div>
        </div>
      )}

      {/* Ruled boxes, as on the coupon */}
      <div className="mt-2 grid grid-cols-6 border-l border-t border-[color:var(--tk)] bg-white/40 [&>*]:border-b [&>*]:border-r" style={{ gap: 0 }}>
        <Box label={`Passenger's name${company?.transferable === false ? " (non-transferable)" : ""}`} className="col-span-4">
          {ticket.passengerName}
        </Box>
        <Box label="Bus no." className="col-span-2">
          {bus?.bodyNo || "-"}
          <span className="block text-[10px] font-normal text-slate-500">Plate {bus?.plateNo ?? "-"}</span>
        </Box>
        <Box label="From" className="col-span-2">
          PITX
          <span className="block text-[10px] font-normal text-slate-500">Parañaque</span>
        </Box>
        <Box label="Date">{date}</Box>
        <Box label="Time">{time12(trip?.time)}</Box>
        <Box label="Seat no." className="col-span-2 text-center">
          <span className="text-2xl font-black leading-none">{ticket.seatNo}</span>
        </Box>
        <Box label="To" className="col-span-2">
          {routeName(route?.description ?? "") || "-"}
        </Box>
        <Box label="Class" className="col-span-2">
          {classes.length ? (
            <span className="flex flex-col gap-0.5 text-[11px]">
              {classes.map((c) => (
                <span key={c} className="flex items-center gap-1">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-[color:var(--tk)]"
                    style={{ background: c === bus?.busClass ? color : "transparent" }}
                    aria-hidden
                  />
                  <span className={c === bus?.busClass ? "font-bold" : "font-normal text-slate-500"}>{c}</span>
                </span>
              ))}
            </span>
          ) : (
            "-"
          )}
        </Box>
        <Box label="Boarding" className="col-span-2">
          {boarding}
          <span className="block text-[10px] font-normal text-slate-500">PITX {trip?.bay ? `· ${trip.bay}` : "· bay to follow"}</span>
        </Box>
        <Box label="Place & date of issue" className="col-span-2">
          <span className="text-[11px]">{counter ? `${counter.description} (${counter.code})` : "Online booking"}</span>
          <span className="block text-[10px] font-normal text-slate-500">{dateTimeManila(ticket.issuedAt)}</span>
        </Box>
        <Box label="Issued by" className="col-span-2">
          <span className="text-[11px]">{ticket.soldBy ?? "Online booking"}</span>
        </Box>
        <Box label="Fare" className="col-span-2">
          <span className="flex items-baseline gap-1">
            <span className="text-base font-black text-[color:var(--tk)] sm:text-lg">₱</span>
            <span className="text-base font-black sm:text-xl">{total.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
          </span>
        </Box>
        <Box label="Remarks" className="col-span-6">
          <span className="text-[11px]">{remarks.join(" · ")}</span>
        </Box>
      </div>

      {restrictions.length > 0 && (
        <div className="mt-2 text-center text-sm font-black uppercase tracking-wide text-[color:var(--tk)]">
          Restrictions: {restrictions.join(" · ")}
        </div>
      )}

      {/* Check-in notice, notice to passenger, QR */}
      <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-center gap-2 border-y border-[color:var(--tk)] py-2">
        <p className="text-center text-[11px] font-black uppercase leading-snug text-[color:var(--tk)]">
          Please check in not later than {checkIn} minutes before departure time
        </p>
        <div className="text-[10px] leading-snug">
          <div className="font-black uppercase text-[color:var(--tk)]">Notice to passenger</div>
          <ol className="list-decimal pl-4">
            <li>Show this QR at the PITX boarding gate</li>
            <li>Keep this ticket for inspection</li>
            {ticket.fareType !== "Adult" && <li>Bring your {ticket.fareType.toLowerCase()} ID</li>}
          </ol>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr ? <img src={qr} alt={`QR code for ticket ${ticket.ticketNo}`} className="h-24 w-24 bg-white p-0.5" /> : <span className="h-24 w-24" />}
      </div>

      {/* Invoice (BIR placeholders) */}
      <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-[10px] leading-snug sm:grid-cols-2">
        <dl className="space-y-0.5">
          {[
            ["Regular fare", peso(regular)],
            ...(discount > 0 ? [[`Less ${ticket.fareType} discount`, `-${peso(discount)}`]] : []),
            ...(ticket.insurance ? [["Insurance", peso(ticket.insurance)]] : []),
            ["Total amount due", peso(total)],
            ["VAT breakdown", "To follow"],
          ].map(([label, value]) => (
            <div key={label} className={`flex justify-between gap-2 ${label === "Total amount due" ? "font-bold" : ""}`}>
              <dt className="text-slate-600">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <dl className="space-y-0.5">
          {[
            ["Invoice no.", ticket.ticketNo],
            ["ATP no.", company?.atpNo || "Not set"],
            ["Approved series", company?.approvedSeries || "Not set"],
            ["PTU / MIN", `${company?.ptuNo || "Not set"} / ${company?.minNo || "Not set"}`],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-slate-600">{label}</dt>
              <dd className="truncate">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {ticket.fareType !== "Adult" && (
        <p className="mt-1 text-[10px]">{ticket.fareType} ID {ticket.idNo ? "on file" : "-"} · Name and signature: ____________________</p>
      )}
      {route?.message && <p className="mt-1 text-center text-[11px]">{route.message}</p>}

      <footer className="mt-2 flex items-end justify-between gap-2 border-t border-[color:var(--tk)] pt-1.5">
        <div className="text-[9px] leading-snug text-slate-500">
          BIR details are placeholders until Finance confirms. Invoice wording to follow.
          <br />
          {properCase(company?.name)} · sold at PITX, Parañaque Integrated Terminal Exchange
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset("/brand/pitx-stacked-on-light.png")} alt="PITX" className="h-7 w-auto" />
          <span className="text-[11px] font-black uppercase text-red-600">Passenger&apos;s copy</span>
        </div>
      </footer>
    </article>
  );
}
