"use client";

import { useState, type FormEvent } from "react";
import { properCase } from "@/lib/format";
import { companyTellers, createTellerProfile, savePitxProfile, shiftAt, useDb } from "@/lib/store";
import { PageTitle } from "@/components/page-title";
import { CompanyMark } from "@/components/company-logo";

// Teller Profiles (entry 99), for the PITX Admin: one profile per booth account an operator
// leases. The operator then sets what each profile may do and who may sell on it (Teller Access).
// Closing a profile (e.g. the lease ended) stops it at once and ends any open shift.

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

  // Every profile with its company, grouped by booth in PITX order; no booth set goes last (entry 101).
  const all = companies
    .filter((c) => !filter || c.id === filter)
    .flatMap((company) => companyTellers(db, company.id).map((t) => ({ company, t })));
  const byName = (x: (typeof all)[number], y: (typeof all)[number]) => x.company.code.localeCompare(y.company.code) || x.t.name.localeCompare(y.t.name, undefined, { numeric: true });
  const groups = [
    ...booths.map((b) => ({ id: b.id, label: `${b.description} (${b.code})`, rows: all.filter((r) => r.t.counterId === b.id).sort(byName) })),
    { id: "none", label: "No booth set", rows: all.filter((r) => !r.t.counterId || !booths.some((b) => b.id === r.t.counterId)).sort(byName) },
  ].filter((g) => g.rows.length);
  return (
    <div className="space-y-4">
      <PageTitle sub="Make a teller profile for each booth account an operator leases. The operator adds its staff, who sign in to the profile with their ID no. and PIN.">
        Teller Profiles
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
        <label className="min-w-40">
          Booth
          <select required value={counterId} onChange={(e) => setCounterId(e.target.value)}>
            {booths.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.description}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded bg-accent px-4 py-2 text-sm font-semibold text-white">Make teller profile</button>
        <p className="w-full text-xs text-slate-500">Named after the operator, e.g. A&amp;B Teller 3. New profiles can sell; refunds stay off until the operator turns them on.</p>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2 text-sm">
        <label className="flex items-center gap-2">
          Show
          <select className="!mt-0 !w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Every bus company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr>
              <th className="px-3 py-2">Teller profile</th>
              <th className="px-3 py-2">Booth</th>
              <th className="px-3 py-2">Operator setting</th>
              <th className="px-3 py-2">On shift now</th>
              <th className="px-3 py-2 text-right">Profile</th>
            </tr>
          </thead>
          {/* Grouped by booth, TB1 first (entry 101), each profile with its bus company. */}
          {groups.map((g) => (
            <tbody key={g.id}>
              <tr className="border-t border-slate-200 bg-slate-50">
                <td colSpan={5} className="px-3 py-2">
                  <span className="font-semibold">{g.label}</span>
                  <span className="text-xs text-slate-500">
                    {" "}
                    · {g.rows.length} teller profile{g.rows.length === 1 ? "" : "s"} · {new Set(g.rows.map((r) => r.company.id)).size} bus compan
                    {new Set(g.rows.map((r) => r.company.id)).size === 1 ? "y" : "ies"}
                  </span>
                </td>
              </tr>
              {g.rows.map(({ company: c, t }) => {
                const now = shiftAt(db, c.id, t.name);
                return (
                  <tr key={`${c.id}|${t.name}`} className={`border-t border-slate-100 ${t.closed ? "bg-slate-50 text-slate-500" : ""}`}>
                    <td className="px-3 py-2 pl-6">
                      <span className="flex items-center gap-2 font-medium">
                        <CompanyMark company={c} size={24} />
                        {t.name}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Booth for ${t.name}`}
                        className="!mt-0 !w-auto"
                        value={t.counterId ?? ""}
                        onChange={(e) => setError(savePitxProfile(c.id, t.name, { counterId: e.target.value }))}
                      >
                        <option value="" disabled>
                          Pick a booth
                        </option>
                        {booths.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">{t.closed ? "-" : t.active && t.sell ? (t.refund ? "Sells, refunds" : "Sells") : "Stopped by operator"}</td>
                    <td className="px-3 py-2">{now ? `${now.staffName} · ${now.idNo}` : <span className="text-slate-400">Nobody</span>}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        className={`rounded border px-2.5 py-1 text-xs font-semibold ${t.closed ? "border-slate-300" : "border-red-300 text-red-700"}`}
                        onClick={() => {
                          if (!t.closed && !window.confirm(`Close ${t.name}? It stops selling at once and ends any open shift.`)) return;
                          setError(savePitxProfile(c.id, t.name, { closed: !t.closed }));
                        }}
                      >
                        {t.closed ? "Reopen" : "Close"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))
          }
        </table>
      </div>
    </div>
  );
}
