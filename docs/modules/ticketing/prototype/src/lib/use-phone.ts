"use client";

import { useEffect, useState } from "react";

/** Phone width (entry 122): under Tailwind's sm breakpoint, 640px. Tablet and desktop stay as they were. */
export const PHONE_QUERY = "(max-width: 639px)";

export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return phone;
}
