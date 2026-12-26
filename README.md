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
4. Choose a place, press **Fly in VR** and allow it if the browser asks. The mountain then stands in front of you as a model with its lines: point at one and pull the trigger. (Pressing **Fly in VR** where the lines are shown on the screen takes you straight to the edge of that line.)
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
| Trigger | on the edge: jump without a swing; in flight: roll; past the finish: pull the parachute; after a crash or a landing: jump again |
| A or X | menu: carry on, start again, another line, another place, settings, leave; once more: back |
| B or Y | see through your own eyes or from behind |
| Thumbstick | steers too, on top of the arms |

The small model of the mountain at the lower left shows the line, you (orange) and Juno (teal); the menu can hide it. If the controllers drop out for more than half a second, the flight waits until they are back.

If turns make you queasy, leave "Tunnel in turns" on and "Horizon" on "stays level" (both are the default), or fly from behind.

If the headset cannot keep up, the game draws fewer trees and then fewer dots by itself. With a strong PC there is a second way: stream the PC to the headset (SteamVR with PICO Connect, for example) and open the game in Chrome on the PC. It then uses the finer pictures.

### On a screen

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Bank | ← → or A D | stick | drag sideways |
| Dive / flare | ↑ ↓ or W S | stick | drag up / down |
| Roll; past the finish: pull the parachute | Space | A | tap |
| Start over | R | X | |
| Flight path on or off | L | left shoulder button | |
| Moving air: off, subtle, strong | T | | |
| Camera (chase, helmet, far, from the front) | V | Y | |
| Back to the choice of lines | N | B | |
| Pause | P or Esc | Start | |
| Sound / hide the display / frame rate | M / H / F | | |

**How it scores.** Points come from three things: staying on the line, flying close to the ground, and landing on the cross. Nothing brings the total below zero, and a crash ends the run without points.

| | Points |
|---|---|
| On the line | 1 for every metre. All of it within 16 to 24 m of the line, nothing beyond 54 to 80 m; hard lines are narrower |
| Close to the ground | within 22 m, more the closer you are, times a multiplier that builds up to ×8 |
| Extras | arches, passing Juno, low rolls; past the finish a late pull, up to 1,500 |
| Landing | 3,000 on the cross, falling to nothing at 60 m, and 500 more on your feet |
| Away from the line | after 3 seconds −50 a second. Whoever is close to the ground pays nothing: a daring detour is fine |
| Landing elsewhere | from 120 m on −5 for every metre, 1,000 at most; in the water −1,000 (beside a raft −300); among trees or on a roof −800 |
| Hard landing, or the reserve had to open | −300, −500 |

The orange band in the air is the line, down to the cross. It bends towards you when you drift off, and L puts it away. Past the finish the sign says when to pull: "Fly on" while the cross is still out of reach, then "Pull". At 46 m the reserve opens by itself. Flying low is also faster, because the air carries better close to the ground. Glancing touches cost speed, steep ones end the run.

**Under the parachute.** It flies about 38 km/h and gets 2.3 m far for every metre down. Bank turns it, dive brings it down faster, flare pulls both brakes. For a soft landing, flare all the way from about 4 m over the ground, not earlier: held too long, the parachute stalls and drops. How you come down depends on speed, sinking and the ground: standing, running it out, sliding, rolling, into the water, into a tree, or badly. On the ground the space bar skips to the result.

**The lines.** Every mountain has two or three ways down. Before you jump, a model of the mountain shows them all, with the height of the line over the ground, how hard it is and how long Juno takes. Pick one with ↑ ↓, its number or a click, turn the mountain with the mouse, and jump with the space bar.

| | Line | Length | Down | |
|---|---|---|---|---|
| Churfirsten | The Crack | 2.8 km | 1,462 m | hard |
|  | Along the rim | 2.8 km | 1,458 m | easy |
|  | Under the walls | 4.0 km | 1,609 m | needs practice |
| Eiger | North face | 5.2 km | 2,416 m | hard |
|  | West flank | 3.4 km | 1,417 m | hard |
|  | Eastern gully | 3.0 km | 1,551 m | easy |
| Lauterbrunnen | Schwarzmönch | 2.7 km | 1,147 m | hard |
|  | The gorge | 2.2 km | 989 m | needs practice |
|  | West wall | 1.2 km | 594 m | needs practice |
| Matterhorn | From the top | 3.8 km | 1,711 m | hard |
|  | East face | 2.3 km | 1,033 m | needs practice |
|  | North side | 3.0 km | 1,387 m | easy |
| Everest | Khumbu Icefall | 3.2 km | 1,759 m | needs practice |
|  | West shoulder | 2.7 km | 1,468 m | easy |
|  | Nuptse | 2.7 km | 1,347 m | hard |
| Mauna Kea | Between the domes | 2.9 km | 1,208 m | easy |
|  | Southern cones | 2.5 km | 982 m | easy |
| Ridge | Down the snow | 4.7 km | 2,088 m | hard |
|  | The lower shoulder | 3.1 km | 1,860 m | hard |
| Rift | Through the arches | 4.5 km | 2,062 m | hard |
|  | Off the plateau | 2.1 km | 1,160 m | hard |
| Fjord | The long dive | 4.7 km | 2,161 m | hard |
|  | To the flat shore | 3.1 km | 1,921 m | needs practice |

