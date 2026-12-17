# 🏍️ Moto Rush

A physics-based motocross game built with **Angular** and the HTML5 Canvas. Ride, flip and jump through **12 handcrafted worlds**, from sunny meadows to the moon and an erupting volcano.

**▶ Play it on GitHub Pages:** `https://<your-user>.github.io/moto-rush/`

## Features

- **Real-time physics.** A soft-body bike with spring suspension, rider weight, wheel traction, air control and ragdoll crashes, simulated at a fixed 240 Hz.
- **12 levels in 12 themes.** Meadow, farm, desert, canyon, forest, snow (icy grip), toxic swamp, neon city, storm coast, moon base (low gravity), crystal caverns and a volcano finale. Every theme has its own parallax scenery, decorations, weather and hazards (water, acid, lava, bottomless voids).
- **Procedural, deterministic courses.** Hills, whoops, ramps, gap jumps, drops, stairs and big climbs, generated from each level's seed so a level is identical every time.
- **Tricks and scoring.** Backflips, frontflips, multi-flips, Big Air and wheelies, plus coins, a time bonus and a 3-star par time per level.
- **Checkpoints, fuel cans and crash recovery.** Retry from your last checkpoint, or restart the level.
- **Garage upgrades.** Spend the coins you earn on Engine, Tires, Suspension and Fuel Tank, five levels each.
- **Progression.** Levels unlock one by one. Stars, best times, coins, upgrades and stats are saved in `localStorage`.
- **Controls for every device.** Keyboard, on-screen multi-touch buttons (shown automatically on touch devices) and gamepad.
- **Synthesized audio.** Engine sound tied to RPM, sound effects and a procedural music loop, all made with WebAudio, so there are no audio files to download.
- **Polish.** Countdown, trick popups, particles, screen shake, a pause menu, auto-pause when the tab is hidden, fullscreen, a prompt to rotate the phone to landscape, and support for reduced motion and safe-area insets.
- **Small download.** About 70 KB gzipped in total, with no runtime dependencies besides Angular.

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Throttle | ↑ / W / Space | GAS | RT / A |
| Brake / reverse | ↓ / S | BRAKE | LT / B |
| Lean back | ← / A | ↺ | Left stick ← |
| Lean forward | → / D | ↻ | Left stick → |
| Pause | Esc / P | ❚❚ | Start |
| Retry after a crash | Enter / R | Retry | — |

## Development

```bash
npm install
npm start          # dev server at http://localhost:4200
npm run build      # production build into dist/moto-rush/browser
npm run playtest   # headless autopilot run through all 12 levels
```

In development builds, add `?autopilot` to the URL to let the AI ride. This is useful for QA.

### Project layout

```
src/app/
  game/            framework-free game engine
    world.ts       physics: bike, suspension, contacts, tricks, pickups, hazards
    terrain.ts     seeded procedural course generator and collision queries
    levels.ts      the 12 level and theme definitions, par times
    renderer.ts    canvas renderer: parallax, decor, bike and rider, weather
    engine.ts      game loop, input (keyboard/touch/gamepad), events, camera
    autopilot.ts   AI rider used by the menu demo and the playtests
    particles.ts   particle system
  core/            Angular services: audio, progress/save data, navigation
  screens/         menu, level select, garage, how-to, settings, game + HUD
tools/playtest.ts  CI check that every level can be finished
```

## Deployment

On every push to `main`, `.github/workflows/deploy.yml`:

1. runs the playtest,
2. builds with a relative base href, so the game works under any repository name, and
3. publishes the build to the `gh-pages` branch.

In **Settings → Pages**, the source should be **Deploy from a branch → `gh-pages` / root**.

## License

MIT
