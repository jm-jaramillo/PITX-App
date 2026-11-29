import type { FareType } from "@/lib/types";

// Small line icons for the passenger screens (entry 50). Drawn here: no icon library.
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function PassengerIcon({ type, className = "h-5 w-5" }: { type: FareType; className?: string }) {
  switch (type) {
    case "Student":
      return (
        <svg {...base} className={className}>
          <path d="M2 9.5 12 5l10 4.5L12 14z" />
          <path d="M6 11.5v4.2c0 1.5 2.7 2.8 6 2.8s6-1.3 6-2.8v-4.2" />
          <path d="M22 9.5v5" />
        </svg>
      );
    case "Senior":
      return (
        <svg {...base} className={className}>
          <circle cx="10" cy="4" r="2" />
          <path d="M10 7.5v6l-3 7.5" />
          <path d="M10 13.5l3 7.5" />
          <path d="M10 9.5l4.5 2" />
          <path d="M15.5 11.5V21" />
        </svg>
      );
    case "PWD":
      return (
        <svg {...base} className={className}>
          <circle cx="10" cy="4" r="2" />
          <path d="M10 7.5v5.5h5.5l2.5 6" />
          <path d="M10 10h4.5" />
          <path d="M7.5 11.2a5 5 0 1 0 7.3 5.8" />
        </svg>
      );
    default:
      return (
        <svg {...base} className={className}>
          <circle cx="12" cy="6" r="3" />
          <path d="M5.5 21v-2.5A5.5 5.5 0 0 1 11 13h2a5.5 5.5 0 0 1 5.5 5.5V21" />
        </svg>
      );
  }
}

/** Tint per passenger type: icon circle and selected tile. */
export const PASSENGER_TONE: Record<FareType, { icon: string; tile: string }> = {
  Adult: { icon: "bg-blue-100 text-blue-800", tile: "border-blue-200 bg-blue-50/60" },
  Student: { icon: "bg-amber-100 text-amber-800", tile: "border-amber-200 bg-amber-50/60" },
  Senior: { icon: "bg-teal-100 text-teal-800", tile: "border-teal-200 bg-teal-50/60" },
  PWD: { icon: "bg-violet-100 text-violet-800", tile: "border-violet-200 bg-violet-50/60" },
};

export function PinIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

export function BusIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <rect x="4" y="3" width="16" height="15" rx="3" />
      <path d="M4 11h16" />
      <path d="M8 18v2.5M16 18v2.5" />
      <circle cx="8" cy="14.5" r="1" />
      <circle cx="16" cy="14.5" r="1" />
    </svg>
  );
}

export function CalendarIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}
