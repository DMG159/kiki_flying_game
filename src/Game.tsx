import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, HalfFloatType, Mesh, PerspectiveCamera, RepeatWrapping, SphereGeometry, Vector3, WebGLRenderTarget, type DirectionalLight, type Group, type HemisphereLight } from 'three'
import { trainSound, wind } from './audio'
import { pipeline } from './fx'
import { mirror, shadeIsland } from './views'
import { readInput } from './input'
import { damp, mix, smooth } from './noise'
import { MOODS, NEAR, SUN, setMood, skyBakeMaterial, skyMaterial, time, type MoodName } from './paint'
import { LEVELS, governor } from './quality'
import { Rider } from './Rider'
import { solidTop } from './terrain'
import { buildWorld } from './world'

// `?hold=1` keeps full sharpness, for screenshots on slow machines.
const keepSharp = new URLSearchParams(location.search).has('hold')
// `?time=60` moves the world's clock on, to catch the train at a chosen place.
const startAt = Number(new URLSearchParams(location.search).get('time')) || 0
// `?ride=1` keeps her beside the engine, also for checking.
const ride = new URLSearchParams(location.search).has('ride')
// `?level=0` to `5` holds one detail setting.
const asked = new URLSearchParams(location.search).get('level')
const coarse = matchMedia('(pointer: coarse)').matches

/** Flight state. Kept outside React, because it changes every frame. */
export const flight = { pos: new Vector3(-455, 96, -70), yaw: -2.2, pitch: 0, roll: 0, speed: 24, turn: 0, near: 0 }

