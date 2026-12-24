# Phase 4 playtest

Three people who are not the owner drive with slow cars and change a sensor. Do not write down names.

## Setup

1. Run `npm install`, `npm run build` and `npm run preview`, then open the printed URL.
2. Use a private window for each tester, so that everyone starts with an AI that knows nothing.
3. Do not explain the screens. Give the tester these tasks one by one and then only watch:

> Drive a road with slow cars to the end, and teach your AI.

> Now do the same in fog.

> Let your AI drive, and find out what it can see.

> Take one sensor away from your AI. Find out if it still drives well.

## Answers

| | Tester 1 | Tester 2 | Tester 3 |
|---|---|---|---|
| Was overtaking fun or annoying? | | | |
| Did you see slow cars early enough in fog? | | | |
| What did you think radar does? | | | |
| Did you understand why your AI needed practice after a change of sensors? | | | |

## Measurements

On a desktop with a Ryzen 5 5600G and an RTX 3050. The drive was made by a script that presses the
arrow keys. The AI learned from this one drive: coast road in fog with slow cars, crossover, default
sensors.

| When | Result |
|---|---|
| Drive | 3:02.3, no setbacks |
| Test before practice, after 6 seconds | 67% of the way |
| After lesson 1 | 94% |
| After lesson 3, 61 seconds after the start | 100% |
| One lesson after radar was switched off | 58% |

| What | Limit | Desktop | Laptop with integrated graphics |
|---|---|---|---|
| First result after teaching | 60 s | 6 s | not measured yet |
| One lesson at 16x | 30 s | about 18 s | not measured yet |
| Preparing one sensor view for a frame | 1 ms | at most 0.7 ms | not measured yet |

The last row is the work of the processor only. The frame rate with the views on was not measured,
because the browser window was in the background.

An AI, a drive, a best time and the last choice saved by the phase 3 version were still there in
this version.
