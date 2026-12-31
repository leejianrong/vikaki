import type { Object3D } from "three";
import type { ArmOffsets } from "./arm-act.ts";

/** The five mouth shapes every avatar type must support (VRM names; doodle avatars draw one sprite each). */
export const VISEMES = ["aa", "ih", "ou", "ee", "oh"] as const;
export type Viseme = (typeof VISEMES)[number];
export type VisemeWeights = Partial<Record<Viseme, number>>;

/** A face's expression in a few channels, each 0 to 1; a renderer maps them onto its own morph targets. */
export interface FaceWeights {
  browUp?: number;
  browDown?: number;
  smile?: number;
  frown?: number;
}

export interface HeadPose {
  yaw: number;
  pitch: number;
  roll: number;
}

/**
 * What lip sync and behaviour code may ask of an avatar. VRM is the first implementation;
 * sprite/doodle avatars can follow without touching lip sync or behaviour (ADR-0005).
 */
export interface AvatarRenderer {
  /** Mouth shape weights in [0, 1]. Unlisted visemes are set to 0. */
  setVisemes(weights: VisemeWeights): void;
  /** Eyelid closure in [0, 1]. */
  setBlink(amount: number): void;
  /** Head rotation in radians, relative to the rest pose. */
  setHeadPose(pose: HeadPose): void;
  /** Advance internal animation by `dt` seconds. */
  update(dt: number): void;
  /**
   * What the avatar is actually showing for each mouth shape after the last `update`, in [0, 1]. It can differ
   * from what was set when blends or overrides intervene. Optional: a renderer that cannot tell leaves it out.
   */
  appliedVisemes?(): VisemeWeights;
  /** True when the arms can act a decision (VIK-137): seated with arms that bend. Else the seat nods instead. */
  canAct?(): boolean;
  /** Move the arms from their seated pose by these changes to the seat-pose numbers (`forward`, `down`, `elbow`); all zero is the seated pose. */
  setArmOffsets?(offsets: ArmOffsets): void;
  /** Lean the body back, from 0 (upright) to 1 (as far as it goes), for a lean or a stretch (VIK-106). A model with no spine leaves it out. */
  setLean?(amount: number): void;
  /** Breathing, 0 (out) to 1 (in): a slow rise of the chest and shoulders. Cartoon avatars leave it out (VIK-170). */
  setBreath?(amount: number): void;
  /** Where the eyes look, in radians from straight ahead: `yaw` toward the avatar's left when positive, `pitch` down when positive. Needs eyes that move (VIK-170). */
  setGaze?(yaw: number, pitch: number): void;
  /** The face's resting expression, apart from the mouth shapes of speech: brows, smile, frown (VIK-170). */
  setFace?(face: FaceWeights): void;
  /** Hide or show the head, for a camera at this avatar's eyes (VIK-99). */
  setHeadHidden?(hidden: boolean): void;
}

/** Where things are on an avatar, in world units, for placing the camera and the manga symbols. */
export interface AvatarFraming {
  /** Centre of the head. */
  head: { x: number; y: number; z: number };
  /** Height of the top of the avatar, hat or hair included. */
  top: number;
  /** Height of the eyes (measured or estimated). */
  eyeLevel: number;
  /** False when `eyeLevel` is an estimate, not read from the model. */
  eyeBones: boolean;
  /** How much room the body needs beside another avatar: about shoulder to shoulder, not the span of outstretched arms. */
  width: number;
}

/**
 * An avatar the page can put on its stage: it has something to add to the three.js scene and can say where its head is.
 * Everything that is not VRM-specific about showing an avatar goes through this, so a 2D sprite renderer (a textured plane
 * that swaps mouth images) can stand in for `VrmAvatar` without touching the page, camera or symbols.
 */
export interface SceneAvatar extends AvatarRenderer {
  /** What to add to the scene. */
  readonly scene: Object3D;
  framing(): AvatarFraming;
  /** Sit (ADR-0019): legs, hips and arms for a seat at a table. Returns false when this avatar cannot, and the table view falls back to the row. */
  seat?(pose?: SeatPose): boolean;
  /** World height where the hands rest now, after `seat`, so the page can put the table top there. Undefined when it cannot say. */
  handHeight?(): number | undefined;
  /** Metres the knees are ahead of the hips along a floor direction: positive when the legs run under the table (a seated pose that bends the wrong way is negative). */
  kneeReach?(dirX: number, dirZ: number): number | undefined;
}

/** How an avatar sits (ADR-0019). The numbers belong to the avatar, so they live beside it in the personas file. */
export interface SeatPose {
  /** Arms forward, down and elbow-in, in radians. `"hang"` leaves them at the sides (a stick-armed model). Default: the spike's numbers. */
  arms?: { forward: number; down: number; elbow: number } | "hang";
  /** How far the hips drop, as a fraction of their standing height. Default 0.45. */
  hipDrop?: number;
}
