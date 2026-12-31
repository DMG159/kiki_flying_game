# Thistledown

A free-flying browser game. Wren and her owlet ride a broom over a painted island: a harbour town, meadows, pine hills, windmills, a viaduct with a train, and open sea. There are no objectives.

Built with React, React Three Fiber and Three.js. All models, textures and sound are made in code.

## Controls

| | Touch | Keyboard |
| --- | --- | --- |
| Steer | Drag anywhere | Arrow keys or WASD |
| Boost | Hold Boost | Shift |
| Slow | Hold Slow | Space |

The buttons at the top look back at Wren, change the time of day, and turn the music and wind on or off.

## Run it

```
npm install
npm run dev           # local development
npm run build         # dist/: installable, works offline once visited
npm run build:single  # dist-single/index.html: the whole game in one file
```

To install it as an app, host `dist/` on any HTTPS site, open it on the phone and choose "Add to Home screen".

## Where things are

- `src/Game.tsx`: flight, camera and the frame's paint passes
- `src/Rider.tsx`: Wren, her broom and the owlet
- `src/world.ts`, `src/terrain.ts`: the island and everything on it
- `src/music.ts`: the waltz, an original piece written for this game and played in code, so it needs no license
- `src/paint.ts`: materials, the oil-paint filter, and the day, dusk and night palettes (`MOODS`)
