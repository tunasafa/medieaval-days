// The Wandering Storm, called at a shrine with Faith (js/faith.js). It is weather, not a weapon that
// drops from nowhere: it rises over the caller's shrine, walks across the land where everyone can see it,
// and breaks over the place it was sent to. From then on it belongs to nobody.
//   - Lightning takes the highest thing near it. A tower or a roof shelters the people beside it;
//     a tree does not; water carries the blow far.
//   - Priests hold it. Where the caller's foes have more priests near it, it is driven back the way it came.
//   - Its rain makes every field beneath it grow, whoever sowed it.

const STORM = {
    pace: 240, turn: 60,                        // units a second on its way, and for each priest who drives it off
    reach: 340, hold: 760,                      // how wide it strikes, and from how far priests can hold it
    breaks: 14000, beat: 650, fades: 2500,      // how long it strikes, how often, and how long it takes to clear
    draws: 190,                                 // a bolt looks this far round for something high
    blow: { building: 85, palace: 55, body: 55, beside: 24, near: 85, water: 170 },
    rain: 2.5,                                  // how much faster a field grows under it, on top of its own pace
    warned: 1000
};

const Storms = (() => {
    const clock = () => gameState.gameTime || 0;
    const all = () => gameState.storms ||= [];
    const isBreaking = storm => storm.broke != null && clock() - storm.broke < STORM.breaks;

    // ---- Calling it ----
    function hindrance(owner, spot) {
        if (!spot || !Number.isFinite(spot.x) || !Number.isFinite(spot.y)) return 'Choose where the storm should go.';
        return canFactionSeeEntity(owner, spot, false) ? null : 'Your priests cannot send a storm to land you have not seen.';
    }

    function call(owner, spot, shrines) {
        const [home] = shrines.map(getCombatCenter).sort((a, b) => getDistance(a, spot) - getDistance(b, spot));
        all().push({ id: generateId(), owner, x: home.x, y: home.y, homeX: home.x, homeY: home.y, goalX: Math.round(spot.x), goalY: Math.round(spot.y), born: clock(), broke: null, next: 0 });
        return home;
    }

    // ---- Where it strikes ----
    const heights = { defenseTower: 230, 'town-center': 400, cityWall: 90, smallGate: 110, largeGate: 130, farm: 0, bridge: 0 };
    const bodies = unit => GAME_CONFIG.units[unit.type]?.vessel ? 150 : ENGINES.has(unit.type) ? 95 : unit.type === 'cavalry' ? 70 : 47;
    const isTree = object => object.type === 'resource' && object.resourceType === 'wood' && object.amount > 0;

    // The highest thing round a point, hills counted: what the lightning finds first.
    function highest(spot) {
        let best = { kind: 'ground', x: spot.x, y: spot.y, tall: 0, top: Terrain.elevation(spot.x, spot.y) };
        const offer = (kind, thing, x, y, tall) => { const top = Terrain.elevation(x, y) + tall; if (tall > 0 && (best.kind === 'ground' || top > best.top)) best = { kind, thing, x, y, tall, top }; };
        for (const building of getAllBuildings()) {
            if (!(building.health > 0) || getFactionId(building) === 'neutral' || getBuildingBoundaryDistance(spot.x, spot.y, building) > STORM.draws) continue;
            const { x, y } = getCombatCenter(building);
            // The tower of every palace stands behind its court. It draws from further off than a house, but not from all round the plot.
            if (building.type === 'town-center') { const back = y - building.height * 0.26; if (Math.hypot(x - spot.x, back - spot.y) < STORM.draws * 1.5) offer('building', building, x, back, heights[building.type]); continue; }
            offer('building', building, x, y, heights[building.type] ?? 170);
        }
        for (const object of gameState.worldObjects || []) if (isTree(object)) {
            const x = object.x + object.width / 2, y = object.y + object.height / 2;
            if (Math.hypot(x - spot.x, y - spot.y) <= STORM.draws) offer('tree', object, x, y, 160);
        }
        for (const unit of getNearbyUnits(spot, STORM.draws)) if (unit.health > 0 && isUnitOnBattlefield(unit) && getDistance(spot, unit) <= STORM.draws) offer('unit', unit, unit.x, unit.y, bodies(unit));
        return best;
    }

    function strike(spot) {
        const { blow } = STORM, hit = highest(spot), at = { x: hit.x, y: hit.y };
        const signs = gameState.bolts ||= [];
        signs.push({ id: generateId(), x: Math.round(at.x), y: Math.round(at.y), tall: hit.tall, time: clock() });
        // A building leads it into the ground: whoever stands beside is safe.
        if (hit.kind === 'building') { wound(hit.thing, hit.thing.type === 'town-center' ? blow.palace : blow.building); return hit; }
        const wet = isPointInWater(at.x, at.y) && !isPointOnBridge(at.x, at.y), radius = wet ? blow.water : blow.near;
        for (const unit of getNearbyUnits(at, radius)) {
            if (unit === hit.thing || !(unit.health > 0) || !isUnitOnBattlefield(unit) || getDistance(at, unit) > radius) continue;
            wound(unit, blow.beside);
        }
        if (hit.kind === 'unit') wound(hit.thing, blow.body);
        for (const animal of animalsWithin(at, radius)) wound(animal, blow.beside, at);
        return hit;
    }

    // ---- The struggle over it ----
    const priestsNear = storm => getNearbyUnits(storm, STORM.hold).filter(unit => unit.type === 'priest' && unit.health > 0 && isUnitOnBattlefield(unit) && getDistance(storm, unit) <= STORM.hold);
    function drivers(storm) {
        let net = 0;
        for (const priest of priestsNear(storm)) net += areHostile(storm.owner, priest) ? 1 : priest.player === storm.owner ? -1 : 0;
        return Math.max(0, Math.min(6, net));
    }

    const step = (storm, x, y, far) => {
        const dx = x - storm.x, dy = y - storm.y, away = Math.hypot(dx, dy);
        const share = away > far ? far / away : 1;
        storm.x += dx * share; storm.y += dy * share;
        return away <= far;
    };

    // A computer's idle people do not wait beneath it.
    function scatter(storm) {
        for (const unit of getNearbyUnits(storm, STORM.reach)) {
            if (!isComputerFaction(unit) || unit.state !== 'idle' || !(unit.health > 0) || !isUnitOnBattlefield(unit) || GAME_CONFIG.units[unit.type]?.vessel) continue;
            const dx = unit.x - storm.x, dy = unit.y - storm.y, away = Math.hypot(dx, dy) || 1, spot = clampTargetToAllowed(unit, storm.x + dx / away * STORM.reach * 1.3, storm.y + dy / away * STORM.reach * 1.3);
            setUnitDestination(unit, spot.x, spot.y);
        }
    }

    function update(deltaTime) {
        const now = clock(), storms = all(), signs = gameState.bolts ||= [];
        while (signs.length && now - signs[0].time > 1200) signs.shift();
        for (let i = storms.length - 1; i >= 0; i--) {
            const storm = storms[i], seconds = deltaTime / 1000;
            for (const farm of getAllBuildings()) {
                if (farm.crop?.phase === 'grow' && getDistance(storm, getCombatCenter(farm)) < STORM.reach + 60) farm.crop.growth = Math.min(1, farm.crop.growth + deltaTime / FARM.growMs * STORM.rain);
            }
            if (storm.broke == null) {
                if (step(storm, storm.goalX, storm.goalY, STORM.pace * seconds)) { storm.broke = now; storm.next = now + 900; }
                continue;
            }
            if (!isBreaking(storm)) { if (now - storm.broke > STORM.breaks + STORM.fades) storms.splice(i, 1); continue; }
            storm.held = drivers(storm);
            if (storm.held) step(storm, storm.homeX, storm.homeY, STORM.turn * storm.held * seconds);
            if (now < storm.next) continue;
            storm.next = now + STORM.beat;
            const angle = Math.random() * Math.PI * 2, out = Math.sqrt(Math.random()) * STORM.reach;
            strike({ x: storm.x + Math.cos(angle) * out, y: storm.y + Math.sin(angle) * out });
            scatter(storm);
        }
    }

    // When a computer calls one: over an army at its door, or over a town it has found.
    function targetFor(owner) {
        if (gameState.difficulty === 'easy') return null;
        const seen = entity => entity.health > 0 && areHostile(owner, entity) && getFactionId(entity) !== 'neutral' && entity.player !== 'wild' && canFactionSeeEntity(owner, entity.width ? getCombatCenter(entity) : entity, !entity.width);
        const troops = getAllUnits().filter(unit => unit.type !== 'villager' && isUnitOnBattlefield(unit) && seen(unit));
        const crowd = troops.find(unit => getNearbyUnits(unit, STORM.reach).filter(other => other.player === unit.player && getDistance(unit, other) < STORM.reach).length >= 7 &&
            getBuildingsForPlayer(owner).some(building => getDistance(unit, getCombatCenter(building)) < 1400));
        if (crowd) return { x: crowd.x, y: crowd.y };
        const found = getAllBuildings().filter(building => building.type !== 'cityWall' && building.type !== 'farm' && seen(building));
        return found.length ? getCombatCenter(found[Math.floor(Math.random() * found.length)]) : null;
    }

    // ---- Aiming ----
    let aiming = false;
    const canvas = () => document.getElementById('gameCanvas');
    function aim() {
        if (aiming) return cancel();
        cancelBuildingPlacement('');
        aiming = true;
        canvas()?.classList.add('placing-building');
        showNotification('Click where the storm should break, on the ground or on the small map. Right-click or Esc cancels.');
    }
    function cancel(message = 'The storm was not called.') {
        if (!aiming) return false;
        aiming = false;
        canvas()?.classList.remove('placing-building');
        if (message) showNotification(message);
        return true;
    }
    function send(x, y) {
        const why = hindrance(getLocalPlayerId(), { x, y });
        if (why) return showNotification(why);
        cancel('');
        if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'BLESS', blessing: 'storm', x, y });
        else Faith.speak(getLocalPlayerId(), 'storm', { x, y });
    }

    // Each browser warns its own player once.
    const told = new Set();
    function watch() {
        const storms = gameState.storms;
        if (!storms?.length) { told.clear(); return; }
        const me = getLocalPlayerId();
        for (const { id, owner, goalX: x, goalY: y } of storms) {
            if (told.has(id)) continue;
            told.add(id);
            const goal = { x, y }, near = thing => getDistance(goal, thing.width ? getCombatCenter(thing) : thing) < STORM.warned;
            if (owner !== me && (getBuildingsForPlayer(me).some(near) || getUnitsForPlayer(me).some(near))) showNotification('A storm is walking towards your people! Priests can drive it back.', true);
        }
    }

    function drawOnMap(ctx, scaleX, scaleY) {
        for (const storm of gameState.storms || []) {
            const x = storm.x * scaleX, y = storm.y * scaleY;
            ctx.strokeStyle = 'rgba(205, 220, 255, 0.75)';
            ctx.lineWidth = 1.5;
            if (storm.broke == null) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(storm.goalX * scaleX, storm.goalY * scaleY); ctx.stroke(); ctx.setLineDash([]); }
            ctx.beginPath(); ctx.arc(x, y, Math.max(5, STORM.reach * scaleX), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(38, 44, 66, 0.8)'; ctx.fill(); ctx.stroke();
        }
    }

    const snapshot = () => (gameState.storms || []).map(({ id, owner, x, y, goalX, goalY, born, broke, held }) => ({ id, owner, x: Math.round(x), y: Math.round(y), goalX, goalY, born, broke, held: held || 0 }));

    return { call, hindrance, highest, strike, drivers, update, targetFor, isBreaking, aim, cancel, send, isAiming: () => aiming, watch, drawOnMap, snapshot };
})();
