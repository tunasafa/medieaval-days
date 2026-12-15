# Who owns the river?

An expansion of the [five-civilization proposal](civilizations.md). These are rules for a prototype. Nothing here changes the live build.

**The same problem for five players.** Your opponent has walled the main crossing. A second landing lies upstream. You have enough wood for one serious commitment. Which play would you want to pull off?

| Pick | The play you came for | The moment to worry |
| --- | --- | --- |
| [Crown Kingdom](#crown-kingdom) | A fishing boat stops fishing. Suddenly your Royal Catapult on the other bank can see the gate. | The boat leaves and the whole battery goes quiet. |
| [Sun Emirate](#sun-emirate) | Your opponent commits to the wall. Your ferry is already on its second trip upstream. | You spent the food for your next age on one glorious crossing. |
| [Iron Host](#iron-host) | The same wounded guards who left the bridge sail back at full health. | Everyone is safe in a bed and nobody holds the bridge. |
| [Night Court](#night-court) | The enemy follows a second fleet that never existed. Your real landing party is still backstage. | Somebody checks the decoy and marches straight for the Theatre. |
| [Warlike Clan](#warlike-clan) | The enemy expects twelve troops. Your raft unloads an entire recruitment hall. | Your only hall is on that boat. |

## What goes in the queues

The **Royal Catapult belongs only to Crown**. The **Hammerhead belongs only to Clan**. The two Craftery entries below replace the shared Ballista and Catapult. The Navy offers the four local hulls in place of the generic boats. Use the owner's civilization to select the roster. The building costs, map rules and victory condition in the main proposal stay in force.

| Slot | Age | Queue | Wood | Gold | Base seconds | Limit per owner |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Cart | Feudal | Hall | 100 | 20 | 30 | 3 |
| Support | Castle | Facility | 120 | 80 | 50 | 2 |
| Field | Castle | Craftery | 120 | 150 | 50 | 4 |
| Engine | Castle | Craftery | 200 | 200 | 60 | 3 |
| Fisher | Dark | Navy | 90 | 0 | 30 | Population |
| Ferry | Dark | Navy | 220 | 0 | 50 | Population |
| Escort | Feudal | Navy | 220 | 120 | 55 | Population |
| Flagship | Imperial | Navy | 300 | 200 | 80 | 1 |

Every vehicle takes one population. Count orders and embarked units against limits. Use normal development speed, with no foot troop modifiers except **Breach** on engines. Carts fit small gates. Other land vehicles need large gates. All have sight 6 unless specified. Distances are world units and speed is distance per simulation step at 60 steps per second. Durations use simulation time.

**One queue means one decision.** A cart delays the next special recruit. The Craftery can field a lighter vehicle earlier or save for the engine. A flagship ties up a Navy for longer than a replacement ferry. Losing the river must never lock a player out of land progression.

**Five tools, three equipped.** The first is the existing specialist tool. At the Blacksmith, choose one of two *craft* tools in Feudal and one of two *travel* tools in Castle. Each choice costs 60 wood, 40 gold and 25 base research seconds. The rows below pair alternatives in the same slot. A choice locks on completion for that match. Use the same cancellation, queue and development rules as the University inventions. All four alternatives have a land use. With the existing Castle invention fork that gives **eight builds per civilization** before army composition.

### Reading the battle rules

Only engines, escorts and vehicles explicitly given an attack can deal damage. Engines target buildings. Against a Town Center, all engines deal 40 damage per second of attack cycle, without specialty bonuses. They keep their individual reach and preparation. An engine cannot attack a bridge. Apply Breach once to other eligible targets. Shared vision and existing terrain restrictions still apply. Movement, boarding, losing sight or changing target restarts preparation. Never reset a pending attack cooldown early.

| Engine | Reach | First hit after stopping (s) | Cycle (s) | Base hit | What changes the fight |
| --- | ---: | ---: | ---: | ---: | --- |
| Royal Catapult | 960 | 4 | 1 | 40 | Furthest reach. Its own sight covers only 384. Keeping an observer alive is part of the price. |
| Sunwheel | 320 | 0 | 1 | 32 | Can spend one ration to move at speed 2.2 for 6 s. The sprint ends on attacking. |
| Walking Keep | 96 | 1 | 1 | 40 | Carries two foot troops. Can shelter them during an approach or release them to hold the opening. |
| Midnight Bell | 576 | 5 | 5 | 120 | Commit a reserve Vesper for a full cycle to add a 60-point echo to that hit. It cannot deploy during the cycle. |
| Hammerhead | 32 | 0 | 1 | 64 | Full hit against walls and gates. Use 40 base against other eligible buildings. Its entire advantage depends on reaching the wall. |

**The race to an empty wall.** One engine each, clear ground, continuous friendly vision, no optional effects. Walk only the distance beyond reach. Count the first impact after preparation and one cycle for each subsequent hit. This comparison omits projectile travel, turning and interference.

| Wall trial | Hits on 460 HP | Already in reach (s) | Start 960 away (s) | Start 2400 away (s) |
| --- | ---: | ---: | ---: | ---: |
| Royal Catapult | 15 | 18.0 | 18.0 | 48.0 |
| Sunwheel | 16 | 15.0 | 21.7 | 36.7 |
| Walking Keep | 11 | 11.0 | 31.6 | 65.9 |
| Midnight Bell | 4 | 20.0 | 25.8 | 47.6 |
| Hammerhead | 6 | 5.0 | 24.3 | 54.3 |

That last Clan hit only clears the threshold by **0.8 HP**. With Masonry a wall has 552 HP and needs eight hits. Night can get down to three cycles on the original wall by committing a Vesper, at the cost of a possible landing.

### Can each engine win a race?

Repeat with one paid ration for Sun at departure and one paid reserve committed to Night for the entire race. These are specialty tests and the costs of those extras differ. Use the same 460 HP wall. In the last row impose a constant HP loss from the start, even while walking. This models pressure in isolation and ignores actual tower placement, attack intervals and visibility.

| Start distance | HP lost per second | First to finish | Seconds | What changed |
| ---: | ---: | --- | ---: | --- |
| 0 | 0 | Hammerhead | 5.0 | It starts in contact. |
| 576 | 0 | Midnight Bell | 15.0 | Three echoes beat the Clan's 16.3 s. Calling that Vesper elsewhere would cost Night the lead. |
| 960 | 0 | Royal Catapult | 18.0 | Crown can start immediately with an observer. Sun has to move even with the sprint. |
| 2400 | 0 | Sunwheel | 34.4 | Sun covers 792 units during the sprint and still has the best ordinary speed. |
| 960 | 10 | Walking Keep | 31.6 | Iron finishes with about 14 HP. All four others run out before the wall falls. |

## The water game

**Food or control.** Every fisher earns 2.5 food per second while fishing, credited in lots of 25 as in the current game. Its other job pauses this income. No partial catch duplication. No passive gold. Two fishers scouting for a minute cost up to 300 food in missed production.

**Ferries.** One seat per foot unit, four per empty cart, support or field vehicle, six per engine. No loaded vehicles inside another except the Clan's explicit packed-building rule. Passengers stay inactive and keep their population. Boarding and unloading require legal adjacent positions. A blocked passenger stays aboard. Sinking loses cargo. Use connected navigable water and existing clearance around bridges. The east fork, land cuts and isolated lakes in River Valley do not form one free travel network.

| Ferry | Seats | Speed | First 4 ashore (s) | All 8 ashore (s) | All 12 ashore (s) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Charter Ferry | 8 | 1.5 | 10.0 | 10.0 | 30.0 |
| Swift Dhow | 6 | 2 | 7.5 | 22.5 | 22.5 |
| Mercy Barge | 10 | 1.2 | 12.5 | 12.5 | 37.5 |
| Masquerade | 7 | 1.7 | 8.8 | 26.5 | 26.5 |
| Great Raft | 12 | 1 | 15.0 | 15.0 | 15.0 |

One ferry starts loaded for a 900-unit crossing. Count empty returns between loads and assume immediate handoffs with no tools or sprints. **Send six and Sun wins. Seven gives Night the lead, eight favors Crown, ten favors Iron and twelve favors Clan.** A single extra villager can change the best choice.

### Escorts

Use the live Warship as the 20-point baseline for each column. Multiply its 640 reach, 220 HP, 1.4 speed and 18 damage by each score divided by 20. **Water** applies to vessels and **Land** to shore units and buildings, per target. Keep the existing 2.4 s interval, 64 blast radius, sight 11 and ground volley command. No stacking with foot bonuses, Breach or the land trial. Each escort has its own 100-point budget.

| Escort | Reach | HP | Speed | Water | Land | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Highwatch | 24 | 18 | 20 | 16 | 22 | 100 |
| Windrunner | 20 | 16 | 24 | 22 | 18 | 100 |
| Breakwater | 22 | 24 | 16 | 18 | 20 | 100 |
| Black Swan | 18 | 20 | 22 | 24 | 16 | 100 |
| Rockjaw | 16 | 22 | 18 | 20 | 24 | 100 |

Flagships trade the escort's attack for a civilization ability. They can still be sunk by ordinary escorts. Parking, mooring and anchoring require the vehicle to remain still for the stated time, or take effect immediately if no time is listed. Movement ends these stationary effects. Identical effects never stack and losing a source ends its ongoing benefits.

## Crown Kingdom

**Make the map work for you.** The player who can keep a cheap observer in the right place gets the most out of the expensive units. A guide enables Longwatch's special range. An observer supplies ordinary vision. These are separate jobs.

| Slot | Unit | HP | Speed | What to do with it |
| --- | --- | ---: | ---: | --- |
| Cart | Timber Dray | 90 | 1.3 | Park for 3 s to collect up to 100 wood from cutters. Drive it to a Town Center or staffed Forester's Post for credit. Losing the cart loses the load. |
| Support | Watch Wagon | 120 | 1 | Park for 5 s for sight 12. Triangulation lets it guide two Longwatch within 192. |
| Field | March Tower | 150 | 0.9 | Park for 4 s. Up to two ordinary Archers or Crossbowmen inside each contribute 3 damage per 1.8 s at reach 540 against units. Empty or moving towers cannot attack. |
| Engine | Royal Catapult | 150 | 0.8 | A far-bank observer lets it stay on the home bank. Moving that observer can interrupt the four-second preparation. |
| Fisher | Heron Skiff | 90 | 1.6 | Raise the lookout for sight 11 after 3 s stationary. Lower it to fish again. |
| Ferry | Charter Ferry | 200 | 1.5 | A Surveyor may occupy one seat as a guide for two landed Longwatch within 192 while moored. Gives up the next ferry trip. |
| Escort | Highwatch | 198 | 1.4 | Reaches 768 with friendly vision. Its own sight is shorter. Wants help against other ships. |
| Flagship | The Astrolabe | 320 | 1.1 | Anchor for 8 s. Choose **Observatory** for sight 16 or **Royal Standard** to guide four Longwatch within 320 of the hull. Changing modes repeats the wait. |

| Tool slot | Tool | Effect |
| --- | --- | --- |
| Specialist | Survey Chain | Stationary Surveyors guide at 320 after 3 s. |
| Craft | Log Tongs | The Dray holds 150 wood, slowing to 1 above 100. |
| Craft | Folding Gallery | A March Tower with one crew member can deploy in 2 s. A second seat becomes available at the normal 4 s mark. |
| Travel | Signal Mirror | Each parked Watch Wagon or moored Charter Ferry can guide one additional Longwatch within 192. A wagon without Triangulation can now guide one. |
| Travel | Field Atlas | Watch Wagons and Heron Skiffs keep sight 8 while moving. No guidance on the move. |

**Two ways to play.** *Royal Survey* combines Triangulation, Log Tongs and Signal Mirror. Put the Surveyors to work in the forest and let the wagons guide the army. *Marching Court* takes Timber Grading, Folding Gallery and Field Atlas. Keep one Post working and change banks with a small moving force.

**How to beat it.** Contest the observer first. Once vision goes, a 400-resource engine may contribute less than a single Archer. A ridge still blocks direct fire.

## Sun Emirate

**Spend tomorrow's food to win today's race.** A ration costs 25 credited food. Pay at activation. Each vehicle has a 30 s cooldown shared by all its ration actions. No borrowing from future catches or undelivered cargo. The player can set a food floor that automatic spending must respect.

| Slot | Unit | HP | Speed | What to do with it |
| --- | --- | ---: | ---: | --- |
| Cart | Bazaar Cart | 80 | 1.7 | Park for 4 s as a temporary Waystation with room for 75 food. Drovers collect from it. It cannot move with stock, so a change of front can strand it. |
| Support | Caravan Coach | 120 | 1.8 | Carry four foot units or 100 stored food. Relay Schedules speeds up the food trip only. |
| Field | Kite Chariot | 85 | 2 | Against units, 9 damage at reach 320 every 2 s. A ration gives 6 s at speed 2.5 with attacks disabled. Choose between pursuit and damage. |
| Engine | Sunwheel | 110 | 1.6 | Quickest to switch between distant targets. One ration buys the sprint in the engine table. |
| Fisher | Pearl Diver | 80 | 1.8 | Trade a 10 s fishing interval for 10 gold instead of 25 food. Finish the dive in place or lose progress. |
| Ferry | Swift Dhow | 150 | 2 | Six seats. Spend one ration for speed 2.5 on an empty return for up to 8 s. Loading ends it. |
| Escort | Windrunner | 176 | 1.68 | Can match an escaping ship with a 5 s ration sprint at speed 2.1, but cannot attack during the sprint. |
| Flagship | The Golden Souk | 280 | 1.3 | Anchor for 6 s to become a food delivery point for Drovers and Coaches at the bank. Choose food or the existing Imperial exchange rate if researched. Move and deliveries must go home again. |

| Tool slot | Tool | Effect |
| --- | --- | --- |
| Specialist | Panniers | Drovers carry 75 food. |
| Craft | Merchant Scales | Transfer one cart's stock directly to an adjacent empty Coach in 2 s. The food still needs delivery. |
| Craft | Saddle Bags | A Kite Chariot can carry one specialist instead of attacking. Unload before it can attack again. |
| Travel | Route Ledger | The first ration on each paying vehicle per minute costs 15 food. |
| Travel | Baggage Sling | A Coach or Dhow can trade two seats for up to 50 stored food. A Drover can load a moored Dhow. Deliver that food once at a friendly Navy. Remaining seats carry people only. |

**Two ways to play.** *River Market* uses Relay Schedules, Merchant Scales and Baggage Sling. Bring food back on troop trips and eventually move the delivery point itself. *Five Roads* uses Letters of Credit, Saddle Bags and Route Ledger. Keep food for movement and use gold contracts for recruits.

**How to beat it.** Force repeated changes of direction without giving up a crossing. Four full-price sprints cost the food for two Villagers. Forcing a loaded Coach to wait on the wrong bank hurts twice.

## Iron Host

**Count who comes home.** Injured means below maximum HP. Recovery starts after 6 s without dealing or taking damage. The wait normally restarts on unloading. Each patient receives one recovery effect at a time. Vehicles, ships and packed buildings are ineligible. A bed on the water gives up a transport or an escort opportunity.

| Slot | Unit | HP | Speed | What to do with it |
| --- | --- | ---: | ---: | --- |
| Cart | Kitchen Cart | 125 | 1.1 | Park for 4 s. Spend 10 food to restore 1 HP/s for 10 s to each of two nearby foot troops within 96. Stops for a patient that reenters combat or leaves. |
| Support | Litter Cart | 120 | 1.4 | Extract two injured troops. They cannot act or recover aboard. |
| Field | Shield Wagon | 230 | 0.9 | Park to absorb 25% of incoming damage to the nearest two friendly foot troops within 96. Deduct that HP from the wagon once. Any overflow stays with the original target. |
| Engine | Walking Keep | 330 | 0.7 | Carries two troops but has no beds. Opening the door interrupts its attack for 3 s. |
| Fisher | Hearth Boat | 145 | 1.1 | Stop fishing to admit one injured foot troop at the bank. Restores 1 HP/s while anchored. Must unload before moving. |
| Ferry | Mercy Barge | 270 | 1.2 | Ten seats. Anchor to treat up to two injured passengers at 1 HP/s. Cannot move and treat at once. |
| Escort | Breakwater | 264 | 1.12 | Best hull HP. Can redirect 25% of damage from one friendly ferry within 128 by giving up attacks. |
| Flagship | The Long Sabbath | 420 | 0.85 | Anchor for 8 s. Four beds at 2 HP/s. A boarded Chirurgeon can enable Triage if researched, but must stay aboard. Patients must board and leave at a legal bank. |

| Tool slot | Tool | Effect |
| --- | --- | --- |
| Specialist | Folding Cot | A staffed Infirmary opens a third bed. |
| Craft | Copper Kettle | Each Kitchen Cart meal lasts 15 s instead of 10. |
| Craft | Muster Slate | One injured troop can leave a Walking Keep directly into an adjacent Litter Cart with space. The door delay still applies. |
| Travel | Porter's Harness | A Litter Cart or Mercy Barge gets one extra seat for an injured passenger only. Unload before switching passenger types. |
| Travel | Ward Register | A patient's 6 s recovery wait continues during a Litter Cart or Mercy Barge ride. Treatment can begin immediately on arrival if the wait elapsed. |

**Two ways to play.** *Hospitallers* takes Triage, Copper Kettle and Ward Register to keep a crossing for a long time. *Iron Procession* takes Field Medicine, Muster Slate and Porter's Harness to move the recovery route behind the Walking Keep.

**How to beat it.** Change objectives while the beds are full. A protecting Breakwater is an escort that has voluntarily stopped fighting. Make Iron choose which ferry matters.

## Night Court

**Make the opponent count twice.** The same four paid Vespers supply deployments, echoes and decoys. Commit one to a performance and it cannot be called elsewhere. Release it when the effect ends. Destruction of the Theatre ends all performances and loses the reserves. Losing a performer on the map ends the effect and returns its committed reserve to the Theatre.

Each decoy ties up one reserve for up to 12 s. Copy a real friendly land vehicle on land or a friendly ship on water. Pick a legal route when starting. The copy moves at the original's speed. It appears only in ordinary enemy vision, gives its owner no sight, has no collision, carries nothing, cannot attack, and never draws automatic attacks. A manual hit or a hostile unit within 128 dispels it. Use a 30 s cooldown per source and a maximum of two active decoys per owner.

| Slot | Unit | HP | Speed | What to do with it |
| --- | --- | ---: | ---: | --- |
| Cart | Costume Cart | 80 | 1.5 | Park for 3 s and commit one reserve to send a land decoy. Moving the cart ends the performance. |
| Support | Pageant Wagon | 120 | 1 | Park for 8 s, then call a reserve in 6 s. Return to the Theatre to recharge. Moving during the call cancels it. |
| Field | Mirror Coach | 100 | 1.5 | Copy its own movement with a decoy, or attack units at reach 384 for 10 every 2 s. Cannot attack while performing. |
| Engine | Midnight Bell | 140 | 1.1 | Uses one reserved performer to strengthen a cycle. A Vesper committed here cannot answer a landing call. |
| Fisher | Lantern Punt | 95 | 1.6 | Stop fishing to send a water decoy using one reserve. Casting reveals no unexplored water. |
| Ferry | Masquerade | 175 | 1.7 | Seven seats. Can send a copy of itself down another water route with one reserve. The real ship keeps moving. |
| Escort | Black Swan | 220 | 1.54 | Highest damage against ships. Can spend a cycle testing a decoy, but has the lowest shore damage. |
| Flagship | The Second Moon | 300 | 1.2 | Anchor for 8 s. Choose **Rehearsal** to send two water decoys using two reserves, or **Premiere** to call one Vesper to a legal adjacent bank after a visible 6 s warning. One call per visit to a friendly Navy. |

| Tool slot | Tool | Effect |
| --- | --- | --- |
| Specialist | Bell Rope | A staffed Belfry can shave 1 s from a call when it spots an enemy entering sight. |
| Craft | Prompt Book | One committed Vesper can switch from decoy duty into a normal Belfry call. The decoy ends immediately. The full call timer starts. |
| Craft | Painted Canvas | The Costume Cart may move during a performance at half speed. |
| Travel | Silk Pennant | A decoy may wait at one waypoint for up to 4 s. This time counts against its lifetime. |
| Travel | Pocket Watch | After a decoy ends naturally, its source recovers 8 s of cooldown. Early discovery earns nothing. |

**Two ways to play.** *Opening Night* takes Stage Machinery, Prompt Book and Silk Pennant. Time a decoy's pause to pull opponents away from a real call. *Traveling Players* takes Coded Bells, Painted Canvas and Pocket Watch. Sustain two visible threats while keeping the other two reserves free for a joint call.

**How to beat it.** Check a suspicious landing with one cheap unit. Stay together when Vespers show up. Every convincing false fleet leaves fewer actors available for the real one.

## Warlike Clan

**Move the town.** The Pit's 20 s of saved work are a single owner-wide balance, raised to 25 by Shift Bells. Spend each second once. Work is earned only while the unpacked Pit is idle. A trip can carry the means to make a new army, but it shuts down your only hall.

| Slot | Unit | HP | Speed | What to do with it |
| --- | --- | ---: | ---: | --- |
| Cart | Quarry Cart | 130 | 1.1 | Carry one Delver and up to 50 prepaid stone. One cart may supply a new foundation within 64, up to its stone price. Every 10 stone paid this way also completes 1 s of base work. Return unused stone at a Town Center. |
| Support | Camp Sled | 120 | 1 | Pack the empty Pit in 10 s. Lose saved work. Move at 0.8 loaded, then unpack in 10 s on legal ground. Traveling Guilds extends this to a Stone Yard. |
| Field | Scaffold Wagon | 170 | 0.9 | Park for 4 s at a friendly foundation to count as one builder within the normal four-worker limit. Spend up to 10 saved seconds for that much extra base work. |
| Engine | Hammerhead | 240 | 0.8 | Clears a basic wall in six hits once it arrives. Cannot attack units. A large friendly gate or a ferry matters as much as its damage. |
| Fisher | Stone Skiff | 120 | 1.3 | Stop fishing and moor at a bank to act as a stone drop-off for one Delver's crew. A Delver must board to staff it. No movement while staffed. |
| Ferry | Great Raft | 260 | 1 | Twelve seats. Can carry two engines, twelve people, or **one Camp Sled with its building** using all twelve seats. The hall cannot unpack until the sled is ashore. |
| Escort | Rockjaw | 242 | 1.26 | Best shore damage, shortest reach. Needs room to get past enemy escorts. |
| Flagship | The Foundry | 380 | 0.9 | Anchor for 10 s at a legal bank to open one Craftery queue for Scaffold Wagons and Hammerheads at ordinary prices and limits. A clear land exit is required. Cannot move until the queue is empty. |

| Tool slot | Tool | Effect |
| --- | --- | --- |
| Specialist | Quarry Sledge | Villagers delivering stone to a staffed Yard carry 5 extra. |
| Craft | Mason's Rule | A Quarry Cart can commit stone from 192 away and completes 2 s of work per 10 stone. |
| Craft | Work Tally | A Scaffold Wagon can spend up to 15 saved seconds at a foundation. The next Rift Walker loses the same head start. |
| Travel | Folding Ramps | A packed Camp Sled uses ten seats on a Great Raft, leaving two for people. Unpacking takes 8 s on land, or 4 s with Modular Frames. |
| Travel | Ox Yoke | Loaded Camp Sleds move at speed 1. A Great Raft with **only** a packed sled moves at 1.15. |

**Two ways to play.** *Moving Day* takes Modular Frames, Mason's Rule and Folding Ramps. Put a Delver and a Villager beside the hall on the raft, then rebuild the town around the landing. *Second Shift* takes Shift Bells, Work Tally and Ox Yoke. Keep the Pit at home, spend its idle time across the river and ship the Stone Yard out to the Foundry in Imperial.

**How to beat it.** Contest flat landing sites. A loaded raft has no escort of its own. If the Foundry finishes a vehicle without a clear exit, the blocked order also pins the flagship.

## The first matches to prototype

| Situation | What the player should have to decide | What to observe |
| --- | --- | --- |
| Crown vs Clan, a wall beside the main crossing | Hold the bank with a lookout or pull back to cover a raft landing? | Does either player have a reason to take the longer route? Record time with vision and time in contact. |
| Sun vs Night, seven passengers at the east fork | Leave one behind to arrive first or risk the empty return? Is the other fleet real? | Count real passengers landed, food spent and reserves tied up when the landing starts. |
| Iron vs Clan, a second contested crossing | Treat two veterans or return the ferry for reinforcements? Move a hall or leave it producing? | Compare usable troops on the bank after 60 s, including time lost to beds and packing. |
| Crown vs Night, a crowded lake | Spend a surveyor checking a decoy or keep the Longwatch guided? | A false contact must never reveal fog, occupy a real berth or divert automatic attacks. |
| Iron vs Sun, a food route under pressure | Protect a transport or race the Coach before the next age? | Compare deliveries and age times against a land-only game. |

**Prototype order.** First test carts, engines and ferries with no optional tools. Next add observers, escorts, paid cargo, recovery, reserves and packing. Add the tool choices and flagships last. Use both banks for all ten pairs and the five mirrors in the [balance plan](civilizations.md#how-to-test-balance). Include a map with no useful water and one where a bridge cuts a route. Give each side an equal resource budget and record orders queued as well as units that actually deploy.

### Counting the cost

The existing [core investment](civilizations.md#how-to-read-the-production-trees) already includes one support vehicle and the specialist tool. Subtract the duplicate support vehicle when combining both lists. Common buildings, age advancement, operating expenses and repeat orders are outside this comparison.

| Combined investment | Food | Wood | Stone | Gold |
| --- | ---: | ---: | ---: | ---: |
| Core investment | 410 | 450 | 80 | 510 |
| Four land vehicles | 0 | 540 | 0 | 450 |
| Four ships | 0 | 830 | 0 | 320 |
| Support already paid | 0 | -120 | 0 | -80 |
| One craft tool | 0 | 60 | 0 | 40 |
| One travel tool | 0 | 60 | 0 | 40 |
| Total | 410 | 1820 | 80 | 1280 |

Run `node scripts/check-civilizations.js` to check the proposal. Equal prices and equal point totals are starting constraints. A map that removes every safe landing or a tool that everyone picks can still spoil the choice.
