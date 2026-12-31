import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, type Group } from 'three'
import { Builder } from './builder'
import { paint } from './paint'

/** A w x h sheet of cloth whose points are set every frame. */
function cloth(w: number, h: number) {
  const g = new BufferGeometry(), index: number[] = []
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, c = a + w + 1; index.push(a, c, b, b, c, c + 1) }
  g.setAttribute('position', new BufferAttribute(new Float32Array((w + 1) * (h + 1) * 3), 3)); g.setIndex(index)
  const k = new Float32Array((w + 1) * (h + 1) * 2)
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) k.set([i / w, j / h], (j * (w + 1) + i) * 2)
  g.setAttribute('uv2d', new BufferAttribute(k, 2))
  const put = (f: (u: number, v: number) => [number, number, number]) => {
    const p = g.attributes.position as BufferAttribute
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) p.setXYZ(j * (w + 1) + i, ...f(i / w, j / h))
    p.needsUpdate = true; g.computeVertexNormals()
  }
  return { g, put }
}

/** Wren: a high curly puff, a small tilted witch hat, a violet dress scattered with stars and moons, a teal capelet, striped stockings, a streaming sash, and a snowy owlet. Faces -z. */
export function Rider({ motion }: { motion: { speed: number; turn: number } }) {
  const body = useRef<Group>(null), head = useRef<Group>(null), puff = useRef<Group>(null), owl = useRef<Group>(null)
  const { solid, hat, twigs, owlGeo, puffGeo, mat, clothMats } = useMemo(() => {
    const mat = paint({ vertexColors: true, scale: 7, strength: 0.06, haze: false, side: DoubleSide })
    const b = new Builder(), h = new Builder(), t = new Builder(), o = new Builder(), r = new Builder()
    const SKIN = '#b9784f', SKIN2 = '#935838', HAIR = '#3b2620', HAIR2 = '#1c1213', VIOLET = '#7a4fb0', VIOLET2 = '#5a3790', GOLD = '#e8b84a', TEAL = '#2f8f96', TEAL2 = '#1f6673'
    // Bodice, neckline, arms reaching for the handle, and big puff sleeves.
    b.tube(0, 0.14, 0.02, 0.165, 0.15, 0.4, VIOLET, 14); b.tube(0, 0.53, 0, 0.13, 0.085, 0.045, GOLD, 14); b.tube(0, 0.56, 0, 0.06, 0.06, 0.08, SKIN2, 10)
    b.tube(0, 0.15, 0.02, 0.178, 0.172, 0.06, GOLD, 14)
    for (const s of [-1, 1]) {
      b.limb([s * 0.2, 0.46, -0.05], [s * 0.2, 0.29, -0.27], 0.05, 0.045, SKIN); b.limb([s * 0.2, 0.29, -0.27], [s * 0.08, 0.14, -0.52], 0.045, 0.037, SKIN)
      b.blob(s * 0.195, 0.475, -0.03, 0.1, '#a98ae0', VIOLET, 0.9, 5, 0); b.blob(s * 0.185, 0.41, -0.1, 0.066, GOLD, '#c08f2e', 0.7, 1, 0)
      b.blob(s * 0.075, 0.12, -0.53, 0.05, SKIN, SKIN2, 1)
      // Striped stockings and pointed boots trail behind.
      for (let i = 0; i < 8; i++) { const p = (k: number) => [s * (0.1 + k * 0.03), -k * 0.36, 0.08 + k * 0.4]; b.limb(p(i / 8), p((i + 1) / 8), 0.062, 0.06, i % 2 ? '#f3e6cf' : TEAL) }
      b.blob(s * 0.13, -0.43, 0.54, 0.085, '#4a2f5e', '#2c1b3c', 0.9, 4, 0); b.limb([s * 0.13, -0.47, 0.5], [s * 0.13, -0.53, 0.34], 0.065, 0.02, '#4a2f5e')
    }
    // Face.
    h.blob(0, 0.17, -0.02, 0.2, SKIN, '#a96a45', 0.98, 8, 0); h.blob(0, 0.15, -0.222, 0.021, '#c68860', SKIN, 0.8, 1, 0)
    for (const s of [-1, 1]) {
      h.blob(s * 0.195, 0.16, 0, 0.04, SKIN, SKIN2, 1.2)
      h.blob(s * 0.078, 0.185, -0.178, 0.038, '#fffaf4', '#fffaf4', 1.12, 2, 0); h.blob(s * 0.076, 0.184, -0.193, 0.032, '#2a1712', '#2a1712', 1.2, 2, 0); h.blob(s * 0.076 - 0.009, 0.198, -0.218, 0.008, '#ffffff', '#ffffff', 1)
      for (let i = 0; i < 9; i++) h.blob(s * (0.045 + i * 0.008), 0.246 + Math.sin(i * 0.36) * 0.008, -0.197 + i * 0.0035, 0.009, HAIR2, HAIR2, 0.6)
      h.blob(s * 0.115, 0.125, -0.153, 0.032, '#cf7a5e', '#c8735a', 0.7, 2, 0)
    }
    for (let i = -4; i <= 4; i++) h.blob(i * 0.0125, 0.095 + (i * i) * 0.0012, -0.207 + Math.abs(i) * 0.0015, 0.0085, '#9c3f45', '#8a343b', 0.8)
    // Hair swept up from the hairline, with loose curls at the temples and nape.
    h.blob(0, 0.205, 0.035, 0.205, HAIR, HAIR2, 0.98, 4)
    const curl = (x: number, y: number, z: number, r: number) => h.blob(x, y, z, r, HAIR, HAIR2, 1, 2)
    for (let i = 0; i < 26; i++) { const a = -0.35 + (i / 25) * (Math.PI + 0.7), j = Math.sin(i * 5.3) * 0.012; curl(Math.cos(a) * (0.198 + j), 0.19 + Math.sin(a) * (0.165 + j), -0.075 + j, 0.026 + (i % 3) * 0.005) }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) curl(s * (0.205 + Math.sin(i * 2.1) * 0.02), 0.17 - i * 0.026, -0.05 + Math.cos(i * 1.7) * 0.02, 0.022)
    for (let i = 0; i < 16; i++) curl(Math.sin(i * 2.4) * 0.15, 0.06 + (i % 4) * 0.02, 0.16 + Math.cos(i * 2.4) * 0.04, 0.03)
    h.tube(0, 0.375, 0.04, 0.09, 0.085, 0.045, GOLD, 14)
    // Small pointed hat, perched at a tilt on top of the puff, so it moves with her hair.
    const tilt = (y: number, r1: number, r2: number, H: number, c: string) => {
      const P = (t: number, r: number, Y: number) => { const a = (t / 36) * 6.2832, x = Math.cos(a) * r; return [x * 0.94 + Y * 0.34, Y * 0.94 - x * 0.34, Math.sin(a) * r + Y * 0.12] }
      for (let i = 0; i < 36; i++) { r.quad(P(i + 1, r1, y), P(i, r1, y), P(i, r2, y + H), P(i + 1, r2, y + H), c); r.tri(P(0, 0, y + H), P(i + 1, r2, y + H), P(i, r2, y + H), c) }
    }
    r.at(0.05, 0.27, -0.01)
    tilt(0, 0.225, 0.22, 0.014, VIOLET2); tilt(0.014, 0.13, 0.122, 0.045, GOLD); tilt(0.059, 0.122, 0.068, 0.14, VIOLET); tilt(0.199, 0.068, 0.004, 0.16, VIOLET)
    r.at(0, 0, 0)
    // The puff itself bounces.
    for (let i = 0; i < 110; i++) { const y = 1 - (i / 109) * 1.75, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, R = 0.15 + Math.sin(i * 7.7) * 0.022; r.blob(Math.cos(a) * q * R * 1.12, 0.12 + y * R, Math.sin(a) * q * R * 1.12, 0.036 + (i % 4) * 0.005, i % 5 ? HAIR : '#5a3a2c', HAIR2, 1, 2) }
    r.blob(0, 0.12, 0, 0.14, HAIR, HAIR2, 1)
    // Broom.
    const R = 0.032
    for (let i = 0; i < 12; i++) { const z = -1.35 + i * 0.2, y = (k: number) => -0.02 + 0.03 * Math.sin(k * 2.2), Z = z + 0.2; for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283, c = ((k + 1) / 6) * 6.283; t.quad([Math.cos(a) * R, y(z) + Math.sin(a) * R, z], [Math.cos(c) * R, y(z) + Math.sin(c) * R, z], [Math.cos(c) * R, y(Z) + Math.sin(c) * R, Z], [Math.cos(a) * R, y(Z) + Math.sin(a) * R, Z], '#8d5d38') } }
    for (let i = 0; i < 520; i++) {
      const a = i * 2.4, q = Math.sqrt((i % 47) / 47), L = 0.95 + ((i * 37) % 17) / 45, f = 0.29 * q, c = ['#e0b35e', '#c8913f', '#edc97a', '#b27a33'][i % 4]
      const X = Math.cos(a), Y = Math.sin(a), w = 0.011
      const p0 = [X * 0.045 * q, Y * 0.045 * q, 0.86], p1 = [X * f * 0.85, Y * f * 0.75, 1.2], p2 = [X * f * 1.05, Y * f * 0.85 - 0.03, 0.86 + L]
      t.quad([p0[0] - w, p0[1], p0[2]], [p0[0] + w, p0[1], p0[2]], [p1[0] + w, p1[1], p1[2]], [p1[0] - w, p1[1], p1[2]], c); t.tri([p1[0] - w, p1[1], p1[2]], [p1[0] + w, p1[1], p1[2]], p2, c)
      t.quad([p0[0], p0[1] - w, p0[2]], [p0[0], p0[1] + w, p0[2]], [p1[0], p1[1] + w, p1[2]], [p1[0], p1[1] - w, p1[2]], c)
    }
    t.blob(0, 0, 0.92, 0.085, '#2f8f8b', '#1f6b69', 1); t.blob(0, 0, 1.0, 0.1, '#c0503a', '#8d3527', 1)
    // Owlet.
    o.blob(0, 0.15, 0, 0.13, '#fbf8ef', '#cfd3dc', 1.2, 5, 0); o.blob(0, 0.33, -0.02, 0.105, '#ffffff', '#dfe2e8', 0.95, 5, 0)
    // Layered feathers down her back and breast.
    for (let i = 0; i < 90; i++) { const y = 0.9 - (i / 89) * 1.6, q = Math.sqrt(1 - y * y), a = i * 2.4, X = Math.cos(a) * q, Z = Math.sin(a) * q, c = [X * 0.133, 0.15 + y * 0.158, Z * 0.133], w = 0.026; o.tri([c[0] - Z * w, c[1] + 0.012, c[2] + X * w], [c[0] + Z * w, c[1] + 0.012, c[2] - X * w], [c[0] * 1.12, c[1] - 0.045, c[2] * 1.12], i % 6 ? (i % 2 ? '#f6f4ee' : '#e6e8ee') : '#b9bfcc') }
    for (const s of [-1, 1]) { o.blob(s * 0.042, 0.345, -0.098, 0.042, '#ffffff', '#e9ebf0', 1, 3, 0); o.blob(s * 0.041, 0.343, -0.136, 0.011, '#17120f', '#17120f', 1, 2, 0) } o.limb([0, 0.325, -0.125], [0, 0.3, -0.142], 0.012, 0.002, '#d99a3a', 6)
    for (const s of [-1, 1]) { o.blob(s * 0.12, 0.15, 0.03, 0.06, '#dcdfe6', '#a3a9b8', 1.8, 4, 0); o.blob(s * 0.04, 0.34, -0.115, 0.022, '#e8a92e', '#e8a92e', 1); o.tri([s * 0.03, 0.41, 0], [s * 0.085, 0.4, 0], [s * 0.08, 0.48, 0.01], '#ffffff') }
    return {
      solid: b.build(), hat: h.build(), twigs: t.build(), owlGeo: o.build(), puffGeo: r.build(), mat,
      // Stars, moons and glitter are painted by cloth coordinates, so they move with the skirt.
      clothMats: [
        paint({ color: '#7a4fb0', scale: 5, strength: 0.18, side: DoubleSide, haze: false, vertexVaryings: 'attribute vec2 uv2d;varying vec2 vK;', vertex: 'vK=uv2d;', code: `
          vec2 g=vK*vec2(10.,4.);vec2 id=floor(g);vec2 f=fract(g)-.5-(vec2(h31(vec3(id,1.)),h31(vec3(id,2.)))-.5)*.35;
          float an=atan(f.y,f.x),r=length(f),pick=h31(vec3(id,3.));
          float star=step(r,.15+.085*cos(an*5.+pick*20.)),moon=step(r,.2)*step(.19,length(f-vec2(.09,.04)));
          c=mix(c,vec3(.93,.66,.22),pick<.3?0.:pick<.75?star:moon);
          c=mix(c,vec3(.93,.66,.22),step(.94,vK.y));
          c+=step(.955,h31(floor(vec3(vK*vec2(90.,40.),1.))))*(.30+.30*sin(uTime*5.+h31(floor(vec3(vK*vec2(90.,40.),2.)))*40.));` }),
        paint({ color: '#e8b84a', scale: 5, strength: 0.25, side: DoubleSide, haze: false }),
        paint({ color: '#2f8f96', scale: 5, strength: 0.3, side: DoubleSide, haze: false }),
      ],
    }
  }, [])
  const coat = useMemo(() => cloth(72, 22), []), sash = useMemo(() => cloth(6, 36), []), cape = useMemo(() => cloth(36, 16), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime, k = Math.min(1, motion.speed / 50), turn = motion.turn
    // The skirt drapes over the broom and lift with speed.
    coat.put((u, v) => {
      const a = u * 6.283, r = 0.17 + v * (0.2 + 0.03 * Math.sin(a * 9 + 1) + 0.012 * Math.sin(a * 17)), f = Math.sin(t * (7 + k * 8) + a * 2 - v * 4) * 0.035 * v * (0.5 + k)
      return [Math.cos(a) * (r + f), 0.19 - v * (0.52 - k * 0.12) + f, 0.03 + Math.sin(a) * (r + f) * 1.1 + v * v * (0.16 + k * 0.36)]
    })
    // Sash ribbon, tied at the back of her waist.
    sash.put((u, v) => [(u - 0.5) * 0.1 + Math.sin(t * (6 + k * 7) - v * 7) * 0.12 * v - turn * v * v * 0.35 + 0.05, 0.2 + v * 0.1 * k + Math.sin(t * 5 - v * 6 + 1) * 0.08 * v - v * (1 - k) * 0.4 + (u - 0.5) * 0.07, 0.2 + v * (0.45 + k * 0.85)])
    // Short capelet across the shoulders.
    cape.put((u, v) => {
      const a = (u * 1.3 - 0.15) * Math.PI, r = 0.1 + v * 0.13, f = Math.sin(t * (6 + k * 8) + u * 9 - v * 4) * 0.03 * v * (0.4 + k)
      return [Math.cos(a) * (r + 0.02 + f), 0.58 - v * (0.24 - k * 0.06) + f, 0.02 + Math.sin(a) * r + v * v * (0.05 + k * 0.2)]
    })
    // She leans into speed, sits up when slow, and shifts her weight in the turns.
    body.current!.rotation.set(-0.12 - k * 0.34 + Math.sin(t * 1.7) * 0.025, -0.16 - turn * 0.18, turn * 0.16 + Math.sin(t * 1.1) * 0.035)
    head.current!.rotation.set(0.18 + k * 0.1 + Math.sin(t * 0.9) * 0.03, -turn * 0.5 + 0.1 + Math.sin(t * 0.37) * 0.22, turn * 0.1)
    puff.current!.rotation.set(k * 0.28 + Math.sin(t * 7) * 0.05, 0, turn * 0.16 + Math.sin(t * 4.3) * 0.05)
    owl.current!.rotation.set(-0.12, Math.sin(t * 0.5) > 0.75 ? 0.9 : 0, Math.sin(t * 2) * 0.05 + turn * 0.12)
  })
  return (
    <group>
      <mesh geometry={twigs} material={mat} castShadow />
      <group ref={body} position={[0, 0.05, 0]}>
        <mesh geometry={solid} material={mat} castShadow />
        <mesh geometry={coat.g} material={clothMats[0]} castShadow receiveShadow frustumCulled={false} />
        <mesh geometry={sash.g} material={clothMats[1]} castShadow frustumCulled={false} />
        <mesh geometry={cape.g} material={clothMats[2]} castShadow frustumCulled={false} />
        <group ref={head} position={[0, 0.64, -0.02]}>
          <mesh geometry={hat} material={mat} castShadow />
          <group ref={puff} position={[0, 0.385, 0.045]}><mesh geometry={puffGeo} material={mat} /></group>
        </group>
      </group>
      <group ref={owl} position={[0, 0.02, 0.68]}><mesh geometry={owlGeo} material={mat} castShadow /></group>
    </group>
  )
}
