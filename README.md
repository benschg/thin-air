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

### Flight school

New here? **Flight school** on the start page takes you through everything in about three minutes: jump, glide, look around, dive and level out, turn, roll, follow the line, fly low, open the parachute, find the cross, steer and land. Juno shows every movement first, then you do it, and it goes on when it has worked. Nothing can go wrong: before you hit anything the picture goes dark for a moment and you are back up in the air. Points, times and medals do not count there.

Every step can be skipped (Enter), done once more (R), and you can leave at any time (N); on a gamepad these are Y, X and B, on a phone there are buttons. A step that does not work out gives you a hint, then gets easier, and lets you go on after a while.

In the headset the school is on the board with the lines (B or Y) and in the menu (A or X). A figure with a headset and two controllers stands beside your way and makes each movement; the button it presses lights up, and two rings show where your own hands are. The button "How it works in the headset" on the start page shows the same figure on the screen, one movement after the other.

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
5. You stand on the edge, Juno beside you. Make sure there is room for both arms, spread them and hold them still until the controllers buzz: that measures your reach. About a second later Juno jumps. Now you have three seconds: swing both arms, and you jump after her.

| Your arms | What the suit does |
|---|---|
| Both stretched out | glides, slow and far |
| Both pulled in | drops head first, up to about 310 km/h; spread them to pull out |
| One pulled in, the other out | turns to the side of the arm that is in |
| Both out, tilted like wings | turns to the lower side |
| Both hands tilted at the wrist | fingers up: flatter, fingers down: steeper; a light trim on top of the rest |
| One arm thrown up, the other down, fast | rolls towards the arm that goes down |
| Past the finish: a hand to the hip, squeeze the grip, pull the hand away | opens the parachute |
| Under the parachute: one hand down | turns to that side |
| Under the parachute: both hands down | brakes for the landing |
| Under the parachute: the same with the grip squeezed | pulls the front riser of that side instead: down much faster, and sooner into the turn. Below 14 m it lets go by itself |

| Button | |
|---|---|
| Trigger | on the edge: Juno goes, and once she is gone you jump without a swing; in flight: roll; past the finish: pull the parachute; after a crash or a landing: jump again |
| Grip | at the hip: takes hold of the parachute's handle; under the parachute: the front riser |
| A or X | menu: carry on, start again, another line, another place, settings, leave; once more: back |
| B or Y | see through your own eyes or from behind; where you choose a line: flight school; in the school: skip this step |
| Right stick | look around: turns the view (smoothly or in steps, see the settings); from behind also up and down; press it to look ahead again |
| Left stick | steers too, on top of the arms |

Through your own eyes you see your arms, gloves and wings where your hands really are. On the left forearm you wear a small instrument with the height over the ground, the speed and your points: turn the back of your hand to your face to read it.

The controllers let you feel the flight: wind in a hand that is held out, air that rises or sinks on that side, the ground on the side where it is close, a shiver before the parachute stalls, and short beats for the countdown, a close pass and the line. Under "Settings" in the menu you can choose how much of that you want ("Feeling in the hands": soft, strong, off), how sharply the arms steer ("Arms steer") and where the numbers stand ("Numbers in flight": in the air, on the wrist only, or none).

The small model of the mountain at the lower left shows the line, you (orange) and Juno (teal); the menu can hide it. If the controllers drop out for more than half a second, the flight waits until they are back.

If turns make you queasy, leave "Tunnel in turns" on and "Horizon" on "stays level" (both are the default), or fly from behind.

If the headset cannot keep up, the game draws fewer trees and then fewer dots by itself. With a strong PC there is a second way: stream the PC to the headset (SteamVR with PICO Connect, for example) and open the game in Chrome on the PC. It then uses the finer pictures.

### On a screen

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Bank | ← → or A D | stick | drag sideways |
| Dive / flare | ↑ ↓ or W S | stick | drag up / down |
| On the edge: jump after Juno; in flight: roll; past the finish: pull the parachute | Space | A | tap |
| Look around | drag with the mouse | right stick (press it: ahead again) | drag with a second finger |
| Start over | R | X | |
| Flight path on or off | L | left shoulder button | |
| Moving air: off, subtle, strong | T | | |
| Camera (chase, helmet, far, from the front) | V | Y | |
| Back to the choice of lines | N | B | |
| Pause | P or Esc | Start | |
| Sound / hide the display / frame rate | M / H / F | | |

