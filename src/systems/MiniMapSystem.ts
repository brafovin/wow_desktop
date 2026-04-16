import { Container, Graphics, Text } from 'pixi.js';
import type { Ship } from '../entities/Ship';
import type { Island } from '../map/Islands';
import type { FogOfWarSystem } from './FogOfWar';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Mini-map rendering.
 *
 * Lives in screen-space as a Pixi Container. The BattleScene toggles
 * between the default small size and an enlarged overview ("M" key).
 */

export interface MiniMapCameraInfo {
  x: number;
  y: number;
  viewWidth: number;
  viewHeight: number;
  zoom: number;
}

export class MiniMapSystem {
  readonly container: Container = new Container();
  private readonly bg: Graphics = new Graphics();
  private readonly contents: Graphics = new Graphics();
  private readonly frame: Graphics = new Graphics();
  private readonly label: Text;

  private size: number;
  private expanded: boolean = false;

  constructor(private readonly fog: FogOfWarSystem) {
    this.size = GAME_CONFIG.minimap.size;

    this.label = new Text({
      text: 'TACTICAL MAP',
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 11,
        fill: GAME_CONFIG.colors.hudPrimary,
        letterSpacing: 2,
      },
    });
    this.label.x = 6;
    this.label.y = 4;

    this.container.addChild(this.bg);
    this.container.addChild(this.contents);
    this.container.addChild(this.frame);
    this.container.addChild(this.label);
    this.drawBackground();
  }

  toggleExpanded(): void {
    this.expanded = !this.expanded;
    this.size = this.expanded ? GAME_CONFIG.minimap.bigSize : GAME_CONFIG.minimap.size;
    this.drawBackground();
  }

  isExpanded(): boolean {
    return this.expanded;
  }

  /**
   * Position the minimap at the bottom-right of the given viewport.
   */
  layout(viewportWidth: number, viewportHeight: number): void {
    this.container.x = viewportWidth - this.size - GAME_CONFIG.minimap.padding;
    this.container.y = viewportHeight - this.size - GAME_CONFIG.minimap.padding;
  }

  /**
   * Redraw all ships/islands. Called every frame by BattleScene.
   */
  render(ships: Ship[], islands: Island[], camera: MiniMapCameraInfo): void {
    const scale = this.size / GAME_CONFIG.world.width;
    const scaleY = this.size / GAME_CONFIG.world.height;
    this.contents.clear();

    // Islands: dim green circles.
    for (const island of islands) {
      this.contents
        .circle(island.x * scale, island.y * scaleY, island.radius * scale)
        .fill({ color: 0x3a5e3a, alpha: 0.85 });
    }

    // Ships: player always visible; enemies only when spotted.
    for (const ship of ships) {
      if (!ship.alive) continue;
      const spotted = ship.team === 'player' || this.fog.isSpottedByTeam(ship, 'player');
      if (!spotted) continue;
      const color =
        ship.team === 'player' ? GAME_CONFIG.colors.teamPlayer : GAME_CONFIG.colors.teamEnemy;
      const dotSize = ship.team === 'player' ? 4 : 3;
      this.contents.circle(ship.x * scale, ship.y * scaleY, dotSize).fill({ color });
      // Heading indicator.
      const rad = (ship.movement.heading * Math.PI) / 180;
      this.contents
        .moveTo(ship.x * scale, ship.y * scaleY)
        .lineTo(
          ship.x * scale + Math.cos(rad) * (dotSize + 4),
          ship.y * scaleY + Math.sin(rad) * (dotSize + 4),
        )
        .stroke({ color, width: 1.5 });
    }

    // Camera viewport rectangle.
    const vx = camera.x * scale;
    const vy = camera.y * scaleY;
    const vw = (camera.viewWidth / camera.zoom) * scale;
    const vh = (camera.viewHeight / camera.zoom) * scaleY;
    this.contents
      .rect(vx - vw / 2, vy - vh / 2, vw, vh)
      .stroke({ color: GAME_CONFIG.colors.hudPrimary, width: 1, alpha: 0.7 });
  }

  private drawBackground(): void {
    this.bg.clear();
    this.bg
      .roundRect(0, 0, this.size, this.size, 6)
      .fill({ color: GAME_CONFIG.minimap.background, alpha: 0.85 });

    this.frame.clear();
    this.frame
      .roundRect(0, 0, this.size, this.size, 6)
      .stroke({ color: GAME_CONFIG.minimap.border, width: 2 });

    this.label.text = this.expanded ? 'TACTICAL MAP (M to shrink)' : 'TACTICAL MAP';
    this.label.y = this.expanded ? 6 : 4;
  }
}
