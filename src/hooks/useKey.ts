"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/** Global key handler (keydown by default) that ignores typing in form fields. */
export function useKey(handler: (e: KeyboardEvent) => void, enabled = true, type: "keydown" | "keyup" = "keydown") {
  const ref = useRef(handler);
  useLayoutEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!enabled) return;
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      ref.current(e);
    };
    window.addEventListener(type, on);
    return () => window.removeEventListener(type, on);
  }, [enabled, type]);
}
