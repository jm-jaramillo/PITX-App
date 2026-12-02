"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { NAV } from "@/lib/roles";

/** The demo-data notice from the shell, shown under each page title. */
export const DemoNotice = createContext<string>("");

/**
 * A page's title block, built like Trip Scheduling and TOS pages after
 * tidyPageHead() (docs/shared/platform.js): .page-head with the (hidden) eyebrow,
 * the h1 with a "?" that shows or hides the one-line description, and a small
 * "Demo data" tag whose details show on hover.
 */
export function PageTitle({
  children,
  sub,
  when,
  aside,
  className = "",
}: {
  children: ReactNode;
  sub?: ReactNode;
  /** The report date or month in words, printed beside the title (entry 65). */
  when?: string;
  /** Controls on the right of the title, e.g. the period picker. */
  aside?: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const notice = useContext(DemoNotice);
  const [help, setHelp] = useState(false);
  const path = pathname.replace(/\/$/, "") || "/";
  const section = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)))?.label;
  // The title sticks under the top bar (entry 52): keep --topbar-h at the bar's height.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".topbar");
    if (!bar) return;
    const set = () => document.documentElement.style.setProperty("--topbar-h", `${bar.offsetHeight}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);
  return (
    <div className={`page-sticky ${className}`}>
      <div className="page-head flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="eyebrow">Ticketing &amp; Boarding{section ? ` · ${section}` : ""}</p>
          <h1>
            {children}
            {sub && (
              <>
                {" "}
                <button type="button" className="help-dot" aria-label="About this page" onClick={() => setHelp((h) => !h)}>
                  ?
                </button>
              </>
            )}
            {/* Demo-data note (entry 41): a small tag with the details on hover, not a banner.
                To go when the demo data does. */}
            {notice && (
              <>
                {" "}
                <span
                  className="no-print cursor-help rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 align-middle text-xs font-semibold text-amber-800"
                  title={notice}
                  tabIndex={0}
                  aria-label={`Demo data: ${notice}`}
                >
                  Demo data
                </span>
              </>
            )}
          </h1>
          {when && <p className="mt-0.5 text-sm font-semibold text-slate-600">{when}</p>}
          {sub && <p className={`subtle page-help${help ? "" : " hidden"}`}>{sub}</p>}
        </div>
        {aside}
      </div>
    </div>
  );
}
