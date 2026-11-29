"use client";

import { useEffect, useMemo, useState } from "react";
import { dateTimeManila, peso, properCase, todayManila } from "@/lib/format";
import { routeName } from "@/lib/reports";
import { addDays } from "@/lib/seed";
import { saveFeeRules, topUpWallet, useDb } from "@/lib/store";
import {
  FEE_RANGE,
  feeRules,
  GATEWAY_PERCENT_RANGE,
  manilaDate,
  terminalFees,
  TOP_UP_RANGE,
  VEHICLE_TYPES,
  type DispatchFee,
  type VehicleType,
} from "@/lib/terminal-fees";
import { WALLET_METHODS, type WalletMethod } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

// Terminal Fee Collection (entry 47). Operator Admin: own wallet and dispatch fees.
// PITX Admin: every operator, the fee setting, and the gateway charge PITX carries.

const PAGE = 50;
const STEPS = [
  ["Dispatch", "Plate read at the exit"],
  ["Record", "Plate, time and bay logged"],
  ["Payment", "Fee taken from the wallet"],
  ["Report", "Totals match the plate reads"],
  ["Audit", "Each fee tied to a read and a payment"],
];

function Tile({ label, value, note, tone = "" }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
    </div>
  );
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function TerminalFeesPage() {
  const db = useDb();
  const today = todayManila();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const role = db.session?.role;
  const admin = role === "PITX Admin";
  const [pickedCompany, setPickedCompany] = useState("");
  const companyId = admin ? pickedCompany : (db.session?.companyId ?? "");
  const [from, setFrom] = useState(() => addDays(todayManila(), -6));
  const [to, setTo] = useState(() => todayManila());
  const [status, setStatus] = useState<"" | "Paid" | "Owed">("");
  const [page, setPage] = useState(0);

  const { fees, wallets, noPlate } = useMemo(() => terminalFees(db, now), [db, now]);
  const rules = feeRules(db);
  const company = db.companies.find((c) => c.id === companyId);
  const companyName = (id: string) => properCase(db.companies.find((c) => c.id === id)?.name) || id;
  const routes = useMemo(() => new Map(db.routes.map((r) => [r.id, r])), [db.routes]);

  const inRange = (ms: number) => {
    const day = manilaDate(ms);
    return day >= from && day <= to;
  };
  const scoped = fees.filter((f) => (!companyId || f.companyId === companyId) && inRange(f.readAt));
  const shown = scoped.filter((f) => !status || f.status === status);
  const pageRows = shown.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));

  const total = (list: DispatchFee[]) => list.reduce((s, f) => s + f.fee, 0);
  const paid = scoped.filter((f) => f.status === "Paid");
  const owedInRange = scoped.filter((f) => f.status === "Owed");
  const gateway = paid.reduce((s, f) => s + f.gatewayCharge, 0);
  const scopedWallets = [...wallets.values()].filter((w) => !companyId || w.companyId === companyId);
  const balance = scopedWallets.reduce((s, w) => s + w.balance, 0);
  const owedAll = scopedWallets.reduce((s, w) => s + w.owed, 0);
  const missed = noPlate.filter(
    (t) => inRange(Date.parse(`${t.date}T${t.time}:00+08:00`)) && (!companyId || routes.get(t.routeId)?.companyId === companyId),
  );
  const topUps = scopedWallets
    .flatMap((w) => w.topUps)
    .slice()
    .sort((a, b) => b.at.localeCompare(a.at));

  function download() {
    const head = ["Plate read", "Read ID", "Operator", "Vehicle type", "Plate", "Bus no", "Bay", "Trip", "Route", "Fee", "Status", "Payment", "Paid at", "From top-up"];
    if (admin) head.push("Gateway charge (PITX)");
    const rows = shown.map((f) => {
      const row: (string | number)[] = [
        dateTimeManila(new Date(f.readAt).toISOString()),
        f.readId,
        companyName(f.companyId),
        f.vehicleType,
        f.plate,
        f.bodyNo,
        f.bay,
        f.tripNo,
        routeName(routes.get(f.routeId)?.description ?? ""),
        f.fee.toFixed(2),
        f.status,
        f.payRef ?? "",
        f.paidAt ? dateTimeManila(new Date(f.paidAt).toISOString()) : "",
        f.fundedBy ?? "",
      ];
      if (admin) row.push(f.status === "Paid" ? f.gatewayCharge.toFixed(2) : "");
      return row;
    });
    const text = [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `terminal-fees-${company?.code ?? "all"}-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <PageTitle>Terminal Fees</PageTitle>

      <ol className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <span className="font-semibold text-brand">
              {i + 1} {title}
            </span>
            <span className="block text-slate-600">{text}</span>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        {admin && (
          <label className="min-w-48 flex-1">
            Operator
            <select
              value={pickedCompany}
              onChange={(e) => {
                setPickedCompany(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All operators</option>
              {db.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {properCase(c.name)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          From
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => {
              setFrom(e.target.value || today);
              setPage(0);
            }}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => {
              setTo(e.target.value || today);
              setPage(0);
            }}
          />
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as typeof status);
              setPage(0);
            }}
          >
            <option value="">All</option>
            <option value="Paid">Paid</option>
            <option value="Owed">Owed</option>
          </select>
        </label>
        <button type="button" onClick={download} className="rounded border border-brand px-3 py-2 text-sm font-semibold text-brand">
          Download CSV
        </button>
      </div>

      <div className={`grid grid-cols-2 gap-3 ${admin ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}>
        <Tile label="Dispatches (plate reads)" value={String(scoped.length)} note={`${from} to ${to}`} />
        <Tile label="Fees charged" value={peso(total(scoped))} note="Rate per dispatch by vehicle type" />
        <Tile label="Paid from wallet" value={peso(total(paid))} note={`${paid.length} dispatches`} />
        <Tile
          label="Owed"
          value={peso(total(owedInRange))}
          note={`${owedInRange.length} dispatches, paid from the next top-up`}
          tone={owedInRange.length ? "text-red-700" : ""}
        />
        {admin && (
          <>
            <Tile label="Gateway charge (PITX)" value={peso(gateway)} note={`${rules.percent}% of fees paid, not charged to operators`} />
            <Tile label="Net to PITX" value={peso(total(paid) - gateway)} note="Fees paid less gateway charge" />
          </>
        )}
      </div>

      {missed.length > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {missed.length} trip{missed.length === 1 ? "" : "s"} left with no unit set, so there was no plate to read and no fee:{" "}
          {missed
            .slice(0, 5)
            .map((t) => `${t.tripNo} (${t.date} ${t.time})`)
            .join(", ")}
          {missed.length > 5 ? " and more" : ""}. Set the unit in Trip Scheduling before the bus leaves.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0 space-y-2">
          <p className="section-head">Dispatch fees · {shown.length}</p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Plate read</th>
                  {admin && !companyId && <th className="px-3 py-2">Operator</th>}
                  <th className="px-3 py-2">Plate</th>
                  <th className="px-3 py-2">Bay</th>
                  <th className="px-3 py-2">Trip</th>
                  <th className="px-3 py-2 text-right">Fee</th>
                  <th className="px-3 py-2">Payment</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((f) => (
                  <tr key={f.readId} className="border-t border-slate-100">
                    <td className="px-3 py-2 whitespace-nowrap">
                      {dateTimeManila(new Date(f.readAt).toISOString())}
                      <div className="font-mono text-[11px] text-slate-500">{f.readId}</div>
                    </td>
                    {admin && !companyId && <td className="px-3 py-2">{companyName(f.companyId)}</td>}
                    <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">
                      {f.plate}
                      <div className="font-sans text-[11px] text-slate-500">
                        {f.vehicleType}
                        {f.bodyNo ? ` · Bus ${f.bodyNo}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2">{f.bay || "-"}</td>
                    <td className="px-3 py-2">
                      {f.tripNo}
                      <div className="text-[11px] text-slate-500">{routeName(routes.get(f.routeId)?.description ?? "")}</div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{peso(f.fee)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {f.status === "Paid" ? (
                        <>
                          <span className="rounded bg-green-100 px-1.5 text-[11px] font-semibold text-green-800">Paid</span>{" "}
                          <span className="font-mono text-[11px]">{f.payRef}</span>
                          <div className="text-[11px] text-slate-500">
                            {f.paidAt && f.paidAt !== f.readAt ? `${dateTimeManila(new Date(f.paidAt).toISOString())} · ` : ""}
                            from {f.fundedBy}
                          </div>
                        </>
                      ) : (
                        <span className="rounded bg-red-100 px-1.5 text-[11px] font-semibold text-red-800">Owed</span>
                      )}
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                      No dispatches in this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded border px-2 py-1 disabled:opacity-40">
                Previous
              </button>
              <span>
                Page {page + 1} of {pages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
                className="rounded border px-2 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold">{companyId ? `${companyName(companyId)} wallet` : "All operator wallets"}</h2>
            <p className="text-3xl font-bold tabular-nums">{peso(balance)}</p>
            {owedAll > 0 ? (
              <p className="text-sm text-red-700">
                {peso(owedAll)} owed. {role === "Operator Admin" ? "Top up to settle it." : "Settled when the operator tops up."}
              </p>
            ) : (
              <p className="text-sm text-slate-600">Nothing owed. Fees are taken at each dispatch.</p>
            )}
            {role === "Operator Admin" && <TopUpForm />}
          </section>

          {admin ? (
            <FeeRulesForm rates={rules.rates} percent={rules.percent} />
          ) : (
            <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold">Terminal fee per dispatch</h2>
              <table className="w-full text-sm">
                <tbody>
                  {VEHICLE_TYPES.map((t) => (
                    <tr key={t} className="border-t border-slate-100 first:border-0">
                      <td className="py-1">{t}</td>
                      <td className="py-1 text-right tabular-nums">{peso(rules.rates[t])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="space-y-2">
            <p className="section-head">Top-ups · {topUps.length}</p>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
              {topUps.slice(0, 20).map((t) => (
                <li key={t.id} className="flex justify-between gap-2 px-3 py-2">
                  <span>
                    <span className="font-mono text-xs">{t.ref}</span> · {t.method}
                    <span className="block text-[11px] text-slate-500">
                      {dateTimeManila(t.at)} · {t.by}
                      {admin && !companyId ? ` · ${companyName(t.companyId)}` : ""}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{peso(t.amount)}</span>
                </li>
              ))}
              {topUps.length === 0 && <li className="px-3 py-3 text-slate-500">No top-ups yet.</li>}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function TopUpForm() {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<WalletMethod>("GCash");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      noValidate
      className="space-y-2 border-t border-slate-100 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        const result = topUpWallet(Number(amount), method);
        if (result.error) return setNote({ ok: false, text: result.error });
        setAmount("");
        setNote({ ok: true, text: `Top-up ${result.ref} added. Owed fees are paid first.` });
      }}
    >
      <div className="flex gap-2">
        <label className="flex-1">
          Amount (₱)
          <input
            type="number"
            inputMode="decimal"
            min={TOP_UP_RANGE[0]}
            max={TOP_UP_RANGE[1]}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setNote(null);
            }}
          />
        </label>
        <label className="flex-1">
          Pay with
          <select value={method} onChange={(e) => setMethod(e.target.value as WalletMethod)}>
            {WALLET_METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" className="w-full rounded bg-brand px-4 py-2 text-sm font-semibold text-white">
        Top up wallet
      </button>
      <p className="text-[11px] text-slate-500">Demo only: no real payment. The live wallet runs on the payment partner, under PITX&apos;s BSP license.</p>
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`text-sm ${note.ok ? "text-green-700" : "text-red-700"}`}>
          {note.text}
        </p>
      )}
    </form>
  );
}

function FeeRulesForm({ rates, percent }: { rates: Record<VehicleType, number>; percent: number }) {
  const [rateText, setRateText] = useState<Record<VehicleType, string>>(
    () => Object.fromEntries(VEHICLE_TYPES.map((t) => [t, String(rates[t])])) as Record<VehicleType, string>,
  );
  const [percentText, setPercentText] = useState(String(percent));
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = VEHICLE_TYPES.some((t) => Number(rateText[t]) !== rates[t]) || Number(percentText) !== percent;
  return (
    <form
      noValidate
      className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const next = Object.fromEntries(VEHICLE_TYPES.map((t) => [t, Number(rateText[t])])) as Record<VehicleType, number>;
        const problem = saveFeeRules(next, Number(percentText));
        setNote(problem ? { ok: false, text: problem } : { ok: true, text: "Saved." });
      }}
    >
      <h2 className="text-sm font-semibold">Terminal fee per dispatch (₱)</h2>
      <div className="grid grid-cols-2 gap-2">
        {VEHICLE_TYPES.map((t) => (
          <label key={t}>
            {t}
            <input
              type="number"
              inputMode="decimal"
              step={0.01}
              min={FEE_RANGE[0]}
              max={FEE_RANGE[1]}
              value={rateText[t]}
              onChange={(e) => {
                setRateText({ ...rateText, [t]: e.target.value });
                setNote(null);
              }}
            />
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <label className="flex-1">
          Gateway charge (%)
          <input
            type="number"
            inputMode="decimal"
            step={0.1}
            min={GATEWAY_PERCENT_RANGE[0]}
            max={GATEWAY_PERCENT_RANGE[1]}
            value={percentText}
            onChange={(e) => {
              setPercentText(e.target.value);
              setNote(null);
            }}
          />
        </label>
      </div>
      <button type="submit" disabled={!changed} className="w-full rounded bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
        Save
      </button>
      <p className="text-[11px] text-slate-500">
        The gateway charge is carried by PITX and never shown to operators. Changes apply to the whole list (demo).
      </p>
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`text-sm ${note.ok ? "text-green-700" : "text-red-700"}`}>
          {note.text}
        </p>
      )}
    </form>
  );
}
