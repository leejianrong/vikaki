import { BufferGeometry, Euler, Mesh, Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { RealisticAvatar } from "./realistic-avatar.ts";
import { ROCKETBOX_RIG } from "./realistic-rigs.ts";

/** A stand-in for the real rig: the same bone and morph names, a standing pose (arms out, legs down, hips at 1 m), no mesh data. */
function stand() {
  const b = ROCKETBOX_RIG.bones;
  const scene = new Object3D();
  const root = new Object3D(); root.name = b.root; scene.add(root);
  const add = (name: string, parent: Object3D, x: number, y: number, z = 0) => { const n = new Object3D(); n.name = name; n.position.set(x, y, z); parent.add(n); return n; };
  const hips = add(b.hips, root, 0, 1);
  const spine = b.spine.reduce((p, n) => add(n, p, 0, 0.15), hips);
  const head = add(b.head, spine, 0, 0.35);
  add(b.leftEye!, head, 0.03, 0.08, 0.08); add(b.rightEye!, head, -0.03, 0.08, 0.08);
  for (const [side, s] of [[b.left, 1], [b.right, -1]] as const) {
    const arm = add(side.upperArm, spine, 0.2 * s, 0.3);
    add(side.hand, add(side.foreArm, arm, 0.3 * s, 0), 0.25 * s, 0);
    const thigh = add(side.thigh, hips, 0.1 * s, 0);
    thigh.rotation.y = -Math.PI / 2; // as on the Biped: the leg's local Z is the world's -X, so a turn of +90 degrees about Z swings the knee forward
    add(side.calf, thigh, 0, -0.45);
  }
  const mesh = new Mesh(new BufferGeometry());
  const names = ["AK_25_JawOpen", "AK_34_MouthLowerDownLeft", "AK_35_MouthLowerDownRight", "AK_46_MouthStretchLeft", "AK_47_MouthStretchRight", "AK_44_MouthSmileLeft", "AK_45_MouthSmileRight", "AK_38_MouthPucker", "AK_32_MouthFunnel", "AK_09_EyeBlinkLeft", "AK_10_EyeBlinkRight"];
  mesh.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [`blendShape1.${n}`, i]));
  mesh.morphTargetInfluences = names.map(() => 0);
  scene.add(mesh);
  scene.updateMatrixWorld(true);
  const morph = (n: string) => mesh.morphTargetInfluences![mesh.morphTargetDictionary![`blendShape1.${n}`]!]!;
  const at = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
  return { avatar: new RealisticAvatar(scene, ROCKETBOX_RIG), scene, morph, at, b };
}

describe("RealisticAvatar mouth and eyes (VIK-168)", () => {
  it("opens the jaw for aa, and sums what two shapes ask of one morph", () => {
    const { avatar, morph } = stand();
    avatar.setVisemes({ aa: 1 });
    expect(morph("AK_25_JawOpen")).toBeCloseTo(0.6);
    avatar.setVisemes({ aa: 1, oh: 1 });
    expect(morph("AK_25_JawOpen")).toBeCloseTo(0.95);
    expect(morph("AK_32_MouthFunnel")).toBeCloseTo(0.6);
  });

  it("clears a shape that is no longer asked for, and clamps to 1", () => {
    const { avatar, morph } = stand();
    avatar.setVisemes({ ou: 1 });
    avatar.setVisemes({});
    expect(morph("AK_38_MouthPucker")).toBe(0);
    avatar.setVisemes({ aa: 5 });
    expect(morph("AK_25_JawOpen")).toBeLessThanOrEqual(1);
    expect(avatar.appliedVisemes().aa).toBe(1);
  });

  it("blinks both eyes", () => {
    const { avatar, morph } = stand();
    avatar.setBlink(0.7);
    expect([morph("AK_09_EyeBlinkLeft"), morph("AK_10_EyeBlinkRight")]).toEqual([0.7, 0.7]);
  });
});

describe("RealisticAvatar head and framing", () => {
  it("turns the head from its rest rotation, and setting it twice does not add up", () => {
    const { avatar, scene, b } = stand();
    const head = scene.getObjectByName(b.head)!;
    avatar.setHeadPose({ yaw: 0.4, pitch: 0, roll: 0 });
    const once = new Euler().setFromQuaternion(head.quaternion);
    avatar.setHeadPose({ yaw: 0.4, pitch: 0, roll: 0 });
    expect(new Euler().setFromQuaternion(head.quaternion).x).toBeCloseTo(once.x); // yaw is about local X on this rig
    expect(once.x).toBeCloseTo(0.4);
    avatar.setHeadPose({ yaw: 0, pitch: 0, roll: 0 });
    expect(head.quaternion.angleTo(new Object3D().quaternion)).toBeCloseTo(0);
  });

  it("reports the head, the eyes from eye bones, and a top above the head", () => {
    const { avatar, at, b } = stand();
    const f = avatar.framing();
    expect(f.head.y).toBeCloseTo(at(b.head).y);
    expect(f.eyeBones).toBe(true);
    expect(f.eyeLevel).toBeCloseTo(at(b.leftEye!).y);
    expect(f.top).toBeGreaterThan(f.head.y);
    expect(f.width).toBeGreaterThanOrEqual(0.3);
  });

  it("hides the head by shrinking its bone, and shows it again", () => {
    const { avatar, scene, b } = stand();
    avatar.setHeadHidden(true);
    expect(scene.getObjectByName(b.head)!.scale.x).toBeLessThan(0.01);
    avatar.setHeadHidden(false);
    expect(scene.getObjectByName(b.head)!.scale.x).toBe(1);
  });
});

describe("RealisticAvatar seat and arms", () => {
  it("lowers the hips by the asked fraction of their standing height, once, however often it is called", () => {
    const { avatar, at, b } = stand();
    expect(avatar.seat({ hipDrop: 0.45 })).toBe(true);
    expect(at(b.hips).y).toBeCloseTo(0.55);
    avatar.seat({ hipDrop: 0.45 });
    expect(at(b.hips).y).toBeCloseTo(0.55);
  });

  it("puts the knees ahead of the hips (the thigh bends the right way)", () => {
    const { avatar } = stand();
    const before = avatar.kneeReach(0, 1);
    avatar.seat();
    expect(avatar.kneeReach(0, 1)!).toBeGreaterThan(before! + 0.3);
  });

  it("brings the hands down from the shoulders, and acts by offsets then returns to the seat", () => {
    const { avatar, at, b } = stand();
    const standing = at(b.left.hand).y;
    expect(avatar.canAct()).toBe(false);
    avatar.seat();
    expect(avatar.canAct()).toBe(true);
    const seated = avatar.handHeight()!;
    expect(seated).toBeLessThan(standing);
    const zero = { forward: 0, down: 0, elbow: 0 };
    avatar.setArmOffsets({ left: { forward: 0, down: -0.5, elbow: 0 }, right: zero });
    expect(at(b.left.hand).y).not.toBeCloseTo(seated, 1);
    avatar.setArmOffsets({ left: zero, right: zero });
    expect(avatar.handHeight()!).toBeCloseTo(seated);
  });

  it("leaves the arms alone for `hang` acts (no canAct)", () => {
    const { avatar } = stand();
    avatar.seat({ arms: "hang" });
    expect(avatar.canAct()).toBe(false);
  });

  it("returns false and moves nothing when the rig has no hips", () => {
    const scene = new Object3D();
    expect(new RealisticAvatar(scene, ROCKETBOX_RIG).seat()).toBe(false);
  });
});
