import { DoubleSide, HalfFloatType, Matrix4, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Plane, Vector3, Vector4, WebGLRenderTarget, type Mesh, type Object3D, type Scene, type ShaderMaterial, type WebGLRenderer } from 'three'
import { SUN, farMatrix, farShadow } from './paint'

/** Draws the shadow of everything that stands still on the island, once for each time of day. */
export function shadeIsland(gl: WebGLRenderer, scene: Scene) {
  const cam = new OrthographicCamera(-1050, 1050, 1050, -1050, 100, 3700), seen = new Map<Object3D, boolean>()
  cam.position.copy(SUN).multiplyScalar(1900); cam.lookAt(0, 0, 0); cam.updateMatrixWorld()
  scene.traverse((o) => { if ((o as Mesh).isMesh || (o as unknown as { isPoints?: boolean }).isPoints) { seen.set(o, o.visible); o.visible = !!o.userData.still } })
  const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false
  scene.overrideMaterial = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })
  gl.setRenderTarget(farShadow); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null)
  scene.overrideMaterial.dispose(); scene.overrideMaterial = null; gl.shadowMap.autoUpdate = auto; seen.forEach((v, o) => { o.visible = v })
  farMatrix.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
}

/** Draws the world upside down for the sea to reflect. */
export function mirror(gl: WebGLRenderer, scene: Scene, sea: Mesh) {
  const to = new WebGLRenderTarget(4, 4, { type: HalfFloatType }), cam = new PerspectiveCamera(), turn = new Matrix4(), at = new Vector3(), plane = new Plane(), clip = new Vector4(), q = new Vector4(), u = (sea.material as ShaderMaterial).uniforms
  return (eye: PerspectiveCamera, frame: WebGLRenderTarget, size: number, hide: Object3D[], simple: (on: boolean) => void) => {
    // High above the sea the painted sky colour is enough.
    const on = size > 0 && eye.position.y < 260; u.uMirrorOn.value = on ? 1 : 0
    if (!on) return
    const w = Math.round(frame.width * size), h = Math.round(frame.height * size); if (to.width !== w || to.height !== h) to.setSize(w, h)
    const flip = (v: Vector3) => { v.y = -v.y; return v }
    turn.extractRotation(eye.matrixWorld); cam.position.copy(eye.position); flip(cam.position)
    at.set(0, 0, -1).applyMatrix4(turn).add(eye.position); flip(at); cam.up.set(0, 1, 0).applyMatrix4(turn); flip(cam.up)
    cam.lookAt(at); cam.near = eye.near; cam.far = eye.far; cam.updateMatrixWorld()
    const p = cam.projectionMatrix.copy(eye.projectionMatrix), e = p.elements
    // The mirrored view swaps left and right, which the lookup matrix carries over to the sea.
    u.uMirrorM.value.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(p).multiply(cam.matrixWorldInverse)
    // Bend the near plane to the water, so that nothing below it shows.
    plane.set(new Vector3(0, 1, 0), 0.15).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; cam.projectionMatrixInverse.copy(p).invert()
    const was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false }); sea.visible = false; simple(true); u.uMirror.value = null
    gl.setRenderTarget(to); gl.render(scene, cam)
    hide.forEach((o, i) => { o.visible = was[i] }); sea.visible = true; simple(false); u.uMirror.value = to.texture
  }
}
