import { Container, Graphics } from 'pixi.js';

/**
 * Purely-visual weather: wind-driven streaks, rolling fog patches.
 *
 * Weather never directly modifies gameplay numbers in this framework,
 * but it sits here as a hook so designers can later tie accuracy or
 * detection range to weather conditions.
 */

export type WeatherKind = 'clear' | 'windy' | 'foggy' | 'storm';

interface Streak {
  x: number;
  y: number;
  life: number;
  length: number;
  alpha: number;
}

export class WeatherSystem {
  readonly container: Container = new Container();
  private readonly gfx: Graphics = new Graphics();
  private readonly streaks: Streak[] = [];

  private kind: WeatherKind = 'clear';
  /** Wind direction in radians (0 = +X). */
  private windAngle: number = 0;
  /** Wind strength: 0 — calm, 1 — storm. */
  private windStrength: number = 0.3;
  private time: number = 0;

  constructor(private readonly worldWidth: number, private readonly worldHeight: number) {
    this.container.addChild(this.gfx);
    this.setKind('windy');
  }

  /** Change weather preset at runtime. */
  setKind(kind: WeatherKind): void {
    this.kind = kind;
    switch (kind) {
      case 'clear':
        this.windStrength = 0.1;
        this.container.alpha = 0.2;
        break;
      case 'windy':
        this.windStrength = 0.45;
        this.container.alpha = 0.45;
        break;
      case 'foggy':
        this.windStrength = 0.2;
        this.container.alpha = 0.7;
        break;
      case 'storm':
        this.windStrength = 0.85;
        this.container.alpha = 0.6;
        break;
    }
    this.windAngle = Math.random() * Math.PI * 2;
  }

  getKind(): WeatherKind {
    return this.kind;
  }

  /** Dominant wind vector (useful for rendering wakes etc.). */
  getWind(): { x: number; y: number; strength: number } {
    return {
      x: Math.cos(this.windAngle) * this.windStrength,
      y: Math.sin(this.windAngle) * this.windStrength,
      strength: this.windStrength,
    };
  }

  update(dt: number): void {
    this.time += dt;
    // Slight wind drift.
    this.windAngle += dt * 0.05;

    // Spawn streaks.
    const spawnPerSec = 40 + this.windStrength * 80;
    const expected = spawnPerSec * dt;
    let toSpawn = Math.floor(expected);
    if (Math.random() < expected - toSpawn) toSpawn++;
    for (let i = 0; i < toSpawn; i++) {
      this.streaks.push({
        x: Math.random() * this.worldWidth,
        y: Math.random() * this.worldHeight,
        life: 0.6 + Math.random() * 1.4,
        length: 12 + this.windStrength * 60 + Math.random() * 20,
        alpha: 0.08 + this.windStrength * 0.25,
      });
    }

    // Age & cull.
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i]!;
      s.life -= dt;
      s.x += Math.cos(this.windAngle) * this.windStrength * 120 * dt;
      s.y += Math.sin(this.windAngle) * this.windStrength * 120 * dt;
      if (s.life <= 0) this.streaks.splice(i, 1);
    }

    this.redraw();
  }

  private redraw(): void {
    this.gfx.clear();
    const dx = Math.cos(this.windAngle);
    const dy = Math.sin(this.windAngle);
    for (const s of this.streaks) {
      const tint =
        this.kind === 'storm' ? 0xbec6d0 : this.kind === 'foggy' ? 0xdde7f1 : 0xe6efff;
      this.gfx
        .moveTo(s.x, s.y)
        .lineTo(s.x + dx * s.length, s.y + dy * s.length)
        .stroke({ color: tint, width: 1, alpha: s.alpha });
    }

    // Fog patches on foggy weather.
    if (this.kind === 'foggy') {
      for (let i = 0; i < 12; i++) {
        const x = ((this.time * 8 + i * 400) % (this.worldWidth + 600)) - 300;
        const y = 200 + i * 320 + Math.sin(this.time * 0.5 + i) * 60;
        this.gfx.circle(x, y, 220).fill({ color: 0xcfd7e3, alpha: 0.05 });
      }
    }
  }
}
