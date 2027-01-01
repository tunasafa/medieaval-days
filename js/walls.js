// A wall runs at any angle, from one point to another. It is cut into sections of about WALL_SPACING.
const WALL_SPACING = 160;
const WALL_SHORTEST = 60;
const WALL_REACH = 60;                // an end this near to the end of an own wall takes hold of it
const WALL_SHARPEST = Math.cos(25 * Math.PI / 180);   // the tightest corner two sections may make
const WALL_DEPTH = 40;
const TOWER_REACH = 62;               // pointing this near to the middle of an own tower means the tower
const TOWER_HOLD = 26;                // a wall begins this far from a tower's middle: well inside its stones, yet clear of any gate
const WALL_LIMIT = 20;
const WALL_GRADE = 0.75;              // how steeply a section may climb from one end to the other
const WALL_DIP = 64, WALL_BULGE = 40;   // how far the ground may drop below that slope, or rise above it
const WALL_GATE_COSTS = { smallGate: { wood: 30, stone: 8 }, largeGate: { wood: 45, stone: 18 } };
const wallPartsCache = new WeakMap();
const wallGroundCache = new WeakMap();

function isWallRunSelected(building) {
    const selected = gameState.selectedBuilding;
    return building.wallRunId != null && building.wallRunId === selected?.wallRunId &&
        building.player === selected.player;
}

function wallBox(cx, cy, length, depth, ux, uy) {
    const width = Math.abs(ux) * length + Math.abs(uy) * depth;
    const height = Math.abs(uy) * length + Math.abs(ux) * depth;
    return { cx, cy, ux, uy, length, depth, x: cx - width / 2, y: cy - height / 2, width, height };
}

// A section leans with the land: straight from the ground at one end to the ground at the other.
// `dip` and `bulge` say how far the ground between them leaves that line.
function wallGround(part) {
    const at = (along, side) => Terrain.elevation(part.cx + part.ux * along - part.uy * side, part.cy + part.uy * along + part.ux * side);
    const from = at(-part.length / 2, 0), to = at(part.length / 2, 0);
    const known = wallGroundCache.get(part);
    if (known?.from === from && known.to === to) return known;
    let dip = 0, bulge = 0;
    for (let i = 0; i <= 10; i++) for (const side of [-part.depth / 2, 0, part.depth / 2]) {
        const off = at(part.length * (i / 10 - 0.5), side) - (from + (to - from) * i / 10);
        dip = Math.max(dip, -off);
        bulge = Math.max(bulge, off);
    }
    const ground = { from, to, level: (from + to) / 2, grade: (to - from) / part.length, dip, bulge };
    wallGroundCache.set(part, ground);
    return ground;
}

// Places for a builder to stand: close to the wall, or a little way off where its foot is too steep.
function wallWorkSpots({ cx, cy, ux, uy, length, depth }, unit) {
    const near = depth / 2 + getTerrainClearanceRadius(unit) + 12;
    return [near, near + 32, near + 64].map(distance => [-1, 1].flatMap(side => [-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48].map(fraction => ({
        x: cx + ux * length * fraction - uy * distance * side,
        y: cy + uy * length * fraction + ux * distance * side
    }))));
}

function getWallOpening(building) {
    return building.type === 'smallGate' ? 84 : building.type === 'largeGate' ? 120 : 0;
}

function getWallGroundParts(building) {
    const opening = getWallOpening(building);
    if (!opening || building.gateLocked) return [building.wallFootprint];
    const cached = wallPartsCache.get(building.wallFootprint);
    if (cached?.opening === opening) return cached.parts;
    const { cx, cy, ux, uy, length, depth } = building.wallFootprint;
    const pier = (length - opening) / 2;
    const offset = (length + opening) / 4;
    const parts = [-offset, offset].map(d => wallBox(cx + ux * d, cy + uy * d, pier, depth, ux, uy));
    wallPartsCache.set(building.wallFootprint, { opening, parts });
    return parts;
}

function unitMayUseGate(unit, gate) {
    const config = GAME_CONFIG.units[unit?.type];
    if (!config || config.vessel || gate.gateLocked || !onSameSide(unit, gate.player)) return false;
    return gate.type === 'largeGate' || !config.requiresLargeGate;
}

