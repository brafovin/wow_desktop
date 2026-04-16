import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { Scene, SceneContext } from './SceneManager';
import { OceanMap } from '../map/OceanMap';
import { Islands } from '../map/Islands';
import { WeatherSystem } from '../map/WeatherSystem';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { AISystem } from '../systems/AISystem';
import { FogOfWarSystem } from '../systems/FogOfWar';
import { MiniMapSystem } from '../systems/MiniMapSystem';
import { HUD } from '../ui/HUD';
import { CrosshairUI } from '../ui/CrosshairUI';
import { DamageNumbers } from '../ui/DamageNumbers';
import { Ship } from '../entities/Ship';
import { Battleship } from '../entities/Battleship';
import { Cruiser } from '../entities/Cruiser';
import { Destroyer } from '../entities/Destroyer';
import { GAME_CONFIG } from '../config/GameConfig';

/**
 * BattleScene — the core gameplay screen.
 *
 * Layout:
 *   world container (scaled by camera zoom, pans for camera position)
 *     ├── OceanMap (tiled water)
 *     ├── Islands
 *     ├── Weather (particles over water)
 *     ├── Wakes (ship trails)
 *     ├── Ships
 *     ├── Effects (muzzle flashes, explosions)
 *     ├── Projectiles (shells + torpedoes)
 *     └── Crosshair
 *   screen container (UI, not affected by camera)
 *     ├── HUD
 *     ├── DamageNumbers (world-space, but conceptually UI)
 *     └── MiniMap
 */
export class BattleScene implements Scene {
  readonly name = 'battle';
  readonly container: Container = new Container();

  private ctx!: SceneContext;

  // Scene layers.
  private worldRoot: Container = new Container();
  private oceanLayer: Container = new Container();
  private wakesLayer: Container = new Container();
  private shipsLayer: Container = new Container();
  private effectsLayer: Container = new Container();
  private projectileLayer: Container = new Container();
  private screenUI: Container = new Container();
  private damageNumbersLayer: Container = new Container();

  // Gameplay objects.
  private ocean!: OceanMap;
  private islands!: Islands;
  private weather!: WeatherSystem;
  private physics!: PhysicsSystem;
  private combat!: CombatSystem;
  private fog!: FogOfWarSystem;
  private ai!: AISystem;
  private miniMap!: MiniMapSystem;
  private hud!: HUD;
  private crosshair!: CrosshairUI;
  private damageNumbers!: DamageNumbers;

  private ships: Ship[] = [];
  private player!: Ship;

  // Camera state.
  private cameraX: number = 0;
  private cameraY: number = 0;
  private cameraTargetX: number = 0;
  private cameraTargetY: number = 0;
  private zoomIndex: number = GAME_CONFIG.camera.defaultZoomIndex;
  private zoom: number = GAME_CONFIG.camera.zoomLevels[GAME_CONFIG.camera.defaultZoomIndex]!;

  // Misc.
  private matchTimeRemaining: number = GAME_CONFIG.match.durationSeconds;
  private pauseOverlay: Container = new Container();
  private paused: boolean = false;
  private musicId: number | undefined;
  private wakeParticles: { x: number; y: number; age: number; ownerId: string }[] = [];
  private unbind: (() => void)[] = [];
  private enemyDetected = 0;
  private matchEnded = false;
  private endScreenTimer = 0;

