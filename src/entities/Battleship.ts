import { Ship, Team } from './Ship';
import type { AssetLoader } from '../core/AssetLoader';
import type { EventBus } from '../core/EventBus';

/**
 * Battleship — heavy, slow-turning powerhouse.
 *
 * Currently an alias preset around the base Ship class. Subclasses keep
 * the door open for class-specific behaviors (e.g. spotter planes)
 * without rewiring the rest of the game.
 */
export class Battleship extends Ship {
  constructor(
    params: { id: string; team: Team; x: number; y: number; heading?: number; displayName?: string },
    assets: AssetLoader,
    bus: EventBus,
  ) {
    super({ ...params, shipClass: 'battleship' }, assets, bus);
  }
}