**Medals.** Bronze for reaching the finish, silver for beating Juno, gold for beating Juno with a number of points that is different for every line. Best times, points and medals are kept in the browser. No line is locked.

**Suits.** There are 16, and each but the first is won by flying: the page "Suits" shows them, what they take and how far you are. Twelve only look different. Kestrel (a carbon wing), Swift (fins), Dart (hardly any wing) and Cloud (a very large one) also fly differently and have best times of their own. The demo switch on that page, or `?demo` in the address, lets you try them all, but nothing counts then.

**What is real.** The four Swiss places are built from the national survey: heights, aerial photos, single trees and houses. Mauna Kea is built from US survey data, with simple shapes for the telescopes. Everest has only been measured from space, one point every 30 m: the big shapes and the colours are real, the flutes, ice blocks and the wall you jump from are made up. Beyond the Swiss border, south of the Matterhorn, the photo is coarser. In the country around the four Swiss places the trees and houses stand where the survey saw them, too. Ridge, Rift and Fjord are made up, each carved around its first line.

## How it is built

Plain JavaScript modules and shaders. No libraries, no build step.

| File | What it does |
|---|---|
| `src/main.js` | Loading, input, the loop, the display |
| `src/start.js`, `src/result.js` | Start screen, and how a flight went |
| `src/plan.js`, `src/study.js` | The choice of a line: the mountain as a model, the profile, what is known about each line |
| `src/records.js` | Best times, points and medals |
| `src/game.js` | One flight: contact, crash, parachute, rival, camera |
| `src/score.js`, `src/spot.js` | What gives and what costs points; the landing places |
| `src/way.js` | The flight path in the air |
| `src/flight.js` | Flight model and autopilot, shared with the tools |
| `src/land.js`, `src/landwork.js` | Heights, distance to the ground, mountain shadows; which squares of ground to draw how finely |
| `src/outside.js`, `src/outwork.js` | The finer country around a place: fetched and prepared in the background |
| `src/courses.js`, `src/look.js` | The places, their sun, air and ground |
| `src/gpu.js`, `src/wgsl.js` | Picture on the screen (WebGPU) |
| `src/vr.js`, `src/arms.js` | The flight in the headset, and how the arms steer |
| `src/relief.js` | The small model of the mountain in the headset |
| `src/tell.js` | Flight recorder for finding faults: `npm run debug` starts the network server and writes what the headset reports to `vr.log` |
| `src/gl.js`, `src/glsl.js`, `src/air.js`, `src/meter.js` | Picture in the headset (WebGL 2, because headset browsers do not offer WebGPU inside VR), its sky and its exposure |
| `src/trees.js`, `src/things.js`, `src/works.js` | Trees, stones, arches, houses, telescopes, helicopter |
| `src/pilot.js`, `src/suit.js`, `src/pose.js` | The pilot: steps of detail, cloth and gear (one source for both kinds of picture), poses |
| `src/suits.js`, `src/wardrobe.js`, `src/suitpage.js` | The table of suits with their goals; the page to choose one, on the screen and in the headset |
| `src/canopy.js`, `src/chute.js` | The parachute: how it opens and flies, with its numbers; how it is drawn |
| `src/landing.js`, `src/rig.js` | From the pull to the last step: which way somebody lands, and where hands and feet go |
| `src/cloth.js`, `src/laid.js` | The parachute as a cloth on the ground, and the grass it presses flat |
| `src/landcam.js` | The camera from the pull to the end sign |
| `src/puffs.js`, `src/sound.js` | Smoke, synthesized sound |
| `src/math.js`, `src/noise.js` | Small helpers |

**Fine ground.** On a computer with a good graphics card the four Swiss places come with one height per metre and a photo at 0.75 m, 30 MB more to load each. Phones and a headset on its own use the lighter files (3 m and 1.5 m). The net of triangles gets denser or coarser with the time the graphics card needs. `?fine=0` in the address switches the fine ground off.

