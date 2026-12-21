a medieval rts game for showcase

# you can play it from here: https://tunasafa.github.io/medieaval-days/

right now it is playable strategy game mostly for showing what is being done than a good storyline
the more it is played the more bugs and failures will be notices since it is extremely hard to make games like these and think about 10000 aspects of every element
if you notice a bug or fatal error please let me know for future updates and improvements

# i am open to partnering to develop this game further.

version 0:

<img width="2558" height="1360" alt="Screenshot 2025-09-01 at 10 42 26" src="https://github.com/user-attachments/assets/04e05a68-d3d5-435b-8cf4-fd861d7bf2af" />

# v1.0
#  

<img width="2560" height="1440" alt="Screenshot 2025-09-01 at 17 32 51" src="https://github.com/user-attachments/assets/44e9272e-111b-4a74-b459-cdf6f2b45d94" />


<img width="1555" height="832" alt="Screenshot 2025-09-01 at 17 36 28" src="https://github.com/user-attachments/assets/52262901-e901-4446-bbee-4baa4c9626b7" />

# current progress / latest version

<img width="1200" alt="current medieval days start menu with battlefield background" src="assets/screenshots/version-2026-07-31-progress-1.png" />

<img width="1200" alt="current medieval days gameplay hud, fog of war, town centers and faction buildings" src="assets/screenshots/version-2026-07-31-progress-2.png" />

# player kinds and town centers

In online play the host plays as Crown Kingdom and the guest plays as Sun Emirate. In LAN play either seat can use any of the five civilizations below.

| civilization | strength | mount | siege engine | vehicle |
| --- | --- | --- | --- | --- |
| Crown Kingdom | Long-range archers | Horse | Royal Trebuchet | March Tower |
| Sun Emirate | Speed | Camel | War Elephant | Kite Chariot |
| Iron Host | Sturdy, well-armoured troops | War boar | Walking Keep | Shield Wagon |
| Night Court | Ambushes on isolated troops | Wolf | Midnight Bell | Mirror Coach |
| Warlike Clan | Wrecking buildings | Bear | Hammerhead | Scaffold Wagon |

Each civilization also has its own buildings, costumes, ships, elite troop and inventions. See [battlefield art](docs/field-art.md) for pictures. The live rules are in `js/civilizations.js`. The longer [design proposal](docs/civilizations.md) and [vehicles and fleets](docs/vehicles-and-fleets.md) also describe ideas that are not in the game. Run `node scripts/check-civilizations.js` to check the proposal's budgets.

latest changes:

