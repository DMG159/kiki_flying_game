import { Box3, BufferGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, PlaneGeometry, RedFormat, Sphere, Vector3 } from 'three'
import { fbm, mix, smooth } from './noise'

/** The land spans -HALF..HALF on x and z. The sea is at y = 0, and north is -z. */
export const HALF = 1000
/** The town curls around this bay in rings, like the seats of a theatre. */
export const BAY = { x: 0, z: 400, r: 232 }
export const LIGHTHOUSE = { x: 292, z: 530 }

const bump = (x: number, z: number, cx: number, cz: number, rx: number, rz = rx) =>
  Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2)

/** 1 inside the town, fading to 0 in the countryside. */
export function townWeight(x: number, z: number) {
  const dx = x - BAY.x, dz = z - BAY.z
  const rho = Math.hypot(dx, dz), th = Math.abs(Math.atan2(dx, -dz))
  return (1 - smooth(470, 600, rho)) * (1 - smooth(1.4, 1.75, th))
}

/** The old stone viaduct, on the railway's south side. */
export const VIADUCT = { x0: -330, x1: 40, z: -178, y: 74 }

/** Set by the railway, which cuts and fills the land along its track. */
let bed: ((x: number, z: number, h: number) => number) | null = null
export const setBed = (f: typeof bed) => { bed = f }
export function height(x: number, z: number) { const h = wild(x, z); return bed ? bed(x, z, h) : h }

/** The land before the railway came. */
export function wild(x: number, z: number) {
  const r = Math.hypot(x, z), ang = Math.atan2(z, x)
  const R = 650 + 150 * (fbm(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5) - 0.5) + 60 * (fbm(x * 0.012, z * 0.012, 2) - 0.5)
  // The north and west coasts break off in high cliffs; the rest slopes to beaches.
  const cliff = smooth(-0.1, 0.35, Math.cos(ang + 2.25) + 0.35 * (fbm(Math.cos(ang) * 3, Math.sin(ang) * 3 + 8) - 0.5))
  const jag = 46 * cliff * (fbm(x * 0.022 + 5, z * 0.022, 3) - 0.5)
  const land = smooth(mix(-20, 22, cliff), mix(170, 52, cliff), R - r + jag)
  const hills = 16 + 62 * fbm(x * 0.0045 + 3, z * 0.0045 + 7) ** 1.4
    + 175 * bump(x, z, -140, -390, 250, 150) * (0.65 + 0.7 * fbm(x * 0.012, z * 0.012))
    + 105 * bump(x, z, 350, -230, 170, 150) * (0.65 + 0.7 * fbm(x * 0.014 + 4, z * 0.014))
  let h = mix(-32, hills + 26 * cliff * land, land)
  h += 44 * bump(x, z, 300, 525, 75) + 38 * bump(x, z, -300, 520, 80, 70)
  h = Math.max(h, -32 + 80 * bump(x, z, -790, 560, 95) + 9 * fbm(x * 0.03, z * 0.03),
    -32 + 95 * bump(x, z, 830, 190, 85, 120), -32 + 72 * bump(x, z, 640, 800, 80), -32 + 84 * bump(x, z, -850, -250, 90, 130))
  // Sea stacks stand off the cliffs.
  for (const [a, b, w] of [[-560, -520, 17], [-505, -610, 13], [-690, -330, 15], [-250, -745, 16], [-330, -720, 11]]) h = Math.max(h, -32 + 88 * smooth(1.5, 0.75, (Math.hypot(x - a, z - b) / w) * (0.8 + 0.5 * fbm(x * 0.06, z * 0.06, 2))))
  // Flatten the shoreline into beaches.
  h *= mix(0.28 + 0.72 * smooth(1, 14, Math.abs(h)), 1, cliff)
  const rho = Math.hypot(x - BAY.x, z - BAY.z)
  const w = townWeight(x, z)
  const bay = mix(-12, h, smooth(205, 292, rho))
  const mouth = (1 - smooth(110, 200, Math.abs(x))) * smooth(380, 440, z)
  h = mix(bay, Math.min(bay, -12), mouth)
  const town = rho < BAY.r - 2 ? -12 : 3.2 + (rho - BAY.r) * 0.155
  return mix(h, town, w)
}

/** Tops of solid things, on a 2 m grid, so that the player glides over and around them. */
const N = HALF
const tops = new Float32Array(N * N)
export function stamp(x: number, z: number, radius: number, top: number) {
  const c = (v: number) => Math.floor((v + HALF) / 2)
  for (let j = c(z - radius); j <= c(z + radius); j++)
    for (let i = c(x - radius); i <= c(x + radius); i++)
      if (i >= 0 && j >= 0 && i < N && j < N) tops[j * N + i] = Math.max(tops[j * N + i], top)
}
export function solidTop(x: number, z: number) {
  const i = Math.floor((x + HALF) / 2), j = Math.floor((z + HALF) / 2)
  const t = i >= 0 && j >= 0 && i < N && j < N ? tops[j * N + i] : 0
  return Math.max(0, t, height(x, z))
}

/** The land as square tiles that share their points. */
export function terrainTiles() {
  const seg = 340
  const g = new PlaneGeometry(HALF * 2, HALF * 2, seg, seg).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)))
  g.computeVertexNormals()
  const T = 34, all = g.index!.array, out: BufferGeometry[] = []
  for (let a = 0; a < seg; a += T) for (let b = 0; b < seg; b += T) {
    const index: number[] = [], box = new Box3(), v = new Vector3()
    for (let j = a; j < a + T; j++) for (let i = b; i < b + T; i++) for (let k = 0; k < 6; k++) { const n = all[(j * seg + i) * 6 + k]; index.push(n); box.expandByPoint(v.fromBufferAttribute(p, n)) }
    if (box.max.y < -9) continue // Deep sea floor is never seen.
    const t = new BufferGeometry(); for (const name of ['position', 'normal', 'uv']) t.setAttribute(name, g.attributes[name])
    t.setIndex(index); t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new Sphere()); out.push(t)
  }
  return out
}

/** Land height for the sea shader, which draws shallows and foam from it. */
export function heightTexture() {
  const n = 512, d = new Uint16Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++)
    d[j * n + i] = DataUtils.toHalfFloat(height(((i + 0.5) / n * 2 - 1) * HALF, ((j + 0.5) / n * 2 - 1) * HALF))
  const t = new DataTexture(d, n, n, RedFormat, HalfFloatType)
  t.magFilter = t.minFilter = LinearFilter
  t.needsUpdate = true
  return t
}
