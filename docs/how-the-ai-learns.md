# How the AI learns

![The numbers the AI reads on the left, and its steering and pedals on the right](brain.jpg)

The AI sees up to 35 numbers: what its sensors measure, its own movement, and what its car can do.
It gives back steering and pedals. It never sees the picture on the screen.

![Eight copies of the AI practising on the coast road](practice.jpg)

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

## Does teaching help?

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

## Does radar help?

`npm run check:sensors` trains two AIs with each of five random seeds on the coast road in fog with
slow cars: one with radar and one without. Both learn from the same drive for 20 lessons.

| | Slow cars hit | Better in |
|---|---|---|
| With radar | 16% | 5 of 5 seeds |
| Without radar | 65% | none |

The hit rate is the share of the slow cars it reached that it drove into, on roads it had not seen.

## How long does it take?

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
