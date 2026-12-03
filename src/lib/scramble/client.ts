"use client";

import { create } from "zustand";
import { useEffect } from "react";
import { scrambleStats, type ScrambleStats } from "../cube/trace";
import { useApp, type Settings } from "../store";
import type { GeneratedScramble, ScrambleOptions } from "./generate";

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (r: GeneratedScramble) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: GeneratedScramble; error?: string }>) => {
      const p = pending.get(ev.data.id);
      if (!p) return;
      pending.delete(ev.data.id);
      if (ev.data.ok) p.resolve(ev.data.result!);
      else p.reject(new Error(ev.data.error));
    };
    worker.onerror = () => {
      for (const p of pending.values()) p.reject(new Error("Scramble worker failed"));
      pending.clear();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

async function generateMainThread(opts: ScrambleOptions): Promise<GeneratedScramble> {
  const [{ default: Cube }, gen] = await Promise.all([import("cubejs"), import("./generate")]);
  Cube.initSolver();
  return gen.buildScramble(gen.pickState(opts), opts, (f) => Cube.fromString(f).solve());
}

export function generateScramble(opts: ScrambleOptions): Promise<GeneratedScramble> {
  const w = getWorker();
  if (!w) return generateMainThread(opts);
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, opts });
  }).catch(() => generateMainThread(opts)) as Promise<GeneratedScramble>;
}

export function scrambleOptions(s: Settings): ScrambleOptions {
  const m = s.methods;
  return {
    type: s.scramble.type,
    wca: s.scramble.wca,
    easy: s.scramble.easy,
    edgeBuffer: m.edges[m.edgeMethod].buffer,
    cornerBuffer: m.corners[m.cornerMethod].buffer,
  };
}
const optsKey = (o: ScrambleOptions) => JSON.stringify(o);

export type Mode = "practice" | "memorize" | "solve";
export interface CurrentScramble extends GeneratedScramble {
  stats: ScrambleStats;
  key: string; // unique per scramble
  optsKey: string;
}

interface ScrambleStore {
  current: Partial<Record<Mode, CurrentScramble>>;
  loading: Partial<Record<Mode, boolean>>;
  error: string | null;
}
const useScrambleStore = create<ScrambleStore>(() => ({ current: {}, loading: {}, error: null }));

// one prefetched scramble per options key
const prefetched = new Map<string, Promise<GeneratedScramble>>();
function take(opts: ScrambleOptions): Promise<GeneratedScramble> {
  const k = optsKey(opts);
  const p = prefetched.get(k) ?? generateScramble(opts);
  prefetched.delete(k);
  // prefetch the next one
  prefetched.clear();
  prefetched.set(k, generateScramble(opts));
  return p;
}

let counter = 0;
export async function nextScramble(mode: Mode) {
  const opts = scrambleOptions(useApp.getState().settings);
  useScrambleStore.setState((s) => ({ loading: { ...s.loading, [mode]: true } }));
  try {
    const r = await take(opts);
    const stats = scrambleStats(r.state, opts.edgeBuffer, opts.cornerBuffer);
    useScrambleStore.setState((s) => ({
      current: { ...s.current, [mode]: { ...r, stats, key: `${mode}-${++counter}`, optsKey: optsKey(opts) } },
      loading: { ...s.loading, [mode]: false },
      error: null,
    }));
  } catch (e) {
    useScrambleStore.setState((s) => ({ loading: { ...s.loading, [mode]: false }, error: (e as Error).message }));
  }
}

/** Current scramble for a mode; generates one on first use and when scramble settings change. */
export function useScramble(mode: Mode) {
  const cur = useScrambleStore((s) => s.current[mode]);
  const loading = useScrambleStore((s) => !!s.loading[mode]);
  const error = useScrambleStore((s) => s.error);
  const settings = useApp((s) => s.settings);
  const key = optsKey(scrambleOptions(settings));
  useEffect(() => {
    // generate on first use, and again when scramble-relevant settings change
    const c = useScrambleStore.getState().current[mode];
    if (!c || c.optsKey !== key) void nextScramble(mode);
  }, [mode, key]);
  return { scramble: cur, loading, error, next: () => nextScramble(mode) };
}
