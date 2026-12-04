"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { FACE_COLORS, type Highlight } from "@/lib/cube/colors";
import { STICKERS, TYPE_OF, type Face, type LetterScheme, type State, type Vec3 } from "@/lib/cube/model";
import { algMoves, layer, movePerm, applyPerm, type Move } from "@/lib/cube/moves";

export interface CubeAnim {
  key: string;
  from: State;
  alg: string;
  tps: number; // turns per second
  loop?: boolean;
  delay?: number; // ms before starting
}

interface Props {
  state: State;
  highlight?: Highlight | null;
  letters?: LetterScheme | null;
  anim?: CubeAnim | null;
  /** The state the highlight positions refer to: the outline follows those pieces as they move.
   *  Defaults to the animation's start state, else `state`. */
  highlightBase?: State | null;
  autoRotate?: boolean;
  label?: string;
  className?: string;
}

// camera direction (from the cube to the camera): shows U, F and R
const YAW = (38 * Math.PI) / 180;
const PITCH = (28 * Math.PI) / 180;
const VIEW = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).normalize();
const FACE_EULER: Record<Face, [number, number, number]> = {
  U: [-Math.PI / 2, 0, 0],
  D: [Math.PI / 2, 0, 0],
  F: [0, 0, 0],
  B: [0, Math.PI, 0],
  R: [0, Math.PI / 2, 0],
  L: [0, -Math.PI / 2, 0],
};
const TEX = 128;

