"use client";
import { useEffect } from "react";

/** The browser's Back button can bring back a frozen page, e.g. the chat of a user who has logged out. Load it again instead. */
export function FreshOnBack() {
  useEffect(() => {
    const reload = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", reload);
    return () => window.removeEventListener("pageshow", reload);
  }, []);
  return null;
}
