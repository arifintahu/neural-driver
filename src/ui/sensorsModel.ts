import type { Weather } from '../core/route'
import { activeNumbers, cameraRange, CLOSE_RANGE, LIDAR_RANGE, RADAR_RANGE, SENSOR_IDS, type SensorId, type Sensors } from '../core/sensors'
import type { RoadView } from '../view/sensorView'
import { weatherName } from './names'

/** What the player can see drawn on the road while the AI drives. */
export const VIEWS: { id: RoadView; name: string; sensor: SensorId | null; line: string }[] = [
  { id: 'road', name: 'Road only', sensor: null, line: 'Just the road, the way you see it.' },
  { id: 'distances', name: 'Distances', sensor: 'lidar', line: 'How far it is to the nearest edge or obstacle. Orange means close.' },
  { id: 'lidar', name: 'Lidar', sensor: 'lidar', line: 'Laser points measure the shape of everything nearby. Orange points are obstacles.' },
  { id: 'camera', name: 'Camera', sensor: 'camera', line: 'Finds the road, its edges and the objects on it. Fog cuts its reach in half.' },
  { id: 'radar', name: 'Radar', sensor: 'radar', line: 'Spots cars and which side they are on, even in fog. It misses cones.' },
  { id: 'close', name: 'Close range', sensor: 'close', line: 'Covers the last 5 metres around the car, for tight gaps.' }
]

export function viewLine(id: RoadView, on: Sensors): string {
  const { sensor, line } = VIEWS.find(v => v.id === id)!
  return sensor && !on[sensor] ? 'This sensor is off. Your AI drives without it.' : line
}

type About = { name: string; reach: number; line: string; sees: Record<Weather, number> }
/** `sees` is how much a sensor helps in each weather. */
const ABOUT: Record<SensorId, About> = {
  lidar: {
    name: 'Lidar', reach: LIDAR_RANGE, line: 'Exact shapes ahead and to the sides. Weaker in rain and fog.',
    sees: { clear: 3, rain: 2, fog: 1, night: 3 }
  },
  camera: {
    name: 'Camera', reach: cameraRange('clear'), line: 'Reads the road and the next bend. Fog cuts its reach in half.',
    sees: { clear: 3, rain: 2, fog: 1, night: 1 }
  },
  radar: {
    name: 'Radar', reach: RADAR_RANGE, line: 'Tracks other cars in any weather. Misses cones.',
    sees: { clear: 2, rain: 2, fog: 2, night: 2 }
  },
  close: {
    name: 'Close range', reach: CLOSE_RANGE, line: 'Helps in tight gaps and next to rocks.',
    sees: { clear: 1, rain: 1, fog: 1, night: 1 }
  }
}
const MOST = 9
const WORDS: [from: number, word: string][] = [[7, 'Great'], [5, 'Good'], [3, 'Fair'], [1, 'Poor'], [0, 'Blind']]

export function sensorsModel(on: Sensors) {
  const active = SENSOR_IDS.filter(id => on[id]), reads = `${activeNumbers(on)} numbers, 50 times a second.`
  return {
    sensors: SENSOR_IDS.map(id => ({ id, name: ABOUT[id].name, reach: `${ABOUT[id].reach} m`, line: ABOUT[id].line, on: on[id] })),
    count: active.length
      ? `Your AI reads ${reads} After a change it needs practice.`
      : `Your AI only knows its own speed and its car. It reads ${reads}`,
    weather: (['clear', 'rain', 'fog', 'night'] as const).map(w => {
      const sum = active.reduce((total, id) => total + ABOUT[id].sees[w], 0)
      return { name: weatherName('coast', w), word: WORDS.find(([from]) => sum >= from)![1], share: sum / MOST }
    })
  }
}
