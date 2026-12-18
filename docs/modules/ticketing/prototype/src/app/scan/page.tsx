"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PageTitle } from "@/components/page-title";
import { todayManila } from "@/lib/format";
import { routeName } from "@/lib/reports";
import { getDb, validateTicket, type ValidationResult } from "@/lib/store";

// Scan Boarding Pass (entry 108), for PITX at the gate: open this page on a phone, point the
// back camera at the boarding pass QR, and a valid ticket is marked boarded at once. The QR
// holds the ticket no. Uses the phone's own barcode reader where it has one (Chrome on
// Android), else jsQR. Typing the ticket no. works too, for a torn or dim pass.

type Scan = { at: number; code: string; result: ValidationResult; trip?: string };

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => Detector;
  }
}

export default function ScanPage() {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const lastCode = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [scans, setScans] = useState<Scan[]>([]);
  const latest = scans[0];

  function check(code: string) {
    const text = code.trim();
    if (!text) return;
    // The same QR held in front of the camera reads many times a second: take it once.
    const now = Date.now();
    if (text === lastCode.current.code && now - lastCode.current.at < 4000) return;
    lastCode.current = { code: text, at: now };
    const result = validateTicket(text, todayManila());
    const db = getDb();
    const trip = result.ticket ? db.trips.find((t) => t.id === result.ticket!.tripId) : undefined;
    const where = trip ? `${trip.time.slice(0, 5)} ${routeName(db.routes.find((r) => r.id === trip.routeId)?.description ?? "")}` : undefined;
    setScans((list) => [{ at: now, code: text, result, trip: where }, ...list].slice(0, 20));
    navigator.vibrate?.(result.ok ? 120 : [80, 60, 80]);
  }

  async function start() {
    setProblem(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setProblem("This browser can't open the camera. Use Chrome or Safari, on the site (https), or type the ticket no. below.");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play();
      }
      setOn(true);
    } catch {
      setProblem("Camera blocked. Allow the camera for this site in the browser settings, or type the ticket no. below.");
    }
  }

  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  }

  // Read frames while the camera is on.
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
    const tick = async () => {
      if (!alive) return;
      const v = video.current;
      const c = canvas.current;
      if (v && c && v.readyState >= 2 && v.videoWidth) {
        try {
          let code: string | undefined;
          if (detector) {
            code = (await detector.detect(v))[0]?.rawValue;
          } else {
            const w = 480;
            const h = Math.round((v.videoHeight / v.videoWidth) * w);
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d", { willReadFrequently: true });
            ctx?.drawImage(v, 0, 0, w, h);
            const img = ctx?.getImageData(0, 0, w, h);
            code = img ? jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data : undefined;
          }
          if (code) check(code);
        } catch {
          // A frame that fails to read is skipped.
        }
      }
      setTimeout(tick, 200);
    };
    tick();
    return () => {
      alive = false;
    };
  }, [on]);

  // Turn the camera off when leaving the page.
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  function submit(e: FormEvent) {
    e.preventDefault();
    lastCode.current = { code: "", at: 0 };
    check(typed);
    setTyped("");
  }

  const boarded = scans.filter((s) => s.result.ok).length;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle sub="Point the phone's back camera at the boarding pass QR. A valid ticket is marked boarded at once.">Scan Boarding Pass</PageTitle>

      <div className="relative overflow-hidden rounded-2xl bg-slate-900" style={{ aspectRatio: "3 / 4", maxHeight: "60vh" }}>
        <video ref={video} playsInline muted className={`h-full w-full object-cover ${on ? "" : "hidden"}`} />
        <canvas ref={canvas} className="hidden" />
        {on ? (
          <>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="h-3/5 w-4/5 max-w-72 rounded-2xl border-4 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
            <button type="button" onClick={stop} className="absolute right-3 top-3 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white">
              Stop camera
            </button>
          </>
        ) : (
          <div className="grid h-full place-items-center p-6 text-center">
            <div className="space-y-3">
              <button type="button" onClick={start} className="rounded-xl bg-white px-6 py-4 text-lg font-bold text-slate-900">
                Start camera
              </button>
              <p className="text-sm text-white/70">The phone asks to allow the camera the first time.</p>
            </div>
          </div>
        )}
      </div>

      {problem && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {problem}
        </p>
      )}

      {/* The last result, big enough to read at arm's length. */}
      {latest && (
        <div role="status" aria-live="assertive" className={`rounded-2xl p-5 text-white ${latest.result.ok ? "bg-emerald-600" : "bg-red-600"}`}>
          <p className="text-3xl font-extrabold">{latest.result.ok ? "BOARD ✓" : "STOP ✕"}</p>
          <p className="mt-1 text-lg font-semibold">{latest.result.message}</p>
          {/* What the camera read, and why a pass from another device isn't found (entry 109). */}
          <p className="mt-1 font-mono text-xs text-white/80">Read: {latest.code}</p>
          {!latest.result.ticket && (
            <p className="mt-2 text-sm text-white/90">
              Demo data lives in each browser. A pass made on another phone or PC isn&apos;t on this one. Scan a pass made on this device, or wait for the shared ticket database.
            </p>
          )}
          {latest.result.ticket && (
            <p className="mt-2 text-sm text-white/90">
              {latest.result.ticket.passengerName} · {latest.result.ticket.seatPicked ? "Seat" : "Pax No."} {latest.result.ticket.seatNo}
              {latest.trip ? ` · ${latest.trip}` : ""}
              <br />
              <span className="font-mono">{latest.result.ticket.ticketNo}</span>
            </p>
          )}
        </div>
      )}

      <form onSubmit={submit} className="flex gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <label className="flex-1">
          Or type the ticket no.
          <input value={typed} autoCapitalize="characters" placeholder="e.g. GNSISTB1-000922" onChange={(e) => setTyped(e.target.value)} />
        </label>
        <button className="self-end rounded-lg bg-brand px-4 py-2.5 font-semibold text-white">Check</button>
      </form>

      {scans.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-2 text-sm font-semibold">
            This session: {boarded} boarded · {scans.length - boarded} stopped
          </p>
          <ul className="divide-y divide-slate-100 text-sm">
            {scans.map((s) => (
              <li key={s.at} className="flex items-start gap-2 py-2">
                <span className={`mt-0.5 rounded-full px-2 py-0.5 text-xs font-bold text-white ${s.result.ok ? "bg-emerald-600" : "bg-red-600"}`}>{s.result.ok ? "OK" : "NO"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-xs">{s.code}</span>
                  <span className="block text-xs text-slate-600">{s.result.message}</span>
                </span>
                <span className="text-xs tabular-nums text-slate-400">
                  {new Date(s.at).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-slate-500">
        Use it like an app: open this page on the phone, then use the browser menu&apos;s <b>Add to Home Screen</b>. The camera needs the site (https), not a plain link.
      </p>
    </div>
  );
}
