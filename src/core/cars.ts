export type CarId = 'suv' | 'mpv' | 'jeep' | 'crossover' | 'track'

export type CarSpec = {
  id: CarId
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

const SUV: CarSpec = {
  id: 'suv', name: 'SUV',
  length: 4.8, width: 1.95, height: 1.8,
  mass: 2100, toFront: 1.35, toRear: 1.5, yawInertia: 3900,
  engineForce: 9000, power: 150000, brakeForce: 18500, drag: 0.55, rolling: 300,
  gripFront: 118000, gripRear: 135000, muTarmac: 0.9, muLoose: 0.62,
  maxSteer: 0.52, tipLimit: 0.8
}

const MPV: CarSpec = {
  id: 'mpv', name: 'MPV',
  length: 4.9, width: 1.9, height: 1.75,
  mass: 1950, toFront: 1.4, toRear: 1.6, yawInertia: 3900,
  engineForce: 7000, power: 105000, brakeForce: 16500, drag: 0.5, rolling: 280,
  gripFront: 105000, gripRear: 122000, muTarmac: 0.85, muLoose: 0.48,
  maxSteer: 0.55, tipLimit: 0.8
}

const JEEP: CarSpec = {
  id: 'jeep', name: 'Off-roader',
  length: 4.2, width: 1.85, height: 1.85,
  mass: 1800, toFront: 1.15, toRear: 1.3, yawInertia: 2900,
  engineForce: 9000, power: 120000, brakeForce: 15500, drag: 0.7, rolling: 330,
  gripFront: 90000, gripRear: 104000, muTarmac: 0.8, muLoose: 0.72,
  maxSteer: 0.6, tipLimit: 0.66
}

const TRACK_CAR: CarSpec = {
  id: 'track', name: 'Track car',
  length: 4.4, width: 1.95, height: 1.2,
  mass: 1200, toFront: 1.25, toRear: 1.3, yawInertia: 1900,
  engineForce: 9500, power: 260000, brakeForce: 17500, drag: 0.6, rolling: 200,
  gripFront: 120000, gripRear: 135000, muTarmac: 1.25, muLoose: 0.4,
  maxSteer: 0.5, tipLimit: 1.1
}

/** In the order of the garage. */
export const CARS: CarSpec[] = [SUV, MPV, JEEP, CROSSOVER, TRACK_CAR]
export const isCarId = (id: unknown): id is CarId => CARS.some(car => car.id === id)
export const carById = (id: CarId): CarSpec => CARS.find(car => car.id === id)!
