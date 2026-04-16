import { Application, Container } from 'pixi.js';
import { Howler } from 'howler';
import { AssetLoader } from './core/AssetLoader';
import { GameLoop } from './core/GameLoop';
import { InputManager } from './core/InputManager';
import { EventBus } from './core/EventBus';
import { SceneManager, SessionState } from './scenes/SceneManager';
import { MainMenuScene } from './scenes/MainMenuScene';
import { GAME_CONFIG } from './config/GameConfig';

/**
 * Renderer-process entry point.
 *
 * Bootstraps:
 *  - Pixi.js Application (WebGL renderer).
 *  - Core utilities: AssetLoader, GameLoop, InputManager, EventBus.
 *  - SceneManager and the initial MainMenuScene.
 *  - Window resize handling.
 *
 * All gameplay code lives downstream of this file.
 */
async function bootstrap(): Promise<void> {
  const appEl = document.getElementById('app');
  const loadingEl = document.getElementById('loading');
  if (!appEl) throw new Error('#app element missing from index.html');

  // Master volume & a11y: mute when the tab is hidden.
  Howler.volume(GAME_CONFIG.audio.masterVolume);
  document.addEventListener('visibilitychange', () => {
    Howler.mute(document.hidden);
  });

  // Pixi.
  const app = new Application();
  await app.init({
    background: GAME_CONFIG.colors.background,
    resizeTo: window,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
    preference: 'webgl',
  });
  appEl.appendChild(app.canvas);

  // Loading screen while we generate textures/audio.
  const assets = new AssetLoader();
  await assets.load();
  loadingEl?.classList.add('hidden');

  // Core services.
  const loop = new GameLoop({ maxDelta: 0.1 });
  const input = new InputManager(window);
  const bus = new EventBus();

  // Root container & scene manager.
  const root = new Container();
  app.stage.addChild(root);

  const session: SessionState = {
    selectedShipClass: 'cruiser',
    lastResult: null,
  };

  const manager = new SceneManager(
    { app, loop, input, assets, bus, session },
    root,
  );

  // Resize handling keeps canvas & scenes in sync.
  const onResize = () => {
    manager.resize(app.renderer.width, app.renderer.height);
  };
  window.addEventListener('resize', onResize);
  onResize();

  // Wire the loop -> scene manager.
  loop.onUpdate((dt, total) => {
    manager.update(dt, total);
  });
  loop.onRender((dt, total) => {
    manager.render(dt, total);
  });

  // Start with the main menu.
  await manager.replace(new MainMenuScene());
  loop.start();

  // Expose a minimal debug API on the window for development.
  (window as unknown as { __naval?: unknown }).__naval = { app, loop, bus, session };
}

bootstrap().catch((err) => {
  console.error('[Bootstrap] Fatal error:', err);
  const loadingEl = document.getElementById('loading');
  if (loadingEl) {
    loadingEl.textContent = 'Failed to start: ' + String(err);
    loadingEl.classList.remove('hidden');
  }
});
