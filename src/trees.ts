import { BufferGeometry, Color, InstancedMesh, Matrix4, Quaternion, Vector3, type Group, type Material } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder } from './builder'
import { fbm, noise } from './noise'
import { height, stamp, townWeight } from './terrain'

type Rand = () => number
/** A crown of leafy clusters over a dark core. `n` sets how many leaves each cluster has. */
const crown = (b: Builder, list: number[][], light: string, dark: string, n: number, size: number, core: number, rand: Rand) => {
  for (const [x, y, z, r] of list) { b.blob(x, y, z, r * 0.9, dark, '#1f4420', 0.85, core); b.leaves(x, y, z, r, light, dark, Math.round(r * n), rand, size) }
}
/** Needles hung in drooping tiers around a tall cone: dark where a tier starts, bright at the tips. */
const DEEP = new Color('#0f2c22')
const fir = (b: Builder, tall: number, wide: number, tiers: number, count: number, size: number, tone: string, rand: Rand) => {
  const tip = new Color(tone), c = new Color(), pow = 0.88
  b.tube(0, tall * 0.5, 0, wide * 0.12, 0, tall * 0.49, '#1c4a2f', 6)
  for (let i = 0; i < count; i++) {
    // More needles low down, where the tree is wide.
    const k = 1 - ((i + rand()) / count) ** 0.66, f = k * tiers, saw = 1 - (f - Math.floor(f)), a = i * 2.39996 + Math.floor(f) * 1.3, lobe = 0.86 + 0.2 * Math.sin(a * 5 + Math.floor(f) * 2.1)
    const R = (wide * (1 - k) ** pow + 0.04) * (0.55 + 0.5 * saw) * lobe, y = 1.5 + k * (tall - 2), X = Math.cos(a), Z = Math.sin(a), w = size * (0.6 + rand() * 0.5) * (1 - k * 0.62), out = w * 1.7, d = out * (0.55 + rand() * 0.4), t = (rand() - 0.5) * 0.7
    const dx = X * Math.cos(t) - Z * Math.sin(t), dz = Z * Math.cos(t) + X * Math.sin(t), up = 0.35 + rand() * 0.3, L = Math.hypot(1, up)
    c.copy(DEEP).lerp(tip, Math.min(1, 0.12 + saw * 0.75 + rand() * 0.25))
    b.leaf([[X * R - dz * w * 0.6, y + d * 0.4, Z * R + dx * w * 0.6], [X * R + dz * w * 0.6, y + d * 0.4, Z * R - dx * w * 0.6], [X * R + dx * out, y - d * 0.6, Z * R + dz * out]], [X / L, up / L, Z / L], c)
  }
}
const cones = (b: Builder, tall: number, wide: number, n: number, sides: number, tones: string[]) => { for (let i = 0; i < n; i++) { const k = i / n; b.tube(0, 1.4 + k * (tall - 1.4), 0, wide * (1 - k * 0.85), 0, (tall / n) * 1.55, tones[i % tones.length], sides) } }

const OAK = [[0, 6.5, 0, 2.5], [2.1, 5.5, 0.6, 1.9], [-1.9, 5.3, 1.1, 2], [0.2, 5.1, -2.1, 1.9], [0.5, 8.4, 0.3, 1.8], [-1.3, 7.5, -0.9, 1.5], [1.5, 7.2, 1.2, 1.4], [-0.6, 4.6, 2.3, 1.4], [1.9, 4.7, -1.4, 1.3]]
const LIME = [[0, 5.2, 0, 1.9], [0.7, 7, 0.4, 1.8], [-0.7, 7.2, -0.5, 1.7], [0.2, 9, 0.1, 1.5], [-0.8, 5, 0.9, 1.4], [0.9, 5, -0.9, 1.4]]
const BUSH = [[0, 0.7, 0, 1.1], [0.9, 0.5, 0.3, 0.8], [-0.8, 0.5, -0.3, 0.85]]

