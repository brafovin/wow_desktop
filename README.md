# Naval Warfare

A 2D top-down naval warfare strategy game inspired by World of Warships.
Built as a desktop Electron application with a TypeScript + Pixi.js v8
renderer and Howler.js audio.

## Tech Stack

- **Electron** — cross-platform desktop shell (`electron/main.ts` +
  `electron/preload.ts`).
- **TypeScript** (strict mode) — every line of gameplay code.
- **Pixi.js v8** — WebGL rendering for ocean, ships, projectiles and UI.
- **Vite** — dev server and bundler for the renderer.
- **Howler.js** — audio engine (SFX and ambient music).

## Quick start

```bash
npm install
npm run dev        # Vite renderer only (open http://localhost:5173)
npm run dev:electron # Vite + Electron shell (recommended for gameplay)
npm run build      # type-check, build Vite bundle, compile Electron
npm run dist       # build native installers via electron-builder
```

## Controls

| Key / Input      | Action                                              |
| ---------------- | --------------------------------------------------- |
| `W` / `↑`        | Throttle up (stop → ¼ → ½ → ¾ → full)              |
| `S` / `↓`        | Throttle down / reverse                             |
| `A` / `←`        | Rudder left                                         |
| `D` / `→`        | Rudder right                                        |
| Mouse (edge)     | Pan camera at screen borders                        |
| Mouse wheel      | Zoom (3 levels)                                     |
| `Space`          | Snap camera to player ship                          |
| Left click       | Fire main battery                                   |
| Right click      | Launch torpedoes (destroyer only)                   |
| `M`              | Toggle mini-map size                                |
| `Esc`            | Pause / resume                                      |

## Project layout

See `src/` for the full structure; highlights:

- `src/core/` — GameLoop, InputManager, AssetLoader, EventBus
- `src/scenes/` — SceneManager and the four gameplay scenes
- `src/entities/` — Ship base class, class variants, projectiles
- `src/systems/` — Physics, Combat, AI, Fog-of-war, Mini-map
- `src/ui/` — HUD, crosshair, damage numbers
- `src/map/` — OceanMap, Islands, WeatherSystem
- `src/config/` — Balance and global constants (edit here to tune)

## Assets

Placeholders are generated at runtime (see `assets/README.md`). Drop
real art / audio into `assets/` and wire it up in `AssetLoader.ts`.
