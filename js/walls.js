const WALL_SPACING = 160;
const WALL_DEPTH = 40;
const WALL_LIMIT = 20;
const WALL_DIRECTIONS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const WALL_GATE_COSTS = { smallGate: { wood: 30, stone: 8 }, largeGate: { wood: 45, stone: 18 } };
const wallPartsCache = new WeakMap();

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
        return { footprint: wallBox(x + sx * WALL_SPACING / 2, y + sy * WALL_SPACING / 2, length, WALL_DEPTH, ux, uy),
            startX: x, startY: y, heading };
    });
    if (count > WALL_LIMIT) return invalid(`Build up to ${WALL_LIMIT} sections per run.`, sections);

    const buildings = getAllBuildings();
    const units = getAllUnits().filter(isUnitOnBattlefield);
    const obstacles = gameState.worldObjects.filter(object =>
        ['resource', 'obstacle', 'no-go', 'noZone', 'bridge'].includes(object.type) &&
        (object.type !== 'resource' || object.amount > 0));
    const elevation = typeof RiverValley !== 'undefined' && RiverValley.active() ? RiverValley.elevation : () => 0;
    const level = elevation(a.x, a.y);
    const steps = Math.ceil(length / 16);
    for (const section of sections) {
        const part = section.footprint;
        const fail = reason => invalid(reason, sections);
        for (let i = 0; i <= steps; i++) {
            const along = length * (i / steps - 0.5);
            for (const side of [-WALL_DEPTH / 2, 0, WALL_DEPTH / 2]) {
                const x = part.cx + ux * along - uy * side;
                const y = part.cy + uy * along + ux * side;
                if (Math.hypot(x - world.width / 2, y - world.height / 2) > world.radius ||
                    x < 0 || y < 0 || x >= world.width || y >= world.height) {
                    return fail('Keep the whole wall inside the battlefield.');
                }
                if (typeof FogOfWar !== 'undefined' && FogOfWar.getOwnerState(owner, x, y) < 2) {
                    return fail('Move a unit into view of the entire wall run.');
                }
                if (isPointInWater(x, y)) return fail('Walls require dry ground.');
                if (Math.abs(elevation(x, y) - level) > 4) return fail('Wall sections must stay on the same elevation.');
            }
        }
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
    if (!gameState.civilizations?.[owner] || gameState.gameOver) return false;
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
        maxHealth, underConstruction: true, construction: { totalTime: buildTime, timeRemaining: buildTime, workerIds: [] }
    }));
    deductResources(plan.cost, owner);
    getBuildingContainerForPlayer(owner).push(...sections);
    markPathfindingDirty();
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

function configureWallGate(building, owner, { upgrade, locked } = {}) {
    if (!gameState.civilizations?.[owner] || gameState.gameOver || !building?.wallFootprint ||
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
    markPathfindingDirty();
    if (gameState.selectedBuilding === building) {
        showBuildingActions(building);
        updateSelectionInfo();
    }
    return true;
}

function showWallActions(building, container) {
    if (!isLocalPlayerEntity(building)) return;
    const controls = document.createElement('div');
    controls.className = 'empty-command-state wall-actions';
    const addButton = (label, options) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.addEventListener('click', () => {
            if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'WALL_GATE', buildingId: building.id, ...options });
            else configureWallGate(building, getLocalPlayerId(), options);
        });
        controls.append(button);
    };
    if (building.type === 'cityWall') addButton('Small Gate · 30W, 8S', { upgrade: 'smallGate' });
    if (building.type !== 'largeGate') addButton('Large Gate · 45W, 18S', { upgrade: 'largeGate' });
    if (getWallOpening(building)) {
        const status = document.createElement('div');
        status.textContent = building.gateLocked ? 'Locked to all units' :
            building.type === 'smallGate' ? 'Open to friendly infantry and workers' : 'Open to all friendly land units';
        controls.prepend(status);
        addButton(building.gateLocked ? 'Unlock gate' : 'Lock gate', { locked: !building.gateLocked });
    }
    container.append(controls);
}
