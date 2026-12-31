/** Detail settings, from full to light. `dpr` is the sharpness of the brush pass and `scale` that of the scene under it. */
export const LEVELS = [
  { dpr: 1.75, scale: 0.8, trees: 300, meadow: 1, shadowEvery: 2 },
  { dpr: 1.5, scale: 0.8, trees: 220, meadow: 0.7, shadowEvery: 2 },
  { dpr: 1.25, scale: 0.8, trees: 160, meadow: 0.45, shadowEvery: 3 },
  { dpr: 1, scale: 0.8, trees: 110, meadow: 0.25, shadowEvery: 4 },
]

/**
 * Picks a level from how long frames usually take. One long hitch, such as loading or switching apps, does not count:
 * only the median of a two-second stretch does, and detail comes back when there is room for it.
 */
export function governor(level: number, last = LEVELS.length - 1) {
  let times: number[] = [], sum = 0, warm = 0, slow = 0, since = 0, climbed = false, wait = 20
  return {
    get level() { return level },
    /** On a 120 Hz screen, drawing every second frame saves heat and still looks smooth. */
    halve: false,
    /** Takes a frame's length in seconds and returns true when the level changed. */
    frame(dt: number) {
      if (dt > 0.25) { times = []; sum = 0; return false }
      if (warm < 3) { warm += dt; return false }
      times.push(dt); sum += dt; since += dt
      if (sum < 2) return false
      const mid = times.sort((a, b) => a - b)[times.length >> 1]; times = []; sum = 0
      if (mid < 1 / 105) { this.halve = true; return false }
      slow = mid > 1 / 48 ? slow + 1 : 0
      if (slow >= 2 && level < last) { level++; wait = climbed && since < 15 ? 180 : wait; slow = 0; since = 0; climbed = false; return true }
      if (mid < 1 / 57 && level > 0 && since > wait) { level--; since = 0; climbed = true; return true }
      return false
    },
  }
}
