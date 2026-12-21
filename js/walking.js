// One way of walking for everybody. Marching, attacking, gathering and carrying each keep a
// route of their own (see ROUTES), but they all follow it, slip round what is in the way and
// get out of a tight spot with the code below. Ships use the same routes; js/sailing.js steers.

const ROUTES = { moving: 'path', attacking: 'attackPath', gathering: 'gatherPath', returning: 'returnPath' };
const SLIPS = [0, 0.35, 0.75, 1.15, 1.5, -0.35, -0.75, -1.15, -1.5];      // turns to try, keeping to one side
const WATCH_MS = 600;                   // how often to ask: am I getting anywhere?
const ON_THE_WAY = 46;                  // this near the end of a route, people spread out instead of filing past

// Is this unit in the middle of a route, with some way still to go?
function isUnderWay(unit) {
    const route = unit[ROUTES[unit.state]];
    if (!route?.length) return false;
    const next = route[0];
    return route.length > 1 || Math.hypot(next.x - unit.x, next.y - unit.y) > ON_THE_WAY;
}

// Someone may stand here. Maps without ground plans also keep clear of buildings by hand.
const mayStep = (unit, x, y) => canTakeNavigationStep(unit, x, y) && (!!pathfindingGrid?.useGroundPlans || !isPositionOccupied(x, y, unit, 8, true));

// Nobody walks into anybody: would this step close on someone already within arm's reach?
// The one being fought is fair game.
const BRUSH = 0.75;                     // of the spacing two settled neighbours keep
function closesOnSomeone(unit, x, y) {
    if (typeof __unitSpatialIndex === 'undefined' || !__unitSpatialIndex) return false;
    const own = getUnitSeparationDistance(unit) * BRUSH, size = UNIT_SPATIAL_CELL_SIZE;
    const cx = Math.floor(x / size), cy = Math.floor(y / size);
    // Walked often: the index is read in place rather than copied out.
    for (let row = cy - 1; row <= cy + 1; row++) for (let col = cx - 1; col <= cx + 1; col++) {
        const bucket = __unitSpatialIndex.get(row * 4096 + col);
        if (bucket) for (const other of bucket) {
            if (other === unit || other === unit.target) continue;
            const ax = other.x - x, ay = other.y - y, after = ax * ax + ay * ay;
            if (after >= (WIDEST_SEPARATION * BRUSH) ** 2) continue;
            const room = Math.max(own, getUnitSeparationDistance(other) * BRUSH), bx = other.x - unit.x, by = other.y - unit.y;
            if (after < room * room && after < bx * bx + by * by - 0.01 && isUnitOnBattlefield(other) && !GAME_CONFIG.units[other.type]?.vessel) return true;
        }
    }
    return false;
}

// One step towards a point, sliding along whatever is in the way and round whoever stands in it.
// False if hemmed in by the ground; somebody in the way only means waiting a moment.
function stepTowards(unit, x, y, speed) {
    if (GAME_CONFIG.units[unit.type]?.vessel) return sailTowards(unit, x, y, speed);
    const dx = x - unit.x, dy = y - unit.y, left = Math.hypot(dx, dy);
    if (!(left > 0)) return true;
    const pace = Math.min(speed, left), angle = Math.atan2(dy, dx), side = unit.__side || 1;
    let blocked = false;
    for (const slip of SLIPS) {
        const nx = unit.x + Math.cos(angle + slip * side) * pace, ny = unit.y + Math.sin(angle + slip * side) * pace;
        if (!mayStep(unit, nx, ny)) continue;
        if (closesOnSomeone(unit, nx, ny)) { blocked = true; continue; }
        if (slip < 0 && !blocked) unit.__side = -side;      // that side is closed: try the other one from now on
        unit.x = nx;
        unit.y = ny;
        return true;
    }
    return blocked;                     // people all round: wait for them to move on
}

