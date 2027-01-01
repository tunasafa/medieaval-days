// The Creeping Drought, called at a shrine with Faith (js/faith.js). It does not strike: it spreads.
// From one dry spot it creeps outwards over a minute, lies on the land for a while and draws back.
//   - Water keeps it off: nothing within reach of a river, a lake or the sea dries out.
//   - Crops wither in it. Every villager in a field carries water and saves a share; a full crew holds it.
//   - Whoever walks through it goes slower, friend or foe. The Shamsar were born to such land and do not.
//   - Rain ends it: a Wandering Storm (js/storms.js) passing over washes it away.
// js/battlefield-3d.mjs paints the land from the same rules, so what looks dry is dry.

const DROUGHT = {
    first: 160, most: 900, creeps: 60000, lies: 50000, leaves: 8000,
    edge: 120,                                  // from full strength to none at its border
    withers: 30000,                             // a full crop, with nobody to save it
    pace: 0.8,
    washed: 260                                 // units its border gives way in a second of rain
};

const Droughts = (() => {
    const clock = () => gameState.gameTime || 0;
    const hardy = owner => getCivilizationId(owner) === 'emirate';

    function call(owner, spot) {
        const drought = { id: generateId(), owner, x: Math.round(spot.x), y: Math.round(spot.y), born: clock(), washed: 0 };
        (gameState.droughts ||= []).push(drought);
        return drought;
    }

    function radiusOf({ born, washed }) {
        const age = clock() - born, { first, most, creeps, lies, leaves } = DROUGHT;
        const grown = first + (most - first) * Math.min(1, age / creeps);
        return Math.max(0, grown * Math.min(1, Math.max(0, 1 - (age - creeps - lies) / leaves)) - washed);
    }

    const isMoist = (x, y) => Terrain.active() && !!Terrain.data.shore && Terrain.sample(Terrain.data.shore, x, y) < FARM.waterReach;

    // How dry a place is, from 0 to 1.
    function at(x, y) {
        let dry = 0;
        for (const drought of gameState.droughts || []) {
            const inside = radiusOf(drought) - Math.hypot(x - drought.x, y - drought.y);
            if (inside > 0) dry = Math.max(dry, Math.min(1, inside / DROUGHT.edge));
        }
        return dry && !isMoist(x, y) ? dry : 0;
    }

    // What a drought takes from a field this step, as a share of a full crop, given the hands that water it.
    const toll = (farm, hands, ms) => { const { x, y } = getCombatCenter(farm), dry = gameState.droughts?.length ? at(x, y) : 0; return { dry, loss: dry * Math.max(0, 1 - hands / FARM.crew) * ms / DROUGHT.withers }; };

    const paceOf = (unit, config) => !GAME_CONFIG.units[unit.type]?.vessel && !ENGINES.has(unit.type) && !hardy(unit.player) && at(unit.x, unit.y) > 0.3 ? { ...config, speed: config.speed * DROUGHT.pace } : config;

    function update(deltaTime) {
        const droughts = gameState.droughts;
        if (!droughts?.length) return;
        for (let i = droughts.length - 1; i >= 0; i--) {
            const drought = droughts[i], radius = radiusOf(drought);
            if ((gameState.storms || []).some(storm => getDistance(storm, drought) < radius + STORM.reach)) drought.washed += DROUGHT.washed * deltaTime / 1000;
            if (radius <= 0) droughts.splice(i, 1);
        }
    }

    // Where a computer sends one: to the dry fields of a foe.
    function targetFor(owner) {
        if (!Wits.level().schemes || gameState.droughts?.some(drought => drought.owner === owner)) return null;
        const fields = getAllBuildings().filter(building => Farms.ready(building) && areHostile(owner, building) && canFactionSeeEntity(owner, getCombatCenter(building), false)).map(getCombatCenter).filter(({ x, y }) => !isMoist(x, y));
        const near = field => fields.filter(other => getDistance(field, other) < DROUGHT.most * 0.7).length;
        return fields.length < 2 ? null : fields.reduce((best, field) => near(field) > near(best) ? field : best);
    }

    // Each browser warns its own player once.
    const told = new Set();
    function watch() {
        if (!gameState.droughts?.length) { told.clear(); return; }
        const me = getLocalPlayerId();
        for (const drought of gameState.droughts) {
            if (told.has(drought.id) || drought.owner === me) continue;
            if (!getBuildingsForPlayer(me).some(building => getDistance(getCombatCenter(building), drought) < DROUGHT.most + 150)) continue;
            told.add(drought.id);
            showNotification('A drought creeps over your land! Keep workers in the fields. Rain from a storm ends it.', true);
            if (typeof SFX !== 'undefined') SFX.signal(me, 'drought');
        }
    }

    function drawOnMap(ctx, scaleX, scaleY) {
        for (const drought of gameState.droughts || []) {
            ctx.beginPath(); ctx.arc(drought.x * scaleX, drought.y * scaleY, Math.max(3, radiusOf(drought) * scaleX), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(214, 150, 62, 0.45)'; ctx.fill();
            ctx.strokeStyle = 'rgba(255, 214, 140, 0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
        }
    }

    const snapshot = () => (gameState.droughts || []).map(({ id, owner, x, y, born, washed }) => ({ id, owner, x, y, born, washed: Math.round(washed) }));

    return { call, radiusOf, at, isMoist, toll, paceOf, update, targetFor, watch, drawOnMap, snapshot };
})();
