import { Assets, Texture } from 'pixi.js';
import { Howl } from 'howler';

/**
 * Asset bootstrap.
 *
 * In production we'd ship pre-made sprites and audio under `/assets`.
 * For the framework stage we procedurally generate fallback textures
 * from canvas primitives and synthesize short SFX with Web Audio so
 * the project runs out-of-the-box without any binary assets.
 */

export type SpriteKey =
  | 'ship.battleship'
  | 'ship.cruiser'
  | 'ship.destroyer'
  | 'ship.wreck'
  | 'projectile.shell'
  | 'projectile.torpedo'
  | 'fx.muzzle'
  | 'fx.splash'
  | 'fx.explosion'
  | 'fx.fire'
  | 'fx.wake'
  | 'island.large'
  | 'island.small';

export type SoundKey =
  | 'sfx.mainGun'
  | 'sfx.torpedo'
  | 'sfx.explosion'
  | 'sfx.splash'
  | 'sfx.sinking'
  | 'music.battle'
  | 'music.menu';

export class AssetLoader {
  private textures: Map<SpriteKey, Texture> = new Map();
  private sounds: Map<SoundKey, Howl> = new Map();
  private loaded: boolean = false;

  /** Kick off loading. Safe to call multiple times. */
  async load(): Promise<void> {
    if (this.loaded) return;
    try {
      await this.generateTextures();
      this.generateSounds();
      this.loaded = true;
    } catch (err) {
      // Surface but never throw from the bootstrap. We still want the
      // game to run; it'll use magenta-pink fallback rectangles for
      // any missing textures.
      console.error('[AssetLoader] Failed to prepare assets', err);
    }
  }

  /** Returns the texture for `key`, or a bright-pink fallback. */
  getTexture(key: SpriteKey): Texture {
    const t = this.textures.get(key);
    if (t) return t;
    console.warn(`[AssetLoader] Missing texture "${key}"; using fallback.`);
    return Texture.WHITE;
  }

  /** Returns the Howl for `key`, or undefined if missing. */
  getSound(key: SoundKey): Howl | undefined {
    return this.sounds.get(key);
  }

  /** Plays a sound by key. No-op if the key is unknown. */
  play(key: SoundKey, volume: number = 1): number | undefined {
    const snd = this.sounds.get(key);
    if (!snd) return undefined;
    const id = snd.play();
    snd.volume(volume, id);
    return id;
  }

  /** Release all GPU/audio resources. */
  destroy(): void {
    for (const t of this.textures.values()) t.destroy(true);
    for (const s of this.sounds.values()) s.unload();
    this.textures.clear();
    this.sounds.clear();
    this.loaded = false;
  }

  // --- procedural generation ------------------------------------------

  /**
   * Build every texture as a canvas ImageBitmap and register with Pixi.
   * Kept simple enough to inspect quickly in dev-tools.
   */
  private async generateTextures(): Promise<void> {
    this.textures.set('ship.battleship', await this.makeShipTexture(140, 34, 0x4a5a6c));
    this.textures.set('ship.cruiser', await this.makeShipTexture(110, 26, 0x516679));
    this.textures.set('ship.destroyer', await this.makeShipTexture(86, 18, 0x627d91));
    this.textures.set('ship.wreck', await this.makeShipTexture(110, 26, 0x2b2f34, true));

    this.textures.set('projectile.shell', await this.makeCircleTexture(6, 0xf6e0a0));
    this.textures.set('projectile.torpedo', await this.makeTorpedoTexture(38, 8));

    this.textures.set('fx.muzzle', await this.makeRadialTexture(64, 0xffddaa));
    this.textures.set('fx.splash', await this.makeRadialTexture(72, 0x9cd6ff));
    this.textures.set('fx.explosion', await this.makeRadialTexture(96, 0xffb347));
    this.textures.set('fx.fire', await this.makeRadialTexture(44, 0xff5a2c));
    this.textures.set('fx.wake', await this.makeRadialTexture(36, 0xe0f0ff));

    this.textures.set('island.large', await this.makeIslandTexture(220));
    this.textures.set('island.small', await this.makeIslandTexture(140));

    // Register with Pixi's Assets cache by URL alias so code that
    // prefers `Assets.get(key)` also works.
    for (const [key, texture] of this.textures) {
      Assets.cache.set(key, texture);
    }
  }

