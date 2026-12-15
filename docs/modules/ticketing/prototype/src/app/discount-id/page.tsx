"use client";

import Link from "next/link";
import { useState } from "react";
import { dateTimeManila, todayManila } from "@/lib/format";
import { applyDiscountId, myDiscountId, useDb } from "@/lib/store";
import type { DiscountType } from "@/lib/types";
import { PageTitle } from "@/components/page-title";
import { PassengerIcon, PASSENGER_TONE } from "@/components/icons";

// Discount ID (entry 117). The passenger sends a photo of their ID once. PITX checks it, and
// only then can they book their own seat at the discounted fare online. Companions pay the
// regular fare. The booth still gives the discount on showing the ID.

const TYPES: { type: DiscountType; label: string; id: string; law: string; validity: string }[] = [
  { type: "Student", label: "Student", id: "School ID", law: "RA 11314", validity: "Valid until the end of the school year on your ID or registration form" },
  { type: "Senior", label: "Senior citizen", id: "Senior citizen or OSCA ID", law: "RA 9994", validity: "Lifetime IDs: put a date 5 years ahead" },
  { type: "PWD", label: "PWD", id: "PWD ID", law: "RA 10754", validity: "The validity date printed on the PWD ID" },
];

/** Shrinks the photo to a small JPEG, enough for PITX to read the ID. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the photo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file isn't a photo."));
      img.onload = () => {
        const scale = Math.min(1, 720 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const STATUS_TONE = {
  Pending: "bg-amber-50 text-amber-900 border-amber-200",
  Verified: "bg-emerald-50 text-emerald-900 border-emerald-200",
  Rejected: "bg-red-50 text-red-900 border-red-200",
};

export default function DiscountIdPage() {
  const db = useDb();
  const today = todayManila();
  const current = myDiscountId(db);
  const expired = current?.status === "Verified" && current.expiry < today;
  const [editing, setEditing] = useState(false);
  const [type, setType] = useState<DiscountType>(current?.fareType ?? "Student");
  const [fullName, setFullName] = useState(current?.fullName ?? db.session?.name ?? "");
  const [idNo, setIdNo] = useState("");
  const [expiry, setExpiry] = useState("");
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const info = TYPES.find((t) => t.type === type)!;
  const showForm = !current || editing || current.status === "Rejected" || expired;

  async function pickPhoto(file?: File) {
    if (!file) return;
    try {
      setPhoto(await shrink(file));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = applyDiscountId({ fareType: type, fullName, idNo, expiry, photo }, today);
    if (problem) return setError(problem);
    setError(null);
    setEditing(false);
    setSent(true);
    setIdNo("");
    setPhoto("");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageTitle sub="Students, senior citizens and PWDs: send your ID once. After PITX checks it, you can book your own seat at the discounted fare online.">
        Discount ID
      </PageTitle>

      {current && (
        <section className={`rounded-xl border p-4 ${STATUS_TONE[expired ? "Rejected" : current.status]}`} role="status">
          <p className="text-lg font-bold">
            {expired ? "Expired" : current.status === "Pending" ? "Waiting for PITX to check" : current.status}
            {" · "}
            {TYPES.find((t) => t.type === current.fareType)?.label}
          </p>
          <p className="text-sm">
            {current.fullName} · ID ending {current.idLast4} · valid until {current.expiry}
          </p>
          {current.status === "Pending" && <p className="mt-1 text-sm">Sent {dateTimeManila(current.submittedAt)}. PITX checks IDs within 24 hours. Until then, book at the regular fare or get the discount at the booth.</p>}
          {current.status === "Verified" && !expired && (
            <p className="mt-1 text-sm">
              You can now pick the {current.fareType} fare for yourself on <Link href="/book" className="font-semibold underline">Book a Trip</Link>. Bring this ID: it&apos;s checked at boarding.
            </p>
          )}
          {expired && <p className="mt-1 text-sm">Your ID has passed its valid-until date. Send your new ID to keep the online discount.</p>}
          {current.status === "Rejected" && <p className="mt-1 text-sm">Reason: {current.note}. Fix it and send again below.</p>}
          {current.status === "Verified" && !expired && !editing && (
            <button type="button" onClick={() => setEditing(true)} className="mt-2 rounded-lg border border-current px-3 py-1 text-sm font-semibold">
              Send a new ID
            </button>
          )}
        </section>
      )}
      {sent && !showForm && <p className="rounded-lg bg-brand-tint px-3 py-2 text-sm text-brand">Sent. We&apos;ll show the result here.</p>}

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
              {info.id} ({info.law})
            </p>
          </div>
          <div className="space-y-1">
          <label>
            Full name, as on the ID <span className="text-red-600">*</span>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
          </label>
          <p className="text-xs normal-case text-slate-500">Your discounted tickets carry this name. Only you get the discount, not your companions.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
            <label>
              {info.id} no. <span className="text-red-600">*</span>
              <input value={idNo} onChange={(e) => setIdNo(e.target.value)} autoComplete="off" />
            </label>
            <p className="text-xs normal-case text-slate-500">We keep only the last 4 characters.</p>
            </div>
            <div className="space-y-1">
            <label>
              Valid until <span className="text-red-600">*</span>
              <input type="date" min={today} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </label>
            <p className="text-xs normal-case text-slate-500">{info.validity}.</p>
            </div>
          </div>
          <label>
            Photo of the front of the ID <span className="text-red-600">*</span>
            <input type="file" accept="image/*" capture="environment" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo} alt="Your ID photo" className="max-h-48 rounded-lg border border-slate-200" />}
          <p className="text-xs text-slate-500">
            PITX uses the photo only to check your discount, then deletes it (Data Privacy Act). We keep the ID type, last 4 characters and valid-until date.
          </p>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-white">Send for checking</button>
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
          <li>Online: one discounted seat per booking, for you only. Companions pay the regular fare.</li>
          <li>Seniors and PWDs travelling with family: each one needs their own account, or gets the discount at the ticket booth.</li>
          <li>At the booth: show your ID to the teller. No app needed.</li>
          <li>At boarding: show the same ID. If it doesn&apos;t match, you pay the difference at the booth.</li>
        </ul>
      </section>
    </div>
  );
}
