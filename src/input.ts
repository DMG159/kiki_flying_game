/** One steering state, fed by touch, mouse, keyboard and gamepad. x is right, y is up. */
export const input = { x: 0, y: 0, boost: false, slow: false, stick: null as null | { ox: number; oy: number; x: number; y: number } }
const keys = new Set<string>()
const on = (...k: string[]) => k.some((c) => keys.has(c))
let id = -1

/** Left stick or d-pad steers. The right trigger or A boosts, and the left trigger or B slows. */
function gamepad() {
  const p = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard'), dead = (v = 0) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86)
  if (!p) return { x: 0, y: 0, boost: false, slow: false }
  const b = (i: number) => (p.buttons[i]?.value ?? 0) > 0.3
  return { x: dead(p.axes[0]) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y: -dead(p.axes[1]) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0), boost: b(7) || b(0), slow: b(6) || b(1) }
}

export function readInput() {
  const kx = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0)
  const ky = (on('ArrowUp', 'KeyW') ? 1 : 0) - (on('ArrowDown', 'KeyS') ? 1 : 0)
  const s = input.stick, R = 62, g = gamepad()
  const cap = (v: number) => Math.max(-1, Math.min(1, v))
  return {
    x: cap(kx + g.x + (s ? (s.x - s.ox) / R : 0)), y: cap(ky + g.y - (s ? (s.y - s.oy) / R : 0)),
    boost: input.boost || on('ShiftLeft', 'ShiftRight') || g.boost, slow: input.slow || on('Space') || g.slow,
  }
}
/** Drag anywhere on the picture to steer. */
export function bindInput(el: HTMLElement) {
  const down = (e: PointerEvent) => { if (id !== -1) return; id = e.pointerId; el.setPointerCapture(id); input.stick = { ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY } }
  const move = (e: PointerEvent) => { if (e.pointerId === id && input.stick) { input.stick.x = e.clientX; input.stick.y = e.clientY } }
  const up = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; input.stick = null } }
  const key = (e: KeyboardEvent) => {
    if (/^(Arrow|Space)/.test(e.code) && !(e.target instanceof HTMLButtonElement)) e.preventDefault()
    if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code)
  }
  const clear = () => { keys.clear(); input.boost = input.slow = false; input.stick = null; id = -1 }
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', clear)
  return () => {
    el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up)
    removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', clear)
  }
}
