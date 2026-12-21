# Battlefield art

The 3D battlefield draws everything from code: land, water, plants, buildings, people, animals, machines and effects. There are no model files to download. Three.js r180 is the only library.

![Crown Kingdom town with a raised wall, two gates, yards and workshops](field-town.webp)

## Five ways to build

| Civilization | Architecture | Yards and details |
| --- | --- | --- |
| Crown Kingdom | Pale stone keeps, timber framing, slate spires and clay roofs | Post fences, flower beds, straw training figures, horses |
| Sun Emirate | Sandstone courts, pointed arches, tiled domes and minarets | Palms, pools, striped awnings, camels and an elephant at the craftery |
| Iron Host | Battered stone bases, red posts and tiered, upswept roofs | Plastered walls, bells, cherry trees, boar pens |
| Night Court | Dark lancet halls, spires, rose windows and violet light | Iron fences, statues, fountains, bare trees |
| Warlike Clan | Log longhouses, thatch and turf, crossed beast-head gables | Stake palisades, totems, standing stones, bear pens |

The town center is a palace, the largest building on the field: a royal chateau, a domed court with a long portal, a five-roofed pagoda hall on stone terraces, a cathedral with cloisters, and a chief's hall under stacked beast-head roofs. All five share one ground plan (`BUILDING_GROUND_PLANS` in `js/utilities.js`), so a change to the layout must be made in both places.

Each building shows its trade: bays and a drill yard for the barracks, butts and a shooting lane for the archery range, stalls and a paddock for the stable, a half-built engine and a crane for the craftery, a forge and chimney for the blacksmith, gardens and instruments for the university, and a slipway for the navy.

## Armies and fleets

![All eleven land roles of the five civilizations](field-army.webp)

| Civilization | Mount | Siege engine | Vehicle |
| --- | --- | --- | --- |
| Crown Kingdom | Horse | Royal Trebuchet | March Tower |
| Sun Emirate | Camel | War Elephant | Kite Chariot |
| Iron Host | War boar | Walking Keep | Shield Wagon |
| Night Court | Wolf | Midnight Bell | Mirror Coach |
| Warlike Clan | Bear | Hammerhead | Scaffold Wagon |

![Five fleets on a lake](field-fleet.webp)

## Maps

| Map | Land | Game |
| --- | --- | --- |
| River Valley | A river between meadows and rocky hills | Deer, wild boar |
| Red Canyon | Stepped mesas, dry gulches and a river in the gorge, with junipers, Joshua trees and cacti | Bison, bighorn sheep |
| Frost Peaks | A snowbound massif with lakes and passes | Reindeer, snow bears |
| Emerald Isles | Wooded islands joined by stone bridges, best held by a fleet | Giant tortoises, peafowl |
| Dune Sea | Dunes and sandstone outcrops around an oasis, with cacti | Gazelles, ostriches |
| Blackwood Moor | Heather hills, dark woods and tarns | Moose, aurochs |
| Great Waterfall | A sheer plateau with a few ramps, two streams falling into a pool and a gorge below; spruce and birch | Ibex, chamois |
| Volcano | An ash-grey cone with a lava lake, lava flows between the towns, basalt spires and charred trees | Wild goats, mouflon |
| Sunken Ruins | A drowned city on a turned grid: canals, paved streets, colonnades, walls and arches, and a temple island in a lagoon; jungle round about | Water buffalo, red junglefowl |
| Autumn Forest | Red maples, golden oaks and birches with small glades, ponds and a meandering river | Brown bears, wapiti |
| Fjords | High land cut by long arms of the sea, skerries offshore, falls over the sea cliffs, snow on the peaks | Musk oxen, capercaillie |
| King's Road | Fields in strips, hedges, dry-stone walls, windmills and haystacks along one great paved road | Wild horses, pheasants |

Heights are real, and every town is connected to every other by land or bridge. The land is computed from the map, its seed and the number of towns, so both players of a network match build the same one.

## Getting up a height

Nobody hops up a cliff. Troops have three ways up, and the route finder weighs them against each other:

- **Walk round.** Natural slopes are used where they exist. Large heights without one get a narrow mountain trail with bends (`planTrails` in `js/terrain.js`), so a new map with high mountains needs no hand-made ramps.
- **Climb.** People on foot climb steps of up to `climbHeight` (about twice their own height), hand over hand, in 2–6 seconds (`js/climbing.js`). Riders and engines cannot. Down a face steeper than 52 degrees they climb down facing the rock; down a gentler one they face out and scramble. The steepest part of the leg decides, once (`unit.way` is `climb`, `down` or `scramble`). The two clips are worked out by inverse kinematics in `scripts/solve-climbs.mjs`, which writes `js/render/climbs.mjs`: hands and feet hold still on the rock while the body moves past them, nothing goes into the rock, and the weight rests between the holds. Clips are baked when the page loads, so the figure files need no new bake.
- **Take a lift.** Each people can research its own invention at the university (`LIFT_KINDS` in `js/lifts.js`). Villagers build a station at the foot and one on top, so they first have to walk or climb to both. Computer rivals climb and use trails, but do not build lifts.

