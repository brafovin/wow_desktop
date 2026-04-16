import { Ship, Team } from './Ship';
import type { AssetLoader } from '../core/AssetLoader';
import type { EventBus } from '../core/EventBus';

/**
 * Destroyer — fast, fragile and the only class carrying torpedoes.
 * All torpedo balancing lives in `SHIP_CONFIG.destroyer.torpedo`.
 */
export class Destroyer extends Ship {
  constructor(
    params: { id: string; team: Team; x: number; y: number; heading?: number; displayName?: string },
    assets: AssetLoader,
    bus: EventBus,
  ) {
    super({ ...params, shipClass: 'destroyer' }, assets, bus);
  }
}
