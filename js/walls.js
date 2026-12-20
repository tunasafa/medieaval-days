const WALL_SPACING = 160;
const WALL_DEPTH = 40;
const WALL_LIMIT = 20;
const WALL_DIRECTIONS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const WALL_GATE_COSTS = { smallGate: { wood: 30, stone: 8 }, largeGate: { wood: 45, stone: 18 } };
const wallPartsCache = new WeakMap();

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
    if (!config || config.vessel || gate.gateLocked || getFactionId(unit) !== gate.player) return false;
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

function snapWallPoint(x, y) {
    return { x: Math.round(x / WALL_SPACING) * WALL_SPACING, y: Math.round(y / WALL_SPACING) * WALL_SPACING };
}

function wallPlacementPlan(start, end, owner) {
    const invalid = (reason, sections = []) => ({ reason, sections });
    const world = GAME_CONFIG.world;
    if (![start.x, start.y, end.x, end.y].every(Number.isFinite) ||
        [start, end].some(point => point.x < 0 || point.x > world.width || point.y < 0 || point.y > world.height)) {
        return invalid('Choose two points on the battlefield.');
    }
    const a = snapWallPoint(start.x, start.y);
    const b = snapWallPoint(end.x, end.y);
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx === 0 && dy === 0) return invalid('Choose a different point to end the wall.');
    const heading = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
    const [sx, sy] = WALL_DIRECTIONS[heading];
    const magnitude = Math.hypot(sx, sy);
    const ux = sx / magnitude, uy = sy / magnitude;
    const length = WALL_SPACING * magnitude;
    const count = Math.max(1, Math.round((dx * ux + dy * uy) / length));
    const sections = Array.from({ length: Math.min(count, WALL_LIMIT) }, (_, index) => {
        const x = a.x + sx * WALL_SPACING * index;
        const y = a.y + sy * WALL_SPACING * index;
        return { footprint: wallBox(x + sx * WALL_SPACING / 2, y + sy * WALL_SPACING / 2, length, WALL_DEPTH, ux, uy) };
    });
    if (count > WALL_LIMIT) return invalid(`Build up to ${WALL_LIMIT} sections per run.`, sections);

    const buildings = getAllBuildings();
    const units = getAllUnits().filter(isUnitOnBattlefield);
    const obstacles = gameState.worldObjects.filter(object =>
        ['resource', 'obstacle', 'no-go', 'noZone', 'bridge'].includes(object.type) &&
        (object.type !== 'resource' || object.amount > 0));
    const terrain = typeof Terrain !== 'undefined' && Terrain.active() ? Terrain : null;
    const steps = Math.ceil(length / 16);
    for (const section of sections) {
        const part = section.footprint;
        const fail = reason => invalid(reason, sections);
        for (let i = 0; i <= steps; i++) {
            const along = length * (i / steps - 0.5);
            for (const side of [-WALL_DEPTH / 2, 0, WALL_DEPTH / 2]) {
                const x = part.cx + ux * along - uy * side;
                const y = part.cy + uy * along + ux * side;
                if (edgeDistance(x, y) <= 0) {
                    return fail('Keep the whole wall inside the battlefield.');
                }
                if (typeof FogOfWar !== 'undefined' && FogOfWar.getOwnerState(owner, x, y) < 2) {
                    return fail('Move a unit into view of the entire wall run.');
                }
                if (isPointInWater(x, y)) return fail('Walls require dry ground.');
                if (terrain?.cliffWithin(x, y, 4)) return fail('The slope is too steep for a wall.');
            }
        }
        if (wallTouchesWaterTile(part)) return fail('Walls require dry ground.');
        if (obstacles.some(object => wallFootprintsOverlap(part, object))) return fail('An obstacle is in the way.');
        for (const building of buildings) {
            if (building.wallFootprint && mayJoinWall(section, building, owner)) continue;
            const occupied = building.wallFootprint ? [building.wallFootprint] : getBuildingGroundParts(building) || [building];
            if (occupied.some(other => wallFootprintsOverlap(part, other))) return fail('A building is in the way.');
        }
        if (units.some(unit => distanceSquaredToGroundPart(unit.x, unit.y, part) <= getTerrainClearanceRadius(unit) ** 2)) {
            return fail('Move units clear of the wall first.');
        }
    }
    const cost = Object.fromEntries(Object.entries(GAME_CONFIG.buildings.cityWall.cost)
        .map(([resource, amount]) => [resource, amount * sections.length]));
    if (!canAfford(cost, owner)) return invalid('Gather more wood and stone for this wall.', sections);
    return { sections, cost };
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

function mayJoinWall(section, building, owner) {
    if (building.player !== owner) return false;
    const { footprint: a } = section;
    const { wallFootprint: b } = building;
    const endpoints = part => [-1, 1].map(side =>
        [part.cx + side * part.ux * part.length / 2, part.cy + side * part.uy * part.length / 2]);
    // Collinear pieces touch at the same endpoint. Angled joints overlap
    // slightly so an enclosed perimeter has no gaps at the corners.
    if (Math.hypot(a.cx - b.cx, a.cy - b.cy) < 1) return false;
    return endpoints(a).some(([x, y]) =>
        endpoints(b).some(([bx, by]) => Math.hypot(x - bx, y - by) < 0.01));
}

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
    const next = getBuildingsForPlayer(building.player)
        .find(section => section.wallRunId === building.wallRunId && section.wallRunIndex > building.wallRunIndex &&
            section.underConstruction && section.health > 0);
    if (next) assignWorkersToConstruction(next, workers);
}

function findWallWorkSpot(building, unit, reservedSpots) {
    const { cx, cy, ux, uy, length, depth } = building.wallFootprint;
    const distance = depth / 2 + getTerrainClearanceRadius(unit) + 12;
    const candidates = [-1, 1].flatMap(side => [-0.32, -0.16, 0, 0.16, 0.32].map(fraction => ({
        x: cx + ux * length * fraction - uy * distance * side,
        y: cy + uy * length * fraction + ux * distance * side
    })));
    candidates.sort((a, b) => (a.x - unit.x) ** 2 + (a.y - unit.y) ** 2 - (b.x - unit.x) ** 2 - (b.y - unit.y) ** 2);
    return candidates.find(spot => {
        if (!isConstructionWorkSpotOpen(spot.x, spot.y, unit, reservedSpots) ||
            !isConstructionWorkSpotPathable(spot.x, spot.y, unit)) return false;
        const path = findPath(unit.x, unit.y, spot.x, spot.y, unit);
        const end = path?.at(-1);
        return end && Math.hypot(end.x - spot.x, end.y - spot.y) <= getConstructionSettings().workRange;
    });
}

function configureWallGate(building, owner, { upgrade, locked } = {}) {
    if (!hasFortifications() || gameState.gameOver || !building?.wallFootprint ||
        building.player !== owner || building.underConstruction || building.health <= 0 ||
        findBuildingById(building.id) !== building) return false;
    if (upgrade !== undefined) {
        if (!Object.hasOwn(WALL_GATE_COSTS, upgrade) ||
            !(building.type === 'cityWall' || (building.type === 'smallGate' && upgrade === 'largeGate'))) return false;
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
            `${plan.sections.length} section(s) · ${plan.cost.wood} wood · ${plan.cost.stone} stone. Click to build.`);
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
        showNotification('Select an available villager and try again.');
        clearWallPlacement(canvas);
        return;
    }
    if (typeof SFX !== 'undefined') SFX.speak('build',getBuilderUnitsFromIds(workers,getLocalPlayerId()));
    clearWallPlacement(canvas);
}
