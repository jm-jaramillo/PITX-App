"use client";

import { peso, properCase } from "@/lib/format";
import { routeName, saleTime } from "@/lib/reports";
import { tellerShort } from "@/lib/store";
import { fareLabel, paymentLabel, type Db, type Ticket } from "@/lib/types";

// The invoice, laid out like a bus line's receipt (Victory Liner sample, entry 67): operator
// header with BIR numbers, its own invoice no. apart from the booking no., trip and crew, a
// Qty / Desc / Price / Amt line, the total and the VAT lines. One invoice per ticket (entry 69),
// printed on the boarding pass and also sent by email (not sent yet: needs a mail service).
// BIR details are placeholders until Finance confirms.

const manilaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" });

/** The operator's invoice no.: its own running number, one per ticket, in order of sale. */
export function invoiceNo(db: Db, ticket: Ticket, companyId: string, code: string): string {
  const tripCompany = new Map(db.trips.map((t) => [t.id, db.routes.find((r) => r.id === t.routeId)?.companyId]));
  const mine = db.tickets
    .filter((t) => tripCompany.get(t.tripId) === companyId)
    .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt) || a.id.localeCompare(b.id));
  const n = mine.findIndex((t) => t.id === ticket.id) + 1;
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

const Rule = ({ c = "-" }: { c?: string }) => <p className="overflow-hidden whitespace-nowrap text-slate-400">{c.repeat(60)}</p>;

