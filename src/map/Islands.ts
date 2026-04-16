import { Container, Sprite } from 'pixi.js';
import type { AssetLoader } from '../core/AssetLoader';

/**
 * Static island obstacles that block line-of-sight and collisions.
 *
 * The layout is deterministic per-seed so replays and multiplayer
 * could reuse the same map, but we randomize by default.
 */

export interface Island {
  x: number;
  y: number;
  radius: number;
  sprite: Sprite;
}

export class Islands {
  readonly container: Container = new Container();
  readonly islands: Island[] = [];

  constructor(
    private readonly assets: AssetLoader,
    worldWidth: number,
    worldHeight: number,
    count: number = 7,
  ) {
    // Blue-noise-ish placement: reject candidates too close to each other.
    const minDistance = 420;
    const attemptsPerIsland = 25;
    for (let i = 0; i < count; i++) {
      let placed = false;
      for (let a = 0; a < attemptsPerIsland && !placed; a++) {
        const x = 300 + Math.random() * (worldWidth - 600);
        const y = 300 + Math.random() * (worldHeight - 600);
        const radius = 60 + Math.random() * 80;
        const tooClose = this.islands.some(
          (other) => Math.hypot(other.x - x, other.y - y) < minDistance + radius + other.radius * 0.5,
        );
        if (!tooClose) {
          this.place(x, y, radius);
          placed = true;
        }
      }
    }
  }

  private place(x: number, y: number, radius: number): void {
    const textureKey = radius > 100 ? 'island.large' : 'island.small';
    const sprite = new Sprite(this.assets.getTexture(textureKey));
    sprite.anchor.set(0.5);
    sprite.x = x;
    sprite.y = y;
    sprite.scale.set((radius * 2) / (radius > 100 ? 220 : 140));
    sprite.rotation = Math.random() * Math.PI * 2;
    this.islands.push({ x, y, radius, sprite });
    this.container.addChild(sprite);
  }
}
