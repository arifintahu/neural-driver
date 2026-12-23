# Neural Driver

A 3D driving game in the browser. You drive a road, teach the drive to an AI, watch it
practise, and then race it. Everything runs on your computer; there is no server.

![Eight copies of the AI practising on the coast road](docs/practice.jpg)

The public site still shows the older 2D version. Its code is in `src/nd` and `src/ui/nd`.

## Play

You need Node 18 or newer, and a browser with 3D graphics (WebGL 2).

```bash
npm install
npm run dev
```

Open the printed local URL and press **Drive**. When you finish, press **Teach my AI**.

| Key | Does |
|---|---|
| Arrows or WASD | Drive |
| Space | Handbrake |
| R | Get back on the road (adds 3 seconds) |
| T | Let your AI drive, or take the wheel back |
| Esc | Pause |

Driving help is on at the start. It slows the car for bends and keeps it steady. You can
switch it off on the start screen or in the pause menu.

- Until your AI can finish a road, you race a ready-made driver. After that you race your own.
- A drive can be taught when it reaches the finish, has at least 1 minute of driving without
  trouble, and the AI did not drive any part of it.
- Your AI, your last 20 taught drives and your best times are kept in the browser. "More" on
  the start screen saves your AI to a file, loads one, or starts from the ready-made driver.

## How the AI learns

The AI sees 35 numbers: distances from a laser scanner, the road ahead, and its own movement.
It gives back steering and pedals. It never sees the picture on the screen.

1. **Copying.** The AI learns to do what you did in each moment of your drive. The moments
   before you were put back on the road, driving backwards and the handbrake are left out.
2. **Practice.** Eight copies drive at once, four on your road and four on others. They try
   small changes, and what worked is made more likely (proximal policy optimization). A lesson
   is about 20,000 steps, followed by a test on five fixed roads of 1 km. An AI that finishes
   all five also drives a full road.
3. **The best version drives.** Practice can make the AI worse for a while. The version with
   the best test is the one that races you.

**Your drives keep pulling.** During practice the AI is also pulled towards what you did. This
gets weaker over 10 lessons, but never less than 20%. Without that rest, the AI forgot how to
pass obstacles after some lessons in our tests. We do not know why it forgets, so this is a
workaround.

### Does teaching help?

`npm run check:learning` trains two AIs with each of five random seeds: one that was taught one
clean drive, and one that was not. Both practise for 10 lessons.

| Seed | Taught, last test | Not taught, last test | Taught, best | Not taught, best |
|---|---|---|---|---|
| 1 | 96% | 45% | 100% | 85% |
| 2 | 82% | 45% | 100% | 45% |
| 3 | 63% | 45% | 97% | 95% |
| 4 | 75% | 45% | 100% | 45% |
| 5 | 79% | 45% | 92% | 69% |

The percentages are how much of the test roads the AI drives. The drives come from a simulated
player who presses the same keys as you. Real players drive differently.

### How long does it take?

Measured on a desktop with a Ryzen 5 5600G and an RTX 3050, at 16x, with one taught drive:
the first result came after 6 seconds, and a lesson took 6 to 7 seconds.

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
npm run check:learning   # the table above, about 3 minutes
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
