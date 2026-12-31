import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Matrix4, Vector3 } from 'three'

/** Collects coloured, flat-shaded shapes into one geometry, so a whole town is a single draw call. */
export class Builder {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private m = new Matrix4()
  private c = new Color()
  /** Places the following shapes at a point, turned around the vertical axis. */
  at(x: number, y: number, z: number, yaw = 0) { this.m.makeRotationY(yaw).setPosition(x, y, z); return this }
  tri(a: number[], b: number[], c: number[], color: string | Color) {
    const [p, q, r] = [a, b, c].map((v) => new Vector3(v[0], v[1], v[2]).applyMatrix4(this.m))
    const n = q.clone().sub(p).cross(r.clone().sub(p)).normalize()
    this.c.set(color)
    for (const v of [p, q, r]) { this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.col.push(this.c.r, this.c.g, this.c.b) }
  }
  quad(a: number[], b: number[], c: number[], d: number[], color: string | Color) { this.tri(a, b, c, color); this.tri(a, c, d, color) }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string | Color) {
    const X = x - w / 2, x2 = x + w / 2, y2 = y + h, Z = z - d / 2, z2 = z + d / 2
    this.quad([X, y, z2], [x2, y, z2], [x2, y2, z2], [X, y2, z2], color)
    this.quad([x2, y, Z], [X, y, Z], [X, y2, Z], [x2, y2, Z], color)
    this.quad([x2, y, z2], [x2, y, Z], [x2, y2, Z], [x2, y2, z2], color)
    this.quad([X, y, Z], [X, y, z2], [X, y2, z2], [X, y2, Z], color)
    this.quad([X, y2, z2], [x2, y2, z2], [x2, y2, Z], [X, y2, Z], color)
  }
  /** Round tower, cone or dome slice. */
  tube(x: number, y: number, z: number, r1: number, r2: number, h: number, color: string | Color, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2
      const p = (t: number, r: number, yy: number) => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r]
      this.quad(p(b, r1, y), p(a, r1, y), p(a, r2, y + h), p(b, r2, y + h), color)
      if (r2 > 0.01) this.tri([x, y + h, z], p(b, r2, y + h), p(a, r2, y + h), color)
    }
  }
  /** A smooth tapered limb between two points. */
  limb(a: number[], b: number[], r1: number, r2: number, color: string, n = 10) {
    const A = new Vector3(...a), B = new Vector3(...b), d = B.clone().sub(A).normalize()
    const u = new Vector3(1, 0, 0).cross(d).normalize(), w = d.clone().cross(u); this.c.set(color)
    const put = (P: Vector3, r: number, t: number) => { const o = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)), q = P.clone().addScaledVector(o, r); this.pos.push(q.x, q.y, q.z); this.nor.push(o.x, o.y, o.z); this.col.push(this.c.r, this.c.g, this.c.b) }
    for (let i = 0; i < n; i++) { const s = (i / n) * 6.2832, e = ((i + 1) / n) * 6.2832; put(A, r1, s); put(A, r1, e); put(B, r2, e); put(A, r1, s); put(B, r2, e); put(B, r2, s) }
    this.blob(b[0], b[1], b[2], r2, color, color, 1, 2, 0)
  }
  /** Rounded foliage. Normals follow the whole crown, so leaves shade as one soft mass. */
  blob(x: number, y: number, z: number, r: number, light: string, dark: string, squash = 0.85, detail = 1, wobble = 0.13) {
    const g = new IcosahedronGeometry(1, detail), p = g.attributes.position, L = new Color(light), D = new Color(dark)
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i)
      const k = 1 + wobble * Math.sin(v.x * 7 + x * 3) * Math.cos(v.z * 6 + v.y * 5 + y)
      const w = new Vector3(x + v.x * r * k, y + v.y * r * k * squash, z + v.z * r * k)
      const n = v.clone().multiplyScalar(0.7).add(new Vector3(x, 0.15, z).multiplyScalar(0.25)).normalize()
      this.c.copy(D).lerp(L, Math.min(1, Math.max(0, v.y * 0.6 + 0.5)))
      this.pos.push(w.x, w.y, w.z); this.nor.push(n.x, n.y, n.z); this.col.push(this.c.r, this.c.g, this.c.b)
    }
    g.dispose()
  }
  /** Loose leaves over a round crown, which break up its outline like dabs of a brush. */
  leaves(x: number, y: number, z: number, r: number, light: string, dark: string, count: number, rand: () => number, size = 0.5) {
    const L = new Color(light), D = new Color(dark)
    for (let i = 0; i < count; i++) {
      const h = 1 - ((i + 0.5) / count) * 1.8, a = i * 2.4, q = Math.sqrt(1 - h * h), n = new Vector3(Math.cos(a) * q, h, Math.sin(a) * q)
      const c = n.clone().multiplyScalar(r * (0.92 + rand() * 0.2)); c.y *= 0.85; c.add(new Vector3(x, y, z))
      const u = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize(), w = n.clone().cross(u).addScaledVector(n, rand() - 0.2).normalize()
      this.c.copy(D).lerp(L, Math.min(1, Math.max(0, h * 0.5 + 0.35 + rand() * 0.4)))
      const N = n.multiplyScalar(0.7).add(new Vector3(x, 0.4, z).multiplyScalar(0.25)).normalize(), s = size * (0.7 + rand() * 0.7)
      for (const t of [0, 2.3, 4.1]) { const p = c.clone().addScaledVector(u, Math.cos(t) * s).addScaledVector(w, Math.sin(t) * s); this.pos.push(p.x, p.y, p.z); this.nor.push(N.x, N.y, N.z); this.col.push(this.c.r, this.c.g, this.c.b) }
    }
  }
  /** One needle or leaf with a chosen normal, so that a whole tree shades as one form. */
  leaf(pts: number[][], n: number[], color: Color) { for (const p of pts) { this.pos.push(...p); this.nor.push(...n); this.col.push(color.r, color.g, color.b) } }
  /** The shapes split over a square grid, so that the parts out of sight are skipped. */
  tiles(size: number) {
    const groups = new Map<string, number[]>()
    for (let i = 0; i < this.pos.length; i += 9) { const k = Math.floor(this.pos[i] / size) + ',' + Math.floor(this.pos[i + 2] / size), g = groups.get(k); if (g) g.push(i); else groups.set(k, [i]) }
    return [...groups.values()].map((list) => {
      const g = new BufferGeometry()
      for (const [name, from] of [['position', this.pos], ['normal', this.nor], ['color', this.col]] as const) { const d = new Float32Array(list.length * 9); list.forEach((i, j) => { for (let k = 0; k < 9; k++) d[j * 9 + k] = from[i + k] }); g.setAttribute(name, new BufferAttribute(d, 3)) }
      return g
    })
  }
  build() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    return g
  }
}
