# Thin Air

A wingsuit game in the browser, on a screen or in a VR headset: jump off the Churfirsten, the Eiger or the shoulder of Everest, skim rock, snow and treetops, and beat Juno to the valley.

## Play

**In the browser: <https://thin-air-phi.vercel.app>** (a current Chrome or Edge; also in the browser of a VR headset)

Or on your own computer:

```
npm start
```

This opens <http://localhost:5180>. It needs [Node.js](https://nodejs.org) and a browser with WebGPU (a current Chrome or Edge). There is nothing to install.

The maps and pictures are kept with [Git LFS](https://git-lfs.com). Run `git lfs install` once before you clone, or `git lfs pull` afterwards; without it the game finds only small text files where its mountains should be.

### On other devices in your network

```
npm run lan
```

It prints the address to open, such as `https://192.168.1.20:5180/`. Browsers only allow WebGPU over https there, so the server makes its own certificate. That is why the browser warns the first time: choose "Advanced", then "Proceed". Only the game's own files are given out, and anyone in the same network can open them while the server runs.

### In a VR headset (Pico, Quest)

1. On the PC: `npm run lan`. Headset and PC have to be in the same network.
2. In the headset, open its browser and go to the address that was printed, with the `https://` in front.
3. The browser warns about the certificate: "Advanced", then "Proceed".
4. Choose a line and press **Fly in VR**. Allow VR if the browser asks.
5. Stand with room for both arms. Spread them and hold them still until the controllers buzz: that measures your reach. Then swing both arms, and you jump.

| Your arms | What the suit does |
|---|---|
| Both stretched out | glides, slow and far |
| Both pulled in | drops head first, up to about 310 km/h; spread them to pull out |
| One pulled in, the other out | turns to the side of the arm that is in |
| Both out, tilted like wings | turns to the lower side |
| Under the parachute: one hand down | turns to that side |
| Under the parachute: both hands down | brakes for the landing |

| Button | |
|---|---|
| Trigger | on the edge: jump without a swing; in flight: roll; past the finish: pull the parachute |
| A or X | menu: other places, view, map, moving air, comfort settings, leave |
| B or Y | see through your own eyes or from behind |
| Thumbstick | steers too, on top of the arms |

The small model of the mountain at the lower left shows the line, you (orange) and Juno (teal); the menu can hide it. If the controllers drop out for more than half a second, the flight waits until they are back.

After landing, pull your arms in and spread them to get back to the edge. If turns make you queasy, leave "Tunnel in turns" on and "Horizon" on "stays level" (both are the default), or fly from behind.

If the headset cannot keep up, the game draws fewer trees and then fewer dots by itself. With a strong PC there is a second way: stream the PC to the headset (SteamVR with PICO Connect, for example) and open the game in Chrome on the PC. It then uses the finer pictures.

### On a screen

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Bank | ← → or A D | stick | drag sideways |
| Dive / flare | ↑ ↓ or W S | stick | drag up / down |
| Roll; past the finish: pull the parachute | Space | A | tap |
| Start over | R | X | |
| Moving air: off, subtle, strong | T | | |
| Camera (chase, helmet, far) | V | Y | |
| Another line | N | B | |
| Pause | P or Esc | Start | |
| Sound / hide the display / frame rate | M / H / F | | |

**How it scores.** Within 22 m of the ground you earn points, more the closer you are, and a multiplier builds up to ×8. Arches, passing Juno and low rolls pay extra. Past the finish, the later you pull, the more it pays; at 46 m the reserve opens by itself. Flying low is also faster, because the air carries better close to the ground. Glancing touches cost speed, steep ones end the run.

**The lines.** Best times and points are kept in the browser.

| | Length | Down | |
|---|---|---|---|
| Churfirsten | 4.0 km | 1,609 m | under the walls of the seven peaks, out over the Walensee |
| Eiger | 5.2 km | 2,416 m | the north face, then the woods above Grindelwald |
| Lauterbrunnen | 2.7 km | 1,147 m | off the Schwarzmönch into the valley of waterfalls |
| Matterhorn | 3.8 km | 1,711 m | from the top at sunrise, over the glaciers |
| Everest | 3.2 km | 1,759 m | off the west shoulder, down the Khumbu Icefall towards Base Camp |
| Mauna Kea | 2.9 km | 1,208 m | out of a helicopter, between the telescopes |
| Ridge, Rift, Fjord | | | made-up mountains, each carved around its line |

**What is real.** The four Swiss places are built from the national survey: heights, aerial photos, single trees and houses. Mauna Kea is built from US survey data, with simple shapes for the telescopes. Everest has only been measured from space, one point every 30 m: the big shapes and the colours are real, the flutes, ice blocks and the wall you jump from are made up. Beyond the Swiss border, south of the Matterhorn, the photo is coarser.

## How it is built

Plain JavaScript modules and shaders. No libraries, no build step.

| File | What it does |
|---|---|
| `src/main.js` | Loading, input, the loop, the display |
| `src/start.js`, `src/result.js` | Start screen, and how a flight went |
| `src/game.js` | One flight: scoring, contact, crash, parachute, rival, camera |
| `src/flight.js` | Flight model and autopilot, shared with the tools |
| `src/land.js`, `src/landwork.js` | Heights, distance to the ground, mountain shadows; which squares of ground to draw how finely |
| `src/courses.js`, `src/look.js` | The places, their sun, air and ground |
| `src/gpu.js`, `src/wgsl.js` | Picture on the screen (WebGPU) |
| `src/vr.js`, `src/arms.js` | The flight in the headset, and how the arms steer |
| `src/relief.js` | The small model of the mountain in the headset |
| `src/tell.js` | Flight recorder for finding faults: `npm run debug` starts the network server and writes what the headset reports to `vr.log` |
| `src/gl.js`, `src/glsl.js`, `src/air.js`, `src/meter.js` | Picture in the headset (WebGL 2, because headset browsers do not offer WebGPU inside VR), its sky and its exposure |
| `src/trees.js`, `src/things.js`, `src/works.js` | Trees, stones, arches, houses, telescopes, helicopter |
| `src/pose.js`, `src/puffs.js`, `src/sound.js` | Pilot poses, smoke, synthesized sound |
| `src/math.js`, `src/noise.js` | Small helpers |

**Fine ground.** On a computer with a good graphics card the four Swiss places come with one height per metre and a photo at 0.75 m, 30 MB more to load each. Phones and a headset on its own use the lighter files (3 m and 1.5 m). The net of triangles gets denser or coarser with the time the graphics card needs. `?fine=0` in the address switches the fine ground off.

**Near and far.** The ground is a grid that gets finer towards you, and it gains layers of texture and relief up close. Trees come in three steps and turn into flat pictures in the distance.

### Changing the made-up lines

`build/terrain.mjs` first flies each line with the game's own physics, then carves the mountain around that flight and lets rain erode it. That is why every line can be flown. After changing the points of a line in `src/courses.js`, run `node build/terrain.mjs ridge`. It takes about a minute per line. Changing only the sun or the texts needs no rebuild.

### Pictures

All pictures are WebP. `python build/webp.py` turns new jpg files under `assets/` into WebP.

### Building a real place

Needs Python with `numpy` and `opencv-python`, and an empty work folder for the downloads (up to a few hundred MB per place).

```
python build/real.py eiger work          # Swiss places: fetch and prepare
python build/fine.py eiger work          # the fine ground, after real.py (about 1 GB of downloads)
python build/world.py everest work       # Everest and Mauna Kea
node build/line.mjs eiger work list      # cliffs to jump from
node build/line.mjs eiger work 5         # look for a flyable line from cliff 5
node build/place.mjs eiger work 5        # test it and write assets/eiger/
```

The lines in the game are kept in `build/lines/`; `node build/place.mjs eiger work` without a number uses them again. The search is partly chance and finds a different line each time.

Mauna Kea uses `node build/aim.mjs` instead of `line.mjs`: the volcano is flatter than a wingsuit glides, so the flight starts in the air and is aimed at the gap between the telescopes. `build/lite.mjs` makes the lighter pilot for headsets (needs `npm install meshoptimizer`). `s2.py`, `ledge.mjs` and `store.mjs` are parts the others use.

## Credits

- Inspired by Low Sun, a downhill longboard game by brandongalang. No code or pictures of it are used here.
- Ground and rock textures from [Poly Haven](https://polyhaven.com), CC0.
- Swiss heights, aerial photos and maps: Source: [Federal Office of Topography swisstopo](https://www.swisstopo.admin.ch/en/free-geodata-ogd).
- Everest heights: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Colours: contains modified Copernicus Sentinel data 2024.
- Mauna Kea heights and photo: U.S. Geological Survey (3DEP, The National Map), public domain.
- Distant ground of the other real places: [Sentinel-2 cloudless](https://s2maps.eu) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0. Distant heights: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) by Mapzen/Tilezen and their sources.
