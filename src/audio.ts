import { startMusic } from './music'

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
export function setMuted(m: boolean) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.15) }
