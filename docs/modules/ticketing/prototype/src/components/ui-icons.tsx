// Small line icons (entry 69): KPI tiles and the bus seat maps. 24x24, stroke in the text colour.

const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
type P = { className?: string };

export const WheelIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2" />
    <path d="M12 3v7M4.5 15l5.5-2M19.5 15 14 13" />
  </svg>
);
export const DoorIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" />
    <path d="M3 21h18" />
    <circle cx="14.5" cy="12.5" r="0.9" fill="currentColor" />
  </svg>
);
export const TicketIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3z" />
    <path d="M14 6v12" strokeDasharray="2 2" />
  </svg>
);
export const GlobeIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);
export const BoardedIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <circle cx="9" cy="7" r="3" />
    <path d="M3 20v-1a6 6 0 0 1 12 0v1" />
    <path d="m16 11 2 2 4-4" />
  </svg>
);
export const RefundIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
  </svg>
);
export const PesoIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M8 20V4h5a4 4 0 0 1 0 8H8" />
    <path d="M5 8h13M5 11h13" />
  </svg>
);
export const SeatIcon = ({ className = "h-5 w-5" }: P) => (
  <svg {...base} className={className} aria-hidden>
    <path d="M7 4v9a2 2 0 0 0 2 2h7" />
    <path d="M7 13h9a2 2 0 0 1 2 2v3" />
    <path d="M9 15v5M16 15v5" />
  </svg>
);