- no map comes with bridges any more: where a road meets a river, players build their own from the craftery, and a computer rival cut off by water bridges the river itself. River Valley and Sunken Ruins used to start with stone bridges
- troops keep a body's width apart: a crowd sits close with a little room between neighbours, and walkers go round each other instead of through. Horses, engines and elephants keep more room
- hosting LAN takes a double-click: the launcher fetches Node.js itself if the computer lacks it and opens a room already hosted; the LAN box offers **Download the game** and, when the server runs, **Open LAN lobby**
- the New game box opens at once: its map pictures are drawn ahead of time (`npm run bake:maps`) instead of each map being shaped first, which froze the box for seconds
- blasts hurt friend and foe alike: catapult splash, burning pitch and warship bombs damage your own troops (and bombs your own buildings) as much as the enemy's, so aim siege and ships with care. The camera no longer shakes for any hit or collapse
- villagers repair damaged buildings: select them and right-click the building. Repairing costs half the building's price for its whole health, paid as the work goes. Buildings no longer shake when hit; as they take damage, battlements, chimneys, turret roofs and domes break off, and they go back up when repaired. A building site raises dust only once its builders have arrived
- sharper pictures on every computer with AMD FSR 1 upscaling: when the battlefield is drawn below the screen's resolution (High and Normal on a Retina screen, or any level on a slow computer), it is enlarged along its edges and lightly sharpened instead of stretched and blurred. Edge smoothing is on at every level and changes without a reload, and the graphics levels now differ visibly: Ultra draws twice as finely as the screen, with crisp shadows and full contact shading
- a graphics driver reset during a match no longer leaves the battlefield dark: textures, the sky's light and the water come back by themselves
- one battlefield for every computer: the flat 2D map is gone, with its painted troops, buildings, trees and rocks (about 135 MB of pictures and 3,300 lines of drawing code). The game plays in 3D or tells you on the start menu why this computer cannot: a browser without WebGL 2, one drawing without its graphics card, or a page opened from a file
- graphics levels are now Ultra, High and Normal. Auto reads the graphics card and starts strong cards at Ultra, most laptops at High and older or integrated chips at Normal, then steps down if the pictures come too slowly. Normal is the floor
- the battlefield no longer downloads the old 3 MB painting of trees and rocks before a match, and starting a match no longer waits on two old 2D textures
- waterfalls redone: the river runs to the brink, curls over and falls in an arc clear of the rock, white with air further down, into a pool of spreading foam and spray. All of it moves by colour cycling (as Mark Ferrari painted water), so it costs next to nothing
- Great Waterfall: one great fall, about 400 high, off a high plateau in the top left corner (or along the top or left edge when a town holds the corner). It always pours straight towards the camera, with nothing in front of it, into a lake. The river comes in over the edge of the map and soon falls; below the lake it winds on across the country. Its surface runs downstream, fastest in the middle and slowest by the banks. No bridges: build your own
- Volcano: a tall cone in the middle of the map with a pit of lava in its summit crater. The lava spills over low saddles all round the rim and runs down every side, worked out as lava flows: narrow and quick down the steep cone, spreading into wide tongues at its foot, cooling as it goes. Live lava is lumps of black crust with glowing cracks between them, opening into pools of melt where it runs hottest; the plates ride downhill. Low ridges run down the mountain between the flows, with flat shelves on them, so there is always a dry way up and ground to build on high up. Older flows lie cold on the flanks (walkable)
- Fjords: far higher mountains, sheer walls out of the water, longer and more winding fjords with side arms, and taller falls
- Sunken Ruins: a ruined theatre on a hillside in a free corner, ruins all over the map (shrines, villas, colonnades, lone arches, old road stubs) and an aqueduct of arches
- Autumn Forest and Great Waterfall start without bridges; players build their own from the craftery, and a computer rival cut off by water bridges the river itself
- Mediterranean, a new map in King's Road's place: four warm lands in the corners round an inland sea shaped like a rough cross, none joined to another. Only ships carry an army across; computer rivals ship their waves over and land them on the shore nearest their target. Olive groves, cypresses and umbrella pines, white limestone headlands, sandy coves, low hills. Its own calm-sea ambience and Greek, Iberian and Roman-flavoured music
- troops now step ashore from a transport even where its hull lies well off the beach
- new troops come out in front of the whole building, never on top of its yard wall, fence or target line
- big game looks real rather than cartoonish. Wild horses are sculpted anew and twice as finely: dun with black legs, a dark stripe down the back, faint bars on the legs, a pale muzzle and belly, and a two-tone mane and long tail. Their heads have true horse proportions: deep jowls, a straight face, a broad muzzle with flared nostrils, and tall ears. Bears have broad heads with a dished brow, a thick short snout, small round ears and no fangs showing; their claws are dark horn and mostly hidden in the fur. Wild boars have a dark snout, small tusks and a bristly crest. Every game animal has dark eyes set into the head, with no glinting bead
- coats look like hair, not pressed lumps. Smooth-coated game (horses, deer, gazelles, ibex, chamois, mouflon, wapiti, bison, aurochs, buffalo, bighorn) has a new short-coat surface: fine hair lying flat, with a soft sheen. The fur on bears, boars, moose, reindeer, goats, musk oxen, manes, mounts and fur cloaks is drawn anew: finer strands flowing one way, with less relief. The sculpts lost their lumpy noise, colours vary in broad soft shades instead of blotches, a bear's grizzled tips frost its hump and back, and a short coat no longer collects dark stains in its creases
- climbing redone with inverse kinematics: hands and feet hold still on the rock and nothing sinks into it. Going down a sheer face, troops climb down facing the rock; down a slope that is less steep, they turn and scramble down facing out, crouched, a hand trailing on each side
- six new maps: Great Waterfall, Volcano, Sunken Ruins, Autumn Forest, Fjords and King's Road (since replaced by Mediterranean; see [Maps](#maps))
- twelve new kinds of game, so no two maps share an animal: ibex, chamois, wild goat, mouflon, water buffalo, red junglefowl, brown bear, wapiti, musk ox, capercaillie, wild horse and pheasant
- online matches send about 95% less: only what changed since the last update, so a big battle no longer stutters on a home connection
- picking another building in the build menu switches the order to it; the same button again, right-click or Esc cancels, and Esc no longer drops you out of full screen in Chrome, Edge and Brave
- runs on weaker computers: graphics levels under Settings, full game speed even at a low frame rate, no more freezes when a building goes up or comes down, and less than half the triangles per picture
- lifelike portraits of the five leaders on the kingdom cards, and a minimap frame that always fits its map
- rivers meander and braid, lakes have bays, arms and islets, and the isles have headlands, coves and reefs; no more round or oval water on any map
- water lies in real basins now: shoals, eroded banks, wet edges, shadows and reflections of cliffs, and surf only on the open sea
- all six maps are about 56% larger (20000 by 15360), with more resources and animals to match
- new castle-wall menus and battle screen carved from stone, oak and iron, with a wider view of the battlefield
- order buttons filled with the building or soldier they stand for, a training line where a click cancels and refunds, halt, fall back and select orders for soldiers, and a panel that shows who does what
- new lettering, the start menu beside the castle, and a portrait of each people's best-known face when you choose a kingdom
- the world, the minimap and the map previews are rectangular now
- rebuilt the battlefield in 3D with a distinct architecture, army, fleet and set of inventions for each civilization
- added six maps with real heights, cliffs, rivers, lakes and bridges: River Valley, Red Canyon, Frost Peaks, Emerald Isles, Dune Sea and Blackwood Moor
- added cavalry, an elite troop and a signature vehicle per civilization, and the stable that trains riders
- made long routes about ten times quicker to compute
- added a Solo Game setup where you choose your civilization and 1-4 rivals, who always play the other civilizations; online hosts choose their opponents in the multiplayer menu
- tied the CSS and JavaScript URLs to each deploy so a reload never mixes old and new files
- bounded long-match growth (200 units per human player, 120 per computer faction, 20 queued units per building), lighter path searches, and cleanup of dead/offscreen unit sprites
- fixed simulation timing across display refresh rates, added guest movement interpolation, and bounded multiplayer snapshot buffering with acknowledgements and slow-guest recovery
- prepared online multiplayer for GitHub Pages by adding a Render free-tier signaling server Blueprint and wiring the game to `wss://medieaval-days-signal.onrender.com`
- made multiplayer players real opposing sides: host is Player One, connected friend is Player Two, with separate units, buildings, resources, population, age, tech, fog of war and command control
- added Player Two desert faction visuals for multiplayer and expanded faction/player-kind support with different town center and building art
- simplified the multiplayer menu so normal players use only Host Room, Join Room, Copy room code, and Start Game, with the server URL hidden under Advanced
- changed building construction so standard buildings are now placed as ghost foundations and must be built by 1-4 selected villagers
- added multi-villager construction speed scaling, with each assigned villager taking a separate border/corner work spot and using the gathering animation while building
- added construction progress bars on foundations and delayed house population until the house is fully built
- added development speed scaling so newly queued units and research complete faster as the player advances ages and completes more technologies
- redesigned the start menu with a battlefield background, cleaner options, and enemy count selection before the match starts
- expanded the game to a large rectangular map with a matching minimap and click / drag minimap camera navigation
- improved large-map performance with pathfinding cache tuning, lighter minimap rendering, and better unit / asset drawing behavior
- added multiple enemy factions with their own colors and asset sets, including Iron Host, Sun Emirate, Night Court, and Warlike Clan
- improved enemy AI so rival bases expand from safer positions, respect terrain better, and send clearer attack pressure
- added the tech tree and research system with Blacksmith, Town Center, and University upgrades
- added the University building with a custom high-quality building asset
- improved bridge placement so bridges handle wider procedural rivers and connect paths more reliably
- improved bridge visuals and footprints so bridges read better on the terrain
- expanded the background music playlist with local medieval tracks and credits in `assets/music/README.md`
- improved RTS quality-of-life UI, including idle villager tracking, tech tree view, research progress, settings, tooltips, and cleaner command panels
- changed multiplayer networking to WebRTC rooms, using the Node server only for signaling instead of direct-IP gameplay traffic



