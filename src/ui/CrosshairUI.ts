import { Container, Graphics, Text } from 'pixi.js';
import type { Ship } from '../entities/Ship';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Crosshair overlay for the player's main battery.
 *
 * Renders in world-space at the current mouse cursor position so it
 * visually follows the target. The dispersion circle shrinks while the
 * player holds still on a target (aim time building up in Ship).
 */

export class CrosshairUI {
  readonly container: Container = new Container();
  private readonly gfx: Graphics = new Graphics();
  private readonly rangeLabel: Text;
  private readonly dispersionLabel: Text;

  constructor() {
    this.rangeLabel = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 11, fill: 0xffffff, stroke: { color: 0x000000, width: 2 } },
    });
    this.dispersionLabel = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 11, fill: GAME_CONFIG.colors.hudPrimary, stroke: { color: 0x000000, width: 2 } },
    });
    this.rangeLabel.anchor.set(0.5, 0);
    this.dispersionLabel.anchor.set(0.5, 0);
    this.rangeLabel.y = 30;
    this.dispersionLabel.y = 44;

    this.container.addChild(this.gfx);
    this.container.addChild(this.rangeLabel);
    this.container.addChild(this.dispersionLabel);
  }

  /**
   * Update at cursor position. Dispersion is in radians (from Ship).
   */
  update(playerShip: Ship, worldMouseX: number, worldMouseY: number): void {
    this.container.x = worldMouseX;
    this.container.y = worldMouseY;

    const distance = Math.hypot(worldMouseX - playerShip.x, worldMouseY - playerShip.y);
    const inRange = distance <= playerShip.stats.mainGunRange;
    const dispersion = playerShip.getCurrentDispersion();
    const dispersionRadius = Math.tan(dispersion) * Math.min(distance, playerShip.stats.mainGunRange);

    const color = inRange ? GAME_CONFIG.colors.hudPrimary : GAME_CONFIG.colors.danger;
    this.gfx
      .clear()
      // Dispersion circle.
      .circle(0, 0, Math.max(8, dispersionRadius))
      .stroke({ color, width: 1.2, alpha: 0.8 })
      // Central tick marks.
      .moveTo(-14, 0)
      .lineTo(-4, 0)
      .stroke({ color, width: 2 })
      .moveTo(4, 0)
      .lineTo(14, 0)
      .stroke({ color, width: 2 })
      .moveTo(0, -14)
      .lineTo(0, -4)
      .stroke({ color, width: 2 })
      .moveTo(0, 4)
      .lineTo(0, 14)
      .stroke({ color, width: 2 })
      // Center dot.
      .circle(0, 0, 2)
      .fill({ color });

    this.rangeLabel.text = `${Math.round(distance)} m` + (inRange ? '' : '  (out of range)');
    this.rangeLabel.style.fill = inRange ? 0xffffff : GAME_CONFIG.colors.danger;
    const aimPct = Math.round(
      (1 - (dispersion - GAME_CONFIG.combat.dispersionMin) /
        (GAME_CONFIG.combat.dispersionMax - GAME_CONFIG.combat.dispersionMin)) *
        100,
    );
    this.dispersionLabel.text = `AIM ${Math.max(0, Math.min(100, aimPct))}%`;
  }
}