  async onEnter(ctx: SceneContext): Promise<void> {
    this.ctx = ctx;

    // Build layer hierarchy.
    this.container.addChild(this.worldRoot);
    this.worldRoot.addChild(this.oceanLayer);
    this.worldRoot.addChild(this.wakesLayer);
    this.worldRoot.addChild(this.shipsLayer);
    this.worldRoot.addChild(this.effectsLayer);
    this.worldRoot.addChild(this.projectileLayer);
    this.worldRoot.addChild(this.damageNumbersLayer);
    this.container.addChild(this.screenUI);

    // Ocean + weather + islands.
    this.ocean = new OceanMap(GAME_CONFIG.world.width, GAME_CONFIG.world.height);
    this.oceanLayer.addChild(this.ocean.container);
    this.weather = new WeatherSystem(GAME_CONFIG.world.width, GAME_CONFIG.world.height);
    this.oceanLayer.addChild(this.weather.container);
    this.islands = new Islands(ctx.assets, GAME_CONFIG.world.width, GAME_CONFIG.world.height, 7);
    this.worldRoot.addChildAt(this.islands.container, 2); // between wakes and ships

    // Systems.
    this.physics = new PhysicsSystem();
    this.combat = new CombatSystem(ctx.assets, ctx.bus);
    this.combat.attach(this.projectileLayer, this.effectsLayer);
    this.fog = new FogOfWarSystem();
    this.ai = new AISystem(this.physics, this.combat, this.fog);

    // Player spawn.
    const spawnX = GAME_CONFIG.world.width / 2;
    const spawnY = GAME_CONFIG.world.height / 2;
    this.player = this.spawnShip(
      'player-1',
      'player',
      ctx.session.selectedShipClass,
      spawnX,
      spawnY,
      0,
      'USS Commander',
    );
    this.player.setSelected(true);
    this.cameraX = this.cameraTargetX = spawnX;
    this.cameraY = this.cameraTargetY = spawnY;

    // Enemy bots.
    const botClasses: Array<'battleship' | 'cruiser' | 'destroyer'> = [
      'battleship',
      'cruiser',
      'destroyer',
    ];
    for (let i = 0; i < GAME_CONFIG.match.botCount; i++) {
      const cls = botClasses[i % botClasses.length]!;
      const distance = 900 + Math.random() * 900;
      const angle = (i / GAME_CONFIG.match.botCount) * Math.PI * 2 + Math.random() * 0.4;
      const x = Math.max(
        260,
        Math.min(GAME_CONFIG.world.width - 260, spawnX + Math.cos(angle) * distance),
      );
      const y = Math.max(
        260,
        Math.min(GAME_CONFIG.world.height - 260, spawnY + Math.sin(angle) * distance),
      );
      const bot = this.spawnShip(
        `bot-${i}`,
        'enemy',
        cls,
        x,
        y,
        (angle + Math.PI) * (180 / Math.PI),
        `IJN ${['Yamato', 'Musashi', 'Kongo', 'Haruna', 'Fuso'][i % 5]}`,
      );
      this.ai.registerBot(bot, GAME_CONFIG.world.width, GAME_CONFIG.world.height);
    }

    // UI layers.
    this.hud = new HUD(ctx.bus);
    this.crosshair = new CrosshairUI();
    this.worldRoot.addChild(this.crosshair.container);
    this.damageNumbers = new DamageNumbers();
    this.damageNumbersLayer.addChild(this.damageNumbers.container);
    this.miniMap = new MiniMapSystem(this.fog);

    this.screenUI.addChild(this.hud.container);
    this.screenUI.addChild(this.miniMap.container);

    // Pause overlay.
    this.buildPauseOverlay();
    this.screenUI.addChild(this.pauseOverlay);
    this.pauseOverlay.visible = false;

    // Key binds.
    this.unbind.push(
      ctx.input.onKeyPress('escape', () => this.togglePause()),
      ctx.input.onKeyPress('m', () => this.miniMap.toggleExpanded()),
      ctx.input.onKeyPress(' ', () => this.centerCameraOnPlayer()),
    );

    // Match end on player sunk or all enemies sunk.
    this.unbind.push(
      ctx.bus.on('ship:sunk', (e) => this.onShipSunk(e)),
    );

    // Music.
    this.musicId = ctx.assets.play('music.battle', GAME_CONFIG.audio.musicVolume);

    this.layout(ctx.app.renderer.width, ctx.app.renderer.height);
  }

  update(dt: number, _totalTime: number): void {
    if (this.matchEnded) {
      this.endScreenTimer += dt;
      if (this.endScreenTimer > 3) this.showResultScene();
      // Still update camera smoothly + ocean.
      this.updateCamera(dt);
      this.ocean.update(dt);
      this.weather.update(dt);
      for (const ship of this.ships) ship.tickSinking(dt);
      this.ctx.input.endFrame();
      return;
    }

    if (this.paused) {
      this.ctx.input.endFrame();
      return;
    }

    this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);

    // Player input.
    this.handlePlayerInput(dt);

