# Phase 2 playtest

Three people who are not the owner drive, teach and race. Do not write down names.

## Setup

1. Run `npm install`, `npm run build` and `npm run preview`, then open the printed URL.
2. Use a private window for each tester, so that everyone starts with an AI that knows nothing.
3. Do not explain the screens. Give the tester this task and then only watch:

> Drive to the end of the road. Then make the AI as good as you can, and race it.

## Answers

| | Tester 1 | Tester 2 | Tester 3 |
|---|---|---|---|
| Did you notice that it learned from you? | | | |
| Did you know what to do next? | | | |
| Was waiting boring? | | | |
| Score after teaching, and after how many lessons it finished the road | | | |

The last row matters: with the clean drive of a simulated player, the AI finished the road
after 0 or 1 lessons. If that also happens with real drives, there is little learning to watch.

## Measurements

| What | Limit | Desktop, RTX 3050, Ryzen 5 5600G | Laptop with integrated graphics |
|---|---|---|---|
| First result after "Teach my AI" | 60 s | 5.7 s | not measured yet |
| 10 lessons at 16x | 5 minutes | about 70 s | not measured yet |
| One frame during practice, 1440x900 | | 11.2 ms average, 95% under 14.8 ms | not measured yet |
| Lessons in 2 minutes with the tab hidden, and with it visible | the same | not measured yet | not measured yet |

For the last row, start practice, note the lesson, switch to another tab for 2 minutes, and
come back. The browser used for the other measurements could not hide its tab.
