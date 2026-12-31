import { Box3, DoubleSide, Object3D, Quaternion, SRGBColorSpace, Texture, TextureLoader, Vector3, type Material, type Mesh, type MeshStandardMaterial } from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { TGALoader } from "three/addons/loaders/TGALoader.js";
import { VISEMES, type AvatarFraming, type FaceWeights, type HeadPose, type SceneAvatar, type SeatPose, type VisemeWeights } from "./renderer.ts";
import type { ArmOffsets } from "./arm-act.ts";
import { LEAN_BACK } from "./extras.ts";
import { DEFAULT_SEAT_POSE, handHeight, kneeReach, type BoneOf } from "./seat-pose.ts";
import { ROCKETBOX_RIG, type RealisticRig } from "./realistic-rigs.ts";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const AXIS = { X: new Vector3(1, 0, 0), Y: new Vector3(0, 1, 0), Z: new Vector3(0, 0, 1) };
const turn = (axis: "X" | "Y" | "Z", angle: number) => new Quaternion().setFromAxisAngle(AXIS[axis], angle);

type Arm = { forward: number; down: number; elbow: number };
type Morph = { mesh: Mesh; index: number };

/**
 * A realistic, rigged character (an FBX or glTF with ARKit-style morph targets and a Biped-style skeleton) behind `SceneAvatar` (VIK-168, ADR-0052).
 * Lip sync, blink, head, seat and arm acts reach it exactly as they reach a VRM. What is specific to one asset is in a `RealisticRig`.
 * Every pose is the bone's rest rotation times a turn, so setting it twice never adds up.
 */
export class RealisticAvatar implements SceneAvatar {
  private readonly rest = new Map<Object3D, Quaternion>();
  private readonly morphs = new Map<string, Morph[]>();
  /** What each source asks of each morph target; a target shows the sum of them, so a smile and an "ee" add up instead of one erasing the other. */
  private readonly channels: Record<"mouth" | "blink" | "face" | "gaze", Map<string, number>> = { mouth: new Map(), blink: new Map(), face: new Map(), gaze: new Map() };
  private lean = 0;
  private breath = 0;
  private applied: VisemeWeights = {};
  private armBase: Arm | undefined;
  private armsMoved = false;
  private readonly rootRest: Vector3 | undefined;
  private readonly standingHipsY: number;

  constructor(
    readonly scene: Object3D,
    private readonly rig: RealisticRig = ROCKETBOX_RIG,
  ) {
    scene.traverse((o) => {
      const mesh = o as Mesh;
      const dict = mesh.morphTargetDictionary;
      if (!mesh.isMesh || !dict || !mesh.morphTargetInfluences) return;
      for (const [name, index] of Object.entries(dict)) {
        const key = name.slice(name.lastIndexOf(".") + 1); // "blendShape1.AK_25_JawOpen" -> "AK_25_JawOpen"
        (this.morphs.get(key) ?? this.morphs.set(key, []).get(key)!).push({ mesh, index });
      }
    });
    for (const n of this.allBones()) this.rest.set(n, n.quaternion.clone());
    scene.updateMatrixWorld(true);
    this.rootRest = this.node(rig.bones.root)?.position.clone();
    this.standingHipsY = this.node(rig.bones.hips)?.getWorldPosition(new Vector3()).y ?? 0;
  }

  /**
   * Load a character: an `.fbx` (centimetres, scaled to `rig.height`; its textures come from `texturesUrl` as the rig says) or a `.glb`/`.gltf`
   * (metres, textures inside). `texturesUrl` ends with a slash.
   */
  static async load(url: string, rig: RealisticRig = ROCKETBOX_RIG, texturesUrl?: string): Promise<RealisticAvatar> {
    const isGltf = /\.(glb|gltf)$/i.test(url.split("?")[0]!);
    const root: Object3D = isGltf ? (await new GLTFLoader().loadAsync(url)).scene : await new FBXLoader().loadAsync(url);
    if (!isGltf) {
      const h = new Box3().setFromObject(root).getSize(new Vector3()).y;
      if (h > 0) root.scale.setScalar(rig.height / h);
      if (texturesUrl && rig.materials) await applyTextures(root, rig, texturesUrl);
    }
    root.updateMatrixWorld(true);
    return new RealisticAvatar(root, rig);
  }

  private node(name: string | undefined): Object3D | null {
    return (name && this.scene.getObjectByName(name)) || null;
  }

  private allBones(): Object3D[] {
    const b = this.rig.bones;
    const names = [b.hips, b.head, ...b.spine, b.leftEye, b.rightEye, ...[b.left, b.right].flatMap((s) => [s.upperArm, s.foreArm, s.hand, s.thigh, s.calf])];
    return names.map((n) => this.node(n)).filter((n): n is Object3D => n != null);
  }

  /** Put a bone at its rest rotation turned by `turns`, applied in order. */
  private pose(name: string | undefined, ...turns: Quaternion[]): void {
    const n = this.node(name);
    const rest = n && this.rest.get(n);
    if (!n || !rest) return;
    n.quaternion.copy(rest);
    for (const t of turns) n.quaternion.multiply(t);
  }

