import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, Object3D, PlaneGeometry, Points, Quaternion, SphereGeometry, Vector3, type Material } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder } from './builder'
import { houseBuilder, type Style } from './houses'
import { fbm, noise, rng } from './noise'
import { buildRailway, buildTrain } from './railway'
import { BAY, HALF, LIGHTHOUSE, VIADUCT, height, heightTexture, stamp, terrainTiles, townWeight } from './terrain'
import { GLOW, ROOF_CODE, TERRAIN_CODE, cloudMaterial, lightsMaterial, meadowMaterial, paint, waterMaterial } from './paint'


/** Builds the island and returns it with a function that animates its moving parts. */
export function buildWorld() {
  const root = new Group(), rand = rng(20)
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
  const walls = new Builder(), roofs = new Builder(), panes = new Builder()
  const taken: [number, number, number][] = []
  const free = (x: number, z: number, r: number) => taken.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2)

  const house = houseBuilder(walls, roofs, panes, rand, taken)

  // The railway comes first, because it shapes the land that everything else stands on.
  const rail = buildRailway(walls, panes, taken)
  house('hip', rail.station.x, rail.station.z, rail.station.yaw, 15, 7, 1)

  // Landmarks: a chapel on the west side and an observatory on the east.
  const spot = (a: number, rho: number) => [BAY.x + Math.sin(a) * rho, BAY.z - Math.cos(a) * rho] as const
  {
    const [x, z] = spot(-0.72, 366), y = height(x, z) + 0.2; for (const b of [walls, roofs, panes]) b.at(x, y, z, 0.72)
    walls.box(0, -7, -3, 10, 15.5, 20, '#e6dcc6'); for (const s of [-1, 1]) { roofs.quad([s * 5.6, 8, 7.4], [s * 5.6, 8, -13.6], [0, 14.6, -13.6], [0, 14.6, 7.4], '#5d7480'); walls.tri([-5, 8.5, s * 10 - 3], [5, 8.5, s * 10 - 3], [0, 14.4, s * 10 - 3], '#e6dcc6'); for (let k = 0; k < 4; k++) { const Z = -10 + k * 4.6; walls.box(s * 5.2, -7, Z + 2.3, 1, 13, 0.9, '#cdbf9f'); panes.quad([s * 5.08, 2, Z - 0.6], [s * 5.08, 2, Z + 0.6], [s * 5.08, 6.4, Z + 0.6], [s * 5.08, 6.4, Z - 0.6], ['#4f7ea0', '#a86a8c', '#c79a4a'][k % 3]) } }
    walls.box(0, -7, 9, 6.4, 31, 6.4, '#efe5cf'); for (const h of [9, 17, 23.6]) walls.box(0, h, 9, 7, 0.5, 7, '#cdbf9f'); roofs.tube(0, 24, 9, 4.7, 0, 20, '#5f8f7d', 8); walls.box(0, 43.5, 9, 0.2, 2.6, 0.2, '#e8b84a')
    for (const h of [11, 19]) panes.quad([-0.8, h, 12.26], [0.8, h, 12.26], [0.8, h + 3.4, 12.26], [-0.8, h + 3.4, 12.26], '#40627e'); walls.quad([-1.3, 0, 12.3], [1.3, 0, 12.3], [1.3, 3.8, 12.3], [-1.3, 3.8, 12.3], '#6b4a35')
    stamp(x, z, 6, y + 13); stamp(x + Math.sin(0.72) * 9, z + Math.cos(0.72) * 9, 4, y + 34); taken.push([x, z, 17])
  }
  {
    const [x, z] = spot(0.78, 395), y = height(x, z) + 0.2; for (const b of [walls, roofs, panes]) b.at(x, y, z, -0.78)
    walls.tube(0, -7, 0, 9.5, 9.5, 13, '#f0e2c4', 24); walls.tube(0, 6, 0, 10.1, 10.1, 0.7, '#fbf5e6', 24); walls.tube(0, 6.7, 0, 7.2, 7.2, 5.5, '#f0e2c4', 24)
    for (let k = 0; k < 6; k++) { const a = (k / 12) * Math.PI, b = ((k + 1) / 12) * Math.PI; roofs.tube(0, 12.2 + Math.sin(a) * 7.6, 0, Math.cos(a) * 7.6, Math.cos(b) * 7.6, (Math.sin(b) - Math.sin(a)) * 7.6, k % 2 ? '#5f8f7d' : '#6d9e8a', 24) }
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, p = (u: number, h: number, r: number) => [Math.sin(a) * r + Math.cos(a) * u, h, Math.cos(a) * r - Math.sin(a) * u]; panes.quad(p(-0.8, 1, 9.62), p(0.8, 1, 9.62), p(0.8, 4.4, 9.62), p(-0.8, 4.4, 9.62), '#40627e'); panes.quad(p(-0.5, 8, 7.3), p(0.5, 8, 7.3), p(0.5, 10.6, 7.3), p(-0.5, 10.6, 7.3), k % 2 ? '#40627e' : '#2f4a64') }
    walls.box(0, 15.5, 6, 1.5, 1.5, 8, '#c08f3e'); stamp(x, z, 9, y + 9); stamp(x, z, 6, y + 18); taken.push([x, z, 14])
  }

  // Town houses stand along the rings and look toward the bay. Each quarter has its own favourite styles.
  const quarter = (a: number, ring: number): Style => {
    const r = rand()
    if (ring > 5 && r < 0.4) return r < 0.22 ? 'hip' : 'cottage'
    if (a < -0.35) return r < 0.5 ? 'timber' : r < 0.7 ? 'stepped' : r < 0.85 ? 'gable' : 'turret'
    if (a > 0.5) return r < 0.42 ? 'terrace' : r < 0.65 ? 'hip' : r < 0.85 ? 'gable' : 'turret'
    return r < 0.3 ? 'mansard' : r < 0.6 ? 'stepped' : r < 0.78 ? 'gable' : r < 0.9 ? 'turret' : 'timber'
  }
  taken.push([0, 78, 25]); const landmarks = taken.slice()
  for (let ring = 0; ring < 9; ring++) {
    const rho = 236 + 14.5 + ring * 29 - 1
    for (let th = -1.4; th < 1.4;) {
      const style = quarter(th, ring), slim = style === 'stepped' || style === 'timber'
      const w = style === 'mansard' ? 11 + rand() * 4 : slim ? 6.4 + rand() * 2.2 : 8 + rand() * 4.5, step = (w + 0.5 + rand() ** 3 * 9) / rho, a = th + w / 2 / rho
      th += step
      const ave = Math.abs((((a / 0.35 + 0.5) % 1) + 1) % 1 - 0.5) * 0.35 * rho
      const x = BAY.x + Math.sin(a) * rho, z = BAY.z - Math.cos(a) * rho
      if (ave < 4.4 + w / 2 || Math.hypot(x, z - 78) < 31 || rand() < 0.04 + ring * 0.035 + Math.abs(a) * 0.08) continue
      if (landmarks.some(([X, Z, R]) => Math.hypot(X - x, Z - z) < R + w * 0.5)) continue
      const tall = 4.4 - ring * 0.32 - Math.abs(a) * 0.6 + (rand() - 0.35) * 2.6 + (style === 'stepped' || style === 'mansard' ? 0.8 : style === 'terrace' || style === 'hip' ? -0.9 : 0)
      house(style, x, z, -a + (rand() - 0.5) * 0.16, w, slim ? 10 + rand() * 2 : 8.5 + rand() * 3, Math.max(1, Math.round(tall)))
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
    stamp(x, z, 5, y + 34); taken.push([x, z, 12]); house('cottage', x - 17, z - 4, 0.4, 10, 8, 1)
  }
  // Stone viaduct, with arches wide enough to fly through.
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
    if (townWeight(x, z) > 0.02 || y < 24 || y > 95 || slope > 1.7 || !free(x, z, 60)) continue
    const yaw = rand() * 6.3
    walls.at(x, y, z, yaw); roofs.at(x, y, z, yaw); panes.at(x, y, z, yaw)
    walls.tube(0, -3, 0, 4.6, 3.3, 15, '#efe3c8', 12); roofs.tube(0, 12, 0, 4, 0, 4.4, '#a8432f', 12)
    walls.quad([-0.8, 0, 4.6], [0.8, 0, 4.6], [0.8, 2.6, 4.35], [-0.8, 2.6, 4.35], '#6e5341'); panes.quad([-0.5, 6, 4.1], [0.5, 6, 4.1], [0.5, 7.4, 4], [-0.5, 7.4, 4], '#40627e')
    const m = new Mesh(sailGeo, wallMat); m.position.set(x + Math.sin(yaw) * 4.6, y + 12, z + Math.cos(yaw) * 4.6); m.rotation.y = yaw; m.castShadow = true
    mills.push(m); root.add(m); stamp(x, z, 5, y + 15); taken.push([x, z, 8])
  }
  for (let i = 0, n = 0; i < 2500 && n < 46; i++) {
    const x = (rand() - 0.5) * 1200, z = (rand() - 0.5) * 1200, y = height(x, z)
    if (townWeight(x, z) > 0.05 || y < 7 || y > 85 || Math.abs(height(x + 7, z) - y) + Math.abs(height(x, z + 7) - y) > 2.6 || !free(x, z, 18)) continue
    n++; const yaw = rand() * 6.3; house(pick<Style>(['cottage', 'cottage', 'barn', 'hip', 'gable', 'timber']), x, z, yaw, 8 + rand() * 3, 8, 1 + Math.floor(rand() * 2))
    for (let k = 0; k < 5; k++) { const a = rand() * 6.3, X = x + Math.cos(a) * 14, Z = z + Math.sin(a) * 14; walls.at(X, height(X, Z), Z, a); walls.tube(0, 0, 0, 1.2, 1.2, 1.7, '#dcb65c', 9) }
  }

  const add = (g: BufferGeometry, m: Material, cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; root.add(o) }
  const TILE = 220
  for (const g of walls.tiles(TILE)) add(g, wallMat)
  const roofMat = paint({ vertexColors: true, scale: 0.7, strength: 0.24, code: ROOF_CODE, side: DoubleSide }), glass = paint({ vertexColors: true, scale: 0.6, strength: 0.4, glow: GLOW }), landMat = paint({ code: TERRAIN_CODE, scale: 0.22, strength: 0.22 })
  for (const g of roofs.tiles(TILE)) add(g, roofMat)
  for (const g of panes.tiles(TILE)) add(g, glass, false)
  for (const g of terrainTiles()) add(g, landMat, false)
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
    if (Math.abs(height(x + 4, z) - y) + Math.abs(height(x, z + 4) - y) > 6 || !free(x, z, 1.5)) continue
    const pine = t < 0.1 && noise(x * 0.004 + 9, z * 0.004) * 60 + y > 74
    const k = pine ? 1 : rand() < (t > 0.1 ? 0.4 : 0.07) ? 2 : 0, s = (t > 0.1 ? 0.6 : 0.9) + rand() * 0.6
    spots[k].push(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(up, rand() * 6.3), new Vector3(s, s * (0.9 + rand() * 0.3), s)))
    stamp(x, z, 1.5, y + [7, 9, 10][k] * s)
  }
  const sway = 'transformed.x+=sin(uTime*1.3+(instanceMatrix[3].x+instanceMatrix[3].z)*.08)*.012*position.y*position.y*.4;'
  const leaf = paint({ vertexColors: true, scale: 1.5, strength: 0.5, vertex: sway, side: DoubleSide })
  const tint = new Color()
  // Trees stand in groves. A grove out of sight is skipped, and a distant one uses simple shapes.
  const simple = [new Builder(), new Builder(), new Builder()]
  simple[0].tube(0, -1, 0, 0.5, 0.35, 5, '#5d4636', 4); simple[0].blob(0, 6.3, 0, 3.7, '#93ad42', '#28501f', 0.92)
  for (let i = 0; i < 3; i++) simple[1].tube(0, 1.7 + i * 3.1, 0, 3.1 - i * 0.8, 0, 4.9, ['#23503a', '#2f613d', '#417046'][i], 6)
  simple[2].blob(0, 6, 0, 1.45, '#4d7a3c', '#1f4a2c', 3.7, 0)
  const full = kinds.map((k) => mergeVertices(k.build())), low = simple.map((k) => mergeVertices(k.build()))
  const groves: { near: InstancedMesh; far: InstancedMesh; x: number; z: number; r: number }[] = []
  spots.forEach((list, k) => {
    const cells = new Map<string, Matrix4[]>()
    for (const m of list) { const id = Math.floor(m.elements[12] / 150) + ',' + Math.floor(m.elements[14] / 150), c = cells.get(id); if (c) c.push(m); else cells.set(id, [m]) }
    for (const cell of cells.values()) {
      const near = new InstancedMesh(full[k], leaf, cell.length), far = new InstancedMesh(low[k], leaf, cell.length)
      cell.forEach((mat, i) => { near.setMatrixAt(i, mat); const v = 0.8 + rand() * 0.42; near.setColorAt(i, tint.setRGB(v * (0.92 + rand() * 0.25), v, v * 0.92)) })
      far.instanceMatrix = near.instanceMatrix; far.instanceColor = near.instanceColor
      near.castShadow = near.receiveShadow = far.receiveShadow = true; near.computeBoundingSphere(); far.computeBoundingSphere()
      const s = near.boundingSphere!; groves.push({ near, far, x: s.center.x, z: s.center.z, r: s.radius }); root.add(near, far)
    }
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

  const train = buildTrain(rail, wallMat, glass); root.add(train.root)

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
  const cg = mergeVertices(new IcosahedronGeometry(1, 4).deleteAttribute('uv').deleteAttribute('normal'))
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
  for (const g of posts.tiles(TILE)) add(g, wallMat, false)
  for (let i = 0; i < 9000 && flies.length < 4200; i++) { const x = (rand() - 0.5) * 1200, z = (rand() - 0.5) * 1200, y = height(x, z); if (y > 6 && y < 90 && townWeight(x, z) < 0.05) flies.push(x, y + 1 + rand() * 3, z) }
  points(lamps, lightsMaterial(5, 0)); points(flies, lightsMaterial(0.55, 1.6))

  // Gulls.
  const gg = new Builder(); for (const s of [-1, 1]) { gg.tri([0, 0, -0.25], [s * 1.5, 0, 0.12], [0, 0, 0.3], '#ffffff') } gg.tri([0, 0.05, -0.6], [0.14, 0.05, 0.5], [-0.14, 0.05, 0.5], '#f4f1ea')
  const gulls = Array.from({ length: 48 }, (_, i) => ({ f: i % 6, a: rand() * 6.3, r: rand() * 16, h: rand() * 9, k: rand() * 6 }))
  const flock = new InstancedMesh(gg.build(), paint({ vertexColors: true, side: DoubleSide, vertex: 'transformed.y+=abs(position.x)*.6*sin(uTime*7.+instanceMatrix[3].y*3.);' }), gulls.length); flock.frustumCulled = false; root.add(flock)
  const homes = [[0, 380, 90, 24], [240, 540, 60, 40], [-250, 520, 60, 36], [90, 120, 70, 62], [-600, 300, 90, 40], [560, 60, 80, 45]]

  const o = new Object3D()
  const update = (t: number, focus: Vector3, detail: { trees: number; meadow: number }, above: number) => {
    for (const g of groves) { const d = Math.hypot(g.x - focus.x, g.z - focus.z) - g.r, near = d < detail.trees + (g.near.visible ? 25 : 0); g.near.visible = near; g.far.visible = !near }
    mg.instanceCount = Math.round(count * detail.meadow); meadow.visible = above < 110
    ;(meadow.material as ReturnType<typeof meadowMaterial>).uniforms.uFocus.value.copy(focus)
    sea.position.set(focus.x, 0, focus.z)
    mills.forEach((m, i) => (m.rotation.z = t * 0.5 + i))
    balloons.forEach((b, i) => (b.position.y = b.userData.y + Math.sin(t * 0.25 + i * 2) * 7))
    train.update(t)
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
  return { root, update, train, tint: (c: Color) => (meadow.material as ReturnType<typeof meadowMaterial>).uniforms.uTint.value.copy(c), edge: HALF }
}
