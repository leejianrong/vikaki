import { normaliseEmotion, type Emotion } from "@vikaki/protocol";
import type { FaceWeights } from "./renderer.ts";

const CHANNELS = ["browUp", "browDown", "smile", "frown"] as const;

/** The face of each emotion at full strength (VIK-170): the brows and cheeks a realistic face shows, on top of the eyelids and mouth the pose already sets. */
export const EMOTION_FACES: Record<Emotion, Required<FaceWeights>> = {
  neutral: { browUp: 0, browDown: 0, smile: 0, frown: 0 },
  happy: { browUp: 0.15, browDown: 0, smile: 0.35, frown: 0 },
  smug: { browUp: 0, browDown: 0.25, smile: 0.3, frown: 0 },
  worried: { browUp: 0.6, browDown: 0, smile: 0, frown: 0.25 },
  surprised: { browUp: 1, browDown: 0, smile: 0, frown: 0 },
  sad: { browUp: 0.45, browDown: 0, smile: 0, frown: 0.55 },
  angry: { browDown: 0.8, browUp: 0, smile: 0, frown: 0.3 },
};

/** Waiting for a reply: the brows lift a little. */
export const THINKING_FACE: Required<FaceWeights> = { browUp: 0.2, browDown: 0, smile: 0, frown: 0 };

/** The face for an emotion at an intensity from 0 to 1, linear from neutral. An unknown emotion is neutral. */
export function faceFor(emotion: string | undefined, intensity = 1): Required<FaceWeights> {
  const k = Number.isFinite(intensity) ? Math.min(1, Math.max(0, intensity)) : 1;
  const f = EMOTION_FACES[normaliseEmotion(emotion)];
  return { browUp: f.browUp * k, browDown: f.browDown * k, smile: f.smile * k, frown: f.frown * k };
}

/** Eases the face toward its target so an expression never snaps. */
export class FaceBlend {
  private face: Required<FaceWeights> = { ...EMOTION_FACES.neutral };

  update(dt: number, target: Required<FaceWeights>, ratePerSecond = 5): Required<FaceWeights> {
    const k = 1 - Math.exp(-ratePerSecond * Math.max(0, dt));
    for (const c of CHANNELS) this.face[c] += (target[c] - this.face[c]) * k;
    return { ...this.face };
  }
}
