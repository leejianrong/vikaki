import type { Viseme } from "./renderer.ts";

/**
 * What `RealisticAvatar` needs to know about a character's rig: bone and morph names, and which local axis does what. It is data, so another
 * asset with the same kind of rig (ARKit morphs, a Biped-style skeleton) is one more entry, not more code (VIK-168).
 */
export interface RealisticRig {
  /** Bone names (Three.js turns the spaces in a node name into underscores). */
  bones: {
    root: string;
    hips: string;
    spine: string[];
    head: string;
    leftEye?: string;
    rightEye?: string;
    left: { upperArm: string; foreArm: string; hand: string; thigh: string; calf: string };
    right: { upperArm: string; foreArm: string; hand: string; thigh: string; calf: string };
  };
  /** Our five mouth shapes as morph targets: each shape is a set of `morph name -> weight at full strength`. A name matches a target that ends with it. */
  visemes: Record<Viseme, Record<string, number>>;
  /** Morph targets that close the eyes. */
  blink: string[];
  /** Expression channels (brows, smile, frown) as morph targets, like `visemes`. */
  face: Record<"browUp" | "browDown" | "smile" | "frown", Record<string, number>>;
  /** Eye-look morphs per eye: turning toward the nose is `in`, away `out`. A full weight is a turn of `gazeRange` radians. */
  gaze: { left: { in: string; out: string; up: string; down: string }; right: { in: string; out: string; up: string; down: string } };
  gazeRange: number;
  /** How far the spine tips forward at the top of a breath, in radians, shared across the spine bones. */
  breath: number;
  /** Local axes (right-handed turns that match VRM's pitch, yaw and roll). */
  axes: { headPitch: "X" | "Y" | "Z"; headYaw: "X" | "Y" | "Z"; headRoll: "X" | "Y" | "Z"; legSwing: "X" | "Y" | "Z"; armDown: "X" | "Y" | "Z"; elbowBend: "X" | "Y" | "Z" };
  /**
   * Textures an FBX does not carry (FBX stores paths, not pixels): which file goes on which material, by a pattern on the material's name. A glTF
   * brings its own and leaves this out. `alpha` is a cut-out layer (hair, lashes, eyes) drawn on both faces.
   */
  materials?: { match: string; map: string; normal?: string; alpha?: boolean }[];
  /** Height of the model once scaled, in metres (a loader may leave it in centimetres). */
  height: number;
  /** From the head bone to the top of the hair, in metres at `height`. */
  headTop: number;
}

/** Microsoft Rocketbox `Business_Female_01` with the facial rig (MIT). Axes measured in spikes/realistic-cg (VIK-161). */
export const ROCKETBOX_RIG: RealisticRig = {
  bones: {
    root: "Bip01",
    hips: "Bip01_Pelvis",
    spine: ["Bip01_Spine", "Bip01_Spine1", "Bip01_Spine2"],
    head: "Bip01_Head",
    leftEye: "Bip01_LEye",
    rightEye: "Bip01_REye",
    left: { upperArm: "Bip01_L_UpperArm", foreArm: "Bip01_L_Forearm", hand: "Bip01_L_Hand", thigh: "Bip01_L_Thigh", calf: "Bip01_L_Calf" },
    right: { upperArm: "Bip01_R_UpperArm", foreArm: "Bip01_R_Forearm", hand: "Bip01_R_Hand", thigh: "Bip01_R_Thigh", calf: "Bip01_R_Calf" },
  },
  visemes: {
    aa: { AK_25_JawOpen: 0.6, AK_34_MouthLowerDownLeft: 0.3, AK_35_MouthLowerDownRight: 0.3 },
    ih: { AK_46_MouthStretchLeft: 0.35, AK_47_MouthStretchRight: 0.35, AK_25_JawOpen: 0.15, AK_44_MouthSmileLeft: 0.2, AK_45_MouthSmileRight: 0.2 },
    ou: { AK_38_MouthPucker: 0.9, AK_25_JawOpen: 0.25 },
    ee: { AK_44_MouthSmileLeft: 0.6, AK_45_MouthSmileRight: 0.6, AK_46_MouthStretchLeft: 0.3, AK_47_MouthStretchRight: 0.3, AK_25_JawOpen: 0.1 },
    oh: { AK_32_MouthFunnel: 0.6, AK_25_JawOpen: 0.35 },
  },
  blink: ["AK_09_EyeBlinkLeft", "AK_10_EyeBlinkRight"],
  face: {
    browUp: { AK_03_BrowInnerUp: 1, AK_04_BrowOuterUpLeft: 0.6, AK_05_BrowOuterUpRight: 0.6 },
    browDown: { AK_01_BrowDownLeft: 1, AK_02_BrowDownRight: 1 },
    smile: { AK_44_MouthSmileLeft: 1, AK_45_MouthSmileRight: 1, AK_07_CheekSquintLeft: 0.4, AK_08_CheekSquintRight: 0.4 },
    frown: { AK_30_MouthFrownLeft: 1, AK_31_MouthFrownRight: 1 },
  },
  gaze: {
    left: { in: "AK_13_EyeLookInLeft", out: "AK_15_EyeLookOutLeft", up: "AK_17_EyeLookUpLeft", down: "AK_11_EyeLookDownLeft" },
    right: { in: "AK_14_EyeLookInRight", out: "AK_16_EyeLookOutRight", up: "AK_18_EyeLookUpRight", down: "AK_12_EyeLookDownRight" },
  },
  gazeRange: 0.45,
  breath: 0.03,
  // Biped bones lie along local X: Z nods, X turns, Y tilts. The legs swing about Z, the arms drop about Y and the elbows bend about Z.
  axes: { headPitch: "Z", headYaw: "X", headRoll: "Y", legSwing: "Z", armDown: "Y", elbowBend: "Z" },
  materials: [
    { match: "opacity", map: "f014_opacity_color.tga", alpha: true },
    { match: "head", map: "f014_head_color.tga", normal: "f014_head_normal.tga" },
    { match: "body", map: "f014_body_color.tga", normal: "f014_body_normal.tga" },
  ],
  height: 1.75,
  headTop: 0.14,
};

/** The rigs a persona can name (`rig:` in the personas file). */
export const RIGS: Record<string, RealisticRig> = { rocketbox: ROCKETBOX_RIG };

/** The rig a persona names, or the first when it names none. Throws a message that lists the known ones. */
export function rigNamed(name: string | undefined): RealisticRig {
  if (name === undefined) return ROCKETBOX_RIG;
  const rig = RIGS[name];
  if (!rig) throw new Error(`unknown rig "${name}" (known: ${Object.keys(RIGS).join(", ")})`);
  return rig;
}
