import { Container, Sprite } from 'pixi.js';
import type { AssetLoader } from '../core/AssetLoader';
import type { EventBus } from '../core/EventBus';
import type { Ship } from '../entities/Ship';
import { Projectile, ProjectileKind } from '../entities/Projectile';
import { GAME_CONFIG } from '../config/GameConfig';
import type { Island } from '../map/Islands';

/**
 * CombatSystem
 *
 * Owns the list of live projectiles, spawns them, integrates their
 * motion, checks for hits against ships (plus island occlusion for
 * shells), and applies damage + status effects.
 *
 * It's also responsible for spawning visual effects: splashes,
 * explosions, muzzle-flashes and damage numbers. Everything the
 * player sees as a hit/miss originates here.
 */

export interface DamageNumber {
  x: number;
  y: number;
  amount: number;
  age: number;
  color: number;
}

export class CombatSystem {
  private projectiles: Projectile[] = [];
  private projectileContainer: Container = new Container();
  private effectsContainer: Container = new Container();
  private damageNumbers: DamageNumber[] = [];
  private nextProjectileId: number = 0;

  constructor(
    private readonly assets: AssetLoader,
    private readonly bus: EventBus,
  ) {}

  /** Provide the containers for rendering projectiles/effects. */
  attach(projectileLayer: Container, effectLayer: Container): void {
    this.projectileContainer = projectileLayer;
    this.effectsContainer = effectLayer;
  }

  /** Accessors for UI/other systems. */
  getProjectiles(): readonly Projectile[] {
    return this.projectiles;
  }
  getDamageNumbers(): readonly DamageNumber[] {
    return this.damageNumbers;
  }

  /**
   * Fire a main-battery salvo toward a target world position.
   * Handles dispersion based on the ship's current aim state.
   */
  fireMainBattery(ship: Ship, targetX: number, targetY: number, kind: ProjectileKind = 'he'): void {
    if (!ship.canFireMainGun()) return;
    ship.startMainGunReload();

    const baseHeading = Math.atan2(targetY - ship.y, targetX - ship.x);
    const distance = Math.hypot(targetX - ship.x, targetY - ship.y);
    const range = Math.min(ship.stats.mainGunRange, distance * 1.1 + 80);
    const dispersion = ship.getCurrentDispersion();
    const bow = ship.getBowPosition(6);

    this.spawnMuzzleFlash(bow.x, bow.y);
    this.assets.play('sfx.mainGun', 0.5);

    for (let i = 0; i < ship.stats.mainGunBarrels; i++) {
      const jitter = (Math.random() - 0.5) * dispersion * 2;
      const heading = (baseHeading + jitter) * (180 / Math.PI);
      const id = `p${this.nextProjectileId++}`;
      const projectile = new Projectile(
        {
          id,
          kind,
          ownerId: ship.id,
          ownerTeam: ship.team,
          x: bow.x + Math.cos(baseHeading) * (i * 4),
          y: bow.y + Math.sin(baseHeading) * (i * 4),
          heading,
          speed: GAME_CONFIG.combat.projectileSpeed,
          range,
          damage: ship.stats.mainGunDamage,
        },
        this.assets,
      );
      this.projectiles.push(projectile);
      this.projectileContainer.addChild(projectile.container);
    }
  }

  /**
   * Launch a torpedo salvo toward a target world position.
   * Only valid on destroyers (enforced by Ship.canFireTorpedo).
   */
  fireTorpedoes(ship: Ship, targetX: number, targetY: number): void {
    if (!ship.canFireTorpedo() || !ship.stats.torpedo) return;
    ship.startTorpedoReload();

    const torp = ship.stats.torpedo;
    const baseHeading = Math.atan2(targetY - ship.y, targetX - ship.x);
    const bow = ship.getBowPosition(GAME_CONFIG.combat.torpedoSpawnOffset);
    this.assets.play('sfx.torpedo', 0.5);

    // Fan out around the base heading.
    const half = (torp.count - 1) / 2;
    for (let i = 0; i < torp.count; i++) {
      const offset = (i - half) * torp.spread;
      const heading = (baseHeading + offset) * (180 / Math.PI);
      const id = `t${this.nextProjectileId++}`;
      const projectile = new Projectile(
        {
          id,
          kind: 'torpedo',
          ownerId: ship.id,
          ownerTeam: ship.team,
          x: bow.x,
          y: bow.y,
          heading,
          speed: torp.speed * GAME_CONFIG.knotToPixelsPerSecond,
          range: torp.range,
          damage: torp.damage,
        },
        this.assets,
      );
      this.projectiles.push(projectile);
      this.projectileContainer.addChild(projectile.container);
    }
  }

  /**
   * Per-frame simulation. Advances projectiles, tests hits, resolves
   * status effects on every ship.
   */
  update(dt: number, ships: Ship[], islands: Island[]): void {
    // Advance status effects.
    for (const ship of ships) {
      const events = ship.tickStatus(dt);
      for (const e of events) {
        if (e.damage <= 0) continue;
        this.bus.emit('damage:dealt', {
          targetId: ship.id,
          attackerId: e.attackerId,
          damage: e.damage,
          kind: e.kind,
          position: { x: ship.x, y: ship.y },
          isPlayerAttacker: false,
          isPlayerTarget: ship.team === 'player',
        });
      }
    }

    // Advance projectiles.
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      const alive = p.update(dt);

      // Check if we hit anything.
      let consumed = false;
      for (const ship of ships) {
        if (!ship.alive) continue;
        if (ship.team === p.ownerTeam) continue;
        const dx = ship.x - p.x;
        const dy = ship.y - p.y;
        const rSq = (ship.stats.hullRadius + 6) * (ship.stats.hullRadius + 6);
        if (dx * dx + dy * dy < rSq) {
          this.resolveHit(p, ship, ships);
          consumed = true;
          break;
        }
      }

      // Shells are occluded by islands only when near the ground
      // (end of arc). Torpedoes always block.
      if (!consumed) {
        for (const island of islands) {
          const dx = island.x - p.x;
          const dy = island.y - p.y;
          const rSq = island.radius * island.radius;
          if (dx * dx + dy * dy < rSq) {
            if (p.kind === 'torpedo' || p.getArcHeight() < 6) {
              this.spawnSplash(p.x, p.y, true);
              consumed = true;
              break;
            }
          }
        }
      }

      if (!alive) {
        // Out of range / landed.
        this.spawnSplash(p.x, p.y, false);
        consumed = true;
      }

      if (consumed) {
        p.container.parent?.removeChild(p.container);
        p.container.destroy({ children: true });
        this.projectiles.splice(i, 1);
      }
    }

