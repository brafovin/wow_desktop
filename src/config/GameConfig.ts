/**
 * Global, config-driven gameplay and rendering constants.
 * Keep gameplay values here rather than scattered in code so we can
 * tune balance without hunting through logic files.
 */

export const GAME_CONFIG = {
  /** Target rendering viewport size. Pixi.js auto-resizes above this. */
  viewport: {
    width: 1280,
    height: 720,
  },

  /** Size of the play area (in world pixels). */
  world: {
    width: 4096,
    height: 4096,
  },

  /**
   * Physical scale: 1 in-game knot corresponds to this many world pixels
   * traveled per second. Used by the physics system to convert the
   * designer-friendly "knots" value to a real velocity.
   */
  knotToPixelsPerSecond: 3,

  /** Match parameters. */
  match: {
    /** 15-minute match as requested. Value is in seconds. */
    durationSeconds: 15 * 60,
    /** Number of AI bot ships to spawn per match. */
    botCount: 3,
  },

  /** Camera configuration. */
  camera: {
    /** Available zoom levels. Index 1 is the default ("Normal"). */
    zoomLevels: [0.5, 1.0, 1.8] as const,
    defaultZoomIndex: 1,
    /** Linear interpolation factor per second. Higher = snappier. */
    lerp: 6,
    /** WASD/Arrow pan speed (world pixels per second). */
    panSpeed: 900,
    /** Edge-of-screen scrolling region in pixels. */
    edgeScrollMargin: 32,
  },

  /** Input configuration. */
  input: {
    /** Rudder damping when no A/D is pressed (per second). */
    rudderCenterRate: 1.5,
  },

  /** Combat tuning. */
  combat: {
    /** Base projectile muzzle velocity (world pixels/second). */
    projectileSpeed: 650,
    /** Shell travel time scaler, used for parabolic arc height. */
    shellArcHeightFactor: 0.12,
    /** Torpedo spawn offset in front of bow. */
    torpedoSpawnOffset: 45,
    /** Starting dispersion (radians) of a fresh aim. */
    dispersionMax: 0.085,
    /** Minimum dispersion (radians) after fully aiming. */
    dispersionMin: 0.012,
    /** Seconds required to fully tighten aim. */
    aimTime: 2.5,
    /** Fire duration (seconds) on a ship struck by HE shells. */
    fireDurationSeconds: 30,
    /** Damage-over-time for fire (HP per second). */
    fireDps: 220,
    /** Flooding duration (seconds) after a torpedo hit. */
    floodDurationSeconds: 40,
    /** Damage-over-time for flooding (HP per second). */
    floodDps: 180,
    /** Probability (0-1) a HE hit starts a fire. */
    fireChance: 0.3,
    /** Probability (0-1) a torpedo hit causes flooding. */
    floodChance: 0.7,
    /** AP penetration ricochet angle (radians, relative to normal). */
    ricochetAngle: Math.PI / 3,
  },

  /** Fog-of-war tuning. */
  fogOfWar: {
    /** Number of rays used per visibility check. */
    rayCount: 48,
    /** How often (seconds) visibility is recomputed. */
    updateInterval: 0.2,
  },

  /** Minimap tuning. */
  minimap: {
    size: 150,
    bigSize: 360,
    padding: 12,
    background: 0x05101c,
    border: 0x5b7a95,
  },

  /** UI colors used throughout HUD/menus. */
  colors: {
    hudPrimary: 0xf4d76b,
    hudSecondary: 0xcbd7e6,
    teamPlayer: 0x3ea6ff,
    teamEnemy: 0xff4d4d,
    accent: 0xffb347,
    danger: 0xff4d4d,
    background: 0x05060a,
    ocean: 0x12324f,
    oceanDeep: 0x0a1d30,
  },

  /** Audio defaults. */
  audio: {
    masterVolume: 0.6,
    musicVolume: 0.35,
    sfxVolume: 0.75,
  },
} as const;

export type GameConfig = typeof GAME_CONFIG;
