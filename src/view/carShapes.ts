// The shape of each car, seen from the side. x is forward from the middle of the car, y is up, in metres.
// None of them copies a real car.

import type { CarId } from '../core/cars'

export type Point = [x: number, y: number]
/** Length, height and width of a block, its middle, and how far it is turned. `z` is given for the right side. */
export type Block = { part: 'paint' | 'trim' | 'alloy' | 'glass' | 'lamp' | 'tail'; size: [number, number, number]; at: [number, number, number]; both?: boolean; lean?: number }

export type CarShape = {
  /** From the rear bumper, over the top, to the front bumper. */
  body: Point[]
  cabin: Point[]
  /** The painted roof, from the rear, over the top, and back underneath. */
  roof: Point[]
  windows: Point[][]
  wheel: { radius: number; front: number; rear: number }
  /** Width of the roof as a share of the car's width. */
  narrow: number
  /** How much the corners are rounded, seen from above. 1 is a normal modern car. */
  round: number
  /** Height, size, place across the car as a share of half the width, and distance from the end of the car. */
  lamps: { y: number; tall: number; wide: number; across: number; back: number; round?: boolean }
  tails: { y: number; tall: number; wide: number; across: number; back: number; bar: boolean }
  mirror: Point
  /** The driver's eyes. */
  eye: Point
  /** Gaps between the doors, and door handles. */
  doors: number[]
  handles: Point[]
  grille: number[]
  plate: number
  /** Black edges around the wheels. */
  flare: number
  extras: Block[]
  /** A spare wheel on the back, at this height. */
  spare?: number
}