function wallFootprintsOverlap(a, b) {
    if (a.x >= b.x + b.width || b.x >= a.x + a.width ||
        a.y >= b.y + b.height || b.y >= a.y + a.height) return false;
    const box = part => part.ux === undefined
        ? wallBox(part.x + part.width / 2, part.y + part.height / 2, part.width, part.height, 1, 0)
        : part;
    const first = box(a), second = box(b);
    const dx = second.cx - first.cx, dy = second.cy - first.cy;
    const extent = (part, x, y) => (Math.abs(x * part.ux + y * part.uy) * part.length +
        Math.abs(y * part.ux - x * part.uy) * part.depth) / 2;
    return [[first.ux, first.uy], [-first.uy, first.ux], [second.ux, second.uy], [-second.uy, second.ux]]
        .every(([x, y]) => Math.abs(x * dx + y * dy) < extent(first, x, y) + extent(second, x, y) - 0.001);
}

const isWallTower = building => building.type === 'defenseTower' && building.health > 0;
const towerMiddle = tower => ({ x: tower.x + tower.width / 2, y: tower.y + tower.height / 2 });
const holdsWallEnd = (middle, end) => Math.hypot(middle.x - end.x, middle.y - end.y) <= TOWER_HOLD + 0.5;
const wallEnds = part => [-1, 1].map(side => ({ x: part.cx + side * part.ux * part.length / 2, y: part.cy + side * part.uy * part.length / 2 }));

// Where an end of a new wall goes: right where it was put, or onto the end of an own wall that is near,
// so that corners close without a gap. Pointing at a wall itself means its nearest end.
// An own tower under the pointer comes first: the wall grows out of it, whatever its direction.
function snapWallPoint(x, y, owner = getLocalPlayerId()) {
    let best = null, nearest = Infinity;
    for (const tower of getBuildingsForPlayer(owner)) {
        if (!isWallTower(tower)) continue;
        const middle = towerMiddle(tower), away = Math.hypot(middle.x - x, middle.y - y);
        if (away <= TOWER_REACH && away < nearest) { nearest = away; best = { ...middle, tower }; }
    }
    // Nearer to the end of a wall than to the tower's own stones: that end is meant.
    nearest = best ? Math.max(0, nearest - 42) : Infinity;
    for (const { wallFootprint: part, health } of getBuildingsForPlayer(owner)) {
        if (!part || health <= 0 || Math.hypot(part.cx - x, part.cy - y) > part.length / 2 + WALL_REACH) continue;
        const on = distanceSquaredToGroundPart(x, y, part) < 12 ** 2;
        for (const end of wallEnds(part)) {
            const away = Math.hypot(end.x - x, end.y - y);
            if (away < nearest && (on || away <= WALL_REACH)) { nearest = away; best = end; }
        }
    }
    return best || { x: Math.round(x), y: Math.round(y) };
}

