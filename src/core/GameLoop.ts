/**
 * requestAnimationFrame-driven game loop with delta-time.
 *
 * - Clamps delta-time to avoid the "spiral of death" after tab switches.
 * - Separates `update` (fixed logic tick available on top) from `render`
 *   hooks so scenes don't have to care about timing mechanics.
 */

export type TickCallback = (dt: number, totalTime: number) => void;

export interface GameLoopOptions {
  /** Max delta in seconds that will be passed to update callbacks. */
  maxDelta?: number;
}

export class GameLoop {
  private readonly updateCallbacks: Set<TickCallback> = new Set();
  private readonly renderCallbacks: Set<TickCallback> = new Set();
  private readonly maxDelta: number;

  private rafHandle: number | null = null;
  private lastTimestamp: number = 0;
  private totalTime: number = 0;
  private running: boolean = false;
  private paused: boolean = false;

  constructor(options: GameLoopOptions = {}) {
    this.maxDelta = options.maxDelta ?? 1 / 15; // cap at 15 fps minimum
  }

  /** Register an update callback. Returns an unsubscribe function. */
  onUpdate(cb: TickCallback): () => void {
    this.updateCallbacks.add(cb);
    return () => this.updateCallbacks.delete(cb);
  }

  /** Register a post-update render callback. */
  onRender(cb: TickCallback): () => void {
    this.renderCallbacks.add(cb);
    return () => this.renderCallbacks.delete(cb);
  }

  /** True if the loop is running and not paused. */
  isRunning(): boolean {
    return this.running && !this.paused;
  }

  /** Start the RAF loop. Idempotent. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.lastTimestamp = performance.now();
    this.schedule();
  }

  /** Stop the loop entirely. Call on app shutdown / scene teardown. */
  stop(): void {
    this.running = false;
    if (this.rafHandle !== null) {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
  }

  /** Pause update callbacks while keeping render running (e.g. pause menu). */
  pause(): void {
    this.paused = true;
  }

  /** Resume from pause. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    // Reset timestamp so we don't accrue a massive dt.
    this.lastTimestamp = performance.now();
  }

  /** Current total elapsed game time in seconds. */
  getTotalTime(): number {
    return this.totalTime;
  }

  private schedule(): void {
    this.rafHandle = requestAnimationFrame((t) => this.tick(t));
  }

  private tick(timestamp: number): void {
    if (!this.running) return;

    const rawDelta = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDelta, this.maxDelta);

    if (!this.paused && dt > 0) {
      this.totalTime += dt;
      for (const cb of this.updateCallbacks) {
        cb(dt, this.totalTime);
      }
    }

    for (const cb of this.renderCallbacks) {
      cb(dt, this.totalTime);
    }

    this.schedule();
  }
}
