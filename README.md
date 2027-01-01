# Medieval Days

A medieval real-time strategy game that runs in the browser: five civilizations, twelve maps, and play alone against the computer or with a friend online or on a local network.

**Click the picture to play in your browser.** It plays best on a computer in a Chromium-based browser; Safari can run it slowly or lose its 3D view.

<details>
<summary>ⓘ Which browsers are Chromium-based?</summary>

Most used first:

1. Google Chrome
2. Microsoft Edge
3. Opera and Opera GX
4. Brave
5. Yandex Browser
6. Vivaldi

</details>

<div align="center">
  <a href="https://tunasafa.github.io/medieaval-days/">
    <img src="assets/screenshots/play-banner-palaces.webp" alt="Play Medieval Days" width="100%">
  </a>
</div>

It's a showcase of what has been built so far rather than a story-driven game. A game like this has thousands of moving parts, so if you run into a bug or a crash, please let me know.


## From the first version to the latest

### Version 0 (September 2025)

<img width="49%" alt="version 0" src="https://github.com/user-attachments/assets/04e05a68-d3d5-435b-8cf4-fd861d7bf2af" />

### v1.0 (September 2025)

<img width="49%" alt="v1.0 town" src="https://github.com/user-attachments/assets/44e9272e-111b-4a74-b459-cdf6f2b45d94" /> <img width="49%" alt="v1.0 close-up" src="https://github.com/user-attachments/assets/52262901-e901-4446-bbee-4baa4c9626b7" />

### v2 (July 2026)

<img width="49%" alt="v2 start menu with battlefield background" src="assets/screenshots/version-2026-07-31-progress-1.png" /> <img width="49%" alt="v2 game screen with fog of war, town centers and faction buildings" src="assets/screenshots/version-2026-07-31-progress-2.png" />

### v3 (December 2026), the latest

<img width="100%" alt="v3: a Valmere palace and houses on the Mediterranean map, with the game screen around it" src="assets/screenshots/version-2026-12-21-town.webp" />

<img width="32.5%" alt="Start menu: a king reviews his army in an arena, with the title in the corner and the choices along the foot" src="docs/menu/start.webp" /> <img width="32.5%" alt="v3: Valmere and Shamsar troops fighting on River Valley" src="assets/screenshots/version-2026-12-21-battle.webp" /> <img width="32.5%" alt="v3: the waterfall on the Great Waterfall map" src="assets/screenshots/version-2026-12-21-waterfall.webp" />

## What's new in v3

- **A 3D battlefield** in place of the flat map: real hills, cliffs, rivers, lakes, waterfalls and weather. Graphics levels Ultra, High and Normal, picked automatically for your computer.
- **Five civilizations**, each with its own buildings, troops, mount, siege engine, vehicle, ships and inventions. In **Solo game**, choose yours and 1 to 4 computer rivals.
- **Twelve maps**, each with its own landscape, music, ambience and wild animals. No map comes with bridges: build your own where the roads meet the water.
- **LAN multiplayer**: double-click a launcher and your browser opens on a room ready to share. Your friend needs only a browser.
- **More to do on the field**: hunting, climbing cliffs by hand, cliff lifts, city walls with gates, and towers manned by archers.
- **Farms and faith**: sow and reap fields, build a shrine, send priests to pray and heal, and spend their Faith on blessings.
- **The Wandering Storm**: a storm rises from your shrine and walks across the map to where you send it. Lightning takes the highest thing near it, enemy priests can drive it back to you, and its rain makes fields grow.
- **The Creeping Drought**: a dry spot spreads over the land, crops wither and marches slow down. Land near water stays green, workers can save a field, and the rain of a storm ends it.
- **The Witch under the Ship**: she sells curses for no gold, only Doom. Praying priests pay it off. At full Doom every curse you bought strikes your own people.
- **Computer rivals as tough as you like**: on Easy they send small attacks straight at you; on Medium they also farm, build and invent; on Hard they attack in strength, pick troops against yours, guard their homes, raid and retreat.
- **Four ways to win**: destroy the last palace, hold the Moot Hill, befriend most free villages, or have the most renown when time runs out. Short, normal or long.
- **Teams**: you and a friend against the computers, with shared sight, open gates and goods sent to each other. Computers can also stand together against you both, or everyone fights alone.
- **Free villages**: no army can take one. Help when a village asks for bread, a priest or soldiers, and it becomes your friend and sends goods. Disasters called down on it cost you its trust.
- **Carts**: workers carry goods on their backs, then with a pull cart, then with a cart drawn by their people's own riding beast. Each step carries more and goes faster, most of all on roads.
- **Ploughs**: fields are dug by hand at first. Later one worker and a beast plough a whole field, and an iron plough makes it bear half as much food again.
- **Ways**: paths appear where your workers walk most. Lay gravel and then paving on them, and everybody walks faster there, enemies too.
- **Two languages**: English and Turkish, chosen in the start menu or in Settings, also in the middle of a match. Two friends may each play in their own. To change or add words, see `js/language-tr.js`.
- **Scaffolds and hoists**: every building and wall goes up inside a scaffold that grows deck by deck. Inventions brace it, then add a hoist that lifts the loads. Each step builds and mends faster.
- **Fishing from the shore**: send workers to the water's edge with spears, and later with thrown nets. Fishing boats learn to close a ring of net round a whole shoal.
- **Damage you can see**: buildings lose battlements and roofs as they are hit, and villagers can repair them.
- **Careful aim**: catapult splash, burning pitch and warship bombs hurt your own troops and buildings too.
- **Orderly crowds**: troops keep a little room between them and walk round each other instead of through.
- **Full sound**: voices for every civilization, recorded animals and battle sounds, and music for each map.

