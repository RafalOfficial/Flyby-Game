# Testing Flyby

## V1

The game passed 122 automated Node tests. A clean checkout built with `npm ci` reproduced both packages and all 18 website files byte for byte. The browser suites exercise the portable HTML file and the packaged site served below a nested path. The portable game made no HTTP requests during the offline checks. The local network preview served the same bytes and rejected requests for source files.

| Browser on Windows 11 | Tested flow |
| --- | --- |
| Chrome 159 | Both packages, desktop controls, simulated touch, graphics settings, timed flight, water impact, recovery, landing, takeoff, photos and saves |
| Edge 160 | Low graphics, startup, water impact, R, autopilot, cockpit, first gate, pause and resume |
| Playwright Firefox 162 | Low graphics, startup, water impact, R, autopilot, cockpit, first gate, pause and resume |
| Playwright WebKit 27.2 | Low graphics, startup, water impact, R, autopilot, cockpit, first gate, pause and resume |

The packaged game was exercised at 390 × 844 with touch input and at 1366 × 768 with desktop controls. The additional browser checks used the local network address at 1176 × 720 on Low graphics. WebKit on Windows does not reproduce the graphics hardware or operating system of a Mac.

### High-density displays

The Vector flew at a simulated 1440 × 900 viewport with device scale factor 2 and Auto quality. Chrome averaged 60.00 FPS over 21.13 seconds after a two-second warm-up. Every sample showed a 2154 × 1346 drawing buffer. The longest frame in the sample took 33.4 ms.

These measurements are from Windows. Browser and hardware differences can affect performance considerably, especially on high-density laptop displays.

### Crash tests

The production crash test started in the Vector cockpit, dived into the strait and waited for the automatic return to flight. The replay progress bar updated 300 times. The wall time between detecting the overlay and seeing the cockpit again was 5.19 seconds offline and 5.13 seconds on the packaged site. The test detected the warning buzzer, impact signal and two rumble requests to a simulated controller. Two more dives tested pausing and skipping the replay by keyboard and pointer.

### Rendering at low altitude

The development check `npm run test:renderer` opens a separate 1920 × 1080 Chrome window, disables adaptive resolution and runs the renderer without the in-game frame cap. For each of six camera paths it discards the first 30 draws and measures 170 intervals. For each of four impacts it measures 294 intervals from the start of the replay without a warm-up. These are intervals between submissions at fixed simulation steps. The full-route results below use the game clock and the normal frame cap.

| Test scene | High 95th percentile | Ultra 95th percentile | Longest on either |
| --- | ---: | ---: | ---: |
| Crossing | 7.6 ms | 10.3 ms | 16.8 ms |
| Tunnel approach | 15.8 ms | 16.1 ms | 18.6 ms |
| Marina | 8.9 ms | 12.7 ms | 16.1 ms |
| Hillside village | 15.8 ms | 17.4 ms | 19.8 ms |
| Woodland | 16.2 ms | 16.9 ms | 17.9 ms |
| Viaduct | 7.5 ms | 11.6 ms | 15.0 ms |
| Runway impact | 13.0 ms | 15.9 ms | 21.0 ms |
| Tower impact | 14.5 ms | 16.4 ms | 18.4 ms |
| Tree impact | 16.5 ms | 17.6 ms | 22.4 ms |
| Water entry | 8.5 ms | 9.4 ms | 13.1 ms |

An early version could stall for over a second when the first impact required shaders for an offscreen render target. The loading screen now prepares those programs. In this check the runway strike ran first, before any other replay could prepare those effects.

The same session then ran 30 water strikes, alternating automatic recovery with immediate rejoin. After each full cycle through the five aircraft the renderer reported 537 geometries, 20 textures and 66 shader programs. The test detected no remaining fragments after rejoin and no WebGL errors. These counters cover renderer resources and do not measure total process memory.

## Measured full flights

The Kestrel 07 flew in the offline HTML file. The Vector F-12 used the local network address in a browser on the same PC. Both runs used headless Chrome 159 on Windows 11, an Intel Core i5-8500 and an NVIDIA GeForce GTX 1060 6 GB with hardware acceleration. Settings were autopilot at default cruise speed, chase camera, daylight, Auto graphics, adaptive resolution, muted sound and a 60 FPS cap.

![Kestrel altitude and sampled frame rate by region](flight-profile.svg)

