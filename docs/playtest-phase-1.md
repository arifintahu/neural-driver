# Phase 1 playtest

Phase 1 is done when three people who are not the owner have played and their answers are
written here. Do not write down names.

## Setup

1. Run `npm install`, `npm run build` and `npm run preview`, then open the printed URL.
2. Leave driving help on. Do not explain the controls; the start screen shows them.
3. Give the tester this task and then only watch:

> Drive to the end of the road, then do it again if you feel like it.

## Answers

| | Tester 1 | Tester 2 | Tester 3 |
|---|---|---|---|
| Did you choose to drive again? | | | |
| What felt wrong about the car? | | | |
| Was anything unclear? | | | |

## Speed

Target: medium quality at 1920x1080 on a laptop with integrated graphics, at most 16.7 ms per
frame on average and 95% of frames under 20 ms.

| Machine | Quality | Average | 95% under |
|---|---|---|---|
| Desktop, NVIDIA RTX 3050, Ryzen 5 5600G | medium (first part of a drive) | 5.0 ms | 9.3 ms |
| Same | high (rest of the drive) | 6.5 ms | 10.1 ms |
| Laptop with integrated graphics | medium | not measured yet | |

The desktop numbers are the time to compute and draw one frame, measured on the development
server.
