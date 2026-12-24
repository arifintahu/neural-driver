# Phase 5 playtest

Two people who are not the owner play for 15 minutes each: one on a laptop, one on a phone. Do not
write down names.

## Setup

1. Run `npm install`, `npm run build` and `npm run preview -- --host`, and open the printed network
   address on the phone. Both devices have to be in the same Wi-Fi.
2. Use a private window, so that the tester starts with an AI that knows nothing.
3. Turn the sound on. On an iPhone, the silent switch may also turn off the game.
4. Do not explain the screens. Give the tester these tasks one by one and then only watch:

> Drive a road to the end, and teach your AI.

> Let your AI practise, and then race it.

> Find a driver that is better than your AI, and race that one.

> Find out what your AI is thinking.

> Slide through a bend and get a drift score.

## Watch for

- Phone: does the tester turn it sideways without help? Do the thumbs hit the right buttons without
  looking? Do Pause and "Let AI drive" react while the other thumb still holds a pedal? Does a finger that slides off a button surprise them? Is anything under the notch?
- Drifting: does the tester find the handbrake, and hold a slide for a second? Does the score feel fair, and does the
  smoke hide the road?
- Views: does the tester find the camera button or C? Which view do they keep, and can they see enough of the road from the seat?
- Laptop: does the tester find T, R and M?
- Does the tester find "AI drivers" and the brain screen without help?

Listen for:

- Does the engine sound like it speeds up, and does a gear change sound right or like a mistake?
- Is there a hum or a click when you pause, mute or crash?
- Can you hear the car slide before you see it?
- Is the crash too loud next to the engine?

## Answers

| | Laptop | Phone |
|---|---|---|
| Which device and browser? | | |
| What was the first thing that confused you? | | |
| Was steering easy, too weak or too strong? | | |
| What did you think of the sound? | | |
| Did your AI get better? How could you tell? | | |
| What does the brain screen show? | | |
| Would you play again? | | |

## Speed

Add `?speed` before the `#` in the address, for example `http://192.168.1.20:4173/?speed#routes`. Drive each road for
30 seconds, because the game first tries out which picture quality the device can show. Read the card, or press Copy.
On the phone, Copy may not work without https; write the numbers down instead.

- **Frames a second** is the average of the last 3 seconds. 60 is smooth, below 30 is hard to drive.
- **Slowest** is the longest wait for a picture in that time. More than 50 ms is a visible jerk.
- **Quality** is what the game chose: low, medium or high.

| Road | Laptop: frames, slowest, quality | Phone: frames, slowest, quality |
|---|---|---|
| Coast road, clear | | |
| Coast road, rain | | |
| Grand Prix circuit, clear | | |
| Forest trail, clear | | |
| Snow pass, snowfall | | |

Desktop with a Ryzen 5 5600G and an RTX 3050, medium quality at 1920 x 1080. The time to make one picture
was measured with the browser window in the background and other programs running:

| Road | Half of the pictures | 95% of the pictures |
|---|---|---|
| Coast road, clear | 6.3 ms | 8.3 ms |
| Coast road, rain | 6.6 ms | 8.5 ms |
| Grand Prix circuit, clear | 4.9 ms | 6.2 ms |
| Forest trail, clear | 6.0 ms | 8.3 ms |
| Forest trail, rain, lidar shown | 7.2 ms | 11.4 ms |
| Snow pass, snowfall | 6.0 ms | 8.1 ms |

60 frames a second need less than 16.7 ms.