**The start.** Every flight begins on the edge (on Mauna Kea on the skid of a helicopter), side by side with Juno. She looks over and goes first, after 1.9 seconds, or 1.1 when you jump again. Then a ring counts down three seconds: jump after her. Before she is gone you cannot. For every second you do not use up you get 100 points, for every second you are late you lose 100, up to 1,000. Nobody pushes you: you may stand there as long as you like. The clock starts when you jump, so waiting does not spoil your best time. Within the three seconds it does not matter for the race either, because Juno flies a little slower until you have caught up; what comes on top of that is her lead.

**How it scores.** Points come above all from three things: staying on the line, flying close to the ground, and landing on the cross. Nothing brings the total below zero, and a crash ends the run without points.

| | Points |
|---|---|
| The start | up to 300 for going right behind Juno; more than 3 seconds after her −100 a second, 1,000 at most, taken from the first points you make |
| On the line | 1 for every metre. All of it within 16 to 24 m of the line, nothing beyond 54 to 80 m; hard lines are narrower |
| Close to the ground | within 22 m, more the closer you are, times a multiplier that builds up to ×8 |
| Extras | arches, passing Juno, low rolls; past the finish a late pull, up to 1,500 |
| Landing | 3,000 on the cross, falling to nothing at 60 m, and 500 more on your feet |
| Away from the line | after 3 seconds −50 a second. Whoever is close to the ground pays nothing: a daring detour is fine |
| Landing elsewhere | from 120 m on −5 for every metre, 1,000 at most; in the water −1,000 (beside a raft −300); among trees or on a roof −800 |
| Hard landing, or the reserve had to open | −300, −500 |

The orange band in the air is the line, down to the cross. It bends towards you when you drift off, and L puts it away. Past the finish the sign says when to pull: "Fly on" while the cross is still out of reach, then "Pull". At 46 m the reserve opens by itself. Flying low is also faster, because the air carries better close to the ground. Glancing touches cost speed, steep ones end the run.

**Under the parachute.** It flies about 38 km/h and gets 2.3 m far for every metre down. Bank turns it, dive brings it down faster, flare pulls both brakes. For a soft landing, flare all the way from about 4 m over the ground, not earlier: held too long, the parachute stalls and drops. How you come down depends on speed, sinking and the ground: standing, running it out, sliding, rolling, into the water, into a tree, or badly. On the ground the space bar skips to the result.

**The lines.** Every mountain has two or three ways down. Before you jump, a model of the mountain shows them all, with the height of the line over the ground, how hard it is and how long Juno takes. Pick one with ↑ ↓, its number or a click, turn the mountain with the mouse, and go to the edge with the space bar.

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

The game itself:

| File | What it does |
|---|---|
| `index.html`, `style.css` | The page |
| `src/main.js` | Loading, input, the loop, the display |
| `src/start.js`, `src/result.js` | Start screen, and how a flight went |
| `src/plan.js`, `src/study.js` | The choice of a line: the mountain as a model, the profile, what is known about each line |
| `src/courses.js`, `src/look.js` | The places and their lines, their sun, air and ground |
| `src/records.js` | Best times, points and medals |
| `src/suits.js`, `src/wardrobe.js`, `src/suitpage.js` | The table of suits with their goals; the page to choose one, on the screen and in the headset |
| `src/game.js` | One flight: contact, crash, parachute, rival, camera |
| `src/around.js` | Looking around with a stick, the mouse or a finger, and how the view finds its way back ahead |
| `src/edge.js` | The start: where the two stand, how they jump, the three seconds, and the camera until then |
| `src/level.js` | A place made ready ahead: its files, its land and its picture on the card, while the lines are still being looked at |
| `src/curtain.js`, `src/room.js` | What is seen while that goes on: somebody glides down the chosen line as far as the loading has got, on the screen and in the headset |
| `src/fetched.js`, `src/airwork.js` | How the workers fetch their files; the light of the headset's sky, worked out beside the picture |
| `src/flight.js` | Flight model and autopilot, shared with the tools |
| `src/score.js`, `src/spot.js`, `src/way.js` | What gives and what costs points; the landing places; the flight path in the air |
| `src/ragdoll.js` | The pilot after a crash: stiff parts that hang together at the joints |
| `src/canopy.js`, `src/chute.js` | The parachute: how it opens and flies, with its numbers; how it is drawn |
| `src/landing.js`, `src/rig.js`, `src/landcam.js` | From the pull to the last step: which way somebody lands, where hands and feet go, and the camera |
| `src/cloth.js`, `src/laid.js` | The parachute as a cloth on the ground, and the grass it presses flat |
| `src/vr.js`, `src/arms.js` | The flight in the headset, and how the arms steer: every movement with its limits stands at the top of `arms.js` |
| `src/school.js` | The flight school: the lessons, what Juno shows, how it knows that something has worked, and how it keeps you out of harm |
| `src/schoolview.js`, `src/schoolvr.js` | The same on the screen and in the headset |
| `src/moves.js`, `src/figure.js`, `src/how.js` | The figure that shows how to use the headset: its movements as data, how it is modelled and drawn, and its page |
| `src/hands.js`, `src/feel.js` | Your own arms and the instrument on the wrist; what the controllers let you feel |
| `src/sound.js` | Synthesized sound |

