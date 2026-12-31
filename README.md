# Thistledown

A free-flying browser game. Wren and her owlet ride a broom over a painted island: a harbour town, meadows, pine hills, windmills, a steam railway that loops the hills, and open sea. There are no objectives.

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

The game is live at https://thistledown.dmg159.workers.dev. Each push to `main` updates it. To install it as an app, open that address on the phone and choose "Install app" or "Add to Home screen".

## Where things are

- `src/Game.tsx`: flight, camera and the frame's paint passes
- `src/Rider.tsx`: Wren, her broom and the owlet
- `src/world.ts`, `src/terrain.ts`: the island and everything on it
- `src/music.ts`: the waltz, an original piece written for this game and played in code, so it needs no license
- `src/houses.ts`: the nine building styles. Which quarter favours which style is set by `quarter` in `src/world.ts`
- `src/railway.ts`: the line, its bridges, tunnels and station, and the train
- `src/quality.ts`: detail levels, and the governor that picks one from how fast frames run
- `src/paint.ts`: materials, the oil-paint filter, and the day, dusk and night palettes (`MOODS`)

## Checking the look

Open the game with `?at=x,y,z,yaw` to start at a spot, `&mood=dusk` or `night`, `&time=60` to move the train along, `&ride=1` to stay beside it, and `&hold=1` to keep full sharpness.
