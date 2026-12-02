"use client";

import { useState, type FormEvent } from "react";
import { companyTellers, resolveFlag, saveTellerAccess, useDb } from "@/lib/store";
import { dateTimeManila } from "@/lib/format";
import type { TellerAccess } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

// Teller Access (entry 70): the Operator Admin decides what each of its tellers may do. Tellers
// who sold for the company show up on their own with everything allowed until changed here.

type Right = "sell" | "refund" | "reprint" | "move" | "closer";
const RIGHTS: { key: Right; label: string }[] = [
  { key: "sell", label: "Sell" },
  { key: "refund", label: "Refund / void" },
  { key: "reprint", label: "Ask reprint" },
  { key: "move", label: "Move seat" },
  // A senior teller who gives close codes when the Operator Admin is away (entry 71).
  { key: "closer", label: "Gives close codes" },
];
const has = (t: TellerAccess, key: Right) => (key === "move" ? t.move !== false : !!t[key]);

export default function TellerAccessPage() {
  const db = useDb();
  const companyId = db.session?.companyId ?? "";
  const tellers = companyTellers(db, companyId);
  const counters = db.counters.filter(
    (c) => c.status === "Active" && (!c.companyIds?.length || c.companyIds.includes(companyId)),
  );
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = (t: TellerAccess) => setError(saveTellerAccess(t));
  const flags = (db.counterFlags ?? []).filter((f) => f.companyId === companyId && !f.resolvedAt);

  function add(event: FormEvent) {
    event.preventDefault();
    if (tellers.some((t) => t.name.toLowerCase() === name.trim().toLowerCase())) {
      setError("That teller is already on the list.");
      return;
    }
    const problem = saveTellerAccess({ companyId, name, sell: true, refund: false, reprint: true, active: true });
    setError(problem);
    if (!problem) setName("");
  }

  return (
    <div className="space-y-4">
      <PageTitle sub="Set what each of your tellers may do and where. Changes apply on their next action.">Teller Access</PageTitle>

      {flags.length > 0 && (
        <section className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">Flagged by the PITX Cashier · {flags.length}</h2>
          <ul className="space-y-2 text-sm">
            {flags.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <b>{f.teller}</b> at {db.counters.find((c) => c.id === f.counterId)?.code ?? "-"}: {f.note}
                  <span className="text-xs text-slate-500"> · {f.by}, {dateTimeManila(f.at)}</span>
                </span>
                <button className="rounded border border-amber-400 bg-white px-3 py-1 text-xs font-semibold" onClick={() => setError(resolveFlag(f.id))}>
                  Mark handled
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <label className="min-w-56 flex-1">
          Add a teller (name as they sign in)
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white">Add teller</button>
        <p className="w-full text-xs text-slate-500">New tellers can sell and ask reprints. Turn on refunds once they are trained.</p>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Teller</th>
              <th className="px-3 py-2">Counter</th>
              {RIGHTS.map((r) => (
                <th key={r.key} className="px-3 py-2 text-center">
                  {r.label}
                </th>
              ))}
              <th className="px-3 py-2 text-center">Access</th>
            </tr>
          </thead>
          <tbody>
            {tellers.map((t) => (
              <tr key={t.name} className={`border-t border-slate-100 ${t.active ? "" : "bg-slate-50 text-slate-400"}`}>
                <td className="px-3 py-2 font-medium">
                  {t.name}
                  {t.updatedBy && <div className="text-[11px] font-normal text-slate-500">Set by {t.updatedBy}</div>}
                </td>
                <td className="px-3 py-2">
                  <select
                    aria-label={`Counter for ${t.name}`}
                    className="!mt-0 min-w-32 max-w-44"
                    value={t.counterId ?? ""}
                    onChange={(e) => save({ ...t, counterId: e.target.value || undefined })}
                  >
                    <option value="">Any of ours</option>
                    {counters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </td>
                {RIGHTS.map((r) => (
                  <td key={r.key} className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${r.label} for ${t.name}`}
                      className="!mt-0 h-4 w-4"
                      checked={has(t, r.key)}
                      disabled={!t.active}
                      onChange={(e) => save({ ...t, [r.key]: e.target.checked })}
                    />
                  </td>
                ))}
                <td className="px-3 py-2 text-center">
                  <button
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${t.active ? "bg-green-100 text-green-900" : "bg-slate-200 text-slate-600"}`}
                    onClick={() => save({ ...t, active: !t.active })}
                  >
                    {t.active ? "On" : "Off"}
                  </button>
                </td>
              </tr>
            ))}
            {tellers.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  No tellers yet. Add one above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
