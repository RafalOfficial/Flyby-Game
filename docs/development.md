# Development notes

## Coordinates and timing

Game distances are metres. Positive X is east, positive Y is up, and negative Z is north. The route and scenery generators use eastings and northings. Blender models face +Y in a Z-up scene. Their glTF exports face −Z in the runtime.

`src/flight.js` advances in 1/120 second steps. The browser carries the unsimulated remainder to the next rendered frame. It pauses a live flight on loss of focus. Pitch and roll use damped angular response, turn rate depends on bank and airspeed, and climbing trades speed for height. Rudder, engine response, bank drag, reduced low-speed authority and a nose drop at low speed are modelled for accessible gameplay. Aircraft use tuned speed ranges. The jet has extra turn authority to fit the course.

The speed ranges, high-speed turn authority and controllability after losing a wing are tuned for this 32 km course. The simulation uses a simplified aerodynamic model and rigid assemblies. It has no stress solver, fuel system, certified handling data or real-world flight procedures.

The pilot follows a cubic path through the gates. The controller projects the current position onto the active segment, looks ahead in proportion to airspeed, and commands bank, rudder, throttle and pitch. If it passes outside a gate it returns along the inbound leg. The same swept disk intersection tests both autopilot and human flight.

## Collision, damage and replay

`src/damage.js` builds sphere probes along the fuselage, tail, undercarriage and lifting surfaces. The span stations, airfoil thicknesses and spar joints in `src/airfoils.json` come from the same Blender script that builds the meshes. For each tick, the simulation transforms the probes by both the previous and current poses. It subdivides their paths at intervals of at most 0.324 m. The outer wing can catch a narrow bridge cable while the fuselage clears it.

Spatial buckets in `src/obstacles.js` keep those tests local to the aircraft. They cover major structures, bridge traffic, trains, parked vehicles, suspension cables, boat hulls, masts, sails and moving turbine blades. The moving vehicle probes contribute their velocity to the closing speed. A separate support check lets a wreck slide on the bridge without closing the channel underneath it. Near the ground, `src/forest.js` checks trunks and crowns against the same seeded trees used by the renderer. The strip and buoyed lane have contact, braking and takeoff rules in `src/airfield.js`. Birds and small decorative props are visual.

The struck material, speed and normal component of the impact determine the damage. Each wing and the body retain separate wear levels and local marks. Brief contact cooldowns keep a single scrape from counting on every substep. Panel damage adds drag and sink, reduces control authority and biases roll and yaw. A severed wing loses its collision probes and aerodynamic contribution. Autopilot drops out on separation. Checkpoints preserve wear during that flight. Restoring a saved checkpoint, switching aircraft or recovering gives a clean airframe.

`src/crash.js` retains up to 48 previous poses in a ring buffer. After a fatal contact, the last 0.4 seconds of approach lead into the collision. The five-second sequence runs at 0.65× speed. A normal impulse, tangential damping, gravity, angular velocity and surface friction govern the fuselage. `src/wreckage.js` detaches the exported assemblies, each with a separate spin and velocity. Secondary ground and water contacts can trigger their own effects. Recovery clears the fragment state and recorder together.

`src/cinema.js` chooses an orbit by running the same collision response on a separate copy of the flight state. It samples both sides of the predicted path, checking whether buildings, trees and terrain could hide the aircraft as it moves. A higher angle is available when both sides are blocked. The camera keeps its chosen side throughout the replay. In a forest, foreground crowns fade out of the sightline while the tree that took the hit stays visible at impact. Reduced motion removes the shake and holds a steady viewing angle.

`src/rupture.js` converts a hit into aircraft coordinates. The lever arm and closing velocity change angular response, panel compression and the failure time of each joint. A weak spar releases sooner. The starting poses of detached assemblies come from the simulated breakup path. The smaller pieces in `src/fragments.js` use separate velocities, rotation, drag, contact and submersion. `src/gouge.js` projects scrape marks onto the touched surface, with gaps for bounces.

