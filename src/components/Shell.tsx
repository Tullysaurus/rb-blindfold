"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { Icons, Kbd } from "./ui";

const TABS: [string, string, () => React.JSX.Element][] = [
  ["/solve", "Solve", Icons.Timer],
  ["/memorize", "Memorize", Icons.Brain],
  ["/", "Practice", Icons.Cube],
  ["/drill", "Drill", Icons.Target],
  ["/algorithms", "Algorithms", Icons.Book],
];

const DrawerCtx = createContext<{ open: boolean; setOpen: (v: boolean) => void }>({ open: false, setOpen: () => {} });
const ShortcutsCtx = createContext<(v: boolean) => void>(() => {});

export function App({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(false);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select")) return;
      if (e.key === "?") setHelp((v) => !v);
      if (e.key === "Escape") setHelp(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <DrawerCtx value={{ open, setOpen }}>
      <ShortcutsCtx value={setHelp}>
        <div className="app">
          <header className="header">
            <Link href="/" className="brand">
              <Icons.Cube />
              blindfold
            </Link>
            <nav className="nav" aria-label="Modes">
              {TABS.map(([href, t]) => (
                <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
                  {t}
                </Link>
              ))}
            </nav>
            <div className="header-actions">
              <button type="button" className="icon-btn mono hide-mobile" aria-label="Keyboard shortcuts" onClick={() => setHelp(true)} style={{ fontWeight: 700, fontSize: 15 }}>
                ?
              </button>
              <Link href="/settings" className="icon-btn" aria-label="Settings" aria-current={path === "/settings" ? "page" : undefined}>
                <Icons.Gear />
              </Link>
            </div>
          </header>
          {children}
          <nav className="mobile-nav" aria-label="Modes">
            {TABS.map(([href, t, Ico]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
                <Ico />
                {t === "Algorithms" ? "Algs" : t}
              </Link>
            ))}
          </nav>
          {help && <ShortcutsModal onClose={() => setHelp(false)} />}
        </div>
      </ShortcutsCtx>
    </DrawerCtx>
  );
}

function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const rows: [string, string, string][] = [
    ["Practice", "Enter / Space", "Next target or pair"],
    ["Practice", "⇧ Enter", "Previous target or pair"],
    ["Practice", "→ / ←", "Next / previous single move"],
    ["Practice", "Esc", "Back to scrambled"],
    ["Practice / Memorize / Solve", "N", "New scramble"],
    ["Memorize", "Space", "Start the memo timer, then done memorizing"],
    ["Memorize", "Enter", "Check your answer"],
    ["Solve", "Space", "Start memo, then start solving, then stop"],
    ["Solve", "1 / 2 / 3", "Last solve: OK / +2 / DNF"],
    ["Drill", "Space", "Start the timer, then stop it and show the next case"],
    ["Drill", "A", "Show the alg"],
    ["Anywhere", "?", "This list"],
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2 style={{ margin: 0, fontSize: 18 }}>Keyboard shortcuts</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icons.X />
          </button>
        </div>
        <table className="table">
          <tbody>
            {rows.map(([m, k, d]) => (
              <tr key={m + k} style={{ cursor: "default" }}>
                <td style={{ fontFamily: "inherit", color: "var(--muted)" }}>{m}</td>
                <td>
                  <Kbd>{k}</Kbd>
                </td>
                <td style={{ fontFamily: "inherit", whiteSpace: "normal" }}>{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Page body: sidebar (drawer on mobile) + main column. */
export function PageLayout({ sidebar, top, children }: { sidebar?: ReactNode; top?: ReactNode; children: ReactNode }) {
  const { open, setOpen } = use(DrawerCtx);
  return (
    <>
      {top}
      <div className="layout">
        {sidebar && (
          <>
            <div className={"drawer-backdrop" + (open ? " open" : "")} onClick={() => setOpen(false)} />
            <aside className={"sidebar" + (open ? " open" : "")} aria-label="Controls">
              {sidebar}
            </aside>
          </>
        )}
        <main className="main">
          {sidebar && (
            <button type="button" className="btn small sidebar-toggle" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>
              <Icons.Menu /> Options
            </button>
          )}
          {children}
        </main>
      </div>
    </>
  );
}

export const useShortcuts = () => use(ShortcutsCtx);
