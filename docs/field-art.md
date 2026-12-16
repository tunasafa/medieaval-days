# River Valley field art

The Crown Kingdom town below shows both gate widths. A worker is passing through the raised gate. [Compare the overview](field-overview.webp) to see how the buildings read at a distance.

![Fortified Crown Kingdom town with the large gate raised](field-town.webp)

## Recognizing buildings

| Building | Visible features |
| --- | --- |
| Town center | Enclosed paved court, corner towers, ceremonial gate and four clock faces |
| House | Short front gable, off-center entrance and a single chimney |
| Barracks | Twin guard rooms, shield racks, battlements and a central arch |
| Archery range | Open gallery on braced posts with a line of round targets |
| Craftery | Staggered workshop roofs, turning wheels and a covered loading bay |
| Blacksmith | Two tapered flues, a firebox and glowing grates |
| University | Stained-glass rotunda with a roof lantern, flanked by libraries |
| Defense tower | Tapered shaft, projecting upper gallery and lookout flag |
| Shipyard | Open boat shed, hull on a slipway and a crane over the pier |

City walls rise 109 world units from the ground to the battlements, up from 55. They keep the original grid, passability and gate rules. The portcullis lifts behind a stone arch. A lower-detail model takes over below 0.64 zoom. The close view adds a flared foot, two rows of battlements, a walk between them and projecting buttresses.

## Armies and fleets

The five columns show Crown Kingdom, Sun Emirate, Iron Host, Night Court and Warlike Clan. These are staged formations captured directly from the game renderer. Each land column includes the same barracks and eight land roles. Each water column includes both transport sizes, a fishing boat and a warship.

People appear about 16% larger. Vehicles and ships appear 8–9% larger. Their game positions, separation distances, combat ranges and production costs are unchanged.

![Five barracks, work crews, soldiers and siege vehicles](field-army.webp)

![Five fleets on the lake](field-fleet.webp)

## What changes between armies

| Civilization | Architecture | Troops and vehicles |
| --- | --- | --- |
| [Crown Kingdom](../assets/art/field/kingdom-buildings.webp) | Teal fishscale slate, oak framing, stag banners | Steel helms, crested shields, pennants, crown sails |
| [Sun Emirate](../assets/art/field/desert-buildings.webp) | Warm sandstone, carved arches, turquoise cupolas | Wrapped headwear, round shields, sun medallions, triangular sails |
| [Iron Host](../assets/art/field/host-buildings.webp) | Dark ashlar, tiered red roofs, squared battlements | Red plumes, steel side plates, broad hulls and raised decks |
| [Night Court](../assets/art/field/gothic-buildings.webp) | Purple slate, lancet windows and tall spires | Hoods, long capes, swept carriage sides and scalloped sails |
| [Warlike Clan](../assets/art/field/clan-buildings.webp) | Log walls, green thatch, projecting ridge ends | Fur shoulders, round shields, timber guards and striped sails |

The game still assigns ownership through player IDs. LAN uses small team markings so seat colors can change independently of the heraldry. Both transports have art even though the current shipyard trains only the large one. Bridges are shared crossing structures. City walls and gates use the builder's architectural style. The proposed exclusive technology trees and vehicle rules in the design documents remain separate gameplay work.

## Rendering choices

River Valley keeps its vendored Three.js engine, WebGL 2 camera, selection system and browser LAN server. The game already grouped identical meshes, but many of those meshes included hundreds of modeled stones or shingles. Animation poses split units into more groups.

