export type CarSpec = {
  id: 'crossover'
  name: string
  length: number
  width: number
  height: number
  mass: number
  /** Centre of mass to the front and rear axles. */
  toFront: number
  toRear: number
  yawInertia: number
  engineForce: number
  power: number
  brakeForce: number
  drag: number
  rolling: number
  /** Cornering stiffness per axle, N/rad. */
  gripFront: number
  gripRear: number
  muTarmac: number
  muLoose: number
  maxSteer: number
  /** Lean, from cornering and terrain together, beyond which the car falls over. */
  tipLimit: number
}

export const CROSSOVER: CarSpec = {
  id: 'crossover', name: 'Crossover',
  length: 4.4, width: 1.85, height: 1.6,
  mass: 1500, toFront: 1.2, toRear: 1.45, yawInertia: 2500,
  engineForce: 6500, power: 110000, brakeForce: 14000, drag: 0.45, rolling: 220,
  gripFront: 95000, gripRear: 110000, muTarmac: 0.95, muLoose: 0.55,
  maxSteer: 0.55, tipLimit: 0.87
}
