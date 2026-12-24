<div align="center">

<img src="public/icon.svg" alt="Neural Driver logo" width="96" height="96" />

# Neural Driver

**Drive a 3D road, teach the drive to an AI, and race it**

[Play](https://neural-driver-olive.vercel.app) | [How the AI learns](docs/how-the-ai-learns.md) | [Development](DEVELOPMENT.md) | [Credits](CREDITS.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

**Neural Driver** is a 3D driving game in the browser. You pick a car and a road and drive it. Then you
teach that drive to an AI, watch it practise, and race it. The AI starts knowing nothing and learns from
your own driving. Everything runs in your browser and nothing you do is sent anywhere.

<div align="center">
  <img src="docs/drive.jpg" alt="Racing your own AI on the coast road" width="860" />
</div>

## Why Neural Driver?

Neural Driver is for you if you are...

- 🏁 looking for a driving game that starts in a browser tab, without an account
- 🧠 curious how an AI learns, and would like to watch it instead of reading about it
- 🚗 keen to race an opponent that you trained yourself
- 📡 wondering what lidar, a camera and radar tell a self-driving car
- 💨 happy to forget the race and slide through every bend

## Features

- ✅ Four generated kinds of road: coast road, Grand Prix circuit, forest trail and snow pass
- ✅ Five cars that differ in grip, power, weight and how easily they fall over
- ✅ Clear weather, rain or snowfall, fog and night, with obstacles or slow cars to overtake
- ✅ Teach your drive to an AI, watch eight copies practise at up to 64x, then race the best version
- ✅ Swap with your AI at any moment of a drive
- ✅ Lidar, camera, radar and close range sensors to switch on and off, and to show on the road
- ✅ A look inside your AI's brain while it drives
- ✅ Four ready-made drivers to race, or to copy and keep teaching
- ✅ Two views: from behind the car, or from the driver's seat with a working steering wheel and speedometer
- ✅ Drift score with tyre smoke, and dust or snow on loose ground
- ✅ Keyboard, phone and gamepad, with driving help that you can switch off
- ✅ Engine, tyre and crash sounds
- ✅ AIs, best times and best drift scores are kept in the browser. An AI can be saved to a file

## Play

Requirements: Node 18 or newer, and a browser with 3D graphics (WebGL 2).

```sh
npm install
npm run dev
```

Open the printed local URL, choose a car and a route, and press **Drive**. When you finish, press
**Teach my AI**.

### Controls

| To | Keys | Phone | Gamepad (Xbox names) |
|---|---|---|---|
| Steer | Left and right arrow, or A and D | Buttons on the left | Left stick or directional pad |
| Accelerate and brake | Up and down arrow, or W and S | Buttons on the right | Right and left trigger |
| Handbrake | Space | P button | A |
| Get back on the road (adds 3 seconds) | R | In the pause menu | B |
| Let your AI drive, or take the wheel back | T | Button | Y |
| Change the view | C | Camera button | X |
| Pause | Esc | Button | Menu |
| Sound on or off | M | In the pause menu | In the pause menu |

A phone has to be held sideways to drive. The other screens work both ways.

Driving help is on at the start. It slows the car for bends and keeps it steady. You can switch it off
under "How to drive" in the garage or in the pause menu.

The game remembers the view you chose.

<div align="center">
  <img src="docs/cockpit.jpg" alt="The coast road from the driver's seat of the SUV" width="860" />
</div>

### Racing and teaching

- Once your AI can finish a kind of road, you race it. Before that you race a ready-made driver, except
  on roads with slow cars, where you race the clock.
- A drive can be taught when it reaches the finish, has at least 1 minute of driving without trouble,
  and the AI did not drive any part of it.
- Your last 10 taught drives for each kind of road are kept.

### Drifting

<div align="center">
  <img src="docs/drift.jpg" alt="Sliding through a bend of the circuit with tyre smoke and a drift score" width="860" />
</div>

Turn into a bend at 50 to 70 km/h, hold the handbrake for about half a second, then accelerate and steer
against the slide. Speed and a larger angle give more points. A drift counts from half a second, only on
the road, and is added to your score when it ends. If the car is put back on the road or spins round,
that drift is lost.

The AI does not learn to drift: the parts with the handbrake are left out when you teach it.

### Routes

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

### Sensors

You choose what your AI can see under "Change its sensors" in the garage or "Sensors" on the routes screen.
While it drives, you can show what each sensor sees on the road.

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

First it copies what you did, then eight copies practise and try small changes, and the version with the
best test drives. There is one AI for each kind of road. See [how the AI learns](docs/how-the-ai-learns.md)
for the steps, the measurements and the results of the ready-made drivers.

<div align="center">
  <img src="docs/practice.jpg" alt="Eight copies of the AI practising on the coast road" width="860" />
</div>

## Technology stack

Neural Driver is written in [TypeScript](https://www.typescriptlang.org), without a server.

### Game

The roads and cars are drawn with [Three.js](https://threejs.org), and the screens are made with
[React](https://react.dev). [Vite](https://vite.dev) builds it and [Vitest](https://vitest.dev) tests it.

### AI

The network, the learning (copying, then proximal policy optimization), the car physics and the sensors
are plain TypeScript without an AI library. Practice runs in a web worker, so that the game stays smooth.

## Known gaps

- The frame rate was only measured on a desktop with an RTX 3050, and before tyre smoke and the cockpit were added. A phone
  and a laptop without a graphics card are still to be tested.
- Nobody has judged the sounds yet.
- The ready-made driver often leaves the forest trail: 6 of its 50 test runs were without a mistake.
- Loading the font needs the internet. Without it the game uses a font of your computer.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for the commands, the folders and the long checks.

## License

Licensed under the [MIT License](LICENSE). See [CREDITS.md](CREDITS.md) for the font and the libraries.
