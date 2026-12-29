# Battlefield art

The 3D battlefield draws everything from code: land, water, plants, buildings, people, animals, machines and effects. There are no model files to download. Three.js r180 is the only library.

![Valmere town with a raised wall, two gates, yards and workshops](field-town.webp)

## Five ways to build

| Civilization | Architecture | Yards and details |
| --- | --- | --- |
| Valmere | Flanders and Burgundy: stepped gables, steep roofs of glazed tile laid in diamonds, square town towers, oak framing | Post fences, flower beds, straw training figures, horses |
| Shamsar | Agha Bozorg in Kashan and the stone mansions of Mardin and Midyat: a great brick dome, slim tiled minarets, terraces, arcades, ribbed domes, wind towers | Palms, pools, striped awnings, camels and an elephant at the craftery |
| Ferrgard | Leaning stone walls, stacked iron-plate roofs with a crest of blades, blunt turrets with ember slits | Plate-topped walls, hanging embers, cypresses, boar pens |
| Noctharn | Dark lancet halls, spires, rose windows and violet light | Iron fences, statues, fountains, bare trees |
| Skarnvik | Viking halls with bowed sides and ship-shaped roofs of thatch, turf or shingle, slanting posts, dragon-head gables | Stake palisades hung with shields, painted rune stones, bear pens |

Everything is measured against someone on foot, who stands 47 tall. Doors are at least 36 and grow with their storey (`RISE` in `js/render/architecture.mjs`). Trees have a height for each kind (`grownHeight` in `js/render/nature.mjs`), from olives at about 100 to spruces at 214, and wild ones differ from it by a sixth at most (`treeGrowth` in `js/solids.js`). Ships are drawn at `AFLOAT` (`js/render/figures.mjs`), which makes their crews life-sized; `HULLS` in `js/sailing.js` must hold the same lengths.

The town center is a palace on a plot of 1260 by 1020, the largest building on the field. The camera turns, so every palace has a finished back and sides as well as a front:

- Valmere: a great hall with a belfry, wings, a chapel and gardens inside a castle wall with towers and a gatehouse.
- Shamsar: a wide palace with a great arch, two slim minarets and a brick dome between terraced stone mansions, round a garden court.
- Ferrgard: a square of halls with corner towers, and a throne hall under a stepped tower on a stone podium.
- Noctharn: a cathedral with cloisters and a tower at each corner.
- Skarnvik: a ring wall with watch towers round a king's hall, two cross halls and a tower of staves, with a longship on its slip.

Noctharn stands on the plan in `BUILDING_GROUND_PLANS` in `js/utilities.js`; the other four have their own (`SEATS`). A change to a layout must be made in both places.

Each building shows its trade: bays and a drill yard for the barracks, butts and a shooting lane for the archery range, stalls and a paddock for the stable, a half-built engine and a crane for the craftery, a forge and chimney for the blacksmith, gardens and instruments for the university, and a slipway for the navy.

The architectural patterns live in `scripts/bake-surfaces.mjs`. With Sharp installed, `ONLY=architecture node scripts/bake-surfaces.mjs` redraws the matching colour and height textures in `assets/surfaces/models`. The game loads those files directly. Append materials to the end of `MODELS` in `js/render/surfaces.mjs` to preserve the layer numbers stored in the figure files.

Window frames have a bevel, a recessed pane and a projecting sill. Each pane carries its own local coordinates for the shadow at the edges and the light inside the room. A rose window fits one stained-glass pattern across its whole opening. Glass reflects the sky as the camera turns, while paper screens diffuse the light. Both share the opaque building mesh.

## Armies and fleets

![All eleven land roles of the five civilizations](field-army.webp)

| Civilization | Mount | Siege engine | Vehicle |
| --- | --- | --- | --- |
| Valmere | Horse | Dawnhurler | March Tower |
| Shamsar | Camel | Walltusker | Kite Chariot |
| Ferrgard | War boar | Walking Keep | Turtleback Wagon |
| Noctharn | Wolf | Midnight Bell | Mirror Coach |
| Skarnvik | Bear | Rubblemaw | Mending Wagon |

![Five fleets on a lake](field-fleet.webp)

## Maps

