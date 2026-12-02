"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { asset } from "@/lib/paths";
import type { Company } from "@/lib/types";

/** The operator's logo (Trip Scheduling's, entry 50), or its code when there is none or it won't load. */
export function CompanyLogo({ company, className = "" }: { company: Company | undefined; className?: string }) {
  const [failed, setFailed] = useState("");
  if (!company) return null;
  if (!company.logo || failed === company.logo) return <span className={className}>{company.code}</span>;
  const logo = company.logo;
  return <img src={asset(logo)} alt={company.name} className={`object-contain ${className}`} onError={() => setFailed(logo)} />;
}

// Stand-in logo tile colours (entry 63): picked from the company code, so a company keeps its
// colour everywhere. Dark enough for white text.
const TILE = ["#1e3a8a", "#065f46", "#7c2d12", "#581c87", "#9f1239", "#155e75", "#3f3f46", "#854d0e"];

/**
 * The operator's logo in a square white tile, or (no logo yet in Trip Scheduling) a coloured tile
 * with the code, so every bus company has a logo mark on screen.
 */
export function CompanyMark({ company, size = 40 }: { company: Company | undefined; size?: number }) {
  const [failed, setFailed] = useState("");
  if (!company) return null;
  const box = { width: size, height: size };
  if (company.logo && failed !== company.logo) {
    const logo = company.logo;
    return (
      <span className="grid shrink-0 place-items-center overflow-hidden rounded-md border border-slate-200 bg-white p-0.5" style={box}>
        <img src={asset(logo)} alt={company.name} className="max-h-full max-w-full object-contain" onError={() => setFailed(logo)} />
      </span>
    );
  }
  const code = company.code.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const colour = TILE[[...code].reduce((n, ch) => n + ch.charCodeAt(0), 0) % TILE.length];
  const text = code.slice(0, 4);
  return (
    <span
      className="grid shrink-0 place-items-center rounded-md font-black tracking-tight text-white"
      style={{ ...box, background: colour, fontSize: Math.round(size / (text.length > 3 ? 3.6 : 2.9)) }}
      title={company.name}
      aria-hidden
    >
      {text}
    </span>
  );
}
