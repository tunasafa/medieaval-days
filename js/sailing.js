// Ships have a bow and a stern. They sail where the bow points, turn in a curve, keep to the
// right of one another, and never run through another hull. Only to leave a shore or a tight
// berth do they back out, slowly, stern first.

const HULLS = { fishingBoat: [95, 32], transportSmall: [119, 41], transportLarge: [181, 57], warship: [211, 65] };     // length and beam with oars, as drawn by js/render/figures.mjs
const HELM = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35, 1.8, -1.8, 2.4, -2.4, Math.PI];
const LOOKOUT = 420;                    // how far a ship watches the others
const HELM_STEPS = 8;                   // a new order to the helm every so many steps
const HEMMED_STEPS = 45;                // this long without a way ahead before a ship backs out

const isShip = unit => !!GAME_CONFIG.units[unit.type]?.vessel;
const headingOf = ship => ship.heading ?? 0;
const wrapped = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// A hull as a line from near the stern to near the bow, with half the beam all round it.
function hullOf(ship, x = ship.x, y = ship.y, heading = headingOf(ship)) {
    const [length, beam] = HULLS[ship.type] || [60, 24], radius = beam / 2 + 3, half = length / 2 - radius * 0.6;
    return { x, y, ux: Math.cos(heading), uy: Math.sin(heading), half, radius };
}

// Water between two hulls; negative where they overlap.
function waterBetween(a, b) {
    const rx = a.x - b.x, ry = a.y - b.y, dot = a.ux * b.ux + a.uy * b.uy, c = a.ux * rx + a.uy * ry, f = b.ux * rx + b.uy * ry, clampTo = (v, half) => Math.max(-half, Math.min(half, v));
    const flat = 1 - dot * dot;
    let s = flat > 1e-6 ? clampTo((dot * f - c) / flat, a.half) : 0, t = clampTo(dot * s + f, b.half);
    s = clampTo(dot * t - c, a.half);
    t = clampTo(dot * s + f, b.half);
    return Math.hypot(rx + a.ux * s - b.ux * t, ry + a.uy * s - b.uy * t) - a.radius - b.radius;
}

const otherShips = (ship, range = LOOKOUT) => getNearbyUnits(ship, range).filter(other => other !== ship && isShip(other) && isUnitOnBattlefield(other));

// Is there room for the hull at this spot? Ships that already touch may only draw apart.
function shipFits(ship, x, y, heading, others) {
    const there = hullOf(ship, x, y, heading);
    let here = null;
    return others.every(other => {
        const hull = hullOf(other), gap = waterBetween(there, hull);
        return gap > 8 || gap > waterBetween(here ||= hullOf(ship), hull) + 0.02;
    });
}

// The course that gets there with the least detour: no shore ahead, no ship met on the way.
function chooseCourse(ship, wanted, speed, left, others) {
    let best = wanted, least = Infinity;
    const ahead = Math.min(left, 110);
    for (const turn of HELM) {
        const heading = wanted + turn, ux = Math.cos(heading), uy = Math.sin(heading);
        // Positive is to starboard: both ships turn right, so they pass each other.
        let cost = Math.abs(turn) * (turn < 0 ? 1.25 : 1) + Math.abs(wrapped(heading - headingOf(ship))) * 0.25;
        if (cost >= least) continue;
        for (const d of [24, 60, ahead]) if (d <= ahead + 1 && !canTakeNavigationStep(ship, ship.x + ux * d, ship.y + uy * d)) { cost += d < 30 ? 9 : d < 70 ? 4 : 1.2; break; }
        for (const other of others) {
            const vx = other.__sailX || 0, vy = other.__sailY || 0, heads = headingOf(other);
            for (const steps of [20, 50, 90, 140, 200]) {
                if (steps * speed > left + 60) break;
                const gap = waterBetween(hullOf(ship, ship.x + ux * speed * steps, ship.y + uy * speed * steps, heading), hullOf(other, other.x + vx * steps, other.y + vy * steps, heads));
                if (gap < 16) { cost += (gap < 2 ? 5 : 1.6) * (1.25 - steps / 260); break; }
            }
        }
        if (cost < least) { least = cost; best = heading; }
    }
    return best;
}

