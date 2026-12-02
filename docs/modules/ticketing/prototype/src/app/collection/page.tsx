"use client";

import { useState } from "react";
import { peso } from "@/lib/format";
import { closingCompanyId, generateCloseCode, submitCollection, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";

// Teller Remittance (entry 70): closing sales is between the bus company and its own tellers.
// The Operator Admin gives a teller a one-use close code, then counts the teller's cash blind.
// The teller's count and the system cash show only after the operator submits.

export default function TellerRemittancePage() {
  const db = useDb();
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const companyId = db.session?.companyId;

  const counterCode = (id: string) => db.counters.find((c) => c.id === id)?.code ?? "-";
  const mine = db.closings.filter((c) => closingCompanyId(db, c) === companyId);
  const waiting = mine.filter((c) => !c.reconciledAt);
  const done = mine.filter((c) => c.reconciledAt).slice().reverse();
  const openCodes = db.closeCodes.filter((c) => !c.used && c.companyId === companyId);

  function submit(id: string) {
    const value = counts[id] ?? "";
    setError(value === "" ? "Enter the cash you counted." : submitCollection(id, Number(value)));
  }

  return (
    <div className="space-y-6">
      <PageTitle sub="Give your teller a close code, then count their cash. Their count and the system cash show after you submit.">
        Teller Remittance
      </PageTitle>

      <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold">Close codes</h2>
        <p className="text-sm text-slate-600">Give one to a teller who is ready to close. Each code works once, for your tellers only.</p>
        <button className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white" onClick={() => generateCloseCode()}>
          New close code
        </button>
        {openCodes.length > 0 && (
          <ul className="flex flex-wrap gap-2 pt-1">
            {openCodes.map((c) => (
              <li key={c.code} className="rounded bg-brand-tint px-3 py-1 font-mono font-semibold text-brand">
                {c.code}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <p className="section-head">To count · {waiting.length}</p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Teller</th>
                <th className="px-3 py-2">Counter</th>
                <th className="px-3 py-2">Cash you counted (PHP)</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {waiting.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">{c.date}</td>
                  <td className="px-3 py-2">{c.teller}</td>
                  <td className="px-3 py-2">{counterCode(c.counterId)}</td>
                  <td className="px-3 py-2">
                    <input
                      aria-label={`Cash counted for ${c.teller}`}
                      className="!mt-0 max-w-40"
                      type="number"
                      min={0}
                      step="any"
                      value={counts[c.id] ?? ""}
                      onChange={(e) => setCounts({ ...counts, [c.id]: e.target.value })}
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button className="rounded bg-accent px-3 py-1.5 text-xs font-semibold text-white" onClick={() => submit(c.id)}>
                      Submit count
                    </button>
                  </td>
                </tr>
              ))}
              {waiting.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                    No teller is waiting for a count.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <p className="section-head">Received · {done.length}</p>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Teller</th>
                <th className="px-3 py-2">Counter</th>
                <th className="px-3 py-2 text-right">Teller count</th>
                <th className="px-3 py-2 text-right">Your count</th>
                <th className="px-3 py-2 text-right">System cash</th>
                <th className="px-3 py-2 text-right">Over / short</th>
                <th className="px-3 py-2">Counted by</th>
              </tr>
            </thead>
            <tbody>
              {done.map((c) => {
                const variance = (c.accountCount ?? 0) - (c.systemCash ?? 0);
                return (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">{c.date}</td>
                    <td className="px-3 py-2">{c.teller}</td>
                    <td className="px-3 py-2">{counterCode(c.counterId)}</td>
                    <td className="px-3 py-2 text-right">{peso(c.tellerCount)}</td>
                    <td className="px-3 py-2 text-right">{peso(c.accountCount ?? 0)}</td>
                    <td className="px-3 py-2 text-right">{peso(c.systemCash ?? 0)}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${variance === 0 ? "text-green-800" : "text-red-700"}`}>
                      {peso(variance)}
                    </td>
                    <td className="px-3 py-2">{c.accountBy}</td>
                  </tr>
                );
              })}
              {done.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    Nothing received yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
