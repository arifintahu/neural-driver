/** 72.44 becomes "1:12.4". */
export function formatTime(seconds: number): string {
  const tenths = Math.round(seconds * 10)
  const minutes = Math.floor(tenths / 600), rest = tenths % 600
  return `${minutes}:${String(Math.floor(rest / 10)).padStart(2, '0')}.${rest % 10}`
}

/** 204.4 becomes "3:24". */
export function formatMinutes(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** Only a finished full-length road counts as 100%. */
export const percent = (score: number) => `${Math.min(99, Math.round(score * 100))}%`

/** 1240 becomes "1,240". */
export const formatPoints = (points: number) => points.toLocaleString('en-US')