function wallPlacementPlan(start, end, owner) {
    const invalid = (reason, sections = []) => ({ reason, sections });
    const world = GAME_CONFIG.world;
    if (![start.x, start.y, end.x, end.y].every(Number.isFinite) ||
        [start, end].some(point => point.x < 0 || point.x > world.width || point.y < 0 || point.y > world.height)) {
        return invalid('Choose two points on the battlefield.');
    }
    const a = snapWallPoint(start.x, start.y, owner);
    const b = snapWallPoint(end.x, end.y, owner);
    const dx = b.x - a.x, dy = b.y - a.y;
    const reach = Math.hypot(dx, dy), ux = dx / reach, uy = dy / reach;
    const from = a.tower ? TOWER_HOLD : 0, distance = reach - from - (b.tower ? TOWER_HOLD : 0);
    // Between two towers even a short piece closes the gap.
    if (!(distance >= (a.tower && b.tower ? WALL_SHORTEST / 2 : WALL_SHORTEST))) return invalid('Choose a point further away to end the wall.');
    // All of one length, and long enough for a large gate unless the whole run is shorter than that.
    const count = Math.max(1, Math.floor(distance / (WALL_SPACING - 4)));
    const length = distance / count;
    const sections = Array.from({ length: Math.min(count, WALL_LIMIT) }, (_, index) => ({
        towers: [index === 0 && a.tower, index === count - 1 && b.tower].filter(Boolean),
        footprint: wallBox(a.x + ux * (from + length * (index + 0.5)), a.y + uy * (from + length * (index + 0.5)), length, WALL_DEPTH, ux, uy)
    }));

    const buildings = getAllBuildings();
    const units = getAllUnits().filter(isUnitOnBattlefield);
    const obstacles = gameState.worldObjects.filter(object =>
        ['resource', 'obstacle', 'no-go', 'noZone', 'bridge'].includes(object.type) &&
        (object.type !== 'resource' || object.amount > 0) &&
        object.x < Math.max(a.x, b.x) + WALL_DEPTH && object.x + object.width > Math.min(a.x, b.x) - WALL_DEPTH &&
        object.y < Math.max(a.y, b.y) + WALL_DEPTH && object.y + object.height > Math.min(a.y, b.y) - WALL_DEPTH);
    const terrain = typeof Terrain !== 'undefined' && Terrain.active() ? Terrain : null;
    const steps = Math.ceil(length / 16);
    const builder = { type: 'villager', player: owner };
    // Why this section cannot stand, if it cannot
    const refusal = section => {
        const part = section.footprint;
        for (let i = 0; i <= steps; i++) {
            const along = length * (i / steps - 0.5);
            for (const side of [-WALL_DEPTH / 2, 0, WALL_DEPTH / 2]) {
                const x = part.cx + ux * along - uy * side;
                const y = part.cy + uy * along + ux * side;
                if (typeof Goals !== 'undefined' && Goals.covers({ x, y })) return 'No walls on the Moot Hill.';
                if (edgeDistance(x, y) <= 0) {
                    return 'Keep the whole wall inside the battlefield.';
                }
                if (typeof FogOfWar !== 'undefined' && FogOfWar.getOwnerState(owner, x, y) < 2) {
                    return 'Move a unit into view of the entire wall run.';
                }
                if (isPointInWater(x, y)) return 'Walls require dry ground.';
                if (terrain?.sheerWithin(x, y, 4)) return 'The cliff is too steep for a wall.';
            }
        }
        if (terrain) {
            const { grade, dip, bulge } = wallGround(part);
            if (Math.abs(grade) > WALL_GRADE || dip > WALL_DIP || bulge > WALL_BULGE) return 'The cliff is too steep for a wall.';
        }
        if (wallTouchesWaterTile(part)) return 'Walls require dry ground.';
        if (obstacles.some(object => wallFootprintsOverlap(part, object))) return 'An obstacle is in the way.';
        for (const building of buildings) {
            const joint = building.wallFootprint ? wallJoint(section, building, owner) : null;
            if (joint === 'sharp') return 'That corner is too sharp.';
            if (joint || section.towers.includes(building)) continue;
            const occupied = building.wallFootprint ? [building.wallFootprint] : getBuildingGroundParts(building) || [building];
            if (occupied.some(other => wallFootprintsOverlap(part, other))) return 'A building is in the way.';
        }
        if (units.some(unit => distanceSquaredToGroundPart(unit.x, unit.y, part) <= getTerrainClearanceRadius(unit) ** 2)) {
            return 'Move units clear of the wall first.';
        }
        if (terrain && !wallWorkSpots(part, builder).flat().some(spot => validateTerrainMovement(builder, spot.x, spot.y))) {
            return 'Builders cannot stand here.';
        }
        return null;
    };
    // The wall runs as far as it can: whatever is in the way ends it there.
    let blocked = [], stopped = count > WALL_LIMIT ? `A run has up to ${WALL_LIMIT} sections.` : null;
    for (const [index, section] of sections.entries()) {
        const reason = refusal(section);
        if (!reason) continue;
        if (index === 0) return invalid(reason, sections);
        stopped = reason;
        blocked = sections.splice(index);
        break;
    }
    const cost = Object.fromEntries(Object.entries(GAME_CONFIG.buildings.cityWall.cost)
        .map(([resource, amount]) => [resource, amount * Math.max(sections.length, Math.round(sections.length * length / WALL_SPACING))]));
    if (!canAfford(cost, owner)) return invalid('Gather more wood and stone for this wall.', sections);
    return { sections, cost, blocked, stopped };
}