// One step stern first, bringing the bow round as far as there is room. False if something lies astern.
function backWater(ship, heading, speed, others) {
    const pace = speed * 0.4, nx = ship.x - Math.cos(heading) * pace, ny = ship.y - Math.sin(heading) * pace;
    if (!canTakeNavigationStep(ship, nx, ny) || !shipFits(ship, nx, ny, heading, others)) { ship.__astern = 0; return false; }
    ship.__sailX = nx - ship.x;
    ship.__sailY = ny - ship.y;
    ship.x = nx;
    ship.y = ny;
    ship.heading = heading;
    ship.__astern -= pace;
    ship.__sailed = gameState.gameTime;
    return true;
}

// A ship that cannot get out asks the idle ones around her for room.
function askForRoom(ship, others) {
    const hull = hullOf(ship);
    for (const other of others) {
        if (other.player !== ship.player || other.state === 'moving' || other.state === 'attacking' || waterBetween(hull, hullOf(other)) > 24) continue;
        const angle = Math.atan2(other.y - ship.y, other.x - ship.x), rest = others.filter(third => third !== other).concat(ship);
        for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
            const nx = other.x + Math.cos(angle + turn) * 0.4, ny = other.y + Math.sin(angle + turn) * 0.4;
            if (canTakeNavigationStep(other, nx, ny) && shipFits(other, nx, ny, headingOf(other), rest)) { other.x = nx; other.y = ny; break; }
        }
    }
}

// One step under sail. False if the ship lies hemmed in.
function sailTowards(ship, x, y, speed) {
    const dx = x - ship.x, dy = y - ship.y, left = Math.hypot(dx, dy);
    if (!(left > 0)) return true;
    const wanted = Math.atan2(dy, dx);
    const others = otherShips(ship);
    if (!(ship.__helmIn-- > 0) || ship.__course === undefined) {
        ship.__helmIn = HELM_STEPS;
        ship.__course = others.length || !canTakeNavigationStep(ship, ship.x + dx / left * Math.min(60, left), ship.y + dy / left * Math.min(60, left))
            ? chooseCourse(ship, wanted, speed, left, others) - wanted : 0;
    }
    const heading = headingOf(ship), off = wrapped(wanted + ship.__course - heading), most = ship.type === 'warship' || ship.type === 'transportLarge' ? 0.034 : 0.05;
    let turned = heading + Math.max(-most, Math.min(most, off));
    if (!shipFits(ship, ship.x, ship.y, turned, others)) {
        turned = heading;
        if (ship.__astern > 0 && Math.abs(off) > 1.2) ship.__astern = Math.max(ship.__astern, 20);      // still between her neighbours: further back
    }
    // Bow on to the shore with the way out behind her, she backs off first.
    if (!(ship.__astern > 0) && Math.abs(off) > 1.6 && !canTakeNavigationStep(ship, ship.x + Math.cos(heading) * 40, ship.y + Math.sin(heading) * 40)) ship.__astern = HULLS[ship.type][0] * 0.6;
    // Clear water right ahead again: no need to go on backing.
    else if (ship.__astern > 0 && Math.abs(off) < 0.5 && [30, 60].every(d => canTakeNavigationStep(ship, ship.x + Math.cos(heading) * d, ship.y + Math.sin(heading) * d) && shipFits(ship, ship.x + Math.cos(heading) * d, ship.y + Math.sin(heading) * d, heading, others))) ship.__astern = 0;
    if (ship.__astern > 0 && backWater(ship, turned, speed, others)) return true;
    // Off her course a ship loses way, and on a lee shore she all but stops to come round.
    const still = Math.abs(wrapped(wanted + ship.__course - turned)), pace = Math.min(left, speed * (still > 1.5 ? 0.18 : Math.max(0.3, Math.cos(still))));
    ship.heading = turned;
    for (const part of [1, 0.45]) {
        const nx = ship.x + Math.cos(turned) * pace * part, ny = ship.y + Math.sin(turned) * pace * part;
        if (!canTakeNavigationStep(ship, nx, ny) || !shipFits(ship, nx, ny, turned, others)) continue;
        ship.__sailX = nx - ship.x;
        ship.__sailY = ny - ship.y;
        ship.x = nx;
        ship.y = ny;
        ship.__sailed = gameState.gameTime;
        ship.__hemmed = 0;
        return true;
    }
    ship.__sailX = ship.__sailY = 0;
    ship.__helmIn = 0;
    if (turned !== heading) { ship.__hemmed = 0; return true; }
    // Neither ahead nor round, and not just for a ship passing by: astern, and if that is closed too,
    // the neighbours make room.
    ship.__hemmed = (ship.__hemmed || 0) + 1;
    if (ship.__hemmed < HEMMED_STEPS) return false;
    ship.__astern = HULLS[ship.type][0] * 0.6;
    if (backWater(ship, heading, speed, others)) return true;
    askForRoom(ship, others);
    return false;
}

