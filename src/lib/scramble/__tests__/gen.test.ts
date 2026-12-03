import { it, expect } from "vitest";
import Cube from "cubejs";
import { buildScramble, pickState } from "../generate";
import { stickerByName } from "../../cube/model";
import { scrambleStats } from "../../cube/trace";

it("builds verified scrambles", () => {
  Cube.initSolver();
  const base = { edgeBuffer: stickerByName("UF"), cornerBuffer: stickerByName("UFR"), easy: { enabled: false, noParity: false, noFlipsTwists: false, maxOneBreak: false } };
  for (const type of ["full", "edges", "corners"] as const)
    for (const wca of [true, false]) {
      const o = { ...base, type, wca };
      const st = pickState(o);
      const r = buildScramble(st, o, (f) => Cube.fromString(f).solve());
      expect(r.scramble.length).toBeGreaterThan(0);
    }
  const easy = { ...base, type: "full" as const, wca: true, easy: { enabled: true, noParity: true, noFlipsTwists: true, maxOneBreak: true } };
  for (let i = 0; i < 5; i++) {
    const st = pickState(easy);
    const s = scrambleStats(st, easy.edgeBuffer, easy.cornerBuffer);
    expect(s.parity).toBe(false);
    buildScramble(st, easy, (f) => Cube.fromString(f).solve());
  }
});
