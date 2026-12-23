import { type SensorId, type Sensors } from '../core/sensors'
import type { RoadView } from '../view/sensorView'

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
