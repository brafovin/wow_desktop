import { Application, Container } from 'pixi.js';
import type { AssetLoader } from '../core/AssetLoader';
import type { GameLoop } from '../core/GameLoop';
import type { InputManager } from '../core/InputManager';
import { EventBus } from '../core/EventBus';

/**
 * Scene contract.
 *
 * Each scene is mounted into the SceneManager's root container.
 * Lifecycle:
 *   - onEnter(): called once when becoming active (set up display + listeners)
 *   - update(dt): called every logic tick while active
 *   - render(dt): called every render tick while active (animations)
 *   - onExit(): called once when replaced/popped (destroy / unsubscribe)
 *   - resize(w, h): layout recompute for new viewport
 */
export interface Scene {
  readonly name: string;
  readonly container: Container;
  onEnter(ctx: SceneContext): void | Promise<void>;
  update(dt: number, totalTime: number): void;
  render?(dt: number, totalTime: number): void;
  onExit(): void;
  resize(width: number, height: number): void;
}

export interface SceneContext {
  app: Application;
  loop: GameLoop;
  input: InputManager;
  assets: AssetLoader;
  bus: EventBus;
  manager: SceneManager;
  /** Persistent gameplay state between scenes (ship selection, result etc.). */
  session: SessionState;
}

/** Session state shared between scenes for hand-offs. */
export interface SessionState {
  selectedShipClass: 'battleship' | 'cruiser' | 'destroyer';
  lastResult: {
    outcome: 'victory' | 'defeat' | 'draw';
    damageDealt: number;
    shipsKilled: number;
    survived: boolean;
    timeElapsed: number;
    xpEarned: number;
  } | null;
}

/**
 * Minimal stack-based scene manager.
 *
 * Supports: push (layer on top), pop (back to previous), replace.
 */
export class SceneManager {
  private readonly stack: Scene[] = [];
  /** Scenes that have finished onEnter and are safe to resize/update. */
  private readonly ready: WeakSet<Scene> = new WeakSet();

  constructor(
    private readonly ctx: Omit<SceneContext, 'manager'>,
    private readonly root: Container,
  ) {}

  /** Currently active scene (top of the stack), or null if empty. */
  current(): Scene | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  /** Replace the entire stack with a new scene. */
  async replace(scene: Scene): Promise<void> {
    while (this.stack.length > 0) {
      const top = this.stack.pop()!;
      this.ready.delete(top);
      top.onExit();
      this.root.removeChild(top.container);
    }
    await this.push(scene);
  }

  /** Push a scene on top, pausing (but not destroying) the previous one. */
  async push(scene: Scene): Promise<void> {
    const from = this.current();
    this.stack.push(scene);
    this.root.addChild(scene.container);
    // Scenes build their display hierarchy inside onEnter, so calling
    // resize() before onEnter would dereference uninitialised fields.
    // Let the scene lay itself out at the end of onEnter(), then we
    // forward any subsequent window resizes via SceneManager.resize().
    await scene.onEnter({ ...this.ctx, manager: this });
    this.ready.add(scene);
    scene.resize(this.ctx.app.renderer.width, this.ctx.app.renderer.height);
    this.ctx.bus.emit('scene:change', {
      from: from?.name ?? null,
      to: scene.name,
    });
  }

  /** Pop the top scene. Safe when the stack is empty. */
  pop(): void {
    const top = this.stack.pop();
    if (!top) return;
    this.ready.delete(top);
    top.onExit();
    this.root.removeChild(top.container);
    const next = this.current();
    this.ctx.bus.emit('scene:change', {
      from: top.name,
      to: next?.name ?? '(none)',
    });
  }

  /** Forward update to the current scene only (once it's ready). */
  update(dt: number, totalTime: number): void {
    const s = this.current();
    if (s && this.ready.has(s)) s.update(dt, totalTime);
  }

  /** Forward render hook to the current scene only (once it's ready). */
  render(dt: number, totalTime: number): void {
    const s = this.current();
    if (s && this.ready.has(s)) s.render?.(dt, totalTime);
  }

  /** Propagate resize to every ready scene in the stack. */
  resize(width: number, height: number): void {
    for (const s of this.stack) {
      if (this.ready.has(s)) s.resize(width, height);
    }
  }
}
