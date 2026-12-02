"use client";

import Link from "next/link";
import { useState } from "react";
import { dateTimeManila, peso } from "@/lib/format";
import { ticketHref } from "@/lib/paths";
import {
  decideRequest,
  PAY_BY_MINUTES_RANGE,
  refundAmountFor,
  RESERVE_HOURS_RANGE,
  reservationRules,
  saveReservationRules,
  ticketCompany,
  useDb,
} from "@/lib/store";
import { PageTitle } from "@/components/page-title";

export default function ApprovalsPage() {
  const db = useDb();
  const [error, setError] = useState<string | null>(null);

  // Operators see and decide their own tellers' requests; the PITX Admin sees all, read only (entry 71).
  const isAdmin = db.session?.role === "PITX Admin";
  const mine = db.requests.filter((r) => {
    if (isAdmin) return true;
    const ticket = db.tickets.find((t) => t.id === r.ticketId);
    return !!ticket && ticketCompany(db, ticket)?.id === db.session?.companyId;
  });
  const pending = mine.filter((r) => r.status === "Pending");
  const decided = mine.filter((r) => r.status !== "Pending").slice().reverse().slice(0, 20);
  const rules = reservationRules(db);
  const [hours, setHours] = useState(String(rules.hours));
  const [minutes, setMinutes] = useState(String(rules.minutes));
  const [rulesNote, setRulesNote] = useState<{ ok: boolean; text: string } | null>(null);
  const rulesChanged = Number(hours) !== rules.hours || Number(minutes) !== rules.minutes;

  return (
    <div className="space-y-6">
      <PageTitle sub={isAdmin ? "Each bus company's Operator Admin decides its tellers' requests. Shown here for reference." : "Refund and reprint requests from your tellers."}>Approvals</PageTitle>

      <section className="space-y-2">
        <p className="section-head">{isAdmin ? "Waiting for the operators" : "Waiting for you"} · {pending.length}</p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs">
              <tr>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Ticket</th>
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2">Amount</th>
                <th className="px-3 py-2">Requested by</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {pending.map((r) => {
                const ticket = db.tickets.find((t) => t.id === r.ticketId);
                return (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">{r.type}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      <Link className="text-brand underline" href={ticketHref(r.ticketId)}>
                        {ticket?.ticketNo}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      {r.category}
                      {r.remark ? `: ${r.remark}` : ""}
                    </td>
                    <td className="px-3 py-2">
                      {ticket && (r.type === "Refund" ? peso(refundAmountFor(db, ticket)) : `${peso(db.settings.reprintCharge)} charge`)}
                    </td>
                    <td className="px-3 py-2">
                      {r.requestedBy}
                      <div className="text-xs text-slate-500">{dateTimeManila(r.requestedAt)}</div>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {isAdmin ? (
                        <span className="text-xs text-slate-500">{ticket ? db.companies.find((c) => c.id === ticketCompany(db, ticket)?.id)?.code : ""}</span>
                      ) : (
                      <>
                      <button
                        className="rounded bg-brand px-3 py-1.5 text-xs font-semibold text-white"
                        onClick={() => setError(decideRequest(r.id, true))}
                      >
                        Approve
                      </button>{" "}
                      <button
                        className="rounded border border-red-300 px-3 py-1.5 text-xs text-red-700"
                        onClick={() => setError(decideRequest(r.id, false))}
                      >
                        Reject
                      </button>
                      </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {pending.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                    Nothing waiting.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reservation rules are PITX-wide: PITX Admin only. */}
      {isAdmin && (
      <form
        noValidate
        className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const problem = saveReservationRules(Number(hours), Number(minutes));
          setRulesNote(problem ? { ok: false, text: problem } : { ok: true, text: "Saved. Applies to new reservations." });
        }}
      >
        <div>
          <h2 className="text-sm font-semibold">Cash reservation rules</h2>
          <p className="text-sm text-slate-600">
            Passengers reserve online and pay the teller at the booth. The pay-by time is whichever comes first.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-44">
            Hold for up to (hours)
            <input
              type="number"
              inputMode="numeric"
              min={RESERVE_HOURS_RANGE[0]}
              max={RESERVE_HOURS_RANGE[1]}
              value={hours}
              onChange={(e) => {
                setHours(e.target.value);
                setRulesNote(null);
              }}
            />
          </label>
          <label className="w-56">
            Pay at least (minutes before departure)
            <input
              type="number"
              inputMode="numeric"
              min={PAY_BY_MINUTES_RANGE[0]}
              max={PAY_BY_MINUTES_RANGE[1]}
              step={5}
              value={minutes}
              onChange={(e) => {
                setMinutes(e.target.value);
                setRulesNote(null);
              }}
            />
          </label>
          <button
            type="submit"
            disabled={!rulesChanged}
            className="rounded bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            Save rules
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {RESERVE_HOURS_RANGE[0]} to {RESERVE_HOURS_RANGE[1]} hours, {PAY_BY_MINUTES_RANGE[0]} to {PAY_BY_MINUTES_RANGE[1]} minutes.
          Reservations already made keep their pay-by time.
        </p>
        {rulesNote && (
          <p role={rulesNote.ok ? "status" : "alert"} className={`text-sm ${rulesNote.ok ? "text-green-700" : "text-red-700"}`}>
            {rulesNote.text}
          </p>
        )}
      </form>
      )}

      {decided.length > 0 && (
        <section className="space-y-2">
          <p className="section-head">Recently decided</p>
          <ul className="space-y-1 text-xs text-slate-600">
            {decided.map((r) => (
              <li key={r.id}>
                {r.status} · {r.type} · {db.tickets.find((t) => t.id === r.ticketId)?.ticketNo} · requested by {r.requestedBy} ·
                decided by {r.decidedBy}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
