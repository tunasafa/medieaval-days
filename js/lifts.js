// Each people invents its own way to carry troops up a height. It is researched at the
// university and built by workers as two stations, one at the foot and one on top, so they
// first have to walk or climb to both places. Finished, it becomes a link in the route
// finder for its owner's troops.

const LIFT_KINDS = {
    kingdom: { id: 'treadwheel_crane', form: 'hoist', span: 300, rise: 560, seats: 6, speed: 1.1, carries: ['foot', 'mounted', 'engine'] },
    emirate: { id: 'basket_ropeway', form: 'cable', span: 1300, rise: 900, seats: 3, speed: 1.5, gap: 2600, carries: ['foot'] },
    'iron-host': { id: 'cliff_gallery', form: 'gallery', span: 560, rise: 480, carries: ['foot', 'mounted'] },
    'night-court': { id: 'night_gondola', form: 'cable', span: 1000, rise: 900, seats: 4, speed: 2.1, gap: 4200, carries: ['foot'] },
    'warlike-clan': { id: 'log_incline', form: 'incline', span: 680, rise: 520, seats: 5, speed: 1.3, carries: ['foot', 'mounted', 'engine'] }
};

const Lifts = (() => {
    const HALF = 44, FRONT = 78, QUEUE = 70, LANE = 17, BOARDING = 900;
    const courses = new Map(), trips = new Map();
    const kindOf = owner => LIFT_KINDS[getCivilizationId(owner)];
    const isKnown = owner => isHumanFaction(owner) && isUpgradeResearched(kindOf(owner).id, owner);
    const stationsOf = lift => getAllBuildings().filter(building => building.lift?.id === lift.id && building.health > 0);
    const isReady = lift => { const stations = stationsOf(lift); return stations.length === 2 && stations.every(station => !station.underConstruction); };

    function travelClass(unitOrType) {
        const config = GAME_CONFIG.units[unitOrType?.type || unitOrType];
        return !config || config.vessel ? 'none' : config.mounted ? 'mounted' : config.requiresLargeGate ? 'engine' : 'foot';
    }

    const carries = (lift, unit) => !!unit?.player && getFactionId(unit) === lift.owner && LIFT_KINDS[lift.people].carries.includes(travelClass(unit));

    // ---- The line a car follows --------------------------------------------------
    // Points with height, from the ground in front of the lower station to the ground in front
    // of the upper one. `from` and `to` mark the part that is ridden; the rest is walked.
    function course(lift) {
        const known = courses.get(lift.id);
        if (known?.revision === Terrain.revision) return known;
        const [lx, ly] = lift.low, [hx, hy] = lift.high, span = Math.hypot(hx - lx, hy - ly), ux = (hx - lx) / span, uy = (hy - ly) / span;
        const ground = d => Terrain.elevation(lx + ux * d, ly + uy * d), { form } = LIFT_KINDS[lift.people];
        const point = (d, h) => ({ x: lx + ux * d, y: ly + uy * d, h, d });
        const floor = form === 'gallery' ? 3 : 9, low = ground(0) + floor, high = ground(span) + floor;
        const points = [point(-FRONT, ground(-FRONT)), point(-HALF, ground(-HALF)), point(0, low)];
        if (form === 'hoist') {
            let top = high + 14;
            for (let d = span * 0.3; d < span; d += 12) top = Math.max(top, ground(d) + 22);
            points.push(point(0, top), point(span, top));
        } else {
            // A rope or a track is pulled tight over the ground: it touches down only where it must.
            const spare = form === 'cable' ? 46 : form === 'incline' ? 7 : 5, near = d => Math.min(1, d / 150, (span - d) / 150), line = [point(0, low)];
            for (let d = 24; d <= span; d += 12) {
                const next = d + 12 > span ? point(span, high) : point(d, ground(d) + floor + (spare - floor) * near(d));
                while (line.length > 1) {
                    const a = line[line.length - 2], b = line[line.length - 1];
                    if ((b.h - a.h) * (next.d - a.d) >= (next.h - a.h) * (b.d - a.d)) break;
                    line.pop();
                }
                line.push(next);
            }
            points.push(...line.slice(1, -1));
        }
        points.push(point(span, high), point(span + HALF, ground(span + HALF)), point(span + FRONT, ground(span + FRONT)));
        let length = 0;
        points.forEach((p, i) => { if (i) length += Math.hypot(p.d - points[i - 1].d, p.h - points[i - 1].h); p.at = length; });
        const made = { points, length, ux, uy, span, from: points[2].at, to: points[points.length - 3].at, revision: Terrain.revision };
        courses.set(lift.id, made);
        return made;
    }

    function place(lift, at) {
        const { points } = course(lift);
        let i = 1;
        while (i < points.length - 1 && points[i].at < at) i++;
        const a = points[i - 1], b = points[i], t = b.at > a.at ? Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at))) : 1;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, h: a.h + (b.h - a.h) * t, slope: (b.h - a.h) / (b.d - a.d || 1e-3) };
    }

    // ---- Route finder -------------------------------------------------------------
    function links(grid) {
        const found = new Map();
        for (const station of getAllBuildings()) {
            const { lift } = station;
            if (lift?.end !== 'low' || !isReady(lift)) continue;
            const { points, length } = course(lift), low = points[0], high = points[points.length - 1], kind = LIFT_KINDS[lift.people];
            const cost = length / 32 * 1.3 / (kind.speed || 1) + (kind.seats ? 4 : 0);
            for (const [a, b, up] of [[low, high, true], [high, low, false]]) {
                const from = grid.worldToGrid(a.x, a.y), to = grid.worldToGrid(b.x, b.y), key = from.y * grid.width + from.x;
                if (!found.has(key)) found.set(key, []);
                found.get(key).push({ to: to.y * grid.width + to.x, cost, lift, up, x: b.x, y: b.y, fromX: a.x, fromY: a.y });
            }
        }
        return found;
    }

    // ---- Riding ---------------------------------------------------------------------
    const inQueue = (unit, leg) => Math.hypot(unit.x - leg.x, unit.y - leg.y) < QUEUE && !heightBetween(unit.x, unit.y, leg.x, leg.y);

    function board(unit, path) {
        const { leg } = path[0], { lift, up } = leg, kind = LIFT_KINDS[lift.people], now = gameState.gameTime;
        if (!isReady(lift)) {
            path.length = 0;                               // it fell: look for another way
            if (unit.state === 'moving') setUnitDestination(unit, unit.requestedTargetX ?? unit.targetX, unit.requestedTargetY ?? unit.targetY);
            return true;
        }
        if (!inQueue(unit, leg)) {
            path.unshift({ x: leg.x, y: leg.y });
            return false;
        }
        let cabin = 0, seat = unit.id % 3, trip = null;
        if (kind.seats) {
            const size = travelClass(unit) === 'engine' ? kind.seats : travelClass(unit) === 'mounted' ? 2 : 1;
            trip = trips.get(lift.id);
            if (!trip || now >= trip.free) {
                trips.set(lift.id, trip = { number: (trip?.number || 0) + 1, leaves: now + BOARDING, rolls: now + BOARDING, free: 0, up: 0, down: 0 });
            }
            const side = up ? 'up' : 'down';
            if (now > trip.leaves || trip[side] + size > kind.seats) return true;          // wait for the next car
            seat = trip[side];
            trip[side] += size;
            // It sets off once the last passenger has had time to get in.
            const { from, to } = course(lift), pace = Math.min(GAME_CONFIG.units[unit.type].speed, 1.4);
            trip.rolls = Math.max(trip.rolls, now + (Math.hypot(unit.x - leg.x, unit.y - leg.y) + from * 1.3 + 20) / pace * SIMULATION_STEP_MS);
            trip.free = trip.rolls + (kind.gap || (to - from) / kind.speed * SIMULATION_STEP_MS + 500);
            cabin = trip.number * 2 + (up ? 1 : 0);
        }
        path.shift();
        const { points } = course(lift), end = points[up ? points.length - 1 : 0];
        unit.leg = { kind: 'lift', lift, up, at: 0, cabin, seat, trip, x: end.x, y: end.y };
        return true;
    }

    // Baskets on a rope follow one another and keep to one side. A crane and a log track have two
    // cars that balance each other, so each trip up starts on the side where the last one came down.
    const sideOf = (people, cabin) => (cabin % 2 ? 1 : -1) * (LIFT_KINDS[people].gap || (cabin >> 1) % 2 ? 1 : -1);

    // Where a passenger stands beside the middle of the car.
    function seatOf(leg, line) {
        const side = LIFT_KINDS[leg.lift.people].seats ? sideOf(leg.lift.people, leg.cabin) * LANE : leg.up ? 9 : -9, across = side + (leg.seat % 2 ? 7 : -7) * (leg.seat > 0 || leg.lift.people === 'iron-host' ? 1 : 0);
        const along = leg.seat < 2 ? 0 : leg.seat < 4 ? -13 : 13;
        return { x: -line.uy * across + line.ux * along, y: line.ux * across + line.uy * along };
    }

    function ride(unit, config) {
        const { leg } = unit, line = course(leg.lift), kind = LIFT_KINDS[leg.lift.people], off = seatOf(leg, line);
        const fade = at => Math.max(0.35, Math.min(1, at / 40, (line.length - at) / 60));
        const stand = at => { const p = place(leg.lift, leg.up ? at : line.length - at); return { x: p.x + off.x * fade(at), y: p.y + off.y * fade(at), slope: p.slope }; };
        let spot = stand(leg.at);
        const gap = Math.hypot(spot.x - unit.x, spot.y - unit.y);
        if (leg.at === 0 && gap > config.speed) {
            unit.x += (spot.x - unit.x) / gap * config.speed;
            unit.y += (spot.y - unit.y) / gap * config.speed;
        } else {
            const walk = Math.min(config.speed, 1.4) / (1 + Math.min(1.4, Math.abs(spot.slope)) * 0.8), [enter, leave] = leg.up ? [line.from, line.to] : [line.length - line.to, line.length - line.from];
            if (!leg.trip || leg.at >= leave) leg.at = Math.min(line.length, leg.at + walk);
            else if (leg.at < enter) leg.at = Math.min(enter, leg.at + walk);                 // up the ramp, then wait in the car
            else leg.at = Math.max(leg.at, Math.min(leave, leg.at + kind.speed * 3, enter + (gameState.gameTime - leg.trip.rolls) / SIMULATION_STEP_MS * kind.speed));
            spot = stand(leg.at);
            unit.x = spot.x;
            unit.y = spot.y;
        }
        if (leg.at >= line.length) {
            unit.leg = unit.way = null;
        } else {
            unit.way = { lift: leg.lift.id, cabin: leg.cabin, at: Math.round((leg.up ? leg.at : line.length - leg.at) * 10) / 10 };
        }
        updateUnitSpatialIndexEntry(unit);
    }

    // ---- Building one ------------------------------------------------------------------
    const liftOf = id => getAllBuildings().find(building => building.lift?.id === id)?.lift;

    function stationFits(x, y) {
        if (Terrain.cliffWithin(x, y, HALF + 24)) return false;
        const { width, height } = GAME_CONFIG.buildings.lift;
        return canPlaceGroundPlan([{ type: 'frame', x: x - width / 2, y: y - height / 2, width, height }], 'lift');
    }

    function standable(x, y) {
        const cell = pathfindingGrid.worldToGrid(x, y);
        return pathfindingGrid.isValidCell(cell.x, cell.y) && pathfinder.isWalkable(cell.x, cell.y, false, 1, undefined) && validateTerrainMovement({ type: 'villager' }, x, y);
    }

    // From one point at a cliff, look both ways along eight lines for level ground to build on.
    let last = null;
    function plan(owner, x, y) {
        const kind = kindOf(owner), key = `${owner}|${Math.round(x / 16)}|${Math.round(y / 16)}|${pathfindingGrid?.version}`;
        if (last?.key === key && performance.now() - last.when < 900) return last.plan;
        const answer = value => { last = { key, when: performance.now(), plan: value }; return value; };
        if (!Terrain.active() || !Terrain.cliffWithin(x, y, 150)) return answer({ reason: 'Point at a cliff. The two stations go to its foot and its top.' });
        if (!pathfinder) initializePathfinding();
        if (pathfindingGrid._dirty) updatePathfindingGrid();
        let best = null, tooHigh = false;
        for (let a = 0; a < 8; a++) {
            const ux = Math.cos(a * Math.PI / 8), uy = Math.sin(a * Math.PI / 8);
            const look = sign => {
                for (let d = 8; d <= Math.min(kind.span, 720); d += 24) {
                    const cx = x + ux * d * sign, cy = y + uy * d * sign;
                    if (Terrain.cliffWithin(cx, cy, HALF + 24) || isPointInWater(cx, cy)) continue;
                    if (!stationFits(cx, cy) || !standable(cx + ux * sign * FRONT, cy + uy * sign * FRONT)) continue;
                    return { x: cx, y: cy, h: Terrain.elevation(cx, cy), d };
                }
                return null;
            };
            const p = look(1), q = p && look(-1);
            if (!q || !heightBetween(p.x, p.y, q.x, q.y)) continue;
            const [low, high] = p.h < q.h ? [p, q] : [q, p], span = p.d + q.d, rise = high.h - low.h;
            if (rise < 45) continue;
            if (rise > kind.rise || span > kind.span) { tooHigh = true; continue; }
            const score = span - rise * 0.6;
            if (!best || score < best.score) best = { score, low: [low.x, low.y], high: [high.x, high.y], rise, span };
        }
        return answer(best || { reason: tooHigh ? 'This cliff is too high or too wide for it.' : 'There is no level ground for both stations here.' });
    }

    const explored = (owner, [x, y]) => canFactionSeeEntity(owner, { x, y }) || FogOfWar.getOwnerState(owner, x, y) >= 1 || (owner === getLocalPlayerId() && FogOfWar.isLandMapped());

    function build(owner, workerIds, x, y) {
        const settings = getConstructionSettings(), config = GAME_CONFIG.buildings.lift, tell = text => { if (owner === getLocalPlayerId()) showNotification(text); return false; };
        if (!isKnown(owner)) return tell(`Research the ${GAME_UPGRADES[kindOf(owner).id].name} at the university first.`);
        const spot = plan(owner, x, y);
        if (spot.reason) return tell(spot.reason);
        if (!explored(owner, spot.low) || !explored(owner, spot.high)) return tell('Scout this area before building there.');
        if (!canAfford(config.cost, owner)) return tell('Not enough resources!');
        const workers = getBuilderUnitsFromIds(workerIds, owner).filter(isUnitOnBattlefield).slice(0, settings.maxWorkers);
        if (workers.length < settings.minWorkers) return tell(`Select ${settings.minWorkers}-${settings.maxWorkers} villager(s) to build this.`);
        // Somebody has to get to both places on foot before there is a lift.
        const ux = (spot.high[0] - spot.low[0]) / spot.span, uy = (spot.high[1] - spot.low[1]) / spot.span;
        const walk = [[spot.low, -1], [spot.high, 1]].map(([[sx, sy], sign]) => routeLength(workers[0], sx + ux * sign * FRONT, sy + uy * sign * FRONT));
        if (walk.includes(Infinity)) return tell(`Your workers can neither walk nor climb to the ${walk[0] === Infinity ? 'foot' : 'top'} of this cliff.`);
        deductResources(config.cost, owner);
        const id = generateId(), time = getBuildingBuildTimeMs('lift'), maxHealth = getEffectiveBuildingMaxHealth('lift', owner), people = getCivilizationId(owner);
        const stations = ['low', 'high'].map(end => ({
            id: generateId(), type: 'lift', player: owner, faction: owner, factionName: getFactionName(owner), factionColor: getFactionColor(owner),
            x: spot[end][0] - config.width / 2, y: spot[end][1] - config.height / 2, width: config.width, height: config.height,
            lift: { id, end, owner, people, low: spot.low, high: spot.high },
            health: Math.ceil(maxHealth * 0.08), maxHealth, rallyPoint: null, isSelected: false, underConstruction: true,
            construction: { timeRemaining: time, totalTime: time, workerIds: [] }, trainingQueue: []
        }));
        getBuildingContainerForPlayer(owner).push(...stations);
        for (const station of stations) { Terrain.settle(station); clearDecorations(station); clearSite(station); }
        markPathfindingDirty();
        assignWorkersToConstruction(stations[walk[0] <= walk[1] ? 0 : 1], workers);
        tell(`${buildingName('lift', owner)}: two stations laid out. Your workers build one end, then make their way to the other.`);
        return true;
    }

    function routeLength(unit, x, y) {
        if (pathfindingGrid._dirty) updatePathfindingGrid();
        const path = findPath(unit.x, unit.y, x, y, unit), end = path?.at(-1);
        if (!end || Math.hypot(end.x - x, end.y - y) > 40) return Infinity;
        return path.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) * (p.leg ? 6 : 1) : 0), 0);
    }

    // One end stands. Its builders go on to the other, or the lift starts to work.
    function stationDone(station, workers) {
        const other = stationsOf(station.lift).find(building => building !== station);
        if (other?.underConstruction) {
            assignWorkersToConstruction(other, workers);
            if (station.player === getLocalPlayerId()) showNotification('One end stands. The workers are on their way to the other.');
        } else if (other && station.player === getLocalPlayerId()) {
            showNotification(`The ${buildingName('lift', station.player)} is running.`);
        }
    }

    // Without one end the other is useless: it comes down with it.
    function stationLost(station) {
        const other = stationsOf(station.lift).find(building => building !== station);
        trips.delete(station.lift.id);
        if (other) handleBuildingDestruction(other);
    }

    function hint(x, y) {
        const spot = plan(getLocalPlayerId(), x, y);
        updateWallPreviewHint(spot.reason || `${Math.round(spot.rise)} up, ${Math.round(spot.span)} across. Click to build both stations.`);
    }

    function updateTile() {
        const tile = document.getElementById('lift-tile'), owner = getLocalPlayerId();
        if (!tile || !gameState.ui.hasStarted) return;
        if (!gameState.placingBuilding) updateWallPreviewHint('');
        const hidden = !isKnown(owner);
        if (tile.hidden !== hidden) {
            tile.hidden = hidden;
            tile.querySelector('.command-name').textContent = buildingName('lift', owner);
            drawUIIcons();
        }
    }

    return { HALF, FRONT, LANE, travelClass, carries, course, place, sideOf, links, inQueue, board, ride, plan, build, isReady, isKnown, liftOf, stationDone, stationLost, hint, updateTile, kindOf };
})();
