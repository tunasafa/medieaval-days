// Game animals. They roam the map in herds, shy away from people and run from hunters.
// Whoever can keep up, or shoot far enough, can bring one down. The carcass lies where
// it fell; villagers cut it up load by load and leave the bones.
//
// Animals live in gameState.wildlife, apart from units: they belong to nobody, so
// soldiers on guard ignore them and they never count in a victory. A carcass is an
// ordinary food resource in gameState.worldObjects that also carries a `species`.
// The host simulates them. A guest receives rows of SNAPSHOT_FIELDS.
const Wildlife = (() => {
    const OWNER = 'wild', STATES = ['graze', 'idle', 'walk', 'run', 'attacking'];
    const HERD_SPREAD = 190, SENSE_MS = 400, PROBE_STEPS = 5, LOOK_AHEAD = 26, REACH = 30;
    const CHASE_LIMIT_MS = 45000, MOST_BONES = 60, FETCH_RANGE = 700;
    const TURNS = [0, 0.4, -0.4, 0.85, -0.85, 1.35, -1.35, 2, -2, 2.7, -2.7];
    let herds = new Map(), clock = 0, arrivalsAt = 0, population = new Map();

    const speciesOf = type => GAME_CONFIG.wildlife[type] || null;
    const random = (low, high) => low + Math.random() * (high - low);
    const pick = range => Math.round(random(range[0], range[1]));
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const isAnimal = entity => entity?.player === OWNER;
    const isCarcass = object => object?.type === 'resource' && !!object.species;
    const living = () => gameState.wildlife || [];
    const find = id => living().find(animal => animal.id === id) || null;

    // ---- Where they live ----------------------------------------------------

    function nearestBuilding(x, y) {
        let nearest = Infinity;
        for (const building of getAllBuildings()) {
            nearest = Math.min(nearest, Math.hypot(building.x + building.width / 2 - x, building.y + building.height / 2 - y) - Math.max(building.width, building.height) / 2);
        }
        return nearest;
    }

    // Game keeps to ground a rider can reach too, so a chase is never lost to a narrow ledge.
    const FOOTPRINT = { type: 'cavalry', player: OWNER };
    const canStand = (x, y) => validateTerrainMovement(FOOTPRINT, x, y);

    function openCountry(x, y, clearing = 420) {
        if (Terrain.active() && !Terrain.isReachable(x, y)) return false;
        return nearestBuilding(x, y) > clearing && canStand(x, y);
    }

    function somewhere(test = () => true) {
        const { width, height } = GAME_CONFIG.world, rim = 450;
        for (let i = 0; i < 240; i++) {
            const x = random(rim, width - rim), y = random(rim, height - rim);
            if (openCountry(x, y) && test(x, y)) return { x, y };
        }
        return null;
    }

    function settleHerd(type, place, size = pick(speciesOf(type).herd)) {
        const species = speciesOf(type), herd = { id: generateId(), type, x: place.x, y: place.y, movesAt: random(6000, 40000) + clock };
        herds.set(herd.id, herd);
        for (let i = 0; i < size; i++) {
            let x = place.x, y = place.y;
            for (let tries = 0; i && tries < 14; tries++) {
                const angle = random(0, Math.PI * 2), r = random(40, HERD_SPREAD), px = place.x + Math.cos(angle) * r, py = place.y + Math.sin(angle) * r;
                if (canStand(px, py)) { x = px; y = py; break; }
            }
            gameState.wildlife.push({ id: generateId(), type, player: OWNER, herd: herd.id, x, y, health: species.health, maxHealth: species.health,
                state: 'graze', heading: random(-Math.PI, Math.PI), until: clock + random(0, 9000), breath: species.wind, senseAt: random(0, SENSE_MS) });
        }
        return size;
    }

    // Two kinds on every map. Each town finds one herd of either kind within reach.
    function populate() {
        gameState.wildlife = [];
        herds = new Map();
        population = new Map();
        clock = 0;
        arrivalsAt = 90000;
        const types = GAME_CONFIG.maps[gameState.waterLayout]?.wildlife || [], towns = getAllBuildings().filter(building => building.type === 'town-center')
            .map(town => ({ x: town.x + town.width / 2, y: town.y + town.height / 2 }));
        for (const type of types) {
            let count = 0;
            for (const town of towns) {
                const place = somewhere((x, y) => { const away = Math.hypot(x - town.x, y - town.y); return away > 1150 && away < 2400; });
                if (place) count += settleHerd(type, place);
            }
            while (count < speciesOf(type).count) {
                const place = somewhere((x, y) => [...herds.values()].every(herd => Math.hypot(x - herd.x, y - herd.y) > 600));
                if (!place) break;
                count += settleHerd(type, place);
            }
            population.set(type, count);
        }
    }

    // Hunted land recovers: now and then a new herd wanders in where nobody is looking.
    function arrivals() {
        if (clock < arrivalsAt) return;
        arrivalsAt = clock + random(60000, 110000);
        for (const [type, wanted] of population) {
            if (living().filter(animal => animal.type === type).length > wanted * 0.7) continue;
            const watchers = getAllUnits(), place = somewhere((x, y) => nearestBuilding(x, y) > 1300 && watchers.every(unit => Math.hypot(unit.x - x, unit.y - y) > 1200));
            if (place) settleHerd(type, place);
        }
    }

    // ---- Moving -------------------------------------------------------------

    // How far an animal turns in one step: light game whirls round, a tortoise takes its time.
    const TURN = { tortoise: [0.016, 0.022], bison: [0.035, 0.07], aurochs: [0.035, 0.07], snowBear: [0.04, 0.08], moose: [0.04, 0.08], boar: [0.06, 0.13], peafowl: [0.09, 0.18], pheasant: [0.09, 0.18], junglefowl: [0.09, 0.18], capercaillie: [0.08, 0.16], buffalo: [0.035, 0.07], muskox: [0.035, 0.07], brownBear: [0.04, 0.08] };
    const bend = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

    // Make for a direction, round whatever is in the way. An animal only ever goes where its
    // head points: it turns on its feet first, sets off slowly and slows down for a sharp bend.
    function step(animal, angle, speed) {
        if (!(animal.probe-- > 0)) {
            animal.probe = PROBE_STEPS;
            const side = animal.side || 1, inside = !canStand(animal.x, animal.y);
            let open = null;
            for (const turn of TURNS) {
                const way = angle + turn * side, dx = Math.cos(way), dy = Math.sin(way);
                if (!inside && (!canStand(animal.x + dx * LOOK_AHEAD, animal.y + dy * LOOK_AHEAD) || !canStand(animal.x + dx * 13, animal.y + dy * 13))) continue;
                open = way;
                if (Math.abs(turn) > 0.5) animal.side = Math.sign(turn * side);
                break;
            }
            animal.way = open;
            animal.inside = inside;
        }
        if (animal.way === null || animal.way === undefined) { animal.pace = 0; return false; }
        const species = speciesOf(animal.type), [calm, quick] = TURN[animal.type] || [0.05, 0.14], off = bend(animal.way - animal.heading), most = speed > species.walk ? quick : calm;
        animal.heading = bend(animal.heading + Math.max(-most, Math.min(most, off)));
        const left = Math.abs(bend(animal.way - animal.heading)), wanted = left > 1.2 ? 0 : speed * Math.cos(left);
        animal.pace = wanted < (animal.pace || 0) ? Math.max(wanted, animal.pace - speed * 0.12) : Math.min(wanted, (animal.pace || 0) + speed * 0.06);
        const x = animal.x + Math.cos(animal.heading) * animal.pace, y = animal.y + Math.sin(animal.heading) * animal.pace;
        if (!animal.inside && !canStand(x, y)) { animal.probe = animal.pace = 0; return true; }       // keeps turning where it stands
        animal.x = x;
        animal.y = y;
        const trail = animal.trail ||= [], last = trail.at(-1);
        if (!last || Math.hypot(last.x - x, last.y - y) > 30) { trail.push({ x, y }); if (trail.length > 50) trail.shift(); }
        return true;
    }

    function runSpeed(animal, species, seconds) {
        animal.breath = Math.max(0, animal.breath - seconds);
        return animal.breath > 0 ? species.run : species.tired;
    }

    // A herd drifts from pasture to pasture, right across the map in time.
    function leadHerd(herd) {
        if (clock < herd.movesAt) return;
        herd.movesAt = clock + random(22000, 60000);
        for (let i = 0; i < 12; i++) {
            const angle = random(0, Math.PI * 2), r = random(350, 1100), x = herd.x + Math.cos(angle) * r, y = herd.y + Math.sin(angle) * r;
            if (openCountry(x, y)) { herd.x = x; herd.y = y; return; }
        }
    }

    function stroll(animal, species) {
        if (animal.state === 'run' || animal.state === 'attacking') rest(animal, 1500);
        if (animal.state === 'walk') {
            const dx = animal.goalX - animal.x, dy = animal.goalY - animal.y;
            if (Math.hypot(dx, dy) < 12 || clock > animal.until || !step(animal, Math.atan2(dy, dx), species.walk)) rest(animal, random(3500, 14000));
            return;
        }
        if (clock < animal.until) return;
        const herd = herds.get(animal.herd), astray = herd && gap(herd, animal) > HERD_SPREAD * 1.6;
        if (!astray && Math.random() < 0.35) { rest(animal, random(2500, 8000)); return; }
        const centre = herd || animal, angle = random(0, Math.PI * 2), r = Math.sqrt(Math.random()) * HERD_SPREAD;
        animal.goalX = centre.x + Math.cos(angle) * r;
        animal.goalY = centre.y + Math.sin(angle) * r;
        animal.until = clock + Math.hypot(animal.goalX - animal.x, animal.goalY - animal.y) / species.walk / 60 * 1600 + 2000;
        animal.state = 'walk';
        animal.probe = 0;
    }

    function rest(animal, ms) {
        animal.pace = 0;
        animal.state = Math.random() < 0.7 ? 'graze' : 'idle';
        animal.until = clock + ms;
    }

    // ---- Danger -------------------------------------------------------------

    function startle(animal, threat, ms = 2600) {
        animal.threat = threat;
        animal.fleeUntil = clock + ms;
        if (animal.state !== 'run') { animal.state = 'run'; animal.probe = 0; }
    }

    function alarmHerd(animal, threat) {
        for (const other of living()) {
            if (other !== animal && other.herd === animal.herd && !other.foe && gap(other, animal) < 380) startle(other, threat, 2000 + Math.random() * 1600);
        }
    }

    // Who is too close? People on their own business may pass nearer than a hunter.
    function sense(animal, species) {
        const watch = animal.state === 'run' ? Math.max(260, species.wary * 1.7) : Math.max(120, species.wary);
        let threat = null, nearest = watch;
        for (const unit of getNearbyUnits(animal, watch)) {
            if (!isUnitOnBattlefield(unit) || GAME_CONFIG.units[unit.type]?.vessel) continue;
            const away = gap(unit, animal), hunter = unit.target === animal;
            if (away < 20 && !animal.foe) makeWay(animal, unit);
            if (away >= nearest || (!hunter && animal.state !== 'run' && away > species.wary * 0.6)) continue;
            nearest = away;
            threat = unit;
        }
        if (!threat || animal.foe || !species.wary) return;
        const calm = animal.state !== 'run';
        startle(animal, threat);
        if (calm && threat.target === animal) alarmHerd(animal, threat);
    }

    // Nobody stands inside an animal: it turns away and takes a few steps.
    function makeWay(animal, other) {
        if (animal.state === 'run' || animal.state === 'attacking' || animal.yields > clock) return;
        const angle = (Math.atan2(animal.y - other.y, animal.x - other.x) || random(0, 6.28)) + random(-0.5, 0.5);
        animal.yields = clock + 4000;
        Object.assign(animal, { state: 'walk', probe: 0, goalX: animal.x + Math.cos(angle) * 46, goalY: animal.y + Math.sin(angle) * 46, until: clock + 46 / speciesOf(animal.type).walk / 60 * 1600 + 2000 });
    }

    function keepApart(animal, species) {
        for (const other of living()) {
            if (other === animal || Math.abs(other.x - animal.x) > 50 || Math.abs(other.y - animal.y) > 50) continue;
            if (gap(other, animal) < species.radius * 1.5) { makeWay(animal, other); return; }
        }
    }

    function flee(animal, species, seconds) {
        const { threat } = animal;
        if (clock > animal.fleeUntil || !threat) { animal.threat = null; rest(animal, 1200); return; }
        const away = Math.atan2(animal.y - threat.y, animal.x - threat.x);
        if (!step(animal, away, runSpeed(animal, species, seconds))) animal.probe = 0;
        // Wherever the chase ends is the new pasture.
        const herd = herds.get(animal.herd);
        if (herd && gap(herd, animal) > 500) { herd.x += (animal.x - herd.x) * 0.02; herd.y += (animal.y - herd.y) * 0.02; }
    }

    function fight(animal, species, seconds) {
        const { foe } = animal;
        if (!isUnitOnBattlefield(foe) || clock > animal.angryUntil || gap(foe, animal) > 620) { animal.foe = null; rest(animal, 1500); return; }
        const away = gap(foe, animal);
        animal.state = 'attacking';
        if (away > REACH) { step(animal, Math.atan2(foe.y - animal.y, foe.x - animal.x), runSpeed(animal, species, seconds)); return; }
        animal.pace = 0;
        animal.heading = bend(animal.heading + Math.max(-0.14, Math.min(0.14, bend(Math.atan2(foe.y - animal.y, foe.x - animal.x) - animal.heading))));
        const now = gameState.gameTime || 0;
        if (now - (animal.lastAttack ?? -1e9) < 1500) return;
        animal.lastAttack = now;
        const armor = getEffectiveUnitConfig(foe).armor || 0;
        wound(foe, Math.max(1, species.attack - armor), animal);
    }

    // A blow or an arrow. `from` is whoever struck it, as far as anyone knows.
    function hurt(animal, damage, from = null) {
        if (!(animal.health > 0)) return;
        const species = speciesOf(animal.type), foe = from?.id != null && from.health > 0 ? from : null;
        animal.health -= Math.max(1, damage - (species.armor || 0));
        if (from?.target === animal) from.huntMs = 0;
        if (animal.health <= 0) { fall(animal, from); return; }
        const threat = foe || (from && Number.isFinite(from.x) ? { x: from.x, y: from.y } : null);
        if (species.attack && foe && gap(foe, animal) < 420) {
            animal.foe = foe;
            animal.angryUntil = clock + 9000;
            animal.breath = Math.max(animal.breath, 2);
        } else if (threat) startle(animal, threat, 3600);
        if (threat) alarmHerd(animal, threat);
    }

    // ---- Meat ---------------------------------------------------------------

    function fall(animal, from) {
        const species = speciesOf(animal.type), size = species.radius * 2.6;
        gameState.wildlife = living().filter(other => other !== animal);
        if (!living().some(other => other.herd === animal.herd)) herds.delete(animal.herd);
        const carcass = { id: generateId(), type: 'resource', resourceType: 'food', resourceVariant: 'carcass', species: animal.type, animalId: animal.id,
            heading: animal.heading, diedAt: gameState.gameTime || 0, amount: species.food, fullAmount: species.food,
            x: animal.x - size / 2, y: animal.y - size / 2, width: size, height: size, placementWidth: 32, placementHeight: 32, color: '#8d4a3c' };
        gameState.worldObjects.push(carcass);
        if (typeof SFX !== 'undefined' && canPlayerSeeEntity(animal)) SFX.unitDeath(animal);
        tidyBones();
        const owner = from?.player, hunters = getAllUnits().filter(unit => unit.target === animal && unit.state === 'attacking');
        const butchers = hunters.filter(unit => unit.type === 'villager');
        // Soldiers leave the meat to whoever stands idle nearby.
        if (!butchers.length && owner) {
            butchers.push(...getUnitsForPlayer(owner).filter(unit => unit.type === 'villager' && unit.state === 'idle' && isUnitOnBattlefield(unit) && gap(unit, animal) < FETCH_RANGE)
                .sort((a, b) => gap(a, animal) - gap(b, animal)).slice(0, 3));
        }
        for (const unit of butchers) butcher(unit, carcass);
        if (isLocalPlayerEntity(owner || OWNER)) showNotification(butchers.length ? `${species.name} brought down.` : `${species.name} brought down. Send villagers for the meat.`);
    }

    function butcher(unit, carcass) {
        Object.assign(unit, { state: 'gathering', target: null, targetPoint: undefined, targetResource: carcass, gatherType: 'food', gatherStartTime: null, gatheredAmount: 0,
            gatherPath: null, gatherPathTimer: 0, gatherPathFailed: false, gatherPathFailCount: 0, gatherPathRetryDelay: 0,
            gatherOffset: { dx: 0, dy: 0 }, workSpotOf: null, closedResources: null, atWork: false });
        resetAttackPath(unit);
    }

    function tidyBones() {
        const picked = gameState.worldObjects.filter(object => isCarcass(object) && !(object.amount > 0));
        if (picked.length <= MOST_BONES) return;
        const gone = new Set(picked.slice(0, picked.length - MOST_BONES));
        gameState.worldObjects = gameState.worldObjects.filter(object => !gone.has(object));
    }

    // Villagers hunt with whatever they carry: up close, and less well than soldiers.
    function huntingConfig(unit, config) {
        return unit.type === 'villager' && isAnimal(unit.target) ? { ...config, attackRange: 27, attack: 5 + (config.attack || 0) * 0.5 } : config;
    }

    // Where the route planner finds no way, a hunter runs to the freshest track in sight.
    function track(unit) {
        const trail = unit.target.trail || [];
        if (clock - (unit.trackedAt ?? -1e9) > 250 || clock < unit.trackedAt) {
            unit.trackedAt = clock;
            unit.trackPoint = null;
            for (let i = trail.length - 1; i >= 0; i--) {
                if (gap(trail[i], unit) < 420 && pathfinder.hasTerrainFootprintLineOfSight(unit.x, unit.y, trail[i].x, trail[i].y, unit)) { unit.trackPoint = trail[i]; break; }
            }
        }
        return unit.trackPoint && gap(unit.trackPoint, unit) > 4 ? unit.trackPoint : unit.target;
    }

    // Give up on game that nobody will catch.
    function losesHeart(unit, deltaTime) {
        unit.huntMs = (unit.huntMs || 0) + deltaTime;
        if (unit.huntMs < CHASE_LIMIT_MS) return false;
        unit.huntMs = 0;
        const species = speciesOf(unit.target.type);
        if (isLocalPlayerEntity(unit)) showNotification(species.tired < getEffectiveUnitConfig(unit).speed ? `The ${species.name.toLowerCase()} got away.` : `${species.plural} are too quick for your ${unitName(unit.type, unit.player).toLowerCase()}. Send riders or archers.`);
        return true;
    }

    // When one carcass is bare: another nearby, or else the next animal of the herd.
    function nextHunt(unit, spent) {
        const here = { x: spent.x + spent.width / 2, y: spent.y + spent.height / 2 }, owner = unit.player;
        let best = null, nearest = 900;
        for (const object of gameState.worldObjects) {
            if (!isCarcass(object) || !(object.amount > 0)) continue;
            const away = Math.hypot(object.x + object.width / 2 - here.x, object.y + object.height / 2 - here.y);
            if (away < nearest) { nearest = away; best = object; }
        }
        if (best) { butcher(unit, best); return true; }
        const species = speciesOf(spent.species), { speed } = getEffectiveUnitConfig(unit);
        if (species.tired >= speed || species.attack) return false;
        for (const animal of living()) {
            const away = gap(animal, here);
            if (animal.type === spent.species && away < nearest && canFactionSeeEntity(owner, animal)) { nearest = away; best = animal; }
        }
        if (!best) return false;
        assignAttackTarget(unit, best);
        unit.targetResource = null;
        unit.huntMs = 0;
        return true;
    }

    // ---- The clock ----------------------------------------------------------

    function update(deltaTime) {
        if (!living().length && !population.size) return;
        clock += deltaTime;
        const seconds = deltaTime / 1000;
        for (const herd of herds.values()) leadHerd(herd);
        for (const animal of living()) {
            const species = speciesOf(animal.type);
            if (clock >= animal.senseAt) {
                animal.senseAt = clock + SENSE_MS;
                sense(animal, species);
                keepApart(animal, species);
            }
            if (animal.foe) fight(animal, species, seconds);
            else if (animal.state === 'run') flee(animal, species, seconds);
            else {
                animal.breath = Math.min(species.wind, animal.breath + seconds * 0.6);
                stroll(animal, species);
            }
        }
        arrivals();
    }

    // ---- Seeing and clicking ------------------------------------------------

    function at(x, y, picked = null) {
        if (isAnimal(picked)) return picked;
        return living().find(animal => canPlayerSeeEntity(animal) && Math.hypot(animal.x - x, animal.y - y) < speciesOf(animal.type).radius + 6) || null;
    }

    const nameOf = type => speciesOf(type)?.name || type;
    function label(entity) {
        if (isCarcass(entity)) return entity.amount > 0 ? `${nameOf(entity.species)} carcass · ${Math.ceil(entity.amount)} food` : `${nameOf(entity.species)} bones`;
        const species = speciesOf(entity.type);
        return `${species.name} · ${species.food} food${species.attack ? ' · fights back' : species.tired >= 1.5 ? ' · too fast for villagers' : ''}`;
    }

    // ---- Online -------------------------------------------------------------

    const snapshot = visible => living().filter(visible).map(animal =>
        [animal.id, animal.type, Math.round(animal.x), Math.round(animal.y), Math.round(animal.health), STATES.indexOf(animal.state), Math.round(animal.lastAttack || 0), Math.round(animal.heading * 50)]);
    const receive = rows => rows.map(([id, type, x, y, health, state, lastAttack, heading]) =>
        ({ id, type, player: OWNER, x, y, health, maxHealth: speciesOf(type)?.health || health, state: STATES[state] || 'idle', lastAttack, heading: (heading || 0) / 50 }));

    return { populate, update, hurt, huntingConfig, track, losesHeart, nextHunt, butcher, at, find, label, nameOf, isAnimal, isCarcass, snapshot, receive, speciesOf,
        herds: () => herds, addHerd: settleHerd };
})();

if (typeof module !== 'undefined') module.exports = Wildlife;
