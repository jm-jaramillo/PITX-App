"use client";

import { useState, type FormEvent } from "react";
import { dateTimeManila, todayManila } from "@/lib/format";
import { closeSales, companyTellers, generateCloseCode, givesCloseCodes, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";

export default function CloseSalesPage() {
  const db = useDb();
  const [code, setCode] = useState("");
  const [count, setCount] = useState("");
  const [error, setError] = useState<string | null>(null);

  const today = todayManila();
  const [forTeller, setForTeller] = useState("");
  const closer = givesCloseCodes(db);
  const others = closer ? companyTellers(db, db.session?.companyId ?? "").filter((t) => t.active && t.name !== db.session?.name) : [];
  const myCodes = db.closeCodes.filter((c) => !c.used && c.issuedBy === db.session?.name);
  const session = db.session;
  const closing = db.closings.find(
    (c) => c.date === today && c.teller === session?.name && c.counterId === session?.counterId,
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (count === "") {
      setError("Enter the cash you counted.");
      return;
    }
    if (window.confirm(`Close your sales for ${today}? You won't be able to sell again today at this counter.`)) {
      setError(closeSales(code, Number(count), today));
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle>Close Sales · {today}</PageTitle>
      {/* A senior teller the Operator Admin made a closer gives codes while the operator is away (entry 71). */}
      {closer && (
        <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold">Close code for another teller</h2>
          <p className="text-xs text-slate-500">Your Operator Admin lets you give these. Not for yourself.</p>
          <div className="flex items-end gap-2">
            <label className="flex-1">
              Teller
              <select value={forTeller} onChange={(e) => setForTeller(e.target.value)}>
                <option value="">Select one</option>
                {others.map((t) => (
                  <option key={t.name}>{t.name}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="rounded bg-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              disabled={!forTeller}
              onClick={() => generateCloseCode(forTeller)}
            >
              Give code
            </button>
          </div>
          {myCodes.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {myCodes.map((c) => (
                <li key={c.code} className="rounded bg-brand-tint px-3 py-1 font-mono font-semibold text-brand">
                  {c.code} <span className="font-sans text-xs font-normal">{c.teller}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {closing ? (
        <div role="status" className="rounded-lg border border-green-300 bg-green-50 p-5 text-sm text-green-900">
          <p className="font-semibold">Your sales are closed.</p>
          <p className="mt-1">Submitted {dateTimeManila(closing.closedAt)}. Hand your cash to your Operator Admin for counting.</p>
          <p className="mt-1">Then sign out, switch off the printer and scanner, and lock the booth.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-600">
            Count your cash and enter the amount. The system total stays hidden until your Operator Admin has counted too.
          </p>
          <label>
            Close code from your Operator Admin
            <input autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <label>
            Cash you counted (PHP)
            <input type="number" min={0} step="any" value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button className="w-full rounded bg-accent py-2.5 font-semibold text-white hover:bg-accent-dark">Close sales</button>
        </form>
      )}
    </div>
  );
}
