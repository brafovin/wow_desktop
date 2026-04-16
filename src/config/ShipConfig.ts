/**
 * Ship balancing definitions.
 *
 * These values are authoritative and drive every in-game ship.
 * They're referenced by the entities layer (Ship.ts et al.) as well as
 * by UI screens (HangarScene) for displaying stats.
 */

export type ShipClass = 'battleship' | 'cruiser' | 'destroyer';

export interface ShipStats {
  /** Human-readable name shown in menus and the kill feed. */
  displayName: string;
  /** Total hull points. Reaches 0 => sunk. */
  hp: number;
  /** Top speed in knots. */
  maxSpeed: number;
  /** Reverse-gear speed cap (always positive, applied as -speed). */
  maxReverseSpeed: number;
  /** Forward acceleration (knots per second). */
  acceleration: number;
  /** Yaw rate (degrees per second) at full rudder. */
  turningRate: number;
  /** Main-battery damage per shell. */
  mainGunDamage: number;
  /** Main-battery max range (world pixels). */
  mainGunRange: number;
  /** Reload time in seconds. */
  mainGunReload: number;
  /** Number of barrels fired per salvo (purely cosmetic offsets). */
  mainGunBarrels: number;
  /** Base spotting range against destroyers. */
  detectRange: number;
  /** The ship's own stealth radius. */
  concealRange: number;
  /** Collision/visual radius in world pixels. */
  hullRadius: number;
  /** Optional torpedo stats. Only destroyers have them. */
  torpedo?: {
    damage: number;
    range: number;
    speed: number;
    reload: number;
    /** Number of torpedoes fired per launch. */
    count: number;
    /** Spread angle in radians between torpedoes in the salvo. */
    spread: number;
  };
  /** XP multiplier, used by ResultScene. */
  xpMultiplier: number;
  /** Visual tint used by the procedural sprite fallback. */
  tint: number;
}

export const SHIP_CONFIG: Record<ShipClass, ShipStats> = {
  battleship: {
    displayName: 'Iowa-Class Battleship',
    hp: 50_000,
    maxSpeed: 21,
    maxReverseSpeed: 8,
    acceleration: 0.5,
    turningRate: 3,
    mainGunDamage: 15_000,
    mainGunRange: 800,
    mainGunReload: 30,
    mainGunBarrels: 3,
    detectRange: 400,
    concealRange: 200,
    hullRadius: 42,
    xpMultiplier: 1.4,
    tint: 0x4a5a6c,
  },
  cruiser: {
    displayName: 'Des Moines-Class Cruiser',
    hp: 35_000,
    maxSpeed: 32,
    maxReverseSpeed: 12,
    acceleration: 1.2,
    turningRate: 6,
    mainGunDamage: 8_000,
    mainGunRange: 600,
    mainGunReload: 12,
    mainGunBarrels: 3,
    detectRange: 350,
    concealRange: 150,
    hullRadius: 30,
    xpMultiplier: 1.1,
    tint: 0x516679,
  },
  destroyer: {
    displayName: 'Fletcher-Class Destroyer',
    hp: 18_000,
    maxSpeed: 42,
    maxReverseSpeed: 16,
    acceleration: 2.0,
    turningRate: 10,
    mainGunDamage: 5_000,
    mainGunRange: 400,
    mainGunReload: 8,
    mainGunBarrels: 2,
    detectRange: 250,
    concealRange: 80,
    hullRadius: 20,
    torpedo: {
      damage: 20_000,
      range: 900,
      speed: 65,
      reload: 90,
      count: 5,
      spread: 0.07,
    },
    xpMultiplier: 1.0,
    tint: 0x627d91,
  },
};
