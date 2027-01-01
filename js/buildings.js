function createInitialBuildings() {
    const tcCfg = getBuildingConfig('town-center');
    const configuredEnemyCount = GAME_CONFIG.world.enemyCount ??
        gameState.ui?.selectedEnemyCount ??
        ((GAME_CONFIG.world.numPlayers || 3) - 1);
    const parsedEnemyCount = Number(configuredEnemyCount);
    const enemyCount = Math.max(1, Math.min(4, Number.isFinite(parsedEnemyCount) ? parsedEnemyCount : 2));
    const numPlayers = enemyCount + 1;
    GAME_CONFIG.world.enemyCount = enemyCount;
    GAME_CONFIG.world.numPlayers = numPlayers;
    const sites = townSites(numPlayers);
    const enemyFactions = GAME_CONFIG.enemyFactions || [];

    for (let i = 0; i < numPlayers; i++) {
        const enemyFaction = enemyFactions[(i - 1) % Math.max(1, enemyFactions.length)];
        // In multiplayer, slot 1 is a human player ('player2') instead of AI
        const isPlayer2Slot = i === 1 && typeof Multiplayer !== 'undefined' && Multiplayer.isMultiplayer;
        const playerType = i === 0 ? 'player'
                         : isPlayer2Slot ? 'player2'
                         : (enemyFaction?.id || `enemy-${i}`);
        const spawnX = sites[i].x - (tcCfg.width / 2);
        const spawnY = sites[i].y - (tcCfg.height / 2);

        const tcMaxHealth = typeof getEffectiveBuildingMaxHealth === 'function'
            ? getEffectiveBuildingMaxHealth('town-center', playerType)
            : tcCfg.maxHealth;

        const building = {
            id: generateId(),
            type: 'town-center',
            player: playerType,
            faction: playerType,
            factionName: getFactionName(playerType),
            factionColor: getFactionColor(playerType),
            x: spawnX,
            y: spawnY,
            health: tcMaxHealth,
            maxHealth: tcMaxHealth,
            width: tcCfg.width,
            height: tcCfg.height,
            rallyPoint: null
        };

        if (playerType === 'player') {
            gameState.buildings.push(building);
        } else {
            gameState.enemyBuildings.push(building);
        }
    }
}

function getConstructionSettings() {
    return {
        minWorkers: GAME_CONFIG.construction?.minWorkers || 1,
        maxWorkers: GAME_CONFIG.construction?.maxWorkers || 4,
        workRange: GAME_CONFIG.construction?.workRange || 30
    };
}

function getSelectedBuilderUnits(owner = getLocalPlayerId()) {
    return gameState.selectedUnits.filter(unit =>
        unit &&
        unit.player === owner &&
        unit.type === 'villager' &&
        unit.health > 0 &&
        unit.state !== 'embarked'
    );
}

function getBuilderUnitsFromIds(ids = [], owner = null) {
    return ids
        .map(id => (typeof findUnitById === 'function'
            ? findUnitById(id)
            : [...gameState.units, ...gameState.enemyUnits].find(unit => unit.id === id)))
        .filter(unit =>
            unit &&
            (!owner || unit.player === owner) &&
            unit.type === 'villager' &&
            unit.health > 0 &&
            unit.state !== 'embarked'
        );
}

function getBuildingBuildTimeMs(type) {
    const cfg = getBuildingConfig(type);
    return Math.max(1000, (cfg?.buildTime || 30) * 1000);
}

function getConstructionProgressPct(building) {
    if (!building?.underConstruction || !building.construction?.totalTime) return 100;
    const remaining = building.construction.timeRemaining || 0;
    return Math.max(0, Math.min(100, (1 - (remaining / building.construction.totalTime)) * 100));
}

// A finished building that has taken damage and still stands can be mended by villagers.
function canRepairBuilding(building) {
    return !!building && !building.underConstruction && building.health > 0 && building.health < (building.maxHealth || 0);
}

// The villagers on a site: building it, or mending it once it is up.
function getConstructionWorkers(building) {
    const crew = building?.construction || building?.repair;
    if (!crew) return [];
    return getBuilderUnitsFromIds(crew.workerIds || [], building.player)
        .filter(unit => unit.buildTargetId === building.id);
}

function getConstructionWorkCandidates(building, slotIndex = 0) {
    building = buildingInteractionBounds(building);
    const margin = (typeof EDGE_CLEARANCE !== 'undefined' ? EDGE_CLEARANCE : 20) + 16;
    const insetX = Math.min(28, Math.max(8, building.width * 0.18));
    const insetY = Math.min(28, Math.max(8, building.height * 0.18));
    const x1 = building.x - margin;
    const x2 = building.x + building.width + margin;
    const y1 = building.y - margin;
    const y2 = building.y + building.height + margin;
    const leftInner = building.x + insetX;
    const rightInner = building.x + building.width - insetX;
    const topInner = building.y + insetY;
    const bottomInner = building.y + building.height - insetY;
    const candidates = [
        { x: x1, y: y1 },
        { x: x2, y: y1 },
        { x: x1, y: y2 },
        { x: x2, y: y2 },
        { x: leftInner, y: building.y - margin },
        { x: rightInner, y: building.y - margin },
        { x: leftInner, y: building.y + building.height + margin },
        { x: rightInner, y: building.y + building.height + margin },
        { x: building.x - margin, y: topInner },
        { x: building.x - margin, y: bottomInner },
        { x: building.x + building.width + margin, y: topInner },
        { x: building.x + building.width + margin, y: bottomInner }
    ];

    return candidates.slice(slotIndex).concat(candidates.slice(0, slotIndex));
}