previous updates:

- improved enemy movement/ai so enemy units use pathfinding and respect terrain better
- improved mechanics for embarking / disembarking units with transport ships
- added visible projectiles for catapult, ballista, archer and crossbowman attacks
- replaced generated music with better 8 bit CC0 medieval chiptune songs

possible future updates:

- completely isometric tiling map configuration
- 2 and more player real time playable option

## The battlefield

Move the pointer to the inside edges of the battlefield to pan. Scroll to zoom around the pointer, use the rotation buttons or `[` and `]` to turn, and middle-drag to turn and tilt. The center camera button restores the starting angle and zoom around the current location. The ground plan in `js/utilities.js` supplies both building geometry and navigation footprints. Land units deploy in front of the building that produces them, with completed training held until a clear spot opens.

The 3D view uses Three.js r180, vendored under `vendor/three` for offline use. It needs WebGL 2 on a graphics card, and a web server or the LAN launcher. A computer that cannot draw it is told why on the start menu. Settings > Graphics has Auto, Ultra, High and Normal; Auto picks a level from the graphics card and steps down if the pictures come too slowly. See [battlefield art](docs/field-art.md) for previews and the code layout.

Troops reach high ground on foot: round by a slope or a mountain trail, or hand over hand where the step is no more than about twice their height. Riders and engines must go round. At the university every civilization can research its own lift, such as the Treadwheel Crane or the Night Gondola. Villagers build its two stations, one at the foot of a cliff and one on top, and have to walk or climb to both.