**The country around.** The same computers also get a finer view of what lies outside the 6 km square you fly in: 16 km around it with a height every 4 m, a photo at 2 m and up to 520,000 single trees, and 41 km with a height every 10 m and a photo at 5 m (Everest and Mauna Kea have coarser sources and no trees there). That is another 13 to 31 MB, and about 1.4 GB on the graphics card. On the screen it is fetched last: you can jump before it is there, and the coarse country then turns into the fine one within four seconds. In a headset driven by the PC it is loaded before the jump. Phones and a headset on its own never fetch it. `?ring=0` switches it off.

**Near and far.** The ground is a grid that gets finer towards you, and it gains layers of texture and relief up close. Trees come in three steps and turn into flat pictures in the distance.

### Changing the made-up lines

`build/terrain.mjs` first flies each line with the game's own physics, then carves the mountain around that flight and lets rain erode it. That is why every line can be flown. After changing the points of a line in `src/courses.js`, run `node build/terrain.mjs ridge`. It takes about a minute per line. Changing only the sun or the texts needs no rebuild. Their other lines (`build/lines/`) were searched on the finished mountain, which stays as it is but for the ledge to jump from.

### Pictures

All pictures are WebP. `python build/webp.py` turns new jpg files under `assets/` into WebP.

### Building a real place

Needs Python with `numpy` and `opencv-python`, and an empty work folder for the downloads (up to a few hundred MB per place).

```
python build/real.py eiger work          # Swiss places: fetch and prepare
python build/fine.py eiger work          # the fine ground, after real.py (about 1 GB of downloads)
python build/ring.py eiger work          # the country around, after real.py (about 700 MB of downloads)
python build/world.py everest work       # Everest and Mauna Kea
python build/ring_world.py everest work  # the country around these two, after world.py
node build/line.mjs eiger work list      # cliffs to jump from
node build/line.mjs eiger work 5         # look for a flyable line from cliff 5
node build/place.mjs eiger work 5        # test it and write assets/eiger/
```

The lines in the game are kept in `build/lines/`; `node build/place.mjs eiger work` without a number uses them again. The search is partly chance and finds a different line each time.

**Another line for a place.** Describe in `build/plans.mjs` where to look for it, under a name such as `eiger_west`, and add it to `LINES` in `src/courses.js`, with a `spot` to land on: open and level ground, low enough past the finish that a parachute gets there (it flies 2.3 m far for every metre of height). Then

```
node build/line.mjs eiger_west work list      # cliffs to jump from
node build/line.mjs eiger_west work 5         # look for a line from cliff 5: writes work/eiger/eiger_west_5.json
```

Copy that file to `build/lines/eiger_west.json` and run `node build/place.mjs eiger work`. It cuts the ledges of all lines, keeps the trees out of their way and flies each of them as a test.

Mauna Kea uses `node build/aim.mjs` instead of `line.mjs`: the volcano is flatter than a wingsuit glides, so the flight starts in the air and is aimed at the gap between the telescopes. `build/pilot.mjs` makes the pilot and the suit, also the lighter one for headsets (needs `npm install meshoptimizer`). `s2.py`, `ringlib.py`, `ledge.mjs` and `store.mjs` are parts the others use. `python build/ringlib.py "assets/*"` tells the game about ring files that were copied in by hand.

## Credits

- Inspired by Low Sun, a downhill longboard game by brandongalang. No code or pictures of it are used here.
- Ground and rock textures from [Poly Haven](https://polyhaven.com), CC0.
- Swiss heights, aerial photos and maps (among them swissALTI3D, swissALTIRegio, swissSURFACE3D Raster and SWISSIMAGE): Source: [Federal Office of Topography swisstopo](https://www.swisstopo.admin.ch/en/free-geodata-ogd).
- Which woods bear leaves and which needles: Waldmischungsgrad of the Swiss National Forest Inventory (Landesforstinventar LFI), Source: Federal Office for the Environment FOEN (BAFU) and Swiss Federal Research Institute WSL, from [opendata.swiss](https://opendata.swiss).
- Everest heights: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Colours: contains modified Copernicus Sentinel data 2024.
- Mauna Kea heights and photo: U.S. Geological Survey (3DEP, The National Map), public domain.
- Distant ground of the Swiss places and Mauna Kea, and gaps in the finer photos: [Sentinel-2 cloudless](https://s2maps.eu), edition of 2016, by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); colours adapted. Distant heights where the finer country is not loaded: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) by Mapzen/Tilezen and their sources.