function isConstructionSpotReserved(x, y, reservedSpots = [], radius = 26) {
    const radiusSq = radius * radius;
    return reservedSpots.some(spot => {
        if (!spot) return false;
        const dx = x - spot.x;
        const dy = y - spot.y;
        return dx * dx + dy * dy < radiusSq;
    });
}

function isConstructionWorkSpotOpen(x, y, unit, reservedSpots = []) {
    const dummy = unit || { type: 'villager', player: 'player' };
    return validateTerrainMovement(dummy, x, y) &&
        !isPositionOccupied(x, y, unit || dummy, 12) &&
        !isConstructionSpotReserved(x, y, reservedSpots);
}

function isConstructionWorkSpotPathable(x, y, unit) {
    return typeof isSpawnPathable !== 'function' || isSpawnPathable(x, y, unit || 'villager');
}

function findConstructionWorkSpot(building, unit, slotIndex = 0, reservedSpots = []) {
    const dummy = unit || { type: 'villager', player: 'player' };
    if (building.wallFootprint) {
        const spot = findWallWorkSpot(building, dummy, reservedSpots);
        if (spot) return spot;
    }
    const candidates = getConstructionWorkCandidates(building, slotIndex);
    const nudges = [0, 16, 32, 48, 64, 88, 112];
    const lateralOffsets = [0, -28, 28, -56, 56, -84, 84];
    const centerX = building.x + building.width / 2;
    const centerY = building.y + building.height / 2;

    // Prefer a work side whose grid cell is usable by A*. A legal standing
    // position can still be inside the pathfinding clearance band around a
    // foundation or shoreline; choosing one of those makes the generic failed
    // path recovery walk the worker away from the building.
    const legalFallbacks = [];
    for (const candidate of candidates) {
        const vx = candidate.x - centerX;
        const vy = candidate.y - centerY;
        const mag = Math.hypot(vx, vy) || 1;
        const ux = vx / mag;
        const uy = vy / mag;
        const px = -uy;
        const py = ux;
        for (const nudge of nudges) {
            for (const lateral of lateralOffsets) {
                const x = clamp(candidate.x + ux * nudge + px * lateral, 12, GAME_CONFIG.world.width - 12);
                const y = clamp(candidate.y + uy * nudge + py * lateral, 12, GAME_CONFIG.world.height - 12);
                if (!isConstructionWorkSpotOpen(x, y, unit || dummy, reservedSpots)) continue;
                if (isConstructionWorkSpotPathable(x, y, unit || dummy)) {
                    return { x, y };
                }
                legalFallbacks.push({ x, y });
            }
        }
    }

    // Keep the old legal fallback for tight maps where no pathable work cell
    // exists. This still lets the worker build if it can reach within workRange.
    if (legalFallbacks.length > 0) return legalFallbacks[0];

    const fallback = getDropOffPointOutside(dummy, building, (typeof EDGE_CLEARANCE !== 'undefined' ? EDGE_CLEARANCE : 20) + 24);
    const fallbackOffsets = computeFormationOffsets((GAME_CONFIG.construction?.maxWorkers || 4) * 4, 28);
    for (const offset of fallbackOffsets) {
        const x = clamp(fallback.x + offset.dx, 12, GAME_CONFIG.world.width - 12);
        const y = clamp(fallback.y + offset.dy, 12, GAME_CONFIG.world.height - 12);
        if (isConstructionWorkSpotOpen(x, y, unit || dummy, reservedSpots)) {
            return { x, y };
        }
    }

    return fallback;
}

function clearConstructionMovement(unit) {
    unit.path = null;
    unit.targetX = undefined;
    unit.targetY = undefined;
    unit.requestedTargetX = undefined;
    unit.requestedTargetY = undefined;
    unit.pathfindingFailed = false;
    unit.target = null;
    unit.targetResource = null;
    unit.gatherType = null;
    unit.gatherStartTime = null;
    unit.gatherPath = null;
    unit.returnPath = null;
    unit.attackPath = null;
    unit.embarkTargetId = null;
}

function releaseUnitFromConstruction(unit, nextState = 'idle') {
    if (!unit?.buildTargetId) return;
    const building = typeof findBuildingById === 'function'
        ? findBuildingById(unit.buildTargetId)
        : [...gameState.buildings, ...gameState.enemyBuildings].find(b => b.id === unit.buildTargetId);
    for (const crew of [building?.construction, building?.repair]) {
        if (crew?.workerIds) crew.workerIds = crew.workerIds.filter(id => id !== unit.id);
    }
    unit.buildTargetId = null;
    unit.buildSlotIndex = null;
    unit.buildSpot = null;
    if (unit.state === 'building') {
        unit.state = nextState;
    }
}