The world and its picture:

| File | What it does |
|---|---|
| `src/land.js`, `src/landwork.js` | Heights, distance to the ground, mountain shadows; which squares of ground to draw how finely |
| `src/outside.js`, `src/outwork.js` | The finer country around a place: fetched and prepared in the background |
| `src/wind.js`, `src/streaks.js` | The moving air, worked out from sun, shade and slopes; the lines that make it visible |
| `src/gpu.js`, `src/wgsl.js` | Picture on the screen (WebGPU) |
| `src/gl.js`, `src/glsl.js` | Picture in the headset (WebGL 2, because headset browsers do not offer WebGPU inside VR) |
| `src/rich.js` | The finer ground, woods and clouds for a headset that is driven by a PC |
| `src/air.js`, `src/meter.js` | Sky and exposure for the headset |
| `src/shade.js` | The shade of trees, houses and clouds, painted once while the place is loaded |
| `src/water.js` | Lakes and the sea |
| `src/trees.js`, `src/things.js`, `src/works.js` | Trees, stones, houses, telescopes, helicopter |
| `src/arch.js`, `src/archwork.js` | The rock arches: what is in their files, and how the flight feels them |
| `src/archlook.js`, `src/archgl.js` | How they are drawn, on the screen and in the headset |
| `src/pilot.js`, `src/suit.js`, `src/pose.js` | The pilot: steps of detail, cloth and gear (one source for both kinds of picture), poses |
| `src/puffs.js`, `src/banks.js` | Smoke, dust and spray; banks of cloud along the slopes |
| `src/relief.js` | The small model of the mountain in the headset |

Helpers: `src/math.js`, `src/noise.js`, `src/dom.js`, `src/program.js`, and `src/tell.js`, a flight recorder for finding faults: `npm run debug` starts the network server and writes what the headset reports to `vr.log`. `serve.mjs` is the server, `build/cert.mjs` makes its certificate.