type Kind = { lods: (b: Builder, lod: number, rand: Rand) => void; top: number }
const trunk = (b: Builder, h: number, r: number, n: number) => b.tube(0, -1.5, 0, r, r * 0.6, h + 1.5, '#5d4636', n)
const KINDS: Record<string, Kind> = {
  oak: { top: 9, lods(b, l, rand) { trunk(b, 5, 0.5, l ? 5 : 9); if (l < 2) crown(b, l ? OAK.slice(0, 5) : OAK, '#93b04a', '#33622a', l ? 24 : 105, l ? 0.72 : 0.31, l ? 0 : 1, rand); else b.blob(0, 6.3, 0, 3.8, '#7f9f43', '#2b5522', 0.95) } },
  lime: { top: 10, lods(b, l, rand) { trunk(b, 5, 0.34, l ? 5 : 8); if (l < 2) crown(b, l ? LIME.slice(0, 4) : LIME, '#adbd50', '#467630', l ? 26 : 110, l ? 0.66 : 0.28, l ? 0 : 1, rand); else b.blob(0, 6.8, 0, 2.5, '#97aa46', '#3d6a26', 1.45) } },
  fir: { top: 14, lods(b, l, rand) { trunk(b, 5, 0.34, l ? 4 : 7); if (l < 2) { cones(b, 8.8, 1.3, 3, 6, ['#10301f', '#143826', '#19422b']); fir(b, 14.8, 2.5, l ? 8 : 13, l ? 200 : 1500, l ? 1 : 0.36, '#4f8a50', rand) } else cones(b, 13.6, 2.7, 3, 6, ['#1b4530', '#255638', '#33683f']) } },
  pine: { top: 11, lods(b, l, rand) { trunk(b, 4, 0.36, l ? 4 : 7); if (l < 2) { cones(b, 6.4, 1.6, 3, 6, ['#15361f', '#1a4027', '#204a2d']); fir(b, 11.4, 3.1, l ? 6 : 9, l ? 180 : 1400, l ? 1.1 : 0.4, '#6b9c4c', rand) } else cones(b, 10.2, 3.3, 3, 6, ['#244f35', '#2f613d', '#407348']) } },
  cypress: { top: 10, lods(b, l, rand) { b.tube(0, -1, 0, 0.3, 0.3, 2, '#5a4334', 5); b.blob(0, 6, 0, 1.35, l ? '#4d7a3c' : '#2f5c31', '#17402a', 3.7, l > 1 ? 0 : 1); if (l < 2) for (let i = 0; i < (l ? 70 : 230); i++) { const k = rand(), a = i * 2.4, r = 1.42 * Math.sin(Math.min(1, k * 1.15 + 0.06) * 2.9) ** 0.7, y = 1.2 + k * 9.8, c = Math.cos(a), s = Math.sin(a), z = l ? 0.5 : 0.3; b.tri([c * r - s * z, y - 0.5, s * r + c * z], [c * r + s * z, y - 0.5, s * r - c * z], [c * r * 1.06, y + 0.9, s * r * 1.06], ['#3a6a36', '#4d7f3d', '#5f9046'][i % 3]) } } },
  bush: { top: 1.6, lods(b, l, rand) { if (l < 2) crown(b, BUSH, '#9fb545', '#2c5522', l ? 26 : 70, l ? 0.36 : 0.22, 0, rand); else b.blob(0, 0.6, 0, 1.3, '#83a03c', '#2b5021', 0.75, 0) } },
  rock: { top: 1.4, lods(b, l) { b.blob(0, 0.4, 0, 1.5, '#a5988a', '#5b524d', 0.7, l > 1 ? 0 : 1, 0.3); if (l < 2) { b.blob(1.3, 0.1, 0.5, 0.8, '#9c9083', '#564e4a', 0.75, 1, 0.3); b.blob(-0.9, 0, 1.1, 0.55, '#a89b8b', '#5b524d', 0.8, 1, 0.3) } } },
}

