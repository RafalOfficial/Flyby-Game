# Flyby · Solara Coast

**[Play Flyby in your browser](https://flyby.rafalofficialyt.chatgpt.site/)** · [Download for offline play](https://github.com/RafalOfficial/Flyby-Game/releases/latest/download/Flyby.html) · [Report an issue](https://github.com/RafalOfficial/Flyby-Game/issues) · [MIT license](LICENSE)

Fly 32.23 km (20.03 miles) from a lighthouse island to a runway beyond the mountains. Race through 60 gates, start in any of seven regions or take one of five aircraft out in free flight. Flyby is a single-player WebGL 2 game. It runs in your browser without an account.

[![Kestrel above Azure Strait](docs/azure-strait.jpg)](https://flyby.rafalofficialyt.chatgpt.site/)

**[Run from source](#running-from-source)** · [Controls](#first-flight) · [Aircraft](#aircraft) · [Flight plan](#flight-plan) · [Graphics](#graphics) · [Contributing](#contributing)

## First flight

Open [the game](https://flyby.rafalofficialyt.chatgpt.site/) in a current browser with graphics acceleration enabled. For offline play, download **Flyby.html** from [Releases](https://github.com/RafalOfficial/Flyby-Game/releases/latest) and double-click it. The single file includes the game, models, world data and fonts. The first launch decompresses the terrain and prepares the shaders.

Choose a plane from the lower control bar or press **B**. Press **Space** to start. The plane is already moving at cruise speed, so leave the controls centred until you clear the first ring. Tap **D** to bank toward the second ring and use **Q** or **E** to adjust your heading. The white flight-path marker turns green when your current direction intersects the active gate.

Press **V** at the start screen for a guided flight. Open **Tab → Flight** to change the aircraft, paint, camera, sky or cruise speed. The Controls tab includes mouse steering, sensitivity and haptic feedback. Keyboard commands stay available with mouse steering enabled.

| Flying over the strait | Paused at the bridge |
| --- | --- |
| ![Flight instruments and gate](docs/flight.jpg) | ![Flight settings at the right edge](docs/settings.jpg) |

| Input | Action |
| --- | --- |
| W / S or ↑ / ↓ | Nose up / down |
| A / D or ← / → | Bank and turn |
| Q / E | Left / right rudder |
| Shift / Space or + / − | Increase / decrease throttle |
| L | Level the plane when **Hold attitude** is enabled |
| V | Engage or disengage autopilot |
| R | Repair and return to the last checkpoint, skip the crash replay or retry a landing |
| C | Cycle chase, wide and cockpit views |
| Drag / mouse wheel | Look around / adjust chase distance |
| Tab, Esc or P | Pause, go back or resume |
| G / B | Flight plan / hangar |
| F / H / M | Fullscreen / hide instruments / mute |
| O | Photo mode. Drag to orbit, scroll to zoom and press Enter to save a PNG |

**Mouse steering** uses the position of the pointer relative to the centre of the screen. Right-drag to look around. **Hold attitude** makes released controls retain the current pitch and bank. The default control mode levels the plane on release.

For a standard gamepad, use the left stick to fly, the right stick to look, the triggers to adjust throttle and the bumpers for rudder. A starts the flight, B recovers, X toggles autopilot, Y cycles the camera and Start pauses. On a touchscreen, use the left thumbstick and the right rudder and throttle buttons. Landscape gives the instruments more space.

## Aircraft

![Vector F-12 at full power over the keys](docs/afterburner.jpg)

Hold **Shift** to increase power. At full throttle the Vector crosses a typical 540-metre gap in just over three seconds. Ease off with **Space** before a tight turn. For a longer flight, enable **Scenic cruise** in Flight settings. It lowers starting speed and autopilot speed. You can still push the throttle all the way forward.

| Aircraft | Role | Cruise | Full power | Guided run | Scenic run |
| --- | --- | ---: | ---: | ---: | ---: |
| Kestrel 07 | Low-wing sport racer | 205 km/h | 353 km/h | 9m 32s | 22m 13s |
| Vector F-12 | Twin-engine fighter jet | 331 km/h | 641 km/h | 5m 55s | 9m 53s |
| Finch | Wood-and-wire homebuilt | 158 km/h | 259 km/h | 12m 21s | 24m 32s |
| Moth 28 | Radial-engine biplane | 184 km/h | 317 km/h | 10m 40s | 22m 41s |
| Marlin 04 | Twin-engine floatplane | 220 km/h | 374 km/h | 8m 55s | 20m 37s |

These are game speeds in level flight and rounded times for all 60 gates with autopilot. Climbing, turning and damage affect speed.

| Vector crossing the strait | Finch over Cypress Vale |
| --- | --- |
| ![Vector F-12 in the evening](docs/vector.jpg) | ![Finch at the viaduct](docs/finch.jpg) |
| **Moth over Crown Pass** | **Marlin at the keys** |
| ![Biplane between snowy peaks](docs/crown-pass.jpg) | ![Floatplane in golden light](docs/marlin.jpg) |
| **From the Kestrel** | **Runway 36 in the Vector** |
| ![Kestrel instruments](docs/cockpit.jpg) | ![Approaching the airfield](docs/approach.jpg) |

## Explore the coast

The opening strait is a good place to try **Free flight**. Follow the shoreline to the clock tower, bank over the marina, then head for the suspension bridge. Its centre channel is wide enough to fly under. Watch the cables and the moving traffic above the deck. Farther inland, look for the electric trains on the stone viaducts.

| Azure Strait marina | Suspension bridge |
| --- | --- |
| ![Sailing boats beside the hillside village](docs/port.jpg) | ![Road traffic beneath the towers](docs/crossing.jpg) |
| ![Balconies, roof tiles and shutters](docs/terraces.jpg) | ![Forest above the shingle beach](docs/woodland.jpg) |

These close-ups use the game renderer with a free camera. Press **O** during a flight to orbit your plane and take your own photos.

## Damage and recovery

A graze leaves a mark and triggers a warning. Watch the small plane above the airspeed display. Yellow shows wear and red marks a lost wing. With enough damage the plane pulls towards the injured side. A broken wing disengages autopilot. Bank the other way, add opposite rudder and raise the nose a little to stay up. Press **R** for a fresh aircraft at the last checkpoint.

A fatal impact starts a five-second replay. The camera swings out to the side and plays the approach and breakup at 65% speed. The direction of the blow and the damage already on the plane influence which joints fail first. A hard runway strike can fold the nose, tear off panels and leave skid marks. A water strike throws up spray and floating debris. Press **R** or select **Rejoin now** at any time to skip ahead. Recovery is automatic if you watch to the end.

| Right wing lost at the suspension bridge | High-speed runway impact |
| --- | --- |
| ![Kestrel after hitting a pylon](docs/wing-damage.jpg) | ![Kestrel breaking up on the runway](docs/impact.jpg) |

## Flight plan

Click the map or press **G**. Pick a region to practise a turn or use **Free flight** to explore without gates. Switching to free flight during a run keeps the aircraft in place. The seven regions are Azure Strait, Cypress Vale, The Switchbacks, Crown Pass, Pine Gorge, Sunset Keys and Cape Solara.

The next checkpoint is gold. The final gate is mint. Cross the disk inside the rim to count a gate. The inner 28 percent of its radius earns a centre pass. Missing a gate leaves it active so you can turn back. Passing a gate while damaged keeps the damage on the plane.

The game stores settings, aircraft colours, the latest rally checkpoint and personal bests in the current browser profile. Completing a gate replaces the previous rally bookmark. Free flight leaves it alone. For a clean time, start at Azure Strait, fly all 60 gates in one aircraft and avoid autopilot, recovery and reloading. The finish report also records practice and assisted runs. Different browser origins can have separate saves.

### Landing practice

Choose **Flight plan → Landing practice**. A wheeled plane starts on final for runway 36. The Marlin starts east of the runway, lined up with the yellow buoys. Follow the on-screen glide guidance with small pitch corrections. Beside the runway, aim for two white lights and two red. More white means high and more red means low. Keep the wings level and ease the nose up just before touchdown.

Press **V** on approach to watch the autopilot land. The plane slows to a stop. Hold **Shift** to build speed and **W** to lift off again. The handling and approach cues are for this game only.

Switching between a wheeled aircraft and the Marlin on final or while parked at the airfield transfers you between the strip and water lane at the same distance along the runway.

## Running from source

Use Node.js 24 and npm. The generated aircraft, scenery, sky, terrain and shader textures are checked in. Blender and Python are only needed when rebuilding those assets.

```sh
git clone https://github.com/RafalOfficial/Flyby-Game.git
cd Flyby-Game
npm ci
npm run dev
```

Open the local address Vite prints in the terminal. To work on a contribution, clone your fork instead.

| Command | Output |
| --- | --- |
| `npm run build` | Static site in `dist/`, using relative asset paths |
| `npm run preview` | Loopback preview of the static site |
| `npm run lan` | Share the current build with devices on your local network |
| `npm run portable` | Builds the site and a single offline file in `play/Flyby.html` |
| `npm run package` | Builds the site, the offline file and `play/Flyby-site.zip` |
| `npm test` | Simulation, geometry, damage, recovery, landing and saved-profile checks |
| `npm run verify` | Browser checks for the portable file. Set `FLIGHT_URL` to test a served build |
| `npm run verify:site` | Tests the packaged ZIP from a local `/Flyby/` address |
| `npm run test:flight` | A real-time, muted, full-course Chrome test at 1920 × 1080 |
| `npm run test:renderer` | Compare close passes and four impact sequences on High and Ultra, then check 30 recoveries |
| `npm run gallery` | Refresh the screenshots in this guide using the live renderer |
| `npm run lint` | Check JavaScript with Oxlint |
| `npm run format` | Format source and test files with Prettier |

Use `npm.cmd` on Windows if PowerShell blocks the npm script. The browser checks use installed Chrome on Windows. Elsewhere, install the Playwright browser with `npx playwright install chromium`. You can also set `BROWSER_CHANNEL` to an installed channel. Browser captures and benchmark logs go into the ignored `qa/` directory.

Run `npm run package` before verifying both packages. The ZIP contains `index.html` at its root. To host your own copy, serve the contents over HTTP or HTTPS. Asset paths are relative, so the game works in a subdirectory. A production server only needs the built files.

### Play across Wi-Fi

After building, run `npm run lan` on the host computer. Open the printed address in the browser on your other device. Both devices need to be on the same local subnet, and the host needs to stay awake. The server serves the game to any device on that subnet without a password. Use a trusted network. Press **Ctrl+C** in the terminal to stop it.

If you have more than one private network adapter, the command lists the choices. Pass the desired address with `npm run lan -- <address>`. Restart the command after a rebuild so it picks up the new files.

## Graphics

Start with **Auto** and adaptive resolution. Each preset budgets terrain, shadows, vegetation and water reflections separately. The frame limit can be set to 30, 45, 60, 90, 120, 144 or unlimited. The screen refresh rate and hardware still limit the presentation rate. Select **Display → Show FPS** to check your machine while moving. On a high-DPI laptop, start with Medium, adaptive resolution and a 60 FPS cap. If the frame rate varies considerably, try Low or a 45 FPS cap.

In full 1920 × 1080 flights, the Kestrel averaged 59.99 FPS and the Vector averaged 59.98 FPS in Chrome on a GTX 1060 6 GB and Core i5-8500. The longest frame in these runs was 74.9 ms. The [test report](docs/testing.md) covers the hardware, frame times and browser checks.

## Source and credits

The aircraft, scenery and terrain were made for Flyby. The editable Blender files are [the fleet](art/Flyby.blend) and [the Solara Coast collection](art/Solara.blend). [Strada](https://github.com/Leonxlnx/Strada) was the reference for a browser game with an editable Blender pipeline, a continuous scenic route and adjustable visual quality. Flyby uses JavaScript, Three.js and Vite. The engines, wind, warning buzzer, scrapes and impacts run locally in Web Audio.

See [the development notes](docs/development.md) for asset generation, the simulation model and the validation process. The static and portable builds include the notices for Three.js, Inter and Barlow Condensed.

## License

Flyby’s code and original assets, including the Blender scenes and exported models, are available under the [MIT license](LICENSE). Third-party libraries and fonts retain their [own licenses](THIRD_PARTY_NOTICES.txt).

## Contributing

Bug reports and pull requests are welcome. Check [existing issues](https://github.com/RafalOfficial/Flyby-Game/issues) first. A small change that addresses one problem is easiest to test. Include a short explanation of what changed and how you checked it.

For a flight issue, include the aircraft, region, last checkpoint, control mode and steps to reproduce it. For a performance issue, include the browser, operating system, GPU if known, display resolution, graphics preset and observed FPS. A short capture of the same turn on two presets is especially useful.

For code changes, run `npm run lint` and `npm test`. If a change affects rendering or controls, build both packages and follow the [browser checks](docs/testing.md#reproducing-the-checks). Keep generated game assets in sync with edits to the Blender sources.