Ships steer round each other, pass on the right, and lie side by side when sent to the same place.

## Maps

Each map has its own ground, trees, weather and two kinds of game.

| Map | What it is like | Game |
| --- | --- | --- |
| River Valley | Green hills split by a forked river. Bridge it where the roads meet the water. | red deer, wild boar |
| Red Canyon | Stepped mesas above a deep river gorge. Few ways down. | bison, bighorn |
| Frost Peaks | A snowbound massif with narrow passes and cold lakes. | reindeer, snow bear |
| Emerald Isles | Home islands joined by causeways. Fleets decide it. | giant tortoise, peafowl |
| Dune Sea | Open dunes, rock outcrops and a handful of oases. | gazelle, ostrich |
| Blackwood Moor | Dark woods, winding water and old granite tors. | moose, aurochs |
| Great Waterfall | A high plateau at the top left of the map, a great waterfall pouring towards you into a lake and a river winding on across the map. No bridges: build your own. Only a few ramps lead up, and the high ground holds the best gold and stone. | ibex, chamois |
| Volcano | A tall cone with a pit of lava in its crater; lava spills over the rim and runs down every side. Dry ridges between the flows lead up to flat shelves you can build on. Live lava cannot be crossed; old cold flows can. The gold lies close to the heat. Smoke and sparks rise from the vents. | wild goat, mouflon |
| Sunken Ruins | A drowned city of straight canals, paved streets, colonnades and a temple island, a ruined theatre on a hill, and ruins and an aqueduct all over the country. Paving is quicker to walk on. | water buffalo, red junglefowl |
| Autumn Forest | Red and gold woods with small clearings, with more wood than any other map, cut by a river with no bridges. Fell your own way through and build your own crossings. | brown bear, wapiti |
| Fjords | Snowy mountains cut by long, winding arms of the sea, valleys from every town to the middle, and falls over the cliffs. Ships can land troops far inland. | musk ox, capercaillie |
| Mediterranean | Four warm lands in the corners round an inland sea, none joined to another: gulfs, coves, white headlands and small isles out in the water, low hills, olives, cypresses and umbrella pines. Every town starts on its own land; build a harbour, because only ships can carry an army across. With five kingdoms, two share the land at the top right. | wild horse, pheasant |

