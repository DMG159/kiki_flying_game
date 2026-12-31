/** One steering state, fed by touch, mouse and keyboard. x is right, y is up. */
export const input = { x: 0, y: 0, boost: false, slow: false, stick: null as null | { ox: number; oy: number; x: number; y: number } }
const keys = new Set<string>()
const on = (...k: string[]) => k.some((c) => keys.has(c))
let id = -1

export function readInput() {
  const kx = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0)
  const ky = (on('ArrowUp', 'KeyW') ? 1 : 0) - (on('ArrowDown', 'KeyS') ? 1 : 0)
  const s = input.stick, R = 62
  const cap = (v: number) => Math.max(-1, Math.min(1, v))
  return {
    x: cap(kx + (s ? (s.x - s.ox) / R : 0)), y: cap(ky - (s ? (s.y - s.oy) / R : 0)),
    boost: input.boost || on('ShiftLeft', 'ShiftRight'), slow: input.slow || on('Space'),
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
