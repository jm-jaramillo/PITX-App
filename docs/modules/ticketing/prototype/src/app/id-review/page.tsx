"use client";

import { useState } from "react";
import { dateTimeManila, todayManila } from "@/lib/format";
import { decideDiscountId, useDb } from "@/lib/store";
import type { DiscountApplication } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

// Discount ID Review (entry 117). PITX checks each passenger's ID photo against the name,
// type and valid-until date they typed. Approving unlocks the online discount for that
// account owner only. The photo is deleted on either decision (Data Privacy Act).

const CHECKS = [
  "The photo is a real ID, not a screenshot or a copy of a copy",
  "The name matches what the passenger typed",
  "The ID type matches: school ID, senior or OSCA ID, PWD ID",
  "The ID number ends with the 4 characters shown",
  "The valid-until date matches the ID, and hasn't passed",
];

const REASONS = ["Photo unclear", "Name doesn't match", "Wrong ID type", "ID expired", "Not a valid ID"];

function Review({ app }: { app: DiscountApplication }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const decide = (approve: boolean) => setError(decideDiscountId(app.id, approve, reason));
  return (
    <li className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[240px_1fr]">
      {app.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={app.photo} alt={`ID photo sent by ${app.account}`} className="max-h-56 w-full rounded-lg border border-slate-200 object-contain" />
      ) : (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No photo</p>
      )}
      <div className="space-y-2 text-sm">
        <p className="text-base font-bold">
          {app.fareType} · {app.fullName}
        </p>
        <p className="text-slate-600">
          Account {app.account} · ID ending <b>{app.idLast4}</b> · valid until <b>{app.expiry}</b>
          <br />
          Sent {dateTimeManila(app.submittedAt)}
        </p>
        <label className="block">
          Reason, if rejecting
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Pick a reason</option>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-2 text-red-800">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={() => decide(true)} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white">
            Verify
          </button>
          <button type="button" onClick={() => decide(false)} className="rounded-lg border border-red-600 px-4 py-2 font-semibold text-red-700">
            Reject
          </button>
        </div>
      </div>
    </li>
  );
}

export default function IdReviewPage() {
  const db = useDb();
  const today = todayManila();
  const all = db.discountIds ?? [];
  const pending = all.filter((a) => a.status === "Pending").sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const decided = all.filter((a) => a.status !== "Pending").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  const verified = decided.filter((a) => a.status === "Verified" && a.expiry >= today).length;

  return (
    <div className="space-y-4">
      <PageTitle sub="Check each passenger's ID before their online discount unlocks. Oldest first. Target: within 24 hours.">Discount ID Review</PageTitle>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Waiting</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{pending.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Verified, still valid</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{verified}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Rejected</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{decided.filter((a) => a.status === "Rejected").length}</p>
        </div>
      </div>

      <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer font-semibold">What to check</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
          {CHECKS.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </details>

      {pending.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">No IDs waiting.</p>
      ) : (
        <ul className="space-y-3">
          {pending.map((a) => (
            <Review key={a.id} app={a} />
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="section-head normal-case mb-2">Decided</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 pr-3">Account</th>
                  <th className="py-1 pr-3">Type</th>
                  <th className="py-1 pr-3">ID ending</th>
                  <th className="py-1 pr-3">Valid until</th>
                  <th className="py-1 pr-3">Result</th>
                  <th className="py-1">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {decided.map((a) => (
                  <tr key={a.id}>
                    <td className="py-1.5 pr-3">{a.account}</td>
                    <td className="py-1.5 pr-3">{a.fareType}</td>
                    <td className="py-1.5 pr-3 font-mono">{a.idLast4}</td>
                    <td className="py-1.5 pr-3">{a.expiry}</td>
                    <td className="py-1.5 pr-3">{a.status === "Verified" ? (a.expiry < today ? "Expired" : "Verified") : `Rejected: ${a.note}`}</td>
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
