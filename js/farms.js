// Farms: open fields that people walk on, not buildings that stand in the way. A field is sown,
// grows by itself (faster while villagers tend it, or near water), and is reaped load by load;
// then the same villagers sow it again. Enemies in the field trample the crop.
// The first villager on a field sows it with a digging stick, or behind a plough drawn by a beast (js/crafts.js):
// then one team goes up and down it and the others lend a hand.
// Fields are drawn by js/render/farms.mjs.

const FARM = {
    crew: 4,
    sowMs: 40000,               // work of one villager with a digging stick
    unseenMs: 16000,            // a computer's field
    lane: 60, inset: 34,        // the width a plough covers, and how far before the edge it turns
    behind: 32,                 // from the plough back to whoever steers it
    help: 0.12,                 // each other villager in the field speeds the plough by this much
    growMs: 40000,              // left alone, on dry land
    tending: 0.2,               // each villager in the field speeds growth by this much
    watered: 0.35, waterReach: 480,
    harvest: 360,               // food
    steepest: 120,              // height between the highest and the lowest corner
    trample: { growth: 0.012, food: 5 }     // what one enemy ruins in half a second
};

const Farms = (() => {
    const isFarm = building => building?.type === 'farm';
    const ready = farm => isFarm(farm) && farm.health > 0 && !farm.underConstruction;
    const newCrop = () => ({ phase: 'sow', sown: 0, growth: 0, food: 0, hands: 0 });
    const holds = (farm, x, y, margin = 0) => x > farm.x - margin && x < farm.x + farm.width + margin && y > farm.y - margin && y < farm.y + farm.height + margin;

    // Rolling ground will do, but not a cliff, a stream or lava.
    function tillable({ x, y, width, height }) {
        if (typeof Terrain === 'undefined' || !Terrain.active()) return true;
        if (Terrain.intersectsCliff(x, y, width, height)) return false;
        let low = Infinity, high = -Infinity;
        for (let v = 0; v <= 6; v++) for (let u = 0; u <= 8; u++) {
            const px = x + width * u / 8, py = y + height * v / 6, h = Terrain.elevation(px, py);
            if (!Terrain.unworked(px, py)) return false;
            low = Math.min(low, h);
            high = Math.max(high, h);
        }
        return high - low <= FARM.steepest;
    }

    const canPlace = (x, y) => {
        const { width, height } = getBuildingConfig('farm');
        return canPlaceGroundPlan([{ x: x - width / 2, y: y - height / 2, width, height }], 'farm');
    };

    function isWatered(farm) {
        if (farm.watered === undefined) {
            const shore = typeof Terrain !== 'undefined' && Terrain.active() && Terrain.data.shore;
            farm.watered = !!shore && Terrain.sample(shore, farm.x + farm.width / 2, farm.y + farm.height / 2) < FARM.waterReach;
        }
        return farm.watered;
    }

    const at = (x, y) => getAllBuildings().find(building => isFarm(building) && building.health > 0 && holds(building, x, y)) || null;
    const isFarmer = unit => unit.farmId != null && !unit.targetResource && unit.health > 0 && (unit.state === 'gathering' || (unit.state === 'returning' && !unit.returnResource));
    const farmersOf = farm => getUnitsForPlayer(farm.player).filter(unit => unit.farmId === farm.id && isFarmer(unit));

    // ---- The way of a plough: up one lane, round, and down the next. Places on it are given by the distance from its start.
    function furrow(farm) {
        const lanes = Math.max(1, Math.round(farm.height / FARM.lane)), wide = farm.height / lanes, straight = farm.width - 2 * FARM.inset, bend = Math.PI * wide / 2;
        return { lanes, wide, straight, bend, length: lanes * straight + (lanes - 1) * bend };
    }
    function furrowAt(farm, along) {
        const { lanes, wide, straight, bend, length } = furrow(farm), lane = Math.max(0, Math.min(lanes - 1, Math.floor(along / (straight + bend)))), way = lane % 2 ? -1 : 1;
        const on = along - lane * (straight + bend), y = farm.y + (lane + 0.5) * wide, from = way > 0 ? farm.x + FARM.inset : farm.x + farm.width - FARM.inset;
        if (on <= straight || along >= length) return { x: from + way * on, y, dx: way, dy: 0 };
        const turn = (on - straight) / wide * 2;
        return { x: from + way * (straight + Math.sin(turn) * wide / 2), y: y + (1 - Math.cos(turn)) * wide / 2, dx: way * Math.cos(turn), dy: Math.sin(turn) };
    }
    // How far the plough has gone when it passes a spot of the field
    function furrowTo(farm, x, y) {
        const { lanes, wide, straight, bend } = furrow(farm), lane = Math.max(0, Math.min(lanes - 1, Math.floor((y - farm.y) / wide)));
        return lane * (straight + bend) + (lane % 2 ? farm.x + farm.width - x : x - farm.x) - FARM.inset;
    }

    const ploughOf = farm => Crafts.levelOf('plough', farm);
    const harvestOf = crop => crop.full || FARM.harvest;
    const ripe = crop => { const full = Math.round(FARM.harvest * PLOUGHS[crop.tool || 0].yield); Object.assign(crop, { phase: 'ripe', growth: 1, food: full, full }); };

    // Who steers the plough: whoever began, for as long as they stay.
    function steers(farm, unit) {
        const { crop } = farm;
        if (crop.phase !== 'sow' || !ploughOf(farm)) return false;
        if (crop.lead === unit.id) return true;
        const lead = crop.lead != null && findUnitById(crop.lead);
        if (lead && lead.farmId === farm.id && lead.state === 'gathering' && isFarmer(lead)) return false;
        crop.lead = unit.id;
        return true;
    }

    // Put villagers to work on a field. Returns how many found room.
    function assign(farm, units) {
        if (!ready(farm)) return 0;
        farm.crop ||= newCrop();
        const crew = farmersOf(farm);
        let room = FARM.crew - crew.length, added = 0;
        for (const unit of units) {
            if (room <= 0) break;
            if (unit.type !== 'villager' || unit.player !== farm.player || !(unit.health > 0) || !isUnitOnBattlefield(unit) || crew.includes(unit)) continue;
            releaseUnitFromConstruction(unit, 'idle');
            if (unit.gatherType !== 'food') unit.gatheredAmount = 0;
            Object.assign(unit, { state: 'gathering', farmId: farm.id, shore: null, farmSpot: null, gatherType: 'food', target: null, targetResource: null, returnResource: null,
                workSpotOf: null, gatherStartTime: null, gatherPath: null, path: null, atWork: false });
            room--;
            added++;
        }
        return added;
    }

    // The field is gone or full of others: go to another of one's own, or stand down.
    function leave(unit) {
        const lost = unit.farmId;
        unit.farmId = null;
        const next = getBuildingsForPlayer(unit.player).filter(farm => farm.id !== lost && ready(farm) && getDistance(unit, getCombatCenter(farm)) < 1400 && farmersOf(farm).length < FARM.crew)
            .sort((a, b) => getDistance(unit, getCombatCenter(a)) - getDistance(unit, getCombatCenter(b)))[0];
        if (!next || !assign(next, [unit])) unit.state = 'idle';
    }

    // Each villager keeps to a strip of the field and works along it, there and back.
    function nextSpot(unit, farm) {
        const strip = farmersOf(farm).indexOf(unit) % FARM.crew, step = unit.farmStep = (unit.farmStep ?? strip * 3) + 1, there = step % 14, along = there < 7 ? there : 13 - there;
        return { x: farm.x + farm.width * (0.12 + 0.76 * along / 6), y: farm.y + farm.height * (0.16 + 0.68 * (Math.max(0, strip) + 0.5) / FARM.crew), ms: 0 };
    }

    function work(unit, farm, deltaTime, config, capacity) {
        const crop = farm.crop, rate = getGatherMultiplier(unit, 'food');
        if (crop.phase === 'sow') {
            const tool = ploughOf(farm);
            if (!tool) crop.sown = Math.min(1, crop.sown + deltaTime / FARM.sowMs * rate);
            else if (crop.lead === unit.id) crop.sown = Math.min(1, crop.sown + deltaTime / PLOUGHS[tool].passMs * rate * (1 + FARM.help * Math.max(0, (crop.tenders || 1) - 1)));
            crop.tool = tool;
            if (crop.sown >= 1) Object.assign(crop, { phase: 'grow', growth: 0, lead: null });
        } else if (crop.phase === 'ripe') {
            const load = Math.max(0, Math.min(deltaTime / 1000 * config.gatherRate * rate, crop.food, capacity - (unit.gatheredAmount || 0)));
            crop.food -= load;
            unit.gatheredAmount = (unit.gatheredAmount || 0) + load;
        }
        const bare = crop.phase === 'ripe' && crop.food <= 0.001;
        if (bare) Object.assign(crop, newCrop());
        // Home with a full load, or with what there was
        if (unit.gatheredAmount >= capacity - 0.001 || (unit.gatheredAmount > 0 && crop.phase !== 'ripe')) {
            Object.assign(unit, { state: 'returning', atWork: false, returnResource: null, returnGatherOffset: null, gatherPath: null,
                returnPath: null, returnPathTimer: 0, returnPathFailed: false, returnPathFailCount: 0, returnPathRetryDelay: 0 });
            planNearestDelivery(unit);
        }
    }

    function updateFarmer(unit, deltaTime, config, capacity) {
        const farm = findBuildingById(unit.farmId);
        if (!ready(farm) || farm.player !== unit.player) return leave(unit);
        farm.crop ||= newCrop();
        if (steers(farm, unit)) {
            // The one behind the plough keeps to the furrow; the work goes on only while they are there.
            const place = furrowAt(farm, farm.crop.sown * furrow(farm).length - FARM.behind), away = Math.hypot(place.x - unit.x, place.y - unit.y);
            unit.atWork = away < 34;
            if (unit.atWork) work(unit, farm, deltaTime, config, capacity);
            else if (away > 110) keepRoute(unit, 'gatherPath', place, deltaTime);
            if (away > 110 && followRoute(unit, 'gatherPath', config)) return;
            if (away > 1.5) stepTowards(unit, place.x, place.y, Math.min(away, config.speed * (unit.atWork ? 2.2 : 1)));
            if (away > 110 && !unit.leg) watchProgress(unit, 'gatherPath', place, config, deltaTime, strikes => strikes > 6 && (leave(unit), true));
            return;
        }
        const spot = unit.farmSpot ||= nextSpot(unit, farm), left = Math.hypot(spot.x - unit.x, spot.y - unit.y), inField = holds(farm, unit.x, unit.y);
        if (inField) work(unit, farm, deltaTime, config, capacity);
        if (unit.state !== 'gathering') return;
        if (left > 7 && !(unit.atWork && left < 24)) {
            unit.atWork = false;
            if (inField) { stepTowards(unit, spot.x, spot.y, config.speed * 0.6); spot.ms += deltaTime; if (spot.ms > 6000) unit.farmSpot = null; return; }
            keepRoute(unit, 'gatherPath', spot, deltaTime);
            if (!followRoute(unit, 'gatherPath', config)) stepTowards(unit, spot.x, spot.y, config.speed);
            if (!unit.leg) watchProgress(unit, 'gatherPath', spot, config, deltaTime, strikes => strikes > 6 && (leave(unit), true));
            return;
        }
        if (!unit.atWork) { unit.atWork = true; spot.ms = 0; }
        spot.ms += deltaTime;
        if (spot.ms > 3200) { unit.farmSpot = null; unit.atWork = false; }
    }

    // After handing in a load
    function resume(unit) {
        const farm = findBuildingById(unit.farmId);
        if (unit.farmId == null) return false;
        Object.assign(unit, { state: 'gathering', targetResource: null, gatherType: 'food', farmSpot: null, gatherPath: null, atWork: false });
        if (!ready(farm)) leave(unit);
        return true;
    }

    // Growth, trampling, and the computer's fields: those nobody is sent to are worked unseen.
    let since = 0, warnedAt = -Infinity;
    function update(deltaTime) {
        if ((since += deltaTime) < 500) return;
        const ms = since;
        since = 0;
        for (const farm of getAllBuildings()) {
            if (!ready(farm)) continue;
            const crop = farm.crop ||= newCrop(), middle = getCombatCenter(farm), hands = farmersOf(farm).length, computer = isComputerFaction(farm) && !hands;
            const near = getNearbyUnits(middle, Math.hypot(farm.width, farm.height) / 2).filter(unit => unit.health > 0 && isUnitOnBattlefield(unit) && holds(farm, unit.x, unit.y));
            const tenders = near.filter(unit => unit.farmId === farm.id && unit.state === 'gathering' && isFarmer(unit)).length;
            crop.hands = hands;
            crop.tenders = tenders;
            if (computer && crop.phase === 'sow' && (crop.sown += ms / FARM.unseenMs) >= 1) Object.assign(crop, { phase: 'grow', sown: 1, growth: 0 });
            else if (computer && crop.phase === 'ripe' && (crop.food -= ms / 1000 * 6) <= 0) Object.assign(crop, newCrop());
            const { dry, loss } = Droughts.toll(farm, tenders, ms);
            if (loss && crop.phase !== 'sow') {
                if (crop.phase === 'grow') crop.growth -= loss; else crop.food -= loss * harvestOf(crop);
                if ((crop.phase === 'grow' ? crop.growth : crop.food) <= 0) { Object.assign(crop, newCrop()); if (farm.player === getLocalPlayerId()) showNotification('A field has withered. It must be sown again.'); }
            }
            if (crop.phase === 'grow' && !dry) {
                crop.growth += ms / FARM.growMs * (1 + tenders * FARM.tending) * (isWatered(farm) ? 1 + FARM.watered : 1);
                if (crop.growth >= 1) {
                    ripe(crop);
                    if (farm.player === getLocalPlayerId() && !crop.hands) showNotification('A field is ripe. Send workers to bring the harvest in.');
                }
            }
            const feet = Math.min(8, near.filter(unit => areHostile(farm, unit)).length);
            if (!feet || crop.phase === 'sow') continue;
            if (crop.phase === 'grow') crop.growth = Math.max(0, crop.growth - FARM.trample.growth * feet * ms / 500);
            else if ((crop.food -= FARM.trample.food * feet * ms / 500) <= 0) Object.assign(crop, newCrop());
            const now = gameState.gameTime || 0;
            if (farm.player === getLocalPlayerId() && (now - warnedAt > 20000 || now < warnedAt)) { warnedAt = now; showNotification('Enemies are trampling your crops!'); }
        }
    }

    // A prayer (js/faith.js) ripens whatever grows. Returns the fields.
    function ripen(owner) {
        const growing = getBuildingsForPlayer(owner).filter(farm => ready(farm) && farm.crop?.phase === 'grow');
        for (const { crop } of growing) ripe(crop);
        return growing;
    }

    // A computer kingdom that has lost its fields, or whose fields lie in a drought, sends smaller armies.
    function supply(owner) {
        const farms = getBuildingsForPlayer(owner).filter(farm => isFarm(farm) && !Droughts.toll(farm, 0, 0).dry), most = gameState.farmsAtStart?.[owner] || 0;
        return most ? 1 - 0.3 * (1 - Math.min(1, farms.length / most)) : 1;
    }

    // Fields keep the lie of the land: tell the terrain that they need no levelling.
    function keepGround() {
        const settled = typeof Terrain !== 'undefined' && Terrain.active() && Terrain.data.settled;
        if (settled) for (const farm of getAllBuildings()) if (isFarm(farm) && !settled.has(farm.id)) { settled.add(farm.id); Terrain.uproot(farm); }
    }

    const snapshot = farm => isFarm(farm) && farm.crop ? { phase: farm.crop.phase, tool: farm.crop.tool || 0, full: farm.crop.full, lead: farm.crop.phase === 'sow' ? farm.crop.lead ?? null : null, sown: Math.round(farm.crop.sown * (farm.crop.lead == null ? 20 : 100)) / (farm.crop.lead == null ? 20 : 100), growth: Math.round(farm.crop.growth * 50) / 50, food: Math.round(farm.crop.food), hands: farm.crop.hands } : undefined;

    // ---- Panel ----
    function status(farm) {
        const crop = farm.crop || newCrop(), hands = crop.hands || 0;
        if (crop.phase !== 'sow' && Droughts.toll(farm, 0, 0).dry) return { share: crop.phase === 'grow' ? crop.growth : crop.food / harvestOf(crop),
            text: hands >= FARM.crew ? 'Drought! Your workers carry enough water to save the crop.' : `Drought! The crop withers. ${FARM.crew} workers can hold it.` };
        if (crop.phase === 'sow') return { share: crop.sown, text: hands ? ['The field is being dug and sown by hand.', 'A beast draws the plough.', 'The iron plough turns the soil over.'][ploughOf(farm)] : 'The field lies bare. Send workers to sow it.' };
        if (crop.phase === 'grow') return { share: crop.growth, text: hands ? 'The crop is growing, faster while it is tended.' : 'The crop is growing.' };
        return { share: crop.food / harvestOf(crop), text: hands ? `Harvest: ${Math.ceil(crop.food)} food left in the field.` : `Ripe: ${Math.ceil(crop.food)} food. Send workers to reap it.` };
    }

    function order(farm, units) {
        if (Multiplayer.isClient) { Multiplayer.sendCommand({ action: 'FARM', buildingId: farm.id, unitIds: units.map(unit => unit.id) }); return units.length; }
        return assign(farm, units);
    }

    function showActions(farm, list) {
        list.innerHTML = `<div class="orders-note farm-state">
            <p><span class="farm-text"></span> Workers: <strong class="farm-hands"></strong>.${isWatered(farm) ? ' Water nearby helps it grow.' : ''}</p>
            <div class="progress-bar"><div class="progress-fill farm-share"></div></div>
            <button type="button" class="plank" id="btn-farm-hand">Send an idle villager</button>
        </div>`;
        document.getElementById('btn-farm-hand').onclick = () => {
            const middle = getCombatCenter(farm), idle = getUnitsForPlayer(getLocalPlayerId()).filter(unit => unit.type === 'villager' && unit.state === 'idle' && unit.health > 0)
                .sort((a, b) => getDistance(a, middle) - getDistance(b, middle));
            if (!idle.length) showNotification('No worker is idle. Select some and right-click the field.');
            else order(farm, idle.slice(0, 1));
        };
        refreshPanel(farm, list);
    }

    function refreshPanel(farm, list) {
        const text = list.querySelector('.farm-text');
        if (!text) return;
        const { share, text: words } = status(farm), hands = `${farm.crop?.hands || 0} of ${FARM.crew}`, count = list.querySelector('.farm-hands');
        if (Language.textOf(text) !== words) text.textContent = words;
        if (Language.textOf(count) !== hands) count.textContent = hands;
        list.querySelector('.farm-share').style.width = `${Math.round(share * 100)}%`;
        document.getElementById('btn-farm-hand').disabled = (farm.crop?.hands || 0) >= FARM.crew;
    }

    return { ploughOf, harvestOf, furrow, furrowAt, furrowTo, isFarm, ready, newCrop, tillable, canPlace, isWatered, at, isFarmer, farmersOf, assign, updateFarmer, resume, update, ripen, supply, keepGround, snapshot, showActions, refreshPanel, order };
})();
