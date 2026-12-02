"use client";

import { peso, properCase } from "@/lib/format";
import { routeName, saleTime } from "@/lib/reports";
import type { Db, Ticket } from "@/lib/types";

// E-invoice by email (entry 67): the invoice left the boarding pass and goes to the passenger's
// email, laid out like a bus line's receipt (Victory Liner sample): operator header with BIR
// numbers, its own invoice no. apart from the booking no., trip and crew, a Qty / Desc / Price /
// Amt table (one invoice for tickets bought together), the total and the VAT lines.
// Not sent yet: sending needs a mail service. BIR details are placeholders until Finance confirms.

const manilaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" });

/** The operator's invoice no.: its own running number, one per payment (tickets bought together). */
export function invoiceNo(db: Db, ticket: Ticket, companyId: string, code: string): string {
  const tripCompany = new Map(db.trips.map((t) => [t.id, db.routes.find((r) => r.id === t.routeId)?.companyId]));
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const t of [...db.tickets].sort((a, b) => a.issuedAt.localeCompare(b.issuedAt) || a.id.localeCompare(b.id))) {
    if (tripCompany.get(t.tripId) !== companyId) continue;
    const key = t.groupId ?? t.id;
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  const n = keys.indexOf(ticket.groupId ?? ticket.id) + 1;
  return `${code}-INV-${String(n).padStart(8, "0")}`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[6.5rem_0.75rem_1fr]">
      <span>{label}</span>
      <span>:</span>
      <span className="break-words">{value}</span>
    </div>
  );
}

