import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { AssetLoader, SpriteKey } from '../core/AssetLoader';
import type { EventBus } from '../core/EventBus';
import { GAME_CONFIG } from '../config/GameConfig';
import { SHIP_CONFIG, ShipClass, ShipStats } from '../config/ShipConfig';

/**
 * Status effects currently afflicting a ship.
 */
export interface StatusEffect {
  kind: 'fire' | 'flood';
  remainingTime: number;
  dps: number;
  attackerId: string | null;
}

export type Team = 'player' | 'enemy';

export interface ShipMovement {
  speed: number;
  maxSpeed: number;
  acceleration: number;
  turningRadius: number;
  heading: number;
  rudder: number;
}

export interface ShipHitZone {
  kind: 'hull' | 'superstructure' | 'engineRoom';
  /** Fractional HP contribution 0-1; pure cosmetic for now. */
  integrity: number;
}

/**
 * Base Ship entity.
 *
 * Tracks movement, combat state, and owns the Pixi.js display object
 * representing the vessel on screen. Rendering is kept to a minimal
 * update() called by the scene so logic stays testable in isolation.
 */
export class Ship {
  readonly id: string;
  readonly team: Team;
  readonly shipClass: ShipClass;
  readonly stats: ShipStats;
  readonly displayName: string;

  /** World-space position. */
  x: number;
  y: number;

  /** Movement component (config-driven). */
  readonly movement: ShipMovement;

  /** Current hit points, clamped to [0, stats.hp]. */
  hp: number;
  /** Whether the ship has been destroyed. */
  alive: boolean = true;
  /** Sinking animation time tracker (seconds). Null while afloat. */
  sinkTimer: number | null = null;
  /** Total sinking animation duration. */
  readonly sinkDuration = 3;

  /** Main battery reload timer (seconds remaining). */
  mainGunCooldown: number = 0;
  /** Torpedo reload timer (seconds remaining). */
  torpedoCooldown: number = 0;
  /** Time aiming the main battery, for dispersion calculations. */
  aimTime: number = 0;
  /** Sub-zones for bookkeeping (framework-ready; not deeply modelled yet). */
  readonly zones: Record<ShipHitZone['kind'], ShipHitZone>;
  /** Active status effects (fires/floods). */
  readonly statusEffects: StatusEffect[] = [];
  /** The AI's current visible target, if any. */
  aiTargetId: string | null = null;

  /** Pixi display hierarchy owned by this ship. */
  readonly container: Container = new Container();
  private readonly hullSprite: Sprite;
  private readonly selectionRing: Graphics = new Graphics();
  private readonly hpBar: Graphics = new Graphics();
  private readonly nameLabel: Text;
  private readonly fireSprite: Sprite;
  private readonly floodIndicator: Graphics = new Graphics();

  private cumulativeDamage: number = 0;

  constructor(
    params: {
      id: string;
      team: Team;
      shipClass: ShipClass;
      x: number;
      y: number;
      heading?: number;
      displayName?: string;
    },
    private readonly assets: AssetLoader,
    private readonly bus: EventBus,
  ) {
    this.id = params.id;
    this.team = params.team;
    this.shipClass = params.shipClass;
    this.stats = SHIP_CONFIG[params.shipClass];
    this.displayName = params.displayName ?? this.stats.displayName;
    this.x = params.x;
    this.y = params.y;
    this.hp = this.stats.hp;

    this.movement = {
      speed: 0,
      maxSpeed: this.stats.maxSpeed,
      acceleration: this.stats.acceleration,
      turningRadius: this.stats.turningRate,
      heading: params.heading ?? 0,
      rudder: 0,
    };

    this.zones = {
      hull: { kind: 'hull', integrity: 1 },
      superstructure: { kind: 'superstructure', integrity: 1 },
      engineRoom: { kind: 'engineRoom', integrity: 1 },
    };

    // Build visual hierarchy.
    const textureKey: SpriteKey = `ship.${params.shipClass}` as SpriteKey;
    this.hullSprite = new Sprite(this.assets.getTexture(textureKey));
    this.hullSprite.anchor.set(0.5);

    this.fireSprite = new Sprite(this.assets.getTexture('fx.fire'));
    this.fireSprite.anchor.set(0.5);
    this.fireSprite.visible = false;
    this.fireSprite.alpha = 0.9;

    this.nameLabel = new Text({
      text: this.displayName,
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 12,
        fill: params.team === 'player' ? GAME_CONFIG.colors.teamPlayer : GAME_CONFIG.colors.teamEnemy,
        stroke: { color: 0x000000, width: 2 },
      },
    });
    this.nameLabel.anchor.set(0.5, 1);
    this.nameLabel.y = -(this.stats.hullRadius + 18);

