// Fishing from the shore. Workers sent to the water stand at its edge and fish: with spears, later with
// thrown nets (js/crafts.js). They carry the catch home like any other goods, carts and all.
//   - Water never runs dry, but fishers standing close together take each other's fish.
// Fishing boats need no orders: wherever they lie, they fish (js/units.js).

const FISHING = {
    apart: 46,                                      // between two fishers
    crowd: 260, shares: 0.12,                       // each other fisher this near costs one so much
    search: 420                                     // how far along the shore from the place that was clicked
};

const Fishing = (() => {
    const isFisher = unit => unit.type === 'villager' && !!unit.shore && unit.health > 0 && !unit.targetResource && (unit.state === 'gathering' || (unit.state === 'returning' && !unit.returnResource));
    const fishers = () => getAllUnits().filter(isFisher);

    // Where the water lies from a place on the bank, or null if it is not beside it.
    function waterBeside(x, y) {
        let dx = 0, dy = 0, wet = 0;
        for (let i = 0; i < 12; i++) {
            const a = i * Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
            if (isPointInWater(x + c * 40, y + s * 40)) { dx += c; dy += s; wet++; }
        }
        const far = Math.hypot(dx, dy);
        if (wet < 2 || far < 0.4) return null;
        const spot = { x: x + dx / far * 52, y: y + dy / far * 52 };
        return isPointInWater(spot.x, spot.y) ? spot : null;
    }

    // Free places on the bank, the nearest to (x, y) first.
    function stands(unit, x, y, count, others) {
        const found = [], taken = others.map(({ shore }) => shore);
        for (let radius = 0; radius <= FISHING.search && found.length < count; radius += 22) {
            const steps = radius ? Math.max(8, Math.round(radius * 2 * Math.PI / 30)) : 1;
            for (let i = 0; i < steps && found.length < count; i++) {
                const a = i / steps * 2 * Math.PI, px = x + Math.cos(a) * radius, py = y + Math.sin(a) * radius;
                if (px < 40 || py < 40 || px > GAME_CONFIG.world.width - 40 || py > GAME_CONFIG.world.height - 40) continue;
                if (isPointInWater(px, py) || isPointOnBridge(px, py) || !validateTerrainMovement(unit, px, py)) continue;
                if ([...taken, ...found].some(spot => Math.hypot(spot.x - px, spot.y - py) < FISHING.apart)) continue;
                if (Terrain.active() && !Terrain.sameLand(unit.x, unit.y, px, py)) continue;
                const water = waterBeside(px, py);
                if (water) found.push({ x: Math.round(px), y: Math.round(py), wx: Math.round(water.x), wy: Math.round(water.y) });
            }
        }
        return found;
    }

    // Send workers to fish at the water's edge. Returns how many found a place.
    function assign(units, x, y) {
        const hands = units.filter(unit => unit.type === 'villager' && unit.health > 0 && isUnitOnBattlefield(unit));
        if (!hands.length) return 0;
        const free = stands(hands[0], x, y, hands.length, fishers().filter(unit => !hands.includes(unit)));
        for (const spot of free) {
            const unit = hands.sort((a, b) => getDistance(a, spot) - getDistance(b, spot)).shift();
            releaseUnitFromConstruction(unit, 'idle');
            if (unit.gatherType !== 'food') unit.gatheredAmount = 0;
            Object.assign(unit, { state: 'gathering', shore: spot, farmId: null, gatherType: 'food', target: null, targetResource: null, returnResource: null, workSpotOf: null,
                gatherStartTime: null, gatherPath: null, path: null, atWork: false });
        }
        return free.length;
    }

    const isShore = (x, y) => isPointInWater(x, y) && !isPointOnBridge(x, y);
    function order(units, x, y) {
        if (Multiplayer.isClient) {
            const hands = units.filter(unit => unit.type === 'villager'), free = hands.length ? stands(hands[0], x, y, hands.length, []) : [];
            if (free.length) Multiplayer.sendCommand({ action: 'FISH', unitIds: hands.map(unit => unit.id), x, y });
            return free.length;
        }
        return assign(units, x, y);
    }

    // What is left of a full catch among one's neighbours
    const shareOf = unit => 1 / (1 + FISHING.shares * fishers().filter(other => other !== unit && Math.hypot(other.shore.x - unit.shore.x, other.shore.y - unit.shore.y) < FISHING.crowd).length);

    function updateFisher(unit, deltaTime, config, capacity) {
        const spot = unit.shore, left = Math.hypot(spot.x - unit.x, spot.y - unit.y);
        if (left > 10 && !(unit.atWork && left < 30)) {
            unit.atWork = false;
            keepRoute(unit, 'gatherPath', spot, deltaTime);
            if (!followRoute(unit, 'gatherPath', config)) stepTowards(unit, spot.x, spot.y, config.speed);
            if (!unit.leg) watchProgress(unit, 'gatherPath', spot, config, deltaTime, strikes => {
                if (strikes <= 6) return false;
                const [other] = stands(unit, unit.x, unit.y, 1, fishers().filter(one => one !== unit));
                if (other) Object.assign(unit, { shore: other, gatherPath: null }); else Object.assign(unit, { state: 'idle', shore: null });
                return true;
            });
            return;
        }
        if (!unit.atWork) { unit.atWork = true; unit.__lookMs = 0; unit.__share = shareOf(unit); }
        if ((unit.__lookMs += deltaTime) > 1000) { unit.__lookMs = 0; unit.__share = shareOf(unit); }
        unit.gatheredAmount = Math.min(capacity, (unit.gatheredAmount || 0) + deltaTime / 1000 * config.gatherRate * getGatherMultiplier(unit, 'food') * NETS[Crafts.levelOf('net', { player: unit.player })].ashore * unit.__share);
        if (unit.gatheredAmount < capacity) return;
        Object.assign(unit, { state: 'returning', atWork: false, returnResource: null, returnGatherOffset: null, gatherPath: null,
            returnPath: null, returnPathTimer: 0, returnPathFailed: false, returnPathFailCount: 0, returnPathRetryDelay: 0 });
        planNearestDelivery(unit);
    }

    // After handing in a catch
    function resume(unit) {
        if (!unit.shore) return false;
        Object.assign(unit, { state: 'gathering', targetResource: null, gatherType: 'food', gatherPath: null, atWork: false });
        return true;
    }

    // For the picture: how a unit is fishing, and where. A guest gets the same from the host.
    function viewOf(unit) {
        if (unit.catch !== undefined) return unit.catch ? { level: unit.catch[0], x: unit.catch[1], y: unit.catch[2] } : null;
        if (unit.type === 'fishingBoat') return unit.state === 'fishing' ? { level: Crafts.levelOf('net', { player: unit.player }) } : null;
        return unit.type === 'villager' && unit.shore && unit.state === 'gathering' && !unit.targetResource ? { level: Crafts.levelOf('net', { player: unit.player }), x: unit.shore.wx, y: unit.shore.wy } : null;
    }
    const snapshot = unit => { const view = unit.type === 'villager' || unit.type === 'fishingBoat' ? viewOf(unit) : null; return view ? view.x === undefined ? [view.level] : [view.level, view.x, view.y] : null; };

    return { isFisher, isShore, waterBeside, stands, assign, order, shareOf, updateFisher, resume, viewOf, snapshot };
})();