export function Game({ mood, playing, facing }: { mood: MoodName; playing: boolean; facing: boolean }) {
  const { gl, scene, camera, setDpr } = useThree()
  const world = useMemo(buildWorld, [])
  const rider = useRef<Group>(null), sun = useRef<DirectionalLight>(null), fill = useRef<HemisphereLight>(null)
  const gfx = useMemo(() => {
    const sky = new WebGLRenderTarget(2048, 1024, { type: HalfFloatType, depthBuffer: false }); sky.texture.wrapS = RepeatWrapping
    const dome = new Mesh(new SphereGeometry(10, 48, 32), skyMaterial(sky.texture)); dome.frustumCulled = false; dome.renderOrder = 10
    return { sky, dome, bake: skyBakeMaterial(), fx: pipeline(gl), mirror: mirror(gl, scene, world.sea) }
  }, [])
  const look = useRef({ pos: new Vector3(), at: new Vector3(), roll: 0, fresh: true, blur: 0, orbit: 2.6, train: new Vector3() })
  const perf = useRef({ frame: 0, held: 0, q: governor(asked ? Number(asked) : coarse ? 4 : 0, coarse) })

  useEffect(() => {
    setMood(mood); const m = MOODS[mood]
    sun.current!.color.set(m.light); sun.current!.intensity = m.power
    fill.current!.color.set(m.sky); fill.current!.groundColor.set(m.ground); fill.current!.intensity = m.fill
    world.tint(new Color(m.light).multiplyScalar(m.power * 0.22).add(new Color(m.sky).multiplyScalar(m.fill * 0.24)))
    gfx.fx.draw(gfx.bake, gfx.sky); shadeIsland(gl, scene); gl.setRenderTarget(null)
  }, [mood])

  const sharpen = () => setDpr(Math.min(devicePixelRatio, LEVELS[perf.current.q.level].px / Math.min(innerWidth, innerHeight)))
  useEffect(() => { sharpen(); gl.shadowMap.autoUpdate = false; addEventListener('resize', sharpen); return () => removeEventListener('resize', sharpen) }, [])

  useFrame((state, delta) => {
    const q = perf.current, raw = delta + q.held
    if (q.q.halve && raw < 1 / 70) { q.held = raw; return }
    q.held = 0; q.frame++
    if (!document.hidden && !keepSharp && !asked && q.q.frame(raw)) sharpen()
    const detail = LEVELS[q.q.level]
    const dt = Math.min(raw, 0.05), t = state.clock.elapsedTime + startAt, f = flight, cam = camera as PerspectiveCamera
    time.value = t
    const c = playing ? readInput() : { x: Math.sin(t * 0.13) * 0.22, y: 0, boost: false, slow: false }

    // Steering. Far out at sea, a breeze turns her gently back toward the island.
    let steer = c.x
    const out = Math.hypot(f.pos.x, f.pos.z)
    if (out > 1150) {
      const home = Math.atan2(f.pos.x, f.pos.z), off = Math.atan2(Math.sin(home - f.yaw), Math.cos(home - f.yaw))
      if (Math.abs(off) > 0.5) steer = mix(steer, -Math.sign(off), smooth(1150, 1450, out))
    }
    f.turn = damp(f.turn, steer, 4.5, dt)
    f.speed = damp(f.speed, c.boost ? 68 : c.slow ? 7 : 25, c.boost ? 1.6 : 1.9, dt)
    f.yaw -= f.turn * dt * (f.speed > 45 ? 0.95 : 1.2)
    const ceiling = 1 - smooth(480, 560, f.pos.y)
    f.pitch = damp(f.pitch, c.y * (c.y > 0 ? 0.85 * ceiling : 0.95), 3.2, dt)
    f.roll = damp(f.roll, -f.turn * (0.75 + f.speed * 0.004), 5, dt)

    // Movement. Low things push her up; tall walls make her slide along them and climb.
    const cp = Math.cos(f.pitch), v = f.speed * dt, p = f.pos, gap = 1.6
    const dx = -Math.sin(f.yaw) * cp * v, dz = -Math.cos(f.yaw) * cp * v
    p.y += Math.sin(f.pitch) * v
    const open = (x: number, z: number) => solidTop(x, z) + gap - p.y < 5
    if (open(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz }
    else { if (open(p.x + dx, p.z)) p.x += dx; else if (open(p.x, p.z + dz)) p.z += dz; p.y += 22 * dt; f.speed = damp(f.speed, 9, 5, dt) }
    const ahead = 0.35 * f.speed, fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw)
    const soft = Math.max(solidTop(p.x, p.z), Math.min(solidTop(p.x + fx * ahead, p.z + fz * ahead), p.y + 4)) + gap
    if (p.y < soft) { p.y = damp(p.y, soft, 7, dt); f.pitch = Math.max(f.pitch, damp(f.pitch, 0.1, 5, dt)) }
    p.y = Math.max(p.y, solidTop(p.x, p.z) + 0.7)

    const r = rider.current!
    r.position.copy(p); r.position.y += Math.sin(t * 1.7) * 0.1
    r.rotation.set(f.pitch * 0.85, f.yaw, f.roll, 'YXZ')

    // Chase camera: it trails, swings wide on turns and leans with her.
    const L = look.current, fast = smooth(28, 66, f.speed), tall = cam.aspect < 1
    // The title and the "See her" view swing around to her face.
    L.orbit = damp(L.orbit, !playing ? 2.62 : facing ? 2.9 : 0, 2.6, dt)
    if (keepSharp && playing && !facing) L.orbit = 0
    const o = smooth(0, 2.6, L.orbit)
    const back = (tall ? 6.6 : 5.6) + fast * 1.2 - o * (tall ? 2.3 : 1.9), lag = f.yaw + f.turn * 0.22 + L.orbit + (tall ? 0.2 : 0.34) * (1 - o), up = mix(1.55 - f.pitch * 2.2, 0.75, o)
    const want = new Vector3(p.x + Math.sin(lag) * back, p.y + up, p.z + Math.cos(lag) * back)
    want.y = Math.max(want.y, Math.min(solidTop(want.x, want.z), p.y + 5) + 0.7)
    const far = 7 * (1 - o), at = new Vector3(p.x + fx * far, p.y + mix(0.75 + Math.sin(f.pitch) * 6, tall ? 0.1 : 0.55, o), p.z + fz * far)
    if (L.fresh) { L.pos.copy(want); L.at.copy(at); L.fresh = false }
    // Follow relative to her movement, so that speed alone does not stretch the distance.
    L.pos.x += dx; L.pos.z += dz; L.at.x += dx; L.at.z += dz
    const e = 1 - Math.exp(-6 * dt); L.pos.lerp(want, e); L.at.lerp(at, 1 - Math.exp(-9 * dt))
    L.roll = damp(L.roll, f.roll * 0.42, 4, dt)
    cam.position.copy(L.pos); cam.up.set(0, 1, 0); cam.lookAt(L.at); cam.rotateZ(L.roll * (1 - 2 * o))
    cam.fov = mix(tall ? 74 : 60, 50, o) + fast * 15; cam.updateProjectionMatrix(); cam.updateMatrixWorld()

    // Shadows cover the area around her; snapping stops them from shimmering. They are redrawn every few frames.
    const s = sun.current!, snap = 2
    if (q.frame % detail.shadowEvery === 0 || q.frame < 5) {
      s.target.position.set(Math.round((p.x + fx * 60) / snap) * snap, Math.round(p.y / 8) * 8 - 20, Math.round((p.z + fz * 60) / snap) * snap)
      s.position.copy(s.target.position).addScaledVector(SUN, 320); s.target.updateMatrixWorld(); NEAR.copy(s.target.position)
      gl.shadowMap.needsUpdate = true
    }

    const above = p.y - solidTop(p.x, p.z)
    world.update(t, dt, p, detail, above); wind(f.speed, t)
    const engine = world.train.head, gone = engine.distanceTo(p); trainSound(gone, engine.distanceTo(L.train) / dt, t); L.train.copy(engine)
    if (ride) { p.set(engine.x + 9, engine.y + 7, engine.z + 26); f.yaw = 0.25; L.fresh = true }

    // Paint the frame: the sea's reflection, the scene, then light and brush.
    const close = 1 - smooth(4, 70, above)
    L.blur = damp(L.blur, (1 - o) * fast * (0.05 + 0.055 * close), 5, dt)
    const sc = new Vector3().copy(p).project(cam), focus = sc.multiplyScalar(0.5).addScalar(0.5)
    const target = gfx.fx.target(detail)
    gfx.mirror(cam, target, detail.mirror, world.meadows, world.simpleWoods)
    gl.setRenderTarget(target); gl.render(scene, cam)
    gfx.fx.paint(detail, cam, focus, 1 + 1.4 * o, L.blur, MOODS[mood].night === 1 ? 0.35 : 1)
  }, 1)

  return (
    <>
      <primitive object={gfx.dome} />
      <primitive object={world.root} />
      <hemisphereLight ref={fill} />
      <directionalLight ref={sun} castShadow shadow-mapSize={coarse ? [2048, 2048] : [4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={coarse ? 0.35 : 0.18} shadow-radius={1.6}
        shadow-camera-left={-160} shadow-camera-right={160} shadow-camera-top={160} shadow-camera-bottom={-160} shadow-camera-near={10} shadow-camera-far={700} />
      <group ref={rider}><Rider motion={flight} /></group>
    </>
  )
}
