import { startMusic } from './music'

let noise: AudioBuffer, chuffAt = 0, whistleAt = 6
let ctx: AudioContext | null = null, master: GainNode, gain: GainNode, filter: BiquadFilterNode, muted = false
/** Wind, made from filtered noise, and the music. Browsers allow sound only after a tap. */
export function startSound() {
  if (ctx) { void ctx.resume(); return }
  try {
    const c = (ctx = new AudioContext())
    master = c.createGain(); master.gain.value = muted ? 0 : 1; master.connect(c.destination)
    const n = c.sampleRate * 4, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0)
    let b = 0
    for (let i = 0; i < n; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6 * Math.min(1, i / 4000, (n - i) / 4000) }
    noise = buf
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true
    filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.6
    gain = c.createGain(); gain.gain.value = 0
    src.connect(filter).connect(gain).connect(master); src.start()
    startMusic(c, master)
    document.addEventListener('visibilitychange', () => void (document.hidden ? c.suspend() : c.resume()))
  } catch { ctx = null }
}
export function wind(speed: number, t: number) {
  if (!ctx) return
  gain.gain.setTargetAtTime(0.02 + speed * 0.0024, ctx.currentTime, 0.2)
  filter.frequency.setTargetAtTime(180 + speed * 11 + Math.sin(t * 0.7) * 60, ctx.currentTime, 0.3)
}
/** The engine puffs in time with its speed, and whistles hello when she comes close. */
export function trainSound(distance: number, speed: number, t: number) {
  if (!ctx || distance > 190) return
  const near = (1 - distance / 190) ** 2, now = ctx.currentTime
  if (speed > 1.5 && t > chuffAt) {
    chuffAt = t + Math.max(0.17, 3.6 / speed)
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.8
    g.gain.setValueAtTime(near * 0.5, now); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.15); s.connect(f).connect(g).connect(master); s.start(now, Math.random() * 3, 0.17)
  }
  if (distance < 110 && t > whistleAt) {
    whistleAt = t + 45
    for (const [from, len] of [[0, 0.35], [0.5, 1.1]]) for (const pitch of [587, 740, 880]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), a = now + from; o.type = 'triangle'; o.frequency.setValueAtTime(pitch * 0.94, a); o.frequency.linearRampToValueAtTime(pitch, a + 0.09)
      g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.035 * (0.4 + near), a + 0.06); g.gain.setValueAtTime(0.035 * (0.4 + near), a + len - 0.1); g.gain.linearRampToValueAtTime(0, a + len + 0.15); o.connect(g).connect(master); o.start(a); o.stop(a + len + 0.2)
    }
  }
}
export function setMuted(m: boolean) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.15) }
