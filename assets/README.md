# Assets

The shipping framework doesn't require any pre-built art or audio
— `src/core/AssetLoader.ts` procedurally generates:

- Sprites (ships, projectiles, FX, islands) drawn into `<canvas>` and
  wrapped in Pixi Textures.
- Audio clips (SFX + ambient drones) synthesized via Web Audio and
  wrapped in Howl instances.

When replacing the placeholders with real assets, drop them into
the matching subfolders:

```
assets/
├── sprites/     # Top-down 2D ship and FX PNGs
├── maps/        # Tile sheets for the ocean/islands
├── sounds/      # mp3/wav SFX and loops
└── fonts/       # custom WOFF/WOFF2 fonts
```

Then update the keys in `AssetLoader.ts` to prefer the files over the
canvas/audio fallbacks.