function wallTouchesWaterTile(part) {
    if (!tilemap?.isLoaded) return false;
    const size = tilemap.tileSize;
    const right = Math.ceil((part.x + part.width) / size);
    const bottom = Math.ceil((part.y + part.height) / size);
    for (let row = Math.floor(part.y / size); row < bottom; row++) {
        for (let col = Math.floor(part.x / size); col < right; col++) {
            if (tilemap.getTile(col, row) === TILE_TYPES.WATER &&
                wallFootprintsOverlap(part, { x: col * size, y: row * size, width: size, height: size })) return true;
        }
    }
    return false;
}

// Do two sections share an end? They overlap a little there, so a ring of walls has no gaps at its corners.
// Two that grow out of one tower are joined by it.
function wallJoint({ footprint: a, towers }, building, owner) {
    if (building.player !== owner) return null;
    const { wallFootprint: b } = building;
    for (const end of wallEnds(a)) for (const other of wallEnds(b)) {
        if (Math.hypot(end.x - other.x, end.y - other.y) >= 0.01) continue;
        const cosine = ((a.cx - end.x) * (b.cx - end.x) + (a.cy - end.y) * (b.cy - end.y)) / (a.length * b.length / 4);
        return cosine > WALL_SHARPEST ? 'sharp' : 'joined';
    }
    for (const middle of towers.map(towerMiddle)) {
        if (!wallEnds(b).some(end => holdsWallEnd(middle, end))) continue;
        const ax = a.cx - middle.x, ay = a.cy - middle.y, bx = b.cx - middle.x, by = b.cy - middle.y;
        return (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by)) > WALL_SHARPEST ? 'sharp' : 'joined';
    }
    return null;
}

// Where a new tower goes: onto the end of an own wall that is near, or onto the joint of two sections.
function snapTower(x, y, owner = getLocalPlayerId()) {
    const walls = getBuildingsForPlayer(owner).filter(({ wallFootprint: part, health }) => part && health > 0 && Math.hypot(part.cx - x, part.cy - y) < part.length / 2 + TOWER_HOLD + TOWER_REACH);
    const ends = walls.flatMap(({ wallFootprint: part }) => wallEnds(part).map(end => ({ ...end, part })));
    let best = null, nearest = TOWER_REACH;
    for (const end of ends) {
        const joined = ends.some(other => other !== end && Math.hypot(other.x - end.x, other.y - end.y) < 0.5), out = joined ? 0 : TOWER_HOLD * 2 / end.part.length;
        const spot = { x: end.x + (end.x - end.part.cx) * out, y: end.y + (end.y - end.part.cy) * out }, away = Math.hypot(spot.x - x, spot.y - y);
        if (away < nearest) { nearest = away; best = spot; }
    }
    return best || { x, y };
}
// May a tower of `owner` with its middle here stand over this wall? At an end of an own one, if no gate is blocked.
function towerMayHold(wall, part, middle, owner) {
    if (wall.player !== owner || !wallEnds(wall.wallFootprint).some(end => holdsWallEnd(middle, end))) return false;
    const opening = getWallOpening(wall), { cx, cy, depth, ux, uy } = wall.wallFootprint;
    return !opening || !wallFootprintsOverlap(part, wallBox(cx, cy, opening, depth, ux, uy));
}
const towerHasWall = tower => getBuildingsForPlayer(tower.player).some(({ wallFootprint: part, health }) => part && health > 0 && wallEnds(part).some(end => holdsWallEnd(towerMiddle(tower), end)));

function placeWallRun(start, end, workerIds, owner = getLocalPlayerId()) {
    if (!hasFortifications() || gameState.gameOver) return false;
    const workers = getBuilderUnitsFromIds([...new Set(workerIds)].slice(0, getConstructionSettings().maxWorkers), owner)
        .filter(isUnitOnBattlefield);
    if (workers.length < getConstructionSettings().minWorkers) return false;
    const plan = wallPlacementPlan(start, end, owner);
    if (plan.reason) {
        if (owner === getLocalPlayerId()) showNotification(plan.reason);
        return false;
    }

    const type = 'cityWall';
    const maxHealth = getEffectiveBuildingMaxHealth(type, owner);
    const buildTime = getBuildingBuildTimeMs(type);
    const runId = generateId();
    const sections = plan.sections.map(({ footprint }, wallRunIndex) => ({
        id: generateId(), type, player: owner, faction: owner, factionName: getFactionName(owner),
        factionColor: getFactionColor(owner), x: footprint.x, y: footprint.y, width: footprint.width, height: footprint.height,
        wallFootprint: footprint, wallRunId: runId, wallRunIndex, health: Math.ceil(maxHealth * 0.08),
        maxHealth, gateLocked: false, underConstruction: true,
        construction: { totalTime: buildTime, timeRemaining: buildTime, workerIds: [] }
    }));
    deductResources(plan.cost, owner);
    getBuildingContainerForPlayer(owner).push(...sections);
    markPathfindingDirty(sections);
    assignWorkersToConstruction(sections[0], workers);
    if (owner === getLocalPlayerId()) showNotification(`${sections.length} wall section(s) queued.`);
    return true;
}