/** One ticket's invoice, as printed. */
export function InvoiceReceipt({ db, ticket, className = "" }: { db: Db; ticket: Ticket; className?: string }) {
  const trip = db.trips.find((t) => t.id === ticket.tripId);
  const route = db.routes.find((r) => r.id === trip?.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const bus = db.buses.find((b) => b.id === trip?.busId);
  const counter = db.counters.find((c) => c.id === ticket.counterId);
  const destination = routeName(route?.description ?? "") || "-";
  const number = company ? invoiceNo(db, ticket, company.id, company.code) : "-";
  const notSet = "Not set";
  const insurance = ticket.insurance ?? 0;
  const total = ticket.fare + insurance;
  const desc = ticket.fareType === "Adult" ? "Passenger ticket" : `Passenger ticket, ${fareLabel(ticket.fareType)}`;

  return (
    <div className={`bg-white font-mono text-[11px] leading-snug text-slate-900 ${className}`}>
      <div className="text-center">
        <p className="text-[13px] font-bold">{(company?.name ?? "").toUpperCase()}</p>
        {company?.address && <p>{company.address}</p>}
        {(company?.phone || company?.mobileNo) && <p>{company?.phone || company?.mobileNo}</p>}
      </div>
      <div className="mt-2 text-center">
        <p>
          {company?.vatRegistered ? "VAT REG TIN" : "NON-VAT REG TIN"} : {company?.tin || notSet}
        </p>
        <p>ACC REG NO : {company?.accreditationNo || notSet}</p>
        <p>PERMIT NO (PTU) : {company?.ptuNo || notSet}</p>
        <p>ATP NO : {company?.atpNo || notSet}</p>
        <p>SERIAL NO : {company?.serialNo || notSet}</p>
        <p>MIN : {company?.minNo || notSet}</p>
      </div>
      <Rule c="=" />
      <p className="my-1 text-center text-[13px] font-bold">INVOICE</p>
      <Row label="INVOICE NO" value={number} />
      <Row label="BOOKING NO" value={ticket.bookingRef || ticket.ticketNo} />
      <Row label="DATE" value={manilaDate.format(new Date(ticket.issuedAt))} />
      <Row label="TIME" value={saleTime(ticket)} />
      <Row label="FROM" value="PITX, Parañaque" />
      <Row label="TO" value={destination} />
      <Row label="TRIP" value={`${trip?.tripNo ?? "-"} · ${trip?.date ?? ""} ${trip?.time ?? ""}`} />
      <Row label="BUS NO" value={bus ? `${bus.bodyNo || "-"} · Plate ${bus.plateNo}` : "To follow"} />
      <Row label="DRIVER" value={trip?.driver || "To follow"} />
      <Row label="CONDUCTOR" value={trip?.conductor || "To follow"} />
      <Row label="SEAT" value={String(ticket.seatNo)} />
      <Row label="ISSUED AT" value={counter ? (ticket.soldBy ? tellerShort(db, ticket.soldBy) : counter.code) : "Online"} />
      <Row label="PAYMENT" value={paymentLabel(ticket.paymentMethod)} />
      <Rule />
      <div className="grid grid-cols-[1.75rem_1fr_4rem_4rem]">
        <span>Qty</span>
        <span>Desc</span>
        <span className="text-right">Price</span>
        <span className="text-right">Amt</span>
      </div>
      <Rule />
      <div className="grid grid-cols-[1.75rem_1fr_4rem_4rem]">
        <span>1</span>
        <span>{desc}</span>
        <span className="text-right">{ticket.fare.toFixed(2)}</span>
        <span className="text-right">{ticket.fare.toFixed(2)}</span>
      </div>
      {insurance > 0 && (
        <div className="grid grid-cols-[1.75rem_1fr_4rem_4rem]">
          <span>1</span>
          <span>Insurance</span>
          <span className="text-right">{insurance.toFixed(2)}</span>
          <span className="text-right">{insurance.toFixed(2)}</span>
        </div>
      )}
      <Rule />
      <div className="flex justify-between text-[13px] font-bold">
        <span>TOTAL AMOUNT DUE:</span>
        <span>{peso(total)}</span>
      </div>
      <Rule />
      {company?.vatRegistered ? (
        <p className="mt-1 text-center">VAT breakdown to follow (Finance)</p>
      ) : (
        <>
          <p className="mt-1 text-center">VAT EXEMPT SALES</p>
          <p className="mt-1 text-center">
            THIS DOCUMENT IS NOT VALID
            <br />
            FOR CLAIM OF INPUT TAX
          </p>
        </>
      )}
      {ticket.fareType !== "Adult" && (
        <p className="mt-1 text-center">
          {fareLabel(ticket.fareType)} discount · ID {ticket.idNo ? "on file" : "-"}
          <br />
          Name and signature: ______________
        </p>
      )}
      {company?.serviceEmail && (
        <p className="mt-2 text-center">
          CUSTOMER SERVICE
          <br />
          {company.serviceEmail}
        </p>
      )}
      <p className="mt-2 text-center text-[10px] text-slate-500">BIR details are placeholders until Finance confirms.</p>
    </div>
  );
}

/** The email the passenger gets: one invoice per ticket of the booking. */
export function InvoiceEmail({ db, tickets }: { db: Db; tickets: Ticket[] }) {
  const first = tickets[0];
  if (!first) return null;
  const live = tickets.filter((t) => t.status !== "Voided");
  const trip = db.trips.find((t) => t.id === first.tripId);
  const route = db.routes.find((r) => r.id === trip?.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const destination = routeName(route?.description ?? "") || "-";
  const email = tickets.find((t) => t.email)?.email ?? "";

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="space-y-0.5 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <p>
          <span className="inline-block w-14 text-slate-500">From</span>
          <b className="text-slate-800">{properCase(company?.name)}</b> via PITX Ticketing
        </p>
        <p>
          <span className="inline-block w-14 text-slate-500">To</span>
          {email || <span className="text-amber-700">No email on file: the invoice is on the printed pass</span>}
        </p>
        <p>
          <span className="inline-block w-14 text-slate-500">Subject</span>
          <b className="text-slate-800">
            Your {live.length > 1 ? `${live.length} invoices` : "invoice"} · {destination}, {trip?.date ?? ""} {trip?.time ?? ""}
          </b>
        </p>
        <p className="pt-1 text-[11px] text-amber-700">Preview: not sent yet. Sending needs a mail service.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-4 bg-slate-100 px-3 py-4">
        {live.map((t) => (
          <InvoiceReceipt key={t.id} db={db} ticket={t} className="w-full max-w-[21rem] px-5 py-5 shadow" />
        ))}
      </div>
    </section>
  );
}
