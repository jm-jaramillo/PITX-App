"use client";

import { useState, type ComponentType } from "react";
import { properCase, todayManila } from "@/lib/format";
import { closingCompanyId, flagCounter, shiftAt, tellerShort, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";
import { periodTitle } from "@/components/period-picker";
import { CompanyMark } from "@/components/company-logo";
import { BoothIcon, CheckIcon, FlagIcon, LockIcon, TicketIcon, UserIcon } from "@/components/ui-icons";

// Teller Monitor (entries 70, 71, 74): the PITX Cashier watches the ticket booths today, booth by
// booth with their tellers under each. Times, ticket counts and status only: no amounts.
// The booth is named by its PITX designation (Ticket Booth 1, TB1).

const timeOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" }) : "-";

type Row = { teller: string; counterId: string; opened?: string; tickets: number; last?: string; closed?: string; companyId?: string };

const STATUS = {
  selling: { label: "Selling", tone: "bg-sky-100 text-sky-900", Icon: TicketIcon },
  closed: { label: "Closed", tone: "bg-green-100 text-green-900", Icon: CheckIcon },
};
const statusOf = (r: Row) => (r.closed ? STATUS.closed : STATUS.selling);

export default function TellerMonitorPage() {
  const db = useDb();
  const [error, setError] = useState<string | null>(null);
  // Booths are level 1, their tellers level 2 (entry 93). Booths open folded; click one to see its tellers.
  const [shown, setShown] = useState<Set<string>>(new Set());
  const toggleBooth = (id: string) =>
    setShown((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const today = todayManila();
  const sameDay = (iso: string) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10) === today;

  const rows = new Map<string, Row>();
  const row = (teller: string, counterId: string) => {
    const key = `${teller}|${counterId}`;
    const r = rows.get(key) ?? { teller, counterId, tickets: 0 };
    rows.set(key, r);
    return r;
  };
  for (const o of db.openings.filter((o) => o.date === today)) row(o.teller, o.counterId).opened = o.openedAt;
  for (const t of db.tickets) {
    if (t.source !== "Counter" || !t.soldBy || !t.counterId || !sameDay(t.issuedAt)) continue;
    const r = row(t.soldBy, t.counterId);
    if (t.status !== "Voided") r.tickets++;
    if (!r.last || t.issuedAt > r.last) r.last = t.issuedAt;
    if (!r.companyId) {
      const trip = db.trips.find((x) => x.id === t.tripId);
      r.companyId = db.routes.find((x) => x.id === trip?.routeId)?.companyId;
    }
  }
  for (const c of db.closings.filter((c) => c.date === today)) {
    const r = row(c.teller, c.counterId);
    r.closed = c.closedAt;
    r.companyId = r.companyId ?? closingCompanyId(db, c);
  }
  const all = [...rows.values()];

  // Booths in PITX order (TB1 to TB6), then the kiosk only if someone sold there.
  const booths = db.counters
    .filter((c) => c.status === "Active" && (!c.kiosk || all.some((r) => r.counterId === c.id)))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const tellersAt = (id: string) =>
    all.filter((r) => r.counterId === id).sort((a, b) => (a.closed ? 1 : 0) - (b.closed ? 1 : 0) || a.teller.localeCompare(b.teller));
  const open = booths.filter((b) => tellersAt(b.id).some((r) => !r.closed)).length;

  const tiles: { label: string; value: string; sub: string; Icon: ComponentType<{ className?: string }>; tone: string }[] = [
    { label: "Booths open", value: `${open}`, sub: `of ${booths.length} booths`, Icon: BoothIcon, tone: "bg-blue-50 text-blue-700" },
    { label: "Tellers selling", value: `${all.filter((r) => !r.closed).length}`, sub: "on duty now", Icon: UserIcon, tone: "bg-sky-50 text-sky-700" },
    { label: "Tellers closed", value: `${all.filter((r) => r.closed).length}`, sub: "for the day", Icon: LockIcon, tone: "bg-amber-50 text-amber-700" },
    { label: "Tickets sold", value: `${all.reduce((n, r) => n + r.tickets, 0)}`, sub: "at the booths today", Icon: TicketIcon, tone: "bg-emerald-50 text-emerald-700" },
  ];

  const flagCell = (r: Row) => {
    const flag = (db.counterFlags ?? []).filter((f) => f.date === today && f.teller === r.teller && f.counterId === r.counterId).pop();
    if (flag && !flag.resolvedAt) return <span className="text-xs font-semibold text-amber-800">Sent to operator</span>;
    if (flag) return <span className="text-xs text-green-800">Handled by {flag.resolvedBy}</span>;
    return (
      <button
        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs hover:border-amber-400 hover:text-amber-800"
        onClick={() => {
          const note = window.prompt(`What did you see at ${tellerShort(db, r.teller)}?`, "");
          if (note !== null) setError(flagCounter({ teller: r.teller, counterId: r.counterId, companyId: r.companyId, note }, today));
        }}
      >
        <FlagIcon className="h-3.5 w-3.5" /> Flag
      </button>
    );
  };

  const th = "sticky top-0 z-10 bg-slate-50 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0_#e2e8f0]";

  return (
    <div className="space-y-4">
      <PageTitle when={periodTitle({ from: today, to: today }, today)} sub="Each ticket booth today and the tellers working it. Flag anything off to the bus company. No sales amounts here.">
        Teller Monitoring
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="kpi">
            <div className="flex items-center gap-2">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${t.tone}`}>
                <t.Icon className="h-4 w-4" />
              </span>
              <div className="kpi-label">{t.label}</div>
            </div>
            <div className="kpi-value">
              <strong>{t.value}</strong>
              <span>{t.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 text-sm">
        <button type="button" className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:border-slate-400" onClick={() => setShown(new Set(booths.map((b) => b.id)))}>
          Expand all
        </button>
        <button type="button" className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:border-slate-400" onClick={() => setShown(new Set())}>
          Collapse all
        </button>
      </div>

      {/* Own scroll area so the column titles stay put while scrolling (entry 74). */}
      <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[46rem] text-sm">
          <thead>
            <tr>
              <th className={th}>Teller</th>
              <th className={th}>Bus company</th>
              <th className={th}>Opened</th>
              <th className={`${th} text-right`}>Tickets sold</th>
              <th className={th}>Last sale</th>
              <th className={th}>Closed</th>
              <th className={th}>Status</th>
              <th className={th}>Flag</th>
            </tr>
          </thead>
          {booths.map((b) => {
            const list = tellersAt(b.id);
            const busy = list.some((r) => !r.closed);
            const isOpen = shown.has(b.id);
            const selling = list.filter((r) => !r.closed).length;
            const sold = list.reduce((n, r) => n + r.tickets, 0);
            return (
              <tbody key={b.id}>
                <tr className="border-t border-slate-200 bg-slate-100/70">
                  <td colSpan={8} className="p-0">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      disabled={!list.length}
                      onClick={() => toggleBooth(b.id)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-slate-800 hover:bg-slate-200/60 disabled:cursor-default disabled:hover:bg-transparent"
                    >
                      <span aria-hidden className={`w-4 text-slate-500 transition-transform ${isOpen ? "rotate-90" : ""} ${list.length ? "" : "invisible"}`}>
                        ▸
                      </span>
                      <span className={`grid h-7 w-7 place-items-center rounded-md ${busy ? "bg-brand text-white" : "bg-slate-200 text-slate-500"}`}>
                        <BoothIcon className="h-4 w-4" />
                      </span>
                      {b.description} ({b.code})
                      <span className="text-xs font-normal text-slate-500">
                        · {list.length ? `${list.length} teller${list.length === 1 ? "" : "s"} · ${selling} selling · ${sold} ticket${sold === 1 ? "" : "s"} sold` : "no teller today"}
                      </span>
                    </button>
                  </td>
                </tr>
                {isOpen && list.map((r) => {
                  const s = statusOf(r);
                  const company = db.companies.find((c) => c.id === r.companyId);
                  return (
                    <tr key={`${r.teller}|${r.counterId}`} className="border-t border-slate-100">
                      <td className="px-3 py-2 pl-12 font-medium">
                        {tellerShort(db, r.teller)}
                        {/* Who is on shift at this teller profile now (entry 99). */}
                        {(() => {
                          const now = shiftAt(db, r.companyId, r.teller);
                          return now ? <div className="text-[11px] font-normal text-emerald-800">{now.staffName} · {now.idNo}</div> : null;
                        })()}
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2">
                          <CompanyMark company={company} size={24} />
                          {company ? properCase(company.name) : "-"}
                        </span>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{timeOf(r.opened)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.tickets}</td>
                      <td className="px-3 py-2 tabular-nums">{timeOf(r.last)}</td>
                      <td className="px-3 py-2 tabular-nums">{timeOf(r.closed)}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone}`}>
                          <s.Icon className="h-3.5 w-3.5" />
                          {s.label}
                        </span>
                      </td>
                      <td className="px-3 py-2">{flagCell(r)}</td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}
