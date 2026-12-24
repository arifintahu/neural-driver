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
or lots of obstacles, or with slow cars. Rain makes the road slippery, but snowfall does not change the grip on snow.

There are five cars: SUV, MPV, jeep, crossover and track car. They differ in grip on tarmac and
on loose ground, power, weight, and how easily they fall over. For example, the track car is the
fastest on the circuit and the slowest on snow.

Slow cars drive in both lanes in your direction, and you overtake them. They brake for a car that
stands in their way. A road has either slow cars or obstacles that stand still, never both: a cone
in one lane and a slow car in the other would close the road.

## Sensors

You choose what your AI can see under "Change its sensors" in the garage or "Sensors" on the routes
screen. While it drives, you can show what each sensor sees on the road.

| Sensor | Reach | Rain | Fog | Gives the AI | Does not give |
|---|---|---|---|---|---|
| Lidar | 35 m | 25 m | 10 m | 16 distances to edges, obstacles and cars | What it is that is near |
| Camera | 50 m | 50 m | 25 m | How the road turns | Obstacles and cars |
| Radar | 70 m | 70 m | 70 m | Distance and side of the next slow car | Cones, rocks, logs |
| Close range | 5 m | 5 m | 5 m | 10 distances around the car | Anything further away |

In rain, lidar and camera are also less exact. At night only the camera is.

Close range is off at the start. A sensor that is off gives the values for "nothing seen", so the AI
always has 35 numbers and needs practice after a change. Your drives are recorded with all sensors
on, and what the AI does not have is hidden when it learns from them. So you can change the sensors
without driving again.

## How the AI learns

The AI sees up to 35 numbers: what its sensors measure, its own movement, and what its car can do.
It gives back steering and pedals. It never sees the picture on the screen.

**There is one AI for each kind of road**, so learning the snow pass does not spoil the coast road.
A new one starts from what your AI learned last on another road. The game tells you when an AI has
not tried your car, weather, obstacles or sensors yet.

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

### Does radar help?

`npm run check:sensors` trains two AIs with each of five random seeds on the coast road in fog with
slow cars: one with radar and one without. Both learn from the same drive for 20 lessons.

| | Slow cars hit | Better in |
|---|---|---|
| With radar | 16% | 5 of 5 seeds |
| Without radar | 65% | none |

The hit rate is the share of the slow cars it reached that it drove into, on roads it had not seen.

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
npm run check:sensors    # shows that radar helps in fog and that slow cars can be learned, about 40 minutes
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
