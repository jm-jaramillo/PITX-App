"use client";

import { useState } from "react";
import { properCase, todayManila } from "@/lib/format";
import { closingCompanyId, flagCounter, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";

// Teller Monitor (entry 70): the PITX Cashier watches how the counters run today. Status and
// times only: no amounts, no ticket counts, no reports. Sales stay with each bus company.

const timeOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" }) : "-";

export default function TellerMonitorPage() {
  const db = useDb();
  const [error, setError] = useState<string | null>(null);
  const today = todayManila();
  const sameDay = (iso: string) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10) === today;

  const rows = new Map<
    string,
    { teller: string; counterId: string; opened?: string; checks: number; last?: string; closed?: string; received?: string; companyId?: string }
  >();
  const row = (teller: string, counterId: string) => {
    const key = `${teller}|${counterId}`;
    const r = rows.get(key) ?? { teller, counterId, checks: 0 };
    rows.set(key, r);
    return r;
  };
  for (const o of db.openings.filter((o) => o.date === today)) {
    const r = row(o.teller, o.counterId);
    r.opened = o.openedAt;
    r.checks = o.checks.length;
  }
  for (const t of db.tickets) {
    if (t.source !== "Counter" || !t.soldBy || !t.counterId || !sameDay(t.issuedAt)) continue;
    const r = row(t.soldBy, t.counterId);
    if (!r.last || t.issuedAt > r.last) r.last = t.issuedAt;
    if (!r.companyId) {
      const trip = db.trips.find((x) => x.id === t.tripId);
      r.companyId = db.routes.find((x) => x.id === trip?.routeId)?.companyId;
    }
  }
  for (const c of db.closings.filter((c) => c.date === today)) {
    const r = row(c.teller, c.counterId);
    r.closed = c.closedAt;
    r.received = c.reconciledAt;
    r.companyId = r.companyId ?? closingCompanyId(db, c);
  }
  const list = [...rows.values()].sort((a, b) => (a.closed ? 1 : 0) - (b.closed ? 1 : 0) || a.teller.localeCompare(b.teller));
  const status = (r: (typeof list)[number]) =>
    r.received
      ? { label: "Remitted", tone: "bg-green-100 text-green-900" }
      : r.closed
        ? { label: "Closed, cash with operator", tone: "bg-amber-100 text-amber-900" }
        : r.opened
          ? { label: "Selling", tone: "bg-sky-100 text-sky-900" }
          : { label: "Selling, not opened", tone: "bg-red-100 text-red-800" };

  const active = db.counters.filter((c) => c.status === "Active");
  const manned = new Set(list.filter((r) => !r.closed).map((r) => r.counterId));
  const idle = active.filter((c) => !manned.has(c.id));
  const tally = [
    { label: "Counters selling", value: manned.size },
    { label: "Closed today", value: list.filter((r) => r.closed).length },
    { label: "Not opened properly", value: list.filter((r) => !r.opened).length },
    { label: "Counters idle", value: idle.length },
  ];

  return (
    <div className="space-y-4">
      <PageTitle when={today} sub="Who is on which counter today, and whether they opened and closed properly. Flag anything off to the bus company. No sales amounts here.">
        Teller Monitor
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tally.map((t) => (
          <div key={t.label} className="kpi">
            <div className="kpi-label">{t.label}</div>
            <div className="kpi-value">
              <strong>{t.value}</strong>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Counter</th>
              <th className="px-3 py-2">Bus company</th>
              <th className="px-3 py-2">Teller</th>
              <th className="px-3 py-2">Opened</th>
              <th className="px-3 py-2">Opening checks</th>
              <th className="px-3 py-2">Last sale</th>
              <th className="px-3 py-2">Closed</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Flag</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const s = status(r);
              const company = db.companies.find((c) => c.id === r.companyId);
              return (
                <tr key={`${r.teller}|${r.counterId}`} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-medium">{db.counters.find((c) => c.id === r.counterId)?.code ?? "-"}</td>
                  <td className="px-3 py-2">{company ? properCase(company.name) : "-"}</td>
                  <td className="px-3 py-2">{r.teller}</td>
                  <td className="px-3 py-2">{timeOf(r.opened)}</td>
                  <td className="px-3 py-2">{r.opened ? `${r.checks} done` : <span className="text-red-700">Not done</span>}</td>
                  <td className="px-3 py-2">{timeOf(r.last)}</td>
                  <td className="px-3 py-2">{timeOf(r.closed)}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{s.label}</span>
                  </td>
                  <td className="px-3 py-2">
                    {(() => {
                      const flag = (db.counterFlags ?? []).filter((f) => f.date === today && f.teller === r.teller && f.counterId === r.counterId).pop();
                      if (flag && !flag.resolvedAt) return <span className="text-xs font-semibold text-amber-800">Sent to operator</span>;
                      if (flag) return <span className="text-xs text-green-800">Handled by {flag.resolvedBy}</span>;
                      return (
                        <button
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                          onClick={() => {
                            const note = window.prompt(`What did you see at ${r.teller}'s counter?`, r.opened ? "" : "Selling without the opening checks");
                            if (note !== null) setError(flagCounter({ teller: r.teller, counterId: r.counterId, companyId: r.companyId, note }, today));
                          }}
                        >
                          Flag
                        </button>
                      );
                    })()}
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                  No counter has opened today.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {idle.length > 0 && (
        <p className="text-sm text-slate-600">
          <b>Idle counters:</b> {idle.map((c) => c.code).join(", ")}
        </p>
      )}
    </div>
  );
}
