"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultMethodConfig, setCustomAlgs, type MethodConfig } from "./cube/methods";
import { speffz, type LetterScheme } from "./cube/model";
import { setUserNamedAlgs } from "./cube/moves";
import type { ScrambleStats } from "./cube/trace";

export type ScrambleType = "full" | "edges" | "corners";
export type CubeView = "3d" | "net" | "both";
export type Penalty = "ok" | "+2" | "dnf";

export interface Settings {
  methods: MethodConfig;
  scheme: LetterScheme;
  scramble: {
    type: ScrambleType;
    wca: boolean;
    easy: { enabled: boolean; noParity: boolean; noFlipsTwists: boolean; maxOneBreak: boolean };
  };
  cube: {
    view: CubeView;
    letters: boolean; // letters on the cube in practice / drill
    speed: number; // turns per second for normal animation
    previewSpeed: number; // turns per second for hover previews
    hoverDelay: number; // ms before a hover preview starts
    autoRotate: boolean;
  };
  practice: { stepBy: "target" | "pair"; animate: boolean; hoverPreview: boolean };
  memorize: { lettersCube: boolean; lettersNet: boolean; showCube: boolean; view: CubeView };
  solve: { holdMs: number; hideScramble: boolean };
  /** hide the running time in Memorize, Drill and Solve (shown again once you stop) */
  timer: { hide: boolean };
}

export interface SolveRecord {
  id: string;
  date: number;
  session: string;
  scramble: string;
  rotation: string;
  memoMs: number;
  execMs: number;
  penalty: Penalty;
  dnfCause?: string;
  stats?: ScrambleStats;
  methods: string; // e.g. "op/op"
}

export interface MemoRecord {
  date: number;
  ms: number;
  correct: boolean;
  attempts: number;
}

export interface SessionInfo {
  id: string;
  name: string;
}

interface Data {
  solves: SolveRecord[];
  sessions: SessionInfo[];
  currentSession: string;
  memoHistory: MemoRecord[];
  learned: Record<string, true>;
  customAlgs: Record<string, string>;
  /** the user's own named algs, e.g. { "Sune*": "R U R' U R U2 R'" } */
  namedAlgs: Record<string, string>;
  drillTimes: Record<string, number[]>; // pair key -> recent times (ms)
}

export interface AppState extends Data {
  settings: Settings;
  set: (fn: (s: AppState) => Partial<AppState>) => void;
  updateSettings: (fn: (s: Settings) => void) => void;
  addSolve: (r: Omit<SolveRecord, "id" | "date" | "session">) => void;
  patchSolve: (id: string, p: Partial<SolveRecord>) => void;
  deleteSolve: (id: string) => void;
  newSession: (name: string) => void;
  renameSession: (id: string, name: string) => void;
  deleteSession: (id: string) => void;
  setCustomAlg: (key: string, alg: string | null) => void;
  setNamedAlg: (name: string, alg: string | null) => void;
  toggleLearned: (key: string) => void;
  addDrillTime: (key: string, ms: number) => void;
  addMemo: (r: MemoRecord) => void;
  resetAll: () => void;
}

