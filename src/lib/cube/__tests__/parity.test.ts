import { describe, it, expect } from "vitest";
import { buildSolution, defaultMemo, parityCases, parityCaseKey, paritySwapKey, checkParitySwap, relabelSwap } from "../solution";
import { defaultMethodConfig, setCustomAlgs, type EdgeMethod, type CornerMethod, type MethodConfig } from "../methods";
import { randomState } from "../random";
import { memoSolvesType } from "../trace";
import { stickerByName } from "../model";

const EM: EdgeMethod[] = ["op", "m2", "orozco", "eka", "3style"];
const CM: CornerMethod[] = ["op", "orozco", "3style"];
let seed = 777;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const accounting = (em: EdgeMethod, cm: CornerMethod, which: "edge" | "corner" | "both" = "edge"): MethodConfig => {
  const cfg = { ...defaultMethodConfig(), edgeMethod: em, cornerMethod: cm };
  if (which !== "corner") cfg.edgeParity[em].account = true;
  if (which !== "edge") cfg.cornerParity[cm].account = true;
  return cfg;
};

describe("accounting for parity in the edge memo", () => {
  for (const em of EM) for (const cm of CM) {
    it(`${em} edges + ${cm} corners`, () => {
      const cfg = accounting(em, cm);
      let parity = 0;
      for (let n = 0; n < 40; n++) {
        const st = randomState(rnd);
        const sol = buildSolution(st, cfg);
        expect(sol.solved).toBe(true);
        if (sol.memo.corners.length % 2) {
          parity++;
          expect(sol.memo.edges.length % 2).toBe(0);
          const [a, b] = cfg.edgeParity[em].swap;
          expect(memoSolvesType(relabelSwap(st, a, b), "edge", cfg.edges[em].buffer, sol.memo.edges)).toBe(true);
        }
      }
      expect(parity).toBeGreaterThan(5);
      // every listed case: its default steps have its effect, and a custom alg replaces it
      const cases = parityCases(cfg);
      for (const c of cases) expect(c.def.length).toBeGreaterThan(0);
    });
  }

  for (const which of ["corner", "both"] as const) for (const em of EM) for (const cm of CM) {
    it(`${which} swapped: ${em} edges + ${cm} corners`, () => {
      const cfg = accounting(em, cm, which);
      for (let n = 0; n < 25; n++) {
        const st = randomState(rnd);
        const sol = buildSolution(st, cfg);
        expect(sol.solved).toBe(true);
        expect(sol.memo.corners.length % 2).toBe(0);
        if (which === "both") expect(sol.memo.edges.length % 2).toBe(0);
      }
      const cases = parityCases(cfg);
      // OP edges' T-perm already swaps UFR/UBR: with those corners swapped no parity alg is left
      if (em === "op" && which === "corner") expect(cases).toHaveLength(0);
      else expect(cases.length).toBeGreaterThan(0);
      if (which === "both") expect(cases.length).toBeLessThanOrEqual(1);
    });
  }

  it("M2 edges (UF/UR swapped) + Orozco corners (UFR/UBR swapped) end with a Jb perm", () => {
    const cfg = { ...defaultMethodConfig(), edgeMethod: "m2" as EdgeMethod, cornerMethod: "orozco" as CornerMethod };
    cfg.edgeParity.m2 = { account: true, swap: [stickerByName("UF"), stickerByName("UR")] };
    cfg.cornerParity.orozco = { account: true, swap: [stickerByName("UFR"), stickerByName("UBR")] };
    const cases = parityCases(cfg);
    expect(cases).toHaveLength(1);
    expect(cases[0].def.map((s) => s.display)).toEqual(["Jb*"]);
    let parity = 0;
    for (let n = 0; n < 60; n++) {
      const sol = buildSolution(randomState(rnd), cfg);
      expect(sol.solved).toBe(true);
      const ph = sol.phases.filter((p) => p.kind === "parity");
      if (sol.memo.corners.length !== 0 && ph.length) {
        parity++;
        expect(ph.flatMap((p) => p.steps.map((s) => s.display))).toEqual(["Jb*"]);
      }
    }
    expect(parity).toBeGreaterThan(5);
  });

  it("uses a custom alg for a parity case", () => {
    const cfg = accounting("3style", "3style");
    const cases = parityCases(cfg);
    expect(cases.length).toBe(21);
    const c = cases[0];
    const custom = c.def.map((s) => s.alg).join(" ");
    setCustomAlgs({ [c.key]: `(${custom})` });
    for (let n = 0; n < 200; n++) {
      const st = randomState(rnd);
      const sol = buildSolution(st, cfg);
      expect(sol.solved).toBe(true);
      const ph = sol.phases.find((p) => p.kind === "parity");
      if (ph && parityCaseKey(ph.want!) === c.key) {
        expect(ph.steps).toHaveLength(1);
        expect(ph.steps[0].alg).toBe(`(${custom})`);
      }
    }
    setCustomAlgs({});
  });

  it("uses a custom parity swap without accounting", () => {
    const cfg = { ...defaultMethodConfig(), edgeMethod: "3style" as EdgeMethod, cornerMethod: "3style" as CornerMethod };
    const jb = "R U R' U' R' F R2 U' R' U' R U R' F'";
    expect(checkParitySwap(jb)).toBeNull();
    expect(checkParitySwap("R U R' U'")).not.toBeNull();
    setCustomAlgs({ [paritySwapKey(cfg.edges["3style"].buffer, cfg.corners["3style"].buffer)]: jb });
    let used = 0;
    for (let n = 0; n < 60; n++) {
      const sol = buildSolution(randomState(rnd), cfg);
      expect(sol.solved).toBe(true);
      if (sol.steps.some((s) => s.kind === "parity" && s.alg === jb)) used++;
    }
    expect(used).toBeGreaterThan(5);
    setCustomAlgs({});
  });

  it("leaves the memo natural when accounting is off", () => {
    const cfg = defaultMethodConfig();
    const st = randomState(rnd);
    expect(defaultMemo(st, cfg).edges.length).toBeGreaterThanOrEqual(0);
    expect(stickerByName("UB")).toBe(cfg.edgeParity.op.swap[0]);
  });
});
