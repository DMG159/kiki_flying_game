import { Canvas } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { PCFShadowMap } from 'three'
import { setMuted, startSound } from './audio'
import { Game, flight } from './Game'
import { bindInput, input } from './input'
import type { MoodName } from './paint'

const ORDER: MoodName[] = ['day', 'dusk', 'night']
const NAMES = { day: 'Day', dusk: 'Dusk', night: 'Night' }
const ICON = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

// `?at=x,y,z,yaw&mood=night` opens the game at a spot, for checking the look.
const jump = new URLSearchParams(location.search)
if (jump.get('at')) { const [x, y, z, yaw] = jump.get('at')!.split(',').map(Number); flight.pos.set(x, y, z); flight.yaw = yaw }

export function App() {
  const [playing, setPlaying] = useState(false), [mood, setMood] = useState<MoodName>((jump.get('mood') as MoodName) || 'day'), [muted, mute] = useState(false), [hint, setHint] = useState(true), [facing, setFacing] = useState(false)
  const pad = useRef<HTMLDivElement>(null), stick = useRef<HTMLDivElement>(null)
  const touch = matchMedia('(pointer: coarse)').matches

  useEffect(() => {
    if (!playing) return
    const off = bindInput(pad.current!), timer = setTimeout(() => setHint(false), 9000)
    let raf = 0
    const draw = () => {
      const s = input.stick, el = stick.current
      if (el) {
        el.style.opacity = s ? '1' : '0'
        if (s) { const dx = s.x - s.ox, dy = s.y - s.oy, k = Math.min(1, 48 / (Math.hypot(dx, dy) || 1)); el.style.transform = `translate(${s.ox}px,${s.oy}px)`; (el.firstChild as HTMLElement).style.transform = `translate(${dx * k}px,${dy * k}px)` }
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => { off(); clearTimeout(timer); cancelAnimationFrame(raf) }
  }, [playing])

  const hold = (k: 'boost' | 'slow') => ({
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); input[k] = true },
    onPointerUp: () => { input[k] = false }, onPointerCancel: () => { input[k] = false }, onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  })
  const next = ORDER[(ORDER.indexOf(mood) + 1) % 3]
  return (
    <main className={mood}>
      <Canvas shadows={{ type: PCFShadowMap }} dpr={Math.min(devicePixelRatio, 2)} gl={{ antialias: false, powerPreference: 'high-performance' }} flat camera={{ near: 0.3, far: 6000 }}>
        <Game mood={mood} playing={playing} facing={facing} />
      </Canvas>
      <div ref={pad} className="pad" />
      {playing ? (
        <>
          <div ref={stick} className="stick"><i /></div>
          <nav>
            <button onClick={() => setFacing(!facing)} aria-pressed={facing} aria-label={facing ? 'Look ahead' : 'Look at Wren'}>
              <svg {...ICON}><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.5M15 9.5v.5" /></svg>
            </button>
            <button onClick={() => setMood(next)} aria-label={`Change to ${NAMES[next]}`}>
              <svg {...ICON}>{mood === 'day' ? <><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19" /></> : mood === 'dusk' ? <path d="M2 18h20M6 14a6 6 0 0 1 12 0M12 3v2M4 7l1.4 1.4M20 7l-1.4 1.4M7 22h10" /> : <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />}</svg>
              {NAMES[mood]}
            </button>
            <button onClick={() => { setMuted(!muted); mute(!muted) }} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
              <svg {...ICON}><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" />{muted ? <path d="m16 9.5 5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />}</svg>
            </button>
          </nav>
          {touch && <div className="hold"><button {...hold('slow')}>Slow</button><button className="big" {...hold('boost')}>Boost</button></div>}
          <p className={hint ? 'hint' : 'hint gone'}>{touch ? 'Drag anywhere to steer. Hold Boost to race.' : 'Steer with the arrow keys or WASD, or drag. Shift is boost, Space is slow. A gamepad works too.'}</p>
        </>
      ) : (
        <section>
          <h1>Thistledown</h1>
          <p>Take Wren and her owlet out over the island. There is nowhere you have to be.</p>
          <button onClick={() => { startSound(); setPlaying(true) }}>Fly</button>
        </section>
      )}
    </main>
  )
}