// One step along a route. Returns true while the route lasts.
function followRoute(unit, name, config) {
    const route = unit[name];
    if (takeLeg(unit, route)) return true;
    if (!route?.length) return false;
    const vessel = !!config.vessel;
    while (route.length > 1) {
        const corner = route[0], left = Math.hypot(corner.x - unit.x, corner.y - unit.y);
        if (corner.leg) return true;
        if (left <= config.speed && !vessel) {
            // Stand right on the corner, where the rest of the route was measured from.
            if (validateTerrainMovement(unit, corner.x, corner.y)) { unit.x = corner.x; unit.y = corner.y; }
            route.shift();
            return true;
        }
        if (left < (vessel ? 60 : 16) && canAdvanceWaypoint(unit, route)) { route.shift(); continue; }
        if (vessel && left < 12) { route.shift(); continue; }
        break;
    }
    const next = route[0], left = Math.hypot(next.x - unit.x, next.y - unit.y);
    if (next.leg) return true;
    if (left <= (vessel ? 12 : config.speed)) {
        if (!vessel && validateTerrainMovement(unit, next.x, next.y)) { unit.x = next.x; unit.y = next.y; }
        route.shift();
        return true;
    }
    stepTowards(unit, next.x, next.y, config.speed);
    return true;
}

// A route to a goal, made when there is none, when the goal has moved, or when the ground has
// changed. After a failure it is tried again soon, and then less and less often.
function keepRoute(unit, name, goal, deltaTime, { moved = 48, goNear = false } = {}) {
    let plan = unit.__plan;
    if (!plan || plan.name !== name) plan = unit.__plan = { name, x: goal.x, y: goal.y, version: pathfindingGrid?.version, wait: 0, fails: 0, age: 0 };
    plan.wait -= deltaTime;
    plan.age += deltaTime;
    const route = unit[name], shifted = Math.hypot(goal.x - plan.x, goal.y - plan.y) > moved;
    if (route?.length && !shifted && (plan.version === pathfindingGrid?.version || plan.age < 700 + (unit.id % 7 || 0) * 90)) return true;
    if (route?.length && shifted && plan.age < 500) return true;
    if (!route?.length && plan.wait > 0) return false;
    return !!planRoute(unit, name, goal, goNear || plan.fails > 0);
}

// Open ground from which someone can step straight to a narrow place. Null if the place itself is
// open ground, undefined if nothing leads there.
function placeInFront(unit, x, y) {
    if (!pathfindingGrid?.useGroundPlans || GAME_CONFIG.units[unit.type]?.vessel || isSpawnPathable(x, y, unit)) return null;
    const cell = pathfindingGrid.worldToGrid(x, y), places = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (!pathfindingGrid.isValidCell(cell.x + dx, cell.y + dy)) continue;
        const place = pathfindingGrid.gridToWorld(cell.x + dx, cell.y + dy);
        place.away = Math.hypot(place.x - x, place.y - y);
        places.push(place);
    }
    return places.sort((a, b) => a.away - b.away).find(place => isSpawnPathable(place.x, place.y, unit) &&
        pathfinder.hasTerrainFootprintLineOfSight(place.x, place.y, x, y, unit));
}

function planRoute(unit, name, goal, goNear = false) {
    const plan = unit.__plan ||= { name, fails: 0 }, from = unit.leg || unit;
    let route = !GAME_CONFIG.units[unit.type]?.vessel && pathfinder && pathfindingGrid?.useGroundPlans && Math.hypot(goal.x - from.x, goal.y - from.y) < 90 &&
        pathfinder.hasTerrainFootprintLineOfSight(from.x, from.y, goal.x, goal.y, unit) ? [{ x: goal.x, y: goal.y }] : null;
    if (!route) {
        // A narrow place beside a trunk or a wall: go to the open ground in front of it first.
        const via = placeInFront(unit, goal.x, goal.y);
        route = findPath(unit.x, unit.y, via ? via.x : goal.x, via ? via.y : goal.y, unit, goNear);
        if (via && route?.length && Math.hypot(route.at(-1).x - via.x, route.at(-1).y - via.y) < 1) route.push({ x: goal.x, y: goal.y });
        if (route?.length > 1 && Math.hypot(route[0].x - from.x, route[0].y - from.y) < 4) route = route.slice(1);
    }
    const ok = !!route?.length;
    Object.assign(plan, { name, x: goal.x, y: goal.y, version: pathfindingGrid?.version, age: 0, fails: ok ? 0 : plan.fails + 1 });
    plan.wait = ok ? 0 : Math.min(4000, 350 * 2 ** Math.min(4, plan.fails)) + (unit.id % 5 || 0) * 40;
    unit[name] = ok ? route : null;
    return ok;
}