Mountain streams on Great Waterfall and Fjords slow walkers down.

## Gathering and hunting

Villagers bring their loads to the town center or to the nearest finished house, whichever is the shorter walk, so a house beside a forest or mine saves time.

Every map has two kinds of wild animals. Right-click one with villagers, riders or archers to hunt it, then let villagers cut up the carcass for food. Point at an animal to see how much food it holds, and whether it fights back or is too fast for villagers.

## Game audio

[Listen to the preview](docs/audio-preview.mp3): voices and conversations from all five civilizations, alerts, and recorded work, battle and animal sounds.

Each map has its own music, and battle music fades in when a fight is in view. Each map also has its own ambience: wind, water, birds, surf, or the roar of the waterfall and the volcano, which grows as you look closer. Axes, picks, hammers, blades, bows, collapses and animals are heard where they happen on screen. Units answer in several ways, grumble when clicked too often, introduce themselves when trained, and chat with each other when nothing is happening.

In **Settings**, in the menu or during a game, music, ambience, effects, alerts and voices each have their own volume. Choose a civilization under **Preview voices from** and press **Play** beside **Unit voices** to hear it. See [Game audio](docs/audio.md) for what plays when, the credits and the rebuild steps. Music credits are in [assets/music](assets/music/README.md).

## Combat

In every mode, idle combat units engage visible enemies near their posts and prioritize enemies attacking their faction. They pursue until they can strike, switch targets while threats remain nearby, and return to their posts when the area is clear. Ridges can block direct ranged fire.

Warships lob bombs at ships, coastal troops, and buildings up to 640 world units away. Select a warship and **Shift + right-click** a point to fire one volley there. Bombs damage everything within 64 world units of impact, your own troops, ships and buildings included, and warships stay in navigable water when moving into range.

## Play on a local network

**LAN Multiplayer** appears on the start menu on GitHub Pages and when you open a downloaded `index.html`. A browser page cannot start programs on your computer, so one player double-clicks a launcher. The game itself runs in both players’ browsers.

1. **Host** — Click **Download the game** in the LAN box, extract the ZIP and double-click `Start LAN.cmd` on Windows or `Start LAN.command` on macOS. On Linux, run `sh "Start LAN.command"` in the game folder.
2. The browser opens on a room already hosted. Change your civilization or rules if you like (they stay open until the guest joins), then share the **Invite link**. Keep the launcher window open.
3. **Guest** — Connect to the same network. Open the invite in a browser or paste it into **LAN Multiplayer → Join a friend**. You can also enter the host’s local IP address and supply the room code in the lobby. Choose a civilization and click **Join LAN**. The guest needs no installation.
4. Once both civilization assignments appear, the host clicks **Start Game**. Close the launcher after the match to stop serving the game.

The launcher uses Node.js 18 or newer if the computer has it. Otherwise the first start downloads the current Node.js 24 LTS (40 to 60 MB) from nodejs.org into `.runtime` in the game folder, checks it against the SHA-256 sums nodejs.org publishes, and uses that copy from then on, offline too. Nothing is installed elsewhere; deleting the folder removes it. The server’s one library, `ws`, ships with the game in `server-vendor`, so there is no `npm install` step.

