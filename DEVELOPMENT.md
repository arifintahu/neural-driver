# Development

You need Node 18 or newer.

```bash
npm install
npm run dev              # the game with live updates
npm run typecheck
npm test                 # everything, with one slow learning test
npm run test:fast        # without the slow test
npm run check:world      # drives 20 roads of each kind with each car, and checks the gaps on 200
npm run check:learning   # the first table in docs/how-the-ai-learns.md, about 7 minutes
npm run check:learning -- --type snow   # the same idea for circuit, forest or snow
npm run check:drivers    # the ready-made drivers on 10 roads, about 2 minutes
npm run check:sensors    # shows that radar helps in fog and that slow cars can be learned, about 30 minutes
npm run build
npm run preview          # the finished build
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

To try the finished build on a phone in the same Wi-Fi, run `npm run preview -- --host` and open the printed
network address. Guides for test players are in `docs/playtest-phase-1.md` to `docs/playtest-phase-5.md`.