    // Systems.
    this.physics.update(dt, this.ships, this.islands.islands);
    this.fog.update(dt, this.ships, this.islands.islands);
    this.ai.update(dt, this.ships, this.islands.islands);
    this.combat.update(dt, this.ships, this.islands.islands);

    // Cooldown tick for player (bots handled in AI).
    const mouse = this.ctx.input.getMouse();
    const aiming = mouse.leftDown || mouse.rightDown;
    this.player.tickCooldowns(dt, aiming);

    // Sinking animations + removal from scene.
    for (const ship of this.ships) {
      const gone = ship.tickSinking(dt);
      if (gone) {
        ship.container.visible = false;
      }
    }

    // Wake spawning.
    this.updateWakes(dt);

    // Update every ship's pixi transform.
    for (const ship of this.ships) ship.syncTransform();

    // Visibility.
    for (const ship of this.ships) {
      if (ship.team === 'enemy') {
        const visible = this.fog.isSpottedByTeam(ship, 'player') || !ship.alive;
        ship.container.alpha = visible ? (ship.alive ? 1 : ship.container.alpha) : 0;
      }
    }

    // Camera.
    this.updateCamera(dt);
    this.ocean.update(dt);
    this.weather.update(dt);

    // UI.
    const worldMouse = this.screenToWorld(mouse.x, mouse.y);
    this.crosshair.update(this.player, worldMouse.x, worldMouse.y);
    this.hud.update(dt, this.player, this.matchTimeRemaining);
    this.miniMap.layout(this.ctx.app.renderer.width, this.ctx.app.renderer.height);
    this.miniMap.render(this.ships, this.islands.islands, {
      x: this.cameraX,
      y: this.cameraY,
      viewWidth: this.ctx.app.renderer.width,
      viewHeight: this.ctx.app.renderer.height,
      zoom: this.zoom,
    });
    this.damageNumbers.update(this.combat.getDamageNumbers());

    // Check enemy detection toast on first enemy spotted.
    const anyEnemyVisible = this.ships.some(
      (s) => s.team === 'enemy' && s.alive && this.fog.isSpottedByTeam(s, 'player'),
    );
    if (anyEnemyVisible && this.enemyDetected === 0) {
      this.enemyDetected = 1;
      this.ctx.bus.emit('ui:toast', { message: 'Enemy ship detected!' });
    }

    // Match time ran out => draw.
    if (this.matchTimeRemaining <= 0 && !this.matchEnded) {
      this.finishMatch('draw');
    }

