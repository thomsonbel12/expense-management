"use client";

import { useEffect } from "react";

export default function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      // a new build id = a new worker script, which drops the previous deploy's cache
      const version = encodeURIComponent(process.env.NEXT_PUBLIC_BUILD_ID ?? "dev");
      navigator.serviceWorker.register(`/sw.js?v=${version}`).catch(() => {});
    }
  }, []);
  return null;
}