// Someone already lies where this ship was sent: heave to beside it.
function berthTaken(ship, x, y) {
    const [length] = HULLS[ship.type] || [60], left = Math.hypot(x - ship.x, y - ship.y);
    if (left > length * 1.7 + 60) return false;
    const berth = hullOf(ship, x, y);
    return otherShips(ship).some(other => !isUnderWay(other) && waterBetween(berth, hullOf(other)) < 6 && waterBetween(hullOf(ship), hullOf(other)) < 46);
}

// Room to launch a ship here, whichever way she and the others swing?
const hasBerth = (type, x, y) => getAllUnits().every(other => !isShip(other) || !isUnitOnBattlefield(other) ||
    Math.hypot(other.x - x, other.y - y) > ((HULLS[type] || [60])[0] + (HULLS[other.type] || [60])[0]) / 2 + 6);

// Ships at anchor that lie across one another drift gently apart.
function driftApart() {
    const ships = getAllUnits().filter(unit => isShip(unit) && isUnitOnBattlefield(unit));
    for (const ship of ships) {
        ship.heading ??= 0;
        const sailing = ship.__sailed === gameState.gameTime;
        if (!sailing) ship.__sailX = ship.__sailY = 0;
        for (const other of ships) {
            if (other.id <= ship.id || Math.abs(other.x - ship.x) > 230 || Math.abs(other.y - ship.y) > 230) continue;
            if (waterBetween(hullOf(ship), hullOf(other)) > 2) continue;
            const apart = Math.hypot(ship.x - other.x, ship.y - other.y), angle = apart > 1 ? Math.atan2(ship.y - other.y, ship.x - other.x) : (ship.id % 63) / 10;
            for (const [boat, sign] of [[ship, 1], [other, -1]]) {
                for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
                    const nx = boat.x + Math.cos(angle + turn) * 0.22 * sign, ny = boat.y + Math.sin(angle + turn) * 0.22 * sign;
                    if (canTakeNavigationStep(boat, nx, ny)) { boat.x = nx; boat.y = ny; break; }
                }
            }
        }
    }
}

// The archers on a warship's deck, as js/render/figures.mjs draws them: towards the bow, to starboard,
// and how far each is ahead of the others in drawing the bow.
const BOWMEN = [[16, 12, 0], [-19, -12, 0.31], [57, 0, 0.62]];

// They shoot at whoever comes close, by themselves, whatever the ship is about.
function updateDeckArchers() {
    const now = gameState.gameTime || 0;
    for (const ship of getAllUnits()) {
        if (ship.type !== 'warship' || !isUnitOnBattlefield(ship)) continue;
        const { deckArchers, reloadMs } = getEffectiveUnitConfig(ship);
        if (!deckArchers) continue;
        // While the ship fights, the bows keep time with the picture; otherwise with the clock.
        const fighting = ship.state === 'attacking' && now - ship.lastAttack < reloadMs * 1.6, beat = (fighting ? now - ship.lastAttack : now) / reloadMs;
        const ready = ship.__bows ||= BOWMEN.map(() => 0), before = ship.__bowBeats || [];
        const beats = ship.__bowBeats = BOWMEN.map(([, , ahead]) => (beat + ahead) % 1);
        let target;
        beats.forEach((at, i) => {
            if (!(before[i] > at) || now < ready[i]) return;            // the arrow flies as one draw ends and the next begins
            target ??= findNearestHostileUnit(ship, deckArchers.range, enemy => canFactionSeeEntity(ship.player, enemy) && hasGroundLineOfFire(ship, enemy, deckArchers.height)) || false;
            if (!target) return;
            ready[i] = now + reloadMs * 0.75;
            const [fore, side] = BOWMEN[i], c = Math.cos(headingOf(ship)), s = Math.sin(headingOf(ship));
            ProjectileSystem.spawn({ player: ship.player, x: ship.x + c * fore - s * side, y: ship.y + s * fore + c * side }, target, null,
                { type: 'arrow', damage: deckArchers.damage, firingHeight: deckArchers.height });
        });
    }
}