export function InvoiceEmail({ db, tickets }: { db: Db; tickets: Ticket[] }) {
  const first = tickets[0];
  if (!first) return null;
  const live = tickets.filter((t) => t.status !== "Voided");
  const trip = db.trips.find((t) => t.id === first.tripId);
  const route = db.routes.find((r) => r.id === trip?.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const bus = db.buses.find((b) => b.id === trip?.busId);
  const counter = db.counters.find((c) => c.id === first.counterId);
  const destination = routeName(route?.description ?? "") || "-";
  const email = tickets.find((t) => t.email)?.email ?? "";
  const number = company ? invoiceNo(db, first, company.id, company.code) : "-";
  const notSet = "Not set";

  // One line per fare type and price, like "1 Pasngr Tkt 125 125".
  const lines = new Map<string, { qty: number; price: number; desc: string }>();
  for (const t of live) {
    const key = `${t.fareType}|${t.fare}`;
    const line = lines.get(key) ?? { qty: 0, price: t.fare, desc: t.fareType === "Adult" ? "Passenger ticket" : `Passenger ticket, ${t.fareType}` };
    line.qty++;
    lines.set(key, line);
  }
  const insurance = live.reduce((n, t) => n + (t.insurance ?? 0), 0);
  const total = live.reduce((n, t) => n + t.fare + (t.insurance ?? 0), 0);
  const discounted = live.filter((t) => t.fareType !== "Adult");

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Email header */}
      <div className="space-y-0.5 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <p>
          <span className="inline-block w-14 text-slate-500">From</span>
          <b className="text-slate-800">{properCase(company?.name)}</b> via PITX Ticketing
        </p>
        <p>
          <span className="inline-block w-14 text-slate-500">To</span>
          {email || <span className="text-amber-700">No email on file: print this invoice for the passenger</span>}
        </p>
        <p>
          <span className="inline-block w-14 text-slate-500">Subject</span>
          <b className="text-slate-800">
            Invoice {number} · {destination}, {trip?.date ?? ""} {trip?.time ?? ""}
          </b>
        </p>
        <p className="pt-1 text-[11px] text-amber-700">Preview: not sent yet. Sending needs a mail service. BIR details are placeholders until Finance confirms.</p>
      </div>

      {/* The receipt, Victory Liner style */}
      <div className="flex justify-center bg-slate-100 px-3 py-4">
        <div className="w-full max-w-[22rem] bg-white px-5 py-5 font-mono text-[12px] leading-snug text-slate-900 shadow">
          <div className="text-center">
            <p className="text-sm font-bold">{(company?.name ?? "").toUpperCase()}</p>
            {company?.address && <p>{company.address}</p>}
            {(company?.phone || company?.mobileNo) && <p>{company?.phone || company?.mobileNo}</p>}
          </div>
          <div className="mt-3 text-center">
            <p>
              {company?.vatRegistered ? "VAT REG TIN" : "NON-VAT REG TIN"} : {company?.tin || notSet}
            </p>
            <p>ACC REG NO : {company?.accreditationNo || notSet}</p>
            <p>PERMIT NO (PTU) : {company?.ptuNo || notSet}</p>
            <p>ATP NO : {company?.atpNo || notSet}</p>
            <p>SERIAL NO : {company?.serialNo || notSet}</p>
            <p>MIN : {company?.minNo || notSet}</p>
          </div>
          <p className="my-2 overflow-hidden whitespace-nowrap text-slate-400">==================================================</p>
          <p className="mb-2 text-center text-sm font-bold">INVOICE</p>
          <Row label="INVOICE NO" value={number} />
          <Row label="BOOKING NO" value={first.bookingRef || first.ticketNo} />
          <Row label="DATE" value={manilaDate.format(new Date(first.issuedAt))} />
          <Row label="TIME" value={saleTime(first)} />
          <Row label="FROM" value="PITX, Parañaque" />
          <Row label="TO" value={destination} />
          <Row label="TRIP" value={`${trip?.tripNo ?? "-"} · ${trip?.date ?? ""} ${trip?.time ?? ""}`} />
          <Row label="BUS NO" value={bus ? `${bus.bodyNo || "-"} · ${bus.plateNo}` : "To follow"} />
          <Row label="DRIVER" value={trip?.driver || "To follow"} />
          <Row label="CONDUCTOR" value={trip?.conductor || "To follow"} />
          <Row label="SEAT" value={live.map((t) => t.seatNo).join(", ") || "-"} />
          <Row label="ISSUED AT" value={counter ? `${counter.code} · ${first.soldBy ?? ""}` : "Online"} />
          <Row label="PAYMENT" value={first.paymentMethod} />

          <p className="mt-2 overflow-hidden whitespace-nowrap text-slate-400">--------------------------------------------------</p>
          <div className="grid grid-cols-[2rem_1fr_4.5rem_4.5rem]">
            <span>Qty</span>
            <span>Desc</span>
            <span className="text-right">Price</span>
            <span className="text-right">Amt</span>
          </div>
          <p className="overflow-hidden whitespace-nowrap text-slate-400">--------------------------------------------------</p>
          {[...lines.values()].map((l) => (
            <div key={`${l.desc}${l.price}`} className="grid grid-cols-[2rem_1fr_4.5rem_4.5rem]">
              <span>{l.qty}</span>
              <span>{l.desc}</span>
              <span className="text-right">{l.price.toFixed(2)}</span>
              <span className="text-right">{(l.qty * l.price).toFixed(2)}</span>
            </div>
          ))}
          {insurance > 0 && (
            <div className="grid grid-cols-[2rem_1fr_4.5rem_4.5rem]">
              <span />
              <span>Insurance</span>
              <span />
              <span className="text-right">{insurance.toFixed(2)}</span>
            </div>
          )}
          <p className="overflow-hidden whitespace-nowrap text-slate-400">--------------------------------------------------</p>
          <div className="flex justify-between text-sm font-bold">
            <span>TOTAL AMOUNT DUE:</span>
            <span>{peso(total)}</span>
          </div>
          <p className="overflow-hidden whitespace-nowrap text-slate-400">--------------------------------------------------</p>

          {company?.vatRegistered ? (
            <p className="mt-2 text-center">VAT breakdown to follow (Finance)</p>
          ) : (
            <>
              <p className="mt-2 text-center">VAT EXEMPT SALES</p>
              <p className="mt-2 text-center">
                THIS DOCUMENT IS NOT VALID
                <br />
                FOR CLAIM OF INPUT TAX
              </p>
            </>
          )}
          {discounted.length > 0 && (
            <p className="mt-2 text-center">
              {discounted.map((t) => t.fareType).join(", ")} discount · ID on file
              <br />
              Name and signature: ______________
            </p>
          )}
          {company?.serviceEmail && (
            <p className="mt-3 text-center">
              CUSTOMER SERVICE
              <br />
              {company.serviceEmail}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
