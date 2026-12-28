// How people get up and down steep ground. The route finder (js/pathfinding.js) lays a route
// of walks joined by legs. A leg is a climb up a rock face or a ride in a lift (js/lifts.js):
// the unit follows it from end to end, a step at a time, and nothing else moves it meanwhile.
// Terrain.climbHeight says how high a face may be; whatever is higher has to be walked round.

const CLIMB_COST = 8;                   // one 32-unit cell of rock, in cells of level walking
const CLIMB_EDGE_COST = 2.5;            // the rough ground at its foot and its brow
const CLIMB_RATE = 0.3;                 // height gained per step, hand over hand
const SCRAMBLE_GRADE = 1.28;            // down faces steeper than this (52 degrees) are climbed down facing the rock
const LEG_REACH = 18;                   // how near the start of a leg one must stand
const ON_FOOT = new Set(['villager', 'priest', 'militia', 'warrior', 'axeman', 'elite', 'archer', 'crossbowman']);

// Horses, engines and wild animals stay on ground they can walk.
const canClimb = unitOrType => ON_FOOT.has(typeof unitOrType === 'string' ? unitOrType : unitOrType?.type);

function climbAllowed(unit, x, y) {
    return validateTerrainMovement({ type: unit.type, player: unit.player, faction: unit.faction, climbs: true }, x, y);
}

// The next thing on this route is a leg: stand at its start, then set off.
// Returns true once the unit is busy with the leg and must not walk this step.
function takeLeg(unit, path) {
    if (!path?.length) return false;
    if (path[1]?.leg?.kind === 'lift' && Lifts.inQueue(unit, path[1].leg)) path.shift();
    const { leg } = path[0];
    if (!leg) return false;
    if (leg.kind === 'lift') return Lifts.board(unit, path);
    if (Math.hypot(unit.x - leg.x, unit.y - leg.y) > LEG_REACH) {
        path.unshift({ x: leg.x, y: leg.y });               // pushed away in the crowd
        return false;
    }
    const goal = path.shift(), beside = { x: goal.x + unit.x - leg.x, y: goal.y + unit.y - leg.y }, next = path[0];
    // Climbers keep the gap they had at the foot, so a troop goes up side by side.
    const clear = pathfinder.climbIsClear(unit.x, unit.y, beside.x, beside.y, unit.type) && validateTerrainMovement(unit, beside.x, beside.y) &&
        (!next || next.leg || pathfinder.hasTerrainFootprintLineOfSight(beside.x, beside.y, next.x, next.y, unit));
    const end = clear && !next?.leg ? beside : goal;
    unit.leg = { kind: 'climb', x: end.x, y: end.y };
    return true;
}

// One step along the leg a unit is on.
function advanceLeg(unit, config) {
    const { leg } = unit;
    if (leg.kind === 'lift') return Lifts.ride(unit, config);
    const dx = leg.x - unit.x, dy = leg.y - unit.y, left = Math.hypot(dx, dy);
    let pace = config.speed;
    if (left > 0 && leg.kind === 'climb') {
        const ux = dx / left, uy = dy / left;
        const rise = Terrain.grade(unit.x - ux * 6, unit.y - uy * 6, unit.x + ux * 8, unit.y + uy * 8), steep = Math.abs(rise);
        const rate = CLIMB_RATE * (1 + (isHumanFaction(unit) ? getModifiersForPlayer(unit.player).climbSpeed : 0));
        pace = Math.min(config.speed * walkPace(rise), rate / Math.max(steep, 0.05));
        // Up the rock facing it. Down it facing it where it is sheer, or facing out where one can scramble
        // down; the steepest part of the leg decides, once, so that nobody turns round halfway (js/render/figures.mjs).
        leg.steepest ??= steepestAlong(unit.x, unit.y, leg.x, leg.y);
        unit.way = steep > (unit.way ? 0.5 : 0.62) ? (rise > 0 ? 'climb' : leg.steepest > SCRAMBLE_GRADE ? 'down' : 'scramble') : null;
    }
    if (left <= pace) {
        unit.x = leg.x;
        unit.y = leg.y;
        unit.leg = unit.way = null;
    } else {
        unit.x += dx / left * pace;
        unit.y += dy / left * pace;
    }
    updateUnitSpatialIndexEntry(unit);
}

function steepestAlong(x0, y0, x1, y1) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8)), ux = (x1 - x0) / steps, uy = (y1 - y0) / steps;
    let most = 0;
    for (let i = 0; i < steps; i++) { const x = x0 + ux * i, y = y0 + uy * i; most = Math.max(most, Math.abs(Terrain.grade(x, y, x + ux, y + uy))); }
    return most;
}

// Uphill is slower. Level ground and downhill are walked at full speed.
const walkPace = rise => rise > 0.06 ? 1 / (1 + rise * 1.1) : 1;

function slopedConfig(unit, config) {
    const dx = unit.x - (unit.__fromX ?? unit.x), dy = unit.y - (unit.__fromY ?? unit.y), moved = Math.hypot(dx, dy);
    unit.__fromX = unit.x;
    unit.__fromY = unit.y;
    if (moved < 0.2 || config.vessel) return config;
    // Paving speeds the walk up, wading a stream slows it (Terrain.pace).
    const pace = walkPace(Terrain.grade(unit.x, unit.y, unit.x + dx / moved * 20, unit.y + dy / moved * 20)) * Terrain.pace(unit.x, unit.y);
    return pace !== 1 ? { ...config, speed: config.speed * pace } : config;
}

// Walk off a spot that has just become a building site, in plain sight and in a straight line.
function walkClear(unit, spot) {
    unit.leg = { kind: 'walk', x: spot.x, y: spot.y };
    unit.path = unit.attackPath = unit.gatherPath = unit.returnPath = null;
}

function heightBetween(x0, y0, x1, y1) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 12));
    for (let i = 0; i <= steps; i++) if (Terrain.cliffWithin(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, 4)) return true;
    return false;
}
