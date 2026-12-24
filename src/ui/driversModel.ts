import { ROUTE_TYPES, type RouteType } from '../core/route'
import { canFinish, type Student } from '../core/student'
import { withRoute, type Choice } from '../game/choice'
import { releaseRuns, type ManifestEntry, type ReadyMades } from '../game/readyMade'
import { formatMinutes, percent } from './format'
import { ROUTE_NAMES } from './names'

type ReadyMadeCard = {
  type: RouteType
  name: string
  line: string
  version: string
  result: string
  /** Null when it could not be loaded. */
  student: Student | null
}

const ABOUT: Record<RouteType, [name: string, line: string]> = {
  coast: ['Coast driver', 'Keeps left and hardly ever leaves the road.'],
  circuit: ['Circuit driver', 'Stays left and brakes for a long time, three laps in a row.'],
  forest: ['Trail driver', 'Slows down for rocks, but often leaves the trail.'],
  snow: ['Snow driver', 'Drives slowly and brakes in short taps.']
}

export function driversModel(studentOf: (type: RouteType) => Student | null, all: ReadyMades) {
  const taught = ROUTE_TYPES.reduce((sum, type) => sum + (studentOf(type)?.drivesTaught ?? 0), 0)
  return {
    mine: ROUTE_TYPES.map(type => ({ type, name: ROUTE_NAMES[type], result: lastTest(studentOf(type)) })),
    taught: taught === 0 ? 'You have not taught it yet.' : `You have taught it with ${taught === 1 ? 'one' : taught} of your drives.`,
    readyMade: ROUTE_TYPES.map((type): ReadyMadeCard => {
      const [name, line] = ABOUT[type], found = all[type]
      if (!found) return { type, name, line, version: 'This driver could not be loaded.', result: '', student: null }
      const runs = releaseRuns(type).length
      return {
        type, name, line, student: found.student, version: versionLine(found.entry),
        result: `Finished ${Math.round(found.entry.finishRate * runs)} of ${runs} test roads`
      }
    })
  }
}

function lastTest(s: Student | null): string {
  if (!s?.bestExam) return 'Has not driven here yet'
  if (canFinish(s)) return `Finishes in ${formatMinutes(s.bestExam.full!.time)}`
  // Its test roads end at the first setback.
  return s.bestExam.full ? 'Can\'t finish a whole road yet' : `First mistake after ${percent(s.bestExam.score)} of the way`
}

function versionLine({ version, finishRate, medianTime, previous }: ManifestEntry): string {
  if (!previous) return `Version ${version}`
  if (finishRate > previous.finishRate) return `Version ${version}, finishes more often than version ${previous.version}`
  const faster = Math.floor((1 - medianTime / previous.medianTime) * 100)
  return `Version ${version}, ${faster < 1 ? 'a little' : `${faster}%`} faster than version ${previous.version}`
}

/** The ready-made drivers never met slow cars. */
export const raceChoice = (c: Choice, type: RouteType): Choice =>
  withRoute(c, { type, obstacles: c.route.obstacles === 'traffic' ? 'some' : c.route.obstacles })
