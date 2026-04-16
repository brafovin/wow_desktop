import { Container, Graphics, Text } from 'pixi.js';
import type { Ship } from '../entities/Ship';
import { EventBus } from '../core/EventBus';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Heads-up display for the battle scene.
 *
 * Top-left   : HP bar + ship name.
 * Bottom mid : speed telegraph + compass.
 * Top-right  : kill-feed.
 * Everywhere : match timer banner at top-center.
 */

interface KillFeedItem {
  message: string;
  time: number;
}

export class HUD {
  readonly container: Container = new Container();

  private readonly hpFrame: Graphics = new Graphics();
  private readonly hpFill: Graphics = new Graphics();
  private readonly hpText: Text;
  private readonly nameText: Text;
  private readonly speedBar: Graphics = new Graphics();
  private readonly speedText: Text;
  private readonly compass: Graphics = new Graphics();
  private readonly compassText: Text;
  private readonly reloadText: Text;
  private readonly torpReloadText: Text;
  private readonly matchTimerText: Text;
  private readonly killFeedContainer: Container = new Container();
  private readonly statusText: Text;

  private killFeed: KillFeedItem[] = [];

  constructor(private readonly bus: EventBus) {
    this.container.addChild(this.hpFrame);
    this.container.addChild(this.hpFill);

    this.hpText = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: 0xffffff },
    });
    this.nameText = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 13, fill: GAME_CONFIG.colors.hudPrimary, letterSpacing: 1 },
    });
    this.speedText = new Text({
      text: '0 kn',
      style: { fontFamily: 'Segoe UI', fontSize: 20, fill: 0xffffff },
    });
    this.compassText = new Text({
      text: '0°',
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: GAME_CONFIG.colors.hudSecondary },
    });
    this.reloadText = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: GAME_CONFIG.colors.hudPrimary },
    });
    this.torpReloadText = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: GAME_CONFIG.colors.accent },
    });
    this.matchTimerText = new Text({
      text: '15:00',
      style: { fontFamily: 'Segoe UI', fontSize: 18, fill: 0xffffff, letterSpacing: 2 },
    });
    this.statusText = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 13, fill: GAME_CONFIG.colors.danger },
    });

    this.container.addChild(this.nameText);
    this.container.addChild(this.hpText);
    this.container.addChild(this.speedBar);
    this.container.addChild(this.speedText);
    this.container.addChild(this.compass);
    this.container.addChild(this.compassText);
    this.container.addChild(this.reloadText);
    this.container.addChild(this.torpReloadText);
    this.container.addChild(this.matchTimerText);
    this.container.addChild(this.statusText);
    this.container.addChild(this.killFeedContainer);

    this.bus.on('killfeed:entry', (e) => {
      this.addKillFeed(e.message);
    });
    this.bus.on('ui:toast', (e) => {
      this.addKillFeed(e.message);
    });
  }

  /** Position HUD elements for a given viewport size. */
  layout(viewportWidth: number, viewportHeight: number): void {
    // HP bar top-left.
    this.nameText.x = 20;
    this.nameText.y = 20;
    this.hpFrame.x = 20;
    this.hpFrame.y = 42;
    this.hpFill.x = 22;
    this.hpFill.y = 44;
    this.hpText.x = 28;
    this.hpText.y = 44;

    // Speed telegraph bottom center.
    this.speedBar.x = viewportWidth / 2 - 80;
    this.speedBar.y = viewportHeight - 76;
    this.speedText.x = viewportWidth / 2 - 38;
    this.speedText.y = viewportHeight - 70;

    // Compass below speed.
    this.compass.x = viewportWidth / 2 + 140;
    this.compass.y = viewportHeight - 50;
    this.compassText.x = viewportWidth / 2 + 170;
    this.compassText.y = viewportHeight - 58;

    // Reload indicators above speed.
    this.reloadText.x = viewportWidth / 2 - 88;
    this.reloadText.y = viewportHeight - 104;
    this.torpReloadText.x = viewportWidth / 2 + 18;
    this.torpReloadText.y = viewportHeight - 104;

    // Match timer banner top-center.
    this.matchTimerText.x = viewportWidth / 2 - 30;
    this.matchTimerText.y = 18;

    // Kill feed top-right.
    this.killFeedContainer.x = viewportWidth - 340;
    this.killFeedContainer.y = 20;

    // Status text under HP bar.
    this.statusText.x = 20;
    this.statusText.y = 74;
  }

  /** Per-frame refresh. */
  update(dt: number, playerShip: Ship, matchTimeRemaining: number): void {
    this.nameText.text = playerShip.displayName.toUpperCase();
    const pct = Math.max(0, playerShip.hp / playerShip.stats.hp);
    const barW = 260;
    const barH = 18;
    this.hpFrame
      .clear()
      .roundRect(0, 0, barW, barH, 4)
      .fill({ color: 0x000000, alpha: 0.55 })
      .roundRect(0, 0, barW, barH, 4)
      .stroke({ color: GAME_CONFIG.colors.hudPrimary, width: 1 });
    this.hpFill
      .clear()
      .roundRect(0, 0, (barW - 4) * pct, barH - 4, 3)
      .fill({ color: pct > 0.5 ? 0x5fd08a : pct > 0.25 ? 0xf0c04b : GAME_CONFIG.colors.danger });
    this.hpText.text = `${Math.round(playerShip.hp)} / ${playerShip.stats.hp}`;

    // Speed telegraph (0..max).
    const maxSpeed = playerShip.movement.maxSpeed;
    const current = playerShip.movement.speed;
    const w = 160;
    const h = 10;
    this.speedBar.clear();
    this.speedBar
      .roundRect(0, 0, w, h, 3)
      .fill({ color: 0x000000, alpha: 0.5 })
      .roundRect(0, 0, w, h, 3)
      .stroke({ color: GAME_CONFIG.colors.hudPrimary, width: 1 });
    const forward = Math.max(0, current) / maxSpeed;
    const reverse = Math.max(0, -current) / playerShip.stats.maxReverseSpeed;
    this.speedBar
      .rect(w / 2, 2, ((w - 4) / 2) * forward, h - 4)
      .fill({ color: 0x5fd08a });
    this.speedBar
      .rect(w / 2 - ((w - 4) / 2) * reverse, 2, ((w - 4) / 2) * reverse, h - 4)
      .fill({ color: 0xf05a5a });
    this.speedText.text = `${Math.round(current)} kn`;

    // Compass.
    this.compass.clear();
    this.compass
      .circle(0, 0, 22)
      .stroke({ color: GAME_CONFIG.colors.hudPrimary, width: 1 })
      .circle(0, 0, 22)
      .fill({ color: 0x000000, alpha: 0.55 });
    const rad = (playerShip.movement.heading * Math.PI) / 180;
    this.compass
      .moveTo(0, 0)
      .lineTo(Math.cos(rad) * 18, Math.sin(rad) * 18)
      .stroke({ color: GAME_CONFIG.colors.danger, width: 2 });
    this.compassText.text = `${Math.round(playerShip.movement.heading)}°`;

    // Reloads.
    const mg = playerShip.mainGunCooldown;
    this.reloadText.text = mg > 0 ? `MAIN: ${mg.toFixed(1)}s` : 'MAIN: READY';
    if (playerShip.stats.torpedo) {
      const tp = playerShip.torpedoCooldown;
      this.torpReloadText.text = tp > 0 ? `TORP: ${tp.toFixed(1)}s` : 'TORP: READY';
      this.torpReloadText.visible = true;
    } else {
      this.torpReloadText.visible = false;
    }

    // Status effects.
    const burning = playerShip.statusEffects.some((s) => s.kind === 'fire');
    const flooding = playerShip.statusEffects.some((s) => s.kind === 'flood');
    const parts: string[] = [];
    if (burning) parts.push('ON FIRE');
    if (flooding) parts.push('FLOODING');
    this.statusText.text = parts.join(' · ');

    // Timer.
    const t = Math.max(0, matchTimeRemaining);
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    this.matchTimerText.text = `${m}:${s.toString().padStart(2, '0')}`;

    // Age kill feed entries.
    for (const entry of this.killFeed) entry.time += dt;
    this.killFeed = this.killFeed.filter((e) => e.time < 6);
    this.redrawKillFeed();
  }

  private addKillFeed(message: string): void {
    this.killFeed.unshift({ message, time: 0 });
    if (this.killFeed.length > 5) this.killFeed.length = 5;
    this.redrawKillFeed();
  }

  private redrawKillFeed(): void {
    this.killFeedContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
    for (let i = 0; i < this.killFeed.length; i++) {
      const entry = this.killFeed[i]!;
      const alpha = Math.max(0, 1 - entry.time / 6);
      const bg = new Graphics();
      bg
        .roundRect(0, i * 26, 320, 22, 4)
        .fill({ color: 0x000000, alpha: 0.45 * alpha });
      const t = new Text({
        text: entry.message,
        style: {
          fontFamily: 'Segoe UI',
          fontSize: 12,
          fill: 0xffffff,
          letterSpacing: 0.5,
        },
      });
      t.x = 8;
      t.y = i * 26 + 4;
      t.alpha = alpha;
      this.killFeedContainer.addChild(bg);
      this.killFeedContainer.addChild(t);
    }
  }
}
