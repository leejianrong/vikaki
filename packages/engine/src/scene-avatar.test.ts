import { Group, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import type { AvatarFraming, FaceWeights, HeadPose, SceneAvatar, VisemeWeights } from "./renderer.ts";
import { frameAvatar, frameBand, Puppet } from "./stage.ts";

/** A stand-in for any non-VRM avatar (a 2D sprite, say): only what the seam asks for, nothing from three-vrm. */
class FakeSceneAvatar implements SceneAvatar {
  readonly scene = new Group();
  visemes: VisemeWeights = {};
  blink = 0;
  constructor(private readonly f: AvatarFraming) {}
  framing() {
    return this.f;
  }
  setVisemes(w: VisemeWeights) {
    this.visemes = w;
  }
  setBlink(a: number) {
    this.blink = a;
  }
  setHeadPose(_p: HeadPose) {}
  update() {}
}

/** A realistic avatar's extras (VIK-170), recorded. */
class FaceAvatar extends FakeSceneAvatar {
  breath: number[] = [];
  gaze: [number, number][] = [];
  faces: FaceWeights[] = [];
  setBreath(a: number) {
    this.breath.push(a);
  }
  setGaze(y: number, p: number) {
    this.gaze.push([y, p]);
  }
  setFace(f: FaceWeights) {
    this.faces.push(f);
  }
}

describe("a SceneAvatar that is not a VRM", () => {
  const framing: AvatarFraming = { head: { x: 0.2, y: 1.3, z: -0.1 }, top: 1.7, eyeLevel: 1.5, eyeBones: false, width: 0.6 };

  it("is framed by the camera from what it reports, at its eye line and in front of its head", () => {
    const camera = new PerspectiveCamera(28, 1, 0.1, 50);
    const result = frameAvatar(camera, new FakeSceneAvatar(framing));
    expect(result.eyeBones).toBe(false);
    expect(camera.position.y).toBe(1.5);
    expect(camera.position.x).toBe(0.2);
    expect(camera.position.z).toBeGreaterThan(-0.1);
  });

  it("is framed as a body: centred on the band from the floor (or from under the head) to the top, far enough back to hold all of it (VIK-169)", () => {
    const camera = new PerspectiveCamera(28, 1, 0.1, 50);
    frameBand(camera, new FakeSceneAvatar(framing), undefined);
    expect(camera.position.y).toBeCloseTo(0.85); // (0 + 1.7) / 2
    const body = camera.position.z - -0.1;
    const half = Math.tan((28 * Math.PI) / 360) * body;
    expect(half).toBeGreaterThanOrEqual(0.85); // the whole band fits
    const bust = new PerspectiveCamera(28, 1, 0.1, 50);
    frameBand(bust, new FakeSceneAvatar(framing), 0.5);
    expect(bust.position.y).toBeCloseTo((1.7 + 0.8) / 2); // from 0.5 m under the head at 1.3
    expect(bust.position.z).toBeLessThan(camera.position.z); // nearer than the body shot
  });

  it("is driven by the puppet (mouth and blink reach it)", () => {
    const a = new FakeSceneAvatar(framing);
    const p = new Puppet(a, 1, false);
    p.update(1 / 60, { aa: 0.7 });
    expect(a.visemes.aa).toBe(0.7);
  });
});

describe("Puppet drives a realistic face (VIK-170)", () => {
  const framing: AvatarFraming = { head: { x: 0, y: 1.3, z: 0 }, top: 1.7, eyeLevel: 1.5, eyeBones: true, width: 0.6 };
  const run = (a: FaceAvatar, sway: boolean, seconds: number, setup?: (p: Puppet) => void) => {
    const p = new Puppet(a, 4, sway);
    setup?.(p);
    for (let i = 0; i < seconds * 60; i++) p.update(1 / 60, {});
  };

  it("breathes in and out, and the eyes move, while it is alive", () => {
    const a = new FaceAvatar(framing);
    run(a, true, 8);
    expect(Math.min(...a.breath)).toBeCloseTo(0, 1);
    expect(Math.max(...a.breath)).toBeCloseTo(1, 1);
    expect(new Set(a.gaze.map(([y]) => y.toFixed(3))).size).toBeGreaterThan(5);
  });

  it("holds chest and eyes at rest in still mode (pictures can be compared), but still shows the emotion", () => {
    const a = new FaceAvatar(framing);
    run(a, false, 2, (p) => p.emotion.set("surprised", 1));
    expect(a.breath).toEqual([]);
    expect(a.gaze).toEqual([]);
    expect(a.faces.at(-1)!.browUp).toBeGreaterThan(0.5);
  });

  it("raises the brows for surprise and lowers them for anger, easing in", () => {
    const surprised = new FaceAvatar(framing);
    run(surprised, true, 3, (p) => p.emotion.set("surprised", 1));
    expect(surprised.faces.at(-1)!.browUp).toBeGreaterThan(0.9);
    expect(surprised.faces[0]!.browUp).toBeLessThan(0.2);
    const angry = new FaceAvatar(framing);
    run(angry, true, 3, (p) => p.emotion.set("angry", 1));
    expect(angry.faces.at(-1)!.browDown).toBeGreaterThan(0.6);
  });

  it("does nothing extra for an avatar that has no such methods (a cartoon)", () => {
    const a = new FakeSceneAvatar(framing);
    expect(() => run(a as FaceAvatar, true, 1)).not.toThrow();
  });
});