    this.container.addChild(this.selectionRing);
    this.container.addChild(this.hullSprite);
    this.container.addChild(this.fireSprite);
    this.container.addChild(this.hpBar);
    this.container.addChild(this.nameLabel);
    this.container.addChild(this.floodIndicator);
    this.syncTransform();
  }

  /** Read-only cumulative damage this ship has dealt. Not its own HP loss. */
  get damageDealt(): number {
    return this.cumulativeDamage;
  }

  addDamageDealt(amount: number): void {
    this.cumulativeDamage += amount;
  }

  /**
   * Apply damage to the ship.
   * Returns the actual amount subtracted (clamped).
   */
  takeDamage(amount: number, attackerId: string | null): number {
    if (!this.alive) return 0;
    const applied = Math.min(this.hp, Math.max(0, amount));
    this.hp -= applied;

    // Very simple zone integrity reduction. Framework-grade placeholder.
    const zoneKeys: ShipHitZone['kind'][] = ['hull', 'superstructure', 'engineRoom'];
    const zone = zoneKeys[Math.floor(Math.random() * zoneKeys.length)];
    const z = this.zones[zone!]!;
    z.integrity = Math.max(0, z.integrity - applied / this.stats.hp);

    if (this.hp <= 0) {
      this.alive = false;
      this.sinkTimer = 0;
      this.bus.emit('ship:sunk', {
        shipId: this.id,
        shipName: this.displayName,
        killerId: attackerId,
        wasPlayer: this.team === 'player',
      });
    }
    return applied;
  }

  /** Try to start a fire on this ship. No-op if already burning. */
  ignite(attackerId: string | null): void {
    if (!this.alive) return;
    const existing = this.statusEffects.find((s) => s.kind === 'fire');
    if (existing) {
      existing.remainingTime = GAME_CONFIG.combat.fireDurationSeconds;
      return;
    }
    this.statusEffects.push({
      kind: 'fire',
      remainingTime: GAME_CONFIG.combat.fireDurationSeconds,
      dps: GAME_CONFIG.combat.fireDps,
      attackerId,
    });
  }

  /** Try to start flooding on this ship. */
  flood(attackerId: string | null): void {
    if (!this.alive) return;
    const existing = this.statusEffects.find((s) => s.kind === 'flood');
    if (existing) {
      existing.remainingTime = GAME_CONFIG.combat.floodDurationSeconds;
      return;
    }
    this.statusEffects.push({
      kind: 'flood',
      remainingTime: GAME_CONFIG.combat.floodDurationSeconds,
      dps: GAME_CONFIG.combat.floodDps,
      attackerId,
    });
  }

  /**
   * Per-frame status effect resolution.
   * Called by CombatSystem to keep damage flow on a single path.
   */
  tickStatus(dt: number): { attackerId: string | null; damage: number; kind: 'fire' | 'flood' }[] {
    const results: { attackerId: string | null; damage: number; kind: 'fire' | 'flood' }[] = [];
    if (!this.alive) return results;

    for (let i = this.statusEffects.length - 1; i >= 0; i--) {
      const s = this.statusEffects[i]!;
      const damage = s.dps * dt;
      this.hp = Math.max(0, this.hp - damage);
      results.push({ attackerId: s.attackerId, damage, kind: s.kind });
      s.remainingTime -= dt;
      if (s.remainingTime <= 0) this.statusEffects.splice(i, 1);
    }

    if (this.hp <= 0 && this.alive) {
      this.alive = false;
      this.sinkTimer = 0;
      const killer = this.statusEffects[0]?.attackerId ?? null;
      this.bus.emit('ship:sunk', {
        shipId: this.id,
        shipName: this.displayName,
        killerId: killer,
        wasPlayer: this.team === 'player',
      });
    }
    return results;
  }

  /** Progress sinking animation (if applicable). Returns true if fully gone. */
  tickSinking(dt: number): boolean {
    if (this.alive || this.sinkTimer === null) return false;
    this.sinkTimer += dt;
    const t = Math.min(1, this.sinkTimer / this.sinkDuration);
    this.container.alpha = 1 - t;
    this.container.rotation += (dt * (0.7 + t)) * (this.team === 'player' ? -1 : 1) * 0.5;
    this.hullSprite.scale.set(1 - t * 0.25);
    return this.sinkTimer >= this.sinkDuration;
  }

  /** Is a shell allowed to fire? Updates cooldown internally. */
  canFireMainGun(): boolean {
    return this.alive && this.mainGunCooldown <= 0;
  }

  /** Call when a main-battery salvo is triggered. Resets cooldown + dispersion. */
  startMainGunReload(): void {
    this.mainGunCooldown = this.stats.mainGunReload;
    this.aimTime = 0;
  }

  /** Is a torpedo ready to launch? */
  canFireTorpedo(): boolean {
    return this.alive && this.stats.torpedo !== undefined && this.torpedoCooldown <= 0;
  }

  startTorpedoReload(): void {
    if (!this.stats.torpedo) return;
    this.torpedoCooldown = this.stats.torpedo.reload;
  }

  /** Frame update for cooldowns and aim dispersion. */
  tickCooldowns(dt: number, isAiming: boolean): void {
    if (!this.alive) return;
    if (this.mainGunCooldown > 0) this.mainGunCooldown = Math.max(0, this.mainGunCooldown - dt);
    if (this.torpedoCooldown > 0) this.torpedoCooldown = Math.max(0, this.torpedoCooldown - dt);
    this.aimTime = isAiming ? Math.min(GAME_CONFIG.combat.aimTime, this.aimTime + dt) : Math.max(0, this.aimTime - dt);
  }

  /** Current bullet dispersion [radians], based on aim time. */
  getCurrentDispersion(): number {
    const t = this.aimTime / GAME_CONFIG.combat.aimTime;
    return (
      GAME_CONFIG.combat.dispersionMax -
      (GAME_CONFIG.combat.dispersionMax - GAME_CONFIG.combat.dispersionMin) * t
    );
  }

  /** Push current logical state to Pixi. */
  syncTransform(): void {
    this.container.x = this.x;
    this.container.y = this.y;
    this.container.rotation = (this.movement.heading * Math.PI) / 180;

    // HP bar.
    this.hpBar.clear();
    if (this.alive) {
      const w = this.stats.hullRadius * 2;
      const h = 4;
      const pct = Math.max(0, this.hp / this.stats.hp);
      this.hpBar.rect(-w / 2, -this.stats.hullRadius - 10, w, h).fill({ color: 0x000000, alpha: 0.5 });
      this.hpBar
        .rect(-w / 2, -this.stats.hullRadius - 10, w * pct, h)
        .fill({
          color:
            this.team === 'player' ? GAME_CONFIG.colors.teamPlayer : GAME_CONFIG.colors.teamEnemy,
        });
    }

    // Fire sprite.
    const burning = this.statusEffects.some((s) => s.kind === 'fire');
    this.fireSprite.visible = burning && this.alive;
    if (burning) {
      this.fireSprite.scale.set(0.7 + Math.random() * 0.5);
      this.fireSprite.alpha = 0.7 + Math.random() * 0.3;
    }

    // Flood droplets indicator.
    this.floodIndicator.clear();
    const flooding = this.statusEffects.some((s) => s.kind === 'flood');
    if (flooding && this.alive) {
      for (let i = 0; i < 3; i++) {
        this.floodIndicator
          .circle(-10 + i * 10, this.stats.hullRadius + 4 + (i % 2) * 3, 2)
          .fill({ color: 0x77c4ff, alpha: 0.9 });
      }
    }
  }

  /** Display the selection ring under the player ship. */
  setSelected(selected: boolean): void {
    this.selectionRing.clear();
    if (!selected) return;
    this.selectionRing
      .circle(0, 0, this.stats.hullRadius + 12)
      .stroke({ color: GAME_CONFIG.colors.hudPrimary, width: 2, alpha: 0.7 });
  }

  /** Absolute bow position (tip of the hull) in world space. */
  getBowPosition(offset: number = 0): { x: number; y: number } {
    const rad = (this.movement.heading * Math.PI) / 180;
    const d = this.stats.hullRadius + offset;
    return { x: this.x + Math.cos(rad) * d, y: this.y + Math.sin(rad) * d };
  }
}
