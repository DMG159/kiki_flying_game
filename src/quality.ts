/**
 * Detail settings, from full to light. `px` caps the short side of the picture, `scale` is the size of the scene under the brush pass.
 * `fx` turns on contact shadows, glow, light shafts and the fine brush. `mirror` is the size of the sea's reflection.
 * `trees` are the distances at which trees switch to simpler shapes, and `forest` the share of them that stands.
 */
export type Level = { px: number; scale: number; samples: number; fx: boolean; mirror: number; trees: [number, number]; forest: number; meadow: number; shadowEvery: number }
export const LEVELS: Level[] = [
  { px: 2160, scale: 1, samples: 4, fx: true, mirror: 0.7, trees: [230, 800], forest: 1, meadow: 1, shadowEvery: 1 },
  { px: 1440, scale: 1, samples: 4, fx: true, mirror: 0.5, trees: [130, 440], forest: 1, meadow: 0.7, shadowEvery: 1 },
  { px: 1080, scale: 1, samples: 2, fx: true, mirror: 0.35, trees: [60, 240], forest: 0.9, meadow: 0.45, shadowEvery: 2 },
  { px: 900, scale: 0.9, samples: 0, fx: true, mirror: 0, trees: [50, 230], forest: 0.7, meadow: 0.3, shadowEvery: 2 },
  { px: 720, scale: 0.8, samples: 0, fx: false, mirror: 0, trees: [0, 180], forest: 0.4, meadow: 0.12, shadowEvery: 3 },
  { px: 480, scale: 0.8, samples: 0, fx: false, mirror: 0, trees: [0, 110], forest: 0.25, meadow: 0.05, shadowEvery: 4 },
]

/**
 * Picks a level from how long frames usually take. One long hitch, such as loading or switching apps, does not count:
 * only the median of a two-second stretch does, and detail comes back when there is room for it.
 */
export function governor(level: number, saver: boolean, last = LEVELS.length - 1) {
  let times: number[] = [], sum = 0, warm = 0, slow = 0, since = 0, climbed = false, wait = 20
  return {
    get level() { return level },
    /** On a phone with a 120 Hz screen, drawing every second frame saves heat and still looks smooth. */
    halve: false,
    /** Takes a frame's length in seconds and returns true when the level changed. */
    frame(dt: number) {
      if (dt > 0.25) { times = []; sum = 0; return false }
      if (warm < 3) { warm += dt; return false }
      times.push(dt); sum += dt; since += dt
      if (sum < 2) return false
      const mid = times.sort((a, b) => a - b)[times.length >> 1]; times = []; sum = 0
      if (saver && mid < 1 / 105) { this.halve = true; return false }
      slow = mid > 1 / 48 ? slow + 1 : 0
      if (slow >= 2 && level < last) { level++; wait = climbed && since < 15 ? 180 : wait; slow = 0; since = 0; climbed = false; return true }
      if (mid < 1 / 57 && level > 0 && since > wait) { level--; since = 0; climbed = true; return true }
      return false
    },
  }
}
