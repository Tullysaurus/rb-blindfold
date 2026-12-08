import { afterEach, describe, expect, it } from "vitest";
import { caseAlg, ctxFor, editText, targets, verifyCustom } from "../../cases";
import { namedIn } from "../../practice";
import { defaultMethodConfig, opTargetAlg, setCustomAlgs } from "../methods";
import { speffz, stickerByName } from "../model";
import { algMoves, algPerm, checkNamedAlg, effectKey, setUserNamedAlgs } from "../moves";

const same = (a: string, b: string) => effectKey(algPerm(a)) === effectKey(algPerm(b));

describe("named algs in alg text", () => {
  afterEach(() => {
    setUserNamedAlgs({});
    setCustomAlgs({});
  });

  it("reads the built-in names, with setups and commutators", () => {
    expect(same("T*", "R U R' U' R' F R2 U' R' U' R U R' F'")).toBe(true);
    expect(same("Y*", "R U' R' U' R U R' F' R U R' U' R' F R")).toBe(true);
    expect(same("[L': T*]", "L' R U R' U' R' F R2 U' R' U' R U R' F' L")).toBe(true);
    for (const n of ["Ja*", "Jb*", "Ra*", "Rb*", "F*", "Na*", "Nb*", "Y-PLL*", "M2-parity*", "t*"]) expect(() => algMoves(n)).not.toThrow();
  });

  it("needs the star: F is the move, T alone is an error", () => {
    expect(same("F", "F")).toBe(true);
    expect(algMoves("F")).toHaveLength(1);
    expect(() => algMoves("T")).toThrow();
    expect(() => algMoves("Nope*")).toThrow(/Unknown alg/);
  });

  it("supports the user's own names, nested, and refuses cycles and clashes", () => {
    setUserNamedAlgs({ "Sune*": "R U R' U R U2 R'", "Double*": "Sune* Sune*" });
    expect(same("Double*", "R U R' U R U2 R' R U R' U R U2 R'")).toBe(true);
    expect(checkNamedAlg("A*", "B*", { "B*": "A*" })).toMatch(/itself/);
    expect(checkNamedAlg("T*", "R")).toMatch(/built-in/);
    expect(checkNamedAlg("Bad", "R")).toMatch(/end with \*/);
    expect(namedIn("[U: Double*]").map(([n]) => n)).toEqual(["Double*", "Sune*"]);
  });

  it("OP algs edit in their short form and accept it back", () => {
    const ctx = ctxFor(defaultMethodConfig(), "edge");
    for (const x of targets(ctx, speffz())) {
      const a = caseAlg(ctx, x).main!;
      const text = editText(a);
      expect(verifyCustom(ctx, x, undefined, text)).toBeNull();
      if (a.display.includes("T*")) expect(text).toBe(a.display);
    }
  });

  it("custom algs written with a user name are used, and fall back if the name is deleted", () => {
    const b = stickerByName("UR"), h = stickerByName("UL"), t = stickerByName("UB");
    const key = ["op", "edge", b, h, t, "-"].join("|");
    const def = opTargetAlg("edge", b, h, t);
    const mine = `${def.display} Nothing*`;
    setUserNamedAlgs({ "Nothing*": "U2 U2" });
    setCustomAlgs({ [key]: mine });
    expect(opTargetAlg("edge", b, h, t).alg).toBe(mine);
    setUserNamedAlgs({});
    setCustomAlgs({ [key]: mine });
    expect(opTargetAlg("edge", b, h, t)).toEqual(def);
  });
});