| People | Lift | Carries |
| --- | --- | --- |
| Crown Kingdom | Treadwheel Crane | Everyone, also riders and engines |
| Sun Emirate | Basket Ropeway, the longest | People on foot |
| Iron Host | Cliff Gallery, a timber stair walked at any time | People on foot and riders |
| Night Court | Night Gondola, the fastest | People on foot |
| Warlike Clan | Log Incline | Everyone, also riders and engines |

### What the newer maps add

A recipe in `js/terrain.js` may go beyond water and heights:

- `shape(kit)` works on the raw land before the towns are levelled. The volcano draws its lava there: `kit.band(kit.lava, line)` marks it and `kit.channel(line, depth)` cuts a bed that never runs uphill.
- `finish(kit)` runs once the roads and banks are cut. `kit.stream(line)` lays a mountain stream that ends in a waterfall where the ground drops away to water below. `kit.pave(line)` lays flagstones.
- `lip(...)` sets how steep the banks are, `forest(n, x, y)` where woods grow, `dress(field)` adds fields (King's Road), and `fixtures({ ground, random, fits, put })` sets the solid ruins, hedges, walls, windmills or spires in place of cacti.
- `place: { gold, stone }` puts those resources where the map wants them, `counts` changes how many trees there are, and `highway` lays one great road before the others.

Lava, streams, paving and fields are masks over the height nodes (`field.lava`, `brook`, `paved`, `farm`). Lava is solid ground nobody can cross and glows in the ground shader. Paving makes walkers 30% faster and a stream 40% slower (`Terrain.pace`, used by `slopedConfig` in `js/climbing.js` and by the route costs). Fields follow `Terrain.parcel`, and the ground shader works out the same parcels. Waterfalls are one mesh with a moving picture (`js/render/falls.mjs`). Smoke, sparks and spray over vents and falls in view come from `landmarks` in `js/render/effects.mjs`.

## Wild animals

Herds roam the whole map, graze, and run from people (`js/wildlife.js`; numbers in `GAME_CONFIG.wildlife`). Right-click one to hunt it. A hunter has to keep up with it: villagers can run down slow or tired game, but gazelles, ostriches, chamois and wild horses need riders or archers. Bison, snow bears, moose, aurochs, water buffalo, brown bears and musk oxen fight back and kill a lone villager. The carcass lies where it fell. Villagers cut it up load by load, carry the meat home and leave the bones. New herds wander in later. Animals only move the way they face: they turn first, each kind at its own pace, and then walk.

Every map has its own two species; no two maps share one. Some bodies are cousins of others, scaled as a whole (`cousin` in `scripts/figures/wild.mjs` and `js/render/rig.mjs`): the goat, chamois and mouflon are built on the bighorn, the musk ox on the bison, the wapiti on the red deer. The three fowl share the pheasant's frame (`FOWL`).

A new map names its two species in `wildlife: [...]` in `js/config.js`. A new species needs numbers there, a body in `scripts/figures/wild.mjs` (bake with `node scripts/bake-figures.mjs wild <species>`), and movements in `js/render/wild.mjs`.

## Where things live

| File | Contents |
| --- | --- |
| `js/terrain.js` | Map recipes, heights, cliffs, water and roads for the simulation |
| `js/render/terrain.mjs` | Ground, water, ground cover, sun and sky for each climate |
| `js/walking.js` | Following a route: marching, attacking, gathering and carrying all use it, and it gets people out of tight spots |
| `js/sailing.js` | Hulls, steering and keeping ships apart |
| `js/climbing.js`, `js/lifts.js`, `js/render/lifts.mjs` | Climbing, and the five lifts |
| `js/wildlife.js`, `js/render/wild.mjs` | Herds and hunting; how the animals move, fall and are cut up |
| `js/render/palaces.mjs` | The five town centers |
| `js/render/ornament.mjs` | Patterned roofs, thatch, window tracery and carving for the palaces |
| `js/render/architecture.mjs`, `props.mjs` | The other buildings in five styles, walls, gates, bridges, scaffolds and rubble |
| `js/render/figures.mjs`, `bodies.mjs`, `rig.mjs` | Costumes, animals and engines, body parts, and bone animation |
| `js/render/effects.mjs` | Projectiles, smoke, fire, dust, splashes, debris and collapses |
| `js/render/surfaces.mjs`, `shading.mjs` | Material textures, lighting, fog of war and team colours |
| `js/battlefield-3d.mjs` | Puts the scene together, picking, camera and command-panel portraits |

New modules must also be listed in the import map in `index.html`.

## Performance

Effects belong to actions: blows, deaths, work, deliveries, construction and collapse. Besides weather, clouds, water and torches, nothing moves for decoration. Chimneys and hearths burn only while their building is training or researching.

Objects of one kind share one draw call, and figures are animated on the graphics card. Six hundred soldiers use the same number of draw calls as sixty. The ground has one corner per height on the map (16 by 16 per chunk of 512 units).

Settings > Graphics offers Auto, High, Balanced, Low and Flat map (`LEVELS` in `js/battlefield-3d.mjs`). High has soft 2048-pixel shadows and contact shading; Balanced has sharper 1024-pixel shadows and no contact shading; Low has no shadows or edge smoothing and draws at most 1.2 million pixels. Resolution adapts when frames run long, down to a floor set by the level. Under Auto, when even that floor stays late for two checks running, the game drops a level, down to the flat map, and remembers the level for that graphics card. A browser that draws without its graphics card (SwiftShader, llvmpipe, Microsoft Basic Render) manages a few 3D pictures a second but 60 flat ones, so Auto gives it the flat map at once and says how to turn hardware acceleration on. The choice lives in `localStorage` under `medieval-days-graphics` (`readGraphicsSetting` in `js/asset-manager.js`).

The rules run in steps of 1/60 second. A slow picture lets them catch up by up to a tenth of a second, so a computer that draws ten pictures a second still plays at full speed.

A building that goes up, comes down or opens its gate redoes only the routing grid around it (`_updateAreas` in `js/pathfinding.js`): about a millisecond instead of a whole-map rebuild. Clearances stop at 40 cells (`CLEARANCE_CAP`), which is what keeps the change local; the result is the same as a full rebuild.

## Browsers without 3D

Browsers without WebGL 2, and games opened directly from a file, use a flat Canvas view. Its building sheets come from the 3D models through `node scripts/bake-field-buildings.js`, its animals and dry-country plants through `node scripts/bake-field-wild.js`. Its troops are the older painted sheets, where cavalry, elites and vehicles borrow the nearest painting.

`node scripts/check-field.js` tests models, picking, gates, felling and crowds in a real browser. Add `FIELD_PROOF=/tmp/field` to save the pictures on this page.

## Menus and battle screen

The stone, oak, iron and gold of the interface are carved by code: `scripts/ui-relief.js` turns shapes into heights and lights them, `scripts/ui-pieces.js` holds one entry per picture, and `npm run bake:ui` writes them to `assets/ui`. Add a piece name to bake only that one: `node scripts/bake-ui.js gate`. The frames stretch (`border-image` in `css/style.css`), so one picture serves every window size. Only `menu.webp` and the five `civ-*.webp` pictures are screenshots of the game.

The kingdom cards of the New game screen show one invented leader of each people in front of their palace. `scripts/bake-heroes.py` holds the description of each, paints them with an open image model on your own computer and grades them alike. Order buttons use live portraits from `Battlefield3D.portrait`, cut to the edge of the subject. Headings and buttons are set in Almendra and small text in Alegreya, both in `assets/fonts` with their licences.

The wall at the bottom is flat and 176 pixels high, set by `--console`. On narrow windows its order buttons show a picture and a price, and the name moves to the tooltip. A new technology gets its icon in `UPGRADE_ICONS` in `js/ui.js`.

The world is a rectangle of 20000 by 15360 units. `edgeDistance(x, y)` in `js/config.js` tells how far a point lies inside its border, and `townSites(count)` where the towns stand. The minimap has the same shape.

## Solid objects and running cost

- Trees, rocks, ore and cacti are solid (`js/solids.js`). Cacti grow from the map seed (`growThorns` in `js/terrain.js`) and make way for buildings. Nothing may close off a valley: whatever stands in the only way through is left out (`shutters` in `js/terrain.js`). Routes go round solid things, and workers take a free place beside them. Crops can be walked through. A spent tree or mine opens its ground again.
- Every resource shows how much is left in four stages (`resourceStage` in `js/resources.js`, `LEFT` in `js/render/nature.mjs`). Rocks and ore also take up less ground. Spent ones disappear, trees fall, and the workers go on to the next one nearby. A tree holds 300–500 wood.
- Plants stand still. The view is drawn 60 times a second while it moves and about 30 at rest (`framePace` in `js/game-loop.js`), with at most 3.1 million pixels on High (`LEVELS` in `js/battlefield-3d.mjs`).
- Figures have a fine and a light shape. The fine one is only for close views of small groups.

## Water and coasts

Each recipe in `js/terrain.js` draws its water with a few strokes: `river`, `lake`, `isle` and `bay` take points as shares of the map, each with a half width in world units. A lake is a main stroke with arms, never an ellipse. The order of the seeds mirrors the drawing, so every map has four faces. `warps` bends the ground under the strokes and `coast` breaks up the shoreline, both as `[size, strength]` pairs.

`measureShore` then replaces the distances with true ones, so banks, reeds and surf keep an even width however ragged the coast is. Banks alternate between low beaches and cut edges, and the bed between shoals and deep water. Still water has no foam; only maps with `sea: true` have surf, reefs and whitecaps.

After changing a recipe, check every seed with two to five towns: all towns must reach each other, and `npm test` compares the water in the picture with the water in the rules.
