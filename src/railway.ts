import { BufferGeometry, CatmullRomCurve3, Group, IcosahedronGeometry, InstancedMesh, Mesh, Object3D, Vector3, type Material } from 'three'
import { Builder } from './builder'
import { mix, smooth } from './noise'
import { paint } from './paint'
import { VIADUCT, setBed, wild } from './terrain'

/** A closed loop: over the old viaduct, past the town, around the east hill, and home along the north cliffs. */
const ROUTE = [[70, -178], [170, -170], [270, -125], [355, -55], [455, -45], [520, -130], [510, -260], [420, -365], [290, -400], [170, -440], [60, -525], [-90, -580], [-250, -575], [-390, -510], [-470, -400], [-480, -275], [-432, -196], [-355, -178], [-280, -178], [-150, -178], [-20, -178]]
const STEP = 4, SPEED = 21, DWELL = 11, BRAKE = 130
const DECK = VIADUCT.y + 1.95

export type Railway = ReturnType<typeof buildRailway>

/** Plans the line, shapes the land under it, and builds track, bridges, tunnels and the station. */
export function buildRailway(walls: Builder, panes: Builder, taken: [number, number, number][]) {
  const curve = new CatmullRomCurve3(ROUTE.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal')
  curve.arcLengthDivisions = 1500
  const n = Math.round(curve.getLength() / STEP), pts = curve.getSpacedPoints(n).slice(0, n), len = n * STEP
  const at = (i: number) => ((i % n) + n) % n
  const ground = pts.map((p) => wild(p.x, p.z))
  const old = pts.map((p) => Math.abs(p.z - VIADUCT.z) < 3 && p.x > VIADUCT.x0 - 24 && p.x < VIADUCT.x1 + 24)
  // A gentle grade: each point settles between its neighbours, with a slight pull toward the land.
  let y = ground.map((g, i) => (old[i] ? DECK : Math.min(96, Math.max(20, g + 1))))
  for (let k = 0; k < 9000; k++) { const q = y; y = q.map((v, i) => (old[i] ? DECK : 0.49985 * (q[at(i - 1)] + q[at(i + 1)]) + 0.0003 * Math.min(96, Math.max(20, ground[i] + 1)))) }
  const kind = pts.map((_, i) => (old[i] ? 'old' : ground[i] - y[i] > 11 ? 'tunnel' : ground[i] - y[i] < -7 ? 'bridge' : 'land'))
  // Very short bridges and tunnels become plain banks and cuttings.
  for (const k of ['tunnel', 'bridge']) for (let i = 0; i < n; i++) if (kind[i] === k && kind[at(i - 1)] !== k) { let m = 0; while (m < n && kind[at(i + m)] === k) m++; if (m < 6) for (let j = 0; j < m; j++) kind[at(i + j)] = 'land' }
  const dir = pts.map((_, i) => pts[at(i + 1)].clone().sub(pts[at(i - 1)]).normalize())

  // The station: the flattest stretch above the town.
  let stop = 0, best = 1e9
  for (let i = 0; i < n; i++) {
    let cost = Math.hypot(pts[i].x - 250, pts[i].z + 90) * 0.12
    for (let j = -9; j <= 9; j++) cost += (kind[at(i + j)] === 'land' ? 0 : 60) + Math.abs(ground[at(i + j)] - y[i]) * 0.6 + Math.abs(dir[at(i + j)].dot(dir[i]) - 1) * 40
    if (cost < best) { best = cost; stop = i }
  }
  for (let j = -9; j <= 9; j++) y[at(stop + j)] = mix(y[at(stop + j)], y[stop], 1 - smooth(5, 10, Math.abs(j)))

  // Look-up of the nearest track point, by 8 m cell.
  const near = new Map<number, number>(), key = (x: number, z: number) => Math.floor((x + 1200) / 8) * 1000 + Math.floor((z + 1200) / 8)
  const dist = new Map<number, number>()
  pts.forEach((p, i) => { for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const k = key(p.x + a * 8, p.z + b * 8), cx = (Math.floor((p.x + a * 8 + 1200) / 8) + 0.5) * 8 - 1200, cz = (Math.floor((p.z + b * 8 + 1200) / 8) + 0.5) * 8 - 1200, d = Math.hypot(cx - p.x, cz - p.z); if (d < (dist.get(k) ?? 30)) { dist.set(k, d); near.set(k, i) } } })
  setBed((x, z, h) => {
    const c = near.get(key(x, z)); if (c === undefined) return h
    let d = 1e9, i = c; for (let j = c - 3; j <= c + 3; j++) { const p = pts[at(j)], e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; i = at(j) } }
    if (kind[i] !== 'land') return h
    const flat = Math.abs(at(i - stop + n / 2) - n / 2) < 9 ? 17 : 5
    return mix(y[i] - 1.35, h, smooth(flat, flat + 15, d))
  })
  pts.forEach((p, i) => { if (i % 2 === 0 && kind[i] !== 'tunnel') taken.push([p.x, p.z, 7]) })

  // Track. `edge` gives a point beside the line, in world space.
  const edge = (i: number, side: number, up: number) => { const p = pts[at(i)], d = dir[at(i)]; return [p.x - d.z * side, y[at(i)] + up, p.z + d.x * side] }
  walls.at(0, 0, 0)
  for (let i = 0; i < n; i++) {
    if (kind[i] === 'tunnel' && kind[at(i + 1)] === 'tunnel') continue
    const strip = (a: number, ya: number, b: number, yb: number, c: string) => walls.quad(edge(i, b, yb), edge(i, a, ya), edge(i + 1, a, ya), edge(i + 1, b, yb), c)
    strip(-2.1, -0.3, 2.1, -0.3, i % 2 ? '#9c8f7c' : '#a89a86'); strip(-3.2, -1.6, -2.1, -0.3, '#8f8371'); strip(2.1, -0.3, 3.2, -1.6, '#8f8371')
    for (const s of [-0.85, 0.85]) { strip(s - 0.1, 0, s + 0.1, 0, '#c3c7ca'); strip(s - 0.1, -0.24, s - 0.1, 0, '#6d5a4e'); strip(s + 0.1, 0, s + 0.1, -0.24, '#6d5a4e') }
    const yaw = Math.atan2(-dir[i].z, dir[i].x)
    for (const k of [0, 0.5]) { const p = pts[i].clone().lerp(pts[at(i + 1)], k); walls.at(p.x, mix(y[i], y[at(i + 1)], k), p.z, yaw); walls.box(0, -0.3, 0, 0.5, 0.14, 2.9, '#6b5242') } walls.at(0, 0, 0)
  }
  // Bridges on slim arches.
  for (let i = 0; i < n; i++) {
    if (kind[i] !== 'bridge') continue
    const a = at(i - 1), start = kind[a] !== 'bridge'
    for (const s of [-1, 1]) { walls.quad(edge(i, s * 3.4, -1.4), edge(i + 1, s * 3.4, -1.4), edge(i + 1, s * 3.4, 0.7), edge(i, s * 3.4, 0.7), '#cbb997'); walls.quad(edge(i, s * 3.4, 0.7), edge(i + 1, s * 3.4, 0.7), edge(i + 1, s * 2.9, 0.7), edge(i, s * 2.9, 0.7), '#e2d4b4'); walls.quad(edge(i, s * 2.9, 0.7), edge(i + 1, s * 2.9, 0.7), edge(i + 1, s * 2.9, -0.4), edge(i, s * 2.9, -0.4), '#bba987') }
    if (!start && i % 5) continue
    const yaw = Math.atan2(-dir[i].z, dir[i].x), foot = Math.min(ground[i], ground[at(i + 1)]) - 5
    walls.at(pts[i].x, 0, pts[i].z, yaw); walls.box(0, foot, 0, 3, y[i] - 9 - foot, 6, '#c2af8c'); walls.box(0, y[i] - 9.6, 0, 3.6, 0.8, 6.6, '#a99676'); walls.box(0, y[i] - 9, 0, 2.4, 7.8, 5.9, '#c8b594'); walls.at(0, 0, 0)
  }
  for (let i = 0; i < n; i++) if (kind[i] === 'bridge') { // Arch faces between the piers.
    const f0 = (i % 5) / 5, f1 = f0 + 0.2, drop = (f: number) => -1.4 - 7.6 * (1 - Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2)))
    for (const s of [-1, 1]) walls.quad(edge(i, s * 3, drop(f0)), edge(i + 1, s * 3, drop(f1)), edge(i + 1, s * 3, -1.4), edge(i, s * 3, -1.4), i % 2 ? '#cfbd9b' : '#c6b390')
    walls.quad(edge(i, -3, drop(f0)), edge(i + 1, -3, drop(f1)), edge(i + 1, 3, drop(f1)), edge(i, 3, drop(f0)), '#9d8a6d')
  }
  // Tunnel mouths.
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    if (kind[i] !== 'tunnel' || kind[at(i + s)] === 'tunnel') continue
    const p = pts[at(i + s)], d = dir[at(i + s)], out = Math.atan2(d.x * s, d.z * s)
    walls.at(p.x, y[at(i + s)], p.z, out)
    for (const u of [-1, 1]) walls.box(u * 4.6, -4, -1.5, 3.6, 11.4, 5, '#b9a685'); walls.box(0, 5.9, -1.5, 12.8, 3.4, 5, '#c8b594'); walls.box(0, 9.3, -1.5, 13.8, 0.8, 5.8, '#e2d4b4')
    for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI; walls.box(Math.cos(a) * 3.1, 2.9 + Math.sin(a) * 3.1, 1.1, 0.95, 0.95, 0.5, k % 2 ? '#e2d4b4' : '#a99676') }
    walls.quad([-2.9, -0.4, 0.6], [2.9, -0.4, 0.6], [2.9, 6, 0.6], [-2.9, 6, 0.6], '#17181f')
  }

  // Platform, canopy, lamps and benches, on the side toward the town.
  const P = pts[stop], D = dir[stop], side = -D.z * -P.x + D.x * (300 - P.z) > 0 ? 1 : -1
  const face = Math.atan2(D.z * side, -D.x * side), Y = y[stop]
  const place = (u: number, v: number) => ({ x: P.x + D.x * u - D.z * side * v, z: P.z + D.z * u + D.x * side * v })
  {
    const c = place(0, 5.1); walls.at(c.x, Y, c.z, face); walls.box(0, -4, 0, 58, 5, 5.4, '#cdbb9b'); walls.box(0, 1, 2.4, 58, 0.06, 0.5, '#f3e9d2')
    for (let k = -3; k <= 3; k++) { walls.box(k * 6.4, 1, -1, 0.26, 3.6, 0.26, '#3f6f68'); walls.box(k * 6.4, 4.3, 0, 0.2, 0.2, 4, '#3f6f68') }
    for (let k = -10; k < 10; k++) { const u = k * 2.1; walls.quad([u, 4.4, 2.5], [u + 2.1, 4.4, 2.5], [u + 2.1, 5.3, -2.6], [u, 5.3, -2.6], k % 2 ? '#f3e9d2' : '#4d8a84'); walls.quad([u, 3.95, 2.5], [u + 2.1, 3.95, 2.5], [u + 2.1, 4.4, 2.5], [u, 4.4, 2.5], k % 2 ? '#4d8a84' : '#f3e9d2') }
    for (const u of [-26, -20, 20, 26]) { walls.box(u, 1, -1.8, 0.16, 3.6, 0.16, '#33413f'); panes.at(c.x, Y, c.z, face); panes.box(u, 4.6, -1.8, 0.6, 0.7, 0.6, '#ffe9a8') } for (const u of [-9, 0, 9]) { walls.box(u, 1.4, -1.6, 2.4, 0.14, 0.6, '#8a5a35'); walls.box(u, 1.5, -1.9, 2.4, 0.7, 0.12, '#8a5a35') }
  }
  const b = place(0, 13.2)
  taken.push([P.x, P.z, 26])

  // Distance along the line at time t. The train stops at the station once each lap.
  const ramp = (2 * BRAKE) / SPEED, cruise = (len - 2 * BRAKE) / SPEED, lap = 2 * ramp + cruise + DWELL, nose = 30
  const travel = (t: number) => {
    const laps = Math.floor(t / lap), u = t - laps * lap, acc = SPEED / ramp
    const s = u < ramp ? 0.5 * acc * u * u : u < ramp + cruise ? BRAKE + SPEED * (u - ramp) : u < 2 * ramp + cruise ? len - 0.5 * acc * (2 * ramp + cruise - u) ** 2 : len
    return laps * len + s + stop * STEP + nose
  }
  const point = (s: number, out: Vector3) => { const f = s / STEP, i = Math.floor(f), k = f - i, p = pts[at(i)], q = pts[at(i + 1)]; return out.set(mix(p.x, q.x, k), mix(y[at(i)], y[at(i + 1)], k), mix(p.z, q.z, k)) }
  return { station: { ...b, yaw: face }, travel, point, hidden: (s: number) => kind[at(Math.floor(s / STEP))] === 'tunnel', kind, y, pts }
}

