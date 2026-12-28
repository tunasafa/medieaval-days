// Trunks, boulders, ore and bushes are solid discs. Nobody walks or works inside one.
// Wheat, melons and mushrooms are low crops: workers stand among them.
const SOLID_BODY = 13;                  // how close the middle of a soldier gets to the surface
const SOLID_SHARE = {                   // solid radius as a share of the drawn width or height
    food1: ['width', 0.3], food3: ['height', 0.085], stone1: ['width', 0.48], stone2: ['width', 0.5], gold1: ['width', 0.45], gold2: ['width', 0.5],
    wood1: ['height', 0.095], wood2: ['height', 0.11], wood3: ['height', 0.095], wood4: ['height', 0.095],
    bush1: ['height', 0.2], bush2: ['height', 0.2], bush3: ['height', 0.2], bush4: ['height', 0.2]
};

// Rocks, ore and bushes shrink as they are used. A trunk keeps its girth until it falls.
const SOLID_LEFT = [1, 0.84, 0.68, 0.5];
const solidWears = object => /^(stone|gold|food1)/.test(object.spriteName || '');

// Wild trees differ a little in size, not twofold. Their boxes measure 168 to 336: js/resources.js.
const isWildTree = object => object.type === 'decoration' && /^tree/.test(object.spriteName || '');
const treeGrowth = object => isWildTree(object) ? 0.84 + 0.32 * Math.max(0, Math.min(1, object.height / 168 - 1)) : 1;

function solidRadius(object) {
    if (object.radius) return object.radius;          // a cactus: js/terrain.js
    if (isWildTree(object)) return 13 * treeGrowth(object) * (0.88 + (object.id * 0.6180339) % 1 * 0.24);
    const share = SOLID_SHARE[object.spriteName];
    if (!share || (object.type !== 'resource' && object.type !== 'decoration')) return 0;
    if (object.type === 'resource' && !(object.amount > 0)) return 0;
    // The same spread of sizes the battlefield draws.
    return object[share[0]] * share[1] * (0.88 + (object.id * 0.6180339) % 1 * 0.24) * (solidWears(object) ? SOLID_LEFT[resourceStage(object)] : 1);
}

const SOLID_CELL = 128, SOLID_REACH = 64;
const __solids = { source: null, length: -1, cells: new Map() };
function forgetSolids() { __solids.source = null; }

// The solid discs that may reach a point: spent ones are still listed, so ask `standing`.
const NO_SOLIDS = [];
function solidsAround(x, y) {
    const objects = gameState.worldObjects || NO_SOLIDS;
    if (__solids.source !== objects || __solids.length !== objects.length) {
        Object.assign(__solids, { source: objects, length: objects.length, cells: new Map() });
        if (onAuthoredMap()) for (const object of [...objects, ...Terrain.thorns()]) {
            const radius = solidRadius(object);
            if (!radius) continue;
            const solid = { object, x: object.x + object.width / 2, y: object.y + object.height / 2, radius };
            const reach = radius + SOLID_REACH;
            for (let cy = Math.floor((solid.y - reach) / SOLID_CELL); cy <= Math.floor((solid.y + reach) / SOLID_CELL); cy++) {
                for (let cx = Math.floor((solid.x - reach) / SOLID_CELL); cx <= Math.floor((solid.x + reach) / SOLID_CELL); cx++) {
                    const key = cy * 4096 + cx, cell = __solids.cells.get(key);
                    if (cell) cell.push(solid); else __solids.cells.set(key, [solid]);
                }
            }
        }
    }
    return __solids.cells.get(Math.floor(y / SOLID_CELL) * 4096 + Math.floor(x / SOLID_CELL)) || NO_SOLIDS;
}
const standing = solid => solid.object.type !== 'resource' || solid.object.amount > 0;

// Every solid within `range` (at most SOLID_REACH) of a point.
function solidsNear(x, y, range = 0) {
    return solidsAround(x, y).filter(solid => standing(solid) && (solid.x - x) ** 2 + (solid.y - y) ** 2 < (solid.radius + range) ** 2);
}

// Whoever already overlaps a solid (a crew put ashore, say) may only step outwards.
function solidBlocks(unit, x, y) {
    for (const solid of solidsAround(x, y)) {
        const limit = solid.radius + SOLID_BODY, dx = x - solid.x, dy = y - solid.y, there = dx * dx + dy * dy;
        if (there >= limit * limit || !standing(solid)) continue;
        const here = Number.isFinite(unit?.x) ? (unit.x - solid.x) ** 2 + (unit.y - solid.y) ** 2 : Infinity;
        if (here >= limit * limit || there < here) return true;
    }
    return false;
}

