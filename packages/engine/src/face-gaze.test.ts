import { describe, expect, it } from "vitest";
import { mulberry32 } from "./behaviour.ts";
import { EMOTION_FACES, FaceBlend, faceFor, THINKING_FACE } from "./face-emotion.ts";
import { GazeDrift } from "./gaze.ts";

describe("faceFor (VIK-170)", () => {
  it("is neutral for neutral, unknown and zero intensity, and scales linearly", () => {
    expect(faceFor("neutral")).toEqual(EMOTION_FACES.neutral);
    expect(faceFor("nonsense")).toEqual(EMOTION_FACES.neutral);
    expect(faceFor("surprised", 0).browUp).toBe(0);
    expect(faceFor("surprised", 0.5).browUp).toBeCloseTo(0.5);
    expect(faceFor("surprised", 7).browUp).toBe(1);
    expect(faceFor("angry").browDown).toBeGreaterThan(faceFor("angry").browUp);
  });

  it("keeps every channel inside 0 to 1", () => {
    for (const f of [...Object.values(EMOTION_FACES), THINKING_FACE]) for (const v of Object.values(f)) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
  });

  it("eases toward a target and never overshoots, however long a step", () => {
    const b = new FaceBlend();
    const first = b.update(1 / 60, EMOTION_FACES.surprised);
    expect(first.browUp).toBeGreaterThan(0);
    expect(first.browUp).toBeLessThan(0.2);
    expect(b.update(100, EMOTION_FACES.surprised).browUp).toBeCloseTo(1);
    expect(b.update(1 / 60, EMOTION_FACES.neutral).browUp).toBeGreaterThan(0.9);
  });
});

describe("GazeDrift (VIK-170)", () => {
  const run = (seconds: number, thinking = false, seed = 1) => {
    const g = new GazeDrift(mulberry32(seed));
    const out: { yaw: number; pitch: number }[] = [];
    for (let t = 0; t < seconds * 60; t++) out.push({ ...g.update(1 / 60, thinking) });
    return out;
  };

  it("repeats for a seed and differs between seeds", () => {
    expect(run(20)).toEqual(run(20));
    expect(run(20, false, 2)).not.toEqual(run(20, false, 1));
  });

  it("stays near the listener, with small movements, and looks away only now and then", () => {
    const o = run(120);
    const away = o.filter((s) => Math.abs(s.yaw) > 0.1).length / o.length;
    expect(away).toBeGreaterThan(0.01);
    expect(away).toBeLessThan(0.25);
    expect(Math.max(...o.map((s) => Math.abs(s.yaw)))).toBeLessThan(0.5);
    expect(Math.max(...o.map((s) => Math.abs(s.pitch)))).toBeLessThan(0.3);
  });

  it("is never still: it moves within a few seconds", () => {
    const o = run(6);
    expect(new Set(o.map((s) => s.yaw.toFixed(3))).size).toBeGreaterThan(5);
  });

  it("looks up (negative pitch) when it glances away while thinking", () => {
    const up = run(120, true).filter((s) => Math.abs(s.yaw) > 0.1).map((s) => s.pitch);
    expect(up.length).toBeGreaterThan(0);
    expect(Math.min(...up)).toBeLessThan(-0.05);
  });
});
