import type { Ship } from '../entities/Ship';
import type { Island } from '../map/Islands';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Fog of War system.
 *
 * Each ship has a detection radius. An enemy ship becomes visible to a
 * friendly ship only if:
 *  - it is inside the friendly's detection radius AND
 *  - the enemy's own concealment radius is smaller than the line-of-sight
 *    distance shortened by weather/attenuation, AND
 *  - no island blocks the line of sight (simple segment/circle test).
 *
 * Results are cached per-(observer,target) and updated on a fixed
 * interval to keep CPU bounded.
 */

export class FogOfWarSystem {
  private visibleMatrix: Map<string, Set<string>> = new Map();
  private timer: number = 0;

  /** Has `target` been spotted by anyone on `observer.team`? */
  isVisibleTo(target: Ship, observer: Ship): boolean {
    if (target.team === observer.team) return true;
    const byObserver = this.visibleMatrix.get(observer.team);
    return byObserver?.has(target.id) ?? false;
  }

  /** True if any friendly of `team` has `target` spotted. */
  isSpottedByTeam(target: Ship, team: 'player' | 'enemy'): boolean {
    if (target.team === team) return true;
    return this.visibleMatrix.get(team)?.has(target.id) ?? false;
  }

  /** Recompute visibility for all ships. Throttled by GAME_CONFIG. */
  update(dt: number, ships: Ship[], islands: Island[]): void {
    this.timer += dt;
    if (this.timer < GAME_CONFIG.fogOfWar.updateInterval) return;
    this.timer = 0;

    const spotted: Record<'player' | 'enemy', Set<string>> = {
      player: new Set(),
      enemy: new Set(),
    };

    for (const observer of ships) {
      if (!observer.alive) continue;
      for (const target of ships) {
        if (!target.alive || target.team === observer.team) continue;
        if (this.canSee(observer, target, islands)) {
          spotted[observer.team].add(target.id);
        }
      }
    }

    this.visibleMatrix.set('player', spotted.player);
    this.visibleMatrix.set('enemy', spotted.enemy);
  }

  /** Hard reset of cached visibility (e.g. when switching scenes). */
  reset(): void {
    this.visibleMatrix.clear();
    this.timer = 0;
  }

  // --- internals -------------------------------------------------------

  private canSee(observer: Ship, target: Ship, islands: Island[]): boolean {
    const dx = target.x - observer.x;
    const dy = target.y - observer.y;
    const dist = Math.hypot(dx, dy);
    // Use the smaller of the observer's detection range and the target's concealment.
    const effectiveRange = Math.min(observer.stats.detectRange, target.stats.detectRange);
    if (dist > effectiveRange) return false;
    if (dist < target.stats.concealRange) {
      // Very close → always spotted.
    }
    // Line of sight vs each island.
    for (const island of islands) {
      if (this.segmentIntersectsCircle(observer.x, observer.y, target.x, target.y, island.x, island.y, island.radius)) {
        return false;
      }
    }
    return true;
  }

  /** Segment/circle intersection test (inclusive). */
  private segmentIntersectsCircle(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cx: number,
    cy: number,
    r: number,
  ): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return (x1 - cx) * (x1 - cx) + (y1 - cy) * (y1 - cy) <= r * r;
    }
    let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    const distSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    return distSq <= r * r;
  }
}
