/// <reference lib="webworker" />
import Cube from "cubejs";
import { buildScramble, pickState, type ScrambleOptions } from "./generate";

let ready = false;
function init() {
  if (!ready) {
    Cube.initSolver();
    ready = true;
  }
}
self.onmessage = (ev: MessageEvent<{ id: number; opts: ScrambleOptions }>) => {
  const { id, opts } = ev.data;
  try {
    init();
    const target = pickState(opts);
    const r = buildScramble(target, opts, (f) => Cube.fromString(f).solve());
    (self as unknown as Worker).postMessage({ id, ok: true, result: r });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (e as Error).message });
  }
};
