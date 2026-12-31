# Thistledown

A free-flying browser game. Wren and her owlet ride a broom over a painted island: a harbour town, meadows, pine hills, windmills, a steam railway that loops the hills, and open sea. There are no objectives.

Built with React, React Three Fiber and Three.js. All models, textures and sound are made in code.

## Controls

| | Keyboard | Gamepad | Mouse or touch |
| --- | --- | --- | --- |
| Steer | Arrow keys or WASD | Left stick or d-pad | Drag anywhere |
| Boost | Shift | Right trigger or A | Hold Boost (touch) |
| Slow | Space | Left trigger or B | Hold Slow (touch) |

The buttons at the top look back at Wren, change the time of day, and turn the music and wind on or off.

## Run it

```
npm install
npm run dev           # local development
npm run build         # dist/: installable, works offline once visited
npm run build:single  # dist-single/index.html: the whole game in one file
```

The game is live at https://thistledown.dmg159.workers.dev. Each push to `main` updates it. To install it as an app, open that address in Chrome or Edge and choose "Install".

The graphics are made for a PC with a dedicated graphics card. The game starts at full detail there and lowers it only if frames run slow. The lighter version made for phones is kept on the `phone-smooth` branch.

## Where things are

- `src/Game.tsx`: flight, camera and the order each frame is drawn in
- `src/fx.ts`: contact shadows, glow, light shafts, colour grade and the brush
- `src/views.ts`: the sea's reflection, and the shadow map of the whole island
- `src/trees.ts`: the woods, bushes and rocks
- `src/Rider.tsx`: Wren, her broom and the owlet
- `src/world.ts`, `src/terrain.ts`: the island and everything on it
- `src/music.ts`: the waltz, an original piece written for this game and played in code, so it needs no license
- `src/houses.ts`: the nine building styles. Which quarter favours which style is set by `quarter` in `src/world.ts`
- `src/railway.ts`: the line, its bridges, tunnels and station, and the train
- `src/quality.ts`: detail levels, and the governor that picks one from how fast frames run
- `src/paint.ts`: materials, and the day, dusk and night palettes (`MOODS`)

## Checking the look

Open the game with `?at=x,y,z,yaw` to start at a spot, `&mood=dusk` or `night`, `&time=60` to move the train along, `&ride=1` to stay beside it, `&level=0` to `5` to hold one detail level, and `&hold=1` to stop it from changing.
