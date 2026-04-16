import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Scene, SceneContext } from './SceneManager';
import { SHIP_CONFIG, ShipClass } from '../config/ShipConfig';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * Hangar / pre-game ship selection.
 *
 * Lets the player choose between Battleship, Cruiser, Destroyer. Stats
 * are displayed as small bar charts derived directly from ShipConfig.
 */
export class HangarScene implements Scene {
  readonly name = 'hangar';
  readonly container: Container = new Container();

  private ctx!: SceneContext;
  private cards: ShipCard[] = [];
  private header!: Text;
  private footer!: Text;
  private startButton!: ActionButton;
  private backButton!: ActionButton;
  private bg: Graphics | null = null;

  async onEnter(ctx: SceneContext): Promise<void> {
    this.ctx = ctx;

    const bg = new Graphics();
    bg.rect(0, 0, ctx.app.renderer.width, ctx.app.renderer.height).fill({ color: 0x061425 });
    this.container.addChild(bg);
    this.bg = bg;

    this.header = new Text({
      text: 'HANGAR',
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 38,
        fill: GAME_CONFIG.colors.hudPrimary,
        letterSpacing: 8,
        fontWeight: 'bold',
      },
    });
    this.header.anchor.set(0.5, 0);
    this.container.addChild(this.header);

    this.footer = new Text({
      text: '',
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: 0xcbd7e6, letterSpacing: 1 },
    });
    this.footer.anchor.set(0.5, 0);
    this.container.addChild(this.footer);

    const classes: ShipClass[] = ['battleship', 'cruiser', 'destroyer'];
    for (const cls of classes) {
      const card = new ShipCard(cls, ctx.assets.getTexture(`ship.${cls}`), () => this.select(cls));
      this.cards.push(card);
      this.container.addChild(card.container);
    }

    this.startButton = new ActionButton('In den Kampf', GAME_CONFIG.colors.accent, () => this.startBattle());
    this.backButton = new ActionButton('Zurück zum Menü', 0x2a5e8a, () => this.goBack());
    this.container.addChild(this.startButton.container);
    this.container.addChild(this.backButton.container);

    this.select(ctx.session.selectedShipClass);
    this.layout(ctx.app.renderer.width, ctx.app.renderer.height);
  }

  update(_dt: number): void {
    const mouse = this.ctx.input.getMouse();
    for (const c of this.cards) {
      c.hoverTest(mouse.x, mouse.y);
      if (mouse.leftClicked && c.isHovered()) c.click();
    }
    for (const b of [this.startButton, this.backButton]) {
      b.hoverTest(mouse.x, mouse.y);
      if (mouse.leftClicked && b.isHovered()) b.click();
    }
  }

  resize(width: number, height: number): void {
    this.layout(width, height);
  }

  onExit(): void {
    this.container.destroy({ children: true });
  }

  private layout(w: number, h: number): void {
    if (this.bg) {
      this.bg.clear();
      this.bg.rect(0, 0, w, h).fill({ color: 0x061425 });
    }
    this.header.x = w / 2;
    this.header.y = 32;

    const cardW = 280;
    const cardH = 360;
    const gap = 32;
    const total = cardW * 3 + gap * 2;
    const x0 = (w - total) / 2;
    const y0 = 120;
    for (let i = 0; i < this.cards.length; i++) {
      this.cards[i]!.layout(x0 + i * (cardW + gap), y0, cardW, cardH);
    }

    const selectedStats = SHIP_CONFIG[this.ctx.session.selectedShipClass];
    this.footer.text = `Aktuelle Auswahl: ${selectedStats.displayName}`;
    this.footer.x = w / 2;
    this.footer.y = y0 + cardH + 24;

    this.startButton.layout(w / 2 - 160, y0 + cardH + 80, 140, 44);
    this.backButton.layout(w / 2 + 20, y0 + cardH + 80, 160, 44);
  }

  private select(cls: ShipClass): void {
    this.ctx.session.selectedShipClass = cls;
    for (const card of this.cards) card.setSelected(card.shipClass === cls);
    this.footer.text = `Aktuelle Auswahl: ${SHIP_CONFIG[cls].displayName}`;
  }

  private startBattle(): void {
    void (async () => {
      const { BattleScene } = await import('./BattleScene');
      await this.ctx.manager.replace(new BattleScene());
    })();
  }

  private goBack(): void {
    void (async () => {
      const { MainMenuScene } = await import('./MainMenuScene');
      await this.ctx.manager.replace(new MainMenuScene());
    })();
  }
}