`npm run format` puts the code in order with [Prettier](https://prettier.io). It leaves the shaders alone: they are text inside the modules.

**Going online.** Every push to `main` is put online by Vercel. There is nothing to build; the build command only checks that the maps and pictures really came from Git LFS, and stops if they did not. Every deployment fetches all of them, about 370 MB, and the free LFS quota is 10 GB a month: better one push with several changes than many small ones.

**Fine ground.** On a computer with a good graphics card the four Swiss places come with one height per metre and a photo at 0.75 m, 30 MB more to load each. Phones and a headset on its own use the lighter files (3 m and 1.5 m). The net of triangles gets denser or coarser with the time the graphics card needs. `?fine=0` in the address switches the fine ground off.

**The country around.** The same computers also get a finer view of what lies outside the 6 km square you fly in: 16 km around it with a height every 4 m, a photo at 2 m and up to 520,000 single trees, and 41 km with a height every 10 m and a photo at 5 m (Everest and Mauna Kea have coarser sources and no trees there). That is another 13 to 31 MB, and about 1.4 GB on the graphics card. On the screen it is fetched last: you can jump before it is there, and the coarse country then turns into the fine one within four seconds. In a headset driven by the PC it is loaded before the jump. Phones and a headset on its own never fetch it. `?ring=0` switches it off.

**Near and far.** The ground is a grid that gets finer towards you, and it gains layers of texture and relief up close. Trees come in three steps and turn into flat pictures in the distance.

**Light and shade.** The mountains' shade is worked out with the heights. Everything that stands on them is painted from the sun into one large picture of the whole place while it is being loaded (8192 dots, one every 0.75 m), and so is the shade of the clouds, 49 km wide. So shade reaches as far as one can see. Close by, on the screen, sharper shade is drawn anew for every picture and handed over to the painted one without an edge. Ribs of rock and hollows are lighter and darker than what lies around them; that is measured once with the slopes.

**The arches.** `build/arch.mjs` carves the three arches of the Rift and the Fjord: a wall of rock in hard and soft beds, split by joints, with hollows where slabs have come off and the fallen blocks underneath (`build/arches.mjs` says what each one looks like). They grow out of the ground they stand on, and the beds run on from the canyon walls. How much sky and sun every point gets, and how much light the ground throws back at it, is worked out there too. A coarse net and the field that a collision is measured with come with the place; the finest net, 300,000 to 630,000 triangles for each arch, is fetched while you stand on the ledge.

### Changing the made-up lines

`build/terrain.mjs` first flies each line with the game's own physics, then carves the mountain around that flight and lets rain erode it. That is why every line can be flown. After changing the points of a line in `src/courses.js`, run `node build/terrain.mjs ridge`. It takes about a minute per line. For `rift` and `fjord` run `node build/arch.mjs rift` afterwards (two to four minutes; `QUICK=1` for a coarser trial), because the arches are kept in a file that `terrain.mjs` writes anew. Changing only the sun or the texts needs no rebuild. Their other lines (`build/lines/`) were searched on the finished mountain, which stays as it is but for the ledge to jump from.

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

Where the way is too narrow for `line.mjs` (a gorge, a gate in a wall), draw a guide by hand in `build/way.mjs` and let it fly along that: `node build/way.mjs` says how.

Mauna Kea uses `node build/aim.mjs` instead of `line.mjs`: the volcano is flatter than a wingsuit glides, so the flight starts in the air and is aimed at the gap between the telescopes. `build/pilot.mjs` makes the pilot and the suit, also the lighter one for headsets (needs `npm install meshoptimizer`). `s2.py`, `ringlib.py`, `ledge.mjs`, `fly.mjs` and `store.mjs` are parts the others use. `python build/ringlib.py "assets/*"` tells the game about ring files that were copied in by hand.

## Credits

- Inspired by Low Sun, a downhill longboard game by brandongalang. No code or pictures of it are used here.
- Textures from [Poly Haven](https://polyhaven.com), CC0, by Rob Tuytel (aerial grass, ground and rock, dirt, forest ground, stones, snow, bark, roof slates), Amal Kumar (marble cliffs, sparse grass), Charlotte Baglioni (leafy and withered grass), Dario Barresi, James Ray Cock, Jenelle van Heerden and Rico Cilliers (rock faces), Dimitrios Savva and Rico Cilliers (planks).
- Swiss heights, aerial photos and maps (among them swissALTI3D, swissALTIRegio, swissSURFACE3D Raster and SWISSIMAGE): Source: [Federal Office of Topography swisstopo](https://www.swisstopo.admin.ch/en/free-geodata-ogd).
- Which woods bear leaves and which needles: Waldmischungsgrad of the Swiss National Forest Inventory (Landesforstinventar LFI), Source: Federal Office for the Environment FOEN (BAFU) and Swiss Federal Research Institute WSL, from [opendata.swiss](https://opendata.swiss).
- Everest heights: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Colours: contains modified Copernicus Sentinel data 2024.
- Mauna Kea heights and photo: U.S. Geological Survey (3DEP, The National Map), public domain.
- Distant ground of the Swiss places and Mauna Kea, and gaps in the finer photos: [Sentinel-2 cloudless](https://s2maps.eu), edition of 2016, by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); colours adapted. Distant heights where the finer country is not loaded: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) by Mapzen/Tilezen and their sources.
