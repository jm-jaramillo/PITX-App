"use client";

/**
 * How many seats to sell on a trip (entry 115). Seats are not picked: the trip sells by count,
 * as a 36-seater until the bus plate is set, and more seats open if a bigger bus is set.
 */
export function PassengerCount({
  count,
  open,
  capacity,
  busSet,
  onChange,
  touch,
}: {
  count: number;
  /** Seats still open for this buyer, counting the ones they already hold. */
  open: number;
  capacity: number;
  busSet: boolean;
  onChange: (count: number) => void;
  touch?: boolean;
}) {
  const max = Math.min(open, 20);
  const size = touch ? "h-14 w-14 text-3xl" : "h-10 w-10 text-2xl";
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="One passenger less"
          disabled={count <= 0}
          onClick={() => onChange(count - 1)}
          className={`${size} rounded-lg border-2 border-slate-300 bg-white font-bold leading-none text-slate-800 hover:border-brand disabled:opacity-40`}
        >
          −
        </button>
        <output aria-live="polite" className="min-w-[3ch] text-center text-4xl font-bold tabular-nums">
          {count}
        </output>
        <button
          type="button"
          aria-label="One passenger more"
          disabled={count >= max}
          onClick={() => onChange(count + 1)}
          className={`${size} rounded-lg border-2 border-brand bg-brand font-bold leading-none text-white disabled:opacity-40`}
        >
          +
        </button>
        <span className="text-sm text-slate-600">
          passenger{count === 1 ? "" : "s"}
          <span className="block text-xs text-slate-500">
            {open} of {capacity} seats open
          </span>
        </span>
      </div>
      <p className="text-xs text-slate-500">
        Free seating, no seat numbers.{" "}
        {busSet ? "Seats match the assigned bus." : `Bus to follow: sold as a ${capacity}-seater until the plate is set.`}
      </p>
    </div>
  );
}
