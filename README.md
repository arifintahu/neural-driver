# Neural Driver

A 2D self-driving car simulator where a neural network learns to drive by trial and
error — proximal policy optimization (PPO), trained live in the browser, no server, no
pre-recorded data.

![Neural Driver demo](demo.gif)

## Overview

Eight cars run in parallel on a procedurally generated track scattered with static
obstacles. Each car reads a LIDAR-style sensor fan plus its own speed, heading error, and
upcoming curvature, and outputs steering and throttle/brake through a small feedforward
network. Every 2048 collected steps the network is updated with PPO — no hand-labeled
driving data, no scripted teacher. The car starts knowing nothing and has to find out what
"don't hit the wall" means on its own.

The UI renders live: the track and the swarm of cars, the network's weights and
activations, the loss/return curve, per-layer gradient magnitudes, and a weight-histogram
view so you can watch the distribution shift as it trains. An epoch scrubber lets you
rewind to any past update and inspect what the network looked like then.

## 3D version (in progress)

This branch replaces the 2D simulator with a 3D driving game. The first phase is one coast
road that you drive yourself; the learning AI comes back in a later phase. The rest of this
README describes the 2D version, which the public site still shows.

```bash
npm install
npm run dev
```

Open the printed local URL and press **Drive**. You need a browser with 3D graphics (WebGL 2).

| Key | Does |
|---|---|
| Arrows or WASD | Drive |
| Space | Handbrake |
| R | Get back on the road (adds 3 seconds) |
| Esc | Pause |

Driving help is on at the start. It slows the car for bends and keeps it steady. You can
switch it off on the start screen or in the pause menu.

## Quickstart

Requires Node 18 or 20+.

```bash
npm install
npm run dev
```

Open the printed local URL. Training starts automatically — press **Pause** in the top
bar to freeze the animation loop.

```bash
npm test        # full suite, ~90 tests including a slow end-to-end learning check (~45s)
npm run test:fast  # unit tests only, skips the slow learning acceptance test (~3s)
npm run build    # production build
```

## Using the app

- **Top bar** — Pause/resume, the Learning/Frozen mode toggle, sim speed, and a layout
  switcher (three panel arrangements, same data).
- **Network tab** — edit hidden layer sizes and activations, choose a weight
  initialization, export the current policy to a JSON file or import one back in.
- **Training tab** — PPO hyperparameters: learning rate, discount, GAE λ, clip range,
  entropy/value coefficients, rollout length.
- **Sensors tab** — LIDAR beam count, field of view, and range.
- **World tab** — track shape, obstacle density with a "Regenerate obstacles" button,
  export the current track layout, and save/load named presets of the full configuration.
- **Epoch scrubber** (bottom bar) — click any past update on the timeline to inspect the
  network, loss curve, and weight histograms as they were at that point; drag back to
  "live" to resume following training in real time.

## The concept

This isn't imitation learning wearing a different label — there's no geometric teacher,
no logged human driving, no supervised targets anywhere in the training loop. The car
takes an action, the environment tells it whether that action was good or bad, and PPO
adjusts the policy to make good actions more likely. That's the whole loop:

```
sensors → policy network → action → environment step → reward → PPO update
```

**Why not imitation learning.** A simpler alternative would be training the network to
copy a hand-written geometric driving controller. That works fine on an empty track,
because the geometric controller already knows how to follow a clean racing line — but it
has no idea what a cone is, so it can't produce a "correct" action to imitate around one.
Any behavior a teacher can't demonstrate, a student can't learn from imitation. Obstacle
avoidance requires learning from reward instead of cloning a teacher.

**Reward shape.** Every step, the car is scored on:

- **+** progress made along the track's centerline this step, scaled so a full lap is
  worth exactly 100 points regardless of which track is loaded
- **−** a small constant time penalty, so idling is never free
- **−** a small penalty proportional to how much the steering input changed since the
  last step, discouraging twitchy oscillation
- **−1** and the episode ends, if the car leaves the track or touches a cone

There's deliberately no penalty for being off the centerline — the car has to be free to
swerve around a cone, so only the track edges themselves are off-limits.

**Learning vs. Frozen.** The mode toggle in the top bar switches between two regimes:
*Learning* runs all eight cars, samples actions from the policy's Gaussian distribution
(so it explores), and updates the weights every rollout. *Frozen* runs a single car,
always taking the policy's mean action with no exploration noise and no weight updates —
useful for judging what the current policy has actually learned, without training noise in
the way.

## The design