<details>
<summary>Earlier changes</summary>

- online multiplayer through rooms (WebRTC), with a small signaling server; host and guest are real opposing sides with their own economy, fog of war and controls
- computer rivals with their own colors and bases, which expand from safe ground and attack in waves
- construction by villagers: buildings are placed as foundations and built by up to four villagers, faster with more hands
- a tech tree with Blacksmith, Town Center and University research, and ages that speed up training
- transport ships that carry troops, and visible arrows, bolts and stones
- a large map with a minimap you can click and drag
- quality-of-life tools: idle villager button, tooltips, settings and clearer command panels
- steadier play over long matches and on any screen refresh rate

</details>

## Civilizations

In LAN and solo play you can choose any of the five. In online play the host is Valmere and the guest is Shamsar.

| Civilization | Strength | Mount | Siege engine | Vehicle |
| --- | --- | --- | --- | --- |
| Valmere | Long-range archers | Horse | Dawnhurler | March Tower |
| Shamsar | Speed | Camel | Walltusker | Kite Chariot |
| Ferrgard | Sturdy, well-armoured troops | War boar | Walking Keep | Turtleback Wagon |
| Noctharn | Ambushes on isolated troops | Wolf | Midnight Bell | Mirror Coach |
| Skarnvik | Wrecking buildings | Bear | Rubblemaw | Mending Wagon |

Pictures of every civilization's town, army and fleet are in [battlefield art](docs/field-art.md).

## Maps

| Map | What it is like |
| --- | --- |
| River Valley | Green hills split by a forked river. |
| Red Canyon | Stepped mesas above a deep river gorge, with few ways down. |
| Frost Peaks | A snowbound massif with narrow passes and cold lakes. |
| Emerald Isles | Home islands joined by causeways. Fleets decide it. |
| Dune Sea | Open dunes, rock outcrops and a few oases. |
| Blackwood Moor | Dark woods, winding water and old granite tors. |
| Great Waterfall | A high plateau and a great waterfall pouring into a lake. The best gold and stone are up top. |
| Volcano | A tall cone with lava running down every side, and dry ridges you can build on. |
| Sunken Ruins | A drowned city of canals, paved streets and colonnades. Paving is quicker to walk on. |
| Autumn Forest | Red and gold woods with more timber than any other map. Cut your own way through. |
| Fjords | Snowy mountains cut by long arms of the sea. Ships can land troops far inland. |
| Mediterranean | Four lands round an inland sea, none joined to another. Only ships carry an army across. |

## How to play

- **Camera**: move the pointer to the edge to pan, scroll to zoom, `[` and `]` or middle-drag to turn.
- **Gather**: villagers bring loads to the town center or the nearest house, so a house beside a forest or mine saves walking. Right-click a wild animal to hunt it, then let villagers cut up the carcass. Warships and catapults can hunt too: their blasts hurt any animal they land near.
- **Build and repair**: pick a building from the bottom bar and villagers build it. Right-click a damaged building with villagers to repair it, for half its price.
- **Fight**: idle troops defend their post, chase nearby enemies and come back when it is clear. Put archers in a **Defense Tower** to add to its volley. Select a warship and **Shift + right-click** to bombard a spot; the archers on her deck shoot by themselves at enemies who come close.
- **Climb**: troops on foot climb short cliffs by hand. Riders and engines go round, or use a lift you research at the university.
- **Settings**: graphics, and separate volumes for music, ambience, effects, alerts and voices.

## Play with a friend on a local network

1. **Host**: open **LAN multiplayer** in the game, click **Download the game**, extract the ZIP and double-click `Start LAN.cmd` (Windows) or `Start LAN.command` (Mac). On Linux run `sh "Start LAN.command"` in the game folder.
2. Your browser opens on a room already hosted. Pick your civilization and rules, then send the **Invite link** to your friend.
3. **Guest**: on the same network, open the invite link, choose a civilization and click **Join LAN**.
4. The host clicks **Start Game**. Keep the launcher window open while you play.

The first start may download Node.js (40 to 60 MB) into the game folder; nothing is installed anywhere else. The first time, macOS may block the file: go to System Settings → Privacy & Security and choose **Open Anyway**. On Windows choose **More info**, then **Run anyway**.

## For developers

Plain JavaScript with Three.js r180 (in `vendor/three`), served as static files. The game needs WebGL 2 and must be served over HTTP, not opened from a file.

- `npm install`, then `npm test` runs the rule, movement and multiplayer tests.
- `npm run lan` starts the LAN server by hand (port 9000); `npm run server` runs the online signaling server.
- `npm run bake:maps` redraws the map pictures in the New game box.
- `CHROME_BIN=... npm run test:performance` and `npm run test:multiplayer` run browser benchmarks and a host-and-guest soak test. Add `SOAK_LAN=1` to soak the LAN mode. `node scripts/teams-soak.js` plays two friends against computers.

The host's browser runs the whole simulation, so keep the hosting computer awake and the game visible. Both players need the same game version.

More detail: [civilization rules](js/civilizations.js), the [civilization design](docs/civilizations.md), [vehicles and fleets](docs/vehicles-and-fleets.md), [battlefield art](docs/field-art.md), and [game audio](docs/audio.md) with its [preview](docs/audio-preview.mp3) and [music credits](assets/music/README.md).