    // Age damage numbers.
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const d = this.damageNumbers[i]!;
      d.age += dt;
      if (d.age > 1.4) this.damageNumbers.splice(i, 1);
    }
  }

  /** Clear all projectile state, typically on scene teardown. */
  reset(): void {
    for (const p of this.projectiles) {
      p.container.parent?.removeChild(p.container);
      p.container.destroy({ children: true });
    }
    this.projectiles = [];
    this.damageNumbers = [];
  }

  // --- internals -------------------------------------------------------

  private resolveHit(p: Projectile, target: Ship, allShips: Ship[]): void {
    // AP: check a simple ricochet angle based on impact normal vs heading.
    const impactAngle = Math.abs(
      this.angleDelta((p.heading * Math.PI) / 180, Math.atan2(target.y - p.y, target.x - p.x)),
    );
    let damage = p.damage;
    let kind: 'ap' | 'he' | 'torpedo' = p.kind;
    if (p.kind === 'ap' && impactAngle > GAME_CONFIG.combat.ricochetAngle) {
      damage = 0; // ricochet
    } else if (p.kind === 'he') {
      if (Math.random() < GAME_CONFIG.combat.fireChance) {
        target.ignite(p.ownerId);
      }
    } else if (p.kind === 'torpedo') {
      if (Math.random() < GAME_CONFIG.combat.floodChance) {
        target.flood(p.ownerId);
      }
    }

    const applied = target.takeDamage(damage, p.ownerId);

    // Award damage to attacker for XP.
    const attacker = allShips.find((s) => s.id === p.ownerId);
    if (attacker && applied > 0) attacker.addDamageDealt(applied);

    // Kill-feed on sink.
    if (!target.alive && attacker) {
      this.bus.emit('killfeed:entry', {
        message: `${attacker.displayName} sank ${target.displayName}`,
        attacker: attacker.id,
        victim: target.id,
      });
    }

    this.bus.emit('damage:dealt', {
      targetId: target.id,
      attackerId: p.ownerId,
      damage: applied,
      kind,
      position: { x: p.x, y: p.y },
      isPlayerAttacker: attacker?.team === 'player',
      isPlayerTarget: target.team === 'player',
    });

    // Visual effect.
    if (applied > 0) {
      this.spawnExplosion(p.x, p.y, p.kind === 'torpedo' ? 1.6 : 1.0);
      this.assets.play('sfx.explosion', p.kind === 'torpedo' ? 0.8 : 0.55);
      this.pushDamageNumber(
        p.x,
        p.y,
        applied,
        target.team === 'player' ? 0xff6565 : 0xffd166,
      );
    } else {
      this.spawnSplash(p.x, p.y, false);
    }
  }

  private angleDelta(a: number, b: number): number {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private spawnMuzzleFlash(x: number, y: number): void {
    const s = new Sprite(this.assets.getTexture('fx.muzzle'));
    s.anchor.set(0.5);
    s.x = x;
    s.y = y;
    s.alpha = 0.9;
    s.scale.set(0.7);
    this.effectsContainer.addChild(s);
    this.animateAndDrop(s, 0.25, 1.8);
  }

  private spawnSplash(x: number, y: number, deflected: boolean): void {
    const s = new Sprite(this.assets.getTexture('fx.splash'));
    s.anchor.set(0.5);
    s.x = x;
    s.y = y;
    s.alpha = 0.85;
    s.scale.set(deflected ? 0.4 : 0.8);
    this.effectsContainer.addChild(s);
    this.animateAndDrop(s, 0.55, 1.5);
    this.assets.play('sfx.splash', 0.25);
  }

  private spawnExplosion(x: number, y: number, scale: number): void {
    const s = new Sprite(this.assets.getTexture('fx.explosion'));
    s.anchor.set(0.5);
    s.x = x;
    s.y = y;
    s.alpha = 1;
    s.scale.set(0.6 * scale);
    this.effectsContainer.addChild(s);
    this.animateAndDrop(s, 0.6, 2.2 * scale);
  }

  private animateAndDrop(sprite: Sprite, duration: number, scaleTarget: number): void {
    const start = performance.now();
    const startScale = sprite.scale.x;
    const tick = () => {
      const t = (performance.now() - start) / (duration * 1000);
      if (t >= 1 || !sprite.parent) {
        sprite.parent?.removeChild(sprite);
        sprite.destroy();
        return;
      }
      sprite.alpha = Math.max(0, 1 - t);
      sprite.scale.set(startScale + (scaleTarget - startScale) * t);
      requestAnimationFrame(tick);
    };
    tick();
  }

  private pushDamageNumber(x: number, y: number, amount: number, color: number): void {
    this.damageNumbers.push({ x, y, amount: Math.round(amount), age: 0, color });
  }
}