The staging draws on the [NASA light airplane roll tests](https://ntrs.nasa.gov/api/citations/19800002268/downloads/19800002268.pdf?attachment=true#page=9) and the [first contact](https://www.nasa.gov/image-article/initial-impact-of-controlled-impact-demonstration/) and [later fire](https://www.nasa.gov/image-article/cid-moments-after-impact/) of the controlled impact demonstration. In the game the initial strike, structural breakup and ignition can occur at different times and locations. These are visual references. All forces, thresholds and burn behaviour are gameplay approximations.

| Strike against a tower | Water entry |
| --- | --- |
| ![Vector hitting the bridge structure](tower-impact.jpg) | ![Vector breaking up in the strait](splash.jpg) |

## Coast collection

`art/Solara.blend` holds 40 scenery models at three detail levels. In Blender, the final digit of each mesh name indicates the level. The detailed models end in `0`. Levels `1` and `2` start hidden. The full collection has 120 meshes and 326,990 triangles across the three levels.

| Collection | Main sources | Includes |
| --- | --- | --- |
| Crossing | `art/crossing.py`, `art/motorpool.py` | Towers, trusses, lamps, Comet coupé, Roamer SUV and Ferry camper |
| Tunnels | `art/vaults.py` | Separate road and railway portals with recessed, lit arches, retaining walls and directional signals |
| Harbour | `art/harbour.py` | Sirocco sloop, Duo catamaran and Targa motor yacht |
| Towns | `art/terraces.py`, `art/furniture.py` | Six dwellings, clock tower, chapel, street lighting, planters, parking bays and restaurant terraces |
| Groves | `art/groves.py` | Oak, carob, cypress, olive, fir, pine, spruce and larch |
| Railway | `art/railway.py` | Masonry bays, piers, two end cars and a passenger carriage |
| Landmarks | `art/landmark.py` | Lighthouse, airport tanker, hangar and control tower |

| Harbour | Streets |
| --- | --- |
| ![Curved sails, moored yachts and the waterfront](pier.jpg) | ![Parked cars on the hillside](street.jpg) |
| ![Electric train on a viaduct](train.jpg) | ![Three-axle airport tanker beside a hangar](airfield.jpg) |
| ![Traffic entering the east tunnel](eastbound.jpg) | ![Double-track railway tunnel](railway-tunnel.jpg) |

`art/coast.py` exports the models at local origins into a single gzip-compressed GLB in `public/coast.bin`. It then arranges them in the editable Blender file. The corner colour attribute `Pigment` holds the palette. The integer in the first UV component identifies the surface finish. On the road vehicles the higher bits identify the wheel centres for rotation. `src/coast.js` converts these attributes into one four-byte vertex attribute, assigns instance colours and selects detail by camera distance. The coarsest model doubles as the shadow proxy.

The scenery from a clean checkout was rebuilt with Blender 5.2.1. The exported `coast.bin` matched the checked-in file byte for byte. The renderer reuses the meshes across 2,452 houses and 103 boats. The bridge has 85 coupés, 93 SUVs and 44 campers in 15 paint colours. An additional 280 cars are parked in town.

## Asset pipeline

`art/Flyby.blend` is the editable fleet. Each aircraft is a collection. The runtime loads `public/fleet/*.glb`. Hinge axes, the side of the airframe and the control type are stored as node extras. `src/airframe.js` drives those pivots and each propeller independently. Propeller blur, wingtip vapour and dynamic gauges are runtime effects.

Keep each detachable assembly under its tagged joint and keep its controls inside that assembly. The loader can split an assembly with several materials into a parent and several mesh primitives. The game animates that parent once. `tests/aircraft.test.js` loads each exported GLB, checks its span and ground contact, exercises the moving parts and verifies that the rig can separate and reassemble.

| Model | Exported triangles | Flight contact probes |
| --- | ---: | ---: |
| Kestrel 07 | 48,360 | 115 |
| Vector F-12 | 67,220 | 229 |
| Finch | 36,728 | 111 |
| Moth 28 | 52,380 | 178 |
| Marlin 04 | 58,156 | 214 |

These are full mesh counts in the Blender export log, including normally hidden fracture details. The contact counts include the Vector's retractable undercarriage. The simulation skips those probes when the wheels are stowed.

The following commands replace the generated assets. Use a clean checkout if you have edited the Blender project by hand. Run the scripts with Blender 5.2 in background mode. They initialise an empty scene in that process.

```sh
blender --background --factory-startup --python-exit-code 1 --python art/fleet.py
blender --background --factory-startup --python-exit-code 1 --python art/coast.py
blender --background --factory-startup --python-exit-code 1 --python art/forest.py
```

The heightfield, cloud scattering and material fields are numerical bakes. The scripts use Python 3.12 with NumPy, SciPy, Numba and Pillow. Use a virtual environment and install `art/requirements.txt` before regenerating.

```sh
python art/course.py
python art/relief.py
python art/clouds.py
python art/details.py
```

- `art/course.py` lays out the valley and writes the surveyed flight levels for all 60 gates.
- `art/relief.py` generates ridged terrain, erodes steep slopes, bakes sunlight and packs elevation with row prediction, quarter-metre quantisation and gzip.
- `art/clouds.py` integrates optical depth and scattering through a procedural cloud layer. Time-of-day colour is applied by the sky shader.
- `art/details.py` creates seamless rock, grass and wave fields.
- `src/scenery.js` places the towns, bridges, boats, observatories, wind turbines, airport and other landmarks. Resetting the course or geography may require re-surveying their coordinates.
- `src/transit.js` advances 222 moving road vehicles across four lanes plus two trains per viaduct. The replay rewinds the traffic clock. A struck vehicle can spin and slide, and approaching cars slow down.
- `src/tunnels.js` matches the collision volumes to the curved entrances at both ends of each crossing. The entrances have a visible interior about 17 m deep. Beyond it the terrain closes over the road or track and the vehicles loop out of sight.
- `src/streets.js` conforms lanes and entrances to the heightfield. Its spatial index controls where ground cover and courtyard trees can grow. `src/wildlife.js` moves the seabirds and mountain flocks in a vertex shader.
- `src/runway.js` creates the apron and strip markings on one mipmapped texture. The light colours beside the aiming point follow the current glide angle.

## Rendering

The renderer draws instanced terrain patches at five levels of detail. Vertices approach the next coarser surface before changing level. Water reflections, cockpit data, material textures, the sky and terrain are local. Normal flight uses a separate depth pass for the aircraft. During a breakup the aircraft shares the terrain depth buffer, so buildings and slopes can occlude debris.

Trees are seeded in 448 m tiles. `src/grove.js` uses instanced trunks, branches, folded leaves and boughs near the camera. Trees transition to the Blender-rendered atlas at a staggered distance, roughly 390–455 m on Low and 756–882 m on Ultra. The atlas also casts cached shadows. `src/meadow.js` places grass, flowers and stones in smaller cells near the camera. A separate silhouette pass follows the aircraft at low altitude and widens when parts come off.

`src/coatings.js` batches opaque surfaces on a joint. Each vertex stores a colour, paint weight, roughness and metalness. `src/skin.js` bends and discolours the surface in airframe coordinates. The Vector nozzle shader in `src/exhaust.js` integrates the visible length of the exhaust along each eye ray.

`src/volume.js` uses one periodic 64³ texture with four scales of noise. Each impact volume has a position, orientation, age, wind and heat source. The shader traces each ray only to the visible surface in the scene depth texture. A separate pass composites the volume and restores depth for the sparks and droplets in `src/particles.js`. The rendered resolution and sample count depend on the graphics preset. Normal flight skips those impact passes.

Loading prepares the runway texture, cockpit artwork and programs for both canvas and offscreen rendering. Warming the offscreen variants prevents the first fire or spray frame from triggering a large shader compilation pause. The forest cache prepares surrounding tiles between visible updates so that a quick turn can reuse trees that were out of view. Even on Low graphics, the shadow sampler receives a valid comparison texture for drivers that validate it before running a shader branch.

The map is drawn directly from the decoded elevation grid. The website has no application server, remote fonts, accounts or telemetry. `dist/` can be served from a subdirectory. Open the portable build directly from disk when a server is unavailable. The portable packer embeds the same module, styles, data and notices and compresses the GLB payloads losslessly.

`src/fidelity.js` starts Auto at High on a desktop or Medium at phone widths. A sustained frame deficit first removes expensive blur and shadow effects in the controls. Auto can then lower scenery detail. Manual graphics presets retain their selected world detail. A temporary reduction in the internal render size is reversed if it yields little improvement. Instrument labels remain at the browser's native resolution.

## Testing

Rebuild before exercising the portable file. The Node tests use the same heightfield and collision code as the browser. The browser checks create disposable profiles and test the rendered controls, the mobile layout, settings, photos, a gate crossing, free flight and save restoration.

The keyboard challenge tests use a synthetic pilot limited to half-second digital inputs. It uses the next gate centre and the aircraft's motion. It has no access to the autopilot's path. These tests establish that the normal controls can clear the course. They cannot rate the subjective difficulty for a new player.

`npm run test:renderer` starts a loopback Vite server and drives the renderer at fixed simulation steps. The first shot exercises the impact shaders before any other replay. The remaining shots cover a tower, a tree, water and six moving viewpoints. The final check alternates automatic recovery with immediate rejoin across the fleet. Inspect `qa/renderer.json` for submission intervals, drawing buffer sizes, resource counts and browser errors. Set `PRESETS` to a comma-separated list such as `medium,high` to change the load.

`npm run package` creates a deterministic ZIP of the static site using the compression utilities supplied with Three.js. `npm run verify:site` checks the archive against the build output byte for byte, serves its entries on a temporary loopback port and runs the browser tests under a nested path. The server closes automatically.

For a sustained measurement, run `npm run test:flight` with the window system awake and GPU acceleration available. Set `WIDTH`, `HEIGHT`, `QUALITY`, `PLANE` or `LOG_FILE` to select other cases. The script samples the one-second FPS display, internal render dimensions, game clock, progress and recoveries every five seconds. Use `node tools/report.mjs qa/endurance.jsonl` to summarise the log.

During an undamaged flight, the test page timestamps the single depth clear between the world and aircraft draws. This measures the interval between consecutive submissions to WebGL. It includes game logic and waiting for refresh. It cannot measure physical display scanout. `node tools/performance.mjs` runs shorter tests on the same renderer. It accepts `WIDTH`, `HEIGHT`, `DPR`, `CAMERA`, `CAP`, `ENGINE`, `PRESETS`, `SAMPLE_SECONDS` and `LOG_FILE`. Set `FIXED=1` to disable adaptive resolution. The separate replay test reads progress-bar updates because the depth clear is absent during the crash.

To plot a completed run, use `node tools/profile-chart.mjs qa/endurance.jsonl qa/profile.svg`. The chart distinguishes the five-second samples from per-frame timing. It omits the local path and browser information.

The endurance log also records individual submission gaps above 50 ms. Where the browser supports long animation frame entries, it records their start times and the durations attributed to script and forced layout. Their times use the same page clock as the submission samples. A long submission gap alone cannot identify its cause.

`node tools/compat.mjs chrome msedge firefox webkit` checks a water strike, recovery, autopilot, cockpit, first crossing and pause with Low graphics. Pass only installed channels. Firefox and WebKit use Playwright's builds from `npx playwright install firefox webkit`. Set `QUALITY` to check a different preset. All browser checks run in fresh contexts with independent storage.
