/**
 * Where a person's eyes go when they are not told (VIK-170): rest on the listener with tiny movements (saccades), now and then glance away and
 * come back, and look up and aside while thinking. Angles are radians from straight ahead; `yaw` positive is the avatar's left, `pitch` positive is down.
 * `rand` is a seeded 0-to-1 source, so a run repeats.
 */
export class GazeDrift {
  yaw = 0;
  pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private fixationLeft: number;
  private awayIn: number;
  private awayLeft = 0;

  constructor(private readonly rand: () => number) {
    this.fixationLeft = this.fixation();
    this.awayIn = this.awayGap(false);
  }

  private fixation = () => 0.4 + this.rand() * 1.6;
  private awayGap = (thinking: boolean) => (thinking ? 1.5 + this.rand() * 2.5 : 5 + this.rand() * 7);
  private signed = (size: number) => (this.rand() < 0.5 ? -1 : 1) * size;

  update(dt: number, thinking = false): { yaw: number; pitch: number } {
    if (this.awayLeft > 0) {
      this.awayLeft -= dt;
      if (this.awayLeft <= 0) {
        this.targetYaw = 0;
        this.targetPitch = 0; // back to the listener
        this.fixationLeft = this.fixation();
      }
    } else {
      this.awayIn -= dt;
      this.fixationLeft -= dt;
      if (this.awayIn <= 0) {
        this.targetYaw = this.signed(0.18 + this.rand() * 0.12);
        this.targetPitch = thinking ? -(0.08 + this.rand() * 0.08) : this.signed(0.06 + this.rand() * 0.06); // thinking looks up
        this.awayLeft = 0.5 + this.rand() * 0.7;
        this.awayIn = this.awayGap(thinking);
      } else if (this.fixationLeft <= 0) {
        this.targetYaw = this.signed(this.rand() * 0.04);
        this.targetPitch = this.signed(this.rand() * 0.03);
        this.fixationLeft = this.fixation();
      }
    }
    const k = 1 - Math.exp(-dt / 0.04); // a saccade is quick
    this.yaw += (this.targetYaw - this.yaw) * k;
    this.pitch += (this.targetPitch - this.pitch) * k;
    return { yaw: this.yaw, pitch: this.pitch };
  }
}
