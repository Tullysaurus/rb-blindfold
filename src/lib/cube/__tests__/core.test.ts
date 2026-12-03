import { describe, it, expect } from "vitest";
import { solved, isSolved, speffz, stickerName, stickerByName } from "../model";
import { applyAlg, algMoves, movesToString, prettyAlg, withTriggers, invertAlgString } from "../moves";
import { trace } from "../trace";

describe("moves", () => {
  it("sexy x6 is identity", () => {
    expect(isSolved(applyAlg(solved(), "(R U R' U')6"))).toBe(true);
  });
  it("parses commutators and conjugates", () => {
    expect(movesToString(algMoves("[R U R', D]"))).toBe("R U R' D R U' R' D'");
    expect(movesToString(algMoves("[D: [R U R', D]]"))).toBe("D R U R' D R U' R' D2'".replace("D2'", "D2"));
    expect(isSolved(applyAlg(solved(), "M E S S' E' M' x y z z' y' x'"))).toBe(true);
    expect(isSolved(applyAlg(solved(), "Rw x' L'"))).toBe(true);
    expect(isSolved(applyAlg(solved(), "r x' L'"))).toBe(true);
  });
  it("formats triggers", () => {
    expect(withTriggers("R U R' U' R' F R F'")).toBe("(R U R' U') (R' F R F')");
    expect(prettyAlg("[R U R', D]")).toBe("[R U R', D]");
    expect(invertAlgString("R U")).toBe("U' R'");
  });
});

describe("trace", () => {
  it("matches the mockup memo", () => {
    const st = applyAlg(solved(), "U2 D F' D2 F' L2 D' F2 U2 R2 F L2 F' L2 B' R2 D R B' F2 Rw Uw' x' z");
    const L = speffz();
    const order = Object.keys(L).map(Number).sort((a, b) => (L[a] < L[b] ? -1 : 1));
    const e = trace(st, "edge", stickerByName("UR"), order);
    const c = trace(st, "corner", stickerByName("UBL"), order);
    expect(e.targets.map((t) => L[t]).join("")).toBe("SONARUCADLDGJG");
    expect(c.targets.map((t) => L[t]).join("")).toBe("BVWFUCHS");
    expect(stickerName(stickerByName("UBL"))).toBe("UBL");
  });
});