// Send villagers to raise a site, or to mend a damaged building.
function assignWorkersToConstruction(building, workers) {
    if (building && !building.underConstruction && canRepairBuilding(building)) building.repair ||= { workerIds: [] };
    const crew = building?.underConstruction ? building.construction : building?.repair;
    if (!crew) return 0;
    const owner = building.player || 'player';
    const settings = getConstructionSettings();
    // A* ends at cell centres, so its final point can be several pixels away
    // from the exact work spot even when the route is valid.
    const effectiveWorkRange = settings.workRange + 8;
    const existingWorkers = getConstructionWorkers(building);
    const existingIds = new Set(existingWorkers.map(worker => worker.id));
    const usedSlots = new Set(existingWorkers
        .map(worker => worker.buildSlotIndex)
        .filter(slot => Number.isInteger(slot))
    );
    const reservedSpots = existingWorkers
        .map(worker => worker.buildSpot)
        .filter(Boolean);
    crew.workerIds = existingWorkers.map(worker => worker.id);
    let added = 0;

    for (const worker of workers) {
        if (!worker || worker.type !== 'villager' || worker.player !== owner || worker.health <= 0) continue;
        if (existingIds.has(worker.id)) continue;
        if (existingIds.size >= settings.maxWorkers) break;
        if (worker.buildTargetId && worker.buildTargetId !== building.id) {
            releaseUnitFromConstruction(worker);
        }

        let slotIndex = 0;
        while (usedSlots.has(slotIndex) && slotIndex < settings.maxWorkers) {
            slotIndex++;
        }
        usedSlots.add(slotIndex);
        const workSpot = findConstructionWorkSpot(building, worker, slotIndex, reservedSpots);
        reservedSpots.push(workSpot);
        existingIds.add(worker.id);
        crew.workerIds.push(worker.id);

        clearConstructionMovement(worker);
        worker.buildTargetId = building.id;
        worker.buildSlotIndex = slotIndex;
        worker.buildSpot = workSpot;

        if (Math.hypot(worker.x - workSpot.x, worker.y - workSpot.y) <= effectiveWorkRange) {
            worker.state = 'building';
            clearConstructionMovement(worker);
        } else if (!setUnitDestination(worker, workSpot.x, workSpot.y)) {
            worker.state = 'idle';
        }
        added++;
    }

    return added;
}

function updateConstructionWorker(building, worker, index) {
    const settings = getConstructionSettings();
    const effectiveWorkRange = settings.workRange + 8;
    const reservedSpots = getConstructionWorkers(building)
        .filter(other => other !== worker)
        .map(other => other.buildSpot)
        .filter(Boolean);
    const workSpot = worker.buildSpot || findConstructionWorkSpot(building, worker, index, reservedSpots);
    worker.buildSpot = workSpot;

    const dist = Math.hypot(worker.x - workSpot.x, worker.y - workSpot.y);
    if (dist <= effectiveWorkRange) {
        if (worker.state !== 'building') {
            clearConstructionMovement(worker);
            worker.state = 'building';
        }
        const cx = building.x + building.width / 2;
        const cy = building.y + building.height / 2;
        const angle = Math.atan2(cy - worker.y, cx - worker.x);
        const dirs = ['east','northeast','north','northwest','west','southwest','south','southeast'];
        const dirIndex = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
        worker._faceDir = dirs[dirIndex];
        worker._lastFaceNatural = worker._faceDir;
        return true;
    }

    // On the way already: js/units.js finds another route by itself if this one is closed.
    if (worker.state !== 'moving' ||
        Math.hypot((worker.requestedTargetX || worker.targetX || workSpot.x) - workSpot.x,
            (worker.requestedTargetY || worker.targetY || workSpot.y) - workSpot.y) > 8) {
        setUnitDestination(worker, workSpot.x, workSpot.y);
    }

    return false;
}

function completeConstruction(building) {
    const cfg = getBuildingConfig(building.type);
    const owner = building.player || 'player';
    const wallWorkers = building.wallFootprint || building.lift ? getConstructionWorkers(building) : [];
    const builders = getAllUnits().filter(unit => unit.buildTargetId === building.id);
    building.underConstruction = false;
    if (!building.wallFootprint) building.health = building.maxHealth || cfg.maxHealth;
    building.construction = null;

    if (building.type === 'house' && cfg.population) {
        addPopulationCapForPlayer(owner, cfg.population);
    }

    getAllUnits().forEach(unit => {
        if (unit.buildTargetId !== building.id) return;
        clearConstructionMovement(unit);
        unit.buildTargetId = null;
        unit.buildSlotIndex = null;
        unit.buildSpot = null;
        unit.state = 'idle';
    });

    if (!building.wallFootprint && typeof markPathfindingDirty === 'function') markPathfindingDirty(building);
    // A finished wall section is only a step in the run: the builders speak at the end.
    if (typeof SFX !== 'undefined') SFX.buildingDone(owner, building.wallFootprint || building.lift ? [] : builders);
    if (building.type === 'farm') Farms.assign(building, builders);        // whoever dug it works it
    if (building.wallFootprint) continueWallRun(building, wallWorkers);
    else if (building.lift) Lifts.stationDone(building, wallWorkers);
    else if (owner === getLocalPlayerId()) showNotification(`${buildingName(building.type, owner)} constructed!`);
    if (gameState.selectedBuilding === building) {
        showBuildingActions(building);
        updateSelectionInfo();
    }
}

function updateConstructionSites(deltaTime) {
    for (const building of getAllBuildings()) {
        if (!building.underConstruction || !building.construction) continue;

        const workers = getConstructionWorkers(building);
        building.construction.workerIds = workers.map(worker => worker.id);

        let activeWorkers = 0;
        workers.forEach((worker, index) => {
            if (updateConstructionWorker(building, worker, index)) {
                activeWorkers++;
            }
        });

        if (activeWorkers > 0) {
            const previousProgress = getConstructionProgressPct(building) / 100;
            building.construction.timeRemaining -= deltaTime * activeWorkers * getBuildMultiplier(building.player);
            const progress = getConstructionProgressPct(building) / 100;
            const progressHealth = fraction => Math.ceil((building.maxHealth || 1) * Math.max(0.08, fraction));
            if (building.wallFootprint) building.health += progressHealth(progress) - progressHealth(previousProgress);
            else building.health = progressHealth(progress);
        }

        if (building.construction.timeRemaining <= 0) {
            completeConstruction(building);
        }
    }
}