/** Plants the woods. Trees stand in groves: one out of sight is skipped, and distant ones use simpler shapes. */
export function plantTrees(root: Group, leaf: Material, rand: Rand, free: (x: number, z: number, r: number) => boolean) {
  const spots: Record<string, Matrix4[]> = Object.fromEntries(Object.keys(KINDS).map((k) => [k, []])), up = new Vector3(0, 1, 0), used = new Set<number>()
  let big = 0
  for (let i = 0; i < 90000 && big < 14000; i++) {
    const x = (rand() - 0.5) * 1700, z = (rand() - 0.5) * 1700, id = Math.floor((x + 900) / 3.4) * 1000 + Math.floor((z + 900) / 3.4)
    if (used.has(id)) continue
    const y = height(x, z); if (y < 4 || y > 165) continue
    const t = townWeight(x, z), wood = fbm(x * 0.008 + 30, z * 0.008 + 30, 3), slope = Math.abs(height(x + 4, z) - y) + Math.abs(height(x, z + 4) - y), woods = wood > 0.5
    let kind = ''
    if (t > 0.1) { if (rand() < 0.3) kind = rand() < 0.35 ? 'cypress' : rand() < 0.4 ? 'lime' : rand() < 0.6 ? 'oak' : 'bush' }
    else if (slope > 6.2 || y > 145) { if (slope < 11 && rand() < 0.06) kind = 'rock' }
    else if (woods ? rand() < 0.86 : rand() < 0.035) {
      const high = noise(x * 0.004 + 9, z * 0.004) * 55 + y
      kind = woods && rand() < 0.12 ? 'bush' : high > 68 ? (rand() < 0.75 ? 'fir' : 'pine') : high > 58 && rand() < 0.4 ? 'pine' : rand() < 0.05 ? 'cypress' : rand() < 0.3 ? 'lime' : 'oak'
    } else if (rand() < 0.05) kind = rand() < 0.8 ? 'bush' : 'rock'
    if (!kind || !free(x, z, kind === 'bush' || kind === 'rock' ? 0.6 : 1.5)) continue
    used.add(id); if (kind !== 'bush' && kind !== 'rock') big++
    const s = (t > 0.1 ? 0.6 : 0.85) + rand() * (kind === 'rock' ? 1.6 : 0.65)
    spots[kind].push(new Matrix4().compose(new Vector3(x, y - (kind === 'rock' ? 0.3 : 0), z), new Quaternion().setFromAxisAngle(up, rand() * 6.3), new Vector3(s, s * (0.88 + rand() * 0.34), s)))
    stamp(x, z, 1.5, y + KINDS[kind].top * s)
  }
  const tint = new Color(), groves: { lods: InstancedMesh[]; n: number; x: number; z: number; r: number; small: boolean; now: number }[] = []
  for (const [name, list] of Object.entries(spots)) {
    const shapes: BufferGeometry[] = [0, 1, 2].map((l) => { const b = new Builder(); KINDS[name].lods(b, l, rand); return mergeVertices(b.build()) })
    const cells = new Map<string, Matrix4[]>()
    for (const m of list) { const id = Math.floor(m.elements[12] / 120) + ',' + Math.floor(m.elements[14] / 120), c = cells.get(id); if (c) c.push(m); else cells.set(id, [m]) }
    for (const cell of cells.values()) {
      const lods = shapes.map((g) => new InstancedMesh(g, leaf, cell.length))
      cell.forEach((mat, i) => { lods[0].setMatrixAt(i, mat); const v = 0.78 + rand() * 0.46; lods[0].setColorAt(i, tint.setRGB(v * (0.84 + rand() * 0.28), v, v * 0.95)) })
      for (const [l, m] of lods.entries()) { m.instanceMatrix = lods[0].instanceMatrix; m.instanceColor = lods[0].instanceColor; m.receiveShadow = true; m.castShadow = l < 2; m.computeBoundingSphere(); m.matrixAutoUpdate = false; root.add(m) }
      lods[2].userData.still = true
      const s = lods[0].boundingSphere!; groves.push({ lods, n: cell.length, x: s.center.x, z: s.center.z, r: s.radius, small: name === 'bush' || name === 'rock', now: 2 })
    }
  }
  const show = (simple: boolean) => { for (const g of groves) g.lods.forEach((m, l) => { m.visible = l === (simple ? 2 : g.now) }) }
  const update = (x: number, z: number, at: [number, number], forest: number) => {
    for (const g of groves) {
      const k = g.small ? 0.55 : 1, d = Math.hypot(g.x - x, g.z - z) - g.r
      g.now = at[0] && d < at[0] * k + (g.now === 0 ? 15 : 0) ? 0 : d < at[1] * k + (g.now < 2 ? 20 : 0) ? 1 : 2
      for (const m of g.lods) m.count = Math.ceil(g.n * forest)
    }
    show(false)
  }
  /** `simple(true)` shows the light shapes everywhere, which is enough for reflections. */
  return { update, simple: show }
}
