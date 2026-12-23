# Neural Driver

A 3D driving game in the browser. You pick a car and a road, drive it, teach the drive to an
AI, watch it practise, and then race it. Everything runs on your computer; there is no server.

![Eight copies of the AI practising on the coast road](docs/practice.jpg)

The public site still shows the older 2D version. Its code is in `src/nd` and `src/ui/nd`.

## Play

You need Node 18 or newer, and a browser with 3D graphics (WebGL 2).

```bash
npm install
npm run dev
```

Open the printed local URL, choose a car and a route, and press **Drive**. When you finish,
press **Teach my AI**.

| Key | Does |
|---|---|
| Arrows or WASD | Drive |
| Space | Handbrake |
| R | Get back on the road (adds 3 seconds) |
| T | Let your AI drive, or take the wheel back |
| Esc | Pause |

Driving help is on at the start. It slows the car for bends and keeps it steady. You can
switch it off under "How to drive" in the garage or in the pause menu.

- Once your AI can finish a kind of road, you race it. Before that you race a ready-made driver
  on the coast road, with the crossover in clear weather, and the clock everywhere else.
- A drive can be taught when it reaches the finish, has at least 1 minute of driving without
  trouble, and the AI did not drive any part of it.
- Your AIs, your last 10 taught drives for each kind of road and your best times are kept in
  the browser. "Save or load" in the garage saves an AI to a file, loads one, or takes the
  ready-made driver. There is a ready-made driver for the coast road only.

## Cars and routes

| Route | Length | Ground | Obstacles |
|---|---|---|---|
| Coast road | 5 km | Tarmac | Cones, roadworks |
| Grand Prix circuit | 3 laps of 1.5 km | Tarmac, kerbs, gravel traps | Cones |
| Forest trail | 3.5 km | Loose dirt | Rocks, fallen logs |
| Snow pass | 4.5 km | Snow, with ice on nearly straight parts | Rocks, snowdrifts |

Every route is generated from its layout number, so the same number always gives the same road.
You can drive in clear weather, rain (snowfall on the snow pass), fog or at night, with no, some
or lots of obstacles. Rain makes the road slippery, but snowfall does not change the grip on snow.

There are five cars: SUV, MPV, jeep, crossover and track car. They differ in grip on tarmac and
on loose ground, power, weight, and how easily they fall over. For example, the track car is the
fastest on the circuit and the slowest on snow.

Other traffic is not in the game yet. It comes together with more sensors, because the AI
cannot see how fast something moves.

## How the AI learns

The AI sees 35 numbers: distances from a laser scanner, the road ahead, and its own movement.
It gives back steering and pedals. It never sees the picture on the screen.

**There is one AI for each kind of road**, so learning the snow pass does not spoil the coast road.
A new one starts from what your AI learned last on another road. The game tells you when an AI has
not tried your car or weather yet.

1. **Copying.** The AI learns to do what you did in each moment of your drive. The moments
   before you were put back on the road, driving backwards and the handbrake are left out.
2. **Practice.** Eight copies drive at once, four on your road and four on others. They try
   small changes, and what worked is made more likely (proximal policy optimization). A lesson
   is about 20,000 choices, followed by a test on five fixed roads of 1 km. An AI that finishes
   all five also drives a full road.
3. **The best version drives.** Practice can make the AI worse for a while. The version with
   the best test is the one that races you.

**It keeps each try for 0.1 seconds.** In practice the AI chooses 10 times a second and keeps its
steering and pedals in between. When it chose 50 times a second, it forgot how to pass obstacles.
The likely reason: its random changes cancelled each other out, so it never really tried to swerve.

**Your drives keep pulling.** During practice the AI is also pulled towards what you did. This
gets weaker over 10 lessons, but never less than 20%.

### Does teaching help?

`npm run check:learning` trains two AIs with each of five random seeds: one that was taught one
clean drive, and one that was not. The table shows both after 10 lessons on the coast road.

| Seed | Taught, last test | Not taught, last test | Taught, best | Not taught, best |
|---|---|---|---|---|
| 1 | 100% | 61% | 100% | 85% |
| 2 | 100% | 73% | 100% | 74% |
| 3 | 48% | 45% | 86% | 73% |
| 4 | 100% | 45% | 100% | 68% |
| 5 | 94% | 45% | 96% | 92% |

Within 30 lessons, every taught AI reached 100%.

The percentages are how much of the test roads the AI drives. The drives come from a simulated
player who presses the same keys as you. Real players drive differently.

### How long does it take?

Measured on a desktop with a Ryzen 5 5600G and an RTX 3050, with one taught drive: the first
result came after 8 seconds. A lesson took 19 seconds at 16x and 7 seconds at 64x.

## The ready-made driver

`public/drivers` holds the driver and a manifest with its results. To train a new one:

```bash
npm run train:driver -- --seed 1 --lessons 60
```

It replaces the current driver only if, on 20 roads that are never used for training, it
finishes more often, or as often and faster. The current one finishes all 20, 8 of them without
a crash, with a median time of 3:17.

## Develop

```bash
npm run typecheck
npm test                 # everything, with one slow learning test
npm run test:fast        # without the slow test
npm run check:world      # drives 20 roads of each kind with each car, and checks the gaps on 200
npm run check:learning   # the table above, about 7 minutes
npm run check:learning -- --type snow   # the same idea for circuit, forest or snow
npm run build
```

| Folder | What is in it |
|---|---|
| `src/core` | Car, roads, obstacles, sensors, network and learning. No browser code |
| `src/practice` | The web worker that runs practice, so that the game stays smooth |
| `src/game` | The game loop, races, keyboard, saving |
| `src/view` | Three.js drawing |
| `src/ui` | React screens. The wording is in the `*Model.ts` files, which are tested |
| `src/nd`, `src/ui/nd` | The 2D version |

## License

[MIT](LICENSE)