// Mending: one villager restores a building in about the time it took to build, more go faster,
// each one a little less. It costs half the building's price for the whole of its health, paid as
// the work goes; when the stores run dry the work stops until they fill again. Once the building
// is whole, or gone, the villagers stand down.
function updateRepairs(deltaTime) {
    for (const building of getAllBuildings()) {
        if (!building.repair) continue;
        const workers = getConstructionWorkers(building);
        if (!canRepairBuilding(building) || !workers.length) { finishRepair(building); continue; }
        building.repair.workerIds = workers.map(worker => worker.id);
        let active = 0;
        workers.forEach((worker, index) => { if (updateConstructionWorker(building, worker, index)) active++; });
        if (!active) continue;
        const maxHealth = building.maxHealth, crew = 1 + (active - 1) * 0.5;
        const buildMs = getBuildingBuildTimeMs(building.wallFootprint && !getBuildingConfig(building.type)?.buildTime ? 'cityWall' : building.type);
        const health = Math.min(maxHealth - building.health, maxHealth / buildMs * deltaTime * crew * getBuildMultiplier(building.player));
        const price = repairPrice(building, health);
        if (price && !canAfford(price, building.player)) {
            if (!building.repair.short && building.player === getLocalPlayerId()) showNotification(`Not enough resources to repair the ${buildingName(building.type, building.player)}.`);
            building.repair.short = true;
            continue;
        }
        building.repair.short = false;
        if (price) deductResources(price, building.player);
        building.health = Math.min(maxHealth, building.health + health);
        if (building.health >= maxHealth) finishRepair(building);
    }
}

// What mending `health` points costs: half the building's price, in proportion. Only players keep
// stores; the computer's peoples pay nothing.
function repairPrice(building, health) {
    if (typeof isHumanFaction === 'function' && !isHumanFaction(building.player)) return null;
    const cost = getBuildingConfig(building.type)?.cost || (building.wallFootprint ? getBuildingConfig('cityWall')?.cost : null);
    if (!cost) return null;
    const share = health / (building.maxHealth || 1) * 0.5 * SITES[Crafts.levelOf('building', building)].mending, price = {};
    for (const [resource, amount] of Object.entries(cost)) if (amount > 0) price[resource] = amount * share;
    return Object.keys(price).length ? price : null;
}

function finishRepair(building) {
    const menders = building.type === 'farm' && building.health > 0 ? getAllUnits().filter(unit => unit.buildTargetId === building.id) : null;
    for (const unit of getAllUnits()) {
        if (unit.buildTargetId !== building.id) continue;
        clearConstructionMovement(unit);
        unit.buildTargetId = null;
        unit.buildSlotIndex = null;
        unit.buildSpot = null;
        if (unit.state === 'building') unit.state = 'idle';
    }
    delete building.repair;
    if (menders) Farms.assign(building, menders);
}

