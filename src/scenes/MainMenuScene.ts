import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { Scene, SceneContext } from './SceneManager';
import { OceanMap } from '../map/OceanMap';
import { GAME_CONFIG } from '../config/GameConfig';
import type { HangarScene } from './HangarScene';

/**
 * Animated main menu.
 *
 * Shows a drifting ocean, a large Iowa-silhouette preview,
 * the game title, and four buttons. Works entirely with Pixi; no DOM.
 */
export class MainMenuScene implements Scene {
  readonly name = 'main-menu';
  readonly container: Container = new Container();

  private ocean: OceanMap | null = null;
  private shipSprite: Sprite | null = null;
  private buttons: MenuButton[] = [];
  private title!: Text;
  private tagline!: Text;
  private ctx!: SceneContext;
  private musicId: number | undefined;

  async onEnter(ctx: SceneContext): Promise<void> {
    this.ctx = ctx;

    // Background ocean: we show a modest slice of it, scrolling.
    this.ocean = new OceanMap(GAME_CONFIG.world.width, GAME_CONFIG.world.height);
    this.ocean.container.scale.set(0.35);
    this.container.addChild(this.ocean.container);

    // Full-screen vignette.
    const vignette = new Graphics();
    vignette
      .rect(0, 0, ctx.app.renderer.width, ctx.app.renderer.height)
      .fill({ color: 0x000000, alpha: 0.45 });
    this.container.addChild(vignette);
    this.vignette = vignette;

    // Ship silhouette preview, scaled up.
    this.shipSprite = new Sprite(ctx.assets.getTexture('ship.battleship'));
    this.shipSprite.anchor.set(0.5);
    this.shipSprite.scale.set(3);
    this.shipSprite.alpha = 0.9;
    this.container.addChild(this.shipSprite);

    this.title = new Text({
      text: 'NAVAL WARFARE',
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 64,
        fill: 0xf4e7c5,
        stroke: { color: 0x0a1b2b, width: 6 },
        letterSpacing: 8,
        fontWeight: 'bold',
      },
    });
    this.tagline = new Text({
      text: 'Command the fleet. Rule the seas.',
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 16,
        fill: 0xcbd7e6,
        letterSpacing: 3,
      },
    });
    this.title.anchor.set(0.5);
    this.tagline.anchor.set(0.5);
    this.container.addChild(this.title);
    this.container.addChild(this.tagline);

    // Buttons.
    const actions: { label: string; onClick: () => void }[] = [
      { label: 'Gefecht starten', onClick: () => this.onStartBattle() },
      { label: 'Hangar', onClick: () => this.onOpenHangar() },
      { label: 'Einstellungen', onClick: () => ctx.bus.emit('ui:toast', { message: 'Einstellungen (Platzhalter)' }) },
      { label: 'Beenden', onClick: () => this.onQuit() },
    ];
    for (const a of actions) {
      const btn = new MenuButton(a.label, a.onClick);
      this.container.addChild(btn.container);
      this.buttons.push(btn);
    }

    this.layout(ctx.app.renderer.width, ctx.app.renderer.height);

    // Play the menu music.
    this.musicId = ctx.assets.play('music.menu', GAME_CONFIG.audio.musicVolume);
  }

  private vignette: Graphics | null = null;

  update(dt: number): void {
    this.ocean?.update(dt);
    // Gentle ship bobbing.
    if (this.shipSprite) {
      this.shipSprite.rotation += dt * 0.015;
    }
    // Click handling for buttons.
    const mouse = this.ctx.input.getMouse();
    for (const b of this.buttons) {
      b.hoverTest(mouse.x, mouse.y);
      if (mouse.leftClicked && b.isHovered()) b.click();
    }
  }

  resize(width: number, height: number): void {
    this.layout(width, height);
  }

  onExit(): void {
    if (this.musicId !== undefined) {
      this.ctx.assets.getSound('music.menu')?.stop(this.musicId);
    }
    this.container.destroy({ children: true });
  }

  private layout(w: number, h: number): void {
    if (this.vignette) {
      this.vignette.clear();
      this.vignette.rect(0, 0, w, h).fill({ color: 0x000000, alpha: 0.55 });
    }
    if (this.shipSprite) {
      this.shipSprite.x = w / 2;
      this.shipSprite.y = h / 2 - 30;
    }
    this.title.x = w / 2;
    this.title.y = 110;
    this.tagline.x = w / 2;
    this.tagline.y = 170;

    const startY = h - 50 - this.buttons.length * 54;
    for (let i = 0; i < this.buttons.length; i++) {
      this.buttons[i]!.layout(w / 2 - 140, startY + i * 54, 280, 44);
    }
  }

  private onStartBattle(): void {
    void (async () => {
      // Dynamic import breaks the scene circular reference and keeps
      // each scene file independently compilable.
      const { HangarScene: Hangar } = await import('./HangarScene');
      await this.ctx.manager.replace(new (Hangar as new () => HangarScene)());
    })();
  }

  private onOpenHangar(): void {
    this.onStartBattle();
  }

  private onQuit(): void {
    const bridge = (window as unknown as { naval?: { quit(): Promise<void> } }).naval;
    if (bridge?.quit) void bridge.quit();
    else window.close();
  }
}

/** Simple pixi-only button with hover + press states. */
class MenuButton {
  readonly container: Container = new Container();
  private readonly bg: Graphics = new Graphics();
  private readonly label: Text;
  private hovered: boolean = false;
  private x0 = 0;
  private y0 = 0;
  private w = 280;
  private h = 44;

  constructor(text: string, private readonly onClick: () => void) {
    this.label = new Text({
      text,
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 18,
        fill: 0xffffff,
        letterSpacing: 3,
      },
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
    this.redraw();
    this.label.x = w / 2;
    this.label.y = h / 2;
  }

  hoverTest(mouseX: number, mouseY: number): void {
    const hovered =
      mouseX >= this.x0 &&
      mouseX <= this.x0 + this.w &&
      mouseY >= this.y0 &&
      mouseY <= this.y0 + this.h;
    if (hovered !== this.hovered) {
      this.hovered = hovered;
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
    const fill = this.hovered ? 0xf4d76b : 0x0b2541;
    const stroke = this.hovered ? 0xffffff : 0xf4d76b;
    const textColor = this.hovered ? 0x08121f : 0xffffff;
    this.bg.roundRect(0, 0, this.w, this.h, 4).fill({ color: fill, alpha: 0.9 });
    this.bg.roundRect(0, 0, this.w, this.h, 4).stroke({ color: stroke, width: 1.5 });
    this.label.style.fill = textColor;
  }
}