  /** Replace one source's asks and write every target it touched now or before. */
  private setChannel(name: keyof RealisticAvatar["channels"], next: Map<string, number>): void {
    const prev = this.channels[name];
    this.channels[name] = next;
    for (const key of new Set([...prev.keys(), ...next.keys()])) {
      let sum = 0;
      for (const c of Object.values(this.channels)) sum += c.get(key) ?? 0;
      for (const m of this.morphs.get(key) ?? []) m.mesh.morphTargetInfluences![m.index] = clamp01(sum);
    }
  }

  setVisemes(weights: VisemeWeights): void {
    const total = new Map<string, number>();
    for (const v of VISEMES) {
      const w = clamp01(weights[v] ?? 0);
      for (const [morph, k] of Object.entries(this.rig.visemes[v])) total.set(morph, (total.get(morph) ?? 0) + w * k);
    }
    this.setChannel("mouth", total);
    this.applied = Object.fromEntries(VISEMES.map((v) => [v, clamp01(weights[v] ?? 0)]));
  }

  appliedVisemes(): VisemeWeights {
    return { ...this.applied };
  }

  setBlink(amount: number): void {
    this.setChannel("blink", new Map(this.rig.blink.map((m) => [m, clamp01(amount)])));
  }

  setFace(face: FaceWeights): void {
    const total = new Map<string, number>();
    for (const [channel, morphs] of Object.entries(this.rig.face) as [keyof FaceWeights, Record<string, number>][]) {
      const w = clamp01(face[channel] ?? 0);
      for (const [morph, k] of Object.entries(morphs)) total.set(morph, (total.get(morph) ?? 0) + w * k);
    }
    this.setChannel("face", total);
  }

  setGaze(yaw: number, pitch: number): void {
    const g = this.rig.gaze;
    const r = this.rig.gazeRange;
    const turn = (v: number) => Math.min(1, Math.abs(v) / r);
    const next = new Map<string, number>();
    // yaw > 0 is toward the avatar's left: its left eye turns out, its right eye in
    next.set(yaw > 0 ? g.left.out : g.left.in, turn(yaw));
    next.set(yaw > 0 ? g.right.in : g.right.out, turn(yaw));
    for (const eye of [g.left, g.right]) next.set(pitch > 0 ? eye.down : eye.up, turn(pitch));
    this.setChannel("gaze", next);
  }

  setBreath(amount: number): void {
    this.breath = clamp01(amount);
    this.poseSpine();
  }

  setHeadPose(p: HeadPose): void {
    const a = this.rig.axes;
    this.pose(this.rig.bones.head, turn(a.headYaw, p.yaw), turn(a.headPitch, p.pitch), turn(a.headRoll, p.roll));
  }

  update(_dt: number): void {
    // No spring bones or physics to advance: every pose is set directly.
  }

  setHeadHidden(hidden: boolean): void {
    this.node(this.rig.bones.head)?.scale.setScalar(hidden ? 0.001 : 1);
  }

  /** Lean back by tipping the spine (VIK-106); the arms hang from it, so the hands come along. */
  setLean(amount: number): void {
    this.lean = clamp01(amount);
    this.poseSpine();
  }

  /** The spine's pose is the lean (back) and the breath (a little forward at the top of an in-breath), shared out over its bones. */
  private poseSpine(): void {
    const bones = this.rig.bones.spine;
    const tip = (-LEAN_BACK * this.lean + this.rig.breath * this.breath) / bones.length;
    for (const n of bones) this.pose(n, turn(this.rig.axes.headPitch, tip));
  }

  private get canSeat(): boolean {
    return this.node(this.rig.bones.hips) != null;
  }

  /**
   * Sit: thighs forward, shins down, the root lowered by `hipDrop` of the hips' standing height, upper arms down and forearms bent. `forward` has no
   * meaning for this rig (the forearm carries the reach). Call once, standing in the rest pose.
   */
  seat(pose?: SeatPose): boolean {
    if (!this.canSeat) return false;
    const hipDrop = pose?.hipDrop ?? DEFAULT_SEAT_POSE.hipDrop;
    const root = this.node(this.rig.bones.root);
    if (root?.parent && this.rootRest) {
      root.position.copy(this.rootRest); // from the rest position every time, so a second `seat()` does not sink further
      this.scene.updateMatrixWorld(true);
      const w = root.getWorldPosition(new Vector3());
      w.y -= hipDrop * this.standingHipsY;
      root.position.copy(root.parent.worldToLocal(w));
    }
    const swing = this.rig.axes.legSwing;
    for (const s of [this.rig.bones.left, this.rig.bones.right]) {
      this.pose(s.thigh, turn(swing, Math.PI / 2));
      this.pose(s.calf, turn(swing, -Math.PI / 2));
    }
    const arms = pose?.arms ?? DEFAULT_SEAT_POSE.arms;
    this.armBase = arms === "hang" ? undefined : { ...arms };
    this.poseArms(arms === "hang" ? { forward: 0, down: 0, elbow: 0 } : arms);
    this.scene.updateMatrixWorld(true);
    return true;
  }