The first time, macOS may refuse a file downloaded from the internet: go to System Settings → Privacy & Security and choose **Open Anyway**. Windows may show “Windows protected your PC”: choose **More info**, then **Run anyway**.

Double-clicking the launcher while the server already runs opens its lobby again. While the server runs, the LAN box on GitHub Pages offers **Open LAN lobby** instead of the steps (Chrome and Edge; Safari keeps showing the steps, and **Already running? Open the LAN lobby** works there).

For manual startup, run `npm run lan` and open the printed address. The default is [localhost on port 9000](http://localhost:9000/?lan=1) on the host. Guests use the host’s network address, for example `192.168.1.25:9000`. Use a trusted local network.

LAN supports two human players. The host picks the map. Each player can choose **Random** (the default), **Crown Kingdom**, **Sun Emirate**, **Iron Host**, **Night Court** or **Warlike Clan**. The two civilizations must be different. The server honors manual picks first and draws from the remaining choices when the guest joins. If both players manually pick the same civilization, the guest can choose again and rejoin. Both players see the same lineup before starting. The game keeps those assignments at launch.

**Standard** starts each player with 300 food, 250 wood, 125 stone, and 100 gold. **Sandbox** uses the showcase resource pool. Both presets place matching resource nodes near the starting gates. The host serves the game files and runs the WebSocket relay locally. `npm run server` continues to run the existing online signaling service.

Select villagers to build a **Defense Tower** for 70 wood and 80 stone. Select archers or crossbowmen and right-click a completed friendly tower to garrison them. Each crew member adds one projectile to the volley, up to four crew. Select the tower to unload them. The Feudal Age Blacksmith can research **Improved Tower Ammunition**.

LAN uses a host-authoritative simulation. Guests receive their own economy and visible rival forces. Use the same build on both computers. Hosts can inspect the complete simulation because it runs in their browser.

To run the LAN browser test with the existing multiplayer suite, use `SOAK_LAN=1 CHROME_BIN="/path/to/chrome" npm run test:multiplayer`. The guest starts from a local HTML file, enters a LAN invite, and retries with Random after a duplicate pick. Add `SOAK_LAN_RANDOM=1` to test two random choices.

## Performance and multiplayer validation

Run `npm install`, then `npm test` for runtime, population, relay-buffer, movement,
spawn, and resource-delivery regressions. The reinforcement test advances four
hours of wave timers; it is not a four-hour real-time browser match.

Serve the game with `python3 -m http.server 8000 --bind 127.0.0.1` and run:

```sh
CHROME_BIN="/path/to/chrome" npm run test:performance
CHROME_BIN="/path/to/chrome" SOAK_SECONDS=180 npm run test:multiplayer
CHROME_BIN="/path/to/chrome" SOAK_DIRECT=1 npm run test:multiplayer
```

The multiplayer soak starts its own local signaling server and two browser
windows. It checks real host/guest startup, guest commands, visible armies,
resource deliveries, retained JavaScript heap, sprite counts, and recovery after
the guest stops applying snapshots. Over the relay it also checks that the host
sends under 120 kB a second, that both players see the same armies, buildings,
animals and resources, and that a guest who missed an update asks for a full copy
and gets back in step. `PERF_UNIT_SCALE` and `PERF_FRAMES` increase
the standalone benchmark's workload. These local measurements do not guarantee
a frame rate on every device or internet connection.

Deploy both the browser files and `server.js`, and have both players reload
before starting a new match. The server must include snapshot backpressure and
heartbeat cleanup. Both players need the same game version: the host sends only
what changed since the last update. Each update names the one it follows. A guest
who misses one asks for a full copy. Troops, buildings and animals are sent whole
every ten seconds, and everything every minute.

The host still owns the simulation. Hidden hosting tabs use a timer instead of
animation frames, but browsers may throttle timers or suspend pages, and a
sleeping/closed host cannot continue the match. Keep the hosting device awake
and the game visible for reliable full-speed play; an always-running dedicated
simulation server would be required to remove that browser limitation.
