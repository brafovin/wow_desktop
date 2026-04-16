import type { Ship } from '../entities/Ship';
import type { Island } from '../map/Islands';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Physics / movement system.
 *
 * Responsibilities:
 *  - Integrate ship velocity from rudder + throttle targets.
 *  - Clamp to the playable world bounds.
 *  - Handle circle-circle collision between ships and islands
 *    (bounces with speed loss).
 */

export interface Throttle {
  /** 0 to 4, matching naval telegraph: 0 stopped, 4 full ahead, -1 reverse. */
  target: number;
}

export class PhysicsSystem {
  private readonly throttles: Map<string, Throttle> = new Map();

  /** Minimum distance squared between ships to treat as colliding. */
  private collide(a: Ship, b: Ship): boolean {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const r = a.stats.hullRadius + b.stats.hullRadius;
    return dx * dx + dy * dy < r * r;
  }

  /** Register (or update) the throttle command for a ship. */
  setThrottleTarget(shipId: string, target: number): void {
    const t = Math.max(-1, Math.min(4, target));
    const existing = this.throttles.get(shipId);
    if (existing) existing.target = t;
    else this.throttles.set(shipId, { target: t });
  }

  getThrottle(shipId: string): number {
    return this.throttles.get(shipId)?.target ?? 0;
  }

  /** Apply a rudder input in [-1, 1]. */
  setRudder(ship: Ship, rudder: number): void {
    ship.movement.rudder = Math.max(-1, Math.min(1, rudder));
  }

  /**
   * Run the physics step for every ship + collisions.
   *
   * @param dt          Delta time in seconds.
   * @param ships       All ships to integrate.
   * @param islands     Static collision shapes.
   */
  update(dt: number, ships: Iterable<Ship>, islands: Iterable<Island>): void {
    for (const ship of ships) {
      if (!ship.alive) continue;

      // Target speed from telegraph.
      const throttle = this.getThrottle(ship.id);
      const targetSpeed =
        throttle >= 0
          ? (throttle / 4) * ship.movement.maxSpeed
          : -ship.stats.maxReverseSpeed;

      // Acceleration ramping.
      const delta = targetSpeed - ship.movement.speed;
      const step = ship.movement.acceleration * dt;
      if (Math.abs(delta) <= step) {
        ship.movement.speed = targetSpeed;
      } else {
        ship.movement.speed += Math.sign(delta) * step;
      }

      // Rudder turns the heading proportionally to current speed.
      const speedFactor = Math.min(
        1,
        Math.abs(ship.movement.speed) / Math.max(1, ship.movement.maxSpeed * 0.4),
      );
      const turnDeg = ship.movement.turningRadius * ship.movement.rudder * speedFactor * dt;
      ship.movement.heading = (ship.movement.heading + turnDeg + 360) % 360;

      // Move.
      const rad = (ship.movement.heading * Math.PI) / 180;
      const vel = ship.movement.speed * GAME_CONFIG.knotToPixelsPerSecond;
      const prevX = ship.x;
      const prevY = ship.y;
      ship.x += Math.cos(rad) * vel * dt;
      ship.y += Math.sin(rad) * vel * dt;

      // Clamp to world bounds.
      const margin = ship.stats.hullRadius;
      if (ship.x < margin || ship.x > GAME_CONFIG.world.width - margin) {
        ship.x = Math.max(margin, Math.min(GAME_CONFIG.world.width - margin, ship.x));
        ship.movement.speed *= 0.5;
      }
      if (ship.y < margin || ship.y > GAME_CONFIG.world.height - margin) {
        ship.y = Math.max(margin, Math.min(GAME_CONFIG.world.height - margin, ship.y));
        ship.movement.speed *= 0.5;
      }

      // Island collisions: treat as solid circles and bounce back.
      for (const island of islands) {
        const dx = ship.x - island.x;
        const dy = ship.y - island.y;
        const minDist = ship.stats.hullRadius + island.radius;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          // Push along the normal and bleed speed.
          const dist = Math.sqrt(distSq) || 1;
          const nx = dx / dist;
          const ny = dy / dist;
          ship.x = island.x + nx * minDist;
          ship.y = island.y + ny * minDist;
          ship.movement.speed *= 0.2;
          // Reset to prev to avoid micro-jitter when tangential.
          if (Math.hypot(ship.x - prevX, ship.y - prevY) < 0.01) {
            ship.x = prevX;
            ship.y = prevY;
          }
        }
      }
    }

    // Pair-wise ship collisions: symmetric push + speed bleed.
    const arr = [...ships];
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const a = arr[i]!;
        const b = arr[j]!;
        if (!a.alive || !b.alive) continue;
        if (!this.collide(a, b)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const overlap = a.stats.hullRadius + b.stats.hullRadius - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= (nx * overlap) / 2;
        a.y -= (ny * overlap) / 2;
        b.x += (nx * overlap) / 2;
        b.y += (ny * overlap) / 2;
        a.movement.speed *= 0.5;
        b.movement.speed *= 0.5;
      }
    }
  }
}