// A crew put ashore on a tree, or a soldier shoved into a rock, walks out of it.
function leaveSolid(unit) {
    const config = GAME_CONFIG.units[unit.type];
    if (config?.vessel || !Number.isFinite(unit.x)) return false;
    for (const solid of solidsAround(unit.x, unit.y)) {
        const dx = unit.x - solid.x, dy = unit.y - solid.y, distance = Math.hypot(dx, dy), limit = solid.radius + SOLID_BODY;
        if (distance >= limit - 0.5 || !standing(solid)) continue;
        const outwards = distance > 0.5 ? Math.atan2(dy, dx) : (unit.id * 0.6180339) % 1 * Math.PI * 2;
        const step = Math.min(limit - distance, config?.speed || 1);
        for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
            const x = unit.x + Math.cos(outwards + turn) * step, y = unit.y + Math.sin(outwards + turn) * step;
            if (!validateTerrainMovement(unit, x, y)) continue;
            unit.x = x;
            unit.y = y;
            return true;
        }
    }
    return false;
}

// Does a straight step, no longer than SOLID_REACH, touch a solid?
function stepMeetsSolid(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, length = dx * dx + dy * dy || 1;
    for (const solid of solidsAround((x0 + x1) / 2, (y0 + y1) / 2)) {
        if (!standing(solid)) continue;
        const t = Math.max(0, Math.min(1, ((solid.x - x0) * dx + (solid.y - y0) * dy) / length));
        if ((x0 + dx * t - solid.x) ** 2 + (y0 + dy * t - solid.y) ** 2 < (solid.radius + SOLID_BODY) ** 2) return true;
    }
    return false;
}

// Woods and boulders are scattered by chance, but may never close a pass or wall off a valley.
function openPassages() {
    if (!onAuthoredMap()) return 0;
    const solids = [...gameState.worldObjects, ...Terrain.thorns()].map(object => ({ object, fixed: !!object.radius, radius: solidRadius(object), x: object.x + object.width / 2, y: object.y + object.height / 2 })).filter(solid => solid.radius);
    const gone = new Set([...Terrain.shutters(Terrain.data, solids)].map(solid => solid.object));
    if (gone.size) gameState.worldObjects = gameState.worldObjects.filter(object => !gone.has(object));
    forgetSolids();
    return gone.size;
}

// A felled tree or a shrinking mine opens its ground again.
function clearSolid(object) {
    forgetSolids();
    const x = object.x + object.width / 2, y = object.y + object.height / 2, reach = Math.max(object.width, object.height);
    if (typeof reopenPathfindingGround === 'function') reopenPathfindingGround(x - reach, y - reach, x + reach, y + reach);
}

// A place beside the resource where this worker can stand and reach it, away from its other workers.
function findWorkSpot(unit, resource) {
    const x = resource.x + resource.width / 2, y = resource.y + resource.height / 2, radius = solidRadius(resource);
    const body = resource.species ? Wildlife.speciesOf(resource.species).radius * 0.8 : 0;
    const taken = getAllUnits().filter(other => other !== unit && other.workSpotOf === resource.id && other.gatherOffset &&
        (other.targetResource === resource || other.returnResource === resource));
    const towards = Math.atan2(unit.y - y, unit.x - x);
    let best = null, bestCost = Infinity;
    for (const ring of radius ? [radius + SOLID_BODY + 4, radius + SOLID_BODY + 14] : body ? [body + 10, body + 24] : [16, 34]) {
        for (let i = 0; i < 16; i++) {
            const angle = towards + i * Math.PI / 8, dx = Math.cos(angle) * ring, dy = Math.sin(angle) * ring;
            const crowd = taken.filter(other => Math.hypot(other.gatherOffset.dx - dx, other.gatherOffset.dy - dy) < 22).length;
            const cost = Math.hypot(x + dx - unit.x, y + dy - unit.y) + crowd * 160 + (ring > radius + SOLID_BODY + 5 ? 12 : 0);
            if (cost >= bestCost || !validateTerrainMovement({ type: unit.type, player: unit.player }, x + dx, y + dy)) continue;
            // The spot itself must be open ground, or a straight step away from it: js/walking.js.
            if (placeInFront(unit, x + dx, y + dy) === undefined) continue;
            best = { dx, dy };
            bestCost = cost;
        }
    }
    return best;
}

// Give a gatherer its spot. If the resource is walled in, send it to the next one of its kind.
function takeWorkSpot(unit) {
    const resource = unit.targetResource;
    unit.workSpotOf = null;
    const spot = resource && findWorkSpot(unit, resource);
    if (spot) {
        unit.gatherOffset = spot;
        unit.workSpotOf = resource.id;
        unit.gatherPath = null;
        unit.atWork = false;
        return true;
    }
    return leaveResource(unit);
}

function leaveResource(unit) {
    const resource = unit.targetResource, closed = unit.closedResources = [...(unit.closedResources || []).slice(-5), resource?.id];
    const next = findNearestResource(unit, unit.gatherType || resource?.resourceType, closed);
    Object.assign(unit, { workSpotOf: null, gatherPath: null, gatherPathFailCount: 0, gatherPathFailed: false, gatherPathTimer: 0, atWork: false });
    if (next) unit.targetResource = next;
    else Object.assign(unit, { state: 'idle', targetResource: null, closedResources: null });
    return false;
}