function continueWallRun(building, workers) {
    if (!building.wallRunId || !workers.length) return;
    const waiting = getBuildingsForPlayer(building.player)
        .filter(section => section.wallRunId === building.wallRunId && section.wallRunIndex > building.wallRunIndex &&
            section.underConstruction && section.health > 0);
    // Leave out a section nobody can get to, and go on with the rest.
    const next = waiting.find(section => findWallWorkSpot(section, workers[0], [])) || waiting[0];
    if (next) assignWorkersToConstruction(next, workers);
}

function findWallWorkSpot(building, unit, reservedSpots) {
    const away = spot => (spot.x - unit.x) ** 2 + (spot.y - unit.y) ** 2;
    const candidates = wallWorkSpots(building.wallFootprint, unit).flatMap(ring => ring.sort((a, b) => away(a) - away(b)));
    return candidates.find(spot => {
        if (!isConstructionWorkSpotOpen(spot.x, spot.y, unit, reservedSpots) ||
            !isConstructionWorkSpotPathable(spot.x, spot.y, unit)) return false;
        const path = findPath(unit.x, unit.y, spot.x, spot.y, unit);
        const end = path?.at(-1);
        return end && Math.hypot(end.x - spot.x, end.y - spot.y) <= getConstructionSettings().workRange;
    });
}

// A gate on ground too steep to walk would let nobody through.
function gateIsBarred({ cx, cy, ux, uy }) {
    return typeof Terrain !== 'undefined' && Terrain.active() &&
        [-48, -24, 0, 24, 48].some(way => Terrain.cliffWithin(cx - uy * way, cy + ux * way, 16));
}

function configureWallGate(building, owner, { upgrade, locked } = {}) {
    if (!hasFortifications() || gameState.gameOver || !building?.wallFootprint ||
        building.player !== owner || building.underConstruction || building.health <= 0 ||
        findBuildingById(building.id) !== building) return false;
    if (upgrade !== undefined) {
        if (!Object.hasOwn(WALL_GATE_COSTS, upgrade) ||
            !(building.type === 'cityWall' || (building.type === 'smallGate' && upgrade === 'largeGate'))) return false;
        if (building.wallFootprint.length < getWallOpening({ type: upgrade }) + 34) {
            if (owner === getLocalPlayerId()) showNotification('This piece of wall is too short for that gate.');
            return false;
        }
        if (gateIsBarred(building.wallFootprint)) {
            if (owner === getLocalPlayerId()) showNotification('The ground is too steep for a gate here.');
            return false;
        }
        const { cx, cy, depth, ux, uy } = building.wallFootprint, passage = wallBox(cx, cy, getWallOpening({ type: upgrade }), depth, ux, uy);
        if (getBuildingsForPlayer(owner).some(tower => isWallTower(tower) && (getBuildingGroundParts(tower) || [tower]).some(part => wallFootprintsOverlap(part, passage)))) {
            if (owner === getLocalPlayerId()) showNotification('A tower stands too close for that gate.');
            return false;
        }
        const cost = WALL_GATE_COSTS[upgrade];
        if (!canAfford(cost, owner)) {
            if (owner === getLocalPlayerId()) showNotification('Gather more wood and stone for this gate.');
            return false;
        }
        // A newly fitted gate keeps its section's original damage and locked state.
        deductResources(cost, owner);
        building.type = upgrade;
    } else {
        if (!getWallOpening(building) || typeof locked !== 'boolean' || building.gateLocked === locked) return false;
        if (locked && getAllUnits().some(unit => isUnitOnBattlefield(unit) &&
            distanceSquaredToGroundPart(unit.x, unit.y, building.wallFootprint) <= getTerrainClearanceRadius(unit) ** 2)) {
            if (owner === getLocalPlayerId()) showNotification('Clear the passage before locking the gate.');
            return false;
        }
        building.gateLocked = locked;
    }
    markPathfindingDirty(building);
    if (gameState.selectedBuilding === building) {
        showBuildingActions(building);
        updateSelectionInfo();
    }
    return true;
}

