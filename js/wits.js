// How a computer kingdom thinks. Its waves come from AIManager in js/ai.js.
//   - Its workers farm, fell, dig and fish like anybody's, and what they bring home pays for everything here:
//     new workers, inventions, new days, and buildings that were torn down. Kill the workers and it stands still.
//   - The cleverer ones choose whom to attack and with what, gather before they strike, come home when
//     their town is attacked, raid fields, and break off a fight they are losing.
//   - They only know what their own people have seen.
// Settings: `difficulties` in js/config.js. One kingdom thinks at a time, so this stays cheap.

const Wits = (() => {
    const clock = () => gameState.gameTime || 0;
    const level = () => GAME_CONFIG.difficulties[gameState.difficulty] || GAME_CONFIG.difficulties[GAME_CONFIG.defaultDifficulty];
    const active = () => typeof Terrain !== 'undefined' && Terrain.active();
    const townOf = owner => getBuildingsForPlayer(owner).find(building => building.type === 'town-center' && building.health > 0);
    const isFighter = unit => !['villager', 'priest'].includes(unit.type) && !GAME_CONFIG.units[unit.type]?.vessel;
    const workersOf = owner => getUnitsForPlayer(owner).filter(unit => unit.type === 'villager' && unit.health > 0);
    const armyOf = owner => getUnitsForPlayer(owner).filter(unit => isFighter(unit) && isUnitOnBattlefield(unit));
    const fresh = (entity, ms = 5000) => clock() - (entity.lastHurt ?? -1e9) < ms;
    const mindOf = owner => realmOf(owner).mind ||= { plan: [], next: 0, worker: 0, seen: {}, grudge: {}, groups: [], alarm: -1e9, waves: 0, study: null, shore: undefined };

    // ---- The town ----
    // What is learned and built, in order. `days` are the ages; crafts whose workshop is missing are passed over.
    const PATH = ['days', 'gravel_ways', 'beast_plough', 'pull_cart', 'timber_scaffold', 'iron_weapons', 'fletching', 'cast_nets', 'days', 'deep_plough', 'beast_cart', 'tower_ammunition', 'site_hoist', 'paved_ways', 'chemistry', 'ballistics', 'ring_nets', 'days'];
    const ARMS = new Set(['iron_weapons', 'fletching', 'tower_ammunition', 'chemistry', 'ballistics']);
    const priceOf = step => step === 'days' ? null : GAME_UPGRADES[step].cost;

    // The first thing on the path that this kingdom can still reach.
    function nextStep(owner) {
        const age = getAgeForPlayer(owner), own = getBuildingsForPlayer(owner).filter(building => !building.underConstruction && building.health > 0);
        let days = 0;
        for (const step of PATH) {
            if (step === 'days') {
                if (UPGRADE_AGE_ORDER.indexOf(normalizeAge(age)) > days++) continue;
                return AGE_STEPS[age] ? { step, cost: AGE_STEPS[age].cost } : null;
            }
            const upgrade = GAME_UPGRADES[step];
            if (!upgrade || isUpgradeResearched(step, owner) || (ARMS.has(step) && !level().arms) || !canOwnerResearch(upgrade, owner) || !isAgeAtLeast(age, upgrade.requiredAge)) continue;
            if (upgrade.requires && !isUpgradeResearched(upgrade.requires, owner)) continue;
            if (!own.some(building => normalizeResearchBuildingType(building.type) === normalizeResearchBuildingType(upgrade.researchedAt))) continue;
            return { step, cost: priceOf(step) };
        }
        return null;
    }
    // A building of the town that is gone, or one more than it began with.
    function nextBuilding(owner) {
        const { rebuild, extras = [] } = level(), mind = mindOf(owner), own = getBuildingsForPlayer(owner);
        if (!rebuild) return null;
        const lost = mind.plan.find(plot => clock() > (plot.retry || 0) && !own.some(building => building.type === plot.type && Math.hypot(building.x + building.width / 2 - plot.x, building.y + building.height / 2 - plot.y) < 60));
        if (lost) return { plot: lost, cost: getBuildingConfig(lost.type).cost };
        const type = extras[mind.grown || 0];
        return type ? { type, cost: getBuildingConfig(type).cost } : null;
    }
    function placeNear(owner, type) {
        const centre = getCombatCenter(townOf(owner));
        for (let i = 0; i < 70; i++) {
            const angle = Math.random() * Math.PI * 2, away = 900 + i * 9, x = Math.round(centre.x + Math.cos(angle) * away), y = Math.round(centre.y + Math.sin(angle) * away);
            if (Terrain.sameLand(centre.x, centre.y, x, y) && canPlaceBuilding(type, x, y)) return { x, y };
        }
        return null;
    }
    const builders = (owner, spot, count) => workersOf(owner).filter(unit => isUnitOnBattlefield(unit) && unit.state !== 'building' && !unit.leg).sort((a, b) => getDistance(a, spot) - getDistance(b, spot)).slice(0, count);

    function raise(owner, { plot, type = plot.type }) {
        const mind = mindOf(owner), spot = plot && canPlaceBuilding(type, plot.x, plot.y) ? plot : plot ? null : placeNear(owner, type);
        if (!spot) { if (plot) plot.retry = clock() + 45000; else mind.grown = (mind.grown || 0) + 1; return; }
        const before = getBuildingContainerForPlayer(owner).length;
        placeBuilding(type, spot.x, spot.y, { owner, workerIds: builders(owner, spot, 2).map(unit => unit.id) });
        if (getBuildingContainerForPlayer(owner).length === before) { if (plot) plot.retry = clock() + 45000; return; }
        if (!plot) { mind.plan.push({ type, x: spot.x, y: spot.y }); mind.grown = (mind.grown || 0) + 1; }
    }

    // One invention, new days or building at a time, and only from what the stores hold.
    function develop(owner, town) {
        const mind = mindOf(owner), now = clock(), realm = realmOf(owner);
        if (mind.study) {
            const { step, until } = mind.study, upgrade = GAME_UPGRADES[step];
            if (!getBuildingsForPlayer(owner).some(building => normalizeResearchBuildingType(building.type) === normalizeResearchBuildingType(upgrade.researchedAt))) mind.study = null;       // the workshop is gone, and the work with it
            else if (now >= until) {
                mind.study = null;
                completeResearch({ id: step }, owner);
                if (ARMS.has(step)) realm.armed = true;
            }
        }
        const building = nextBuilding(owner), study = now >= mind.next && !mind.study ? nextStep(owner) : null;
        mind.wants = building?.plot ? building.cost : study?.cost || building?.cost || nextStep(owner)?.cost || {};
        const site = getBuildingsForPlayer(owner).find(other => other.underConstruction && !other.wallFootprint);
        if (site) {
            if (!workersOf(owner).some(unit => unit.buildTargetId === site.id)) assignWorkersToConstruction(site, builders(owner, getCombatCenter(site), 2));
        } else if (building && !fresh(town, 12000) && now > mind.alarm + 12000 && canAfford(building.cost, owner) && (building.plot || !study) && builders(owner, getCombatCenter(town), 1).length) raise(owner, building);
        else {
            const hurt = getBuildingsForPlayer(owner).find(other => !other.wallFootprint && other.health < other.maxHealth * 0.75 && !fresh(other, 15000) && !workersOf(owner).some(unit => unit.buildTargetId === other.id));
            if (hurt && level().rebuild && canRepairBuilding(hurt)) assignWorkersToConstruction(hurt, builders(owner, getCombatCenter(hurt), 2));
        }
        if (!study || !canAfford(study.cost, owner) || (building?.plot && now > mind.alarm + 12000 && !site)) return;
        deductResources(study.cost, owner);
        mind.next = now + level().study;
        if (study.step === 'days') { setAgeForPlayer(owner, AGE_STEPS[getAgeForPlayer(owner)].next); Goals.earn(owner, RENOWN.days); }
        else mind.study = { step: study.step, until: now + GAME_UPGRADES[study.step].time * 1000 };
    }

    // ---- The workers ----
    function hire(owner, town) {
        const mind = mindOf(owner), cost = getEffectiveUnitConfig({ type: 'villager', player: owner }).cost || { food: 50 }, now = clock();
        if (now < mind.worker || workersOf(owner).length >= level().workers || !canAfford(cost, owner)) return;
        mind.worker = now + 25000;
        if (muster(owner, town)) deductResources(cost, owner);
    }
    function muster(owner, town) {
        const spot = findSpawnPointNearBuilding(town, 'villager');
        if (!spot) return false;
        gameState.enemyUnits.push({ id: generateId(), type: 'villager', player: owner, faction: owner, factionName: getFactionName(owner), factionColor: getFactionColor(owner), x: spot.x, y: spot.y, prevX: spot.x, prevY: spot.y,
            health: getEffectiveUnitConfig({ type: 'villager', player: owner }).maxHealth, state: 'idle', target: null, gatherType: null, anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } });
        return true;
    }
    // What a worker does: `food` for the fields and the shore, else the good itself.
    const tradeOf = unit => unit.state === 'gathering' || unit.state === 'returning' ? unit.gatherType : unit.state === 'building' || unit.buildTargetId != null ? 'building' : null;
    // Goods in the order this kingdom needs them.
    function needs(owner, workers) {
        const stores = realmOf(owner).resources, wants = { food: 120, wood: 60, ...mindOf(owner).wants };
        // What is short comes first; with nothing short, a stock is kept of everything, of food and wood the most.
        return Object.entries({ food: 1, wood: 0.8, stone: 0.5, gold: 0.5 }).map(([good, share]) => ({ good, lack: (wants[good] || 0) - stores[good], hands: workers.filter(unit => tradeOf(unit) === good).length, share }))
            .map(entry => ({ ...entry, rank: entry.lack > 0 ? 10 + entry.lack / (1 + entry.hands * 1.5) : entry.share * 300 / (100 + stores[entry.good]) / (1 + entry.hands) })).sort((a, b) => b.rank - a.rank);
    }
    function employ(owner, unit, good, town) {
        if (good === 'food') {
            const field = getBuildingsForPlayer(owner).filter(farm => Farms.ready(farm) && (farm.crop?.hands || 0) < 2).sort((a, b) => (a.crop?.hands || 0) - (b.crop?.hands || 0) || getDistance(unit, getCombatCenter(a)) - getDistance(unit, getCombatCenter(b)))[0];
            if (field && Farms.assign(field, [unit])) { field.crop.hands = (field.crop.hands || 0) + 1; return true; }
            const shore = shoreOf(owner, town);
            if (shore && Fishing.assign([unit], shore.x, shore.y)) return true;
        }
        const centre = getCombatCenter(town);
        let best = null, least = 3600;
        for (const object of gameState.worldObjects) {
            if (object.type !== 'resource' || object.resourceType !== good || !(object.amount > 0)) continue;
            const x = object.x + object.width / 2, y = object.y + object.height / 2, way = Math.hypot(x - centre.x, y - centre.y);
            if (way < least && Terrain.sameLand(centre.x, centre.y, x, y)) { best = object; least = way; }
        }
        if (!best) return false;
        Object.assign(unit, { state: 'gathering', targetResource: best, gatherType: good, gatherStartTime: null, gatheredAmount: 0, gatherPath: null, farmId: null, shore: null, workSpotOf: null, gatherOffset: null, returnResource: null, target: null, path: null, atWork: false });
        return true;
    }
    // The water nearest to the town, looked for once.
    function shoreOf(owner, town) {
        const mind = mindOf(owner);
        if (mind.shore !== undefined) return mind.shore;
        const { x, y } = getCombatCenter(town);
        for (let r = 700; r <= 2400; r += 120) for (let i = 0; i < 24; i++) {
            const px = x + Math.cos(i * Math.PI / 12) * r, py = y + Math.sin(i * Math.PI / 12) * r;
            if (edgeDistance(px, py) > 60 && isPointInWater(px, py) && !isPointOnBridge(px, py)) return mind.shore = { x: px, y: py };
        }
        return mind.shore = null;
    }
    // Whoever carries bread to a village waits there until it is handed over (or nobody wants it any more).
    function bringsBread(unit) {
        if (unit.errand == null) return false;
        if (clock() < unit.errandUntil && Villages.all().find(({ id }) => id === unit.errand)?.wish?.kind === 'bread') return true;
        delete unit.errand; delete unit.errandUntil;
        return false;
    }
    function direct(owner, town) {
        const workers = workersOf(owner).filter(unit => isUnitOnBattlefield(unit)), mind = mindOf(owner), now = clock();
        // Whoever is struck runs home and waits there for it to be over.
        for (const unit of workers) {
            if (!fresh(unit, 3500) || unit.leg || unit.state === 'moving') continue;
            mind.alarm = now;
            if (!level().guard) continue;
            const home = findSpawnPointNearBuilding(town, 'villager');
            releaseUnitFromConstruction(unit, 'idle');
            Object.assign(unit, { targetResource: null, farmId: null, shore: null, gatherPath: null });
            if (home) setUnitDestination(unit, home.x, home.y);
        }
        if (now < mind.alarm + 9000 && level().guard) return;
        const idle = workers.filter(unit => unit.state === 'idle' && unit.buildTargetId == null && !unit.leg && !bringsBread(unit));
        for (const unit of idle.slice(0, 3)) for (const { good } of needs(owner, workers)) if (employ(owner, unit, good, town)) break;
        if (idle.length || workers.length < 3) return;
        // Too many hands on what is plenty: one of them changes trade.
        const ranked = needs(owner, workers), short = ranked[0], plenty = ranked.filter(({ hands, lack }) => hands && lack < -80).sort((a, b) => a.lack - b.lack)[0];
        if (short.lack > 0 && plenty && (!short.hands || (short.hands < 3 && plenty.lack < -200))) {
            const unit = workers.find(other => tradeOf(other) === plenty.good && other.state === 'gathering' && !other.gatheredAmount && !other.leg);
            if (unit) employ(owner, unit, short.good, town);
        }
    }

    // ---- What it knows of the others ----
    const KIND = { archer: 'ranged', crossbowman: 'ranged', cavalry: 'mounted', catapult: 'engine', ballista: 'engine', vehicle: 'engine' };
    function look(owner) {
        const mind = mindOf(owner), towns = getAllBuildings().filter(building => building.type === 'town-center' && building.health > 0 && areHostile(owner, building));
        const now = {};
        for (const unit of getAllUnits()) {
            if (!isFighter(unit) || !isUnitOnBattlefield(unit) || !areHostile(owner, unit) || unit.player === 'wild' || !canFactionSeeEntity(owner, unit)) continue;
            const seen = now[unit.player] ||= { ranged: 0, mounted: 0, melee: 0, engine: 0, home: 0 }, town = towns.find(other => other.player === unit.player);
            seen[KIND[unit.type] || 'melee']++;
            if (town && getDistance(unit, getCombatCenter(town)) < 2300) seen.home++;
        }
        // Old news fades.
        for (const { player } of towns) {
            const old = mind.seen[player] ||= { ranged: 0, mounted: 0, melee: 0, engine: 0, home: 0 }, latest = now[player];
            for (const key in old) old[key] = Math.max(latest?.[key] || 0, old[key] * 0.93);
            mind.grudge[player] = (mind.grudge[player] || 0) * 0.97;
        }
    }
    // Who did us harm (js/civilizations.js)
    function harmed(target, attacker) {
        if (attacker?.player && isComputerFaction(target) && target.player !== 'wild' && areHostile(target, attacker)) { const { grudge } = mindOf(target.player); grudge[attacker.player] = Math.min(6, (grudge[attacker.player] || 0) + (target.width ? 0.2 : 0.08)); }
    }

    // ---- War ----
    // Whom to march on: the nearest, or the one that promises most: near, thinly guarded, hated, or about to win.
    function targetFor(owner, town) {
        if (level().aim !== 'weak') return selectWaveTarget(town);
        const mind = mindOf(owner), here = getCombatCenter(town), own = gameState.goal;
        let best = null, least = Infinity;
        for (const other of getAllBuildings()) {
            if (other.type !== 'town-center' || !(other.health > 0) || !areHostile(owner, other)) continue;
            const there = getCombatCenter(other), towers = getBuildingsForPlayer(other.player).filter(building => building.type === 'defenseTower' && canFactionSeeEntity(owner, building, false)).length;
            const winning = own?.need && own.kind !== 'renown' ? (own.held[sideOf(other)] || 0) / own.need : own?.kind === 'renown' && own.holder === sideOf(other) ? 0.5 : 0;
            const worth = getDistance(here, there) / 1500 + (mind.seen[other.player]?.home || 0) * 0.35 + towers * 0.7 - (mind.grudge[other.player] || 0) - winning * 8 - (1 - other.health / other.maxHealth) * 4 + (Terrain.sameLand(here.x, here.y, there.x, there.y) ? 0 : 2);
            // Where others already march there is less to win: they do not all fall on the same kingdom.
            const taken = Object.entries(gameState.realms).filter(([id, realm]) => id !== owner && !onSameSide(id, owner) && realm.mind?.prey === other.player).length;
            if (worth + taken * 1.5 < least) { least = worth + taken * 1.5; best = other; }
        }
        mind.prey = best?.player;
        return best || selectWaveTarget(town);
    }
    // Troops against what the target was seen to have. The number stays the same: that is settled by the wave.
    function compose(owner, composition, foe) {
        if (!level().counter) return composition;
        const seen = mindOf(owner).seen[foe] || {}, all = (seen.ranged || 0) + (seen.mounted || 0) + (seen.melee || 0) + (seen.engine || 0);
        if (all < 4 || composition.length < 3) return composition;
        const out = composition.map(group => ({ ...group })), swap = (from, to) => {
            for (const group of out.filter(({ type }) => from.includes(type))) { const some = Math.floor(group.count / 2); if (some) { group.count -= some; out.push({ type: to, count: some }); } }
        };
        if (seen.mounted / all > 0.35) swap(['archer', 'warrior'], 'axeman');                                   // riders break on heavy foot
        else if ((seen.ranged + seen.engine) / all > 0.45) swap(['warrior', 'archer', 'crossbowman'], 'cavalry');       // archers and engines are ridden down
        else if (seen.melee / all > 0.55) swap(['warrior', 'cavalry'], 'crossbowman');                          // slow foot is shot
        return out;
    }

    const alive = group => group.units.filter(unit => isUnitOnBattlefield(unit));
    const centreOf = units => ({ x: units.reduce((sum, unit) => sum + unit.x, 0) / units.length, y: units.reduce((sum, unit) => sum + unit.y, 0) / units.length });
    const send = (units, target) => { for (const unit of units) if (!unit.envoy && isUnitOnBattlefield(unit)) assignAttackTarget(unit, target); };
    function gatherAt(units, spot) {
        units.forEach((unit, i) => {
            const a = i * 2.4, r = 34 * Math.sqrt(i), place = clampTargetToAllowed(unit, spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r);
            Object.assign(unit, { state: 'idle', target: null, targetPoint: undefined });
            resetAttackPath(unit);
            march(unit, place);
        });
    }
    // Ways are long to look for: the soldiers set out one after the other, and a long search is spread over many
    // steps of the game (PathTurns, js/pathfinding.js).
    const leaving = [];
    function march(unit, { x, y }) {
        const waits = leaving.find(order => order.unit === unit);
        if (waits) Object.assign(waits, { x, y }); else leaving.push({ unit, x, y });
    }
    function setOut() {
        while (leaving.length) {
            const { unit, x, y } = leaving[0];
            if (unit.state !== 'idle' || unit.leg || !isUnitOnBattlefield(unit)) { leaving.shift(); continue; }
            const way = PathTurns.route(unit, x, y, true);
            if (way === undefined) return;
            leaving.shift();
            if (way?.length > 1) setUnitDestination(unit, x, y, way);
        }
    }
    const released = unit => { unit.state = 'idle'; unit.target = null; unit.targetPoint = undefined; resetAttackPath(unit); };

    // The hill, while too few guard it: on this kingdom's own land, or across the sea.
    function hillFor(owner, town) {
        const site = level().goal && gameState.goal?.site, here = getCombatCenter(town);
        return site && Envoys.of(owner, 'hill').length < level().goal ? { x: site.x, y: site.y, abroad: !Terrain.sameLand(here.x, here.y, site.x, site.y) } : null;
    }
    // Soldiers told to hold the hill stand about it in rings.
    function guardHill(units, site) {
        units.forEach((unit, i) => {
            const r = 90 + 13 * i, place = { x: site.x + Math.cos(i * 2.4) * r, y: site.y + Math.sin(i * 2.4) * r };
            unit.envoy = { errand: 'hill', ...(unit.state === 'embarked' ? place : clampTargetToAllowed(unit, place.x, place.y)) };
        });
    }

    // A fresh wave (js/ai.js) stands at the town, all of it on its way to `target`. Here some of it is told otherwise.
    function dispatch(owner, town, units, target) {
        if (!active() || !units.length || !target) return;
        const { muster: gathers, raid, goal } = level(), mind = mindOf(owner), here = getCombatCenter(town), there = getCombatCenter(target);
        let rest = units.filter(unit => unit.type !== 'priest');
        mind.waves++;
        const hill = hillFor(owner, town), reachable = Terrain.sameLand(here.x, here.y, there.x, there.y) || !Terrain.data.apart;
        if (hill && !hill.abroad) {
            const guards = reachable ? rest.filter(unit => !ENGINES.has(unit.type)).slice(0, Math.min(goal - Envoys.of(owner, 'hill').length, Math.ceil(rest.length * 0.7))) : rest;
            guards.forEach(released);
            guardHill(guards, hill);
            for (const unit of guards) march(unit, unit.envoy);
            rest = rest.filter(unit => !unit.envoy);
        }
        if (!reachable) return;
        if (raid && mind.waves % 2 === 0) {
            const riders = rest.filter(unit => unit.type === 'cavalry'), field = riders.length && getBuildingsForPlayer(target.player).filter(building => ['farm', 'house'].includes(building.type) && canFactionSeeEntity(owner, building, false) && Terrain.sameLand(here.x, here.y, building.x, building.y)).sort((a, b) => (a.type === 'farm' ? 0 : 1) - (b.type === 'farm' ? 0 : 1) || getDistance(here, a) - getDistance(here, b))[0];
            if (field) { send(riders, field); rest = rest.filter(unit => !riders.includes(unit)); }
        }
        if (!gathers || rest.length < 4) return;
        // Whoever waits at home joins in, but for a dozen who guard the town, and all meet short of the enemy's.
        const home = armyOf(owner).filter(unit => unit.state === 'idle' && !unit.envoy && !rest.includes(unit) && !unit.leg && getDistance(unit, here) < 1500);
        rest.push(...home.slice(12, 12 + Math.max(0, 60 - rest.length)));
        const way = getDistance(here, there), short = 1900;
        if (way < short * 1.7 || !Terrain.sameLand(here.x, here.y, there.x, there.y)) { mind.groups.push({ units: rest, target, began: rest.length, phase: 'attack' }); send(rest, target); return; }
        const spot = clampTargetToAllowed(rest[0], there.x + (here.x - there.x) / way * short, there.y + (here.y - there.y) / way * short);
        if (!spot || !Terrain.sameLand(here.x, here.y, spot.x, spot.y)) { send(rest, target); return; }
        gatherAt(rest, spot);
        mind.groups.push({ units: rest, target, spot, began: rest.length, phase: 'gather', until: clock() + 1000 * (25 + way / 60) });
    }

    function lead(owner, town) {
        const mind = mindOf(owner), here = getCombatCenter(town), now = clock();
        for (const group of mind.groups) {
            const units = alive(group);
            if (group.phase === 'gather') {
                const met = units.filter(unit => getDistance(unit, group.spot) < 420).length;
                if (!units.length) group.phase = 'done';
                else if (met >= units.length * 0.75 || now > group.until || units.filter(unit => fresh(unit, 2500)).length > units.length * 0.2) {
                    if (!(group.target.health > 0)) group.target = targetFor(owner, town);
                    if (group.target) send(units, group.target);
                    group.phase = 'attack';
                }
            } else if (units.length < 3) group.phase = 'done';
            else if (level().retreat && units.length < group.began * 0.45 && units.some(unit => fresh(unit, 4000))) {
                const middle = centreOf(units), foes = getNearbyUnits(middle, 900).filter(unit => isFighter(unit) && isUnitOnBattlefield(unit) && areHostile(owner, unit)).length;
                if (foes > units.length * 1.6) { gatherAt(units.filter(unit => !unit.leg), clampTargetToAllowed(units[0], here.x + (middle.x - here.x) * 0.12, here.y + (middle.y - here.y) * 0.12)); for (const unit of units) unit.restUntil = now + 60000; group.phase = 'done'; }
            }
        }
        mind.groups = mind.groups.filter(({ phase }) => phase !== 'done');
        if (level().guard) defend(owner, town, mind);
        // An army left standing where its target fell looks for the next.
        const waiting = armyOf(owner).filter(unit => unit.state === 'idle' && !unit.envoy && !unit.leg && !unit.ferry && now > (unit.restUntil || 0) && getDistance(unit, here) > 2000 && !fresh(unit) && !mind.groups.some(group => group.phase === 'gather' && group.units.includes(unit)));
        if (waiting.length && level().workers) {
            const target = targetFor(owner, town), there = target && getCombatCenter(target);
            if (there) send(waiting.filter(unit => Terrain.sameLand(unit.x, unit.y, there.x, there.y)).slice(0, 20), target);
        }
    }
    // The town is under attack: enough soldiers from near by turn on the attackers.
    function defend(owner, town, mind) {
        const here = getCombatCenter(town);
        if (clock() > mind.alarm + 9000 && !getBuildingsForPlayer(owner).some(building => fresh(building))) return;
        const foes = getNearbyUnits(here, 1700).filter(unit => isUnitOnBattlefield(unit) && areHostile(owner, unit) && unit.player !== 'wild' && !GAME_CONFIG.units[unit.type]?.vessel && canFactionSeeEntity(owner, unit));
        if (!foes.length) return;
        const near = armyOf(owner).filter(unit => !unit.leg && !unit.envoy && getDistance(unit, here) < 3000 && !(unit.state === 'attacking' && foes.includes(unit.target)) && Terrain.sameLand(unit.x, unit.y, foes[0].x, foes[0].y)).sort((a, b) => getDistance(a, here) - getDistance(b, here));
        const engaged = armyOf(owner).filter(unit => unit.state === 'attacking' && foes.includes(unit.target)).length;
        for (const unit of near.slice(0, Math.max(0, foes.length * 2 + 2 - engaged))) assignAttackTarget(unit, foes.reduce((best, foe) => getDistance(unit, foe) < getDistance(unit, best) ? foe : best));
    }

    // ---- The free villages (js/villages.js asks when it is time) ----
    // Bread from the stores and a priest for the sick, for whoever is clever enough or plays for the villages.
    function befriend(owner, village) {
        if (!(level().counter || gameState.goal?.kind === 'villages') || !village.wish) return;
        const { kind } = village.wish, green = Villages.greenOf(village);
        if (kind === 'bread') {
            if (Villages.helpers(village, owner).length) { if (canAfford(WISHES.bread.cost, owner)) Villages.give(owner, village.id); return; }
            const unit = workersOf(owner).find(other => other.state === 'gathering' && !other.gatheredAmount && !other.leg && Terrain.sameLand(other.x, other.y, green.x, green.y));
            if (unit && canAfford(WISHES.bread.cost, owner) && !workersOf(owner).some(other => other.errand === village.id && bringsBread(other))) { Object.assign(unit, { targetResource: null, farmId: null, shore: null, state: 'idle', errand: village.id, errandUntil: clock() + 90000 }); march(unit, green); }
        } else if (kind === 'care') {
            const priest = getUnitsForPlayer(owner).filter(unit => Faith.isPriest(unit) && isUnitOnBattlefield(unit) && !unit.leg && Terrain.sameLand(unit.x, unit.y, green.x, green.y)).sort((a, b) => getDistance(a, green) - getDistance(b, green))[0];
            if (priest && getDistance(priest, green) > 160 && priest.state !== 'moving') { Object.assign(priest, { shrineId: null, prayer: null, prayerSpot: null, state: 'idle', target: null }); march(priest, green); }
        }
    }

    // ---- The clock ----
    let since = 0, turn = 0;
    function tick(deltaTime) {
        setOut();
        if ((since += deltaTime) < 600 || !active()) return;
        since = 0;
        const towns = gameState.enemyBuildings.filter(building => building.type === 'town-center' && building.health > 0 && isComputerFaction(building));
        if (!towns.length) return;
        turn++;
        const town = towns[turn % towns.length], owner = town.player, round = Math.floor(turn / towns.length);
        if (!level().workers) return;
        lead(owner, town);
        if (round % 2 === 0) { hire(owner, town); direct(owner, town); develop(owner, town); }
        else if (level().counter && round % 4 === 1) look(owner);
    }
    // The town as it was at the start is what gets rebuilt; three workers stand ready.
    function settle(town) {
        if (!active() || !level().workers) return;
        const owner = town.player;
        mindOf(owner).plan = getBuildingsForPlayer(owner).filter(building => building !== town).map(building => ({ type: building.type, x: building.x + building.width / 2, y: building.y + building.height / 2 }));
        for (let i = 0; i < 3; i++) muster(owner, town);
    }
    const reset = () => { gameState.realms = {}; since = turn = 0; leaving.length = 0; };

    return { level, tick, settle, reset, targetFor, compose, dispatch, hillFor, guardHill, march, harmed, befriend, workersOf, nextStep, mindOf };
})();
