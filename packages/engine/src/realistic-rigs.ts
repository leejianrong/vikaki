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
  /** Local axes (right-handed turns that match VRM's pitch, yaw and roll). */
  axes: { headPitch: "X" | "Y" | "Z"; headYaw: "X" | "Y" | "Z"; headRoll: "X" | "Y" | "Z"; legSwing: "X" | "Y" | "Z"; armDown: "X" | "Y" | "Z"; elbowBend: "X" | "Y" | "Z" };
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
  // Biped bones lie along local X: Z nods, X turns, Y tilts. The legs swing about Z, the arms drop about Y and the elbows bend about Z.
  axes: { headPitch: "Z", headYaw: "X", headRoll: "Y", legSwing: "Z", armDown: "Y", elbowBend: "Z" },
  height: 1.75,
  headTop: 0.14,
};
