"use client";

import { useMemo } from "react";
import { CubeViewBlock, MethodsBlock, ScrambleBar, ScrambleBlock } from "@/components/blocks";
import { PageLayout } from "@/components/Shell";
import SolutionPlayer from "@/components/SolutionPlayer";
import { Hr, Kbd, Label, Seg, Toggle } from "@/components/ui";
import { useKey } from "@/hooks/useKey";
import { METHOD_NAMES } from "@/lib/cube/methods";
import { solve, targetStepping } from "@/lib/practice";
import { useScramble } from "@/lib/scramble/client";
import { useApp } from "@/lib/store";

export default function PracticeView() {
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);
  const { scramble, next } = useScramble("practice");
  const { solution, error } = useMemo(
    () => (scramble ? solve(scramble.state, settings.methods, settings.scheme) : { solution: null, error: null }),
    [scramble, settings.methods, settings.scheme],
  );
  useKey((e) => {
    if (e.key === "n" || e.key === "N") next();
  });

  const noTarget = [...new Set([settings.methods.edgeMethod, settings.methods.cornerMethod])].filter((m) => !targetStepping(m));

  const sidebar = (
    <>
      <MethodsBlock />
      <Hr />
      <ScrambleBlock />
      <Hr />
      <CubeViewBlock />
      <Hr />
      <Label>Practice</Label>
      <Seg
        label="Step by"
        value={noTarget.length === 2 ? "pair" : settings.practice.stepBy}
        options={[["target", "Target"], ["pair", "Pair"]]}
        disabled={noTarget.length === 2 ? ["target"] : []}
        note={noTarget.length ? `${noTarget.map((m) => METHOD_NAMES[m]).join(" and ")} solve${noTarget.length === 1 ? "s" : ""} a whole pair in one alg, so ${noTarget.length === 1 ? "it steps" : "they step"} by pair.` : undefined}
        onChange={(v) => update((s) => void (s.practice.stepBy = v))}
      />
      <Toggle label="Animate each step" hint="Plays the alg when you advance" checked={settings.practice.animate} onChange={(v) => update((s) => void (s.practice.animate = v))} />
      <Toggle label="Hover preview" hint="Hover a letter to play its alg" checked={settings.practice.hoverPreview} onChange={(v) => update((s) => void (s.practice.hoverPreview = v))} />
      <div className="hide-mobile" style={{ marginTop: "auto", display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 10px", alignItems: "center", fontSize: 13, color: "var(--muted)" }}>
        <Kbd>Enter</Kbd>
        <span>Next {settings.practice.stepBy === "pair" || noTarget.length === 2 ? "pair" : "target"} (or Space)</span>
        <Kbd>⇧ Enter</Kbd>
        <span>Previous one</span>
        <Kbd>→</Kbd>
        <span>Next move</span>
        <Kbd>←</Kbd>
        <span>Previous move</span>
        <Kbd>Esc</Kbd>
        <span>Back to scrambled</span>
        <Kbd>N</Kbd>
        <span>New scramble</span>
      </div>
    </>
  );

  return (
    <PageLayout sidebar={sidebar} top={<ScrambleBar mode="practice" />}>
      {error && <div className="card" style={{ borderColor: "var(--red)" }}>Couldn&apos;t build a solution: {error}</div>}
      {solution && scramble && <SolutionPlayer key={`${scramble.key}-${settings.practice.stepBy}-${JSON.stringify(settings.methods)}`} solution={solution} scheme={settings.scheme} methods={settings.methods} resetKey={scramble.key} />}
      {!solution && !error && <div className="empty">Generating scramble…</div>}
    </PageLayout>
  );
}
