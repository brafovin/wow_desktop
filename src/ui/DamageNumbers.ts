import { Container, Text } from 'pixi.js';
import type { DamageNumber } from '../systems/CombatSystem';

/**
 * Floating damage numbers.
 *
 * Reads the authoritative list maintained by CombatSystem and renders
 * each number with a brief fade + upward drift. We recycle Text objects
 * in a pool so hot combat doesn't thrash GC.
 */

export class DamageNumbers {
  readonly container: Container = new Container();
  private readonly pool: Text[] = [];
  private activeCount: number = 0;

  /** Redraw from the current damage list. */
  update(damageNumbers: readonly DamageNumber[]): void {
    // Ensure pool is large enough.
    while (this.pool.length < damageNumbers.length) {
      const t = new Text({
        text: '',
        style: {
          fontFamily: 'Segoe UI',
          fontSize: 18,
          fontWeight: 'bold',
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 3 },
        },
      });
      t.anchor.set(0.5, 1);
      this.pool.push(t);
      this.container.addChild(t);
    }

    for (let i = 0; i < damageNumbers.length; i++) {
      const d = damageNumbers[i]!;
      const t = this.pool[i]!;
      const lifePct = Math.min(1, d.age / 1.4);
      t.visible = true;
      t.text = `-${d.amount.toLocaleString()}`;
      t.x = d.x;
      t.y = d.y - 40 - lifePct * 30;
      t.alpha = 1 - lifePct;
      t.style.fill = d.color;
      t.scale.set(1 + lifePct * 0.2);
    }

    // Hide unused pool members.
    for (let i = damageNumbers.length; i < this.pool.length; i++) {
      this.pool[i]!.visible = false;
    }
    this.activeCount = damageNumbers.length;
  }

  /** For stats/debug. */
  getActiveCount(): number {
    return this.activeCount;
  }
}
