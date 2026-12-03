"use client";

import { Suspense, use, type ReactNode } from "react";
import { browser } from "react-dom";

function Gate({ children }: { children: ReactNode }) {
  use(browser("Settings and solves are stored in this browser's localStorage."));
  return children;
}

/** Renders its children only in the browser (they read localStorage and use randomness). */
export default function BrowserOnly({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="empty" style={{ flex: 1 }}>Loading…</div>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
