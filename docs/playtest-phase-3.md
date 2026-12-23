# Phase 3 playtest

Three people who are not the owner drive on at least two routes. Do not write down names.

## Setup

1. Run `npm install`, `npm run build` and `npm run preview`, then open the printed URL.
2. Use a private window for each tester, so that everyone starts with an AI that knows nothing.
3. Do not explain the screens. Give the tester these tasks one by one and then only watch:

> Pick a car and a road you like, drive to the end, and teach your AI.

> Now take a different car to a different kind of road.

> Drive once at night or in fog, with lots of obstacles.

## Answers

| | Tester 1 | Tester 2 | Tester 3 |
|---|---|---|---|
| Could you tell the cars apart while driving? | | | |
| Which route would you drive again? | | | |
| Did you understand that your AI learns each route separately? | | | |
| Could you see well enough at night and in fog? | | | |
| After hitting something, could you get past it at the next try? | | | |

The last row is there because of a check with a simulated player on 200 snow roads. After a crash
the car is put back about 10 to 15 m before the obstacle. A player who slowed down and kept left
always got past, but on snow often needed more than one try.

## Measurements

On a desktop with a Ryzen 5 5600G and an RTX 3050. Drives were made by a script that presses the
arrow keys, and each AI was taught one drive.

| Route and car | Obstacles | Drive | Setbacks | Test before practice | Best test in 10 lessons |
|---|---|---|---|---|---|
| Forest trail, jeep | none | 3:49.9 | 0 | 70% | 100%, from lesson 5 |
| Grand Prix circuit, track car | some | 2:41.4 | 0 | 71% | 100%, from lesson 2; later lessons 73% to 100% |
| Snow pass, SUV | none | 5:19.8 | 0 | 100% | 100% |
| Forest trail at night, jeep | lots | 3:39.6 | 0 | not taught | |
| Coast road in fog, crossover | lots | 3:17.9 | 0 | not taught | |

The snow AI had already finished the test roads before its first lesson, because it was tested
without obstacles. On such a road there is little learning to watch.

| What | Limit | Desktop | Laptop with integrated graphics |
|---|---|---|---|
| New road until its first picture, 1920x1080 | 1.5 s | 0.3 to 1.1 s | not measured yet |
| Drawing one frame, 1920x1080, medium quality | 16.7 ms | about 3 ms, at most 10.2 ms | not measured yet |
| 10 lessons at 16x | 5 minutes | 3 minutes 9 seconds | not measured yet |

An AI, a drive and best times saved by the phase 2 version were still there in this version.