  private async makeShipTexture(
    length: number,
    width: number,
    tint: number,
    sunk: boolean = false,
  ): Promise<Texture> {
    const canvas = document.createElement('canvas');
    canvas.width = length;
    canvas.height = width;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;

    // Hull base gradient.
    const grad = ctx.createLinearGradient(0, 0, 0, width);
    grad.addColorStop(0, `#${this.shade(tint, 1.2).toString(16).padStart(6, '0')}`);
    grad.addColorStop(0.5, `#${tint.toString(16).padStart(6, '0')}`);
    grad.addColorStop(1, `#${this.shade(tint, 0.55).toString(16).padStart(6, '0')}`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, width / 2);
    ctx.lineTo(width * 0.7, 0);
    ctx.lineTo(length - width * 0.4, 0);
    ctx.lineTo(length, width / 2);
    ctx.lineTo(length - width * 0.4, width);
    ctx.lineTo(width * 0.7, width);
    ctx.closePath();
    ctx.fill();

    // Deck detail: superstructure.
    ctx.fillStyle = `#${this.shade(tint, 1.6).toString(16).padStart(6, '0')}`;
    ctx.fillRect(length * 0.42, width * 0.2, length * 0.16, width * 0.6);
    ctx.fillRect(length * 0.32, width * 0.3, length * 0.08, width * 0.4);
    ctx.fillRect(length * 0.6, width * 0.3, length * 0.08, width * 0.4);

    // Turrets: a few small circles along center line.
    ctx.fillStyle = '#1a1f27';
    for (const p of [0.18, 0.28, 0.72, 0.85]) {
      ctx.beginPath();
      ctx.arc(length * p, width / 2, width * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    if (sunk) {
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, length, width);
    }

    const bitmap = await createImageBitmap(canvas);
    return Texture.from(bitmap);
  }

  private async makeCircleTexture(diameter: number, color: number): Promise<Texture> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = diameter;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;
    const grad = ctx.createRadialGradient(
      diameter / 2,
      diameter / 2,
      0,
      diameter / 2,
      diameter / 2,
      diameter / 2,
    );
    grad.addColorStop(0, `#${color.toString(16).padStart(6, '0')}`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, diameter, diameter);
    const bitmap = await createImageBitmap(canvas);
    return Texture.from(bitmap);
  }

  private async makeRadialTexture(diameter: number, color: number): Promise<Texture> {
    return this.makeCircleTexture(diameter, color);
  }