// Call this on every step that ought to bring the unit nearer its goal. Whoever makes no headway
// first looks for another way, then steps aside and starts afresh. `giveUp` is told how often it failed.
function watchProgress(unit, name, goal, config, deltaTime, giveUp = null) {
    let watch = unit.__watch;
    if (!watch || watch.name !== name || Math.hypot(goal.x - watch.goalX, goal.y - watch.goalY) > 400) {
        watch = unit.__watch = { name, goalX: goal.x, goalY: goal.y, ms: 0, x: unit.x, y: unit.y, strikes: 0 };
    }
    watch.ms += deltaTime;
    if (watch.ms < WATCH_MS) return false;
    const gone = Math.hypot(unit.x - watch.x, unit.y - watch.y), due = config.speed * watch.ms / 16.7, close = name !== 'attackPath' && Math.hypot(goal.x - unit.x, goal.y - unit.y) < due;      // an attacker in the second row looks for a gap
    Object.assign(watch, { ms: 0, x: unit.x, y: unit.y });
    // Jostling for a full place at the very end of a march: this is it, then.
    watch.near = close ? (watch.near || 0) + 1 : 0;
    if (giveUp && name === 'path' && watch.near > 5 && giveUp(99)) return true;
    if (gone > due * 0.22 || close) { watch.strikes = Math.max(0, watch.strikes - 1); return false; }
    watch.strikes++;
    if (giveUp && giveUp(watch.strikes)) { unit.__watch = null; return true; }
    unit.__side = -(unit.__side || 1);
    const stuckHere = !validateTerrainMovement(unit, unit.x, unit.y);
    if (stuckHere || watch.strikes > 1) {
        const spot = stuckHere ? wayOut(unit) : placeBeside(unit, 26 + 16 * Math.min(6, watch.strikes), goal);
        if (spot && GAME_CONFIG.units[unit.type]?.vessel) {
            if (planRoute(unit, name, goal, true)) unit[name].unshift(spot);       // sail there like anywhere else
            return false;
        }
        if (spot) walkClear(unit, spot);
    }
    planRoute(unit, name, goal, true);
    return false;
}

// Out of a wall, a rock or a building site, by the shortest way on the level.
function wayOut(unit) {
    const spot = findNearestPathableUnitPosition(unit, unit.x, unit.y, 420);
    return spot && (GAME_CONFIG.units[unit.type]?.vessel || !heightBetween(unit.x, unit.y, spot.x, spot.y)) ? spot : null;
}

// A clear spot close by from which to try again: away from the neighbours, not straight back.
function placeBeside(unit, reach, goal) {
    const towards = Math.atan2(goal.y - unit.y, goal.x - unit.x), side = unit.__side || 1, neighbours = getNearbyUnits(unit, reach + 40).filter(other => other !== unit);
    let best = null, most = -Infinity;
    for (let i = 0; i < 12; i++) {
        const turn = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 6 * side, far = reach * (0.7 + (unit.id * 7 + i * 5) % 7 / 14), x = unit.x + Math.cos(towards + turn) * far, y = unit.y + Math.sin(towards + turn) * far;
        if (!validateTerrainMovement(unit, x, y) || !isSpawnPathable(x, y, unit) || !pathfinder.hasTerrainFootprintLineOfSight(unit.x, unit.y, x, y, unit)) continue;
        const room = Math.min(40, ...neighbours.map(other => Math.hypot(other.x - x, other.y - y))), score = room - Math.abs(turn) * 5;
        if (score > most) { most = score; best = { x, y }; }
    }
    return best;
}