export function defaultSettings(): Settings {
  return {
    methods: defaultMethodConfig(),
    scheme: speffz(),
    scramble: { type: "full", wca: true, easy: { enabled: false, noParity: true, noFlipsTwists: true, maxOneBreak: false } },
    cube: { view: "3d", letters: false, speed: 6, previewSpeed: 2.5, hoverDelay: 250, autoRotate: true },
    practice: { stepBy: "target", animate: true, hoverPreview: true },
    memorize: { lettersCube: false, lettersNet: false, showCube: true, view: "3d" },
    solve: { holdMs: 300, hideScramble: true },
    timer: { hide: false },
  };
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function defaultData(): Data {
  return {
    solves: [],
    sessions: [{ id: "main", name: "Session 1" }],
    currentSession: "main",
    memoHistory: [],
    learned: {},
    customAlgs: {},
    namedAlgs: {},
    drillTimes: {},
  };
}

/** deep-merge persisted settings onto defaults so new settings get defaults */
function mergeDeep<T>(base: T, over: unknown): T {
  if (over === undefined || over === null) return base;
  if (typeof base !== "object" || base === null || Array.isArray(base)) return over as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    out[k] = k in out ? mergeDeep(out[k], v) : v;
  }
  return out as T;
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...defaultData(),
      settings: defaultSettings(),
      set: (fn) => set((s) => fn(s)),
      updateSettings: (fn) =>
        set((s) => {
          const next = structuredClone(s.settings);
          fn(next);
          return { settings: next };
        }),
      addSolve: (r) => set((s) => ({ solves: [...s.solves, { ...r, id: uid(), date: Date.now(), session: s.currentSession }] })),
      patchSolve: (id, p) => set((s) => ({ solves: s.solves.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      deleteSolve: (id) => set((s) => ({ solves: s.solves.filter((x) => x.id !== id) })),
      newSession: (name) => {
        const id = uid();
        set((s) => ({ sessions: [...s.sessions, { id, name }], currentSession: id }));
      },
      renameSession: (id, name) => set((s) => ({ sessions: s.sessions.map((x) => (x.id === id ? { ...x, name } : x)) })),
      deleteSession: (id) =>
        set((s) => {
          let sessions = s.sessions.filter((x) => x.id !== id);
          if (!sessions.length) sessions = [{ id: uid(), name: "Session 1" }];
          return {
            sessions,
            solves: s.solves.filter((x) => x.session !== id),
            currentSession: s.currentSession === id ? sessions[0].id : s.currentSession,
          };
        }),
      setCustomAlg: (key, alg) => {
        const customAlgs = { ...get().customAlgs };
        if (alg) customAlgs[key] = alg;
        else delete customAlgs[key];
        setCustomAlgs(customAlgs);
        set({ customAlgs });
      },
      setNamedAlg: (name, alg) => {
        const namedAlgs = { ...get().namedAlgs };
        if (alg) namedAlgs[name] = alg;
        else delete namedAlgs[name];
        setUserNamedAlgs(namedAlgs);
        setCustomAlgs(get().customAlgs); // custom algs may use the name: recompute
        set({ namedAlgs });
      },
      toggleLearned: (key) =>
        set((s) => {
          const learned = { ...s.learned };
          if (learned[key]) delete learned[key];
          else learned[key] = true;
          return { learned };
        }),
      addDrillTime: (key, ms) =>
        set((s) => ({ drillTimes: { ...s.drillTimes, [key]: [...(s.drillTimes[key] ?? []), ms].slice(-5) } })),
      addMemo: (r) => set((s) => ({ memoHistory: [...s.memoHistory, r].slice(-500) })),
      resetAll: () => {
        setUserNamedAlgs({});
        setCustomAlgs({});
        set({ ...defaultData(), settings: defaultSettings() });
      },
    }),
    {
      name: "rb-blindfold",
      version: 1,
      partialize: (s) => ({
        settings: s.settings,
        solves: s.solves,
        sessions: s.sessions,
        currentSession: s.currentSession,
        memoHistory: s.memoHistory,
        learned: s.learned,
        customAlgs: s.customAlgs,
        namedAlgs: s.namedAlgs,
        drillTimes: s.drillTimes,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        const merged = { ...current, ...p, settings: mergeDeep(defaultSettings(), p.settings) };
        setUserNamedAlgs(merged.namedAlgs ?? {});
        setCustomAlgs(merged.customAlgs ?? {});
        return merged;
      },
    },
  ),
);

/** Effective time of a solve in ms (Infinity for DNF). */
export const solveTime = (s: SolveRecord) => (s.penalty === "dnf" ? Infinity : s.memoMs + s.execMs + (s.penalty === "+2" ? 2000 : 0));