  private async makeTorpedoTexture(length: number, width: number): Promise<Texture> {
    const canvas = document.createElement('canvas');
    canvas.width = length;
    canvas.height = width;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;
    const grad = ctx.createLinearGradient(0, 0, length, 0);
    grad.addColorStop(0, '#4c5866');
    grad.addColorStop(1, '#8ea1b5');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, width / 2);
    ctx.lineTo(width, 0);
    ctx.lineTo(length - 4, 0);
    ctx.lineTo(length, width / 2);
    ctx.lineTo(length - 4, width);
    ctx.lineTo(width, width);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3c33b';
    ctx.fillRect(length - 6, width * 0.3, 3, width * 0.4);
    const bitmap = await createImageBitmap(canvas);
    return Texture.from(bitmap);
  }

  private async makeIslandTexture(diameter: number): Promise<Texture> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = diameter;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.WHITE;

    // Sand halo.
    const grad = ctx.createRadialGradient(
      diameter / 2,
      diameter / 2,
      diameter * 0.1,
      diameter / 2,
      diameter / 2,
      diameter / 2,
    );
    grad.addColorStop(0, '#b59461');
    grad.addColorStop(0.45, '#8a6f44');
    grad.addColorStop(0.7, '#5b6b47');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(diameter / 2, diameter / 2, diameter / 2, 0, Math.PI * 2);
    ctx.fill();

    // Foliage dots.
    for (let i = 0; i < 12; i++) {
      const r = diameter * (0.05 + Math.random() * 0.07);
      const angle = Math.random() * Math.PI * 2;
      const dist = diameter * (0.08 + Math.random() * 0.22);
      ctx.fillStyle = i % 2 === 0 ? '#2f5a32' : '#3b6c41';
      ctx.beginPath();
      ctx.arc(
        diameter / 2 + Math.cos(angle) * dist,
        diameter / 2 + Math.sin(angle) * dist,
        r,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    const bitmap = await createImageBitmap(canvas);
    return Texture.from(bitmap);
  }

  private shade(color: number, factor: number): number {
    const r = Math.min(255, Math.max(0, Math.floor(((color >> 16) & 0xff) * factor)));
    const g = Math.min(255, Math.max(0, Math.floor(((color >> 8) & 0xff) * factor)));
    const b = Math.min(255, Math.max(0, Math.floor((color & 0xff) * factor)));
    return (r << 16) | (g << 8) | b;
  }

  // --- audio generation ------------------------------------------------

  /**
   * Synthesize short PCM clips via Web Audio and wrap them in Howl
   * instances so the rest of the game can treat them uniformly.
   */
  private generateSounds(): void {
    const register = (key: SoundKey, buffer: AudioBuffer, loop: boolean = false) => {
      const url = this.bufferToWavDataUrl(buffer);
      this.sounds.set(
        key,
        new Howl({ src: [url], loop, format: ['wav'], preload: true, html5: false }),
      );
    };

    const AC =
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ??
      AudioContext;
    const ctx = new AC();
    try {
      register('sfx.mainGun', this.synthBoom(ctx, 0.8, 90));
      register('sfx.torpedo', this.synthHiss(ctx, 1.2));
      register('sfx.explosion', this.synthBoom(ctx, 1.3, 60));
      register('sfx.splash', this.synthHiss(ctx, 0.4));
      register('sfx.sinking', this.synthGroan(ctx, 2.2));
      register('music.battle', this.synthDrone(ctx, 6, [55, 82.4, 110]), true);
      register('music.menu', this.synthDrone(ctx, 6, [65.4, 98.0, 130.8]), true);
    } finally {
      void ctx.close();
    }
  }

  private synthBoom(ctx: AudioContext, durationSec: number, baseFreq: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 3.5);
      const noise = (Math.random() * 2 - 1) * 0.65;
      const tone = Math.sin(2 * Math.PI * baseFreq * t * (1 + 0.3 * Math.sin(6 * t)));
      data[i] = env * (0.7 * noise + 0.3 * tone);
    }
    return buffer;
  }

  private synthHiss(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 2.2);
      // Low-passed white noise.
      const white = Math.random() * 2 - 1;
      prev = prev * 0.8 + white * 0.2;
      data[i] = env * prev * 0.55;
    }
    return buffer;
  }

  private synthGroan(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.sin((Math.PI * t) / durationSec);
      const f = 80 - 20 * (t / durationSec);
      data[i] = env * Math.sin(2 * Math.PI * f * t) * 0.6;
    }
    return buffer;
  }

  private synthDrone(ctx: AudioContext, durationSec: number, freqs: number[]): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const f of freqs) {
        sample += Math.sin(2 * Math.PI * f * t);
      }
      sample /= freqs.length;
      // Slow LFO amplitude.
      sample *= 0.35 * (0.7 + 0.3 * Math.sin(t * 0.7));
      data[i] = sample;
    }
    return buffer;
  }

  /** Encodes a mono AudioBuffer as a base64 WAV data URL (16-bit PCM). */
  private bufferToWavDataUrl(buffer: AudioBuffer): string {
    const numChannels = 1;
    const sampleRate = buffer.sampleRate;
    const samples = buffer.getChannelData(0);
    const blockAlign = numChannels * 2;
    const dataSize = samples.length * 2;
    const headerSize = 44;
    const totalSize = headerSize + dataSize;
    const arr = new ArrayBuffer(totalSize);
    const view = new DataView(arr);

    const writeString = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeString(0, 'RIFF');
    view.setUint32(4, totalSize - 8, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }

    // Convert to base64 without overflowing the call stack.
    const bytes = new Uint8Array(arr);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(
        null,
        Array.from(bytes.subarray(i, Math.min(i + chunk, bytes.length))),
      );
    }
    return `data:audio/wav;base64,${btoa(binary)}`;
  }
}
