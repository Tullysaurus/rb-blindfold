"use client";

import { useMemo } from "react";
import { CubeViewBlock, MethodsBlock, ScrambleBar, ScrambleBlock } from "@/components/blocks";
import { PageLayout } from "@/components/Shell";
import SolutionPlayer from "@/components/SolutionPlayer";
import { Hr, Kbd, Label, Seg, Toggle } from "@/components/ui";
import { useKey } from "@/hooks/useKey";
import { solve } from "@/lib/practice";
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
        value={settings.practice.stepBy}
        options={[["target", "Target"], ["pair", "Pair"]]}
        onChange={(v) => update((s) => void (s.practice.stepBy = v))}
      />
      <Toggle label="Animate each step" hint="Plays the alg when you advance" checked={settings.practice.animate} onChange={(v) => update((s) => void (s.practice.animate = v))} />
      <Toggle label="Hover preview" hint="Hover a letter to play its alg" checked={settings.practice.hoverPreview} onChange={(v) => update((s) => void (s.practice.hoverPreview = v))} />
      <div className="hide-mobile" style={{ marginTop: "auto", display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 10px", alignItems: "center", fontSize: 13, color: "var(--muted)" }}>
        <Kbd>Space</Kbd>
        <span>Next step</span>
        <Kbd>⇧ Space</Kbd>
        <span>Previous step</span>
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
