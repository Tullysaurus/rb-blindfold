import { describe, it, expect } from "vitest";
import { solved, stickerByName, PIECE_OF, TYPE_OF, piecesOf } from "../model";
import { applyAlg, applyPerm } from "../moves";
import { buildSolution } from "../solution";
import { defaultMethodConfig, type EdgeMethod, type CornerMethod } from "../methods";
import { randomState } from "../random";

const EM: EdgeMethod[] = ["op", "m2", "orozco", "eka", "3style"];
const CM: CornerMethod[] = ["op", "orozco", "3style"];
let seed = 12345;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe("solutions solve the cube for every method combination", () => {
  for (const em of EM) for (const cm of CM) {
    it(`${em} edges + ${cm} corners`, () => {
      const cfg = { ...defaultMethodConfig(), edgeMethod: em, cornerMethod: cm };
      let parityCount = 0;
      for (let n = 0; n < 60; n++) {
        const st = randomState(rnd);
        const sol = buildSolution(st, cfg);
        expect(sol.solved).toBe(true);
        if (sol.memo.corners.length % 2) parityCount++;
        // natural memo is executed: target letters appear in method steps in order
        const ph = sol.phases.filter((p) => p.kind !== "parity");
        const usedE = ph.filter((p) => p.kind === "edge").flatMap((p) => p.steps.flatMap((s) => s.targets));
        expect(sol.memo.edges.slice(0, usedE.length)).toEqual(usedE);
      }
      expect(parityCount).toBeGreaterThan(5);
    });
  }
});