  private poseArms(a: Arm): void {
    const { armDown, elbowBend } = this.rig.axes;
    for (const [s, sign] of [[this.rig.bones.left, 1], [this.rig.bones.right, -1]] as const) {
      this.pose(s.upperArm, turn(armDown, sign * a.down));
      this.pose(s.foreArm, turn(elbowBend, -a.elbow));
    }
  }

  canAct(): boolean {
    const b = this.rig.bones;
    return this.armBase !== undefined && [b.left.upperArm, b.right.upperArm, b.left.foreArm, b.right.foreArm].every((n) => this.node(n) != null);
  }

  setArmOffsets(o: ArmOffsets): void {
    const base = this.armBase;
    if (!base) return;
    const moved = [o.left, o.right].some((a) => a.forward !== 0 || a.down !== 0 || a.elbow !== 0);
    if (!moved && !this.armsMoved) return;
    this.armsMoved = moved;
    const { armDown, elbowBend } = this.rig.axes;
    for (const [s, sign, d] of [[this.rig.bones.left, 1, o.left], [this.rig.bones.right, -1, o.right]] as const) {
      this.pose(s.upperArm, turn(armDown, sign * (base.down + d.down)));
      this.pose(s.foreArm, turn(elbowBend, -(base.elbow + d.elbow)));
    }
  }

  /** The VRM bone names the shared seat helpers ask for, answered with this rig's bones. */
  private readonly boneOf: BoneOf = (name) => {
    const b = this.rig.bones;
    const side = name.startsWith("left") ? b.left : b.right;
    const map: Record<string, string> = { hips: b.hips, spine: b.spine[0]!, chest: b.spine[b.spine.length - 1]!, UpperArm: side.upperArm, LowerArm: side.foreArm, UpperLeg: side.thigh, LowerLeg: side.calf, Hand: side.hand };
    const key = name === "hips" || name === "spine" || name === "chest" ? name : name.replace(/^(left|right)/, "");
    return this.node(map[key]);
  };

  kneeReach(dirX: number, dirZ: number): number | undefined {
    this.scene.updateMatrixWorld(true);
    return kneeReach(this.boneOf, dirX, dirZ);
  }

  handHeight(): number | undefined {
    this.scene.updateMatrixWorld(true);
    return handHeight(this.boneOf);
  }

  framing(): AvatarFraming {
    this.scene.updateMatrixWorld(true);
    const headBone = this.node(this.rig.bones.head);
    const head = headBone ? headBone.getWorldPosition(new Vector3()) : new Vector3(0, this.rig.height * 0.88, 0);
    const eyes = [this.rig.bones.leftEye, this.rig.bones.rightEye].map((n) => this.node(n)).filter((n): n is Object3D => n != null).map((n) => n.getWorldPosition(new Vector3()).y);
    const [l, r] = [this.node(this.rig.bones.left.upperArm), this.node(this.rig.bones.right.upperArm)];
    const width = l && r ? Math.max(0.3, l.getWorldPosition(new Vector3()).distanceTo(r.getWorldPosition(new Vector3())) * 1.5) : 0.6;
    return {
      head: { x: head.x, y: head.y, z: head.z },
      top: head.y + this.rig.headTop,
      eyeLevel: eyes.length > 0 ? eyes.reduce((a, b) => a + b, 0) / eyes.length : head.y + 0.06,
      eyeBones: eyes.length > 0,
      width,
    };
  }
}

/**
 * Put the rig's texture files on an FBX's materials. FBX texture coordinates run bottom to top, so the images keep three.js's default `flipY`:
 * turning it off (right for glTF) leaves the face texture upside down, with the eyes and mouth in the wrong place (found in the VIK-161 spike).
 */
export async function applyTextures(root: Object3D, rig: RealisticRig, base: string): Promise<void> {
  const cache = new Map<string, Promise<Texture>>();
  const tex = (file: string, srgb: boolean) => {
    const key = `${file}|${srgb}`;
    if (!cache.has(key)) {
      cache.set(key, (/\.tga$/i.test(file) ? new TGALoader() : new TextureLoader()).loadAsync(base + encodeURIComponent(file)).then((t) => {
        if (srgb) t.colorSpace = SRGBColorSpace;
        return t;
      }));
    }
    return cache.get(key)!;
  };
  const jobs: Promise<void>[] = [];
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as (Material & Partial<MeshStandardMaterial>)[]) {
      const spec = rig.materials?.find((x) => new RegExp(x.match, "i").test(m.name));
      if (!spec) continue;
      jobs.push((async () => {
        m.map = await tex(spec.map, true);
        if (spec.normal) m.normalMap = await tex(spec.normal, false);
        if (spec.alpha) {
          m.transparent = true;
          m.alphaTest = 0.4;
          m.side = DoubleSide;
        }
        m.color?.set(0xffffff);
        m.needsUpdate = true;
      })());
    }
  });
  await Promise.all(jobs);
}