| Map | Land | Game |
| --- | --- | --- |
| River Valley | A river between meadows and rocky hills | Deer, wild boar |
| Red Canyon | Stepped mesas, dry gulches and a river in the gorge, with junipers, Joshua trees and cacti | Bison, bighorn sheep |
| Frost Peaks | A snowbound massif with lakes and passes | Reindeer, snow bears |
| Emerald Isles | Wooded islands joined by causeways, best held by a fleet | Giant tortoises, peafowl |
| Dune Sea | Dunes and sandstone outcrops around an oasis, with cacti | Gazelles, ostriches |
| Blackwood Moor | Heather hills, dark woods and tarns | Moose, aurochs |
| Great Waterfall | A river enters a high plateau at the map edge, widens into a pool and drops about 400 units over an 848-unit brink. It divides the battlefield all the way to the opposite edge. Players can bridge the lower river. Spruce and birch grow along the high banks. | Ibex, chamois |
| Volcano | A tall cone of dark scoria in the middle, with a pit of lava in its summit crater that spills over saddles all round the rim; live flows down every side, stopping short of the towns; dry ridges between the flows with flat shelves to build on; cold basalt fields from older flows, basalt spires and charred trees | Wild goats, mouflon |
| Sunken Ruins | A drowned city on a turned grid: canals, paved streets, colonnades, walls and arches, and a temple island in a lagoon; a ruined theatre on a hill in a free corner; shrines, villas, colonnades, arches, road stubs and an aqueduct out in the country; jungle round about | Water buffalo, red junglefowl |
| Autumn Forest | Red maples, golden oaks and birches with small glades, ponds and a meandering river with no bridges | Brown bears, wapiti |
| Fjords | Sheer walls out of the sea onto a high fell with snowy peaks, long winding fjords with side arms, valleys from every town to the middle, skerries offshore, falls over the sea cliffs | Musk oxen, capercaillie |
| Mediterranean | Four lands in the corners parted by an inland sea in the shape of a rough cross: winding straits, a basin in the middle, bays, gulfs and coves, a few small isles; low rolling ground, limestone hills in steps, flat-topped headlands with white cliffs, sandy coves below the towns; olives, cypresses and umbrella pines. The towns have their own sites (`sites` in the map's config), one to a land | Wild horses, pheasants |

Heights are real, and every town is connected to every other by land, or by a place where a bridge can be built: no map comes with bridges, and `field.sites` lists the places where the roads meet a river. A computer rival cut off by water builds one there (`bridgeTowards` in `js/ai.js`, using `Terrain.sameLand`). The Mediterranean (`apart: true`) is the exception: its lands are joined only by sea, its roads end at the shore, and a computer rival ships each wave across (`ferryWave`), landing it on the shore nearest its target. Each land is flooded from its own town, or from its middle where no town stands (`anchors`), so all four have game, wood and stone. The land is computed from the map, its seed and the number of towns, so both players of a network match build the same one.

## Getting up a height

Nobody hops up a cliff. Troops have three ways up, and the route finder weighs them against each other:

- **Walk round.** Natural slopes are used where they exist. Large heights without one get a narrow mountain trail with bends (`planTrails` in `js/terrain.js`), so a new map with high mountains needs no hand-made ramps.
- **Climb.** People on foot climb steps of up to `climbHeight` (about twice their own height), hand over hand, in 2–6 seconds (`js/climbing.js`). Riders and engines cannot. Down a face steeper than 52 degrees they climb down facing the rock; down a gentler one they face out and scramble. The steepest part of the leg decides, once (`unit.way` is `climb`, `down` or `scramble`). The two clips are worked out by inverse kinematics in `scripts/solve-climbs.mjs`, which writes `js/render/climbs.mjs`: hands and feet hold still on the rock while the body moves past them, nothing goes into the rock, and the weight rests between the holds. Clips are baked when the page loads, so the figure files need no new bake.
- **Take a lift.** Each people can research its own invention at the university (`LIFT_KINDS` in `js/lifts.js`). Villagers build a station at the foot and one on top, so they first have to walk or climb to both. Computer rivals climb and use trails, but do not build lifts.

| People | Lift | Carries |
| --- | --- | --- |
| Valmere | Crane | Everyone, also riders and engines |
| Shamsar | Ropeway, the longest | People on foot |
| Ferrgard | Cliff Stairs, a timber stair walked at any time | People on foot and riders |
| Noctharn | Gondola, the fastest | People on foot |
| Skarnvik | Log Lift | Everyone, also riders and engines |

### What the newer maps add

A recipe in `js/terrain.js` may go beyond water and heights:

- `shape(kit)` works on the raw land before the towns are levelled. The volcano runs its lava there with `eruption(kit, eruptions, guard)`: a cellular automaton after MAGFLOW on a 96-unit grid. Lava moves only where it lies thicker than its yield, which is thin on steep ground and deep on the flat, so it forms channels on the flanks and lobes below; it cools, faster where thin, stiffens and sets. All eruptions but the last go cold (`field.basalt`); the last stays hot (`field.lava`). `field.lavaArrival` keeps when the lava reached each spot, and the ground shader cycles the glow through it.
- `finish(kit)` runs once the roads and banks are cut. `kit.stream(line)` lays a mountain stream that ends in a waterfall where the ground drops away to water below, and cuts a notch with a level brink and a sheer drop there. Great Waterfall curves the lip across the width of the river. `kit.pave(line)` lays flagstones.
- `lip(...)` sets how steep the banks are, `forest(n, x, y)` where woods grow, `dress(field)` adds fields (`plantFields`, no map uses it now), and `fixtures({ ground, random, fits, put })` sets the solid ruins, hedges, walls, windmills or spires in place of cacti.
- `place: { gold, stone }` puts those resources where the map wants them, `counts` changes how many trees there are, and `highway` lays one great road before the others.

Lava, streams, paving and fields are masks over the height nodes (`field.lava`, `brook`, `paved`, `farm`). Live lava is solid ground nobody can cross; cold basalt can be walked on. The ground shader draws lava as plates of crust (`lavaPlates`, a cell pattern that also gives which way each plate rises, so its rims catch the sun) with glowing cracks between them: yellow down the middle of a crack, orange to red at its edges, with the light spilling onto the rims of the crust. The hotter the lava, the wider the cracks, and here and there they open into pools of melt; cooling lava keeps only thin red seams, and cold flows are lumpy black rock. Where the ground falls away the plates ride downhill, two layers sliding in turn (a flow map); in the pit they drift slowly.

The ground shader draws a stony stream bed. The river surface and the fall share a continuous mesh in `js/render/falls.mjs`. Each vertex carries a travel time, so ripples roll over the brink and accelerate as the sheet drops. The spray in `landmarks` (`js/render/effects.mjs`) follows the impact points of the falling water.

On Great Waterfall, the upper river blocks walkers and climbers. Roads leave the lower river intact, and `waterfallCrossing` picks a single span with dry approaches on both banks. Shallow streams in the fjords slow walkers by 40%. Paving increases their speed by 30%. Both movement and route costs use `Terrain.pace`. Fields follow `Terrain.parcel`, and the ground shader works out the same parcels.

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
| `js/render/finishes.mjs` | Wind in cloth, sky reflections, lamplight, pools and jets of water |
| `js/battlefield-3d.mjs` | Puts the scene together, picking, camera and command-panel portraits |

New modules must also be listed in the import map in `index.html`.

## Performance

The shader moves cloth and hanging lanterns in both the colour and shadow passes. `Form.drape` measures each vertex from the fixed edge so the hem and emblem move with the fabric. `Form.suspend` measures down from a fixed hook to the end of the cord. The lamp and tassel below it swing together, with longer drops taking more time per swing. The fourth byte of `make` selects the effect on solid models.

The Crown university's armillary sphere turns inside a stationary ring. Noctharn telescope sweeps an arc with its dome. `Form.turntable` stores the axis, sweep and speed in `rim`, so both instruments can move inside the existing building mesh. Wrap the instrument and its mount in `Form.assembly` to make them break and repair together even when their parts share no vertices.

Houses and palaces can emit light wisps of smoke while idle. Workshop smoke follows work. Courtyard fires, lights and fountain spray use the shared effects pool and stop when damage passes 60%. Place the vent for a lamp or chimney inside its `Form.assembly` so the glow or smoke stops when the fixture breaks off and resumes when it is repaired.

A building site raises dust only once a builder has arrived and is at work; a site waiting for its workers stays still. Buildings never shake when hit, and the camera never shakes, whatever lands or falls: damage shows on the building itself. Soot and charred patches spread over it, fires start, and from about a third of its health lost the pieces that stand up on their own break off: battlements, chimneys, dormers, turret roofs, domes and minaret tops. Neighbouring pieces go at about the same damage, the higher first; a few never break, so even a near-ruin keeps its outline. Each piece falls in a spray of stones and dust (`breakApart` in `js/render/architecture.mjs` finds the pieces once per model; the shader drops a piece when the building's wear passes its mark). Villagers repair damaged buildings: select them and right-click the building. One villager restores a building in about its build time, more go faster, and the work costs half the building's price for its whole health, paid as it goes. As health comes back, the broken pieces go back up and the fires die down.

Objects of one kind share one draw call, and figures are animated on the graphics card. Six hundred soldiers use the same number of draw calls as sixty. The ground has one corner per height on the map (16 by 16 per chunk of 512 units).

Settings > Graphics offers Auto, Ultra, High and Normal (`LEVELS` in `js/battlefield-3d.mjs`). A change shows at once. Ultra draws twice as many pixels across as the screen has, then shrinks the picture (supersampling, up to 8.3 million pixels), with crisp 4096-pixel shadows and contact shading at full resolution. High draws as finely as the screen, up to 1.5 pixels per point and 3.7 million pixels, with soft 2048-pixel shadows and half-resolution contact shading. Normal draws at most one pixel per point and 2.1 million pixels, with hard 1024-pixel shadows and no contact shading. Every level smooths edges with four samples a pixel. Resolution adapts when frames run long, down to a floor set by the level.

The battlefield is drawn into a picture of its own and then brought to the screen (`js/render/upscale.mjs`). A picture smaller than the screen (High and Normal on a Retina screen, or any level once slow frames have lowered its resolution) is enlarged with AMD FidelityFX Super Resolution 1 (FSR 1, MIT licence): EASU enlarges along the edges instead of smearing them, then RCAS sharpens a little (0.25 stops). A picture as large as the screen is copied, and a larger one (Ultra) is shrunk by averaging. The picture holds what the screen would, tone-mapped sRGB in 8 bits, so colours are the same either way; three.js only tone-maps for the screen or an XR target, so the picture is flagged as one. That flag changes nothing else in three r180 (it is read for the tone mapping, the output colour space and a multisampled buffer's format), so check those places when updating three.js. Because the picture has its own multisampling, edge smoothing no longer depends on how the page started. `Battlefield3D.stats().upscale` says `fsr` or `copy`.

Safari is the exception: it gives a page far less room on the graphics card than Chrome, Edge or Firefox, and with FSR's extra pictures it lost the 3D view at the start of every map on a 5K screen. In Safari the battlefield is drawn straight onto the screen, as before FSR, at no more than the level's pixels, and the screen smooths edges itself on Ultra and High (that choice is made with the page, so a change to it waits for a reload); `upscale` then says `direct`.

DLSS cannot be used: NVIDIA offers it only to DirectX and Vulkan games, not to WebGL or WebGPU. Temporal upscalers (DLSS 2 and later, FSR 2 and later) need every moving figure to report how far it moved since the last picture; FSR 1 needs nothing but the picture.

Auto starts where `js/machine.js` places the computer: it reads the graphics card's name (`graphicsCardClass`: an RTX or Radeon RX 6000 is strong, an Iris Xe, Apple M-series or GTX is middling, Intel HD or UHD, a GeForce MX or a phone chip is weak) and plays strong cards at Ultra, middling ones at High and weak ones at Normal. A machine with two cores or two gigabytes of memory plays at Normal. When even the floor resolution stays late for two checks running, Auto drops a level, never below Normal, and remembers that level for that graphics card. The choice lives in `localStorage` under `medieval-days-graphics` (`readGraphicsSetting` in `js/machine.js`).

The game draws in 3D or not at all. A browser without WebGL 2, one that draws without its graphics card (SwiftShader, llvmpipe, Microsoft Basic Render: a few pictures a second) and a page opened from a file all get a note on the start menu saying what to do, and the game buttons stay off. If the graphics driver resets during a match, a note covers the battlefield until it is back. three.js uploads again what it still holds; `restoreLostPictures` in `js/battlefield-3d.mjs` makes again what was made on the graphics card once (the sky's light, the ground) or dropped from memory after upload (surface textures, effect films, water waves).

The battlefield measures its own weight: `Battlefield3D.stats()` gives draw calls, triangles, resolution and frame cost, and for each model how many are drawn and the triangles in one. On a big battle (150 troops fighting by a town centre) it draws about 1.4 million triangles at Normal and 2.1 million at High, counting the shadow and contact-shading passes, and the main thread spends 2 to 4 ms drawing and 1.5 to 4 ms on the rules, even with the processor slowed to a quarter. The page holds about 170 MB of script memory and the graphics card about 180 MB of textures and buffers at High.

The rules run in steps of 1/60 second. A slow picture lets them catch up by up to a tenth of a second, so a computer that draws ten pictures a second still plays at full speed.

A building that goes up, comes down or opens its gate redoes only the routing grid around it (`_updateAreas` in `js/pathfinding.js`): about a millisecond instead of a whole-map rebuild. Clearances stop at 40 cells (`CLEARANCE_CAP`), which is what keeps the change local; the result is the same as a full rebuild.

## Menus and battle screen

The start menu shows six [pictures](menu/art.md) in turn, a new one every fifteen seconds, with live lettering for the choices. `js/menu.js` changes them and `scripts/bake-menu.py` holds their recipes.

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