/** A single selectable ship card. */
class ShipCard {
  readonly container: Container = new Container();
  private readonly bg: Graphics = new Graphics();
  private readonly title: Text;
  private readonly subtitle: Text;
  private readonly sprite: Sprite;
  private readonly bars: Graphics = new Graphics();
  private readonly statLabels: Text[] = [];
  private readonly statValues: { name: string; val: number }[];

  private hovered = false;
  private selected = false;
  private x0 = 0;
  private y0 = 0;
  private w = 280;
  private h = 360;

  constructor(readonly shipClass: ShipClass, shipTexture: Texture, private readonly onClick: () => void) {
    const config = SHIP_CONFIG[shipClass];
    this.title = new Text({
      text: shipClass.toUpperCase(),
      style: {
        fontFamily: 'Segoe UI',
        fontSize: 22,
        fill: GAME_CONFIG.colors.hudPrimary,
        letterSpacing: 5,
        fontWeight: 'bold',
      },
    });
    this.subtitle = new Text({
      text: config.displayName,
      style: { fontFamily: 'Segoe UI', fontSize: 12, fill: 0xcbd7e6, letterSpacing: 1 },
    });
    this.sprite = new Sprite(shipTexture);
    this.sprite.anchor.set(0.5);
    this.container.addChild(this.bg);
    this.container.addChild(this.title);
    this.container.addChild(this.subtitle);
    this.container.addChild(this.sprite);
    this.container.addChild(this.bars);

    this.statValues = [
      { name: 'HP', val: config.hp / 50000 },
      { name: 'DMG', val: config.mainGunDamage / 15000 },
      { name: 'Speed', val: config.maxSpeed / 42 },
      { name: 'Turn', val: config.turningRate / 10 },
      { name: 'Range', val: config.mainGunRange / 900 },
      { name: 'Stealth', val: 1 - config.concealRange / 200 },
    ];
    for (const row of this.statValues) {
      const lbl = new Text({
        text: row.name,
        style: { fontFamily: 'Segoe UI', fontSize: 11, fill: 0xcbd7e6, letterSpacing: 1 },
      });
      this.statLabels.push(lbl);
      this.container.addChild(lbl);
    }
  }

  layout(x: number, y: number, w: number, h: number): void {
    this.x0 = x;
    this.y0 = y;
    this.w = w;
    this.h = h;
    this.container.x = x;
    this.container.y = y;
    this.title.x = 16;
    this.title.y = 14;
    this.subtitle.x = 16;
    this.subtitle.y = 46;
    this.sprite.x = w / 2;
    this.sprite.y = 130;
    this.sprite.scale.set(1.35);

    const topY = 210;
    for (let i = 0; i < this.statLabels.length; i++) {
      const lbl = this.statLabels[i]!;
      lbl.x = 16;
      lbl.y = topY + i * 22;
    }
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

  setSelected(selected: boolean): void {
    this.selected = selected;
    this.redraw();
  }

  private redraw(): void {
    this.bg.clear();
    const fill = this.selected ? 0x0e2b47 : 0x0a1c30;
    this.bg.roundRect(0, 0, this.w, this.h, 8).fill({ color: fill });
    this.bg
      .roundRect(0, 0, this.w, this.h, 8)
      .stroke({
        color: this.selected ? GAME_CONFIG.colors.hudPrimary : this.hovered ? 0xffffff : 0x2b4766,
        width: this.selected ? 3 : 1.5,
      });

    // Stats bars.
    this.bars.clear();
    const topY = 210;
    for (let i = 0; i < this.statValues.length; i++) {
      const row = this.statValues[i]!;
      const y = topY + i * 22;
      this.bars.rect(64, y + 4, 180, 8).fill({ color: 0x153152 });
      this.bars
        .rect(64, y + 4, 180 * Math.max(0.05, Math.min(1, row.val)), 8)
        .fill({ color: this.selected ? GAME_CONFIG.colors.hudPrimary : 0x5bd6a2 });
    }
  }
}

class ActionButton {
  readonly container: Container = new Container();
  private readonly bg: Graphics = new Graphics();
  private readonly label: Text;
  private hovered = false;
  private x0 = 0;
  private y0 = 0;
  private w = 140;
  private h = 44;

  constructor(text: string, private readonly color: number, private readonly onClick: () => void) {
    this.label = new Text({
      text,
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: 0x08121f, letterSpacing: 2, fontWeight: 'bold' },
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