function drawSticker(ctx: CanvasRenderingContext2D, color: string, letter: string | null, ring: boolean, tint: boolean) {
  const s = TEX;
  ctx.clearRect(0, 0, s, s);
  const r = 18;
  const path = (inset: number) => {
    ctx.beginPath();
    ctx.roundRect(inset, inset, s - inset * 2, s - inset * 2, Math.max(2, r - inset / 2));
  };
  path(4);
  ctx.fillStyle = color;
  ctx.fill();
  // soft gloss
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, "rgba(255,255,255,0.16)");
  g.addColorStop(0.5, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fill();
  if (tint) {
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fill();
  }
  if (ring) {
    path(9);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    path(16);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(11,13,17,0.85)";
    ctx.stroke();
  }
  if (letter) {
    ctx.fillStyle = "rgba(10,12,16,0.82)";
    ctx.font = `700 ${Math.round(s * 0.5)}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, s / 2, s / 2 + 3);
  }
}

interface Turn {
  move: Move;
  t0: number;
  dur: number;
  members: THREE.Object3D[];
}

const dist = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Pick a cube orientation (yaw, then tilt) that faces the given sticker normals toward the camera. */
function bestOrientation(items: { n: THREE.Vector3; w: number }[], current: THREE.Quaternion): THREE.Quaternion {
  if (!items.length) return new THREE.Quaternion();
  let best: { q: THREE.Quaternion; score: number } | null = null;
  const qx = new THREE.Quaternion(), qy = new THREE.Quaternion();
  const ay = new THREE.Vector3(0, 1, 0);
  const ax = new THREE.Vector3().crossVectors(ay, VIEW).normalize(); // camera's horizontal axis
  const v = new THREE.Vector3();
  // visible and facing us scores well; hidden scores badly
  const f = (d: number) => (d > 0.2 ? 0.6 + d : (d - 0.2) * 2);
  for (let yawDeg = -180; yawDeg < 180; yawDeg += 30) {
    for (const tiltDeg of [-60, -30, 0, 30]) {
      qy.setFromAxisAngle(ay, (yawDeg * Math.PI) / 180);
      qx.setFromAxisAngle(ax, (tiltDeg * Math.PI) / 180);
      const q = qx.clone().multiply(qy);
      let score = 0;
      for (const { n, w } of items) score += w * f(v.copy(n).applyQuaternion(q).dot(VIEW));
      score -= (0.9 * Math.abs(tiltDeg)) / 90 + (0.1 * Math.abs(yawDeg)) / 180 + 0.25 * (1 - Math.abs(q.dot(current)));
      if (!best || score > best.score) best = { q, score };
    }
  }
  return best!.q;
}

export default function Cube3D({ state, highlight, letters, anim, highlightBase, autoRotate = true, label, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    setState: (s: State) => void;
    setDecor: (h: Highlight | null | undefined, l: LetterScheme | null | undefined, base: State) => void;
    play: (a: CubeAnim) => void;
    stop: () => void;
    orient: (h: Highlight | null | undefined) => void;
    resetView: () => void;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.copy(VIEW).multiplyScalar(10.5);
    camera.lookAt(0, 0, 0);
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-1.2, 4, 3);
    scene.add(sun);

    const root = new THREE.Group();
    scene.add(root);
    const pivot = new THREE.Group();
    root.add(pivot);

    const bodyGeo = new RoundedBoxGeometry(0.97, 0.97, 0.97, 3, 0.09);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x111317 });
    const plane = new THREE.PlaneGeometry(0.9, 0.9);

    const cubies: { obj: THREE.Group; pos: Vec3 }[] = [];
    const stickerTex: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture }[] = [];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          if (!x && !y && !z) continue;
          const pos: Vec3 = [x, y, z];
          const g = new THREE.Group();
          g.position.set(x, y, z);
          g.add(new THREE.Mesh(bodyGeo, bodyMat));
          for (const s of STICKERS) {
            if (!dist(s.pos, pos)) continue;
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = TEX;
            const ctx = canvas.getContext("2d")!;
            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            stickerTex[s.index] = { ctx, tex };
            const m = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.4 }));
            m.position.set(s.normal[0] * 0.488, s.normal[1] * 0.488, s.normal[2] * 0.488);
            m.rotation.set(...FACE_EULER[s.face]);
            g.add(m);
          }
          root.add(g);
          cubies.push({ obj: g, pos });
        }

    let shown: State = state;
    let hl: Highlight | null | undefined = null;
    let lt: LetterScheme | null | undefined = null;
    let hlBase: State = state;
    let dirty = true;
    const redraw = () => {
      // highlight positions -> the pieces (sticker labels) sitting there in the base state
      const ring = new Set((hl?.ring ?? []).map((i) => hlBase[i]));
      const tint = new Set((hl?.tint ?? []).map((i) => hlBase[i]));
      for (const s of STICKERS) {
        const t = stickerTex[s.index];
        const lab = shown[s.index];
        const face = STICKERS[lab].face;
        const letter = lt && TYPE_OF[s.index] !== "center" ? lt[s.index] ?? null : null;
        drawSticker(t.ctx, FACE_COLORS[face], letter, ring.has(lab), tint.has(lab) && !ring.has(lab));
        t.tex.needsUpdate = true;
      }
      dirty = true;
    };

    // ----- turning -----
    let queue: Move[] = [];
    let turn: Turn | null = null;
    let current: CubeAnim | null = null;
    let restartAt = 0;
    const resetCubies = () => {
      for (const c of cubies) {
        root.attach(c.obj);
        c.obj.position.set(...c.pos);
        c.obj.quaternion.identity();
      }
      pivot.quaternion.identity();
    };
    const startTurn = (now: number) => {
      const move = queue.shift()!;
      const spec = layer(move.base);
      const members = cubies.filter((c) => spec.pred(c.pos)).map((c) => c.obj);
      pivot.quaternion.identity();
      for (const m of members) pivot.attach(m);
      const tps = current?.tps ?? 6;
      turn = { move, t0: now, dur: (1000 / tps) * (move.amount === 2 ? 1.45 : 1), members };
    };
    const finishTurn = () => {
      if (!turn) return;
      resetCubies();
      shown = applyPerm(shown, movePerm(turn.move));
      turn = null;
      redraw();
    };

    // ----- orientation -----
    const target = new THREE.Quaternion();
    let orientFrom: THREE.Quaternion | null = null;
    let orientT0 = 0;
    const setOrientation = (q: THREE.Quaternion) => {
      if (q.angleTo(root.quaternion) < 1e-3) return;
      target.copy(q);
      orientFrom = root.quaternion.clone();
      orientT0 = performance.now();
    };

    // ----- drag to rotate -----
    let drag: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
      orientFrom = null;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag = { x: e.clientX, y: e.clientY };
      const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * 0.012);
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), VIEW).normalize();
      const qx = new THREE.Quaternion().setFromAxisAngle(right, dy * 0.012);
      root.quaternion.premultiply(qy).premultiply(qx);
      dirty = true;
    };
    const onUp = () => (drag = null);
    const onDbl = () => setOrientation(new THREE.Quaternion());
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    renderer.domElement.addEventListener("dblclick", onDbl);

    // ----- size -----
    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight || w;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = w + "px";
      renderer.domElement.style.height = h + "px";
      camera.aspect = w / h;
      // keep the cube fitting in the narrower dimension
      camera.fov = w < h ? (2 * Math.atan(Math.tan((30 * Math.PI) / 360) / camera.aspect) * 180) / Math.PI : 30;
      camera.updateProjectionMatrix();
      dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // ----- loop -----
    let raf = 0;
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!turn && queue.length && now >= restartAt) startTurn(now);
      if (turn) {
        const t = Math.min(1, (now - turn.t0) / turn.dur);
        const spec = layer(turn.move.base);
        const ang = turn.move.amount === 3 ? Math.PI / 2 : (-Math.PI / 2) * turn.move.amount;
        pivot.quaternion.setFromAxisAngle(new THREE.Vector3(...spec.axis), ang * ease(t));
        dirty = true;
        if (t >= 1) {
          finishTurn();
          if (!queue.length && current?.loop) {
            // hold the end state, then replay
            restartAt = now + 1100;
            const a = current;
            setTimeout(() => {
              if (current === a) {
                shown = a.from;
                redraw();
                queue = algMoves(a.alg);
                restartAt = performance.now() + 350;
              }
            }, 1100);
          }
        }
      }
      if (orientFrom) {
        const t = Math.min(1, (now - orientT0) / 650);
        root.quaternion.slerpQuaternions(orientFrom, target, ease(t));
        if (t >= 1) orientFrom = null;
        dirty = true;
      }
      if (dirty) {
        renderer.render(scene, camera);
        dirty = false;
      }
    };
    raf = requestAnimationFrame(tick);

    api.current = {
      setState: (s) => {
        queue = [];
        if (turn) {
          turn = null;
          resetCubies();
        }
        current = null;
        shown = s;
        redraw();
      },
      setDecor: (h, l, base) => {
        hl = h;
        lt = l;
        hlBase = base;
        redraw();
      },
      play: (a) => {
        queue = [];
        if (turn) {
          turn = null;
          resetCubies();
        }
        current = a;
        shown = a.from;
        redraw();
        try {
          queue = algMoves(a.alg);
        } catch {
          queue = [];
        }
        restartAt = performance.now() + (a.delay ?? 0);
      },
      stop: () => {
        current = null;
      },
      orient: (h) => {
        const focus = new Set(h?.focus ?? []);
        const items = [...(h?.ring ?? [])].map((i) => ({ n: new THREE.Vector3(...STICKERS[i].normal), w: focus.size && !focus.has(i) ? 0.5 : 1 }));
        if (!items.length) return;
        setOrientation(bestOrientation(items, root.quaternion));
      },
      resetView: () => setOrientation(new THREE.Quaternion()),
    };
    redraw();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      bodyGeo.dispose();
      plane.dispose();
      stickerTex.forEach((t) => t.tex.dispose());
      host.removeChild(renderer.domElement);
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // decorations
  const base = highlightBase ?? anim?.from ?? state;
  const baseKey = base.join(",");
  const baseRef = useRef(base);
  useEffect(() => {
    baseRef.current = base;
  });
  useEffect(() => {
    api.current?.setDecor(highlight, letters, baseRef.current);
  }, [highlight, letters, baseKey]);

  // state / animation
  const animKey = anim?.key ?? null;
  const stateKey = state.join(",");
  useEffect(() => {
    if (anim) api.current?.play(anim);
    else api.current?.setState(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animKey, anim ? null : stateKey]);

  // auto-rotation toward the highlighted stickers
  const ringKey = highlight?.ring.join(",") ?? "";
  useEffect(() => {
    if (!autoRotate) return;
    if (ringKey) api.current?.orient(highlight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ringKey, autoRotate]);

  return (
    <div
      ref={hostRef}
      className={className}
      role="img"
      aria-label={label ?? "Virtual cube. Drag to rotate, double-click to reset the view."}
      style={{ width: "100%", aspectRatio: "1 / 1", position: "relative", cursor: "grab" }}
    />
  );
}