// Light the build button of the building being placed, so that it reads as the current order.
function syncPlacingTiles() {
    document.querySelectorAll('.command-tile[data-type]').forEach(tile => {
        const on = tile.dataset.type === gameState.placingBuilding;
        tile.classList.toggle('placing', on);
        if (tile.classList.contains('building')) tile.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

// Leave placement without building anything. Returns whether something was being placed.
function cancelBuildingPlacement(message = 'Building placement cancelled.') {
    if (!gameState.placingBuilding) return false;
    const canvas = document.getElementById('gameCanvas');
    gameState.wallStart = null;
    gameState.wallPreview = null;
    gameState.placingBuilding = null;
    gameState.placingWorkerIds = [];
    if (canvas) canvas.classList.remove('placing-building', 'invalid-placement');
    updateWallPreviewHint('');
    syncPlacingTiles();
    if (message) showNotification(message);
    return true;
}

function startPlacingBuilding(type) {
    // The last building picked is the one ordered: picking another switches to it,
    // picking the same one again cancels.
    if (gameState.placingBuilding) {
        const same = gameState.placingBuilding === type;
        cancelBuildingPlacement(same ? 'Building placement cancelled.' : '');
        if (same) return;
    }
    Aiming.cancel('');
    const buildingConfig = getBuildingConfig(type);
    const owner = getLocalPlayerId();
    if ((type === 'cityWall' || type === 'defenseTower') && !hasFortifications()) return;
    if (!canAfford(buildingConfig.cost, owner)) {
        showNotification(`Not enough resources to build ${type}!`);
        return;
    }
    if (type !== 'bridge') {
        const settings = getConstructionSettings();
        let workers = getSelectedBuilderUnits(owner).slice(0, settings.maxWorkers);
        // With nobody selected, the idle worker nearest to the middle of the screen takes the job.
        if (!workers.length && !gameState.selectedUnits.length) {
            const { camera, zoomLevel } = gameState, middle = { x: camera.x + GAME_CONFIG.canvas.width / zoomLevel / 2, y: camera.y + GAME_CONFIG.canvas.height / zoomLevel / 2 };
            workers = getUnitsForPlayer(owner).filter(unit => unit.type === 'villager' && unit.state === 'idle' && unit.health > 0)
                .sort((a, b) => getDistance(a, middle) - getDistance(b, middle)).slice(0, settings.minWorkers);
            if (workers.length) selectUnits(workers);
        }
        if (workers.length < settings.minWorkers) {
            showNotification(`Select ${settings.minWorkers}-${settings.maxWorkers} worker(s) to build ${buildingName(type)}.`);
            return;
        }
        gameState.placingWorkerIds = workers.map(worker => worker.id);
    } else {
        gameState.placingWorkerIds = [];
    }
    gameState.placingBuilding = type;
    const canvas = document.getElementById('gameCanvas');
    canvas.classList.add('placing-building');
    syncPlacingTiles();
    const workerCount = (gameState.placingWorkerIds || []).length;
    if (type === 'cityWall') {
        updateWallPreviewHint('Click the start of the wall. Right-click or Esc cancels.');
        return;
    }
    if (type === 'lift') {
        showNotification(`Point at a cliff to place the ${buildingName(type, owner)}. Both stations are shown. Press ESC to cancel.`);
        return;
    }
    updateWallPreviewHint(type === 'bridge'
        ? `Placing a ${buildingName(type)}. Click a river crossing. Right-click, Esc or the button again cancels.`
        : `Placing ${buildingName(type)} with ${workerCount} worker(s). Click to place it. Right-click, Esc or the button again cancels; another building switches to it.`
    );
}

// A bridge goes up at once, over a span computeBridgeBlockAt has found.
function raiseBridge(owner, blk) {
    const bridge = {
        id: generateId(),
        type: 'bridge',
        player: owner,
        x: blk.x,
        y: blk.y,
        width: blk.width,
        height: blk.height,
        orientation: blk.orientation,
        waterSpan: blk.waterSpan,
        costMultiplier: blk.costMultiplier,
        color: '#A66C3C'
    };
    gameState.worldObjects.push(bridge);
    if (typeof tilemap !== 'undefined' && tilemap && tilemap.isLoaded && typeof tilemap.applyBridgeTerrain === 'function') {
        tilemap.applyBridgeTerrain(bridge);
    }
    if (typeof markPathfindingDirty === 'function') markPathfindingDirty();
    return bridge;
}

function placeBuilding(type, x, y, options = {}) {
    if (type === 'cityWall' || type === 'smallGate' || type === 'largeGate') return;
    if (type === 'lift') { Lifts.build(options.owner || getLocalPlayerId(), options.workerIds || gameState.placingWorkerIds || [], x, y); return; }
    if (type === 'defenseTower' && !hasFortifications()) return;
    const buildingConfig = getBuildingConfig(type);
    const owner = options.owner || getLocalPlayerId();
    const workerIds = options.workerIds || gameState.placingWorkerIds || [];
    const footprint = { type, x: x - buildingConfig.width / 2, y: y - buildingConfig.height / 2,
        width: buildingConfig.width, height: buildingConfig.height };
    if (gameState.civilizations) {
        if (!canFactionSeeEntity(owner, { x, y })) {
            if (owner === getLocalPlayerId()) showNotification('Scout this area before building there.');
            return;
        }
        if (type === 'bridge' && !getBuildingsForPlayer(owner).some(building =>
            building.type === 'craftery' && !building.underConstruction && building.health > 0)) return;
        if (type !== 'bridge' && getAllUnits().some(unit => unit.health > 0 && unit.state !== 'embarked' &&
            unit.state !== 'garrisoned' && areHostile(owner, unit) &&
            isPointInRoundedRectangle(unit.x, unit.y, footprint, getTerrainClearanceRadius(unit)))) {
            if (owner === getLocalPlayerId()) showNotification('Enemy units occupy this building site.');
            return;
        }
    }
    if (type !== 'bridge') {
        if (!canAfford(buildingConfig.cost, owner)) {
            showNotification(`Not enough resources!`);
            return;
        }
        const settings = getConstructionSettings();
        const workers = getBuilderUnitsFromIds(workerIds, owner).slice(0, settings.maxWorkers);
        if (workers.length < settings.minWorkers) {
            showNotification(`Select ${settings.minWorkers}-${settings.maxWorkers} worker(s) to build ${buildingName(type)}.`);
            return;
        }
        deductResources(buildingConfig.cost, owner);
    }
    const buildingX = x - buildingConfig.width / 2;
    const buildingY = y - buildingConfig.height / 2;
    if (type === 'bridge') {
        const blk = computeBridgeBlockAt(x, y);
        if (!blk.ok) {
            showNotification(blk.isLake ? 'Cannot build bridges on lakes.' : 'Bridge must span river water with land on both banks.');
            return;
        }
        const bridgeCost = scaleCost(buildingConfig.cost, blk.costMultiplier || 1);
        if (!canAfford(bridgeCost, owner)) {
            showNotification(`Not enough resources for bridge (${formatCost(bridgeCost)}).`);
            return;
        }
        deductResources(bridgeCost, owner);
        raiseBridge(owner, blk);
        if (typeof SFX !== 'undefined') SFX.signal(owner,'complete');
        if (owner === getLocalPlayerId()) showNotification(`Bridge built (${formatCost(bridgeCost)}).`);
        return;
    }
    if (!onAuthoredMap()) pushOffSite(footprint);

    const maxHealth = typeof getEffectiveBuildingMaxHealth === 'function'
        ? getEffectiveBuildingMaxHealth(type, owner)
        : buildingConfig.maxHealth;
    const buildTime = getBuildingBuildTimeMs(type);
    const building = {
        id: generateId(),
        type: type,
        player: owner,
        faction: owner,
        factionName: getFactionName(owner),
        factionColor: getFactionColor(owner),
        x: buildingX,
        y: buildingY,
        width: buildingConfig.width,
        height: buildingConfig.height,
        health: Math.max(1, Math.ceil(maxHealth * 0.08)),
        maxHealth: maxHealth,
        rallyPoint: null,
        isSelected: false,
        underConstruction: true,
        construction: {
            timeRemaining: buildTime,
            totalTime: buildTime,
            workerIds: []
        },
        trainingQueue: []
    };
    getBuildingContainerForPlayer(owner).push(building);
    if (typeof clearDecorations === 'function') clearDecorations(building);
    if (typeof markPathfindingDirty === 'function') markPathfindingDirty(building);
    // Rebuild now so the clearance data reflects this footprint, then free any
    // unit the new foundation just sealed into an unpathable pocket.
    if (typeof updatePathfindingGrid === 'function') updatePathfindingGrid();
    if (onAuthoredMap()) clearSite(building);
    else if (typeof nudgeUnitTowardOpenGround === 'function' && typeof isSpawnPathable === 'function') {
        for (const u of [...gameState.units, ...gameState.enemyUnits]) {
            if (!isUnitOnBattlefield(u)) continue;
            let guard = 0;
            while (!isSpawnPathable(u.x, u.y, u) && nudgeUnitTowardOpenGround(u) && guard++ < 40) { /* walk out */ }
            if (!isSpawnPathable(u.x, u.y, u) && typeof relocateUnitToPathableGround === 'function') {
                relocateUnitToPathableGround(u);
            }
        }
    }
    const assigned = assignWorkersToConstruction(building, getBuilderUnitsFromIds(workerIds, owner));
    if (owner !== getLocalPlayerId()) return;
    if (typeof SFX !== 'undefined') {
        SFX.buildingPlace(building);
        if (assigned) SFX.speak('build',getBuilderUnitsFromIds(workerIds,owner));
    }
    showNotification(`${buildingName(type)} foundation placed. ${assigned} worker(s) building.`);
}

// Whoever stands on a new building site walks off it.
function clearSite(building) {
    if (pathfindingGrid?._dirty !== false) updatePathfindingGrid();
    for (const unit of getAllUnits()) {
        if (!isUnitOnBattlefield(unit) || unit.leg || unit.x < building.x - 60 || unit.y < building.y - 60 ||
            unit.x > building.x + building.width + 60 || unit.y > building.y + building.height + 60) continue;
        if (!isSpawnPathable(unit.x, unit.y, unit) && !validateTerrainMovement(unit, unit.x, unit.y)) relocateUnitToPathableGround(unit);
    }
}

function pushOffSite(footprint) {
    const allUnits = [...gameState.units, ...gameState.enemyUnits];
    for (const u of allUnits) {
        if (!isUnitOnBattlefield(u)) continue;
        const inside = isPointInRoundedRectangle(u.x, u.y, footprint, getTerrainClearanceRadius(u));
        if (inside) {
            let edge = getDropOffPointOutside(u, footprint, (typeof EDGE_CLEARANCE !== 'undefined' ? EDGE_CLEARANCE : 20) + 5);
            let px = edge.x, py = edge.y;
            px = Math.max(8, Math.min(GAME_CONFIG.world.width - 8, px));
            py = Math.max(8, Math.min(GAME_CONFIG.world.height - 8, py));
            const cx = footprint.x + footprint.width / 2;
            const cy = footprint.y + footprint.height / 2;
            let vx = (px - cx) || 1;
            let vy = (py - cy) || 0;
            let vm = Math.hypot(vx, vy) || 1;
            let nx = vx / vm, ny = vy / vm;
            const collidesWithAny = () => (
                isPointInRoundedRectangle(px, py, footprint, 17) ||
                [...gameState.buildings, ...gameState.enemyBuildings].some(b => isPointInRoundedRectangle(px, py, b, 17))
            );
            let attempts = 0;
            while (collidesWithAny() && attempts < 5) {
                px = px + nx * 6;
                py = py + ny * 6;
                attempts++;
            }
            const free = getAvailablePosition(px, py, 16);
            px = free.x; py = free.y;
            if (!collidesWithAny() && validateTerrainMovement(u, px, py)) {
                u.x = px; u.y = py; u.state = 'idle';
            }
        }
    }
}

// `owner`: whose walls a tower may take hold of (js/walls.js)
function canPlaceBuilding(type, x, y, owner = null) {
    if (type === 'cityWall' || type === 'smallGate' || type === 'largeGate') return false;
    if (type === 'farm') return Farms.canPlace(x, y);
    if (type === 'lift') return !Lifts.plan(getLocalPlayerId(), x, y).reason;
    const config = getBuildingConfig(type);
    const proposedX = x - config.width / 2;
    const proposedY = y - config.height / 2;
    const footprint = { type, x: proposedX, y: proposedY, width: config.width, height: config.height };
    const parts = getBuildingGroundParts(footprint);
    if (parts) {
        return canPlaceGroundPlan(parts, type, owner && type === 'defenseTower' ? { x, y, owner } : null);
    }

    if (edgeDistance(proposedX, proposedY) < 0 || edgeDistance(proposedX + config.width, proposedY + config.height) < 0) {
        return false;
    }
    const allBuildings = [...gameState.buildings, ...gameState.enemyBuildings];
    for (const building of allBuildings) {
        if (!(proposedX + config.width <= building.x || proposedX >= building.x + building.width ||
              proposedY + config.height <= building.y || proposedY >= building.y + building.height)) {
            return false;
        }
    }


    for (const obj of gameState.worldObjects) {
        if (obj.type === 'resource' && obj.amount !== 0) {
            if (!(proposedX + config.width <= obj.x || proposedX >= obj.x + obj.width ||
                  proposedY + config.height <= obj.y || proposedY >= obj.y + obj.height)) {
                return false;
            }
        }
    }


    let intersectsWater = false;
    let nearWater = false;

    if (tilemap && tilemap.isLoaded) {
        const buildingWidthInTiles = Math.ceil(config.width / tilemap.tileSize);
        const buildingHeightInTiles = Math.ceil(config.height / tilemap.tileSize);

        for (let tileY = 0; tileY < buildingHeightInTiles; tileY++) {
            for (let tileX = 0; tileX < buildingWidthInTiles; tileX++) {
                const worldX = proposedX + tileX * tilemap.tileSize;
                const worldY = proposedY + tileY * tilemap.tileSize;
                if (tilemap.isWater(worldX, worldY)) {
                    intersectsWater = true;
                    break;
                }
            }
            if (intersectsWater) break;
        }

        const checkRadius = 50;
        for (let checkY = proposedY - checkRadius; checkY <= proposedY + config.height + checkRadius; checkY += tilemap.tileSize) {
            for (let checkX = proposedX - checkRadius; checkX <= proposedX + config.width + checkRadius; checkX += tilemap.tileSize) {
                if (tilemap.isWater(checkX, checkY)) {
                    nearWater = true;
                    break;
                }
            }
            if (nearWater) break;
        }
    } else {
        intersectsWater = !isRectOnLand(proposedX, proposedY, config.width, config.height);

        const terrainStep = GAME_CONFIG.terrain?.tileSize || 32;
        const checkRadius = 50;
        for (let checkY = proposedY - checkRadius; checkY <= proposedY + config.height + checkRadius; checkY += terrainStep) {
            for (let checkX = proposedX - checkRadius; checkX <= proposedX + config.width + checkRadius; checkX += terrainStep) {
                if (isPointInWater(checkX, checkY)) {
                    nearWater = true;
                    break;
                }
            }
            if (nearWater) break;
        }
    }

    if (type === 'navy') {
        return intersectsWater || nearWater;
    }

    if (type === 'bridge') {
        const blk = computeBridgeBlockAt(x, y);
        return blk.ok;
    }


    if (intersectsWater) {
        return false;
    }


    for (const obj of gameState.worldObjects) {
        if (obj.type === 'obstacle') {
            if (!(proposedX + config.width <= obj.x || proposedX >= obj.x + obj.width ||
                  proposedY + config.height <= obj.y || proposedY >= obj.y + obj.height)) {
                return false;
            }
        }
    }

    return true;
}

function canPlaceGroundPlan(parts, type, tower = null) {
    if (typeof Goals !== 'undefined' && parts.some(Goals.covers)) return false;
    const buildings = getAllBuildings();
    let shore = false;
    for (const part of parts) {
        const right = part.x + part.width;
        const bottom = part.y + part.height;
        if (edgeDistance(part.x, part.y) < 0 || edgeDistance(right, bottom) < 0) return false;
        if (type === 'farm' ? !Farms.tillable(part) : type !== 'navy' && typeof Terrain !== 'undefined' && !Terrain.flatGround(part)) return false;
        for (const building of buildings) {
            if (building.wallFootprint) {
                if (wallFootprintsOverlap(part, building.wallFootprint) && !(tower && towerMayHold(building, part, tower, tower.owner))) return false;
                continue;
            }
            if ((getBuildingGroundParts(building) || [building]).some(other => placementRectsOverlap(part, other))) return false;
        }
        if (gameState.worldObjects.some(object => occupiesGround(object) &&
            placementRectsOverlap(part, object))) return false;
        const tileSize = tilemap?.tileSize || GAME_CONFIG.terrain.tileSize;
        const margin = type === 'navy' ? 50 : 0;
        for (let y = Math.floor((part.y - margin) / tileSize); y <= Math.floor((bottom + margin) / tileSize); y++) {
            for (let x = Math.floor((part.x - margin) / tileSize); x <= Math.floor((right + margin) / tileSize); x++) {
                if (!isPointInWater((x + 0.5) * tileSize, (y + 0.5) * tileSize)) continue;
                if (type !== 'navy') return false;
                shore = true;
            }
        }
    }
    return type !== 'navy' || shore;
}

function selectBuilding(building) {
    gameState.selectedUnits.forEach(unit => unit.isSelected = false);
    gameState.selectedUnits = [];
    getAllBuildings().forEach(b => b.isSelected = false);

    building.isSelected = true;
    gameState.selectedBuilding = building;

    showBuildingActions(building);
    updateSelectionInfo();
}

function clearBuildingSelection() {
    gameState.selectedBuilding = null;
    document.getElementById('building-actions').style.display = 'none';
    document.getElementById('general-units').style.display = 'block';
    updateSelectionInfo();
}

const QUICK_TRAIN_KEYS = ['Q', 'W', 'E', 'R'];

function showBuildingActions(building) {
    const actionsSection = document.getElementById('building-actions');
    const generalUnitsSection = document.getElementById('general-units');
    const buildingTitle = document.getElementById('building-title');
    const unitList = document.getElementById('building-unit-list');

    actionsSection.style.display = 'block';
    generalUnitsSection.style.display = 'none';

    buildingTitle.textContent = buildingName(building.type, building.player);

    unitList.innerHTML = '';

    if (building.underConstruction) {
        const pct = typeof getConstructionProgressPct === 'function'
            ? getConstructionProgressPct(building)
            : 0;
        const workerCount = typeof getConstructionWorkers === 'function'
            ? getConstructionWorkers(building).length
            : (building.construction?.workerIds || []).length;
        unitList.innerHTML = `
            <div class="orders-note construction-state">
                <p>Under construction, <span class="construction-pct">${Math.floor(pct)}%</span> done by <span class="construction-workers">${workerCount}/${getConstructionSettings().maxWorkers}</span> workers. More workers build faster.</p>
                <div class="progress-bar construction-progress"><div class="progress-fill" style="width: ${pct}%;"></div></div>
            </div>
        `;
        return;
    }

    if (building.wallFootprint) {
        showWallActions(building, unitList);
        return;
    }

    if (building.type === 'farm') {
        Farms.showActions(building, unitList);
        return;
    }

    if (building.type === 'defenseTower') {
        unitList.innerHTML = `<div class="orders-note">
            <p>Crew <strong id="tower-crew-count"></strong>. Select archers and right-click the tower to send them up.</p>
            <button type="button" class="plank" id="btn-unload-tower">Send the crew down</button>
        </div>`;
        document.getElementById('btn-unload-tower').onclick = () => {
            if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'UNGARRISON', buildingId: building.id });
            else releaseDefenseTowerCrew(building);
            updateTrainingQueueUI(true);
        };
        updateTrainingQueueUI(true);
        return;
    }

    let availableUnits = GAME_CONFIG.production[building.type] || [];
    const hasWater = typeof hasWaterTerrain === 'function' ? hasWaterTerrain() :
        gameState.worldObjects.some(o => o.type === 'water' || o.type === 'lake');
    if (building.type === 'craftery' && hasWater) {
        availableUnits = [...availableUnits, 'bridge'];
    }

    const age = typeof getAgeForPlayer === 'function' ? getAgeForPlayer(building.player || getLocalPlayerId()) : gameState.currentAge;
    availableUnits.forEach((unitType, index) => {
        const bridge = unitType === 'bridge';
        const unitConfig = bridge ? getBuildingConfig('bridge') : getCivilizationModifiedUnit(unitType, building.player);
        if (!unitConfig) return;
        const locked = !bridge && !isAgeAtLeast(age, UNIT_AGES[unitType]);
        const queue = building.trainingQueue || [];
        const queued = queue.filter(item => item.type === unitType).length;
        const progress = queue[0]?.type === unitType ? Math.max(0, Math.min(100, (1 - queue[0].timeRemaining / queue[0].totalTime) * 100)) : 0;

        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `unit command-tile${locked ? ' disabled' : ''}`;
        tile.dataset.type = unitType;
        tile.innerHTML = `
            ${QUICK_TRAIN_KEYS[index] ? `<kbd class="command-key">${QUICK_TRAIN_KEYS[index]}</kbd>` : ''}
            <span class="queue-pill" style="display:${queued ? 'inline-flex' : 'none'};">${queued}</span>
            <span class="tile-scene">${bridge ? '<i class="goods wood"></i>' : `<img src="${getUnitPortraitSrc(unitType)}" alt="">`}</span>
            <span class="command-name">${bridge ? 'Bridge' : unitName(unitType)}</span>
            <span class="command-cost">${locked ? UNIT_AGES[unitType] : costMarkup(unitConfig.cost)}</span>
            ${bridge ? '' : `<span class="progress-bar"><span class="progress-fill" style="width: ${progress}%;"></span></span>`}
        `;
        const picture = tile.querySelector('img');
        if (picture) picture.onerror = () => { picture.style.visibility = 'hidden'; };
        if (bridge) tile.addEventListener('click', () => startPlacingBuilding('bridge'));
        else if (!locked) tile.addEventListener('click', () => trainUnitFromBuilding(unitType, building));
        if (typeof attachGameTooltip === 'function') {
            attachGameTooltip(tile, () => bridge
                ? tooltipHTML({ name: 'Bridge', cost: unitConfig.cost, note: 'Carries your people over a river. The price is for each section.' })
                : getUnitTooltipHTML(unitType));
        }
        unitList.appendChild(tile);
    });

    if (building.type === 'shrine') Faith.showActions(building, unitList);
    if (typeof renderResearchActions === 'function') {
        renderResearchActions(building, unitList);
    }
    if (GAME_CONFIG.production[building.type]) renderTrainingQueue(building, unitList);
    layOutOrders(unitList);
}

function handleBuildingDestruction(building) {
    const wallWorkers = building.wallFootprint ? getConstructionWorkers(building) : [];
    if (typeof ParticleSystem !== 'undefined') {
        ParticleSystem.emitBuildingRubble(building.x, building.y, building.width, building.height);
    }
    if (typeof SFX !== 'undefined') SFX.signal(building.player,'loss');
    const cfg = getBuildingConfig(building.type);
    const owner = building.player || 'player';
    getAllUnits().forEach(unit => {
        if (unit.buildTargetId !== building.id) return;
        clearConstructionMovement(unit);
        unit.buildTargetId = null;
        unit.buildSlotIndex = null;
        unit.buildSpot = null;
        unit.state = 'idle';
    });
    building.health = 0;
    if (!building.underConstruction && building.type === 'house' && cfg?.population) {
        addPopulationCapForPlayer(owner, -cfg.population);
    }
    const container = getBuildingContainerForPlayer(owner);
    const idx = container.indexOf(building);
    if (idx > -1) container.splice(idx, 1);
    if (gameState.selectedBuilding === building) {
        clearBuildingSelection();
    }
    if (typeof markPathfindingDirty === 'function') markPathfindingDirty(building);
    if (building.wallFootprint) continueWallRun(building, wallWorkers);
    if (building.type === 'defenseTower' && typeof releaseDefenseTowerCrew === 'function') releaseDefenseTowerCrew(building, true);
    if (building.lift) Lifts.stationLost(building);
    checkWinConditions();
}