| Metric | Kestrel 07 | Vector F-12 |
| --- | ---: | ---: |
| Flight time | 9 min 32.2 s | 5 min 54.9 s |
| Distance along the curved path | 32.6 km | 32.6 km |
| Gates and centre passes | 60 / 60 | 60 / 60 |
| Recoveries | 0 | 0 |
| Frames submitted | 34,321 | 21,286 |
| Average submission rate | 59.99 FPS | 59.98 FPS |
| Median frame interval | 16.7 ms | 16.7 ms |
| 95th / 99th percentile intervals | 17.9 / 18.9 ms | 17.9 / 19.5 ms |
| Intervals over 50 ms | 1 | 1 |
| Intervals over 100 ms | 0 | 0 |
| Longest interval | 52.3 ms | 74.9 ms |
| Resolution samples at 1920 × 1080 | 114 / 114 | 70 / 70 |

The chart uses the in-game counter polled every five seconds. Every Kestrel sample showed 60 FPS. The table uses every recorded WebGL submission interval for the mean and percentiles. The intervals include time spent waiting for refresh. The game limits elapsed simulation time during a long frame, so the flight clock can differ slightly from wall time.

The two gaps longer than 50 ms occurred at different points. The Kestrel's gap came in the first 15 seconds and the Vector's near gate 21. The longest interval in the corresponding turn in the Kestrel was 25.5 ms. The frame log alone cannot explain either gap.

These measurements cover one configuration. The trailer uses fixed simulation steps and scripted camera moves, so its frame rate does not measure live gameplay.

## Flight model

The simulation suite runs in Node with a fixed 1/120-second step. It loads the shipping heightfield, collision geometry and all five GLB aircraft. The renderer uses the same aircraft assemblies and joint data when a wing comes off.

| Check | Coverage |
| --- | --- |
| Gate clearance | 96 angles and 24 radii on each of 60 gates. All 138,240 samples cleared solid scenery and trees with an 8.5 m probe radius. Ground and water were at least 32 m below each sample. |
| Guided rally | Every aircraft flies the entire course, reaching the centre zone of all 60 gates with zero recoveries. |
| Keyboard reachability | A separate test pilot steers with half-second digital key presses. All five aircraft can complete the route at cruise and at full power with autopilot off. |
| Wing strikes | Five aircraft, two sides and 60 offsets across a simulation step give 600 high-speed strikes. Each case checks wing separation, the opposite wing, drag, counter-bank and climb. |
| Surface and obstacle contacts | Tests cover cumulative cable damage, a wingtip scrape, a blade and its gap, tree crowns and trunks, fabric and masts, water entry, a hard landing, a gentle overrun and a secondary impact. |
| Scenery and detail | Tests check the shape, vertex data, indices and relative complexity of 120 meshes. They also check floating positions, the mooring motion of boats, street placement, local 3D trees on Low and Ultra, a falling tree and the fire and spray noise texture. |
| Traffic | The tests check four lanes, 222 vehicles, axle data and clearance through both tunnel mouths. Train and car collisions are checked against the visible models. A direct vehicle strike also tests the replay clock, car movement, bridge deck and reset. |
| Camera and recovery | Nine locations in landscape and portrait with standard and reduced motion. 3,600 poses are checked for framing and unobstructed terrain and structure sightlines. Recovery and the R shortcut also run in a production browser. |
| Recovery | Each aircraft starts from 100 positions off the route. Tests also cover missing a gate, contacting terrain and water, and resuming from the last checkpoint. |
| Free flight | The autopilot completes the forward and return legs. Leaving a timed flight retains position, airspeed and attitude. |
| Aircraft selection | A stress case changes the active plane every four seconds for a full run. Each GLB is checked for its span, ground clearance, paint and moving assemblies. |
| Local preview | Tests check adapter selection, subnet membership, host checks, read-only requests and handling of missing files. |
| Approach and rollout | Every aircraft can land, brake and lift off. All 20 ordered pairs of different aircraft are tested at 38, 8 and 2 metres above the contact surface, then again at a stop. |

## Reproducing the checks

Use a recent Node.js 24 installation and an accelerated WebGL 2 browser. Run the following in a fresh checkout.

```sh
npm ci
npm run lint
npm test
npm run package
npm run verify
npm run verify:site
npm run test:renderer
npm run test:flight
node tools/report.mjs
```

The two browser suites check the actual deliverables. They use independent storage and include a gate crossing, checkpoint restoration, paint, aircraft selection, views, graphics, frame limit, fullscreen, controls, sound, photos, free flight, landing and takeoff. The final gate is also tested starting from a prepared checkpoint. The full-course measurement starts at the beginning with a fresh profile.

The phone and tablet cases use emulated input and viewports. The controller test simulates a standard gamepad. These checks do not certify a particular phone, physical controller or Mac. Flight times depend on how the player flies. The jet is deliberately quicker than the starter plane.

See [development notes](development.md) for the asset pipeline, test switches and timing method.
