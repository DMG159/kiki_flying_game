let ctx: AudioContext | null = null, gain: GainNode, filter: BiquadFilterNode, muted = false
/** Wind, made from filtered noise. Browsers allow sound only after a tap. */
export function startWind() {
  if (ctx) { void ctx.resume(); return }
  try {
    ctx = new AudioContext()
    const n = ctx.sampleRate * 4, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0)
    let b = 0
    for (let i = 0; i < n; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6 * Math.min(1, i / 4000, (n - i) / 4000) }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true
    filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.6
    gain = ctx.createGain(); gain.gain.value = 0
    src.connect(filter).connect(gain).connect(ctx.destination); src.start()
  } catch { ctx = null }
}
export function wind(speed: number, t: number) {
  if (!ctx) return
  gain.gain.setTargetAtTime(muted ? 0 : 0.05 + speed * 0.0035, ctx.currentTime, 0.2)
  filter.frequency.setTargetAtTime(180 + speed * 11 + Math.sin(t * 0.7) * 60, ctx.currentTime, 0.3)
}
export const setMuted = (m: boolean) => { muted = m }
