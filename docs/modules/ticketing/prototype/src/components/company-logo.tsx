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
