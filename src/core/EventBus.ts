/**
 * Strongly-typed publish/subscribe event bus.
 *
 * All inter-system communication goes through here so systems stay
 * decoupled. Extend `GameEvents` with new event names as the game grows.
 */

export interface ShipSunkEvent {
  shipId: string;
  shipName: string;
  killerId: string | null;
  wasPlayer: boolean;
}

export interface DamageDealtEvent {
  targetId: string;
  attackerId: string | null;
  damage: number;
  kind: 'ap' | 'he' | 'torpedo' | 'fire' | 'flood';
  position: { x: number; y: number };
  isPlayerAttacker: boolean;
  isPlayerTarget: boolean;
}

export interface MatchEndedEvent {
  outcome: 'victory' | 'defeat' | 'draw';
  playerSurvived: boolean;
  damageDealt: number;
  shipsKilled: number;
  timeElapsed: number;
}

export interface SceneChangeEvent {
  from: string | null;
  to: string;
}

export interface KillFeedEvent {
  message: string;
  attacker: string | null;
  victim: string;
}

export interface GameEvents {
  'ship:sunk': ShipSunkEvent;
  'damage:dealt': DamageDealtEvent;
  'match:ended': MatchEndedEvent;
  'scene:change': SceneChangeEvent;
  'killfeed:entry': KillFeedEvent;
  'ui:toast': { message: string; duration?: number };
}

export type GameEventName = keyof GameEvents;

type Handler<K extends GameEventName> = (payload: GameEvents[K]) => void;

/**
 * Lightweight typed event bus. A new instance is created per-game so
 * there's no cross-session leakage.
 */
export class EventBus {
  private readonly listeners: Map<GameEventName, Set<Handler<GameEventName>>> = new Map();

  /** Subscribe to a named event. Returns an unsubscribe function. */
  on<K extends GameEventName>(event: K, handler: Handler<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Handler<GameEventName>);
    return () => this.off(event, handler);
  }

  /** Subscribe once; auto-unsubscribes after the first invocation. */
  once<K extends GameEventName>(event: K, handler: Handler<K>): () => void {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  /** Remove a previously-registered handler. */
  off<K extends GameEventName>(event: K, handler: Handler<K>): void {
    this.listeners.get(event)?.delete(handler as Handler<GameEventName>);
  }

  /** Fire-and-forget broadcast to all subscribers of `event`. */
  emit<K extends GameEventName>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    // Copy to avoid "set mutated during iteration" issues if a handler
    // unsubscribes.
    for (const handler of [...set]) {
      try {
        (handler as Handler<K>)(payload);
      } catch (err) {
        // Never allow a listener to crash the bus.
        console.error(`[EventBus] Handler for "${String(event)}" threw:`, err);
      }
    }
  }

  /** Remove every handler. Called when tearing down a scene/game. */
  clear(): void {
    this.listeners.clear();
  }
}

/** Global singleton used by scenes/systems that don't own a bus. */
export const globalEventBus = new EventBus();