    this.ctx.input.endFrame();
  }

  resize(width: number, height: number): void {
    this.layout(width, height);
  }

  onExit(): void {
    for (const u of this.unbind) u();
    this.unbind = [];
    if (this.musicId !== undefined) {
      this.ctx.assets.getSound('music.battle')?.stop(this.musicId);
    }
    this.combat.reset();
    this.container.destroy({ children: true });
  }

  // --- setup helpers ---------------------------------------------------

  private spawnShip(
    id: string,
    team: 'player' | 'enemy',
    cls: 'battleship' | 'cruiser' | 'destroyer',
    x: number,
    y: number,
    heading: number,
    displayName: string,
  ): Ship {
    let ship: Ship;
    const params = { id, team, x, y, heading, displayName };
    switch (cls) {
      case 'battleship':
        ship = new Battleship(params, this.ctx.assets, this.ctx.bus);
        break;
      case 'cruiser':
        ship = new Cruiser(params, this.ctx.assets, this.ctx.bus);
        break;
      case 'destroyer':
        ship = new Destroyer(params, this.ctx.assets, this.ctx.bus);
        break;
    }
    this.ships.push(ship);
    this.shipsLayer.addChild(ship.container);
    ship.syncTransform();
    return ship;
  }

  private buildPauseOverlay(): void {
    const bg = new Graphics();
    bg.rect(0, 0, 2000, 2000).fill({ color: 0x000000, alpha: 0.7 });
    this.pauseOverlay.addChild(bg);
    const title = new Text({
      text: 'PAUSED',
      style: { fontFamily: 'Segoe UI', fontSize: 48, fill: 0xf4d76b, letterSpacing: 6 },
    });
    title.anchor.set(0.5);
    this.pauseOverlay.addChild(title);
    const hint = new Text({
      text: 'Press ESC to resume',
      style: { fontFamily: 'Segoe UI', fontSize: 14, fill: 0xcbd7e6, letterSpacing: 3 },
    });
    hint.anchor.set(0.5);
    this.pauseOverlay.addChild(hint);
    this.pauseTitle = title;
    this.pauseHint = hint;
  }

  private pauseTitle: Text | null = null;
  private pauseHint: Text | null = null;

  private layout(w: number, h: number): void {
    this.hud.layout(w, h);
    this.miniMap.layout(w, h);
    if (this.pauseTitle) {
      this.pauseTitle.x = w / 2;
      this.pauseTitle.y = h / 2 - 20;
    }
    if (this.pauseHint) {
      this.pauseHint.x = w / 2;
      this.pauseHint.y = h / 2 + 30;
    }
    this.applyCameraTransform();
  }

  // --- gameplay loop helpers ------------------------------------------

  private handlePlayerInput(dt: number): void {
    const input = this.ctx.input;
    const mouse = input.getMouse();

    // WASD / Arrows control throttle + rudder.
    let throttleDelta = 0;
    if (input.wasPressed('w') || input.wasPressed('arrowup')) throttleDelta = 1;
    if (input.wasPressed('s') || input.wasPressed('arrowdown')) throttleDelta = -1;
    if (throttleDelta !== 0) {
      const current = this.physics.getThrottle(this.player.id);
      this.physics.setThrottleTarget(this.player.id, current + throttleDelta);
    }

    const leftHeld = input.isDown('a') || input.isDown('arrowleft');
    const rightHeld = input.isDown('d') || input.isDown('arrowright');
    if (leftHeld && !rightHeld) this.physics.setRudder(this.player, -1);
    else if (rightHeld && !leftHeld) this.physics.setRudder(this.player, 1);
    else {
      // Center the rudder over time.
      const curr = this.player.movement.rudder;
      const center = Math.max(
        -1,
        Math.min(
          1,
          curr - Math.sign(curr) * Math.min(Math.abs(curr), GAME_CONFIG.input.rudderCenterRate * dt),
        ),
      );
      this.physics.setRudder(this.player, center);
    }

    // Zoom.
    if (mouse.wheel !== 0) {
      const dir = mouse.wheel > 0 ? -1 : 1;
      this.zoomIndex = Math.max(
        0,
        Math.min(GAME_CONFIG.camera.zoomLevels.length - 1, this.zoomIndex + dir),
      );
      this.zoom = GAME_CONFIG.camera.zoomLevels[this.zoomIndex]!;
    }

    // Free-cam with edge scrolling or WASD when holding shift.
    const margin = GAME_CONFIG.camera.edgeScrollMargin;
    const panSpeed = GAME_CONFIG.camera.panSpeed / this.zoom;
    if (mouse.x < margin) this.cameraTargetX -= panSpeed * dt;
    else if (mouse.x > this.ctx.app.renderer.width - margin)
      this.cameraTargetX += panSpeed * dt;
    if (mouse.y < margin) this.cameraTargetY -= panSpeed * dt;
    else if (mouse.y > this.ctx.app.renderer.height - margin)
      this.cameraTargetY += panSpeed * dt;

    // Clamp camera target to world.
    this.cameraTargetX = Math.max(0, Math.min(GAME_CONFIG.world.width, this.cameraTargetX));
    this.cameraTargetY = Math.max(0, Math.min(GAME_CONFIG.world.height, this.cameraTargetY));

    // Firing.
    const world = this.screenToWorld(mouse.x, mouse.y);
    if (mouse.leftClicked) {
      this.combat.fireMainBattery(this.player, world.x, world.y, 'he');
    }
    if (mouse.rightClicked && this.player.stats.torpedo) {
      this.combat.fireTorpedoes(this.player, world.x, world.y);
    }
  }

  private updateCamera(dt: number): void {
    const lerp = 1 - Math.exp(-GAME_CONFIG.camera.lerp * dt);
    this.cameraX += (this.cameraTargetX - this.cameraX) * lerp;
    this.cameraY += (this.cameraTargetY - this.cameraY) * lerp;
    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    const { width, height } = this.ctx.app.renderer;
    this.worldRoot.scale.set(this.zoom);
    this.worldRoot.x = width / 2 - this.cameraX * this.zoom;
    this.worldRoot.y = height / 2 - this.cameraY * this.zoom;
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const { width, height } = this.ctx.app.renderer;
    return {
      x: (sx - width / 2) / this.zoom + this.cameraX,
      y: (sy - height / 2) / this.zoom + this.cameraY,
    };
  }

  private centerCameraOnPlayer(): void {
    this.cameraTargetX = this.player.x;
    this.cameraTargetY = this.player.y;
  }

  // --- wake trails ----------------------------------------------------

  private updateWakes(dt: number): void {
    // Spawn a new wake particle behind every moving ship.
    for (const ship of this.ships) {
      if (!ship.alive) continue;
      if (Math.abs(ship.movement.speed) < 1) continue;
      const rad = (ship.movement.heading * Math.PI) / 180;
      const sternX = ship.x - Math.cos(rad) * (ship.stats.hullRadius + 4);
      const sternY = ship.y - Math.sin(rad) * (ship.stats.hullRadius + 4);
      this.wakeParticles.push({ x: sternX, y: sternY, age: 0, ownerId: ship.id });
    }
    // Age/cull + draw.
    for (let i = this.wakeParticles.length - 1; i >= 0; i--) {
      const p = this.wakeParticles[i]!;
      p.age += dt;
      if (p.age > 3) this.wakeParticles.splice(i, 1);
    }
    this.renderWakes();
  }

  private wakeSprites: Sprite[] = [];

  private renderWakes(): void {
    while (this.wakeSprites.length < this.wakeParticles.length) {
      const s = new Sprite(this.ctx.assets.getTexture('fx.wake'));
      s.anchor.set(0.5);
      this.wakesLayer.addChild(s);
      this.wakeSprites.push(s);
    }
    for (let i = 0; i < this.wakeSprites.length; i++) {
      const s = this.wakeSprites[i]!;
      const p = this.wakeParticles[i];
      if (!p) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.x = p.x;
      s.y = p.y;
      const t = p.age / 3;
      s.alpha = Math.max(0, 0.45 - t * 0.45);
      s.scale.set(0.6 + t * 1.4);
    }
  }

  // --- match state -----------------------------------------------------

  private togglePause(): void {
    if (this.matchEnded) return;
    this.paused = !this.paused;
    this.pauseOverlay.visible = this.paused;
    if (this.paused) this.ctx.loop.pause();
    else this.ctx.loop.resume();
  }

  private onShipSunk(e: { shipId: string; wasPlayer: boolean }): void {
    this.ai.unregister(e.shipId);
    if (e.wasPlayer) {
      this.finishMatch('defeat');
      this.ctx.assets.play('sfx.sinking', 0.8);
      return;
    }
    this.ctx.assets.play('sfx.sinking', 0.5);
    const anyAlive = this.ships.some((s) => s.team === 'enemy' && s.alive);
    if (!anyAlive) this.finishMatch('victory');
  }

  private finishMatch(outcome: 'victory' | 'defeat' | 'draw'): void {
    if (this.matchEnded) return;
    this.matchEnded = true;
    const elapsed = GAME_CONFIG.match.durationSeconds - this.matchTimeRemaining;
    const shipsKilled = this.ships.filter((s) => s.team === 'enemy' && !s.alive).length;
    const damageDealt = Math.round(this.player.damageDealt);
    const survived = this.player.alive;
    const xpEarned = Math.round(
      (damageDealt * 0.1 + shipsKilled * 350 + (survived ? 150 : 0)) *
        this.player.stats.xpMultiplier,
    );
    this.ctx.session.lastResult = {
      outcome,
      damageDealt,
      shipsKilled,
      survived,
      timeElapsed: elapsed,
      xpEarned,
    };
    this.ctx.bus.emit('match:ended', {
      outcome,
      playerSurvived: survived,
      damageDealt,
      shipsKilled,
      timeElapsed: elapsed,
    });
  }

  private showResultScene(): void {
    this.matchEnded = true;
    void (async () => {
      const { ResultScene } = await import('./ResultScene');
      await this.ctx.manager.replace(new ResultScene());
    })();
  }
}
