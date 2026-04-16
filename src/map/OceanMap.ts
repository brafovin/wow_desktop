import { Container, Graphics, TilingSprite, Texture } from 'pixi.js';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Ocean background.
 *
 * Renders:
 *  - A deep-water gradient via a Graphics rectangle (static).
 *  - A procedurally generated wave tile, tiled across the world and
 *    gently scrolled over time for animation (cheap and GPU-friendly).
 */

export class OceanMap {
  readonly container: Container = new Container();
  private readonly base: Graphics = new Graphics();
  private readonly waves: TilingSprite;
  private time: number = 0;

  constructor(worldWidth: number, worldHeight: number) {
    this.base
      .rect(0, 0, worldWidth, worldHeight)
      .fill({ color: GAME_CONFIG.colors.oceanDeep });

    this.waves = new TilingSprite({
      texture: this.buildWaveTexture(),
      width: worldWidth,
      height: worldHeight,
    });
    this.waves.alpha = 0.55;
    this.container.addChild(this.base);
    this.container.addChild(this.waves);
  }

  /** Scroll the wave tile to create subtle motion. */
  update(dt: number): void {
    this.time += dt;
    this.waves.tilePosition.x = Math.sin(this.time * 0.3) * 32 + this.time * 6;
    this.waves.tilePosition.y = Math.cos(this.time * 0.2) * 18 + this.time * 3;
  }

  /** Build a seamless wave pattern at runtime. */
  private buildWaveTexture(): Texture {
    const canvas = document.createElement('canvas');
    const size = 256;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;

    // Base color.
    ctx.fillStyle = '#12324f';
    ctx.fillRect(0, 0, size, size);

    // Sinusoidal highlights.
    for (let y = 0; y < size; y += 6) {
      const hue = 195 + Math.sin(y * 0.08) * 10;
      const light = 24 + (Math.sin(y * 0.25) + 1) * 8;
      ctx.strokeStyle = `hsla(${hue},45%,${light}%,0.55)`;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 4) {
        const yy = y + Math.sin(x * 0.07 + y * 0.05) * 2.5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // Sprinkle whitecaps.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 80; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.ellipse(x, y, 3, 1.2, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    return Texture.from(canvas);
  }
}
