"use client";

import { useState } from "react";
import { peso } from "@/lib/format";
import { PAY_BY_MINUTES_RANGE, RESERVE_HOURS_RANGE, reservationRules, saveReservationRules, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";
import { CheckIcon } from "@/components/ui-icons";

// Rules (entry 75, was Approvals): refunds, reprints and closing follow rules the system applies,
// so nobody approves or overrides them. The PITX Admin sets the cash reservation rules here.

export default function RulesPage() {
  const db = useDb();
  const rules = reservationRules(db);
  const [hours, setHours] = useState(String(rules.hours));
  const [minutes, setMinutes] = useState(String(rules.minutes));
  const [rulesNote, setRulesNote] = useState<{ ok: boolean; text: string } | null>(null);
  const rulesChanged = Number(hours) !== rules.hours || Number(minutes) !== rules.minutes;

  const system: [string, string][] = [
    ["Refund, trip cancelled", "Full refund, whatever the company's policy"],
    ["Refund, before the bus leaves", `The company's refund %, else the PITX default (${db.settings.refundPercent}%)`],
    ["Refund, company non-refundable", "No refund unless the trip is cancelled"],
    ["Refund, bus already left", "No refund (no-show)"],
    ["Who refunds", "Counter tickets: the company's teller, from their cash. Online tickets: the teller or the PITX Admin"],
    ["Reprint", `Until the bus leaves, ${peso(db.settings.reprintCharge)} charge, logged on the ticket`],
    ["Close Sales", "The teller enters their cash count and closes. The operator sees count vs system in Reports, Shift Remittance"],
    ["Teller rights", "Set by each Operator Admin in Teller Access"],
  ];

  return (
    <div className="space-y-6">
      <PageTitle sub="What the system decides on its own, and the cash reservation rules you set.">Rules</PageTitle>

      <section className="space-y-2">
        <p className="section-head">Applied by the system · no approval needed</p>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
          {system.map(([what, rule]) => (
            <li key={what} className="flex gap-3 px-4 py-2.5">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <span className="font-medium text-slate-800 sm:w-56 sm:shrink-0">{what}</span>
                <span className="text-slate-600">{rule}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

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
    </div>
  );
}
