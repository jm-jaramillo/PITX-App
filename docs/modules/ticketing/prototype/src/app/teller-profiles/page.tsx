"use client";

import { useState, type FormEvent } from "react";
import { properCase } from "@/lib/format";
import {
  boothCounters,
  companyTellers,
  counterNoOf,
  createTellerProfile,
  savePitxProfile,
  setBoothCounters,
  shiftAt,
  useDb,
} from "@/lib/store";
import { PageTitle } from "@/components/page-title";
import { CompanyMark } from "@/components/company-logo";
import type { Company, TellerAccess } from "@/lib/types";

// Teller Profiles (entry 99), for the PITX Admin. Entry 105: a booth is one area with a set
// number of counters (PCs), like a cinema box office. Each teller profile sits at one counter,
// "Ticket Booth 1 · Counter 3", leased to one bus company. Free counters show as Vacant.
// Closing a profile (e.g. the lease ended) stops it at once, ends any open shift and frees the counter.

type Row = { company: Company; t: TellerAccess };

export default function TellerProfilesPage() {
  const db = useDb();
  const companies = db.companies.filter((c) => c.status === "Active").sort((a, b) => a.name.localeCompare(b.name));
  // Ticket booths only: the kiosk sells online tickets, not through a teller.
  const booths = db.counters.filter((c) => c.status === "Active" && !c.kiosk).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const [companyId, setCompanyId] = useState("");
  const [counterId, setCounterId] = useState(booths[0]?.id ?? "");
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  function create(event: FormEvent) {
    event.preventDefault();
    setError(createTellerProfile(companyId, counterId));
  }

  const all: Row[] = companies.flatMap((company) => companyTellers(db, company.id).map((t) => ({ company, t })));
  const shown = (r: Row) => !filter || r.company.id === filter;
  const noOf = (r: Row) => counterNoOf(db, r.company.id, r.t.name);

  const groups = booths.map((b) => {
    const open = all.filter((r) => r.t.counterId === b.id && !r.t.closed);
    const count = boothCounters(db, b.id);
    const slots = Array.from({ length: count }, (_, i) => ({ no: i + 1, row: open.find((r) => noOf(r) === i + 1) }));
    const closed = all.filter((r) => r.t.counterId === b.id && r.t.closed);
    return { b, count, slots, closed, used: open.length, companies: new Set(open.map((r) => r.company.id)).size };
  });
  const noBooth = all.filter((r) => !r.t.counterId || !booths.some((b) => b.id === r.t.counterId)).filter(shown);

  return (
    <div className="space-y-4">
      <PageTitle sub="Each booth has a set number of counters (PCs). Give each counter to a bus company. The operator adds its staff, who sign in at the counter with their ID no. and PIN.">
        Ticket Booth Monitoring
      </PageTitle>

      <form onSubmit={create} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <label className="min-w-56 flex-1">
          Bus company
          <select required value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
            <option value="">Select one</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {properCase(c.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-48">
          Booth
          <select required value={counterId} onChange={(e) => setCounterId(e.target.value)}>
            {groups.map(({ b, count, used }) => (
              <option key={b.id} value={b.id}>
                {b.description} · {count - used} free
              </option>
            ))}
          </select>
        </label>
        <button className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white">Give a counter</button>
        <p className="w-full text-xs text-slate-500">
          Takes the lowest free counter at that booth, e.g. Ticket Booth 1 · Counter 3. New counters can sell, refund and void until the operator stops them.
        </p>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2 text-sm">
        <label className="flex min-w-0 items-center gap-2">
          Show
          <select className="!mt-0 !w-auto min-w-0 max-sm:flex-1" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Every bus company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {properCase(c.name)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Booth · counter</th>
              <th className="px-3 py-2">Bus company</th>
              <th className="px-3 py-2">On shift now</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          {groups.map(({ b, count, slots, closed, used, companies: nCo }) => {
            const visible = slots.filter((s) => (filter ? s.row && shown(s.row) : true));
            const closedShown = closed.filter(shown);
            if (filter && visible.length === 0 && closedShown.length === 0) return null;
            return (
              <tbody key={b.id}>
                <tr className="border-t border-slate-200 bg-slate-50">
                  <td colSpan={4} className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold">
                        {b.description} ({b.code})
                      </span>
                      <span className="text-xs text-slate-500">
                        {used} of {count} counters in use · {nCo} bus compan{nCo === 1 ? "y" : "ies"}
                      </span>
                      <label className="ml-auto flex items-center gap-2 text-xs normal-case text-slate-600">
                        Counters
                        <input
                          type="number"
                          min={1}
                          max={50}
                          defaultValue={count}
                          key={count}
                          aria-label={`Counters at ${b.description}`}
                          className="!mt-0 !w-20"
                          onBlur={(e) => {
                            const n = Number(e.target.value);
                            if (n !== count) setError(setBoothCounters(b.id, n));
                          }}
                        />
                      </label>
                    </div>
                  </td>
                </tr>
                {visible.map(({ no, row }) =>
                  row ? (
                    <ProfileRow key={no} db={db} no={no} row={row} count={count} taken={slots.filter((s) => s.row).map((s) => s.no)} booths={booths} setError={setError} />
                  ) : (
                    <tr key={no} className="border-t border-slate-100 text-slate-400">
                      <td className="px-3 py-2 pl-6 font-medium">
                        {b.code} · Counter {no}
                      </td>
                      <td className="px-3 py-2" colSpan={3}>
                        Vacant
                      </td>
                    </tr>
                  ),
                )}
                {closedShown.map((row) => (
                  <ProfileRow key={`${row.company.id}|${row.t.name}`} db={db} row={row} count={count} taken={[]} booths={booths} setError={setError} />
                ))}
              </tbody>
            );
          })}
          {noBooth.length > 0 && (
            <tbody>
              <tr className="border-t border-slate-200 bg-slate-50">
                <td colSpan={4} className="px-3 py-2 font-semibold">
                  No booth set
                </td>
              </tr>
              {noBooth.map((row) => (
                <ProfileRow key={`${row.company.id}|${row.t.name}`} db={db} row={row} count={0} taken={[]} booths={booths} setError={setError} />
              ))}
            </tbody>
          )}
        </table>
      </div>
    </div>
  );
}

function ProfileRow({
  db,
  no,
  row: { company: c, t },
  count,
  taken,
  booths,
  setError,
}: {
  db: ReturnType<typeof useDb>;
  no?: number;
  row: Row;
  count: number;
  taken: number[];
  booths: { id: string; code: string; description: string }[];
  setError: (e: string | null) => void;
}) {
  const now = shiftAt(db, c.id, t.name);
  const booth = booths.find((b) => b.id === t.counterId);
  // Locked until Change is pressed (entry 112): booth first, then the counter.
  const [editing, setEditing] = useState(false);
  const [boothId, setBoothId] = useState(t.counterId ?? "");
  const [counterNo, setCounterNo] = useState(no ?? 0);
  const sameBooth = boothId === t.counterId;
  const free = sameBooth ? Array.from({ length: count }, (_, i) => i + 1).filter((n) => n === no || !taken.includes(n)) : [];

  function save() {
    const change = sameBooth ? (counterNo && counterNo !== no ? { counterNo } : null) : { counterId: boothId };
    const problem = change ? savePitxProfile(c.id, t.name, change) : null;
    setError(problem);
    if (!problem) setEditing(false);
  }

  return (
    <tr className={`border-t border-slate-100 ${t.closed ? "bg-slate-50 text-slate-500" : ""}`}>
      <td className="px-3 py-2 pl-6">
        {t.closed ? (
          <span className="text-xs font-semibold uppercase text-slate-500">Closed</span>
        ) : editing ? (
          <span className="flex flex-wrap items-center gap-2">
            <select aria-label={`Booth for ${c.code}`} className="!mt-0 !w-auto" value={boothId} onChange={(e) => setBoothId(e.target.value)}>
              <option value="" disabled>
                Pick a booth
              </option>
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code}
                </option>
              ))}
            </select>
            {sameBooth ? (
              <select aria-label={`Counter no. for ${c.code}`} className="!mt-0 !w-auto" value={counterNo} onChange={(e) => setCounterNo(Number(e.target.value))}>
                {free.map((n) => (
                  <option key={n} value={n}>
                    Counter {n}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-slate-500">Takes the lowest free counter there</span>
            )}
            <button type="button" onClick={save} className="rounded bg-brand px-3 py-1.5 text-xs font-semibold text-white">
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setBoothId(t.counterId ?? "");
                setCounterNo(no ?? 0);
              }}
              className="px-2 py-1.5 text-xs text-slate-500"
            >
              Cancel
            </button>
          </span>
        ) : (
          <span className="font-semibold">{booth && no ? `${booth.code} · Counter ${no}` : "No booth set"}</span>
        )}
      </td>
      <td className="px-3 py-2">
        <span className="flex items-center gap-2 font-medium" title={`Profile key: ${t.name}`}>
          <CompanyMark company={c} size={24} />
          {properCase(c.name)}
        </span>
      </td>
      <td className="px-3 py-2">{now ? `${now.staffName} · ${now.idNo}` : <span className="text-slate-400">Nobody</span>}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        {!t.closed && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="mr-2 rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold">
            Change
          </button>
        )}
        <button
          type="button"
          className={`rounded border px-2.5 py-1 text-xs font-semibold ${t.closed ? "border-slate-300" : "border-red-300 text-red-700"}`}
          onClick={() => {
            if (!t.closed && !window.confirm(`Close ${properCase(c.name)}'s counter${no ? ` ${no}` : ""}? It stops selling at once, ends any open shift and frees the counter.`)) return;
            setError(savePitxProfile(c.id, t.name, { closed: !t.closed }));
          }}
        >
          {t.closed ? "Reopen" : "Close"}
        </button>
      </td>
    </tr>
  );
}
