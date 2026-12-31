import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, Object3D, PlaneGeometry, Points, Quaternion, SphereGeometry, Vector3, type Material } from 'three'
import { Builder } from './builder'
import { fbm, noise, rng } from './noise'
import { BAY, HALF, LIGHTHOUSE, height, heightTexture, stamp, terrainGeometry, townWeight } from './terrain'
import { GLOW, ROOF_CODE, TERRAIN_CODE, cloudMaterial, lightsMaterial, meadowMaterial, paint, waterMaterial } from './paint'

const WALLS = ['#f6ead2', '#f0d9b0', '#eec79b', '#e9b79c', '#f7f1e4', '#dfe0cf', '#cfdadd', '#e8cf8f', '#d99f80']
const ROOFS = ['#b85a41', '#a44f3b', '#c27050', '#96493a', '#b8704f', '#5d7480']
const SHUTTERS = ['#3f7a78', '#4a6d95', '#7d8f4c', '#8e4b3a', '#d8c9a6', '#39576b']
export const VIADUCT = { x0: -330, x1: 40, z: -178, y: 74 }

/** Builds the island and returns it with a function that animates its moving parts. */
export function buildWorld() {
  const root = new Group(), rand = rng(20)
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
  const walls = new Builder(), roofs = new Builder(), panes = new Builder()
  const taken: [number, number, number][] = []
  const free = (x: number, z: number, r: number) => taken.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2)

  const windows = (w: number, d: number, floors: number, sh: string, shop: boolean) => {
    for (const [side, len, off] of [[1, w, d / 2], [-1, w, d / 2], [2, d, w / 2], [-2, d, w / 2]] as const) {
      const n = Math.max(1, Math.floor(len / 3))
      for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
        if (rand() < 0.08) continue
        const u = ((i + 0.5) / n - 0.5) * len * 0.92, y = f * 3.1 + 1.1, o = off + 0.07
        // Maps wall coordinates to the front, back, right and left faces.
        const q = (b: Builder, a: number, c: number, y0: number, y1: number, e: number, color: string) => {
          const p = (s: number, yy: number) => side === 1 ? [s, yy, o + e] : side === -1 ? [-s, yy, -o - e] : side === 2 ? [o + e, yy, -s] : [-o - e, yy, s]
          b.quad(p(a, y0), p(c, y0), p(c, y1), p(a, y1), color)
        }
        if (f === 0 && side === 1 && shop) { q(panes, u - 1.05, u + 1.05, 0.5, 2.5, 0.05, '#3d6482'); continue }
        q(walls, u - 0.68, u + 0.68, y - 0.14, y + 1.74, 0, '#fbf5e6')
        q(panes, u - 0.5, u + 0.5, y, y + 1.6, 0.06, rand() < 0.6 ? '#40627e' : '#2f4a64')
        q(walls, u - 1.14, u - 0.6, y - 0.05, y + 1.65, 0.1, sh); q(walls, u + 0.6, u + 1.14, y - 0.05, y + 1.65, 0.1, sh)
        if (f > 0 && rand() < 0.22) q(walls, u - 0.7, u + 0.7, y - 0.5, y - 0.08, 0.3, pick(['#d8503f', '#e58aa0', '#7da04a']))
      }
    }
  }
  const house = (x: number, z: number, yaw: number, w: number, d: number, floors: number) => {
    const y = Math.min(height(x + w / 3, z), height(x - w / 3, z), height(x, z + d / 3), height(x, z - d / 3))
    const base = Math.max(height(x, z), y) + 0.15, H = floors * 3.1 + 0.5, wall = pick(WALLS), roof = pick(ROOFS)
    const rise = d * (0.36 + rand() * 0.16), hw = w / 2, e = 0.55, hd = d / 2 + e
    walls.at(x, base, z, yaw); roofs.at(x, base, z, yaw); panes.at(x, base, z, yaw)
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
    if (rand() < 0.4) { const ww = w * 0.45, wx = (rand() < 0.5 ? -1 : 1) * w * 0.26, wh = H * (0.45 + rand() * 0.25), z0 = d / 2 + 1.6; walls.box(wx, -7, z0 - 0.8, ww, wh + 7, 3.4, pick(WALLS)); roofs.quad([wx - ww / 2 - 0.3, wh - 0.1, z0 + 1.3], [wx + ww / 2 + 0.3, wh - 0.1, z0 + 1.3], [wx + ww / 2 + 0.3, wh + 1.5, d / 2], [wx - ww / 2 - 0.3, wh + 1.5, d / 2], pick(ROOFS)); panes.quad([wx - 0.6, 0.8, z0 + 0.96], [wx + 0.6, 0.8, z0 + 0.96], [wx + 0.6, 2.4, z0 + 0.96], [wx - 0.6, 2.4, z0 + 0.96], '#40627e') }
    const r = Math.min(w, d) / 2
    for (const u of [-1, 0, 1]) stamp(x + Math.cos(yaw) * u * (w / 2 - r), z - Math.sin(yaw) * u * (w / 2 - r), r, base + H + rise * 0.75)
    taken.push([x, z, Math.max(w, d) * 0.62])
  }

  // Town houses stand along the rings and look toward the bay.
  taken.push([0, 78, 25])
  for (let ring = 0; ring < 9; ring++) {
    const rho = 236 + 14.5 + ring * 29 - 1
    for (let th = -1.4; th < 1.4;) {
      const w = 8 + rand() * 5.5, step = (w + 0.5 + rand() ** 3 * 9) / rho, a = th + w / 2 / rho
      th += step
      const ave = Math.abs((((a / 0.35 + 0.5) % 1) + 1) % 1 - 0.5) * 0.35 * rho
      const x = BAY.x + Math.sin(a) * rho, z = BAY.z - Math.cos(a) * rho
      if (ave < 4.4 + w / 2 || Math.hypot(x, z - 78) < 31 || rand() < 0.04 + ring * 0.035 + Math.abs(a) * 0.08) continue
      house(x, z, -a + (rand() - 0.5) * 0.16, w, 8.5 + rand() * 3.5, Math.max(1, Math.round(4.4 - ring * 0.32 - Math.abs(a) * 0.6 + (rand() - 0.35) * 2.6)))
    }
  }
  // Clock tower on the square.
  {
    const y = height(0, 78); walls.at(0, y, 78); roofs.at(0, y, 78); panes.at(0, y, 78)
    walls.box(0, -4, 0, 13, 12, 13, '#d9c8a6'); walls.box(0, 8, 0, 9.5, 30, 9.5, '#efe0be')
    for (const h of [17, 27, 37]) walls.box(0, h, 0, 10.6, 0.9, 10.6, '#cdb78f')
    walls.box(0, 38, 0, 8.4, 8, 8.4, '#e5d3ab')
    for (let i = 0; i < 4; i++) {
      for (const b of [walls, panes]) b.at(0, y, 78, (i * Math.PI) / 2)
      const disc = (b: Builder, r: number, zz: number, c: string) => { for (let k = 0; k < 20; k++) { const p = (t: number) => [Math.cos(t) * r, 32.3 + Math.sin(t) * r, zz]; b.tri([0, 32.3, zz], p((k / 20) * Math.PI * 2), p(((k + 1) / 20) * Math.PI * 2), c) } }
      disc(walls, 3.7, 4.9, '#46626b'); disc(panes, 3.2, 5, '#fdf6df')
      walls.box(0, 32.2, 5.06, 0.28, 2.5, 0.06, '#27353b'); walls.box(0.8, 32.2, 5.06, 1.8, 0.28, 0.06, '#27353b')
      for (const u of [-2, 2]) panes.quad([u - 1, 39, 4.3], [u + 1, 39, 4.3], [u + 1, 44.5, 4.3], [u - 1, 44.5, 4.3], '#3f6078')
      for (const h of [11, 20]) panes.quad([-0.8, h, 4.83], [0.8, h, 4.83], [0.8, h + 3.6, 4.83], [-0.8, h + 3.6, 4.83], '#40627e')
    }
    roofs.tube(0, 46, 0, 6.6, 4.9, 3, '#4e7c74', 8); roofs.tube(0, 49, 0, 4.9, 1.1, 5, '#5a8b80', 8); roofs.tube(0, 54, 0, 1.1, 0, 9, '#4e7c74', 8)
    stamp(0, 78, 6, y + 47); stamp(0, 78, 2.5, y + 58); taken.push([0, 78, 12])
  }
  // Harbour wall, piers and moored boats.
  walls.at(BAY.x, 0, BAY.z)
  for (let i = 0; i < 90; i++) {
    const a = -1.5 + i / 30, b = a + 1 / 30, p = (t: number, r: number, y: number) => [Math.sin(t) * r, y, -Math.cos(t) * r]
    walls.quad(p(a, 226, -7), p(b, 226, -7), p(b, 226, 3.5), p(a, 226, 3.5), i % 2 ? '#c9b591' : '#bfa985')
    walls.quad(p(a, 226, 3.5), p(b, 226, 3.5), p(b, 238, 3.6), p(a, 238, 3.6), '#dccaa6')
  }
  const boats: { x: number; z: number; s: number; yaw: number; go: number }[] = []
  for (const a of [-0.95, -0.52, 0, 0.52, 0.95]) {
    walls.at(BAY.x + Math.sin(a) * 204, 0, BAY.z - Math.cos(a) * 204, -a)
    walls.box(0, 1.1, 0, 5, 0.7, 48, '#a88562')
    for (let k = -22; k <= 22; k += 8) for (const s of [-2, 2]) walls.box(s, -9, k, 0.6, 11.8, 0.6, '#7a5c44')
    for (const r of [186, 197, 208]) for (const s of [-1, 1]) if (rand() < 0.85) boats.push({ x: Math.sin(a) * r + Math.cos(a) * s * 6.5, z: BAY.z - Math.cos(a) * r + Math.sin(a) * s * 6.5, s: 0.55 + rand() * 0.3, yaw: -a, go: 0 })
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, r = 760 + rand() * 520
    const bay = i < 8, x = bay ? (rand() - 0.5) * 250 : Math.cos(a) * r, z = bay ? 400 + rand() * 190 : Math.sin(a) * r
    if (height(x, z) < -9) boats.push({ x, z, s: 1 + rand() * 0.8, yaw: rand() * 6.3, go: 2 + rand() * 3 })
  }
  // Lighthouse.
  {
    const { x, z } = LIGHTHOUSE, y = height(x, z); walls.at(x, y, z); roofs.at(x, y, z); panes.at(x, y, z)
    for (let i = 0; i < 5; i++) walls.tube(0, i * 6 - (i ? 0 : 3), 0, 5 - i * 0.5, 4.5 - i * 0.5, i ? 6 : 9, i % 2 ? '#d2553f' : '#f7efdf', 18)
    walls.tube(0, 30, 0, 3.6, 3.6, 0.7, '#5b4a44', 18); panes.tube(0, 30.7, 0, 1.9, 1.9, 3, '#ffe9a8', 12); roofs.tube(0, 33.7, 0, 2.7, 0, 2.8, '#c04b36', 14)
    stamp(x, z, 5, y + 34); taken.push([x, z, 12]); house(x - 17, z - 4, 0.4, 10, 8, 1)
  }
  // Stone viaduct, with arches wide enough to fly through, and its little train.
  const V = VIADUCT
  walls.at(0, 0, 0)
  const span = 37
  for (let x = V.x0; x < V.x1; x += span) {
    const mid = x + span / 2, r = span / 2 - 3.5, spring = V.y - r - 4
    const foot = height(x, V.z) - 6
    walls.box(x, foot, V.z, 7, spring - foot, 9, '#c8b594'); walls.box(x, spring - 1.2, V.z, 8, 1.2, 10, '#a99676')
    for (let k = 0; k < 14; k++) {
      const a = Math.PI - (k / 14) * Math.PI, b = Math.PI - ((k + 1) / 14) * Math.PI
      const X = mid + Math.cos(a) * r, X2 = mid + Math.cos(b) * r, Y = spring + Math.sin(a) * r, Y2 = spring + Math.sin(b) * r, c = k % 2 ? '#d3c1a0' : '#c6b291'
      walls.quad([X, Y, V.z + 4], [X2, Y2, V.z + 4], [X2, V.y, V.z + 4], [X, V.y, V.z + 4], c)
      walls.quad([X2, Y2, V.z - 4], [X, Y, V.z - 4], [X, V.y, V.z - 4], [X2, V.y, V.z - 4], c)
      walls.quad([X, Y, V.z - 4], [X2, Y2, V.z - 4], [X2, Y2, V.z + 4], [X, Y, V.z + 4], '#9d8a6d')
    }
    for (const s of [-1, 1]) walls.quad([x + s * 3.5, spring, V.z + 4 * 1], [x + s * 3.5, spring, V.z - 4], [x + s * 3.5, V.y, V.z - 4], [x + s * 3.5, V.y, V.z + 4], '#b9a685')
  }
  walls.box((V.x0 + V.x1) / 2, V.y, V.z, V.x1 - V.x0 + 60, 1.4, 9.5, '#b7a382')
  for (const s of [-4.4, 4.4]) walls.box((V.x0 + V.x1) / 2, V.y + 1.4, V.z + s, V.x1 - V.x0 + 60, 1, 0.6, '#d6c5a4')

  // Farmhouses and windmills in the hills.
  const mills: Object3D[] = []
  const wallMat = paint({ vertexColors: true, scale: 0.55, strength: 0.2 })
  const sails = new Builder()
  for (let i = 0; i < 4; i++) {
    const c = Math.cos((i * Math.PI) / 2), s = Math.sin((i * Math.PI) / 2), p = (u: number, v: number, z: number) => [u * c - v * s, u * s + v * c, z]
    for (const [a, b, y0, y1, z, col] of [[-0.2, 0.2, 0, 11, 0, '#6e5341'], [0.2, 2.2, 2, 10.6, -0.02, '#f6ead0']] as const) { sails.quad(p(a, y0, z), p(b, y0, z), p(b, y1, z), p(a, y1, z), col); sails.quad(p(b, y0, z - 0.05), p(a, y0, z - 0.05), p(a, y1, z - 0.05), p(b, y1, z - 0.05), col) }
  }
  const sailGeo = sails.build()
  let guard = 0
  while (mills.length < 5 && guard++ < 4000) {
    const x = (rand() - 0.5) * 1100, z = (rand() - 0.7) * 800, y = height(x, z)
    const slope = Math.abs(height(x + 6, z) - y) + Math.abs(height(x, z + 6) - y)
    if (townWeight(x, z) > 0.02 || y < 24 || y > 95 || slope > 1.7 || !free(x, z, 60) || Math.abs(z - V.z) < 30) continue
    const yaw = rand() * 6.3
    walls.at(x, y, z, yaw); roofs.at(x, y, z, yaw); panes.at(x, y, z, yaw)
    walls.tube(0, -3, 0, 4.6, 3.3, 15, '#efe3c8', 12); roofs.tube(0, 12, 0, 4, 0, 4.4, '#a8432f', 12)
    walls.quad([-0.8, 0, 4.6], [0.8, 0, 4.6], [0.8, 2.6, 4.35], [-0.8, 2.6, 4.35], '#6e5341'); panes.quad([-0.5, 6, 4.1], [0.5, 6, 4.1], [0.5, 7.4, 4], [-0.5, 7.4, 4], '#40627e')
    const m = new Mesh(sailGeo, wallMat); m.position.set(x + Math.sin(yaw) * 4.6, y + 12, z + Math.cos(yaw) * 4.6); m.rotation.y = yaw; m.castShadow = true
    mills.push(m); root.add(m); stamp(x, z, 5, y + 15); taken.push([x, z, 8])
  }
  for (let i = 0, n = 0; i < 2500 && n < 46; i++) {
    const x = (rand() - 0.5) * 1200, z = (rand() - 0.5) * 1200, y = height(x, z)
    if (townWeight(x, z) > 0.05 || y < 7 || y > 85 || Math.abs(height(x + 7, z) - y) + Math.abs(height(x, z + 7) - y) > 2.6 || !free(x, z, 24) || Math.abs(z - V.z) < 22) continue
    n++; const yaw = rand() * 6.3; house(x, z, yaw, 9 + rand() * 3, 8, 1 + Math.floor(rand() * 2))
    for (let k = 0; k < 5; k++) { const a = rand() * 6.3, X = x + Math.cos(a) * 14, Z = z + Math.sin(a) * 14; walls.at(X, height(X, Z), Z, a); walls.tube(0, 0, 0, 1.2, 1.2, 1.7, '#dcb65c', 9) }
  }

  const add = (g: BufferGeometry, m: Material, cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; root.add(o); return o }
  add(walls.build(), wallMat)
  add(roofs.build(), paint({ vertexColors: true, scale: 0.7, strength: 0.24, code: ROOF_CODE, side: DoubleSide }))
  add(panes.build(), paint({ vertexColors: true, scale: 0.6, strength: 0.4, glow: GLOW }), false)
  add(terrainGeometry(), paint({ code: TERRAIN_CODE, scale: 0.22, strength: 0.22 }), false)
  const hmap = heightTexture()
  const sea = new Mesh(new PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), waterMaterial(hmap)); root.add(sea)

  // Trees: round broadleaf, pine and cypress.
  const kinds = [new Builder(), new Builder(), new Builder()]
  kinds[0].tube(0, -1, 0, 0.55, 0.32, 5, '#5d4636', 6)
  for (const [x, y, z, r] of [[0, 6.6, 0, 2.9], [1.9, 5.4, 0.6, 2.1], [-1.7, 5.2, 1, 2.2], [0.1, 5.1, -1.9, 2.1], [0.4, 8.4, 0.3, 1.9]]) { kinds[0].blob(x, y, z, r, '#7a9c34', '#24491f'); kinds[0].leaves(x, y, z, r, '#b3c24a', '#2c5522', Math.round(r * 16), rand, 0.62) }
  kinds[1].tube(0, -1, 0, 0.45, 0.25, 4, '#5a4334', 6)
  for (let i = 0; i < 4; i++) kinds[1].tube(0, 2 + i * 2.3, 0, 3 - i * 0.62, 0.15, 4, ['#1f4a35', '#28573a', '#336640', '#437548'][i], 8)
  for (let i = 0; i < 90; i++) { const k = i / 90, a = i * 2.4, R = (1 - k) * 3 + 0.25, y = 2.2 + k * 10.2; const x = Math.cos(a) * R, z = Math.sin(a) * R, c = Math.cos(a), d = Math.sin(a); kinds[1].tri([x * 0.45 - d * 0.5, y + 0.9, z * 0.45 + c * 0.5], [x * 0.45 + d * 0.5, y + 0.9, z * 0.45 - c * 0.5], [x * 1.18, y - 0.45, z * 1.18], ['#2a5a3b', '#3a6e42', '#54864a'][i % 3]) }
  kinds[2].tube(0, -1, 0, 0.3, 0.3, 2, '#5a4334', 5); kinds[2].blob(0, 6, 0, 1.45, '#4d7a3c', '#1f4a2c', 3.7)
  const spots: Matrix4[][] = [[], [], []], up = new Vector3(0, 1, 0)
  for (let i = 0; i < 30000 && spots[0].length + spots[1].length < 2500; i++) {
    const x = (rand() - 0.5) * 1700, z = (rand() - 0.5) * 1700, y = height(x, z)
    if (y < 5 || y > 140) continue
    const t = townWeight(x, z), wood = fbm(x * 0.008 + 30, z * 0.008 + 30, 3)
    if (t > 0.1 ? rand() > 0.34 : wood < 0.52 && rand() > 0.045) continue
    if (Math.abs(height(x + 4, z) - y) + Math.abs(height(x, z + 4) - y) > 6 || !free(x, z, 1.5) || (Math.abs(z - V.z) < 9 && x > V.x0 - 30 && x < V.x1 + 30)) continue
    const pine = t < 0.1 && noise(x * 0.004 + 9, z * 0.004) * 60 + y > 74
    const k = pine ? 1 : rand() < (t > 0.1 ? 0.4 : 0.07) ? 2 : 0, s = (t > 0.1 ? 0.6 : 0.9) + rand() * 0.6
    spots[k].push(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(up, rand() * 6.3), new Vector3(s, s * (0.9 + rand() * 0.3), s)))
    stamp(x, z, 1.5, y + [7, 9, 10][k] * s)
  }
  const sway = 'transformed.x+=sin(uTime*1.3+(instanceMatrix[3].x+instanceMatrix[3].z)*.08)*.012*position.y*position.y*.4;'
  const leaf = paint({ vertexColors: true, scale: 1.5, strength: 0.5, vertex: sway, side: DoubleSide })
  const tint = new Color()
  spots.forEach((list, k) => {
    const m = new InstancedMesh(kinds[k].build(), leaf, list.length)
    list.forEach((mat, i) => { m.setMatrixAt(i, mat); const v = 0.8 + rand() * 0.42; m.setColorAt(i, tint.setRGB(v * (0.92 + rand() * 0.25), v, v * 0.92)) })
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m)
  })

  // Boats.
  const boat = new Builder()
  for (const s of [-1, 1]) {
    const q = (a: number[], b: number[], c: number[], d: number[], col: string) => s > 0 ? boat.quad(a, b, c, d, col) : boat.quad(d, c, b, a, col)
    q([s * 1.3, 1.3, 3], [s * 1.7, 1.3, -1], [s * 0.9, -0.8, -1], [s * 0.7, -0.8, 3], '#f4ead6'); q([s * 1.7, 1.3, -1], [0, 1.6, -5], [0, -0.8, -4], [s * 0.9, -0.8, -1], '#f4ead6')
  }
  boat.quad([-1.3, 1.3, 3], [-0.7, -0.8, 3], [0.7, -0.8, 3], [1.3, 1.3, 3], '#c4503c'); boat.quad([-1.3, 1.2, 3], [1.3, 1.2, 3], [1.7, 1.2, -1], [-1.7, 1.2, -1], '#b98e63'); boat.tri([1.7, 1.2, -1], [0, 1.5, -5], [-1.7, 1.2, -1], '#b98e63')
  boat.box(0, 1.2, -1.2, 0.2, 9.5, 0.2, '#7a5c44'); boat.tri([0, 2.2, -1], [0.5, 2.3, 3.2], [0, 10.4, -1.1], '#fdf3dc'); boat.tri([0, 1.9, -4.7], [0.35, 2.4, -1.6], [0, 9, -1.3], '#e9a07c')
  const fleet = new InstancedMesh(boat.build(), paint({ vertexColors: true, side: DoubleSide }), boats.length)
  fleet.castShadow = true; fleet.frustumCulled = false; root.add(fleet)

  // Train.
  const tb = new Builder(), tw = new Builder()
  for (let i = 0; i < 4; i++) {
    const x = -i * 11.5; tb.box(x, 0.8, 0, 10.6, 3.2, 3, i ? '#b5483a' : '#2f5a57'); tb.box(x, 4, 0, 10.9, 0.5, 3.3, '#e9dcc0')
    for (let k = -4; k <= 4; k += 2) for (const s of [-1, 1]) { const a = [x + k - 0.6, 2, s * 1.56], b = [x + k + 0.6, 2, s * 1.56], c = [x + k + 0.6, 3.4, s * 1.56], d = [x + k - 0.6, 3.4, s * 1.56]; s > 0 ? tw.quad(a, b, c, d, '#40627e') : tw.quad(b, a, d, c, '#40627e') }
  }
  const train = new Group(); train.add(new Mesh(tb.build(), wallMat), new Mesh(tw.build(), paint({ vertexColors: true, glow: GLOW }))); root.add(train)

  // Hot-air balloons.
  const balloons = [[-210, 175, 210, '#d9573f'], [260, 150, -40, '#e3a93f'], [60, 210, -260, '#4d8a90'], [-420, 190, -60, '#c66b86']].map(([x, y, z, c]) => {
    const g = new SphereGeometry(9, 24, 16), p = g.attributes.position, col = new Float32Array(p.count * 3), A = new Color(c as string), B = new Color('#fbf0d8')
    for (let i = 0; i < p.count; i++) {
      const stripe = Math.floor((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI + 1) * 6.001) % 2 ? A : B; stripe.toArray(col, i * 3)
      const yy = p.getY(i); if (yy < 0) { const k = 1 - (yy / 9) ** 2 * 0.45; p.setXYZ(i, p.getX(i) * k + 0, yy * 1.3, p.getZ(i) * k) }
    }
    g.setAttribute('color', new BufferAttribute(col, 3)); g.computeVertexNormals()
    const b = new Builder(); b.box(0, -18, 0, 2.6, 2, 2.6, '#9a6d43'); for (const X of [-1.1, 1.1]) for (const Z of [-1.1, 1.1]) b.box(X, -16, Z, 0.12, 5, 0.12, '#5d4636')
    const o = new Group(); o.add(new Mesh(g, wallMat), new Mesh(b.build(), wallMat)); o.position.set(x as number, y as number, z as number); o.userData.y = y; root.add(o); return o
  })

  // Clouds.
  const puffs: { m: Matrix4; c: [number, number, number, number] }[] = []
  for (let i = 0; i < 40; i++) {
    const a = rand() * 6.3, r = 180 + Math.sqrt(rand()) * 1250, s = 26 + rand() * 48, c: [number, number, number, number] = [Math.cos(a) * r, 265 + rand() * 170, Math.sin(a) * r, s * 1.15]
    const n = 9 + Math.floor(s / 6)
    for (let k = 0; k < n; k++) {
      const u = (rand() - 0.5) * 2, h = (1 - u * u) * rand(), q = s * (0.34 + 0.34 * (1 - Math.abs(u)) * (0.6 + rand() * 0.5))
      puffs.push({ m: new Matrix4().compose(new Vector3(c[0] + u * s * 1.75, c[1] + h * s * 0.85, c[2] + (rand() - 0.5) * s * 1.2), new Quaternion(), new Vector3(q, q * 0.86, q)), c })
    }
  }
  // A far-off carpet of cloud, for flying above.
  for (let i = 0; i < 230; i++) {
    const a = i * 2.4, r = 620 + Math.sqrt(i / 230) * 880, q = 55 + rand() * 75, y = 205 + rand() * 26
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    puffs.push({ m: new Matrix4().compose(new Vector3(x, y, z), new Quaternion(), new Vector3(q, q * 0.3, q)), c: [x, y - 5, z, 46] })
  }
  const cg = new IcosahedronGeometry(1, 4)
  cg.setAttribute('aCloud', new InstancedBufferAttribute(new Float32Array(puffs.flatMap((p) => p.c)), 4))
  const clouds = new InstancedMesh(cg, cloudMaterial(), puffs.length); puffs.forEach((p, i) => clouds.setMatrixAt(i, p.m)); clouds.frustumCulled = false; root.add(clouds)

  // Meadow around the rider.
  const mg = new InstancedBufferGeometry(), blades: number[] = []
  // Each tuft is seven tapering blades that lean outward.
  for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.1 + i * 0.075, c = Math.cos(a) * r, d = Math.sin(a) * r, t = a + 1.2, w = 0.055, h = 0.62 + ((i * 5) % 7) * 0.06; blades.push(c - Math.cos(t) * w, 0, d - Math.sin(t) * w, c + Math.cos(t) * w, 0, d + Math.sin(t) * w, c * 1.6, h, d * 1.6) }
  mg.setAttribute('position', new BufferAttribute(new Float32Array(blades), 3))
  const count = 16000; mg.instanceCount = count
  mg.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(count * 3).map(() => rand()), 3))
  const meadow = new Mesh(mg, meadowMaterial(hmap)); meadow.frustumCulled = false; root.add(meadow)

  // Street lamps along the lanes and quay, and fireflies in the fields.
  const points = (list: number[], m: Material) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(list), 3)); const o = new Points(g, m); o.frustumCulled = false; root.add(o) }
  const lamps: number[] = [], flies: number[] = [], posts = new Builder()
  for (let ring = 0; ring < 9; ring++) for (let a = -1.38; a < 1.38; a += 20 / (236 + ring * 29)) {
    const rho = 236 + ring * 29 + 1.5, x = BAY.x + Math.sin(a) * rho, z = BAY.z - Math.cos(a) * rho, y = height(x, z)
    lamps.push(x, y + 4.6, z); posts.at(x, y, z); posts.box(0, -1, 0, 0.16, 5.4, 0.16, '#33413f'); posts.box(0, 4.3, 0, 0.5, 0.6, 0.5, '#e9d9a8')
  }
  add(posts.build(), wallMat)
  for (let i = 0; i < 9000 && flies.length < 4200; i++) { const x = (rand() - 0.5) * 1200, z = (rand() - 0.5) * 1200, y = height(x, z); if (y > 6 && y < 90 && townWeight(x, z) < 0.05) flies.push(x, y + 1 + rand() * 3, z) }
  points(lamps, lightsMaterial(5, 0)); points(flies, lightsMaterial(0.55, 1.6))

  // Gulls.
  const gg = new Builder(); for (const s of [-1, 1]) { gg.tri([0, 0, -0.25], [s * 1.5, 0, 0.12], [0, 0, 0.3], '#ffffff') } gg.tri([0, 0.05, -0.6], [0.14, 0.05, 0.5], [-0.14, 0.05, 0.5], '#f4f1ea')
  const gulls = Array.from({ length: 48 }, (_, i) => ({ f: i % 6, a: rand() * 6.3, r: rand() * 16, h: rand() * 9, k: rand() * 6 }))
  const flock = new InstancedMesh(gg.build(), paint({ vertexColors: true, side: DoubleSide, vertex: 'transformed.y+=abs(position.x)*.6*sin(uTime*7.+instanceMatrix[3].y*3.);' }), gulls.length); flock.frustumCulled = false; root.add(flock)
  const homes = [[0, 380, 90, 24], [240, 540, 60, 40], [-250, 520, 60, 36], [90, 120, 70, 62], [-600, 300, 90, 40], [560, 60, 80, 45]]

  const o = new Object3D()
  const update = (t: number, focus: Vector3) => {
    ;(meadow.material as ReturnType<typeof meadowMaterial>).uniforms.uFocus.value.copy(focus)
    sea.position.set(focus.x, 0, focus.z)
    mills.forEach((m, i) => (m.rotation.z = t * 0.5 + i))
    balloons.forEach((b, i) => (b.position.y = b.userData.y + Math.sin(t * 0.25 + i * 2) * 7))
    const span2 = V.x1 - V.x0 + 40, u = (t * 17) % (span2 + 240)
    train.position.set(V.x0 - 20 + Math.min(u, span2 + 40), V.y + 1.4, V.z); train.visible = u < span2 + 10 && u > 25
    boats.forEach((b, i) => {
      const r = 40, w = (b.go * t) / r + i
      o.position.set(b.x + (b.go ? Math.cos(w) * r : 0), Math.sin(t * 0.9 + i) * 0.25, b.z + (b.go ? Math.sin(w) * r : 0))
      o.rotation.set(Math.sin(t * 0.8 + i) * 0.03, b.go ? Math.PI - w : b.yaw, Math.sin(t * 0.7 + i * 2) * 0.05); o.scale.setScalar(b.s); o.updateMatrix(); fleet.setMatrixAt(i, o.matrix)
    })
    fleet.instanceMatrix.needsUpdate = true
    gulls.forEach((g, i) => {
      const [x, z, r, y] = homes[g.f], w = t * 0.16 + g.f + g.a * 0.09, R = r + g.r
      o.position.set(x + Math.cos(w) * R, y + g.h + Math.sin(t * 0.4 + g.k) * 2, z + Math.sin(w) * R); o.rotation.set(0, Math.PI - w, 0.25); o.scale.setScalar(0.8); o.updateMatrix(); flock.setMatrixAt(i, o.matrix)
    })
    flock.instanceMatrix.needsUpdate = true
  }
  return { root, update, tint: (c: Color) => (meadow.material as ReturnType<typeof meadowMaterial>).uniforms.uTint.value.copy(c), edge: HALF }
}
