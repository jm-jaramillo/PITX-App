"use client";

import Link from "next/link";
import { useState } from "react";
import { dateTimeManila, todayManila } from "@/lib/format";
import { myDiscountId, requestDiscountId, useDb } from "@/lib/store";
import type { DiscountType } from "@/lib/types";
import { PageTitle } from "@/components/page-title";
import { PassengerIcon, PASSENGER_TONE } from "@/components/icons";

// Discount ID (entries 117, 118). The passenger asks for the discount here, then shows their ID
// to PITX staff on site, once. After staff check it, they can book their own seat at the
// discounted fare online. Companions pay the regular fare. No ID number or photo is stored.

const TYPES: { type: DiscountType; label: string; id: string; law: string }[] = [
  { type: "Student", label: "Student", id: "School ID, with this school year's registration", law: "RA 11314" },
  { type: "Senior", label: "Senior citizen", id: "Senior citizen or OSCA ID", law: "RA 9994" },
  { type: "PWD", label: "PWD", id: "PWD ID", law: "RA 10754" },
];

const STATUS_TONE = {
  Pending: "bg-amber-50 text-amber-900 border-amber-200",
  Verified: "bg-emerald-50 text-emerald-900 border-emerald-200",
  Rejected: "bg-red-50 text-red-900 border-red-200",
};

export default function DiscountIdPage() {
  const db = useDb();
  const today = todayManila();
  const current = myDiscountId(db);
  const expired = current?.status === "Verified" && (current.expiry ?? "") < today;
  const [editing, setEditing] = useState(false);
  const [type, setType] = useState<DiscountType>(current?.fareType ?? "Student");
  const [fullName, setFullName] = useState(current?.fullName ?? db.session?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const info = TYPES.find((t) => t.type === type)!;
  const showForm = !current || editing || current.status === "Rejected" || expired;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const result = requestDiscountId({ fareType: type, fullName });
    if (result.error) return setError(result.error);
    setError(null);
    setEditing(false);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageTitle sub="Students, senior citizens and PWDs: show your ID to PITX staff once. After that, you can book your own seat at the discounted fare online.">
        Discount ID
      </PageTitle>

      {current && (
        <section className={`rounded-xl border p-4 ${STATUS_TONE[expired ? "Rejected" : current.status]}`} role="status">
          <p className="text-lg font-bold">
            {expired ? "Expired" : current.status === "Pending" ? "Show your ID at PITX" : current.status}
            {" · "}
            {TYPES.find((t) => t.type === current.fareType)?.label}
          </p>
          <p className="text-sm">{current.fullName}</p>
          {current.status === "Pending" && (
            <>
              <p className="mt-2 text-sm">Give this code to PITX staff at the terminal, with your ID:</p>
              <p className="my-1 font-mono text-4xl font-extrabold tracking-wider">{current.code}</p>
              <p className="text-sm">
                Requested {dateTimeManila(current.submittedAt)}. Until it&apos;s checked, book at the regular fare or get the discount at the ticket booth.
              </p>
            </>
          )}
          {current.status === "Verified" && !expired && (
            <p className="mt-1 text-sm">
              Checked by PITX, valid until {current.expiry}. Pick the {current.fareType} fare for yourself on{" "}
              <Link href="/book" className="font-semibold underline">
                Book a Trip
              </Link>
              . Bring this ID: it&apos;s checked again at boarding.
            </p>
          )}
          {expired && <p className="mt-1 text-sm">Your ID passed its valid-until date ({current.expiry}). Request again and show your new ID.</p>}
          {current.status === "Rejected" && <p className="mt-1 text-sm">Reason: {current.note}. Fix it and request again below.</p>}
          {current.status !== "Rejected" && !expired && !editing && (
            <button type="button" onClick={() => setEditing(true)} className="mt-2 rounded-lg border border-current px-3 py-1 text-sm font-semibold">
              {current.status === "Pending" ? "Change request" : "Use a new ID"}
            </button>
          )}
        </section>
      )}

      {showForm && (
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <p className="mb-1.5 text-sm">Discount</p>
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  aria-pressed={type === t.type}
                  onClick={() => setType(t.type)}
                  className={`flex items-center gap-2 rounded-lg border p-2 text-left text-sm font-semibold ${type === t.type ? "border-brand bg-brand-tint ring-1 ring-brand" : "border-slate-200 hover:border-brand"}`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${PASSENGER_TONE[t.type].icon}`}>
                    <PassengerIcon type={t.type} className="h-4 w-4" />
                  </span>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Bring: {info.id} ({info.law})
            </p>
          </div>
          <div className="space-y-1">
            <label>
              Full name, as on the ID <span className="text-red-600">*</span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
            </label>
            <p className="text-xs normal-case text-slate-500">Staff check it against your ID. Your discounted tickets carry this name.</p>
          </div>
          <p className="text-xs text-slate-500">
            No ID number or photo is asked or kept (Data Privacy Act). PITX keeps only the discount type, your name and the ID&apos;s valid-until date.
          </p>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-white">Get my code</button>
            {editing && (
              <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <p className="section-head normal-case mb-2">How the discount works</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Once: get your code here, then show it with your ID to PITX staff at the terminal.</li>
          <li>Online: one discounted seat per booking, for you only. Companions pay the regular fare.</li>
          <li>Seniors and PWDs travelling with family: each one needs their own account, or gets the discount at the ticket booth.</li>
          <li>At the booth: show your ID to the teller. No app needed.</li>
          <li>At boarding: show the same ID. If it doesn&apos;t match, you pay the difference at the booth.</li>
        </ul>
      </section>
    </div>
  );
}
