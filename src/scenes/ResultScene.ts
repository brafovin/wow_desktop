import { Container, Graphics, Text } from 'pixi.js';
import { Scene, SceneContext } from './SceneManager';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Post-match results.
 *
 * Reads `ctx.session.lastResult` and presents headline stats + next-step
 * buttons: play again, return to hangar, back to main menu.
 */
export class ResultScene implements Scene {
  readonly name = 'result';
  readonly container: Container = new Container();

  private ctx!: SceneContext;
  private bg: Graphics | null = null;
  private title!: Text;
  private subtitle!: Text;
  private statLines: Text[] = [];
  private buttons: ResultButton[] = [];

  async onEnter(ctx: SceneContext): Promise<void> {
    this.ctx = ctx;

    const bg = new Graphics();
    bg.rect(0, 0, ctx.app.renderer.width, ctx.app.renderer.height).fill({ color: 0x040a14 });
    this.container.addChild(bg);
    this.bg = bg;

    const outcome = ctx.session.lastResult?.outcome ?? 'draw';
    const titleText = { victory: 'VICTORY', defeat: 'DEFEAT', draw: 'DRAW' }[outcome];
    const titleColor = {
      victory: 0x5fd08a,
      defeat: GAME_CONFIG.colors.danger,
      draw: GAME_CONFIG.colors.hudPrimary,
    }[outcome];
    this.title = new Text({
      text: titleText,
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 84,
        fill: titleColor,
        letterSpacing: 10,
        fontWeight: 'bold',
        stroke: { color: 0x000000, width: 6 },
      },
    });
    this.title.anchor.set(0.5);
    this.container.addChild(this.title);

    const r = ctx.session.lastResult;
    this.subtitle = new Text({
      text: r
        ? `${r.survived ? 'Survived' : 'Lost with the ship'} · ${this.formatTime(r.timeElapsed)}`
        : '',
      style: { fontFamily: 'Segoe UI', fontSize: 18, fill: 0xcbd7e6, letterSpacing: 3 },
    });
    this.subtitle.anchor.set(0.5);
    this.container.addChild(this.subtitle);

    const rows: { label: string; value: string }[] = r
      ? [
          { label: 'Damage Dealt', value: r.damageDealt.toLocaleString() },
          { label: 'Ships Sunk', value: r.shipsKilled.toString() },
          { label: 'Time Elapsed', value: this.formatTime(r.timeElapsed) },
          { label: 'XP Earned', value: `+${r.xpEarned.toLocaleString()}` },
        ]
      : [];
    for (const row of rows) {
      const line = new Text({
        text: `${row.label.padEnd(20, ' ')}${row.value}`,
        style: {
          fontFamily: 'Courier New',
          fontSize: 18,
          fill: 0xffffff,
          letterSpacing: 2,
        },
      });
      line.anchor.set(0.5);
      this.statLines.push(line);
      this.container.addChild(line);
    }

    const actions: { label: string; color: number; fn: () => void }[] = [
      {
        label: 'Nochmal spielen',
        color: GAME_CONFIG.colors.accent,
        fn: () => this.playAgain(),
      },
      { label: 'Hangar', color: 0x2a5e8a, fn: () => this.goHangar() },
      { label: 'Hauptmenü', color: 0x475b75, fn: () => this.goMenu() },
    ];
    for (const a of actions) {
      const b = new ResultButton(a.label, a.color, a.fn);
      this.buttons.push(b);
      this.container.addChild(b.container);
    }
    this.layout(ctx.app.renderer.width, ctx.app.renderer.height);
  }

  update(_dt: number): void {
    const m = this.ctx.input.getMouse();
    for (const b of this.buttons) {
      b.hoverTest(m.x, m.y);
      if (m.leftClicked && b.isHovered()) b.click();
    }
  }

  resize(w: number, h: number): void {
    this.layout(w, h);
  }

  onExit(): void {
    this.container.destroy({ children: true });
  }

  private layout(w: number, h: number): void {
    if (this.bg) {
      this.bg.clear();
      this.bg.rect(0, 0, w, h).fill({ color: 0x040a14 });
    }
    this.title.x = w / 2;
    this.title.y = 140;
    this.subtitle.x = w / 2;
    this.subtitle.y = 200;
    for (let i = 0; i < this.statLines.length; i++) {
      const line = this.statLines[i]!;
      line.x = w / 2;
      line.y = 280 + i * 34;
    }
    const btnY = h - 110;
    const btnW = 200;
    const gap = 20;
    const total = btnW * this.buttons.length + gap * (this.buttons.length - 1);
    const x0 = (w - total) / 2;
    for (let i = 0; i < this.buttons.length; i++) {
      this.buttons[i]!.layout(x0 + i * (btnW + gap), btnY, btnW, 48);
    }
  }

  private formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  private playAgain(): void {
    void (async () => {
      const { BattleScene } = await import('./BattleScene');
      await this.ctx.manager.replace(new BattleScene());
    })();
  }

  private goHangar(): void {
    void (async () => {
      const { HangarScene } = await import('./HangarScene');
      await this.ctx.manager.replace(new HangarScene());
    })();
  }

  private goMenu(): void {
    void (async () => {
      const { MainMenuScene } = await import('./MainMenuScene');
      await this.ctx.manager.replace(new MainMenuScene());
    })();
  }
}

class ResultButton {
  readonly container: Container = new Container();
  private readonly bg: Graphics = new Graphics();
  private readonly label: Text;
  private hovered = false;
  private x0 = 0;
  private y0 = 0;
  private w = 0;
  private h = 0;

  constructor(text: string, private readonly color: number, private readonly onClick: () => void) {
    this.label = new Text({
      text,
      style: { fontFamily: 'Segoe UI', fontSize: 16, fill: 0xffffff, letterSpacing: 2, fontWeight: 'bold' },
    });
    this.label.anchor.set(0.5);
    this.container.addChild(this.bg);
    this.container.addChild(this.label);
  }

  layout(x: number, y: number, w: number, h: number): void {
    this.x0 = x;
    this.y0 = y;
    this.w = w;
    this.h = h;
    this.container.x = x;
    this.container.y = y;
    this.label.x = w / 2;
    this.label.y = h / 2;
    this.redraw();
  }

  hoverTest(mouseX: number, mouseY: number): void {
    const h =
      mouseX >= this.x0 && mouseX <= this.x0 + this.w && mouseY >= this.y0 && mouseY <= this.y0 + this.h;
    if (h !== this.hovered) {
      this.hovered = h;
      this.redraw();
    }
  }

  isHovered(): boolean {
    return this.hovered;
  }

  click(): void {
    this.onClick();
  }

  private redraw(): void {
    this.bg.clear();
    this.bg.roundRect(0, 0, this.w, this.h, 4).fill({ color: this.hovered ? 0xffffff : this.color });
    this.bg.roundRect(0, 0, this.w, this.h, 4).stroke({ color: 0xffffff, width: 1.5 });
    this.label.style.fill = this.hovered ? 0x08121f : 0xffffff;
  }
}
