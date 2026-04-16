import { Ship, Team } from './Ship';
import type { AssetLoader } from '../core/AssetLoader';
import type { EventBus } from '../core/EventBus';

/**
 * Cruiser — the balanced class. No torpedoes, but the best all-round
 * mix of speed, turn-rate and firepower.
 */
export class Cruiser extends Ship {
  constructor(
    params: { id: string; team: Team; x: number; y: number; heading?: number; displayName?: string },
    assets: AssetLoader,
    bus: EventBus,
  ) {
    super({ ...params, shipClass: 'cruiser' }, assets, bus);
  }
}