function showWallActions(building, container) {
    if (!isLocalPlayerEntity(building)) return;
    const addOrder = (name, line, picture, note, options) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'command-tile order';
        tile.innerHTML = `<span class="tile-scene">${picture}</span><span class="command-name">${name}</span><span class="command-cost">${line}</span>`;
        tile.addEventListener('click', () => {
            if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'WALL_GATE', buildingId: building.id, ...options });
            else configureWallGate(building, getLocalPlayerId(), options);
        });
        attachGameTooltip(tile, () => tooltipHTML({ name, note }));
        container.append(tile);
    };
    const addGate = (name, upgrade, note) => {
        const picture = getModelPortraitSrc('building', upgrade);
        addOrder(name, costMarkup(WALL_GATE_COSTS[upgrade]), picture ? `<img src="${picture}" alt="">` : '<i class="goods tower"></i>', note, { upgrade });
    };
    if (building.type === 'cityWall') addGate('Small gate', 'smallGate', 'Lets your workers and foot soldiers through.');
    if (building.type !== 'largeGate') addGate('Large gate', 'largeGate', 'Lets all your land units through, riders and engines too.');
    if (getWallOpening(building)) {
        const locked = building.gateLocked;
        addOrder(locked ? 'Unlock gate' : 'Lock gate', locked ? 'Nobody can pass now' : building.type === 'smallGate' ? 'Open to people on foot' : 'Open to all your units',
            '<i class="goods shield"></i>', locked ? 'Opens the gate for your own people again.' : 'Shuts the gate for everyone, your own people too.', { locked: !locked });
    }
    layOutOrders(container);
}

function updateWallPreviewHint(message) {
    const hint = document.getElementById('wall-placement-hint');
    if (!hint) return;
    hint.hidden = !message;
    hint.textContent = message || '';
}

function updateWallPreview(x, y, force = false) {
    const end = snapWallPoint(x, y);
    const previous = gameState.wallPreview;
    if (!force && previous?.end.x === end.x && previous.end.y === end.y) return previous;
    const start = gameState.wallStart;
    const plan = start ? wallPlacementPlan(start, end, getLocalPlayerId()) : { sections: [] };
    gameState.wallPreview = { ...plan, end };
    if (start) {
        updateWallPreviewHint(plan.reason ||
            `${plan.sections.length} section(s) · ${plan.cost.wood} wood · ${plan.cost.stone} stone. Click to build.${plan.stopped ? ` The wall ends here: ${plan.stopped}` : ''}`);
    }
    return gameState.wallPreview;
}

function clearWallPlacement(canvas) {
    gameState.wallStart = null;
    gameState.wallPreview = null;
    gameState.placingBuilding = null;
    gameState.placingWorkerIds = [];
    canvas.classList.remove('placing-building', 'invalid-placement');
    updateWallPreviewHint('');
    if (typeof syncPlacingTiles === 'function') syncPlacingTiles();
}

function handleWallPlacementClick(x, y, canvas) {
    if (!gameState.wallStart) {
        gameState.wallStart = snapWallPoint(x, y);
        gameState.wallPreview = { sections: [], end: gameState.wallStart };
        updateWallPreviewHint('Click the end of the wall. Esc cancels.');
        return;
    }
    const plan = updateWallPreview(x, y, true);
    if (plan.reason) return;
    const start = gameState.wallStart;
    const workers = gameState.placingWorkerIds;
    if (Multiplayer.isClient) {
        Multiplayer.sendCommand({ action: 'BUILD_WALL', startX: start.x, startY: start.y,
            x: plan.end.x, y: plan.end.y, workerIds: workers });
    } else if (!placeWallRun(start, plan.end, workers)) {
        showNotification('Select an available worker and try again.');
        clearWallPlacement(canvas);
        return;
    }
    if (typeof SFX !== 'undefined') SFX.speak('build',getBuilderUnitsFromIds(workers,getLocalPlayerId()));
    clearWallPlacement(canvas);
}
