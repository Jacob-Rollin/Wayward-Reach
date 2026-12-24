/** Fixed-step accumulator for the headless 10Hz simulation tick. */
export class FixedStepClock {
  accumulator = 0;
  ticks = 0;
  private readonly step: number;
  private readonly maxSteps: number;

  constructor(step = 0.1, maxSteps = 3) {
    this.step = step;
    this.maxSteps = maxSteps;
  }

  /** Adds elapsed time, runs up to maxSteps, and returns the step count. */
  advance(dt: number): number {
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= this.step && steps < this.maxSteps) {
      this.accumulator -= this.step;
      steps += 1;
    }
    if (this.accumulator > this.step) this.accumulator = this.step;
    this.ticks += steps;
    return steps;
  }

  get alpha(): number {
    return Math.min(1, Math.max(0, this.accumulator / this.step));
  }

  reset(): void {
    this.accumulator = 0;
    this.ticks = 0;
  }
}
