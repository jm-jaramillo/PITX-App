"use client";

import { useState } from "react";
import { dateTimeManila, todayManila } from "@/lib/format";
import { decideDiscountId, useDb } from "@/lib/store";
import type { DiscountApplication } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

// Discount ID Check (entries 117, 118). On site: the passenger gives their DID code and shows
// their ID. Staff check it in person and type only the ID's valid-until date. No ID number or
// photo is stored (Data Privacy Act).

const CHECKS = [
  "The ID is the original, not a photo or photocopy",
  "The face on the ID is the person in front of you",
  "The name matches the request",
  "The ID type matches: school ID with this school year's registration, senior or OSCA ID, PWD ID",
  "The ID hasn't expired",
];

const REASONS = ["Name doesn't match", "Wrong ID type", "ID expired", "Not a valid ID", "Not the ID holder"];

function Check({ app, today }: { app: DiscountApplication; today: string }) {
  const [expiry, setExpiry] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-bold">
          {app.fareType} · {app.fullName}
        </p>
        <p className="font-mono text-lg font-extrabold">{app.code}</p>
      </div>
      <p className="text-slate-600">
        Account {app.account} · requested {dateTimeManila(app.submittedAt)}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Valid until, as on the ID
          <input type="date" min={today} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </label>
        <label>
          Reason, if rejecting
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Pick a reason</option>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-slate-500">Students: the end of the school year on the registration form. Seniors with a lifetime ID: 5 years from today.</p>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-2 text-red-800">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => setError(decideDiscountId(app.id, true, { expiry }, today))} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white">
          ID checked, verify
        </button>
        <button type="button" onClick={() => setError(decideDiscountId(app.id, false, { note: reason }, today))} className="rounded-lg border border-red-600 px-4 py-2 font-semibold text-red-700">
          Reject
        </button>
      </div>
    </li>
  );
}

export default function IdCheckPage() {
  const db = useDb();
  const today = todayManila();
  const [find, setFind] = useState("");
  const all = db.discountIds ?? [];
  const query = find.trim().toLowerCase();
  const pending = all
    .filter((a) => a.status === "Pending")
    .filter((a) => !query || a.code.toLowerCase().includes(query) || a.fullName.toLowerCase().includes(query))
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const decided = all.filter((a) => a.status !== "Pending").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));

  return (
    <div className="space-y-4">
      <PageTitle sub="On site: the passenger gives their DID code and shows the original ID. Check it in person. No ID number or photo is kept.">
        Discount ID Check
      </PageTitle>

      <label className="block max-w-sm">
        Code or name
        <input value={find} autoCapitalize="characters" placeholder="e.g. DID-4821" onChange={(e) => setFind(e.target.value)} />
      </label>

      <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer font-semibold max-sm:-m-4 max-sm:p-4">What to check</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
          {CHECKS.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </details>

      {pending.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{query ? "No request matches. Ask the passenger to open Discount ID in the app." : "No requests waiting."}</p>
      ) : (
        <ul className="space-y-3">
          {pending.map((a) => (
            <Check key={a.id} app={a} today={today} />
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="section-head normal-case mb-2">Checked</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 pr-3">Code</th>
                  <th className="py-1 pr-3">Name</th>
                  <th className="py-1 pr-3">Type</th>
                  <th className="py-1 pr-3">Valid until</th>
                  <th className="py-1 pr-3">Result</th>
                  <th className="py-1">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {decided.map((a) => (
                  <tr key={a.id}>
                    <td className="py-1.5 pr-3 font-mono">{a.code}</td>
                    <td className="py-1.5 pr-3">{a.fullName}</td>
                    <td className="py-1.5 pr-3">{a.fareType}</td>
                    <td className="py-1.5 pr-3">{a.expiry ?? "-"}</td>
                    <td className="py-1.5 pr-3">{a.status === "Verified" ? ((a.expiry ?? "") < today ? "Expired" : "Verified") : `Rejected: ${a.note}`}</td>
                    <td className="py-1.5">{a.decidedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
