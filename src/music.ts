/**
 * An original waltz for the game, played by small synthesised instruments, so there is no audio file and no license.
 * A harp carries the chords, soft strings hold them, and a flute sings on every other pass.
 */
const BEAT = 60 / 92, BAR = BEAT * 3
// Bass note, then the chord above it, as MIDI notes. One bar each.
const CHORDS = [
  [50, 62, 66, 69], [49, 61, 64, 69], [47, 59, 62, 66], [43, 59, 62, 67], [50, 62, 66, 69], [52, 59, 64, 67], [45, 61, 64, 69], [45, 57, 64, 67],
  [43, 59, 62, 67], [45, 61, 64, 69], [42, 57, 61, 66], [47, 59, 62, 66], [43, 59, 62, 67], [40, 59, 64, 68], [45, 61, 64, 67], [50, 62, 66, 69],
]
// Note and length in beats. 0 is a breath.
const TUNE: [number, number][][] = [
  [[78, 2], [81, 1]], [[76, 3]], [[74, 1], [76, 1], [78, 1]], [[83, 2], [81, 1]], [[81, 2], [78, 1]], [[79, 1], [78, 1], [76, 1]], [[73, 2], [76, 1]], [[76, 2], [0, 1]],
  [[83, 2], [86, 1]], [[85, 2], [81, 1]], [[81, 1], [78, 1], [81, 1]], [[78, 3]], [[79, 1], [81, 1], [83, 1]], [[80, 2], [83, 1]], [[81, 2], [79, 1]], [[78, 2], [0, 1]],
]
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)

export function orchestra(ctx: BaseAudioContext, out: AudioNode) {
  const mix = ctx.createGain(), room = ctx.createConvolver(), wet = ctx.createGain()
  const n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate)
  for (const ch of [0, 1]) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2 }
  room.buffer = ir; wet.gain.value = 0.32; mix.connect(out); mix.connect(room).connect(wet).connect(out)

  const voice = (type: OscillatorType, note: number, t: number, len: number, peak: number, attack: number, pan = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.value = hz(note); p.pan.value = pan
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); return { o, g, end(stop: number) { o.connect(g).connect(p).connect(mix); o.start(t); o.stop(stop) }, len }
  }
  const pluck = (note: number, t: number, v: number, pan: number) => {
    for (const [mul, k] of [[0, 1], [12, 0.28]]) { const x = voice(k === 1 ? 'triangle' : 'sine', note + mul, t, 1, v * k, 0.006, pan); x.g.gain.exponentialRampToValueAtTime(0.0002, t + (k === 1 ? 1.7 : 0.7)); x.end(t + 1.8) }
  }
  const strings = (note: number, t: number, pan: number) => {
    const x = voice('sawtooth', note, t, BAR, 0.011, BAR * 0.4, pan), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 850
    x.o.detune.value = pan * 9; x.g.gain.setValueAtTime(0.011, t + BAR * 0.75); x.g.gain.linearRampToValueAtTime(0.0001, t + BAR * 1.25)
    x.o.connect(f).connect(x.g).connect(mix); x.o.start(t); x.o.stop(t + BAR * 1.3)
  }
  const flute = (note: number, t: number, len: number) => {
    for (const [mul, v] of [[0, 0.085], [12, 0.014]]) {
      const x = voice('sine', note + mul, t, len, v, 0.09, 0.12), lfo = ctx.createOscillator(), depth = ctx.createGain()
      lfo.frequency.value = 5; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(9, t + Math.min(0.6, len)); lfo.connect(depth).connect(x.o.detune); lfo.start(t); lfo.stop(t + len + 0.3)
      x.g.gain.setValueAtTime(v, t + Math.max(0.1, len - 0.08)); x.g.gain.linearRampToValueAtTime(0.0001, t + len + 0.22); x.end(t + len + 0.3)
    }
  }
  /** Schedules one bar. Every second pass leaves the flute out, and the last of four lifts the harp. */
  return (bar: number, t: number) => {
    const c = CHORDS[bar % 16], pass = Math.floor(bar / 16) % 4
    pluck(c[0], t, 0.13, -0.15)
    ;[1, 2, 3, 2, 3].forEach((k, i) => pluck(c[k] + (pass === 3 ? 12 : 0), t + ((i + 1) * BEAT) / 2 + Math.random() * 0.012, 0.06 + (i === 2 ? 0.02 : 0), (i - 2) * 0.22))
    c.slice(1).forEach((note, i) => strings(note, t, (i - 1) * 0.5))
    if (pass % 2 === 0) { let b = 0; for (const [note, len] of TUNE[bar % 16]) { if (note) flute(note, t + b * BEAT, len * BEAT * 0.96); b += len } }
  }
}

/** Keeps a little of the waltz scheduled ahead of the clock. */
export function startMusic(ctx: AudioContext, out: AudioNode) {
  const play = orchestra(ctx, out)
  let bar = 0, next = ctx.currentTime + 0.6
  setInterval(() => {
    if (ctx.state !== 'running') return
    if (next < ctx.currentTime) next = ctx.currentTime + 0.1
    while (next < ctx.currentTime + 2.5) { play(bar++, next); next += BAR }
  }, 500)
}
