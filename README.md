# Neural Driver

A 3D driving game in the browser. You pick a car and a road, drive it, teach the drive to an
AI, watch it practise, and then race it. Everything runs in your browser and nothing you do is sent
anywhere.

![Racing your own AI on the coast road](docs/drive.jpg)

## Play

You need Node 18 or newer, and a browser with 3D graphics (WebGL 2).

```bash
npm install
npm run dev
```

Open the printed local URL, choose a car and a route, and press **Drive**. When you finish,
press **Teach my AI**.

| To | Keys | Phone | Gamepad (Xbox names) |
|---|---|---|---|
| Steer | Left and right arrow, or A and D | Buttons on the left | Left stick or directional pad |
| Accelerate and brake | Up and down arrow, or W and S | Buttons on the right | Right and left trigger |
| Handbrake | Space | None | A |
| Get back on the road (adds 3 seconds) | R | In the pause menu | B |
| Let your AI drive, or take the wheel back | T | Button | Y |
| Pause | Esc | Button | Menu |
| Sound on or off | M | In the pause menu | In the pause menu |

A phone has to be held sideways to drive. The other screens work both ways.

Driving help is on at the start. It slows the car for bends and keeps it steady. You can
switch it off under "How to drive" in the garage or in the pause menu.

- Once your AI can finish a kind of road, you race it. Before that you race a ready-made driver,
  except on roads with slow cars, where you race the clock.
- A drive can be taught when it reaches the finish, has at least 1 minute of driving without
  trouble, and the AI did not drive any part of it.
- Your AIs, your last 10 taught drives for each kind of road and your best times are kept in
  the browser. "Save or load" in the garage saves an AI to a file or loads one.
- "AI drivers" shows how far your AI gets on each kind of road, and the four ready-made drivers. You
  can race one, or copy it and go on teaching the copy.
- "Inside your AI's brain" shows what the AI reads, what it decides, and the strongest connections in
  between, while it drives a test road.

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

There are five cars: SUV, MPV, off-roader, crossover and track car. They differ in grip on tarmac and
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

![The numbers the AI reads on the left, and its steering and pedals on the right](docs/brain.jpg)

The AI sees up to 35 numbers: what its sensors measure, its own movement, and what its car can do.
It gives back steering and pedals. It never sees the picture on the screen.

![Eight copies of the AI practising on the coast road](docs/practice.jpg)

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

## The ready-made drivers

`public/drivers` holds one driver for each kind of road and a manifest with their results. They were
trained like your AI, only longer: with one drive of a simulated player for each car in each weather,
and then in all cars and all weathers. They never met slow cars.

Each driver was tested on 10 roads in clear weather with each car, 50 runs, on roads used nowhere else
(`npm run check:drivers`). A run without a mistake is one where the car was never put back on the road.

| Driver | Finished | Fewest with one car | Without a mistake |
|---|---|---|---|
| Coast road | 50 of 50 | 10 of 10 | 37 |
| Grand Prix circuit | 50 of 50 | 10 of 10 | 43 |
| Forest trail | 46 of 50 | 8 of 10, SUV | 6 |
| Snow pass | 45 of 50 | 9 of 10, all cars | 32 |

A release is decided on 80 other runs over 20 roads, in clear weather, rain or snowfall, fog and at night:

| Driver | Finished | Without a mistake | Median time |
|---|---|---|---|
| Coast road | 100% | 50% | 3:33 |
| Grand Prix circuit | 100% | 68% | 3:24 |
| Forest trail | 94% | 14% | 4:57 |
| Snow pass | 100% | 56% | 6:14 |

```bash
npm run train:driver -- --type snow --seed 1
```

trains a new one in about 25 minutes. It replaces the current driver only if, on 80 runs over 20 roads
that are never used for training, it finishes more often, or as often and faster.

## Develop

```bash
npm run typecheck
npm test                 # everything, with one slow learning test
npm run test:fast        # without the slow test
npm run check:world      # drives 20 roads of each kind with each car, and checks the gaps on 200
npm run check:learning   # the table above, about 7 minutes
npm run check:learning -- --type snow   # the same idea for circuit, forest or snow
npm run check:drivers    # the first table under "The ready-made drivers", about 2 minutes
npm run check:sensors    # shows that radar helps in fog and that slow cars can be learned, about 40 minutes
npm run build
```

| Folder | What is in it |
|---|---|
| `src/core` | Car, roads, obstacles, sensors, network and learning. No browser code |
| `src/practice` | The web worker that runs practice, so that the game stays smooth |
| `src/game` | The game loop, races, controls, sound, saving |
| `src/view` | Three.js drawing |
| `src/ui` | React screens. The wording is in the `*Model.ts` files, which are tested |

Add `?speed` to the address to see the frame rate, the slowest frame and the picture quality while you
drive. This also works in the finished build.

## Known gaps

- The frame rate was only measured on a desktop with an RTX 3050. A phone and a laptop without a graphics
  card are still to be tested.
- Nobody has judged the sounds yet.
- The ready-made driver often leaves the forest trail: 6 of its 50 test runs were without a mistake.
- Loading the font needs the internet. Without it the game uses a font of your computer.

## License

[MIT](LICENSE). See [CREDITS.md](CREDITS.md) for the font and the libraries.
