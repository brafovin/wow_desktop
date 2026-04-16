import { Container, Graphics, Sprite } from 'pixi.js';
import type { AssetLoader } from '../core/AssetLoader';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Projectile base — covers shells (HE/AP) and torpedoes.
 *
 * The system layer is responsible for spawning, advancing and
 * destroying projectiles. Projectile just bundles the data and the
 * Pixi display object.
 */

export type ProjectileKind = 'ap' | 'he' | 'torpedo';

export interface ProjectileParams {
  id: string;
  kind: ProjectileKind;
  ownerId: string;
  ownerTeam: 'player' | 'enemy';
  x: number;
  y: number;
  heading: number;
  speed: number;
  range: number;
  damage: number;
  /** For shells: how high the apex of the arc sits, in arbitrary units. */
  arcPeak?: number;
}

export class Projectile {
  readonly id: string;
  readonly kind: ProjectileKind;
  readonly ownerId: string;
  readonly ownerTeam: 'player' | 'enemy';
  readonly damage: number;

  /** Remaining travel distance before auto-expiring. */
  remainingRange: number;
  /** Total travel distance (for arc interpolation). */
  readonly totalRange: number;
  /** Speed in world pixels per second. */
  speed: number;
  /** Heading in degrees. */
  heading: number;
  x: number;
  y: number;

  /** Apex of the shell's visual arc. Not used for torpedoes. */
  readonly arcPeak: number;

  /** Pixi display containers. */
  readonly container: Container = new Container();
  private readonly sprite: Sprite;
  private readonly shadow: Graphics = new Graphics();
  private readonly trail: Graphics = new Graphics();

  /** Trail history for torpedo wake. */
  private readonly trailPoints: { x: number; y: number; age: number }[] = [];

  constructor(params: ProjectileParams, private readonly assets: AssetLoader) {
    this.id = params.id;
    this.kind = params.kind;
    this.ownerId = params.ownerId;
    this.ownerTeam = params.ownerTeam;
    this.damage = params.damage;
    this.remainingRange = params.range;
    this.totalRange = params.range;
    this.speed = params.speed;
    this.heading = params.heading;
    this.x = params.x;
    this.y = params.y;
    this.arcPeak = params.arcPeak ?? params.range * GAME_CONFIG.combat.shellArcHeightFactor;

    const tex =
      params.kind === 'torpedo'
        ? this.assets.getTexture('projectile.torpedo')
        : this.assets.getTexture('projectile.shell');
    this.sprite = new Sprite(tex);
    this.sprite.anchor.set(0.5);

    // Order: shadow below, trail below, sprite on top.
    this.container.addChild(this.shadow);
    this.container.addChild(this.trail);
    this.container.addChild(this.sprite);
    this.syncTransform();
  }

  /** Progress a single frame. Returns true if still alive. */
  update(dt: number): boolean {
    const rad = (this.heading * Math.PI) / 180;
    const step = this.speed * dt;
    this.x += Math.cos(rad) * step;
    this.y += Math.sin(rad) * step;
    this.remainingRange -= step;

    if (this.kind === 'torpedo') {
      this.trailPoints.push({ x: this.x, y: this.y, age: 0 });
      for (const p of this.trailPoints) p.age += dt;
      while (this.trailPoints.length > 36) this.trailPoints.shift();
    }

    this.syncTransform();
    return this.remainingRange > 0;
  }

  /** Fraction of flight completed: 0 at spawn, 1 at end-of-range. */
  getFlightProgress(): number {
    return 1 - Math.max(0, this.remainingRange / this.totalRange);
  }

  /**
   * Visual height above sea-level for shells. Draws an arc where 0
   * means "just splashed" and 1 means "at apex".
   */
  getArcHeight(): number {
    if (this.kind === 'torpedo') return 0;
    const p = this.getFlightProgress();
    return Math.sin(p * Math.PI) * this.arcPeak;
  }

  private syncTransform(): void {
    this.container.x = this.x;
    this.container.y = this.y;
    this.container.rotation = (this.heading * Math.PI) / 180;

    if (this.kind === 'torpedo') {
      // Draw the wake.
      this.trail.clear();
      for (let i = 1; i < this.trailPoints.length; i++) {
        const a = this.trailPoints[i - 1]!;
        const b = this.trailPoints[i]!;
        const alpha = Math.max(0, 0.35 - b.age * 0.2);
        if (alpha <= 0) continue;
        // World-space line; we convert via container's inverse transform.
        this.trail
          .moveTo(a.x - this.x, a.y - this.y)
          .lineTo(b.x - this.x, b.y - this.y)
          .stroke({ color: 0xffffff, width: 2, alpha });
      }
      // Torpedoes don't arc.
      this.sprite.position.set(0, 0);
      this.shadow.clear();
    } else {
      const h = this.getArcHeight();
      this.sprite.position.set(0, -h);
      this.sprite.scale.set(1 + h * 0.004);
      // Simple shadow on the water.
      this.shadow.clear();
      this.shadow
        .ellipse(0, 0, 4 + h * 0.03, 2 + h * 0.015)
        .fill({ color: 0x000000, alpha: 0.35 });
    }
  }
}
