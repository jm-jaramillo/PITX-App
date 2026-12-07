"use client";

import { useState, type FormEvent } from "react";
import { companyTellers, resolveFlag, saveTellerAccess, useDb } from "@/lib/store";
import { dateTimeManila } from "@/lib/format";
import type { TellerAccess } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

// Teller Access (entries 70, 97): the Operator Admin controls its tellers' selling. Two switches
// per teller: may sell (off stops them at the booth) and may refund or void. Reprint requests
// and seat moves stay allowed. Tellers who sold for the company show up on their own.

/** A teller sells only when both on and allowed to sell. */
const selling = (t: TellerAccess) => t.active && !!t.sell;

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full !p-0 transition disabled:opacity-40 ${on ? "bg-emerald-600" : "bg-slate-300"}`}
    >
      <span className={`inline-block h-5 w-5 shrink-0 rounded-full bg-white shadow transition ${on ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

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
      <PageTitle sub="Turn a teller off to stop them selling for you. Refunds and voids only for tellers you trust with cash. Changes apply on their next sale.">Teller Access</PageTitle>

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
        <p className="w-full text-xs text-slate-500">New tellers can sell. Turn on refunds once they are trained.</p>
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
              <th className="px-3 py-2">Booth</th>
              <th className="px-3 py-2 text-center">Can sell</th>
              <th className="px-3 py-2 text-center">Can refund / void</th>
            </tr>
          </thead>
          <tbody>
            {tellers.map((t) => {
              const on = selling(t);
              return (
                <tr key={t.name} className={`border-t border-slate-100 ${on ? "" : "bg-slate-50 text-slate-500"}`}>
                  <td className="px-3 py-2 font-medium">
                    {t.name}
                    <div className="text-[11px] font-normal text-slate-500">
                      {on ? "Selling" : "Stopped"}
                      {t.updatedBy ? ` · set by ${t.updatedBy}` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Booth for ${t.name}`}
                      className="!mt-0 min-w-32 max-w-44"
                      value={t.counterId ?? ""}
                      onChange={(e) => save({ ...t, counterId: e.target.value || undefined })}
                    >
                      <option value="">Any of our booths</option>
                      {counters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <Switch on={on} label={`${t.name} can sell`} onChange={(v) => save({ ...t, active: v, sell: v })} />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <Switch on={!!t.refund} label={`${t.name} can refund or void`} disabled={!on} onChange={(v) => save({ ...t, refund: v })} />
                  </td>
                </tr>
              );
            })}
            {tellers.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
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