export const SHAPES: Record<CarId, CarShape> = {
  crossover: {
    body: [
      [-2.1, 0.4], [-2.18, 0.72], [-2.1, 1.03], [-0.4, 1], [0.95, 1], [1.7, 0.92], [2.1, 0.78], [2.18, 0.6], [2.12, 0.36]
    ],
    cabin: [[-2.02, 0.98], [-1.72, 1.4], [-1.2, 1.53], [-0.1, 1.555], [0.3, 1.5], [1.18, 0.95]],
    roof: [
      [-1.84, 1.28], [-1.76, 1.43], [-1.24, 1.57], [-0.1, 1.59], [0.24, 1.54], [0.3, 1.47], [-0.1, 1.5], [-1.2, 1.46]
    ],
    windows: [
      [[-1.55, 1.05], [-1.12, 1.05], [-1.12, 1.43], [-1.42, 1.43]],
      [[-1.02, 1.05], [-0.24, 1.05], [-0.24, 1.43], [-1.02, 1.43]],
      [[-0.14, 1.05], [0.62, 1.05], [0.2, 1.43], [-0.14, 1.43]]
    ],
    wheel: { radius: 0.36, front: 0.235, rear: 0.235 }, narrow: 0.76, round: 1,
    lamps: { y: 0.73, tall: 0.075, wide: 0.34, across: 0.68, back: 0.19 },
    tails: { y: 0.86, tall: 0.13, wide: 0.4, across: 0.68, back: 0.09, bar: true },
    mirror: [0.72, 1.05], eye: [-0.15, 1.31], doors: [-1.06, -0.19], handles: [[-0.92, 0.87], [-0.02, 0.87]],
    grille: [0.6, 0.43], plate: 0.7, flare: 0.04, extras: []
  },
  suv: {
    body: [
      [-2.32, 0.46], [-2.36, 0.8], [-2.32, 1.13], [-0.5, 1.12], [1.05, 1.12], [2.02, 1.08], [2.29, 0.98], [2.36, 0.7], [2.3, 0.44]
    ],
    cabin: [[-2.3, 1.08], [-2.2, 1.62], [-2.05, 1.7], [0.1, 1.71], [0.42, 1.65], [1.16, 1.06]],
    roof: [
      [-2.26, 1.5], [-2.2, 1.68], [-2.02, 1.745], [0.1, 1.755], [0.4, 1.7], [0.46, 1.62], [0.1, 1.66], [-1.98, 1.64]
    ],
    windows: [
      [[-1.98, 1.17], [-1.4, 1.17], [-1.4, 1.57], [-1.94, 1.57]],
      [[-1.26, 1.17], [-0.36, 1.17], [-0.36, 1.57], [-1.26, 1.57]],
      [[-0.24, 1.17], [0.74, 1.17], [0.32, 1.57], [-0.24, 1.57]]
    ],
    wheel: { radius: 0.4, front: 0.26, rear: 0.26 }, narrow: 0.84, round: 0.6,
    lamps: { y: 0.92, tall: 0.12, wide: 0.36, across: 0.7, back: 0.15 },
    tails: { y: 1.02, tall: 0.34, wide: 0.16, across: 0.82, back: 0.13, bar: false },
    mirror: [0.8, 1.18], eye: [0, 1.46], doors: [-1.32, -0.3], handles: [[-1.12, 1], [-0.1, 1]],
    grille: [0.78, 0.56], plate: 0.78, flare: 0.06,
    extras: [
      { part: 'alloy', size: [2, 0.035, 0.04], at: [-0.95, 1.815, 0.66], both: true },
      { part: 'alloy', size: [0.12, 0.09, 0.6], at: [2.33, 0.44, 0] }
    ]
  },
  mpv: {
    body: [
      [-2.34, 0.36], [-2.41, 0.72], [-2.38, 1.02], [-0.4, 0.99], [1.3, 0.99], [1.95, 0.88], [2.28, 0.72], [2.41, 0.52], [2.34, 0.34]
    ],
    cabin: [[-2.34, 0.96], [-2.24, 1.48], [-2, 1.64], [-0.7, 1.68], [0.15, 1.6], [0.85, 1.35], [1.75, 0.94]],
    roof: [
      [-2.33, 1.28], [-2.26, 1.5], [-2, 1.68], [-0.7, 1.72], [0.15, 1.64], [0.7, 1.45], [0.62, 1.4], [0.1, 1.56], [-0.7, 1.63], [-1.96, 1.58]
    ],
    windows: [
      [[-2.16, 1.06], [-1.32, 1.06], [-1.32, 1.5], [-2, 1.47]],
      [[-1.22, 1.06], [-0.12, 1.06], [-0.12, 1.5], [-1.22, 1.51]],
      [[-0.02, 1.06], [1.32, 1.06], [0.72, 1.32], [0.2, 1.47], [-0.02, 1.49]]
    ],
    wheel: { radius: 0.35, front: 0.225, rear: 0.225 }, narrow: 0.8, round: 1.15,
    lamps: { y: 0.76, tall: 0.1, wide: 0.3, across: 0.74, back: 0.33 },
    tails: { y: 1.02, tall: 0.36, wide: 0.12, across: 0.8, back: 0.2, bar: false },
    mirror: [1.05, 1.06], eye: [0.35, 1.24], doors: [-1.27, -0.07], handles: [[-1.08, 0.9], [0.12, 0.9]],
    grille: [0.58, 0.4], plate: 0.62, flare: 0.03,
    // The rail of the sliding door.
    extras: [{ part: 'trim', size: [0.75, 0.03, 0.02], at: [-1.62, 0.95, 0.985], both: true }]
  },
  jeep: {
    body: [
      [-1.83, 0.6], [-1.85, 0.75], [-1.85, 1.2], [-0.3, 1.2], [0.6, 1.2], [1.78, 1.16], [1.88, 1.08], [1.9, 0.75], [1.88, 0.6]
    ],
    cabin: [[-1.8, 1.17], [-1.79, 1.72], [-1.72, 1.77], [0.38, 1.77], [0.47, 1.72], [0.66, 1.17]],
    roof: [
      [-1.83, 1.68], [-1.82, 1.78], [-1.74, 1.805], [0.4, 1.805], [0.5, 1.78], [0.52, 1.7], [0.3, 1.7], [-1.6, 1.7]
    ],
    windows: [
      [[-1.66, 1.27], [-0.92, 1.27], [-0.92, 1.66], [-1.64, 1.66]],
      [[-0.76, 1.27], [0.48, 1.27], [0.36, 1.66], [-0.76, 1.66]]
    ],
    wheel: { radius: 0.43, front: 0.28, rear: 0.28 }, narrow: 0.93, round: 0.12,
    lamps: { y: 0.97, tall: 0.12, wide: 0.12, across: 0.7, back: -0.045, round: true },
    tails: { y: 0.98, tall: 0.24, wide: 0.13, across: 0.86, back: 0.01, bar: false },
    mirror: [0.62, 1.3], eye: [-0.2, 1.52], doors: [-0.84], handles: [[-0.62, 1.04]],
    grille: [0.98, 0.84], plate: 0.72, flare: 0.085,
    extras: [
      { part: 'trim', size: [0.16, 0.18, 1.6], at: [2, 0.62, 0] },
      { part: 'trim', size: [0.16, 0.16, 1.5], at: [-1.95, 0.62, 0] },
      { part: 'trim', size: [1, 0.07, 0.12], at: [-0.1, 0.5, 0.98], both: true },
      { part: 'trim', size: [0.03, 0.05, 1.3], at: [0.72, 1.235, 0] }
    ],
    spare: 1.08
  },
  track: {
    body: [
      [-2.1, 0.34], [-2.17, 0.56], [-2.12, 0.86], [-1.3, 0.92], [-0.6, 0.84], [0.5, 0.8], [1.3, 0.8], [1.85, 0.62], [2.11, 0.4], [2.17, 0.28], [2.11, 0.18]
    ],
    cabin: [[-1.75, 0.86], [-0.95, 1.05], [-0.45, 1.105], [0, 1.1], [0.32, 1.02], [1.15, 0.77]],
    roof: [[-1, 1.03], [-0.92, 1.09], [-0.45, 1.145], [0, 1.14], [0.26, 1.07], [0.3, 1.02], [0, 1.06], [-0.45, 1.06]],
    windows: [[[-0.75, 0.91], [0.58, 0.88], [0.18, 1.0], [-0.05, 1.03], [-0.5, 1.03]]],
    wheel: { radius: 0.34, front: 0.27, rear: 0.35 }, narrow: 0.66, round: 1.2,
    lamps: { y: 0.61, tall: 0.05, wide: 0.42, across: 0.66, back: 0.42 },
    tails: { y: 0.76, tall: 0.05, wide: 0.5, across: 0.6, back: 0.06, bar: true },
    mirror: [0.62, 0.88], eye: [0.25, 0.95], doors: [-0.62], handles: [],
    grille: [0.3], plate: 0.55, flare: 0.02,
    extras: [
      { part: 'trim', size: [0.34, 0.03, 1.72], at: [-1.99, 1.17, 0], lean: 0.12 },
      { part: 'trim', size: [0.4, 0.2, 0.02], at: [-1.99, 1.12, 0.89], both: true },
      { part: 'trim', size: [0.1, 0.34, 0.03], at: [-1.95, 1, 0.42], both: true },
      { part: 'trim', size: [0.3, 0.03, 1.7], at: [2.02, 0.16, 0] },
      { part: 'trim', size: [2, 0.12, 0.06], at: [0.05, 0.24, 0.96], both: true },
      { part: 'trim', size: [0.5, 0.05, 0.16], at: [-1.15, 0.99, 0.5], both: true }
    ]
  }
}
