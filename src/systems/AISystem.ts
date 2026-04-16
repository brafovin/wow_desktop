import type { Ship } from '../entities/Ship';
import type { PhysicsSystem } from './PhysicsSystem';
import type { CombatSystem } from './CombatSystem';
import type { FogOfWarSystem } from './FogOfWar';
import type { Island } from '../map/Islands';

/**
 * Simple state-machine AI for bot ships.
 *
 * States:
 *  - PATROL  : sail a scripted waypoint route.
 *  - CHASE   : target is spotted — close distance.
 *  - ATTACK  : inside optimal range — hold distance, fire.
 *  - RETREAT : HP too low — break off.
 */

export type AIState = 'patrol' | 'chase' | 'attack' | 'retreat';

interface AIMemory {
  state: AIState;
  waypoints: { x: number; y: number }[];
  waypointIndex: number;
  retargetTimer: number;
  firingTimer: number;
}

export class AISystem {
  private memory: Map<string, AIMemory> = new Map();

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly combat: CombatSystem,
    private readonly fog: FogOfWarSystem,
  ) {}

  /** Initialize a bot with a random patrol path. */
  registerBot(ship: Ship, worldWidth: number, worldHeight: number): void {
    const waypoints = Array.from({ length: 4 }, () => ({
      x: 300 + Math.random() * (worldWidth - 600),
      y: 300 + Math.random() * (worldHeight - 600),
    }));
    this.memory.set(ship.id, {
      state: 'patrol',
      waypoints,
      waypointIndex: 0,
      retargetTimer: 0,
      firingTimer: 0,
    });
  }

  /** Remove a bot's memory (when sunk, or during teardown). */
  unregister(shipId: string): void {
    this.memory.delete(shipId);
  }

  /** Get a bot's current state. Useful for debug overlays. */
  getState(shipId: string): AIState | undefined {
    return this.memory.get(shipId)?.state;
  }

  /** Main per-frame tick. */
  update(dt: number, ships: Ship[], islands: Island[]): void {
    for (const ship of ships) {
      if (ship.team !== 'enemy' || !ship.alive) continue;
      const mem = this.memory.get(ship.id);
      if (!mem) continue;

      mem.retargetTimer = Math.max(0, mem.retargetTimer - dt);
      mem.firingTimer = Math.max(0, mem.firingTimer - dt);

      const target = this.findTarget(ship, ships);
      this.transition(ship, mem, target);

      switch (mem.state) {
        case 'patrol':
          this.runPatrol(dt, ship, mem);
          break;
        case 'chase':
          if (target) this.runChase(dt, ship, target);
          break;
        case 'attack':
          if (target) this.runAttack(dt, ship, target, mem);
          break;
        case 'retreat':
          this.runRetreat(dt, ship);
          break;
      }

      // Ensure bots keep aiming so their dispersion tightens.
      ship.tickCooldowns(dt, mem.state === 'attack');
      // Lightweight "avoid island" nudge: steer away if about to hit one.
      this.avoidIslands(ship, islands);
    }
  }

  // --- helpers ---------------------------------------------------------

  private findTarget(self: Ship, ships: Ship[]): Ship | null {
    // Prefer the player, but only if they're spotted.
    let best: Ship | null = null;
    let bestDist = Infinity;
    for (const other of ships) {
      if (other.team === self.team) continue;
      if (!other.alive) continue;
      if (!this.fog.isVisibleTo(other, self)) continue;
      const d = Math.hypot(other.x - self.x, other.y - self.y);
      if (d < bestDist) {
        bestDist = d;
        best = other;
      }
    }
    self.aiTargetId = best?.id ?? null;
    return best;
  }

  private transition(ship: Ship, mem: AIMemory, target: Ship | null): void {
    const hpPct = ship.hp / ship.stats.hp;
    if (hpPct < 0.2) {
      mem.state = 'retreat';
      return;
    }
    if (!target) {
      mem.state = 'patrol';
      return;
    }
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    const optimal = ship.stats.mainGunRange * 0.85;
    if (dist > ship.stats.mainGunRange * 1.1) mem.state = 'chase';
    else if (Math.abs(dist - optimal) < 180) mem.state = 'attack';
    else if (dist < optimal * 0.6) mem.state = 'chase'; // need to back off; still chase logic covers repositioning
    else mem.state = 'attack';
  }

  private runPatrol(_dt: number, ship: Ship, mem: AIMemory): void {
    const wp = mem.waypoints[mem.waypointIndex]!;
    if (Math.hypot(wp.x - ship.x, wp.y - ship.y) < 80) {
      mem.waypointIndex = (mem.waypointIndex + 1) % mem.waypoints.length;
    }
    this.steerTo(ship, wp.x, wp.y);
    this.physics.setThrottleTarget(ship.id, 2); // half ahead
  }

  private runChase(_dt: number, ship: Ship, target: Ship): void {
    this.steerTo(ship, target.x, target.y);
    this.physics.setThrottleTarget(ship.id, 4);
  }

  private runAttack(_dt: number, ship: Ship, target: Ship, mem: AIMemory): void {
    // Circle strafe: steer perpendicular-ish so broadsides line up.
    const toTargetAngle = Math.atan2(target.y - ship.y, target.x - ship.x);
    const optimal = ship.stats.mainGunRange * 0.85;
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    const sidestep = dist > optimal ? -0.1 : 0.6;
    const desired = toTargetAngle + sidestep * Math.PI;
    this.steerToAngle(ship, desired);
    this.physics.setThrottleTarget(ship.id, 3);

    if (mem.firingTimer <= 0 && ship.canFireMainGun()) {
      // Account for target motion for a lead-shot.
      const travelTime = dist / 650; // CombatSystem.projectileSpeed
      const rad = (target.movement.heading * Math.PI) / 180;
      const leadX =
        target.x + Math.cos(rad) * target.movement.speed * 3 * travelTime;
      const leadY =
        target.y + Math.sin(rad) * target.movement.speed * 3 * travelTime;
      this.combat.fireMainBattery(ship, leadX, leadY, 'he');
      mem.firingTimer = 0.2; // brief "just fired" pause
    }
  }

  private runRetreat(_dt: number, ship: Ship): void {
    // Flee toward the nearest world corner.
    const corners = [
      { x: 200, y: 200 },
      { x: 3896, y: 200 },
      { x: 200, y: 3896 },
      { x: 3896, y: 3896 },
    ];
    let best = corners[0]!;
    let bestDist = Infinity;
    for (const c of corners) {
      const d = Math.hypot(c.x - ship.x, c.y - ship.y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    this.steerTo(ship, best.x, best.y);
    this.physics.setThrottleTarget(ship.id, 4);
  }

  private steerTo(ship: Ship, x: number, y: number): void {
    this.steerToAngle(ship, Math.atan2(y - ship.y, x - ship.x));
  }

  private steerToAngle(ship: Ship, desiredRad: number): void {
    const current = (ship.movement.heading * Math.PI) / 180;
    let d = desiredRad - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    // Rudder is proportional to the angular error.
    this.physics.setRudder(ship, Math.max(-1, Math.min(1, d * 2.5)));
  }

  private avoidIslands(ship: Ship, islands: Island[]): void {
    for (const island of islands) {
      const dx = island.x - ship.x;
      const dy = island.y - ship.y;
      const dist = Math.hypot(dx, dy);
      const danger = island.radius + ship.stats.hullRadius * 2 + 40;
      if (dist < danger) {
        // Steer away from the island.
        const awayAngle = Math.atan2(-dy, -dx);
        this.steerToAngle(ship, awayAngle);
        return;
      }
    }
  }
}