/** A teal and brass steam engine, its tender, and six plum and cream coaches with lit windows. */
export function buildTrain(rail: Railway, solid: Material, glass: Material) {
  const root = new Group()
  // Shapes face +z, with the rails at y = 0.
  const N = 32
  const wheels = (b: Builder, z: number, r: number) => {
    for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
      const p = (k: number, R: number, x = 1.02) => { const a = (k / N) * 6.2832; return [s * x, r + Math.sin(a) * R, z + Math.cos(a) * R] }, q = (a: number[], c: number[], d: number[], e: number[], col: string) => (s > 0 ? b.quad(d, c, a, e, col) : b.quad(a, c, d, e, col))
      q(p(i, r), p(i + 1, r), p(i + 1, r * 0.82), p(i, r * 0.82), '#2b3033'); q(p(i, r, 0.9), p(i + 1, r, 0.9), p(i + 1, r), p(i, r), '#53595c')
      b.tri([s * 0.96, r, z], p(i, r * 0.84, 0.96), p(i + 1, r * 0.84, 0.96), i % 4 ? '#1d2224' : '#b8483a'); b.tri([s * 1.05, r, z], p(i, r * 0.24, 1.05), p(i + 1, r * 0.24, 1.05), '#d9a548')
    }
  }
  const barrel = (b: Builder, z0: number, z1: number, r: number, yy: number, c: string) => { for (let i = 0; i < N; i++) { const p = (k: number, z: number) => { const a = (k / N) * 6.2832; return [Math.cos(a) * r, yy + Math.sin(a) * r, z] }; b.quad(p(i, z1), p(i, z0), p(i + 1, z0), p(i + 1, z1), c); b.tri([0, yy, z1], p(i, z1), p(i + 1, z1), c) } }
  const E = new Builder(), Eg = new Builder(), T = new Builder(), C = new Builder(), Cg = new Builder(), TEAL = '#2f7a78', BRASS = '#d9a548', PLUM = '#74466f', CREAM = '#f3e6c8'
  E.box(0, 0.85, 0, 2.5, 0.5, 10.4, '#3a4446'); barrel(E, -1.2, 4.3, 1.18, 2.55, TEAL); barrel(E, 4.3, 4.9, 1.24, 2.55, '#33393c'); for (const z of [-0.6, 1.4, 3.3]) barrel(E, z, z + 0.16, 1.22, 2.55, BRASS)
  E.tube(0, 3.5, 4, 0.34, 0.5, 1.5, '#33393c', 28); E.tube(0, 5, 4, 0.58, 0.58, 0.16, BRASS, 28); E.tube(0, 3.6, 1.9, 0.45, 0.32, 0.65, BRASS, 28); E.tube(0, 3.6, 0.2, 0.4, 0.36, 0.5, TEAL, 28)
  E.box(0, 1.3, -3, 2.9, 2.6, 3.4, TEAL); E.box(0, 3.9, -3, 0.2, 0.9, 3.4, TEAL); for (const x of [-1.35, 1.35]) for (const z of [-4.6, -1.4]) E.box(x, 3.9, z, 0.2, 1, 0.2, TEAL); E.box(0, 4.8, -3.1, 3.3, 0.28, 4.2, CREAM); E.box(0, 3.75, -3, 3, 0.16, 3.5, BRASS)
  E.quad([-1.2, 0.35, 5.3], [1.2, 0.35, 5.3], [1.2, 1.3, 4.9], [-1.2, 1.3, 4.9], '#c4573f'); Eg.box(0, 3.85, 4.75, 0.6, 0.6, 0.4, '#ffe9a8'); Eg.box(0, 4, -3, 2.7, 0.7, 3, '#40627e')
  for (const z of [3.6, 2.4]) wheels(E, z, 0.5); for (const z of [0.9, -0.9, -2.7]) wheels(E, z, 0.85); for (const s of [-1, 1]) {
    E.box(s * 1.12, 0.85, -0.9, 0.1, 0.16, 4.2, BRASS); E.box(s * 1.2, 0.72, 1.6, 0.08, 0.12, 2.6, '#c9ced0'); E.box(s * 1.05, 0.55, 3.1, 0.6, 0.62, 1.3, '#2c4a4c'); E.box(s * 1.05, 0.5, 3.75, 0.66, 0.72, 0.1, BRASS)
    // Running board, handrail, pipes and rivets.
    E.box(s * 1.2, 1.42, 1.6, 0.55, 0.07, 6.2, '#26393b'); E.limb([s * 1.24, 3, -1.2], [s * 1.24, 3, 4.6], 0.035, 0.035, BRASS, 6); for (let z = -1; z < 4.8; z += 1.1) E.limb([s * 1.1, 2.95, z], [s * 1.25, 3, z], 0.03, 0.03, BRASS, 5)
    E.limb([s * 1.05, 2, 4.2], [s * 1.2, 1.5, 0.2], 0.06, 0.06, '#b87b45', 6); for (let k = 0; k < 14; k++) E.blob(s * 1.46, 1.5 + (k % 2) * 2.2, -4.55 + Math.floor(k / 2) * 0.5, 0.035, BRASS, BRASS, 1, 0, 0)
    E.quad([s * 1.47, 1.7, -3 + s * 1.2], [s * 1.47, 1.7, -3 - s * 1.2], [s * 1.47, 3.4, -3 - s * 1.2], [s * 1.47, 3.4, -3 + s * 1.2], '#38908c'); E.box(s * 0.85, 0.75, 5.25, 0.3, 0.3, 0.5, '#33393c'); E.blob(s * 0.85, 0.9, 5.55, 0.22, '#53595c', '#33393c', 1, 3, 0)
  }
  barrel(E, 4.9, 4.98, 0.95, 2.55, '#454c50'); E.box(0, 2.5, 5, 1.5, 0.08, 0.06, BRASS); E.box(0, 1.8, 5, 0.08, 1.5, 0.06, BRASS)
  T.box(0, 0.9, 0, 2.7, 2.2, 6.4, TEAL); T.box(0, 3.1, 0, 2.85, 0.16, 6.6, BRASS); for (let i = 0; i < 7; i++) T.blob(Math.sin(i * 2.4) * 0.7, 3.2, (i - 3) * 0.8, 0.75, '#4a4a50', '#26262b', 0.7); for (const z of [-2.2, -0.9, 0.9, 2.2]) wheels(T, z, 0.5)
  C.box(0, 0.8, 0, 2.9, 1.5, 11, PLUM); C.box(0, 2.3, 0, 2.86, 1.7, 10.94, CREAM); C.box(0, 2.24, 0, 3, 0.12, 11.1, BRASS); C.box(0, 4, 0, 3.15, 0.25, 11.3, '#5a6b70'); C.box(0, 4.25, 0, 2.3, 0.3, 11, '#6b7d82'); C.box(0, 0.9, 0, 0.6, 0.5, 12.6, '#33393c')
  for (const z of [-4, -2.8, 2.8, 4]) wheels(C, z, 0.45); for (const s of [-1, 1]) for (let k = -4; k <= 4; k++) { const z = k * 1.18, a = [s * 1.46, 2.55, z - s * -0.42], q = [s * 1.46, 2.55, z - s * 0.42]; Cg.quad(a, q, [q[0], 3.7, q[2]], [a[0], 3.7, a[2]], '#40627e'); C.box(s * 1.44, 2.46, z, 0.1, 0.09, 0.96, BRASS); C.box(s * 1.44, 3.7, z, 0.1, 0.09, 0.96, BRASS); C.box(s * 1.45, 1, z + 0.59, 0.05, 2.95, 0.07, '#5d3659') }

  const mesh = (b: Builder, m: Material) => { const o = new Mesh(b.build(), m); o.castShadow = o.receiveShadow = true; return o }
  const engine = new Group(); engine.add(mesh(E, solid), mesh(Eg, glass)); const tender = mesh(T, solid); root.add(engine, tender)
  const inst = (g: BufferGeometry, m: Material, c: number) => { const o = new InstancedMesh(g, m, c); o.frustumCulled = false; root.add(o); return o }
  const COACHES = 6, coach = inst(C.build(), solid, COACHES), lit = inst(Cg.build(), glass, COACHES); coach.castShadow = true
  const PUFFS = 40, steam = inst(new IcosahedronGeometry(1, 8), paint({ vertex: 'transformed+=normal*(f3(position*1.7+instanceMatrix[3].xyz*.12)-.5)*.75;', color: '#fbf7ef', scale: 0.8, strength: 0.18 }), PUFFS)

  const a = new Vector3(), b = new Vector3(), o = new Object3D(), head = new Vector3()
  const pose = (s: number, half: number, to: Object3D) => { rail.point(s - half, a); rail.point(s + half, b); to.position.copy(a).add(b).multiplyScalar(0.5); to.lookAt(b.x * 2 - to.position.x, b.y * 2 - to.position.y, b.z * 2 - to.position.z) }
  return {
    root,
    /** Where the engine is now, for its sound. */
    head,
    update(t: number) {
      const s = rail.travel(t); pose(s, 3.4, engine); head.copy(engine.position); pose(s - 9.6, 2.4, tender)
      for (let i = 0; i < COACHES; i++) { pose(s - 19.4 - i * 12.4, 4, o); o.scale.setScalar(1); o.updateMatrix(); coach.setMatrixAt(i, o.matrix); lit.setMatrixAt(i, o.matrix) }
      coach.instanceMatrix.needsUpdate = lit.instanceMatrix.needsUpdate = true
      // Each puff leaves the chimney where the engine was, then rises, swells and thins away.
      const every = 0.14
      for (let i = 0; i < PUFFS; i++) {
        const age = (t % every) + i * every, k = Math.floor(t / every) - i, from = rail.travel(t - age) + 4, life = age / (PUFFS * every), wob = Math.sin(k * 12.9)
        rail.point(from, o.position); o.position.y += 5.4 + age * 1.9 + life * 2; o.position.x += wob * (0.3 + age * 0.5) + age * 0.7; o.position.z += Math.cos(k * 7.3) * (0.3 + age * 0.45); o.rotation.set(k, k * 2, 0)
        o.scale.setScalar(rail.hidden(from) ? 0.001 : (0.95 + life * 2.6) * smooth(1, 0.55, life) * (0.8 + 0.3 * wob)); o.updateMatrix(); steam.setMatrixAt(i, o.matrix)
      }
      steam.instanceMatrix.needsUpdate = true
    },
  }
}
