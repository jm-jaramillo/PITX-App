"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { GUEST_NOTICE } from "@/components/passenger-account";
import { GUEST_PASS } from "@/lib/accounts";
import { BoardingPass } from "@/components/boarding-pass";
import { InvoiceEmail } from "@/components/invoice-email";
import { peso } from "@/lib/format";
import { paymentLabel } from "@/lib/types";
import { ticketHref } from "@/lib/paths";
import { markPrinted, scopedTickets, useDb } from "@/lib/store";

export default function GroupPassesPage() {
  return (
    <Suspense>
      <GroupPasses />
    </Suspense>
  );
}

function GroupPasses() {
  const db = useDb();
  const id = useSearchParams().get("id") ?? "";
  const guest = !!db.session?.guest;
  // A guest sees the passes once, right after paying (entry 121). The one-time key is cleared as
  // soon as the screen opens, so leaving or reloading forgets them.
  const [guestMayView] = useState(() => {
    try {
      return typeof window !== "undefined" && sessionStorage.getItem(GUEST_PASS) === id;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!guest) return;
    try {
      sessionStorage.removeItem(GUEST_PASS);
    } catch {}
  }, [guest]);
  const tickets = scopedTickets(db)
    .filter((t) => t.groupId === id && (!guest || guestMayView))
    .sort((a, b) => a.seatNo - b.seatNo);

  if (tickets.length === 0) {
    return guest ? (
      <div className="mx-auto max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm">
        <h1 className="text-lg font-semibold">Guest booking not shown again</h1>
        <p className="text-slate-600">{GUEST_NOTICE}</p>
        <p className="text-slate-600">Lost your pass? Bring your payment reference to the bus company&apos;s ticket booth at PITX.</p>
      </div>
    ) : (
      <p className="text-sm text-slate-500">Sale not found.</p>
    );
  }

  const first = tickets[0];
  const total = tickets.reduce((sum, t) => sum + t.fare + (t.insurance ?? 0), 0);
  const unprinted = tickets.filter((t) => !t.printed);
  const passenger = db.session?.role === "Passenger";

  return (
    // Phone (entry 122): the boarding pass first, then the payment summary and print.
    <div className="flex flex-col gap-4">
      {guest && (
        <p className="no-print rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 sm:hidden">
          <b>Save your boarding pass now.</b> Print it or take a screenshot. It won&apos;t show again.
        </p>
      )}
      <div className="no-print mx-auto w-full max-w-sm space-y-3 rounded-lg border border-slate-200 bg-white p-4 max-sm:order-2">
        <h1 className="font-semibold">
          {tickets.length} ticket{tickets.length > 1 ? "s" : ""} {passenger ? `reserved · ${first.bookingRef}` : "sold"}
        </h1>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt>Total ({paymentLabel(first.paymentMethod)})</dt>
            <dd className="font-semibold">{peso(total)}</dd>
          </div>
          {first.tendered !== undefined && (
            <>
              <div className="flex justify-between">
                <dt>Cash received</dt>
                <dd>{peso(first.tendered)}</dd>
              </div>
              <div className="flex justify-between font-semibold text-green-800">
                <dt>Change</dt>
                <dd>{peso(first.tendered - total)}</dd>
              </div>
            </>
          )}
        </dl>
        {guest && (
          <div role="note" className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-semibold">Save your boarding pass now</p>
            <p>{GUEST_NOTICE}</p>
            <ul className="list-disc pl-5 text-xs">
              <li>
                <b>Print</b>: use Print below, or save as PDF from the print screen.
              </li>
              <li>
                <b>Take a screenshot</b> of each pass, with the QR code fully showing. The gate scans the QR from your phone.
              </li>
              <li>Once you leave this screen, it won&apos;t show again.</li>
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {guest ? (
            <button className="rounded bg-brand px-4 py-2 text-sm font-semibold text-white" onClick={() => window.print()}>
              Print passes
            </button>
          ) : unprinted.length > 0 ? (
            <button
              className="rounded bg-brand px-4 py-2 text-sm font-semibold text-white"
              onClick={() => {
                window.print();
                markPrinted(unprinted.map((t) => t.id));
              }}
            >
              Print all passes
            </button>
          ) : (
            <span className="self-center text-xs text-slate-600">Printed. Use Reprint on a pass for another copy.</span>
          )}
          {passenger ? (
            <Link className="rounded border border-slate-300 px-4 py-2 text-sm" href="/book">
              Book another trip
            </Link>
          ) : (
            <Link className="rounded border border-slate-300 px-4 py-2 text-sm" href={`/pos?trip=${first.tripId}`}>
              Next sale, same trip
            </Link>
          )}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 print:block">
        {tickets.map((ticket) => (
          <div key={ticket.id} className="print:break-after-page">
            <BoardingPass db={db} ticket={ticket} />
            {!passenger && (
              <p className="no-print mt-2 text-center text-sm">
                <Link className="text-brand underline" href={ticketHref(ticket.id)}>
                  Change seat, reprint or refund
                </Link>
              </p>
            )}
          </div>
        ))}
      </div>

      {/* The invoice, by email (entry 67). */}
      <details className="no-print group rounded-lg border border-slate-200 bg-white max-sm:order-3" open>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">E-invoice (email)</summary>
        <div className="px-3 pb-3">
          <InvoiceEmail db={db} tickets={tickets} />
        </div>
      </details>
    </div>
  );
}
