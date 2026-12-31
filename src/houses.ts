import { height, stamp } from './terrain'
import type { Builder } from './builder'

const WALLS = ['#f6ead2', '#f0d9b0', '#eec79b', '#e9b79c', '#f7f1e4', '#dfe0cf', '#cfdadd', '#e8cf8f', '#d99f80', '#c9d3b8', '#e3b7a8']
const TILE = ['#b85a41', '#a44f3b', '#c27050', '#96493a', '#b8704f', '#c98a4e']
const SLATE = ['#5d7480', '#6b6f86', '#4f6a6e', '#7a7282']
const SHUTTERS = ['#3f7a78', '#4a6d95', '#7d8f4c', '#8e4b3a', '#d8c9a6', '#39576b']
const PANE = '#40627e', DARK = '#2f4a64', BEAM = '#5b4030'

export type Style = 'gable' | 'stepped' | 'timber' | 'mansard' | 'turret' | 'hip' | 'terrace' | 'cottage' | 'barn'
type Plot = { x: number; z: number; yaw: number; w: number; d: number; floors: number; base: number; wall: string; roof: string }

/**
 * Every building on the island. Each style is its own shape, drawn facing +z into shared builders,
 * so more styles add no draw calls. A style returns the height of its solid top.
 */
export function houseBuilder(walls: Builder, roofs: Builder, panes: Builder, rand: () => number, taken: [number, number, number][]) {
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
  /** A narrow stone shelf on one face of a house: a sill or a lintel. */
  const ledge = (side: number, u: number, o: number, y: number, len: number, h: number, out: number, color: string) => {
    if (Math.abs(side) === 1) walls.box(side * u, y, side * (o + out / 2 - 0.05), len, h, out, color)
    else walls.box((side / 2) * (o + out / 2 - 0.05), y, u, out, h, len, color)
  }
  const windows = (w: number, d: number, floors: number, sh: string | null, shop: boolean, y0 = 0, from = 0) => {
    for (const [side, len, off] of [[1, w, d / 2], [-1, w, d / 2], [2, d, w / 2], [-2, d, w / 2]] as const) {
      const n = Math.max(1, Math.floor(len / 3))
      for (let f = from; f < floors; f++) for (let i = 0; i < n; i++) {
        if (rand() < 0.08) continue
        const u = ((i + 0.5) / n - 0.5) * len * 0.92, y = y0 + f * 3.1 + 1.1, o = off + 0.07
        // Maps wall coordinates to the front, back, right and left faces.
        const q = (b: Builder, a: number, c: number, y0: number, y1: number, e: number, color: string) => {
          const p = (s: number, yy: number) => side === 1 ? [s, yy, o + e] : side === -1 ? [-s, yy, -o - e] : side === 2 ? [o + e, yy, -s] : [-o - e, yy, s]
          b.quad(p(a, y0), p(c, y0), p(c, y1), p(a, y1), color)
        }
        if (f === 0 && side === 1 && shop) { q(panes, u - 1.05, u + 1.05, 0.5, 2.5, 0.05, '#3d6482'); continue }
        q(walls, u - 0.68, u + 0.68, y - 0.14, y + 1.74, 0, '#fbf5e6')
        q(panes, u - 0.5, u + 0.5, y, y + 1.6, 0.06, rand() < 0.6 ? '#40627e' : '#2f4a64')
        q(walls, u - 0.03, u + 0.03, y, y + 1.6, 0.09, '#fbf5e6'); for (const h of [0.55, 1.08]) q(walls, u - 0.5, u + 0.5, y + h - 0.025, y + h + 0.025, 0.09, '#fbf5e6')
        ledge(side, u, o, y - 0.26, 1.62, 0.13, 0.3, '#e9dcc0'); ledge(side, u, o, y + 1.74, 1.5, 0.14, 0.2, '#e9dcc0')
        if (sh) { q(walls, u - 1.14, u - 0.6, y - 0.05, y + 1.65, 0.1, sh); q(walls, u + 0.6, u + 1.14, y - 0.05, y + 1.65, 0.1, sh) }
        if (f > 0 && rand() < 0.22) q(walls, u - 0.7, u + 0.7, y - 0.5, y - 0.08, 0.3, pick(['#d8503f', '#e58aa0', '#7da04a']))
      }
    }
  }
  const gable = ({ w, d, floors, wall, roof }: Plot) => {
    const H = floors * 3.1 + 0.5
    const rise = d * (0.36 + rand() * 0.16), hw = w / 2, e = 0.55, hd = d / 2 + e
    walls.box(0, -7, 0, w, H + 7, d, wall)
    walls.box(0, -7, 0, w + 0.3, 7.6, d + 0.3, '#b9a88c')
    walls.tri([hw, H, d / 2], [hw, H, -d / 2], [hw, H + rise, 0], wall)
    walls.tri([-hw, H, -d / 2], [-hw, H, d / 2], [-hw, H + rise, 0], wall)
    const W = hw + 0.45, lo = H - (e * rise) / (d / 2), top = H + rise + 0.12
    roofs.quad([-W, lo, hd], [W, lo, hd], [W, top, 0], [-W, top, 0], roof)
    roofs.quad([W, lo, -hd], [-W, lo, -hd], [-W, top, 0], [W, top, 0], roof)
    roofs.quad([W, lo - 0.25, hd], [-W, lo - 0.25, hd], [-W, lo - 0.25, -hd], [W, lo - 0.25, -hd], '#7d5140')
    roofs.quad([-W, lo - 0.25, hd], [W, lo - 0.25, hd], [W, lo, hd], [-W, lo, hd], '#e7d4b4')
    roofs.quad([W, lo - 0.25, -hd], [-W, lo - 0.25, -hd], [-W, lo, -hd], [W, lo, -hd], '#e7d4b4')
    const cx = (rand() - 0.5) * w * 0.6
    walls.box(cx, H + rise * 0.4, -d * 0.2, 0.9, rise * 0.6 + 1.5, 0.9, '#c79a7a'); roofs.box(cx, H + rise + 1.5, -d * 0.2, 1.2, 0.3, 1.2, '#a8432f')
    const shop = rand() < 0.35, sh = pick(SHUTTERS)
    windows(w, d, floors, sh, shop)
    if (shop) { const a = pick(['#d7543f', '#3f7f86', '#e0a63c', '#f3ead6']); for (let i = 0; i < 6; i++) { const u = (i / 6 - 0.5) * w * 0.9, v = u + (w * 0.9) / 6; roofs.quad([u, 2.7, d / 2 + 1.7], [v, 2.7, d / 2 + 1.7], [v, 3.4, d / 2 + 0.1], [u, 3.4, d / 2 + 0.1], i % 2 ? '#f8f0de' : a) } }
    else walls.quad([-0.6, 0, d / 2 + 0.2], [0.6, 0, d / 2 + 0.2], [0.6, 2.3, d / 2 + 0.2], [-0.6, 2.3, d / 2 + 0.2], sh)
    // Dormers, balconies, climbing green and roof pots, so that no two houses match.
    const slopeY = (z0: number) => H + rise * (1 - z0 / (d / 2))
    if (rand() < 0.55) for (const u of w > 10 ? [-w * 0.24, w * 0.24] : [0]) {
      const zf = d * 0.36, y0 = slopeY(zf) - 0.1
      walls.box(u, y0 - 0.6, zf - 1.1, 1.7, 2.1, 2.2, wall); panes.quad([u - 0.45, y0, zf + 0.06], [u + 0.45, y0, zf + 0.06], [u + 0.45, y0 + 1.2, zf + 0.06], [u - 0.45, y0 + 1.2, zf + 0.06], '#40627e')
      for (const s of [-1, 1]) roofs.quad([u, y0 + 2.4, zf + 0.35], [u + s * 1.2, y0 + 1.35, zf + 0.35], [u + s * 1.2, y0 + 1.35, zf - 2.3], [u, y0 + 2.4, zf - 2.3], roof)
      walls.tri([u - 0.85, y0 + 1.5, zf], [u + 0.85, y0 + 1.5, zf], [u, y0 + 2.3, zf], wall)
    }
    if (floors > 1 && rand() < 0.5) { const f = 1 + Math.floor(rand() * (floors - 1)), u = (rand() - 0.5) * w * 0.4, by = f * 3.1 + 0.6; walls.box(u, by, d / 2 + 0.55, 3.4, 0.16, 1.1, '#d8c6a2'); for (let k = -3; k <= 3; k++) walls.box(u + k * 0.55, by + 0.16, d / 2 + 1.05, 0.07, 0.9, 0.07, '#3f4d50'); walls.box(u, by + 1.02, d / 2 + 1.05, 3.4, 0.08, 0.1, '#3f4d50'); for (const k of [-1.1, 0, 1.1]) walls.blob(u + k, by + 0.6, d / 2 + 0.85, 0.42, pick(['#e0604c', '#8fae4a', '#e79ab0']), '#4d7434') }
    if (rand() < 0.32) { const s = rand() < 0.5 ? -1 : 1; for (let k = 0; k < 11; k++) { const v = rand() ** 1.6 * H * 0.85; walls.blob(s * (w / 2 - 0.4 - rand() * (1 - v / H) * w * 0.45), v, d / 2 + 0.12, 0.55 + rand() * 0.5, '#7f9f3f', '#3a632b', 0.9) } }
    if (rand() < 0.4) { const ww = w * 0.45, wx = (rand() < 0.5 ? -1 : 1) * w * 0.26, wh = H * (0.45 + rand() * 0.25), z0 = d / 2 + 1.6; walls.box(wx, -7, z0 - 0.8, ww, wh + 7, 3.4, pick(WALLS)); roofs.quad([wx - ww / 2 - 0.3, wh - 0.1, z0 + 1.3], [wx + ww / 2 + 0.3, wh - 0.1, z0 + 1.3], [wx + ww / 2 + 0.3, wh + 1.5, d / 2], [wx - ww / 2 - 0.3, wh + 1.5, d / 2], roof); panes.quad([wx - 0.6, 0.8, z0 + 0.96], [wx + 0.6, 0.8, z0 + 0.96], [wx + 0.6, 2.4, z0 + 0.96], [wx - 0.6, 2.4, z0 + 0.96], '#40627e') }
    return H + rise * 0.75
  }

  const body = (w: number, d: number, H: number, wall: string) => { walls.box(0, -7, 0, w, H + 7, d, wall); walls.box(0, -7, 0, w + 0.3, 7.6, d + 0.3, '#b9a88c') }
  const door = (d: number, color: string, u = 0) => { walls.quad([u - 0.85, 0, d / 2 + 0.12], [u + 0.85, 0, d / 2 + 0.12], [u + 0.85, 2.65, d / 2 + 0.12], [u - 0.85, 2.65, d / 2 + 0.12], '#efe3c8'); walls.quad([u - 0.6, 0, d / 2 + 0.2], [u + 0.6, 0, d / 2 + 0.2], [u + 0.6, 2.35, d / 2 + 0.2], [u - 0.6, 2.35, d / 2 + 0.2], color) }
  const chimney = (u: number, y: number, v: number, h: number) => { walls.box(u, y, v, 0.95, h, 0.95, '#c79a7a'); roofs.box(u, y + h, v, 1.25, 0.3, 1.25, '#8d5140') }
  /** Roof whose ridge runs front to back, so that the gable faces the street. */
  const frontRoof = (w: number, d: number, H: number, rise: number, over: number, color: string) => {
    const hw = w / 2 + 0.5, lo = H - (0.5 * rise) / (w / 2), D = d / 2 + over, top = H + rise + 0.12
    for (const s of [-1, 1]) { roofs.quad([s * hw, lo, D], [s * hw, lo, -D], [0, top, -D], [0, top, D], color); roofs.quad([s * hw, lo - 0.28, D], [s * hw, lo, D], [0, top, D], [0, top - 0.3, D], '#e7d4b4'); roofs.quad([s * hw, lo - 0.28, D], [s * hw, lo - 0.28, -D], [s * hw, lo, -D], [s * hw, lo, D], '#7d5140') }
  }
  const gableEnds = (w: number, d: number, H: number, rise: number, wall: string) => { walls.tri([-w / 2, H, d / 2], [w / 2, H, d / 2], [0, H + rise, d / 2], wall); walls.tri([w / 2, H, -d / 2], [-w / 2, H, -d / 2], [0, H + rise, -d / 2], wall) }
  const pane = (u: number, y: number, z: number, w: number, h: number) => { walls.quad([u - w / 2 - 0.15, y - 0.15, z], [u + w / 2 + 0.15, y - 0.15, z], [u + w / 2 + 0.15, y + h + 0.15, z], [u - w / 2 - 0.15, y + h + 0.15, z], '#fbf5e6'); panes.quad([u - w / 2, y, z + 0.06], [u + w / 2, y, z + 0.06], [u + w / 2, y + h, z + 0.06], [u - w / 2, y + h, z + 0.06], rand() < 0.6 ? PANE : DARK); walls.box(u, y, z + 0.06, 0.06, h, 0.07, '#fbf5e6'); walls.box(u, y + h * 0.58, z + 0.06, w, 0.06, 0.07, '#fbf5e6'); walls.box(u, y - 0.26, z + 0.1, w + 0.5, 0.14, 0.32, '#e9dcc0') }
  const hipRoof = (w: number, d: number, H: number, rise: number, over: number, color: string) => {
    const a = w / 2 + over, b = d / 2 + over, r = Math.max(0.3, a - b), t = H + rise, y = H - 0.1
    roofs.quad([-a, y, b], [a, y, b], [r, t, 0], [-r, t, 0], color); roofs.quad([a, y, -b], [-a, y, -b], [-r, t, 0], [r, t, 0], color)
    roofs.tri([a, y, b], [a, y, -b], [r, t, 0], color); roofs.tri([-a, y, -b], [-a, y, b], [-r, t, 0], color); walls.box(0, y - 0.25, 0, a * 2, 0.25, b * 2, '#e7d4b4')
  }

  const styles: Record<Style, (p: Plot) => number> = {
    gable,
    // Tall and narrow, with a staircase gable toward the street.
    stepped({ w, d, floors, wall }) {
      const H = floors * 3.1 + 0.4, rise = w * 0.62, n = 5, trim = pick(['#fbf5e6', '#efe3c8', '#d9c6a0'])
      body(w, d, H, wall); gableEnds(w, d, H, rise, wall); frontRoof(w, d - 1, H, rise * 0.92, 0, pick([...TILE, ...SLATE]))
      for (let k = 0; k < n; k++) { const sw = w * (1 - k / n) + 0.3, y = H + (k * (rise + 0.8)) / n, h = (rise + 0.8) / n; for (const s of [1, -1]) { walls.box(0, y, (s * d) / 2, sw, h, 0.55, wall); walls.box(0, y + h - 0.02, (s * d) / 2, sw + 0.2, 0.2, 0.75, trim) } }
      for (let f = 1; f < floors; f++) walls.box(0, f * 3.1 + 0.35, 0, w + 0.25, 0.2, d + 0.25, trim)
      windows(w, d, floors, null, true); pane(0, H + 0.7, d / 2 + 0.33, 0.9, 1.3); chimney(w * 0.2, H + rise * 0.3, -d * 0.2, rise * 0.7 + 1); return H + rise
    },
    // Half-timbered: each floor leans out over the one below, under a steep roof.
    timber({ w, d, floors }) {
      const cream = pick(['#f7eed8', '#f3e2bd', '#eed9c4', '#e9dfc9']), n = Math.max(2, floors), top = (n - 1) * 0.32, W = w + top * 2, D = d + top * 2, H = n * 3.1 + 0.3, rise = W * 0.78
      body(w, d, 3.1, '#cdbb9b'); door(d, '#4c6a52'); windows(w, d, 1, '#6d4a36', false)
      for (let f = 1; f < n; f++) {
        const fw = w + f * 0.64, fd = d + f * 0.64, y = f * 3.1
        walls.box(0, y, 0, fw, 3.1 + (f === n - 1 ? 0.3 : 0), fd, cream); walls.box(0, y - 0.12, 0, fw + 0.18, 0.34, fd + 0.18, BEAM)
        const m = Math.round(fw / 1.7)
        for (const s of [1, -1]) for (let i = 0; i <= m; i++) { const u = (i / m - 0.5) * (fw - 0.1); walls.box(u, y, (s * fd) / 2, 0.2, 3.2, 0.14, BEAM); if (i < m && (i === 0 || i === m - 1)) { const v = u + (fw - 0.1) / m, z = s * (fd / 2 + 0.08), a = i ? v : u, b = i ? u : v; walls.quad([a, y + 0.2, z], [a + 0.24, y + 0.2, z], [b + 0.12, y + 3, z], [b - 0.12, y + 3, z], BEAM) } }
        for (const s of [1, -1]) for (const v of [-0.5, 0, 0.5]) walls.box((s * fw) / 2, y, v * (fd - 0.1), 0.14, 3.2, 0.2, BEAM)
        for (let i = 1; i < m - 1; i++) pane((i / m - 0.5) * (fw - 0.1) + fw / m / 2, y + 0.95, fd / 2 + 0.09, 0.85, 1.35)
      }
      gableEnds(W, D, H, rise, cream); for (const s of [1, -1]) { walls.box(0, H, (s * D) / 2, 0.22, rise * 0.92, 0.14, BEAM); walls.box(0, H + rise * 0.4, (s * D) / 2, W * 0.58, 0.22, 0.14, BEAM); walls.box(0, H - 0.1, (s * D) / 2, W, 0.26, 0.16, BEAM) }
      pane(-W * 0.12, H + rise * 0.1, D / 2 + 0.1, 0.8, 1.1); pane(W * 0.12, H + rise * 0.1, D / 2 + 0.1, 0.8, 1.1)
      frontRoof(W, D, H, rise, 0.7, pick(['#8a5a43', '#7c5346', '#9c6a48', '#6f6259'])); chimney(-W * 0.24, H + rise * 0.3, -D * 0.15, rise * 0.7 + 0.8); return H + rise * 0.8
    },
    // Grand, with a steep slate roof full of windows.
    mansard({ w, d, floors, wall }) {
      const H = floors * 3.1 + 0.5, roof = pick(SLATE), a = w / 2 + 0.35, b = d / 2 + 0.35, i = 1.25, h = 3.3
      body(w, d, H, wall); walls.box(0, H - 0.15, 0, w + 0.9, 0.45, d + 0.9, '#fbf5e6'); walls.box(0, 3.35, 0, w + 0.3, 0.25, d + 0.3, '#fbf5e6')
      const c = (s: number, t: number, k: number) => [s * (a - k * i), H + 0.3 + k * h, t * (b - k * i)]
      for (const [p, q] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) roofs.quad(c(p[0], p[1], 0), c(q[0], q[1], 0), c(q[0], q[1], 1), c(p[0], p[1], 1), roof)
      walls.box(0, H + h + 0.25, 0, (a - i) * 2 + 0.3, 0.2, (b - i) * 2 + 0.3, '#fbf5e6'); hipRoof((a - i) * 2, (b - i) * 2, H + h + 0.5, 1.3, 0, roof)
      const n = Math.max(2, Math.round(w / 3.4)); for (let k = 0; k < n; k++) { const u = ((k + 0.5) / n - 0.5) * w * 0.9; for (const s of [1, -1]) { walls.box(u, H + 0.6, s * (b - 0.75), 1.4, 2.1, 1.3, '#fbf5e6'); roofs.box(u, H + 2.7, s * (b - 0.75), 1.75, 0.25, 1.7, roof) } panes.quad([u - 0.45, H + 0.95, b - 0.03], [u + 0.45, H + 0.95, b - 0.03], [u + 0.45, H + 2.4, b - 0.03], [u - 0.45, H + 2.4, b - 0.03], PANE) }
      windows(w, d, floors, null, true); for (const s of [-1, 1]) chimney(s * w * 0.38, H + 2, 0, 4.2); return H + h + 1
    },
    // A round corner tower under a witch-hat roof.
    turret(p) {
      const { w, d, floors, wall } = p, top = gable(p), H = floors * 3.1 + 3.2, u = w / 2 - 0.4, v = d / 2 - 0.2, r = 2.3, c = pick([...SLATE, '#5f8f7d', '#7a5a86'])
      walls.tube(u, -7, v, r, r, H + 7, wall, 14); walls.tube(u, H - 0.4, v, r + 0.3, r + 0.3, 0.5, '#fbf5e6', 14); roofs.tube(u, H + 0.1, v, r + 0.65, 0, r * 2.7, c, 14); walls.box(u, H + r * 2.6, v, 0.14, 1.5, 0.14, '#e8b84a')
      for (let f = 0; f <= floors; f++) pane(u, f * 3.1 + 1.2, v + r + 0.03, 0.9, 1.5)
      return top
    },
    // A square villa with a low, wide roof.
    hip({ w, d, floors, wall }) {
      const H = floors * 3.1 + 0.5; body(w, d, H, wall); hipRoof(w, d, H, Math.min(w, d) * 0.3, 0.95, pick(TILE)); windows(w, d, floors, pick(SHUTTERS), false); door(d, pick(SHUTTERS)); chimney(w * 0.25, H, 0, d * 0.3 + 1.2)
      for (const s of [-1, 1]) walls.box(s * 1.5, 0, d / 2 + 1.5, 0.28, 2.9, 0.28, '#fbf5e6'); hipRoofPorch(d); return H + 2
    },
    // Whitewashed, with a garden, washing and a parasol on its flat roof.
    terrace({ w, d, floors }) {
      const wall = pick(['#fbf6ea', '#f6efe0', '#f3e4cf', '#e8eef0']), H = floors * 3.1 + 0.4; body(w, d, H, wall)
      for (const s of [-1, 1]) { walls.box(0, H, s * (d / 2 - 0.15), w, 0.95, 0.3, wall); walls.box(s * (w / 2 - 0.15), H, 0, 0.3, 0.95, d, wall) }
      roofs.box(0, H - 0.05, 0, w - 0.6, 0.1, d - 0.6, '#c98f66'); walls.box(-w * 0.27, H, -d * 0.2, w * 0.38, 2.7, d * 0.45, wall); roofs.box(-w * 0.27, H + 2.7, -d * 0.2, w * 0.43, 0.25, d * 0.5, pick(TILE))
      const c = pick(['#d7543f', '#e0a63c', '#3f7f86', '#c66b86']); walls.box(w * 0.24, H, d * 0.18, 0.12, 2.5, 0.12, '#efe3c8'); roofs.tube(w * 0.24, H + 2, d * 0.18, 1.6, 0, 0.8, c, 10)
      for (let k = 0; k < 4; k++) roofs.quad([w * 0.02 + k * 0.95, H + 1.2, -d * 0.3], [w * 0.02 + k * 0.95 + 0.7, H + 1.2, -d * 0.3], [w * 0.02 + k * 0.95 + 0.7, H + 2.2, -d * 0.3], [w * 0.02 + k * 0.95, H + 2.2, -d * 0.3], pick(['#fdf6e6', '#d9604f', '#6fa3b8', '#edc26a']))
      for (let k = 0; k < 4; k++) walls.blob((rand() - 0.5) * w * 0.8, H + 0.9, d * 0.38, 0.55, pick(['#8fae4a', '#e0604c', '#b9c657']), '#3f6b2f'); windows(w, d, floors, pick(['#3f7fa0', '#4a6d95', '#3f7a78']), false); door(d, '#3f7fa0'); return H + 2
    },
    // Low stone walls under a thick, rounded thatch.
    cottage({ w, d }) {
      const wall = pick(['#e9dfc9', '#f6ead2', '#d8cbb0']), H = 2.9; body(w, d, H, wall); windows(w, d, 1, pick(SHUTTERS), false); door(d, pick(SHUTTERS))
      const straw = pick(['#c9a65a', '#b8944f', '#a98a55']), a = w / 2 + 0.7, prof = [[d / 2 + 1, H - 0.55], [d / 2 + 0.85, H + 0.5], [d * 0.3, H + 2.6], [0, H + 3.5]]
      for (let k = 0; k < 3; k++) { const [z0, y0] = prof[k], [z1, y1] = prof[k + 1], i0 = k === 2 ? 0.7 : 0, i1 = k ? (k === 2 ? 1.3 : 0.7) : 0; for (const s of [1, -1]) { roofs.quad([-a + i0, y0, s * z0], [a - i0, y0, s * z0], [a - i1, y1, s * z1], [-a + i1, y1, s * z1], straw); roofs.quad([s * (a - i0), y0, z0], [s * (a - i0), y0, -z0], [s * (a - i1), y1, -z1], [s * (a - i1), y1, z1], straw) } }
      roofs.box(0, H + 3.3, 0, w - 1, 0.5, 0.9, '#8d7040'); walls.box(w * 0.36, 0, 0, 1.3, H + 4.8, 1.3, '#a99a82'); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) walls.blob(s * (1.6 + k * 0.9), 0.5, d / 2 + 0.9, 0.55, pick(['#e0604c', '#8fae4a', '#b58ad0', '#f0d06a']), '#3f6b2f'); return H + 2.6
    },
    // Barn with a bent roof, big doors and a grain silo.
    barn({ w, d }) {
      const W = w + 1, D = d + 5, H = 4.4, wall = pick(['#8c4f43', '#6e7f78', '#a9764e']), roof = pick(['#6b6f76', '#7c5346', '#5d7480']), trim = '#f3e9d2'; body(W, D, H, wall)
      const k = W / 2 + 0.45, m = W * 0.33, y1 = H + 2.6, y2 = H + 4
      for (const s of [-1, 1]) { roofs.quad([s * k, H - 0.3, D / 2 + 0.5], [s * k, H - 0.3, -D / 2 - 0.5], [s * m, y1, -D / 2 - 0.5], [s * m, y1, D / 2 + 0.5], roof); roofs.quad([s * m, y1, D / 2 + 0.5], [s * m, y1, -D / 2 - 0.5], [0, y2, -D / 2 - 0.5], [0, y2, D / 2 + 0.5], roof); const z = (s * D) / 2; walls.quad([-W / 2, H, z], [W / 2, H, z], [m, y1 - 0.1, z], [-m, y1 - 0.1, z], wall); walls.tri([-m, y1 - 0.1, z], [m, y1 - 0.1, z], [0, y2 - 0.1, z], wall) }
      const z = D / 2 + 0.08; walls.quad([-1.9, 0, z], [1.9, 0, z], [1.9, 3.6, z], [-1.9, 3.6, z], trim); walls.quad([-1.65, 0, z + 0.05], [1.65, 0, z + 0.05], [1.65, 3.35, z + 0.05], [-1.65, 3.35, z + 0.05], wall)
      for (const s of [-1, 1]) walls.quad([s * 1.65 - 0.15, 0, z + 0.1], [s * 1.65 + 0.15, 0, z + 0.1], [-s * 1.65 + 0.15, 3.35, z + 0.1], [-s * 1.65 - 0.15, 3.35, z + 0.1], trim); pane(0, H + 1, D / 2 + 0.05, 1.1, 1.1)
      walls.tube(W / 2 + 2.6, -4, -D * 0.2, 1.9, 1.9, 12.5, '#d9d3c2', 14); roofs.tube(W / 2 + 2.6, 8.5, -D * 0.2, 2.05, 1.2, 1, roof, 14); roofs.tube(W / 2 + 2.6, 9.5, -D * 0.2, 1.2, 0, 0.5, roof, 14); return y1
    },
  }
  function hipRoofPorch(d: number) { roofs.quad([-2, 2.9, d / 2 + 1.9], [2, 2.9, d / 2 + 1.9], [2, 3.5, d / 2], [-2, 3.5, d / 2], pick(TILE)) }

  return (style: Style, x: number, z: number, yaw: number, w: number, d: number, floors: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const base = Math.max(height(x, z), Math.min(height(x + w / 3, z), height(x - w / 3, z), height(x, z + d / 3), height(x, z - d / 3))) + 0.15
    for (const b of [walls, roofs, panes]) b.at(x, base, z, yaw)
    const top = base + styles[style]({ x, z, yaw, w, d, floors, base, wall: pick(WALLS), roof: pick(rand() < 0.75 ? TILE : SLATE) })
    // Round stamps along the longer side fill the footprint.
    const r = Math.min(w, d) / 2, wide = w > d
    for (const u of [-1, 0, 1]) { const k = u * (Math.max(w, d) / 2 - r); stamp(x + (wide ? c : s) * k, z + (wide ? -s : c) * k, r, top) }
    taken.push([x, z, Math.max(w, d) * 0.62])
  }
}
