# APEX GP — 3D Formula 1 Racing Game

Real-time 3D Formula 1 racing game built with Three.js (WebGL), playable directly in the browser with zero external runtime dependencies.

**Play Live:** https://adityagames67.github.io/apex-gp/

## Features
- **All 10 F1 Teams & 20 Drivers** — Glossy clearcoat 3D ground-effect cars with team liveries, sculpted sidepods, tube Halo, multi-tone driver helmets, nose racing numbers, animated DRS flaps, carbon double-wishbone suspension, Pirelli-style compound sidewall arcs, glowing front brakes, and ERS flames.
- **10 F1 Circuits** — Bahrain (Night), Jeddah (Night Street), Melbourne (Lakeside), Suzuka (Cherry Blossoms), Monaco (Harbour & Yachts), Silverstone, Spa-Francorchamps, Monza, Interlagos, and Abu Dhabi (Twilight).
- **Procedural 3D Realism** — PMREM environment reflections, high-detail rubbered asphalt with roughness map, apex-to-apex racing line, heavy braking skidmarks, textured sponsor walls, catch fencing, glass Paddock Club pit building, crowd grandstands, start gantry LED light pods, rolling hills/dunes/skyscrapers, and animated harbor water.
- **Game Modes & Race Systems** — Direct Race (`PLAY`), 10-Race `CAREER MODE` with progressive circuit unlocks, separate `SELECT TEAM` & `SELECT PLAYERS` plates, `TUTORIAL` following Max Verstappen, animated 3D pit crew stops, flashing Safety Car, and AI competitors.
- **3 Broadcast Cameras** — Chase Cam, Onboard T-Cam, and Helicopter view.

## Files
- `index.html` — Front page, HUD, team/driver/circuit selectors
- `renderer3d.js` — Three.js 3D engine (cars, tracks, PBR textures, lighting, cameras)
- `game.js` — Physics, AI, pit crew, safety car, tutorial, career mode, minimap
- `teams.js` — 10 teams & 20 drivers roster with liveries and helmet designs
- `tracks.js` — 10 circuit splines, curbs, DRS zones, pit lanes, and themes
- `audio.js` — Synthesized Web Audio engine sounds
- `styles.css` — Broadcast-style UI styling
- `three.min.js` — Bundled Three.js r128 runtime