### Why eight cars

PPO needs a batch of experience before each update — collecting 2048 steps with one car
sequentially would be eight times slower than collecting 256 steps each from eight cars
running the same track and obstacle layout in parallel. The UI draws all eight: the
focused car at full brightness with its sensor rays visible, the other seven dimmed in the
background so you can see the swarm exploring different parts of the track at once.

### The pipeline

| Module | Responsibility |
|---|---|
| `src/nd/net.ts` | Dense layers with hand-rolled forward/backward passes, and an Adam optimizer — no ML framework dependency |
| `src/nd/track.ts` | Procedural closed-loop track generation (five presets) plus centerline/lateral-offset geometry queries |
| `src/nd/world.ts` | Obstacle (cone) placement with a spatial hash for fast collision/sensor queries, and a corridor-width check so a generated layout can never fully block the track |
| `src/nd/car.ts` | Vehicle physics integration and the LIDAR-style sensor fan |
| `src/nd/ppo.ts` | The Gaussian policy distribution, generalized advantage estimation (GAE), and the clipped PPO objective |
| `src/nd/engine.ts` | Orchestrates the eight-car rollout, chunks PPO updates across animation frames so the UI never freezes, and exposes the Learning/Frozen toggle |
| `src/nd/draw.ts` | All canvas rendering — track, cars, network graph, loss curve, gradient bars, weight histograms |
| `src/ui/nd/*` | The React shell: control rail, layout switching, epoch scrubber, live readouts |

### Policy and training

- **Observation** (19 values by default): one distance reading per LIDAR beam (16 beams,
  covering both the track edge and any obstacle in range) plus normalized speed, heading
  error, and upcoming curvature.
- **Action** (2 values): steering and a combined throttle/brake axis, sampled from a
  diagonal Gaussian whose mean comes from the policy network and whose spread is learned
  alongside it — so the car explores more early on and narrows down as it gets confident.
- **Algorithm**: PPO with a clipped surrogate objective, a separate value network, GAE for
  advantage estimation, and gradient-norm clipping. Defaults: learning rate `3e-4`,
  discount `γ = 0.99`, GAE `λ = 0.95`, clip range `0.2`, 8 parallel cars, 256 steps
  collected per car per update (2048 total), 4 optimization epochs per update, batches of
  256.
- **Updates are chunked** across animation frames rather than run in one blocking pass, so
  the visualization keeps rendering smoothly while a network update is in progress.

### Tracks and obstacles

Five procedural track shapes (oval, winding, kidney, rounded rectangle, hairpins), each
regenerated from a seed. Obstacles are placed with a minimum-gap constraint enforced at
generation time, so however dense you set the obstacle field, there's always at least
70 units of clearance somewhere along the track — a layout that's merely hard, never
provably impossible.

## Testing

The whole `src/nd/` engine is plain TypeScript with no DOM dependency, so it's covered by
[Vitest](https://vitest.dev) unit and integration tests — network backprop checked against
numerical gradients, the PPO objective checked against hand-derived cases including the
clipping boundary, track/obstacle geometry invariants, and a slow end-to-end test that
actually trains a policy for a few hundred updates and asserts the return improves. Run
`npm run test:fast` while iterating and `npm test` before committing.

## Limitations

- **Training isn't guaranteed to converge on a given run.** PPO from a random
  initialization has real variance — an unlucky seed can spend longer failing before it
  finds a working policy. Re-init weights and let it run again if a run looks stuck.
- **Training needs the tab actually rendering.** The animation loop drives both rendering
  and rollout collection, so a backgrounded or non-composited tab (e.g. inside some
  headless/embedded browser contexts) will pause training along with the visuals.
- **Sensor precision is approximate**, not exact, on the two track shapes whose lobes pass
  close to each other (Kidney, Rounded rect) — a small fraction of positions can report a
  slightly-off nearest-track-point reading. Documented in `src/nd/track.ts`.

## Project structure

```
src/
  nd/            reinforcement-learning engine (framework-free TypeScript)
    net.ts        dense layers, backprop, Adam optimizer
    track.ts       procedural track generation and geometry
    world.ts       obstacle placement and spatial queries
    car.ts         vehicle physics and sensors
    ppo.ts          Gaussian policy, GAE, PPO objective
    engine.ts       rollout orchestration, chunked updates, mode switching
    draw.ts         canvas renderers
  ui/nd/         React shell around the engine
tests/nd/        Vitest suite mirroring src/nd/
```

## License

[MIT](LICENSE)
