import { afterEach, describe, expect, it } from "vitest";
import { caseAlg, ctxFor, targets, verifyAgainst, verifyCustom } from "../cases";
import { defaultMethodConfig, setCustomAlgs } from "../cube/methods";
import { speffz } from "../cube/model";
import { randomState } from "../cube/random";
import { buildSolution } from "../cube/solution";

let seed = 777;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// same effect as the default alg, but recognisably different text
const pad = (a: string) => `${a} U2 U2`;

describe("custom M2 algs", () => {
  afterEach(() => setCustomAlgs({}));

  it("are used by solutions, including 1st/2nd variants on M-slice targets", () => {
    const methods = { ...defaultMethodConfig(), edgeMethod: "m2" as const };
    const ctx = ctxFor(methods, "edge");
    const custom: Record<string, string> = {};
    let split = 0;
    for (const x of targets(ctx, speffz())) {
      const ca = caseAlg(ctx, x);
      if (ca.main) {
        expect(verifyCustom(ctx, x, undefined, pad(ca.main.alg))).toBeNull();
        custom[["m2", "edge", ctx.cfg.buffer, "-", x, "-"].join("|")] = pad(ca.main.alg);
      } else {
        split++;
        expect(ca.extra).toHaveLength(2);
        for (const e of ca.extra) {
          expect(verifyAgainst(pad(e.alg!.alg), e.want!)).toBeNull();
          custom[e.key!] = pad(e.alg!.alg);
        }
        // a single alg can't cover both positions of a slice target
        expect(verifyCustom(ctx, x, undefined, ca.extra[0].alg!.alg)).not.toBeNull();
      }
    }
    expect(split).toBeGreaterThan(0);
    setCustomAlgs(custom);
    for (let n = 0; n < 40; n++) {
      const sol = buildSolution(randomState(rnd), methods);
      expect(sol.solved).toBe(true);
      for (const s of sol.phases.find((p) => p.kind === "edge")!.steps) expect(s.alg.endsWith("U2 U2")).toBe(true);
    }
  });

  it("a wrong alg is rejected", () => {
    const ctx = ctxFor({ ...defaultMethodConfig(), edgeMethod: "m2" }, "edge");
    const x = targets(ctx, speffz()).find((t) => caseAlg(ctx, t).main)!;
    expect(verifyCustom(ctx, x, undefined, "R U R'")).not.toBeNull();
  });
});
