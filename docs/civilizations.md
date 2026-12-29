# Five civilizations for Medieval Days

**Design proposal · River Valley · Standard economy.** All five civilizations are selectable on LAN. The gameplay differences below are proposed for the next prototype. Each civilization has the same design whether a human or the computer controls it.

| Civilization | Pick it if you enjoy… | The decision that defines it | What the opponent can exploit |
| --- | --- | --- | --- |
| [Valmere](#valmere) | Winning ground with archers | Send the surveyor to the front or shorten the timber route? | Make the line move. It takes the longest to break a fortified position. |
| [Shamsar](#shamsar) | Racing between two fronts | Spend food on runners, save it for the next age, or pay extra gold? | Force a prolonged fight around one objective. Its infantry have the least health. |
| [Ferrgard](#ferrgard) | Bringing the same veterans home alive | Promote a militia unit now or keep it in the line until a replacement arrives? | Separate the army from its infirmary. Losses take the longest to replace. |
| [Noctharn](#noctharn) | Keeping the opponent guessing | Field a recruit now or tie up population for a later entrance elsewhere? | Watch the belfries and keep troops together. Its field archers do the least damage. |
| [Skarnvik](#skarnvik) | Moving a camp towards the next breach | Spend banked work on a recruit or move the camp and lose the head start? | Switch crossings. Its troops take the longest to get there. |

**[Vehicles and fleets](vehicles-and-fleets.md)** gives each civilization four land vehicles, four water units and five tools. Its production rules replace the common Craftery and Navy menus in this proposal.

| Civilization | Signature engine | Flagship | What changes across the river |
| --- | --- | --- | --- |
| [Valmere](vehicles-and-fleets.md#valmere) | Dawnhurler | The Astrolabe | Trade fishing income for vision and guide Longwatch from the water. |
| [Shamsar](vehicles-and-fleets.md#shamsar) | Sunwheel | The Golden Souk | Spend food on speed or move the food delivery point itself. |
| [Ferrgard](vehicles-and-fleets.md#ferrgard) | Walking Keep | The Long Sabbath | Turn a crossing into a recovery route for veteran troops. |
| [Noctharn](vehicles-and-fleets.md#noctharn) | Midnight Bell | The Second Moon | Spend the same four reserves on decoys, stronger attacks or real landings. |
| [Skarnvik](vehicles-and-fleets.md#skarnvik) | Rubblemaw | The Foundry | Ship a packed hall or build vehicles on a new bank. |

Everyone wins by destroying the last hostile Town Center while protecting their own. Keep the same starting units, resource nodes, population rules, age costs, common buildings and shared technologies for both seats. Standard starts with 300 food, 250 wood, 125 stone and 100 gold. A civilization belongs to its owner, independent of seat, color or art. LAN players can pick manually or choose Random. Each match has two different civilizations.

## What equal means

Each column measures a job the existing game already supports. **20 points means the current rate. Divide the entry by 20 to get the multiplier.** Each civilization gains six points and gives up six. Every column also totals 100. In all ten pairings, one side leads on three jobs and the other leads on two. Nobody leads on everything.

| Civilization | Archery | Endurance | March | Breach | Muster | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Valmere | 24 | 20 | 18 | 16 | 22 | 100 |
| Shamsar | 22 | 16 | 24 | 18 | 20 | 100 |
| Ferrgard | 18 | 24 | 20 | 22 | 16 | 100 |
| Noctharn | 16 | 18 | 22 | 20 | 24 | 100 |
| Skarnvik | 20 | 22 | 16 | 24 | 18 | 100 |

| Job | Apply once to | Keep separate |
| --- | --- | --- |
| Archery | Field Archer, Crossbowman and Longwatch damage against units | Tower volleys use the tower's own calculation. No bonus against buildings. |
| Endurance | Maximum and starting HP of Militia, Warrior, Axeman and the four exclusive melee troops | No healing or damage reduction on top. |
| March | Movement speed of those melee and ranged troops | Villagers, specialists, vehicles, siege and ships retain their own speeds. |
| Breach | Melee troop and land siege damage to walls, either gate, towers and other buildings except Town Centers and bridges | Works against production buildings on maps without walls. Final Town Center damage stays common. |
| Muster | Training **rate** of the five common foot troops and the exclusive combat recruit | Divide work seconds by the multiplier. Villagers, specialists, vehicles, siege, construction and research use ordinary timing. |

Apply common upgrades first. For example, Grey Goose Shafts makes a Valmere Archer deal `(4 + 1) × 1.20 = 6` to a unit. Retain fractional damage until display. Determine damage from the attacking owner once per hit, including delayed projectiles. For queues, divide base work by the owner's usual age and research speed and by any muster factor at enqueue. A 20% rate increase turns 30 seconds into 25. It never gives free resources or population.

### Where the advantage changes hands

A Warrior normally has 60 HP. Ferrgard gets 72 and Shamsar gets 48. Over the same clear distance, Skarnvik Warriors take 50% longer than Shamsar Warriors. Once in position, Skarnvik's Rubblemaw takes six hits to remove a 460 HP wall, against 15 for Valmere's Dawnhurler. [Starting across the water can reverse the result](vehicles-and-fleets.md#reading-the-battle-rules).

Give each side **one ordinary Warrior** and an undefended wall. Count the walk to attack range plus one second per hit after the first. Over 600 world units Skarnvik wins in **56.6 s** against Ferrgard's **59.7 s**. Over 3,600 units Ferrgard wins in **98.2 s** against Skarnvik's **104.7 s**. Their times cross at 1,560 units. That is a reason to relocate Skarnvik's production even if the player already has enough troops.

The score gives the five jobs equal weight. The exclusive branches below have a separate, equal investment budget. A shorter timber route, a rescued veteran and a surprise deployment have no fixed exchange rate. Their actual value depends on terrain and decisions. The [playtest plan](#how-to-test-balance) checks that part.

## How to read the production trees

- **Hearth Days** starts with the five modifiers. The Town Center trains Villagers. Barracks train Militia and Warriors. The Archery Range trains Archers. The Navy builds the local fisher and ferry.
- **Banner** unlocks Axemen, Crossbowmen and the local escort. Villagers can build their civilization's hall, then its facility. A hall can train a cart in place of its next recruit. Each hall and facility has one queue. Research the specialist tool once at the facility to equip current and future specialists. Pick a craft tool at the Blacksmith.
- **Tower** opens the local field vehicle and engine at the Craftery, the support vehicle at the facility and a travel tool choice at the Blacksmith. A University and the specialist tool unlock a choice of two inventions. Starting one blocks the other. Completion makes the choice permanent. Losing the University before completion clears the choice under ordinary lost-research rules.
- **Golden** opens the flagship at the Navy and one final invention at the hall after either Tower choice. It competes with recruitment. Exclusive inventions count once each for normal development speed. No discounts on aging.

| Purchase | Base work | Limits and common stats |
| --- | ---: | --- |
| Hall | 45 s | 1,200 HP. One per owner. Use the Barracks footprint. |
| Facility | 25 s | 500 HP. Two per owner. Use the House footprint. |
| Troop | 35 s | One population. See each training rule for how the work is spent. |
| Specialist | 25 s | One population, 35 HP, speed 1.5, sight 7 cells. No attack, gathering or construction unless specified. |
| Tool | 30 s | One research payment per owner. |
| Support vehicle | 50 s | Two per owner, one population each, 120 HP, speed 1, sight 6 unless overridden. Land only, large gates, no attack. |
| Tower choice | 50 s | One of two inventions per owner. |
| Golden invention | 70 s | One research payment per owner. |

| Investment | Food | Wood | Stone | Gold |
| --- | ---: | ---: | ---: | ---: |
| One of each Banner order | 160 | 270 | 80 | 140 |
| One support vehicle | 0 | 120 | 0 | 80 |
| One Tower choice | 100 | 60 | 0 | 90 |
| One Golden invention | 150 | 0 | 0 | 200 |
| Total | 410 | 450 | 80 | 510 |

This core investment counts the whole promotion price for Ferrgard and the ordinary hiring price for Shamsar. It excludes shared infrastructure, aging, repeat orders and operating costs. See the [combined budget](vehicles-and-fleets.md#counting-the-cost) for the other vehicles and Blacksmith tools.

Reserve resources and population when an order is accepted. Keep the 20-order queue limit. Hold finished orders if the door is blocked. Count foundations, queued vehicles, passengers and reserves against their respective limits. A lost producer loses its unfinished orders and releases reservations. Completed research survives. Existing facilities keep working if the hall falls. Rebuild the hall to place another facility.

### Why train the exclusive troop?

Each costs 120 resources and 35 seconds of base work. Each can beat its own civilization's shared Banner unit by **20% in one specialty** before research. The price is a weaker stat, a condition or both. Compare Longwatch to the Crossbowman and the other four to the Axeman. For instance, an Ferrgard Axeman has 120 HP after Endurance. An Oathwall has 144, but moves at 1.1 instead of 1.8.

| Exclusive troop | HP | Attack | Speed | Range | Peak stat | Peak value | Tradeoff |
| --- | ---: | ---: | ---: | ---: | --- | ---: | --- |
| Longwatch | 35 | 5 | 0.9 | 600 | Range | 720 | Needs a guide and time to stop. A Surveyor takes the second population slot. |
| Mirage Runner | 60 | 7 | 1.8 | 25 | Speed | 2.16 | Loses the sprint in combat. |
| Oathwall | 120 | 7 | 1.1 | 25 | HP | 120 | Always tough, slow to move and reliant on another guard for damage. |
| Vesper | 60 | 7 | 1.5 | 25 | Attack | 12 | Only against isolated units. |
| Doorbreaker | 80 | 8 | 1.4 | 25 | Attack | 12 | Only after working on one structure for 4 s. |

These are base stats. Use the peak value in place of its base stat when active, then apply shared upgrades and the job table. Attack once per second. Longwatch uses ranged upgrades and sight 9. The rest use melee upgrades and sight 6. Only ordinary Archers and Crossbowmen crew towers.

One sight cell is 64 world units. Distances below use world units. Movement, boarding or garrisoning resets stationary effects. Identical effects never stack. A staffed building occupies the specialist until released. Use normal exit and destruction rules for occupants.

### A Banner race with two population spaces

Start the clock with one completed hall and one completed facility each. Deduct their prices from the same Banner budget. Give each side two free population spaces, clear doors, no research, no prior recruits and no banked work. Queue the combat recruit immediately. In parallel, queue the specialist followed by the tool at the facility. Valmere's specialist trains with the recruit, so its facility starts the tool immediately. Noctharn releases its recruit at the Theatre. The usual Banner speed multiplier is 1.08.

| First combat order | Food | Wood | Gold | Spaces | First fighter (s) | Fighter, specialist and tool (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Longwatch and Surveyor | 60 | 50 | 90 | 2 | 52.6 | 52.6 |
| Mirage Runner | 100 | 0 | 20 | 1 | 32.4 | 50.9 |
| Oathwall from scratch | 80 | 0 | 40 | 1 | 40.5 | 50.9 |
| Vesper | 80 | 0 | 40 | 1 | 27.0 | 50.9 |
| Doorbreaker | 60 | 0 | 60 | 1 | 36.0 | 50.9 |

The first fighters arrive **25.6 seconds apart**. The complete groups finish **1.7 seconds apart**. This gives Noctharn a window to contest the crossing before Valmere can set up. Early preparation changes the order again. Ferrgard can promote an existing Militia in 16.2 s, and Skarnvik can spend 20 saved seconds to train in 15.4 s.

Now give each hall **one space, 100 food, 50 wood and 40 gold**. Shamsar, Ferrgard and Noctharn can still start. Skarnvik needs 20 more gold. Valmere needs another space and 50 more gold, so an ordinary Archer is an alternative once it finds 5 more gold. With only 40 food, 50 wood and 95 gold in the same one-space test, Shamsar alone can start an exclusive troop by switching contracts.

## Valmere

**Hold a sightline.** Open with an Archery Range. Place the first post by timber near a crossing. Moving the surveyor up to the army gives up short deliveries just when more wood would pay for a Craftery.

| Banner order | Name | Food | Wood | Stone | Gold | Rule |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Hall | Royal Lodge | 0 | 160 | 40 | 0 | Trains a Longwatch and a Surveyor together. |
| Facility | Forester's Post | 0 | 60 | 40 | 0 | Accepts wood deliveries while staffed by a Surveyor. |
| Troop | Longwatch | 0 | 30 | 0 | 90 | Reaches peak range after 3 s stationary while guided by a Surveyor within 192. |
| Specialist | Surveyor | 60 | 20 | 0 | 0 | Sight 12. Guides the nearest four Longwatch. Can instead gather wood at 2/s with capacity 25 or staff a Post. |
| Tool | Survey Chain | 100 | 0 | 0 | 50 | After 3 s stationary, a field Surveyor can guide troops within 320 instead. |

**Paired training.** Pay both prices and reserve two spaces up front. The Lodge spends `35 ÷ 1.10 + 25` base seconds on the pair before development speed. Both leave together. Losing a Surveyor can leave a costly surplus of archers. Ordinary Archers are still available singly.

- **Castle vehicle — Watch Wagon.** After parking for 5 s it gains sight 12. It can spot targets for all troops but cannot guide Longwatch. Visibility never overrides ridge obstructions.
- **Tower choice.** *Triangulation* lets a parked wagon guide two Longwatch within 192. *Timber Grading* gives villagers carrying wood to a staffed Post +5 capacity, including with Shoulder Yokes. If the Post closes, take the existing load home.
- **Golden — Guild Charters.** The Lodge can train either member separately for the listed price and individual work time. This frees population for a late siege force.

**Against Valmere**, approach through ridge cover, threaten the Post and change crossings while the Longwatch are moving.

## Shamsar

**Make the opponent choose a front.** Move a small force ahead of the army and turn a distant food patch into a second supply route. Hiring a second runner with gold can preserve the 800 food needed for Castle, but it competes with the 200 gold requirement.

| Banner order | Name | Food | Wood | Stone | Gold | Rule |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Hall | Caravanserai | 0 | 120 | 40 | 40 | Hires a Mirage Runner for provisions or coin. |
| Facility | Waystation | 0 | 60 | 40 | 0 | Stores up to 100 food from villagers. It becomes spendable only on delivery to a Town Center. |
| Troop | Mirage Runner | 100 | 0 | 0 | 20 | Reaches peak speed after 6 s without dealing or taking damage. The next hit dealt or received ends the sprint. |
| Specialist | Drover | 0 | 60 | 0 | 20 | Trained at the Waystation. Shuttles up to 50 stored food per trip to a friendly Town Center. |
| Tool | Panniers | 60 | 30 | 0 | 60 | Raises Drover capacity to 75. |

**Two contracts.** The alternate price is 40 food and 95 gold. It buys the same recruit in the same time and costs 15 more resources overall. Debit once at enqueue. A full station redirects villagers home. Move actual food out of storage on pickup. Destruction loses the stock or cargo still inside. Never credit it twice.

- **Castle vehicle — Caravan Coach.** Speed 1.8. Carries either 100 stored food or four foot units, one load at a time. Passengers cannot fight or gather. Unload on clear land. This lets slow reinforcements keep pace or moves an entire food shipment at risk.
- **Tower choice.** *Letters of Credit* lowers the coin contract to 40 food and 85 gold. *Relay Schedules* gives loaded Drovers and food coaches +25% speed. The empty trip stays normal.
- **Golden — Exchange Houses.** At delivery, optionally exchange each whole 50 food in a shipment for 30 gold. Credit any remainder as food. No conversion of food already in the treasury.

**Against Shamsar**, hold a single valuable crossing, contest the delivery route and make the 48 HP Mirage Runners stay in contact.

## Ferrgard

**Preserve a line of veterans.** Open with Militia. Promote survivors in shifts, then pull the injured back through an Infirmary. Every soldier in treatment is missing from the line.

| Banner order | Name | Food | Wood | Stone | Gold | Rule |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Hall | Oath Hall | 0 | 140 | 60 | 0 | Accepts a friendly Militia at its door or trains one internally as part of a full promotion. |
| Facility | Infirmary | 0 | 80 | 20 | 0 | Trains a Chirurgeon. Houses two recovering foot troops. Each restores 1 HP/s after 6 s out of combat. |
| Troop | Oathwall | 80 | 0 | 0 | 40 | Always has peak HP. Gains 2 attack against units while within 96 of another friendly Oathwall. |
| Specialist | Chirurgeon | 60 | 0 | 0 | 20 | Restores 1 HP/s to one adjacent foot troop within 64 after both spend 6 s out of combat. Cannot combine with a bed. |
| Tool | Folding Cot | 20 | 50 | 0 | 80 | A Chirurgeon staffing the Infirmary opens a third bed. |

**Promotion.** From scratch, pay the whole troop row and reserve one space. The Hall performs both stages in one 35 s order. Only the Oathwall leaves. Alternatively, bring a surviving Militia from a Barracks. Its 60 food, 20 gold and 21 s of work are already paid. Charge just 20 food, 20 gold and 14 s at the Hall once it arrives. Both routes use Ferrgard's 0.80 muster rate. A promotion keeps the same population slot and percentage of HP. A half-health Militia becomes a 72/144 Oathwall.

- **Castle vehicle — Litter Cart.** Speed 1.4. Carries two injured foot troops to safety. They cannot act or recover aboard. Use normal transport loss rules.
- **Tower choice.** *Triage* doubles bed recovery up to half HP, then returns to normal. *Field Medicine* lets a stationary Chirurgeon work at 128 distance instead of 64. One patient at a time.
- **Golden — Rotation Rolls.** A fully recovered Militia in an Infirmary can start the normal paid promotion there, occupying its bed and the facility queue until completion. This adds a second training route without bypassing the Militia cost.

**Against Ferrgard**, trade space for time. Threaten a second resource patch or catch reinforcements between the Barracks and Hall instead of meeting paired Oathwalls in a narrow lane.

## Noctharn

**Keep a second army in reserve.** Put a Belfry near each of two routes. Train quickly and wait to see which side needs help. A full reserve costs four population and contributes no field presence.

| Banner order | Name | Food | Wood | Stone | Gold | Rule |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Hall | Masque Theatre | 0 | 140 | 20 | 40 | Trains a Vesper for immediate release or holds it backstage. Holds four. |
| Facility | Belfry | 0 | 40 | 60 | 0 | Trains a Listener. Sight 8. Can call one reserve at a time. |
| Troop | Vesper | 80 | 0 | 0 | 40 | Reaches peak attack against a unit if no other visible hostile unit is within 160 of the target. |
| Specialist | Listener | 40 | 0 | 0 | 40 | Raises a staffed Belfry's sight to 11 cells. In the field, gains sight 10 after standing still for 4 s. |
| Tool | Bell Rope | 40 | 90 | 0 | 20 | When an enemy enters a staffed Belfry's sight, its next call within 15 s takes 1 s less. Once per Belfry every 30 s. |

**Delayed deployment.** At completion, a paid reserve stays at the Theatre. Release one at its own door in 2 s or call one to a completed Belfry in 6 s. Either call occupies the destination queue and shows a warning to opponents who can see that building. Reserve the unit during the call. A blocked exit holds it, a lost Belfry returns it to reserve, and a lost Theatre loses all unreleased reserves. A full reserve forces ordinary release at the Theatre. Deployed units cannot reenter reserve.

- **Castle vehicle — Pageant Wagon.** After parking for 8 s, it can call one reserve using the same warning and delay, then must return to the Theatre to renew the privilege. Moving during a call cancels it. Only one wagon can call at a time.
- **Tower choice.** *Stage Machinery* reduces the Belfry call to 4 s. *Coded Bells* lets a staffed Belfry that sees at least three enemies call two reserves together in 6 s. Reserve both slots and require two clear exits.
- **Golden — Rehearsed Exits.** The player may redirect one active call to a free Belfry once. Restart the full timer and warning at the new door. Only single calls qualify.

**Against Noctharn**, travel in pairs, scout the doors and threaten the Theatre when the field army looks unusually small. The Court gains no knowledge of units hidden by fog.

## Skarnvik

**Bring production to the breach.** Let the hall accumulate work while saving for the next recruit. Once the first wall falls, decide whether to spend that work or move the hall before the slow army outpaces its replacements.

| Banner order | Name | Food | Wood | Stone | Gold | Rule |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Hall | Muster Pit | 0 | 140 | 60 | 0 | Banks up to 20 s of troop work while empty. |
| Facility | Stone Yard | 0 | 60 | 20 | 20 | Trains a Delver and accepts stone deliveries while a Delver staffs it. |
| Troop | Doorbreaker | 60 | 0 | 0 | 60 | Reaches peak attack after 4 s attacking the same structure eligible for Breach. Moving, stopping or changing targets resets the timer. |
| Specialist | Delver | 60 | 20 | 0 | 0 | Can instead work as one builder on a House, Muster Pit or Stone Yard, counting toward the four-worker cap. |
| Tool | Quarry Sledge | 40 | 50 | 0 | 60 | A staffed Yard gives villagers carrying stone to it +5 capacity. Existing loads survive a route change. |

**Banked work.** Each idle second stores one base second. Deduct stored work from the next Doorbreaker's 35 s before applying development speed and the 0.90 muster rate. A full bank leaves 15 base seconds to train. Pay full resources and population. No bank while blocked, researching, packed or training. No credit on cancellation.

- **Castle vehicle — Camp Sled.** Pack the empty, idle Muster Pit at its door in 10 s. Lose banked work. The loaded sled moves at 0.8 speed and needs 10 s to unpack on a legal, visible building site. Preserve hall HP and its ownership limit. Losing the sled loses the packed hall. No production in transit.
- **Tower choice.** *Modular Frames* halves both packing times. *Shift Bells* allows the Pit to bank 25 s instead of 20. The shortest order still needs 10 base seconds.
- **Golden — Traveling Guilds.** A second sled may carry an empty, unstaffed Stone Yard under the same rules. A relocated Yard still needs a Delver. There is still only one Muster Pit.

**Against Skarnvik**, leave threatened walls, pressure the exposed stone route and force another march. The Doorbreaker's extra damage never applies to the Town Center. With no walls on the map, Skarnvik can still dismantle forward production.

## Ten matchups to try

The table gives each side a decision in the same position. It predicts where a fight might turn. It assigns no automatic wins.

| Pair | Decision for the first player | Reply for the second |
| --- | --- | --- |
| Valmere / Shamsar | Keep the Surveyor at timber until the coach appears. | Send the coach down one bank and Runners down the other. |
| Valmere / Ferrgard | Move the sightline past the crossing before beds come online. | Rotate wounded guards behind the ridge between engagements. |
| Valmere / Noctharn | Cover a Belfry door or use the wagon to watch a flank. | Wait for the wagon to park before calling the opposite door. |
| Valmere / Skarnvik | Contest a camp site before the Pit can unpack. | Move production while the slow Longwatch line changes banks. |
| Shamsar / Ferrgard | Draw the patrol away from its Infirmary with a small party. | Guard a food route and refuse the chase. |
| Shamsar / Noctharn | Show a coach before committing its passengers. | Hold reserves until the coach unloads. |
| Shamsar / Skarnvik | Move the food route when the Pit appears. | Threaten the Waystation while it still contains stock. |
| Ferrgard / Noctharn | Keep two Oathwalls together at the contested mine. | Call reserves near the more distant Barracks to split the pair. |
| Ferrgard / Skarnvik | Decide whether to defend a wall or give it up to protect the beds. | Switch from the wall to the Infirmary if the line pulls back. |
| Noctharn / Skarnvik | Leave a Listener near an unpacking site and save a call. | Force a deployment at one Belfry, then move the Pit towards the other. |

## How computer rivals should play

These are priorities for an economy-driven rival. Use the same costs, queues, visibility and deployment rules as a human. Defend a threatened Town Center first. When a specialty is unavailable, the common roster remains useful.

| Rival | Opening priority | Decision during play | Fallback |
| --- | --- | --- | --- |
| Valmere | Start with Archers and keep two spaces for the first Lodge order. | Move a Surveyor from timber when Longwatch have a clear view of a contested crossing. | If a ridge blocks the shot, reposition. Train single Archers while short on space. |
| Shamsar | Put the first Waystation on the longest safe food route. | Use the coin contract when it preserves enough food for the next age and also leaves enough gold to advance. | If a shipment is lost, send villagers home with the next loads until the route is clear. |
| Ferrgard | Train Militia early and promote in pairs when the front is quiet. | Rotate a guard below 40% HP out when a healthy replacement is in position. | If beds are full, keep the next guard in the field with a Chirurgeon. |
| Noctharn | Release the first Vesper immediately. Scout a second route for a Belfry. | Keep one reserve while both doors are safe. Call it when an isolated enemy enters sight. | If the Theatre comes under attack, release reserves locally before they are lost. |
| Skarnvik | Save idle work while scouting the nearest crossing. | Move the Pit when the next site is safe and the expected walking time saved on several recruits exceeds the move and setup time. | If the route is unsafe, spend banked work at home and march together. |

## How to test balance

**Today.** Run `node scripts/check-civilizations.js`. It reads both proposals and the game's current configuration. It checks points, the ten comparisons, exclusive costs, each recruit's specialty, the Banner race and the vehicle and fleet trials. The field numbers assume clear ground, no upgrades and no travel time for projectiles.

**When playable.** Start with Standard resources and equal human rules. Swap starting banks and host seats on the same map, then swap civilizations between players. Use all ten distinct pairings. Repeat on an open route, a ridge crossing and a fortified crossing. Include a naval detour. Separately test scarce gold, no walls and Sandbox. The current computer receives scripted reinforcements and has a lower unit cap, so use it for behavior checks only.

Record age times, first exclusive recruit, resources actually delivered by minute ten, population sitting in reserves or beds, time to lose the first production building, and final Town Center loss. Split results by seat, map and Tower choice. Track whether a second hall, vehicle, loading, upgrade or cancelled order can bypass a cost or cap. Compare repeated games with swapped seats to check for a seat advantage.

**Tuning targets.** Aim for 48–52% overall per civilization with equal weight per opponent and 45–55% per pairing. Treat small samples as leads. Show game counts and uncertainty alongside rates. If one strategy dominates, adjust its price, delay or capacity first. If the advantage appears before Banner, change the relevant core tradeoff and rerun the table checks. Keep the defining strengths intact.