- Buildings keep real depth and the collision footprints in `js/utilities.js`. Indexed panels carry painted doors, windows, masonry, banners and roof surfaces. A normal hipped roof has six triangles across its slopes. Towers, chimneys and flags add silhouette. The same geometry produces the HUD and Canvas2D building sheets.
- The architecture bake packs 41 swatches with padded edges into one 1568 × 1344 WebP. The renderer projects each surface onto its own plane and repeats materials in world units. Brick and tile scale stay consistent across different wall lengths and roof pitches. Arches and windows use whole bays or centered crops. The shader calculates texture gradients before wrapping into a swatch to prevent blurred seams.
- The offline unit painter poses limbs and equipment in space and projects eight views. Each visible army shares a texture and an instanced plane, with an independent texture rectangle per unit. The renderer only uploads the active span of instance attributes. See [Three.js instancing](https://threejs.org/docs/pages/InstancedMesh.html) and [MDN on batching and texture atlases](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices#batch_draw_calls).
- Trees, mines and crops share a separate sheet. Cutout pixels write depth, and transparent pixels are ignored for picking. The tradeoff is that units and vegetation face the camera at every elevation. Turning changes unit art in 45° steps. The [Godot 3D optimization guide](https://docs.godotengine.org/en/stable/tutorials/performance/optimizing_3d_performance.html) describes similar ways to simplify distant objects.
- One blended pass draws soft ground shadows, with a different footprint for buildings. This approximates the lighting direction. The shadows cannot reproduce individual limbs or cast onto another building.
- A 2048 × 2020 sheet occupies about 15.8 MiB as RGBA pixels before mipmaps. WebP reduces transfer size. The loader chooses sheets for the match and the renderer creates their GPU textures when those armies first appear.

## Motion

The 912 frames per civilization cover twelve unit types, including both transport sizes. Infantry have breathing, six walking frames and a four-frame action. Workers add separate building, food gathering and carrying cycles. Mining and chopping share a swing. Wheels turn during movement. The two siege units, fishing vessels, transports and warships have additional action poses. Ranged units use the existing projectile system.

Each chop rocks the tree. When its remaining wood reaches zero, the tree pivots away from the last observed worker, hits the ground and disappears after a dust effect. One resource node can provide many trips. The animation observes the transition on each client and leaves the resource and network state alone. A node first observed empty stays empty.

Construction follows progress. Gate panels lift and lower, flags move in the wind, queues and research pulse, and boats bob and leave ripples. Some transitions use brief effects, such as a transport loading passengers, garrison dust, a hit reaction or a delivery sparkle. The Canvas2D fallback draws the same unit frames and tree response with flat building images. The 3D flag, gate, shadow and water effects belong to WebGL.

## Measurements

Triangle counts are for Crown Kingdom. The two right columns use the current indexed meshes. Shadow planes add two triangles each.

| Asset | Original at `6043800` | Previous at `9cb3e39` | Overview | Close |
| --- | ---: | ---: | ---: | ---: |
| Town center | 24,428 | 484 | 643 | 1,432 |
| House | 676 | 68 | 66 | 94 |
| Barracks | 5,164 | 128 | 176 | 458 |
| University | 6,066 | 122 | 166 | 307 |
| Straight wall | — | 70 | 80 | 162 |
| Warrior | 1,002 | 2 | 2 | 2 |
| Oak | 348 | 2 | 2 | 2 |

The fixed-camera browser test recorded 18 WebGL draw calls at both 60 and 600 units across all five armies. The larger scene submitted 2,957 triangles including terrain, five houses and shadows. Adding 540 units added 2,160 triangles. The fortified town with closed gates submitted 3,651 triangles at overview and 6,640 up close with the same area in view. These counters exclude the 2D HUD, simulation, asset decoding, pixel overdraw and GPU frame time.

## Rebuild and verify

- Run `npm test` to check simulation behavior, frame placement, directional clips, building budgets and tree depletion.
- Run `npm run test:field` for live WebGL and Canvas2D checks. It starts a temporary server bound to localhost. Set `FIELD_PROOF=/tmp/field` to save army, fleet and town views, including gate and camera changes, plus screenshots of the match and stress test. `Battlefield3D.stats()` returns counters for the current view.
- Run `npm run bake:field` after changing the offline painter or building meshes. Set `CHROME_BIN` to a Chromium-compatible executable if Brave is unavailable at the default macOS path. The unit bake uses Canvas2D and the building bake uses WebGL 2. Run from the project root.
- `assets/art/field/` contains the shipped sheets and the painted source atlases. [The prompts](field-prompts.json) record the built-in image generation requests. If replacing [facades](../assets/art/field/facades.png) or [trade details](../assets/art/field/details.png), remeasure panel seams in `scripts/bake-field-buildings.js`. The cutout rectangles for the grove live in `js/kingdom-art.js`. Both bake scripts use the saved art locally.
