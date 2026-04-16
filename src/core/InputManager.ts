/**
 * Centralised keyboard + mouse input handler.
 *
 * Keyboard keys are tracked as a lowercase Set (works for A-Z plus
 * special names like "arrowup", " " for space, "escape", ...).
 *
 * Mouse state includes the latest screen-space position and per-frame
 * button states with convenient "just pressed" semantics.
 */

export interface MouseState {
  /** Screen-space X in CSS pixels (origin = top-left of canvas). */
  x: number;
  y: number;
  /** True if the button is currently held. */
  leftDown: boolean;
  rightDown: boolean;
  middleDown: boolean;
  /** One-shot: true for exactly one frame after a click. */
  leftClicked: boolean;
  rightClicked: boolean;
  /** Wheel delta accumulated this frame. Sign: up=negative, down=positive. */
  wheel: number;
}

type Listener = () => void;

export class InputManager {
  private readonly keys: Set<string> = new Set();
  private readonly keysPressed: Set<string> = new Set();
  private readonly keysReleased: Set<string> = new Set();

  private readonly mouse: MouseState = {
    x: 0,
    y: 0,
    leftDown: false,
    rightDown: false,
    middleDown: false,
    leftClicked: false,
    rightClicked: false,
    wheel: 0,
  };

  private readonly keyListeners: Map<string, Set<Listener>> = new Map();

  private readonly target: HTMLElement | Window;

  constructor(target: HTMLElement | Window = window) {
    this.target = target;
    this.attach();
  }

  /** True if `key` is currently held. `key` is case-insensitive. */
  isDown(key: string): boolean {
    return this.keys.has(key.toLowerCase());
  }

  /** True if `key` was pressed exactly this frame. */
  wasPressed(key: string): boolean {
    return this.keysPressed.has(key.toLowerCase());
  }

  /** True if `key` was released exactly this frame. */
  wasReleased(key: string): boolean {
    return this.keysReleased.has(key.toLowerCase());
  }

  /** Register a callback that fires whenever `key` is pressed. */
  onKeyPress(key: string, listener: Listener): () => void {
    const lower = key.toLowerCase();
    let set = this.keyListeners.get(lower);
    if (!set) {
      set = new Set();
      this.keyListeners.set(lower, set);
    }
    set.add(listener);
    return () => set?.delete(listener);
  }

  /** Snapshot of the mouse state. Callers must treat as read-only. */
  getMouse(): Readonly<MouseState> {
    return this.mouse;
  }

  /**
   * Must be called once per frame AFTER systems have consumed the
   * per-frame state. Clears one-shot flags like "just pressed".
   */
  endFrame(): void {
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mouse.leftClicked = false;
    this.mouse.rightClicked = false;
    this.mouse.wheel = 0;
  }

  /** Disconnect all listeners. */
  destroy(): void {
    this.detach();
    this.keys.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.keyListeners.clear();
  }

  // --- internal wiring -------------------------------------------------

  private attach(): void {
    const t = this.target as EventTarget;
    t.addEventListener('keydown', this.onKeyDown as EventListener);
    t.addEventListener('keyup', this.onKeyUp as EventListener);
    t.addEventListener('mousemove', this.onMouseMove as EventListener);
    t.addEventListener('mousedown', this.onMouseDown as EventListener);
    t.addEventListener('mouseup', this.onMouseUp as EventListener);
    t.addEventListener('wheel', this.onWheel as EventListener, { passive: true } as AddEventListenerOptions);
    t.addEventListener('contextmenu', this.onContextMenu as EventListener);
    t.addEventListener('blur', this.onBlur as EventListener);
  }

  private detach(): void {
    const t = this.target as EventTarget;
    t.removeEventListener('keydown', this.onKeyDown as EventListener);
    t.removeEventListener('keyup', this.onKeyUp as EventListener);
    t.removeEventListener('mousemove', this.onMouseMove as EventListener);
    t.removeEventListener('mousedown', this.onMouseDown as EventListener);
    t.removeEventListener('mouseup', this.onMouseUp as EventListener);
    t.removeEventListener('wheel', this.onWheel as EventListener);
    t.removeEventListener('contextmenu', this.onContextMenu as EventListener);
    t.removeEventListener('blur', this.onBlur as EventListener);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (!this.keys.has(k)) {
      this.keysPressed.add(k);
      const listeners = this.keyListeners.get(k);
      if (listeners) {
        for (const l of listeners) l();
      }
    }
    this.keys.add(k);
    // Prevent browser scrolling when playing.
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    this.keysReleased.add(k);
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
  };

  private onMouseDown = (e: MouseEvent): void => {
    switch (e.button) {
      case 0:
        if (!this.mouse.leftDown) this.mouse.leftClicked = true;
        this.mouse.leftDown = true;
        break;
      case 1:
        this.mouse.middleDown = true;
        break;
      case 2:
        if (!this.mouse.rightDown) this.mouse.rightClicked = true;
        this.mouse.rightDown = true;
        break;
      default:
        break;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    switch (e.button) {
      case 0:
        this.mouse.leftDown = false;
        break;
      case 1:
        this.mouse.middleDown = false;
        break;
      case 2:
        this.mouse.rightDown = false;
        break;
      default:
        break;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    this.mouse.wheel += e.deltaY;
  };

  private onContextMenu = (e: Event): void => {
    // Prevent the right-click menu so RMB can be used for torpedoes.
    e.preventDefault();
  };

  private onBlur = (): void => {
    // Release every key to avoid "stuck" input when focus is lost.
    this.keys.clear();
  };
}
