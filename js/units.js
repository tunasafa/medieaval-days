/**
 * Comprehensive unit behavior system handling movement, combat, resource gathering,
 * pathfinding, embark/disembark mechanics, and unit separation. Manages unit states,
 * AI decision making, collision detection, and terrain validation for all unit types.
 */

const UNIT_SPATIAL_CELL_SIZE = 64;
const UNIT_MIN_SEPARATION = 24;
const VESSEL_MIN_SEPARATION = 32;
let __unitSpatialIndex = null;

function buildUnitSpatialIndex() {
    const buckets = new Map();
    const units = typeof getAllUnits === 'function'
        ? getAllUnits()
        : [...gameState.units, ...gameState.enemyUnits];
    for (const unit of units) {
        if (!isUnitOnBattlefield(unit) ||
            !Number.isFinite(unit.x) || !Number.isFinite(unit.y)) continue;
        const cx = Math.floor(unit.x / UNIT_SPATIAL_CELL_SIZE);
        const cy = Math.floor(unit.y / UNIT_SPATIAL_CELL_SIZE);
        const key = cy * 4096 + cx;
        let bucket = buckets.get(key);
        if (!bucket) {
            bucket = [];
            buckets.set(key, bucket);
        }
        bucket.push(unit);
        unit.__spatialIndexKey = key;
    }
    __unitSpatialIndex = buckets;
}

function updateUnitSpatialIndexEntry(unit) {
    if (!__unitSpatialIndex || !unit || !Number.isFinite(unit.x) || !Number.isFinite(unit.y)) return;
    const cx = Math.floor(unit.x / UNIT_SPATIAL_CELL_SIZE);
    const cy = Math.floor(unit.y / UNIT_SPATIAL_CELL_SIZE);
    const nextKey = cy * 4096 + cx;
    const previousKey = unit.__spatialIndexKey;
    if (previousKey === nextKey) return;

    if (previousKey !== undefined) {
        const previousBucket = __unitSpatialIndex.get(previousKey);
        if (previousBucket) {
            const index = previousBucket.indexOf(unit);
            if (index !== -1) previousBucket.splice(index, 1);
            if (previousBucket.length === 0) __unitSpatialIndex.delete(previousKey);
        }
    }

    let nextBucket = __unitSpatialIndex.get(nextKey);
    if (!nextBucket) {
        nextBucket = [];
        __unitSpatialIndex.set(nextKey, nextBucket);
    }
    if (!nextBucket.includes(unit)) nextBucket.push(unit);
    unit.__spatialIndexKey = nextKey;
}

function getNearbyUnits(unit, radius) {
    if (!__unitSpatialIndex) {
        return typeof getAllUnits === 'function'
            ? getAllUnits()
            : [...gameState.units, ...gameState.enemyUnits];
    }
    const cx = Math.floor(unit.x / UNIT_SPATIAL_CELL_SIZE);
    const cy = Math.floor(unit.y / UNIT_SPATIAL_CELL_SIZE);
    const span = Math.max(1, Math.ceil(radius / UNIT_SPATIAL_CELL_SIZE));
    const nearby = [], reach = (radius + 32) ** 2;         // callers measure exactly; this only thins the list
    for (let y = cy - span; y <= cy + span; y++) {
        for (let x = cx - span; x <= cx + span; x++) {
            const bucket = __unitSpatialIndex.get(y * 4096 + x);
            if (bucket) for (const other of bucket) {
                const dx = other.x - unit.x, dy = other.y - unit.y;
                if (dx * dx + dy * dy <= reach) nearby.push(other);
            }
        }
    }
    return nearby;
}

function getUnitSeparationDistance(unit) {
    const config = GAME_CONFIG.units[unit.type];
    return config?.vessel ? VESSEL_MIN_SEPARATION : config?.separation || UNIT_MIN_SEPARATION;
}

function getDeterministicSeparationDirection(unit, other) {
    const pair = `${unit.id ?? ''}:${other.id ?? ''}`;
    let seed = 0;
    for (let i = 0; i < pair.length; i++) seed = (seed * 31 + pair.charCodeAt(i)) >>> 0;
    const angle = (seed % 6283) / 1000;
    return { x: Math.cos(angle), y: Math.sin(angle) };
}

function hasUnitNearTarget(unit, targetX, targetY) {
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return false;
    const desired = getUnitSeparationDistance(unit);
    const units = getNearbyUnits({ x: targetX, y: targetY }, desired);
    return units.some(other => isUnitOnBattlefield(other) && other !== unit &&
        Math.hypot(other.x - targetX, other.y - targetY) < desired);
}

/**
 * Prevents idle units from clustering by applying positional spread when units are too close.
 * Maintains unit spacing to improve visual clarity and prevent overlapping during idle states.
 * Only affects idle units, preserving intentional formations during movement or combat.
 * @param {Object} unit - The unit to check for spacing against other idle units
 */
function spreadIdleUnits(unit) {
    if (unit.state !== 'idle') return;

    const minDistance = getUnitSeparationDistance(unit);
    const minDistanceSq = minDistance * minDistance;
    let pushX = 0;
    let pushY = 0;

    for (const otherUnit of getNearbyUnits(unit, minDistance)) {
        if (otherUnit === unit || otherUnit.state !== 'idle') continue;
        const dx = unit.x - otherUnit.x;
        const dy = unit.y - otherUnit.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDistanceSq) {
            const distance = Math.sqrt(distSq);
            const direction = distance > 0
                ? { x: dx / distance, y: dy / distance }
                : getDeterministicSeparationDirection(unit, otherUnit);
            const overlap = (minDistance - distance) * 0.5;
            pushX += direction.x * overlap;
            pushY += direction.y * overlap;
        }
    }

    if (pushX === 0 && pushY === 0) return;
    const mag = Math.hypot(pushX, pushY) || 1;
    const step = Math.min(1.2, mag);
    const newX = unit.x + (pushX / mag) * step;
    const newY = unit.y + (pushY / mag) * step;
    if (canTakeSeparationStep(unit, newX, newY)) {
        unit.x = newX;
        unit.y = newY;
        updateUnitSpatialIndexEntry(unit);
    }
}

function canTakeSeparationStep(unit, x, y) {
    if (!canTakeNavigationStep(unit, x, y)) return false;
    if (typeof isSpawnPathable !== 'function' || !isSpawnPathable(unit.x, unit.y, unit)) return true;
    const comfort = getNavigationComfortClearance(unit);
    const currentLane = getNavigationLaneClearance(unit, unit.x, unit.y);
    const nextLane = getNavigationLaneClearance(unit, x, y);
    if (currentLane >= comfort && nextLane < currentLane - 0.5) return false;
    return getNavigationSafetyScore(unit, x, y) >= getNavigationSafetyScore(unit, unit.x, unit.y) - 0.4;
}

function getNavigationLaneClearance(unit, x, y) {
    if (typeof pathfindingGrid === 'undefined' || !pathfindingGrid) return Infinity;
    const cellPos = pathfindingGrid.worldToGrid(x, y);
    if (!pathfindingGrid.isValidCell(cellPos.x, cellPos.y)) return -Infinity;
    const cell = pathfindingGrid.grid[cellPos.y][cellPos.x];
    const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;
    if (isVessel) return cell.waterClearance || 0;
    if (cell.isBridge) return cell.clearance || 0;
    return Math.min(cell.clearance || 0, cell.shoreClearance ?? cell.clearance ?? 0);
}

function getNavigationComfortClearance(unit) {
    const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;
    if (typeof pathfinder !== 'undefined' && pathfinder) {
        const clearanceCells = pathfinder.getClearanceCellsForUnit(unit.type);
        const obstacleClearance = typeof pathfinder.getPreferredObstacleClearanceCells === 'function'
            ? pathfinder.getPreferredObstacleClearanceCells(isVessel, clearanceCells)
            : (GAME_CONFIG.pathfinding?.obstaclePreferredClearanceCells ?? clearanceCells);
        return Math.max(
            pathfinder.getPreferredShoreClearanceCells(isVessel),
            obstacleClearance
        );
    }
    return isVessel
        ? (GAME_CONFIG.pathfinding?.shipShorelinePreferredClearanceCells ?? 4)
        : Math.max(
            GAME_CONFIG.pathfinding?.shorelinePreferredClearanceCells ?? 9,
            GAME_CONFIG.pathfinding?.obstaclePreferredClearanceCells ?? 6
        );
}

function getNavigationSafetyScore(unit, x, y) {
    if (typeof pathfindingGrid === 'undefined' || !pathfindingGrid) return 1;
    const cellPos = pathfindingGrid.worldToGrid(x, y);
    if (!pathfindingGrid.isValidCell(cellPos.x, cellPos.y)) return -Infinity;
    const cell = pathfindingGrid.grid[cellPos.y][cellPos.x];
    const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;

    if (isVessel) {
        if (!cell.isWater || cell.blocksUnits) return -Infinity;
        return Math.min(12, cell.waterClearance || 0);
    }
    if (cell.isWater || !cell.walkable) return -Infinity;
    const obstacleSafety = Math.min(12, cell.clearance || 0);
    const shoreSafety = Math.min(12, cell.shoreClearance ?? cell.clearance ?? 0);
    return obstacleSafety + shoreSafety * 1.5 + (cell.isBridge ? 8 : 0);
}

function canTakeNavigationStep(unit, x, y) {
    if (!validateTerrainMovement(unit, x, y)) return false;
    if (pathfindingGrid?.useGroundPlans) return true;
    if (typeof isSpawnPathable !== 'function') return true;
    const nextPathable = isSpawnPathable(x, y, unit);
    if (nextPathable) return true;
    const currentPathable = isSpawnPathable(unit.x, unit.y, unit);
    if (currentPathable) return false;

    const currentScore = getNavigationSafetyScore(unit, unit.x, unit.y);
    const nextScore = getNavigationSafetyScore(unit, x, y);
    if (nextScore > currentScore + 0.01) return true;

    // If the unit is already inside one unpathable grid cell, small escape steps
    // can stay in that same cell for several frames. Permit flat-score motion so
    // it can physically reach the neighboring open cell instead of freezing.
    const currentCell = pathfindingGrid.worldToGrid(unit.x, unit.y);
    const nextCell = pathfindingGrid.worldToGrid(x, y);
    return currentCell.x === nextCell.x && currentCell.y === nextCell.y && nextScore >= currentScore;
}

function findSaferNavigationDirection(unit, maxCells = 6) {
    if (typeof pathfindingGrid === 'undefined' || !pathfindingGrid) return null;
    const origin = pathfindingGrid.worldToGrid(unit.x, unit.y);
    if (!pathfindingGrid.isValidCell(origin.x, origin.y)) return null;

    const currentScore = getNavigationSafetyScore(unit, unit.x, unit.y);
    let best = null;
    let bestScore = currentScore;
    for (let dy = -maxCells; dy <= maxCells; dy++) {
        for (let dx = -maxCells; dx <= maxCells; dx++) {
            if (dx === 0 && dy === 0) continue;
            const gx = origin.x + dx;
            const gy = origin.y + dy;
            if (!pathfindingGrid.isValidCell(gx, gy)) continue;
            const world = pathfindingGrid.gridToWorld(gx, gy);
            if (!validateTerrainMovement(unit, world.x, world.y)) continue;
            const dist = Math.hypot(dx, dy) || 1;
            const score = getNavigationSafetyScore(unit, world.x, world.y) - dist * 0.08;
            if (score > bestScore) {
                bestScore = score;
                best = world;
            }
        }
    }
    if (!best) return null;
    return { x: best.x - unit.x, y: best.y - unit.y };
}

/**
 * Applies continuous gentle separation forces to prevent unit stacking during movement.
 * Maintains unit mobility by allowing pass-through while reducing visual overlap.
 * Uses different separation distances for vessels vs land units for appropriate spacing.
 * @param {Object} unit - The moving unit to apply separation forces to
 */
// Sideways only: walkers pass each other without ever being pushed back along their route,
// so crowds cannot jam. Two who meet head on both keep to their right.
function stepAside(unit) {
    if (GAME_CONFIG.units[unit.type]?.vessel) return;
    updateUnitSpatialIndexEntry(unit);
    const goal = unit.path[0], gx = goal.x - unit.x, gy = goal.y - unit.y, length = Math.hypot(gx, gy);
    if (length < 1) return;
    const rightX = -gy / length, rightY = gx / length, desired = getUnitSeparationDistance(unit) * 0.95;
    let push = 0;
    for (const other of getNearbyUnits(unit, desired)) {
        if (other === unit || !isUnitOnBattlefield(other)) continue;
        const dx = unit.x - other.x, dy = unit.y - other.y, distance = Math.hypot(dx, dy);
        if (distance >= desired) continue;
        const side = dx * rightX + dy * rightY;
        push += (Math.abs(side) < 3 ? (other.state === 'moving' || (unit.id ?? 0) > (other.id ?? 0) ? 1 : -1) : Math.sign(side)) * (desired - distance);
    }
    if (!push) return;
    const step = Math.sign(push) * Math.min(Math.abs(push), (GAME_CONFIG.units[unit.type]?.speed || 1) * 0.7);
    const x = unit.x + rightX * step, y = unit.y + rightY * step;
    if (!canTakeSeparationStep(unit, x, y)) return;
    unit.x = x;
    unit.y = y;
    updateUnitSpatialIndexEntry(unit);
}

function applyUnitSeparation(unit) {
    if (unit.state === 'building') return;
    // On a longer route, step round the others instead of spreading out from them.
    if (unit.state === 'moving' && unit.path && unit.path.length > 1) { stepAside(unit); return; }
    updateUnitSpatialIndexEntry(unit);
    const desired = getUnitSeparationDistance(unit);
    const desiredSq = desired * desired;
    let pushX = 0;
    let pushY = 0;

    for (const other of getNearbyUnits(unit, desired)) {
        if (other === unit) continue;
        const dx = unit.x - other.x;
        const dy = unit.y - other.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < desiredSq) {
            const dist = Math.sqrt(distSq);
            const direction = dist > 0
                ? { x: dx / dist, y: dy / dist }
                : getDeterministicSeparationDirection(unit, other);
            const overlap = desired - dist;
            pushX += direction.x * overlap;
            pushY += direction.y * overlap;
        }
    }

    if (pushX !== 0 || pushY !== 0) {
        // Limit the correction per tick to avoid jitter
        const maxStep = 1.2;
        const mag = Math.hypot(pushX, pushY) || 1;
        const stepX = (pushX / mag) * Math.min(maxStep, mag);
        const stepY = (pushY / mag) * Math.min(maxStep, mag);
        const nx = unit.x + stepX;
        const ny = unit.y + stepY;
        // Terrain-legal is not sufficient: crowding could otherwise press a
        // unit into the tight band against a building where it is legal to
        // stand but impossible to path out of. Never let separation make a
        // unit's pathability worse.
        if (canTakeSeparationStep(unit, nx, ny)) {
            unit.x = nx;
            unit.y = ny;
            updateUnitSpatialIndexEntry(unit);
        }
    }
}

let __crowdingTurn = 0;
const CROWD_SHOVE = 3;                  // the most a crowd moves anyone in one go: a step, not a hop

function resolveUnitCrowding() {
    // Every second step is plenty: the correction itself is spread over several.
    if (onAuthoredMap() && (__crowdingTurn ^= 1)) return;
    const allUnits = (typeof getAllUnits === 'function'
        ? getAllUnits()
        : [...gameState.units, ...gameState.enemyUnits]);
    allUnits.forEach(unit => { if (unit) unit.__crowdOrder = -1; });
    const units = allUnits
        .filter(unit => isUnitOnBattlefield(unit) &&
            unit.state !== 'building' && !unit.leg && Number.isFinite(unit.x) && Number.isFinite(unit.y) &&
            (unit.state !== 'moving' || !unit.path || unit.path.length <= 1));
    if (units.length < 2) return;

    units.forEach((unit, index) => { unit.__crowdOrder = index; unit.__shove = CROWD_SHOVE; });
    const maxDistance = Math.max(UNIT_MIN_SEPARATION, VESSEL_MIN_SEPARATION);
    buildUnitSpatialIndex();

    // Multiple short passes converge dense groups without teleporting them or
    // allowing a correction to cross water, buildings, or an unsafe shoreline.
    for (let pass = 0; pass < 4; pass++) {
        let moved = false;

        for (const unit of units) {
            for (const other of getNearbyUnits(unit, maxDistance)) {
                if (other === unit || other.state === 'building' ||
                    !Number.isInteger(other.__crowdOrder) ||
                    other.__crowdOrder <= unit.__crowdOrder) continue;

                const desired = Math.max(
                    getUnitSeparationDistance(unit),
                    getUnitSeparationDistance(other)
                );
                const dx = unit.x - other.x;
                const dy = unit.y - other.y;
                const distance = Math.hypot(dx, dy);
                if (distance >= desired) continue;

                const direction = distance > 0
                    ? { x: dx / distance, y: dy / distance }
                    : getDeterministicSeparationDirection(unit, other);
                const correction = Math.min(6, (desired - distance) * 0.5);
                const shoveUnit = Math.min(correction, unit.__shove), shoveOther = Math.min(correction, other.__shove);
                const unitX = unit.x + direction.x * shoveUnit;
                const unitY = unit.y + direction.y * shoveUnit;
                const otherX = other.x - direction.x * shoveOther;
                const otherY = other.y - direction.y * shoveOther;
                const moveUnit = shoveUnit > 0.01 && canTakeSeparationStep(unit, unitX, unitY);
                const moveOther = shoveOther > 0.01 && canTakeSeparationStep(other, otherX, otherY);

                if (moveUnit) {
                    unit.x = unitX;
                    unit.y = unitY;
                    unit.__shove -= shoveUnit;
                    updateUnitSpatialIndexEntry(unit);
                    moved = true;
                }
                if (moveOther) {
                    other.__shove -= shoveOther;
                    other.x = otherX;
                    other.y = otherY;
                    updateUnitSpatialIndexEntry(other);
                    moved = true;
                }
            }
        }

        if (!moved) break;
    }
}

/**
 * Pushes a unit that is standing in a legal-but-unpathable pocket (typically the
 * tight band hugging a building it was just trained from) back out toward open
 * ground. This is the runtime safety net: even if a unit ends up wedged by a
 * newly placed building, separation shove, or disembark, it will walk itself free
 * instead of staying selected-but-immobile forever.
 * @returns {boolean} true if the unit moved this tick.
 */
function nudgeUnitTowardOpenGround(unit) {
    const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;
    const speed = Math.max(0.6, (GAME_CONFIG.units[unit.type]?.speed || 1) * 0.75);

    // Aim toward the nearest safer navigation cell first; shoreline pockets need
    // an inland gradient, not just a push away from buildings.
    let awayX = 0;
    let awayY = 0;
    const saferDirection = findSaferNavigationDirection(unit);
    if (saferDirection) {
        awayX = saferDirection.x;
        awayY = saferDirection.y;
    } else {
        let best = Infinity;
        for (const b of [...gameState.buildings, ...gameState.enemyBuildings]) {
            const cx = clamp(unit.x, b.x, b.x + b.width);
            const cy = clamp(unit.y, b.y, b.y + b.height);
            const d = Math.hypot(unit.x - cx, unit.y - cy);
            if (d < best) {
                best = d;
                awayX = unit.x - (b.x + b.width / 2);
                awayY = unit.y - (b.y + b.height / 2);
            }
        }
    }
    const mag = Math.hypot(awayX, awayY);
    const baseAngle = mag > 0.001 ? Math.atan2(awayY, awayX) : Math.random() * Math.PI * 2;

    // Sweep outward from the away-direction so the unit prefers the shortest exit.
    for (const spread of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.0, -2.0, 2.5, -2.5, Math.PI]) {
        for (const dist of [speed, speed * 2, speed * 4]) {
            const a = baseAngle + spread;
            const nx = unit.x + Math.cos(a) * dist;
            const ny = unit.y + Math.sin(a) * dist;
            if (!canTakeNavigationStep(unit, nx, ny)) continue;
            if (isVessel && !isPointInWater(nx, ny)) continue;
            unit.x = nx;
            unit.y = ny;
            return true;
        }
    }
    return relocateUnitToPathableGround(unit);
}

function findNearestPathableUnitPosition(unit, originX = unit.x, originY = unit.y, maxRadius = 768, step = 24) {
    const currentClear = validateTerrainMovement(unit, originX, originY) &&
        !isPositionOccupied(originX, originY, unit, 15) &&
        isSpawnPathable(originX, originY, unit);
    if (currentClear) return { x: originX, y: originY };

    for (let radius = step; radius <= maxRadius; radius += step) {
        const samples = Math.max(16, Math.ceil((radius / step) * 12));
        for (let i = 0; i < samples; i++) {
            const angle = (i / samples) * Math.PI * 2;
            const x = clamp(originX + Math.cos(angle) * radius, 8, GAME_CONFIG.world.width - 8);
            const y = clamp(originY + Math.sin(angle) * radius, 8, GAME_CONFIG.world.height - 8);
            if (!validateTerrainMovement(unit, x, y)) continue;
            if (isPositionOccupied(x, y, unit, 15)) continue;
            if (!isSpawnPathable(x, y, unit)) continue;
            return { x, y };
        }
    }
    return null;
}

function relocateUnitToPathableGround(unit) {
    if (unit.leg) return true;
    const spot = findNearestPathableUnitPosition(unit);
    if (!spot) return false;
    if (onAuthoredMap()) {
        // Only out of a tight corner, on foot, and never up or down a cliff.
        if (Math.hypot(spot.x - unit.x, spot.y - unit.y) > 260 || (!GAME_CONFIG.units[unit.type]?.vessel && heightBetween(unit.x, unit.y, spot.x, spot.y))) return false;
        const { state, requestedTargetX: x = unit.targetX, requestedTargetY: y = unit.targetY } = unit;
        walkClear(unit, spot);
        unit.pathfindingFailed = false;
        if (state === 'moving' && Number.isFinite(x) && Number.isFinite(y)) setUnitDestination(unit, x, y);
        return true;
    }
    const retryTargetX = unit.requestedTargetX ?? unit.targetX;
    const retryTargetY = unit.requestedTargetY ?? unit.targetY;
    unit.x = spot.x;
    unit.y = spot.y;
    unit.prevX = spot.x;
    unit.prevY = spot.y;
    unit.path = null;
    unit.pathfindingFailed = false;
    if (Number.isFinite(retryTargetX) && Number.isFinite(retryTargetY) &&
        typeof setUnitDestination === 'function') {
        setUnitDestination(unit, retryTargetX, retryTargetY);
    }
    return true;
}

function getBuildingBoundaryDistance(x, y, building) {
    if (!building) return Infinity;
    const nearest = closestBuildingGroundPoint(x, y, building);
    return Math.hypot(x - nearest.x, y - nearest.y);
}

function getResourceDeliveryAcceptanceDistance() {
    const cellSize = pathfindingGrid?.cellSize || GAME_CONFIG.pathfinding?.cellSize || 32;
    return Math.max(
        (typeof EDGE_CLEARANCE !== 'undefined' ? EDGE_CLEARANCE : 20) + 18,
        cellSize * 2
    );
}

function isValidResourceDeliveryPosition(unit, building) {
    if (!building || !validateTerrainMovement(unit, unit.x, unit.y)) return false;
    if (typeof isPointInRoundedRectangle === 'function' &&
        isPointInRoundedRectangle(unit.x, unit.y, building, 17)) return false;
    return getBuildingBoundaryDistance(unit.x, unit.y, building) <=
        getResourceDeliveryAcceptanceDistance();
}

function getResourceDeliveryCandidates(unit, building) {
    const cellSize = pathfindingGrid?.cellSize || GAME_CONFIG.pathfinding?.cellSize || 32;
    const baseMargin = Math.max(
        (typeof EDGE_CLEARANCE !== 'undefined' ? EDGE_CLEARANCE : 20) + 24,
        cellSize * 2
    );
    const margins = [baseMargin, baseMargin + cellSize, baseMargin + cellSize * 2, baseMargin + cellSize * 3];
    const parts = getBuildingGroundParts(building);
    if (parts) {
        return parts.flatMap(part => margins.slice(0, 2).flatMap(margin => {
            const x = clamp(unit.x, part.x + part.width * 0.1, part.x + part.width * 0.9);
            const y = clamp(unit.y, part.y + part.height * 0.1, part.y + part.height * 0.9);
            return [{ x: part.x - margin, y }, { x: part.x + part.width + margin, y },
                { x, y: part.y - margin }, { x, y: part.y + part.height + margin }];
        }));
    }
    const xSamples = [
        clamp(unit.x, building.x, building.x + building.width),
        building.x + building.width * 0.25,
        building.x + building.width * 0.5,
        building.x + building.width * 0.75,
        building.x + building.width
    ];
    const ySamples = [
        clamp(unit.y, building.y, building.y + building.height),
        building.y + building.height * 0.25,
        building.y + building.height * 0.5,
        building.y + building.height * 0.75,
        building.y + building.height
    ];
    const candidates = [];
    for (const margin of margins) {
        for (const y of ySamples) {
            candidates.push({ x: building.x - margin, y });
            candidates.push({ x: building.x + building.width + margin, y });
        }
        for (const x of xSamples) {
            candidates.push({ x, y: building.y - margin });
            candidates.push({ x, y: building.y + building.height + margin });
        }
    }
    return candidates.map(point => ({
        x: clamp(point.x, 8, GAME_CONFIG.world.width - 8),
        y: clamp(point.y, 8, GAME_CONFIG.world.height - 8)
    }));
}

function planResourceDelivery(unit, building) {
    if (!unit || !building) return false;
    let best = null;
    const candidates = getResourceDeliveryCandidates(unit, building).sort((a, b) =>
        Math.hypot(a.x - unit.x, a.y - unit.y) - Math.hypot(b.x - unit.x, b.y - unit.y));
    let searches = 0;
    const start = unit.__deliveryCandidateOffset || 0;
    for (let i = 0; i < candidates.length; i++) {
        const index = (start + i) % candidates.length;
        const candidate = candidates[index];
        if (!validateTerrainMovement(unit, candidate.x, candidate.y)) continue;
        if (typeof isSpawnPathable === 'function' &&
            !isSpawnPathable(candidate.x, candidate.y, unit)) continue;
        if (searches++ >= 4) {
            unit.__deliveryCandidateOffset = index;
            break;
        }
        const path = findPath(unit.x, unit.y, candidate.x, candidate.y, unit);
        if (!(path && path.length > 1)) continue;
        const finalPoint = path[path.length - 1];
        best = { path, point: finalPoint };
        unit.__deliveryCandidateOffset = 0;
        break;
    }

    if (!best) {
        // Keep the delivery order alive even when every sampled route is
        // temporarily blocked. The return loop will retry this legal edge
        // point and invoke its stuck recovery instead of depositing at origin.
        const fallbackMargin = (typeof EDGE_CLEARANCE !== 'undefined' ? EDGE_CLEARANCE : 20) + 24;
        const fallback = getDropOffPointOutside(unit, building, fallbackMargin);
        unit.dropOffX = fallback.x;
        unit.dropOffY = fallback.y;
        unit.returnPlanBuildingId = building.id;
        unit.returnPath = null;
        unit.returnPathTimer = 3001;
        unit.returnPathFailed = false;
        unit.returnPathFailCount = 0;
        unit.returnPathRetryDelay = 0;
        unit._returnStuckTime = 0;
        unit._returnLastX = unit.x;
        unit._returnLastY = unit.y;
        return false;
    }
    unit.dropOffX = best.point.x;
    unit.dropOffY = best.point.y;
    unit.returnPlanBuildingId = building.id;
    unit.returnPath = best.path.slice(1);
    unit.returnPathTimer = 0;
    unit.returnPathFailed = false;
    unit.returnPathFailCount = 0;
    unit.returnPathRetryDelay = 0;
    unit._returnStuckTime = 0;
    unit._returnLastX = unit.x;
    unit._returnLastY = unit.y;
    return true;
}

// Finished houses take in goods as well as the town center.
const DROP_OFF_BUILDINGS = new Set(['town-center', 'house']);
function acceptsDeliveries(building, owner) {
    return DROP_OFF_BUILDINGS.has(building?.type) && building.player === owner && building.health > 0 && !building.underConstruction;
}

// Plan the shortest way home. The nearest roof may stand across a river, so the
// next ones are tried while they could still be closer on foot.
function planNearestDelivery(unit) {
    const choices = getBuildingsForPlayer(unit.player).filter(building => acceptsDeliveries(building, unit.player))
        .map(building => ({ building, away: getBuildingBoundaryDistance(unit.x, unit.y, building) }))
        .sort((a, b) => a.away - b.away);
    let best = null, shortest = Infinity, planned = null;
    for (const { building, away } of choices.slice(0, 3)) {
        if (away >= shortest) break;
        planned = building;
        if (!planResourceDelivery(unit, building)) continue;
        let length = 0, from = unit;
        for (const point of unit.returnPath) { length += Math.hypot(point.x - from.x, point.y - from.y); from = point; }
        if (length < shortest) { best = building; shortest = length; }
        if (shortest < away * 1.5 + 150) break;
    }
    best ||= choices[0]?.building || null;
    if (best && best !== planned) planResourceDelivery(unit, best);
    return best;
}

// Stay with the chosen building for the whole trip, unless it falls.
function getDeliveryBuilding(unit) {
    const chosen = unit.returnPlanBuildingId != null && findBuildingById(unit.returnPlanBuildingId);
    return acceptsDeliveries(chosen, unit.player) ? chosen : planNearestDelivery(unit);
}

function monitorResourceDeliveryProgress(unit, building, deltaTime) {
    const moved = Math.hypot(unit.x - (unit._returnLastX ?? unit.x), unit.y - (unit._returnLastY ?? unit.y));
    unit._returnLastX = unit.x;
    unit._returnLastY = unit.y;
    if (moved > 0.25) {
        unit._returnStuckTime = 0;
        return;
    }

    unit._returnStuckTime = (unit._returnStuckTime || 0) + deltaTime;
    if (unit._returnStuckTime < 1200) return;
    unit._returnStuckTime = 0;
    unit.returnPathTimer = 3001;
    unit.returnPathFailed = false;
    unit.returnPathFailCount = 0;
    if (building && planResourceDelivery(unit, building)) return;
    if (typeof nudgeUnitTowardOpenGround === 'function') nudgeUnitTowardOpenGround(unit);
}

function updateUnits(deltaTime) {
    updateResourceRates();
    buildUnitSpatialIndex();
    gameState.units.forEach(unit => {
        if (unit.health <= 0 || unit.state === 'garrisoned') return;
        updateUnit(unit, deltaTime);
        if (unit.state === 'garrisoned') return;
        updateUnitAnimation(unit, deltaTime);
        // Keep spacing even when idle or moving
        if (!unit.leg && !leaveSolid(unit)) applyUnitSeparation(unit);
        updateUnitSpatialIndexEntry(unit);
    });
    gameState.enemyUnits.forEach(unit => {
        if (unit.health <= 0 || unit.state === 'garrisoned') return;
        updateUnit(unit, deltaTime);
        if (unit.state === 'garrisoned') return;
        if (!gameState.civilizations || isComputerFaction(unit)) updateEnemyAI(unit, deltaTime);
        updateUnitAnimation(unit, deltaTime);
        if (!unit.leg && !leaveSolid(unit)) applyUnitSeparation(unit);
        updateUnitSpatialIndexEntry(unit);
    });
    resolveUnitCrowding();
    if (typeof updateConstructionSites === 'function') {
        updateConstructionSites(deltaTime);
    }
    updateTrainingQueue(deltaTime);
}

function updateUnit(unit, deltaTime) {
    if (unit.garrisonTargetId != null && typeof boardDefenseTower === 'function' && boardDefenseTower(unit)) return;
    let config = typeof getEffectiveUnitConfig === 'function'
        ? getEffectiveUnitConfig(unit)
        : GAME_CONFIG.units[unit.type];
    const hunting = unit.state === 'attacking' && unit.target?.player === 'wild';
    if (hunting) config = Wildlife.huntingConfig(unit, config);
    const carryCapacity = typeof getUnitCarryCapacity === 'function'
        ? getUnitCarryCapacity(unit)
        : 25;
    if (unit.state !== 'attacking') {
        unit.autoDefensePost = null;
        unit.bombardPoint = null;
    }
    if (unit.leg) { advanceLeg(unit, config); return; }
    if (onAuthoredMap()) config = slopedConfig(unit, config);
    if (typeof updateIdleDefense === 'function') updateIdleDefense(unit, config);

    // Handle pending disembark for transports that have arrived near shore
    if (unit._pendingDisembark && isTransport(unit) && unit.cargo && unit.cargo.length > 0) {
        // Check if transport is close to land (within disembark range) or has stopped moving
        const closeToLand = !isPointInWater(unit.x + 30, unit.y) || !isPointInWater(unit.x - 30, unit.y) ||
            !isPointInWater(unit.x, unit.y + 30) || !isPointInWater(unit.x, unit.y - 30);
        const stoppedMoving = unit.state !== 'moving' || (unit.path === null && unit.targetX === undefined);

        if (closeToLand || stoppedMoving) {
            disembarkCargoNearShore(unit);
            unit._pendingDisembark = false;
        }
    }

    // NEW EMBARK SYSTEM: When moving toward a transport, check for automatic embark
    if (unit.embarkTargetId && unit.state === 'moving' && !GAME_CONFIG.units[unit.type]?.vessel) {
        const transport = typeof findUnitById === 'function'
            ? findUnitById(unit.embarkTargetId)
            : [...gameState.units, ...gameState.enemyUnits].find(u => u.id === unit.embarkTargetId && isTransport(u));
        if (transport && isTransport(transport)) {
            const dist = Math.hypot(unit.x - transport.x, unit.y - transport.y);
            const capacity = GAME_CONFIG.units[transport.type].capacity || 0;
            const currentCargo = (transport.cargo || []).length;

            // Auto-embark when close enough and there's space
            if (dist <= 30 && currentCargo < capacity) {
                // Remove from active units and add to transport cargo
                unit.state = 'embarked';
                unit.embarkedIn = transport.id;
                transport.cargo = transport.cargo || [];
                transport.cargo.push(unit);

                // Remove unit from its active owner container
                const unitContainer = getUnitContainerForPlayer(unit.player);
                const unitIndex = unitContainer.indexOf(unit);
                if (unitIndex > -1) {
                    unitContainer.splice(unitIndex, 1);
                }

                // Clean up DOM overlay if exists
                if (unit._domGif && unit._domGif.parentNode) {
                    unit._domGif.parentNode.removeChild(unit._domGif);
                    unit._domGif = null;
                }

                return; // Unit is now embarked, stop processing
            }
        } else {
            unit.embarkTargetId = null; // Transport no longer exists
        }
    }
    if (unit.type === 'fishingBoat') {
        const inWater = isPointInWater(unit.x, unit.y);
        if (unit.state !== 'moving') {
            if (inWater) {
                unit.state = 'fishing';
                unit.gatherType = 'food';
                unit.gatheredAmount = (unit.gatheredAmount || 0) + (config.gatherRate || 2.5) * getGatherMultiplier(unit, 'food') * (deltaTime / 1000);
                if (unit.gatheredAmount >= carryCapacity) {
                    getResourcesForPlayer(unit.player).food += unit.gatheredAmount;
                    if (typeof SFX !== 'undefined' && isLocalPlayerEntity(unit)) SFX.resourceDeposit();
                    if (isLocalPlayerEntity(unit)) showNotification(`+${Math.floor(unit.gatheredAmount)} food (fishing)`);
                    unit.gatheredAmount = 0;
                }
            } else {
                // Fishing boat is on land - use pathfinding to return to water
                const nearestWater = typeof findNearestWaterPoint === 'function' ? findNearestWaterPoint(unit.x, unit.y) :
                    gameState.worldObjects.find(obj => obj.type === 'water');
                if (nearestWater) {
                    const tx = nearestWater.width ? Math.max(nearestWater.x, Math.min(unit.x, nearestWater.x + nearestWater.width)) : nearestWater.x;
                    const ty = nearestWater.height ? Math.max(nearestWater.y, Math.min(unit.y, nearestWater.y + nearestWater.height)) : nearestWater.y;
                    // Use pathfinding instead of direct movement to respect terrain
                    setUnitDestination(unit, tx, ty);
                }
            }
        }
    }
    if (unit.state === 'moving') {
        if (unit.targetX !== undefined && unit.targetY !== undefined) {
            // Check if we have a path and use pathfinding
            if (unit.path && unit.path.length > 0) {
                if (takeLeg(unit, unit.path)) return;
                const waypoint = getNextWaypoint(unit);
                if (waypoint) {
                    let dx = waypoint.x - unit.x;
                    let dy = waypoint.y - unit.y;
                    let distance = Math.hypot(dx, dy);
                    // LOS-skip: if we can see farther ahead, pop current waypoint(s)
                    if (!pathfindingGrid?.useGroundPlans && unit.path.length > 1) {
                        const index = Math.min(2, unit.path.length - 1);
                        const far = unit.path[index];
                        if (hasLOSForUnit(unit.x, unit.y, far.x, far.y, unit)) {
                            unit.path.splice(0, index);
                            dx = far.x - unit.x;
                            dy = far.y - unit.y;
                            distance = Math.hypot(dx, dy);
                        }
                    }

                    if (distance > 2) {
                        const moveSpeed = config.speed;
                        // Smooth steering especially for vessels
                        if (!!GAME_CONFIG.units[unit.type]?.vessel) {
                            const prevDirX = unit._dirX ?? 0;
                            const prevDirY = unit._dirY ?? 0;
                            const dirX = dx / distance;
                            const dirY = dy / distance;
                            const blend = 0.15; // lower = smoother turns
                            const sdx = prevDirX * (1 - blend) + dirX * blend;
                            const sdy = prevDirY * (1 - blend) + dirY * blend;
                            const sm = Math.hypot(sdx, sdy) || 1;
                            dx = sdx / sm * distance;
                            dy = sdy / sm * distance;
                            unit._dirX = sdx / sm;
                            unit._dirY = sdy / sm;
                        }
                        const dirX = dx / distance;
                        const dirY = dy / distance;
                        const newX = unit.x + dirX * moveSpeed;
                        const newY = unit.y + dirY * moveSpeed;

                        // STRICT TERRAIN VALIDATION - prevent any illegal movement
                        const isValidMove = canTakeNavigationStep(unit, newX, newY);

                        // Allow passing through units: ignore unit collisions here, only block on terrain/buildings/water
                        if (isValidMove && !isPositionOccupied(newX, newY, unit, 8, true)) {
                            unit.x = newX;
                            unit.y = newY;
                            applyUnitSeparation(unit); // keep spacing while moving
                        } else {
                            // Try slight variations if main path is blocked by a unit (but still validate terrain)
                            // Wide turns let a soldier slide right round a trunk or a wall corner.
                            const alternativeAngles = onAuthoredMap() ? [-0.2, 0.2, -0.4, 0.4, -0.7, 0.7, -1.1, 1.1, -1.5, 1.5] : [-0.2, 0.2, -0.4, 0.4];
                            let moved = false;

                            for (const angleOffset of alternativeAngles) {
                                const adjustedAngle = Math.atan2(dy, dx) + angleOffset;
                                const altX = unit.x + Math.cos(adjustedAngle) * moveSpeed;
                                const altY = unit.y + Math.sin(adjustedAngle) * moveSpeed;

                                // Always validate terrain first; ignore unit collisions to allow passing
                                if (canTakeNavigationStep(unit, altX, altY) && !isPositionOccupied(altX, altY, unit, 8, true)) {
                                    unit.x = altX;
                                    unit.y = altY;
                                    moved = true;
                                    applyUnitSeparation(unit);
                                    break;
                                }
                            }

                            // Axis-aligned corner slide: try x-only then y-only step
                            if (!moved) {
                                const sx = unit.x + dirX * moveSpeed;
                                const sy = unit.y;
                                if (canTakeNavigationStep(unit, sx, sy) && !isPositionOccupied(sx, sy, unit, 8, true)) {
                                    unit.x = sx; moved = true; applyUnitSeparation(unit);
                                } else {
                                    const sy2 = unit.y + dirY * moveSpeed;
                                    const sx2 = unit.x;
                                    if (canTakeNavigationStep(unit, sx2, sy2) && !isPositionOccupied(sx2, sy2, unit, 8, true)) {
                                        unit.y = sy2; moved = true; applyUnitSeparation(unit);
                                    }
                                }
                            }

                            // If still blocked, try to recalculate path
                            if (!moved) {
                                unit.pathRecalculateTimer = (unit.pathRecalculateTimer || 0) + deltaTime;
                                if (unit.pathRecalculateTimer > 2000) { // Recalculate every 2 seconds if stuck
                                    setUnitDestination(unit, unit.targetX, unit.targetY);
                                    unit.pathRecalculateTimer = 0;
                                }
                                // Avoid micro-sliding into buildings: only nudge if terrain allows
                                const sx = unit.x + (dx / distance) * (moveSpeed * 0.1);
                                const sy = unit.y + (dy / distance) * (moveSpeed * 0.1);
                                if (canTakeNavigationStep(unit, sx, sy)) {
                                    unit.x = sx;
                                    unit.y = sy;
                                    applyUnitSeparation(unit);
                                }
                            }
                        }
                    }
                    // Progress-based stuck detection with escalating recovery
                    const progNow = Date.now();
                    if (!unit._moveProg) unit._moveProg = { t: progNow, x: unit.x, y: unit.y };
                    if (!unit._stuckCount) unit._stuckCount = 0;
                    const dprog = Math.hypot(unit.x - unit._moveProg.x, unit.y - unit._moveProg.y);
                    if (progNow - unit._moveProg.t > 1200) {
                        if (dprog < 4) {
                            unit._stuckCount++;
                            if (unit._stuckCount <= 2) {
                                // Normal recalc
                                setUnitDestination(unit, unit.targetX, unit.targetY);
                            } else if (unit._stuckCount === 3) {
                                // Try offset destinations
                                const offsets = [32, -32];
                                let unstuck = false;
                                for (const ox of offsets) {
                                    for (const oy of offsets) {
                                        if (setUnitDestination(unit, unit.targetX + ox, unit.targetY + oy)) {
                                            unstuck = true;
                                            break;
                                        }
                                    }
                                    if (unstuck) break;
                                }
                                if (!unstuck) setUnitDestination(unit, unit.targetX, unit.targetY);
                            } else {
                                const retryX = unit.requestedTargetX ?? unit.targetX;
                                const retryY = unit.requestedTargetY ?? unit.targetY;
                                if (!nudgeUnitTowardOpenGround(unit) && !relocateUnitToPathableGround(unit)) {
                                    unit.path = null;
                                    unit.pathfindingFailed = true;
                                    unit.pathRetryTimer = 800;
                                }
                                if (Number.isFinite(retryX) && Number.isFinite(retryY)) {
                                    setUnitDestination(unit, retryX, retryY);
                                }
                                unit._stuckCount = Math.min(unit._stuckCount, 2);
                            }
                        } else {
                            // Making progress — reset stuck counter
                            unit._stuckCount = 0;
                        }
                        unit._moveProg = { t: progNow, x: unit.x, y: unit.y };
                    }
                } else {
                    // Reached destination
                    if (unit._repathAfterEscape) {
                        const retry = unit._repathAfterEscape;
                        unit._repathAfterEscape = null;
                        unit.path = null;
                        unit.pathfindingFailed = false;
                        setUnitDestination(unit, retry.x, retry.y);
                        return;
                    }
                    // The route ends where the unit can get to. If the goal is a few steps on, walk
                    // them; if it lies up a cliff or over water, this is as near as one can come.
                    const rest = Math.hypot(unit.targetX - unit.x, unit.targetY - unit.y);
                    if (rest > 3 && rest < 48 && pathfinder.hasTerrainFootprintLineOfSight(unit.x, unit.y, unit.targetX, unit.targetY, unit)) {
                        unit.path = null;
                        return;
                    }
                    unit.state = 'idle';
                    unit._dirX = 0; unit._dirY = 0;
                    unit.targetX = undefined;
                    unit.targetY = undefined;
                    unit.requestedTargetX = undefined;
                    unit.requestedTargetY = undefined;
                    unit.path = null;
                    spreadIdleUnits(unit); // Spread out if too close to other idle units
                }
            } else {
                // Fallback to original movement system if no path or pathfinding failed
                if (unit.pathfindingFailed) {
                    nudgeUnitTowardOpenGround(unit);
                    unit.pathRetryTimer = (unit.pathRetryTimer || 0) + deltaTime;
                    if (unit.pathRetryTimer > 700) {
                        unit.pathRetryTimer = 0;
                        unit.pathfindingFailed = false;
                        setUnitDestination(unit,
                            unit.requestedTargetX ?? unit.targetX,
                            unit.requestedTargetY ?? unit.targetY);
                    }
                    return;
                }
                let dx = unit.targetX - unit.x;
                let dy = unit.targetY - unit.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                // A group can have several units assigned to the same grid cell.
                // Once another unit has claimed the target area, let this unit
                // settle at the nearest legal free point instead of orbiting it.
                const crowdedArrival = hasUnitNearTarget(unit, unit.targetX, unit.targetY);
                const arrivalDistance = crowdedArrival
                    ? getUnitSeparationDistance(unit)
                    : 2;
                if (distance > arrivalDistance) {
                    const moveSpeed = config.speed;
                    // Smooth steering for vessels
                    if (!!GAME_CONFIG.units[unit.type]?.vessel) {
                        const prevDirX = unit._dirX ?? 0;
                        const prevDirY = unit._dirY ?? 0;
                        const dirX = dx / distance;
                        const dirY = dy / distance;
                        const blend = 0.15;
                        const sdx = prevDirX * (1 - blend) + dirX * blend;
                        const sdy = prevDirY * (1 - blend) + dirY * blend;
                        const sm = Math.hypot(sdx, sdy) || 1;
                        dx = sdx / sm * distance;
                        dy = sdy / sm * distance;
                        unit._dirX = sdx / sm;
                        unit._dirY = sdy / sm;
                    }
                    const newX = unit.x + (dx / distance) * moveSpeed;
                    const newY = unit.y + (dy / distance) * moveSpeed;

                    // STRICT TERRAIN VALIDATION - prevent illegal movement through water/no-go zones
                    if (canTakeNavigationStep(unit, newX, newY) && !isPositionOccupied(newX, newY, unit, 8, true)) {
                        unit.x = newX;
                        unit.y = newY;
                        applyUnitSeparation(unit);
                    } else {
                        // Try alternative angles (always validate terrain first)
                        const alternativeAngles = [-0.3, 0.3, -0.6, 0.6, -0.9, 0.9];
                        let moved = false;

                        for (const angleOffset of alternativeAngles) {
                            const adjustedAngle = Math.atan2(dy, dx) + angleOffset;
                            const altX = unit.x + Math.cos(adjustedAngle) * moveSpeed;
                            const altY = unit.y + Math.sin(adjustedAngle) * moveSpeed;

                            if (canTakeNavigationStep(unit, altX, altY) && !isPositionOccupied(altX, altY, unit, 8, true)) {
                                unit.x = altX;
                                unit.y = altY;
                                moved = true;
                                applyUnitSeparation(unit);
                                break;
                            }
                        }

                        if (!moved) {
                            // If still stuck, try pathfinding
                            if (!unit.pathfindingFailed) {
                                setUnitDestination(unit, unit.targetX, unit.targetY);
                            } else {
                                // Ultimate fallback - minimal movement (respect terrain)
                                const fx = unit.x + (dx / distance) * (moveSpeed * 0.2);
                                const fy = unit.y + (dy / distance) * (moveSpeed * 0.2);
                                if (canTakeNavigationStep(unit, fx, fy)) {
                                    unit.x = fx;
                                    unit.y = fy;
                                    applyUnitSeparation(unit);
                                } else if (!nudgeUnitTowardOpenGround(unit)) {
                                    // Genuinely walled in and unable to shuffle:
                                    // retry the full path periodically instead of
                                    // burning CPU on a hopeless direct step.
                                    unit.pathRetryTimer = (unit.pathRetryTimer || 0) + deltaTime;
                                    if (unit.pathRetryTimer > 1000) {
                                        unit.pathRetryTimer = 0;
                                        unit.pathfindingFailed = false;
                                        setUnitDestination(unit,
                                            unit.requestedTargetX ?? unit.targetX,
                                            unit.requestedTargetY ?? unit.targetY);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // Reached destination
                    if (unit._repathAfterEscape) {
                        const retry = unit._repathAfterEscape;
                        unit._repathAfterEscape = null;
                        unit.path = null;
                        unit.pathfindingFailed = false;
                        setUnitDestination(unit, retry.x, retry.y);
                        return;
                    }
                    if (distance <= 2 && validateTerrainMovement(unit, unit.targetX, unit.targetY)) {      // the last short step
                        unit.x = unit.targetX;
                        unit.y = unit.targetY;
                    }
                    unit.state = 'idle';
                    unit._dirX = 0; unit._dirY = 0;
                    unit.targetX = undefined;
                    unit.targetY = undefined;
                    unit.requestedTargetX = undefined;
                    unit.requestedTargetY = undefined;
                    unit.path = null;
                }
            }
        }
    } else if (unit.state === 'attacking') {
        const target = unit.target;
        const bombardPoint = unit.bombardPoint;
        const post = unit.autoDefensePost;
        const outsideGuard = post && target &&
            Math.max(getCombatDistance(post, unit), getCombatDistance(post, target)) > getDefenseRadius(config) + 160;
        const losesTarget = target && ((post || gameState.civilizations) ? !canFactionSeeEntity(unit.player, target)
            : isLocalPlayerEntity(unit) && !canPlayerSeeEntity(target, true));
        if (!bombardPoint && (!isUnitOnBattlefield(target) || losesTarget || outsideGuard)) {
            finishUnitAttack(unit, config, outsideGuard);
            return;
        }
        if (hunting && Wildlife.losesHeart(unit, deltaTime)) {
            finishUnitAttack(unit, config, true);
            return;
        }
        const buildingTarget = !!(target?.width && target?.height);
        const groundPlan = buildingTarget && getBuildingGroundParts(target);
        const attackPoint = buildingTarget ? closestBuildingGroundPoint(unit.x, unit.y, target) : bombardPoint || target;
        const tx = attackPoint.x;
        const ty = attackPoint.y;
        const dx = tx - unit.x;
        const dy = ty - unit.y;
        const distance = Math.hypot(dx, dy);
        const blockedShot = (post || gameState.civilizations) && config.attackRange > 64 &&
            unit.type !== 'warship' && distance <= config.attackRange && !hasGroundLineOfFire(unit, attackPoint);
        if (distance > config.attackRange || blockedShot) {
            const startX = unit.x;
            const startY = unit.y;
            // Use pathfinding for approaching targets when attacking
            unit.attackPathTimer = (unit.attackPathTimer || 0) + deltaTime;
            // Game turns and doubles back: with open ground between them, run straight at it.
            const runsAt = hunting && distance < 320 && pathfinder?.hasTerrainFootprintLineOfSight(unit.x, unit.y, tx, ty, unit);
            if (runsAt) unit.attackPath = null;
            const needsAttackPath = !runsAt && (!unit.attackPath || unit.attackPath.length === 0);
            const attackRetryDelay = hunting ? 600 : unit.attackPathFailed ? (unit.attackPathRetryDelay || 4500) : 0;
            const targetMoved = unit.attackPathGoal && getCombatDistance(unit.attackPathGoal, attackPoint) > 48;
            if ((needsAttackPath && unit.attackPathTimer >= attackRetryDelay) ||
                (!needsAttackPath && !runsAt && unit.attackPathTimer > (targetMoved ? 800 : 3000))) {
                let approach = groundPlan && !config.vessel ? getDropOffPointOutside(unit, target,
                    Math.max(getTerrainClearanceRadius(unit) + 3, Math.min(64, config.attackRange * 0.65))) : attackPoint;
                if (config.vessel) {
                    // Aim for a firing position on this side of the target first.
                    const approachFraction = 1 - config.attackRange * 0.8 / distance;
                    const firingPosition = { x: unit.x + dx * approachFraction, y: unit.y + dy * approachFraction };
                    if (validateTerrainMovement(unit, firingPosition.x, firingPosition.y)) approach = firingPosition;
                }
                const nextPath = findPath(unit.x, unit.y, approach.x, approach.y, unit, hunting);
                unit.attackPath = nextPath?.slice(1);
                unit.attackPathGoal = { x: tx, y: ty };
                unit.attackPathTimer = 0;
                unit.attackPathFailed = !unit.attackPath?.length;
                if (unit.attackPathFailed) {
                    unit.attackPathFailCount = (unit.attackPathFailCount || 0) + 1;
                    unit.attackPathRetryDelay = hunting ? 700 : Math.min(15000, 3500 + unit.attackPathFailCount * 2200) + Math.random() * 1200;
                } else {
                    unit.attackPathFailCount = 0;
                    unit.attackPathRetryDelay = 0;
                }
            }

            while (unit.attackPath?.length > 1 &&
                getCombatDistance(unit, unit.attackPath[0]) < 18 && canAdvanceWaypoint(unit, unit.attackPath)) {
                unit.attackPath.shift();
            }
            if (unit.attackPath?.length > 1 && !pathfindingGrid?.useGroundPlans) {
                const index = Math.min(2, unit.attackPath.length - 1);
                const far = unit.attackPath[index];
                if (hasLOSForUnit(unit.x, unit.y, far.x, far.y, unit)) unit.attackPath.splice(0, index);
            }
            if (takeLeg(unit, unit.attackPath)) return;
            if (unit.attackPath?.length) {
                const waypoint = unit.attackPath[0];
                const waypointDx = waypoint.x - unit.x;
                const waypointDy = waypoint.y - unit.y;
                const waypointDistance = Math.hypot(waypointDx, waypointDy);

                if (waypointDistance > 2) {
                    const dirX = waypointDx / waypointDistance;
                    const dirY = waypointDy / waypointDistance;
                    const tentativeX = unit.x + dirX * config.speed;
                    const tentativeY = unit.y + dirY * config.speed;

                    // Add terrain validation for attacking units
                    const isValidMove = canTakeNavigationStep(unit, tentativeX, tentativeY);

                    if (isValidMove && !isPositionOccupied(tentativeX, tentativeY, unit, 12, true)) {
                        unit.x = tentativeX;
                        unit.y = tentativeY;
                    } else {
                        // Try slight angle variations for immediate obstacles
                        const alternativeAngles = [-0.3, 0.3, -0.6, 0.6];
                        let moved = false;

                        for (const angleOffset of alternativeAngles) {
                            const adjustedAngle = Math.atan2(waypointDy, waypointDx) + angleOffset;
                            const altX = unit.x + Math.cos(adjustedAngle) * config.speed;
                            const altY = unit.y + Math.sin(adjustedAngle) * config.speed;

                            const isValidAltMove = canTakeNavigationStep(unit, altX, altY);

                            if (isValidAltMove && !isPositionOccupied(altX, altY, unit, 12, true)) {
                                unit.x = altX;
                                unit.y = altY;
                                moved = true;
                                break;
                            }
                        }

                        if (!moved) {
                            // Axis slide
                            const sx = unit.x + dirX * config.speed;
                            if (canTakeNavigationStep(unit, sx, unit.y) && !isPositionOccupied(sx, unit.y, unit, 12, true)) {
                                unit.x = sx; moved = true;
                            } else {
                                const sy = unit.y + dirY * config.speed;
                                if (canTakeNavigationStep(unit, unit.x, sy) && !isPositionOccupied(unit.x, sy, unit, 12, true)) {
                                    unit.y = sy; moved = true;
                                }
                            }
                        }
                        if (!moved) {
                            // Force recalculate path if completely stuck
                            unit.attackPath = null;
                            unit.attackPathTimer = 0;
                            unit.attackPathFailed = true;
                            unit.attackPathRetryDelay = 750 + Math.random() * 750;
                        }
                    }
                } else {
                    unit.attackPath.shift();
                }
            } else {
                // Fallback to direct movement if pathfinding fails
                const aim = hunting && !runsAt ? Wildlife.track(unit) : attackPoint;
                const aimDistance = aim === attackPoint ? distance : Math.hypot(aim.x - unit.x, aim.y - unit.y) || 1;
                const tentativeX = unit.x + (aim.x - unit.x) / aimDistance * config.speed;
                const tentativeY = unit.y + (aim.y - unit.y) / aimDistance * config.speed;

                const isValidMove = canTakeNavigationStep(unit, tentativeX, tentativeY);

                if (isValidMove && !isPositionOccupied(tentativeX, tentativeY, unit, 12, true)) {
                    unit.x = tentativeX;
                    unit.y = tentativeY;
                }
            }
            if (post || bombardPoint) {
                const moved = Math.hypot(unit.x - startX, unit.y - startY) > 0.2;
                unit.attackStallMs = moved ? 0 : (unit.attackStallMs || 0) + deltaTime;
                if (unit.attackStallMs >= 2400) finishUnitAttack(unit, config, true);
            }
        } else {
            if (unit.attackPathGoal || unit.attackStallMs) resetAttackPath(unit);
            const combatTime = gameState.gameTime ?? Date.now();
            if (unit.lastAttack == null || combatTime - unit.lastAttack >= (config.reloadMs || 1000)) {
                unit.lastAttack = combatTime;
                const hasProjectile = typeof ProjectileSystem !== 'undefined' &&
                    ProjectileSystem.getProjectileType(unit.type, unit.player);

                if (hasProjectile) {
                    ProjectileSystem.spawn(unit, target, attackPoint);
                    if (typeof SFX !== 'undefined' && canPlayerSeeEntity(unit)) {
                        if (unit.type === 'catapult' || unit.type === 'ballista' || unit.type === 'warship') {
                            SFX.siegeFire();
                        } else {
                            SFX.arrowFire();
                        }
                    }
                    if (bombardPoint) finishUnitAttack(unit, config);
                } else if (target) {
                    const damage = strikeInMelee(unit, target, config);
                    if (typeof ParticleSystem !== 'undefined') {
                        if (buildingTarget) ParticleSystem.emitMasonryChips(attackPoint.x, attackPoint.y);
                    }
                    if (typeof SFX !== 'undefined' && canPlayerSeeEntity(unit)) SFX.swordHit();
                    if (typeof ParticleSystem !== 'undefined' && !buildingTarget) {
                        ParticleSystem.emitHitSpark(target.x, target.y);
                    }
                    if (target.health <= 0 && unit.target === target) finishUnitAttack(unit, config);
                }
            }
        }
    } else if (unit.state === 'gathering' && unit.targetResource) {
        if (!(unit.targetResource.amount > 0)) {
            unit.gatheredAmount = 0;
            moveToNextResource(unit, unit.targetResource, unit.gatherType || unit.targetResource.resourceType);
            return;
        }
        if (unit.workSpotOf !== unit.targetResource.id && onAuthoredMap() && !takeWorkSpot(unit)) return;
        const targetX = unit.targetResource.x + unit.targetResource.width / 2 + (unit.gatherOffset?.dx || 0);
        const targetY = unit.targetResource.y + unit.targetResource.height / 2 + (unit.gatherOffset?.dy || 0);
        const dx = targetX - unit.x;
        const dy = targetY - unit.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        // Walk right up to the spot; once at work, a shove from a neighbour is no reason to stop.
        const nearby = distance < 34;
        unit.workWait = nearby && !unit.atWork ? (unit.workWait || 0) + deltaTime : 0;
        if (distance <= 7 || (nearby && unit.workWait > 900)) unit.atWork = true;
        else if (!nearby) unit.atWork = false;
        if (onAuthoredMap() ? !unit.atWork : distance > 20) {
            // Use pathfinding for approaching resources
            unit.gatherPathTimer = (unit.gatherPathTimer || 0) + deltaTime;
            // The last steps beside a trunk or boulder are too tight for the grid: walk them straight.
            const straight = distance < 80 && pathfinder?.hasTerrainFootprintLineOfSight(unit.x, unit.y, targetX, targetY, unit);
            if (straight) unit.gatherPath = null;
            const needsGatherPath = !straight && (!unit.gatherPath || unit.gatherPath.length === 0);
            const gatherRetryDelay = unit.gatherPathFailed ? (unit.gatherPathRetryDelay || 1800) : 0;
            if (!straight && ((needsGatherPath && unit.gatherPathTimer >= gatherRetryDelay) ||
                (!needsGatherPath && unit.gatherPathTimer > 2000))) {
                const nextPath = findPath(unit.x, unit.y, targetX, targetY, unit);
                unit.gatherPath = nextPath;
                unit.gatherPathTimer = 0;
                unit.gatherPathFailed = !(nextPath && nextPath.length > 0);
                if (unit.gatherPathFailed) {
                    unit.gatherPathFailCount = (unit.gatherPathFailCount || 0) + 1;
                    unit.gatherPathRetryDelay = Math.min(7000, 1500 + unit.gatherPathFailCount * 900) + Math.random() * 500;
                    if (unit.gatherPathFailCount >= 3 && onAuthoredMap()) {
                        leaveResource(unit);
                        return;
                    }
                } else {
                    unit.gatherPathFailCount = 0;
                    unit.gatherPathRetryDelay = 0;
                }
            }

            if (takeLeg(unit, unit.gatherPath)) return;
            if (unit.gatherPath && unit.gatherPath.length > 0) {
                const waypoint = unit.gatherPath[0];
                const waypointDx = waypoint.x - unit.x;
                const waypointDy = waypoint.y - unit.y;
                const waypointDistance = Math.hypot(waypointDx, waypointDy);

                if (waypointDistance < 16 && canAdvanceWaypoint(unit, unit.gatherPath)) {
                    unit.gatherPath.shift();
                }

                if (waypointDistance > 2) {
                    // LOS skip for gather path
                    if (!pathfindingGrid?.useGroundPlans && unit.gatherPath.length > 1) {
                        const far = unit.gatherPath[Math.min(2, unit.gatherPath.length - 1)];
                        if (hasLOSForUnit(unit.x, unit.y, far.x, far.y, unit)) {
                            unit.gatherPath.shift();
                        }
                    }
                    let ddx = waypointDx, ddy = waypointDy, dd = waypointDistance;
                    if (!!GAME_CONFIG.units[unit.type]?.vessel) {
                        const prevDirX = unit._dirX ?? 0;
                        const prevDirY = unit._dirY ?? 0;
                        const dirX = ddx / dd;
                        const dirY = ddy / dd;
                        const blend = 0.15;
                        const sdx = prevDirX * (1 - blend) + dirX * blend;
                        const sdy = prevDirY * (1 - blend) + dirY * blend;
                        const sm = Math.hypot(sdx, sdy) || 1;
                        ddx = sdx / sm * dd;
                        ddy = sdy / sm * dd;
                        unit._dirX = sdx / sm;
                        unit._dirY = sdy / sm;
                    }
                    const dirX = ddx / dd, dirY = ddy / dd;
                    const newX = unit.x + dirX * config.speed;
                    const newY = unit.y + dirY * config.speed;

                    const isValidMove = canTakeNavigationStep(unit, newX, newY);

                    if (isValidMove && !isPositionOccupied(newX, newY, unit, 8, true)) {
                        unit.x = newX;
                        unit.y = newY;
                    } else {
                        const alternativeAngles = [-0.4, 0.4, -0.8, 0.8];
                        let moved = false;

                        for (const angleOffset of alternativeAngles) {
                            const adjustedAngle = Math.atan2(waypointDy, waypointDx) + angleOffset;
                            const altX = unit.x + Math.cos(adjustedAngle) * config.speed;
                            const altY = unit.y + Math.sin(adjustedAngle) * config.speed;

                            const isValidAltMove = canTakeNavigationStep(unit, altX, altY);

                            if (isValidAltMove && !isPositionOccupied(altX, altY, unit, 8, true)) {
                                unit.x = altX;
                                unit.y = altY;
                                moved = true;
                                break;
                            }
                        }

                        if (!moved) {
                            // Axis slide to get around corners
                            const sx = unit.x + dirX * config.speed;
                            if (canTakeNavigationStep(unit, sx, unit.y) && !isPositionOccupied(sx, unit.y, unit, 8, true)) {
                                unit.x = sx; moved = true;
                            } else {
                                const sy = unit.y + dirY * config.speed;
                                if (canTakeNavigationStep(unit, unit.x, sy) && !isPositionOccupied(unit.x, sy, unit, 8, true)) {
                                    unit.y = sy; moved = true;
                                }
                            }
                        }
                        if (!moved) {
                            unit.gatherPath = null; // Recalculate path
                            unit.gatherPathTimer = 0;
                            unit.gatherPathFailed = true;
                            unit.gatherPathRetryDelay = 750 + Math.random() * 750;
                        }
                    }
                }
            } else {
                // Fallback to direct movement
                const newX = unit.x + (dx / distance) * config.speed;
                const newY = unit.y + (dy / distance) * config.speed;

                const isValidMove = canTakeNavigationStep(unit, newX, newY);

                if (isValidMove && !isPositionOccupied(newX, newY, unit, 8, true)) {
                    unit.x = newX;
                    unit.y = newY;
                } else {
                    const alternativeAngles = [-0.5, 0.5, -1, 1];
                    let moved = false;

                    for (const angleOffset of alternativeAngles) {
                        const adjustedAngle = Math.atan2(dy, dx) + angleOffset;
                        const altX = unit.x + Math.cos(adjustedAngle) * config.speed;
                        const altY = unit.y + Math.sin(adjustedAngle) * config.speed;

                        const isValidAltMove = canTakeNavigationStep(unit, altX, altY);

                        if (isValidAltMove && !isPositionOccupied(altX, altY, unit, 8, true)) {
                            unit.x = altX;
                            unit.y = altY;
                            moved = true;
                            break;
                        }
                    }

                    if (!moved) {
                        // Respect terrain when nudging to avoid stalling
                        const gx = unit.x + (dx / distance) * (config.speed * 0.3);
                        const gy = unit.y + (dy / distance) * (config.speed * 0.3);
                        if (canTakeNavigationStep(unit, gx, gy)) {
                            unit.x = gx;
                            unit.y = gy;
                        }
                    }
                }
            }
        } else {
            const gathered = Math.min((unit.gatheredAmount || 0) + deltaTime / 1000 * config.gatherRate * getGatherMultiplier(unit, unit.gatherType),
                unit.targetResource.amount, carryCapacity);
            unit.gatheredAmount = gathered;

            if (gathered >= unit.targetResource.amount || gathered >= carryCapacity) {
                takeFromResource(unit.targetResource, unit.gatheredAmount);
                unit.atWork = false;
                unit.closedResources = null;

                unit.state = 'returning';
                unit.gatherStartTime = null;
                unit.gatherPath = null;
                unit.gatherPathTimer = 0;
                unit.gatherPathFailed = false;
                unit.gatherPathFailCount = 0;
                unit.gatherPathRetryDelay = 0;
                unit.returnPath = null;
                unit.returnPathTimer = 0;
                unit.returnPathFailed = false;
                unit.returnPathFailCount = 0;
                unit.returnPathRetryDelay = 0;
                // Keep a handle to resume the exact same resource afterwards
                unit.returnResource = unit.targetResource;
                unit.returnGatherOffset = unit.gatherOffset;
                // Select one pathable receiving point and keep it stable for
                // this delivery. Recomputing a point from the unit's current
                // position makes the target chase the villager around corners.
                planNearestDelivery(unit);
            }
        }
    } else if (unit.state === 'returning') {
        // Keep one stable, pathable delivery plan until the carrier arrives.
        const home = getDeliveryBuilding(unit);
        let targetX = unit.dropOffX;
        let targetY = unit.dropOffY;

        if (targetX === undefined || targetY === undefined) {
            // No valid target; fail-safe: finish delivery immediately
            if (unit.gatheredAmount > 0 && unit.gatherType) {
                const resources = getResourcesForPlayer(unit.player);
                resources[unit.gatherType] = (resources[unit.gatherType] || 0) + unit.gatheredAmount;
                if (typeof SFX !== 'undefined' && isLocalPlayerEntity(unit)) SFX.resourceDeposit();
                if (isLocalPlayerEntity(unit)) showNotification(`+${Math.floor(unit.gatheredAmount)} ${unit.gatherType}`);
            }
            const lastGatherType = unit.gatherType;
            unit.gatheredAmount = 0;
            unit.gatherType = null;
            unit.dropOffX = undefined;
            unit.dropOffY = undefined;
            unit.dropSide = undefined;
            unit.returnPlanBuildingId = undefined;
            unit._returnStuckTime = 0;
            unit._returnLastX = undefined;
            unit._returnLastY = undefined;
            unit.returnPath = null;
            unit.returnPathTimer = 0;
            unit.returnPathFailed = false;
            unit.returnPathFailCount = 0;
            unit.returnPathRetryDelay = 0;
            unit.state = 'idle';
            spreadIdleUnits(unit);
            const nearbyResource = findNearestResource(unit, lastGatherType || 'food');
            if (nearbyResource && nearbyResource.amount > 0) {
                unit.state = 'gathering';
                unit.targetResource = nearbyResource;
                unit.gatherType = lastGatherType || nearbyResource.resourceType;
                unit.gatherPath = null;
                unit.gatherPathTimer = 0;
                unit.gatherPathFailed = false;
                unit.gatherPathFailCount = 0;
                unit.gatherPathRetryDelay = 0;
                const angle = Math.random() * Math.PI * 2;
                const r = 18 + Math.random() * 10;
                unit.gatherOffset = { dx: Math.cos(angle) * r, dy: Math.sin(angle) * r };
                unit.workSpotOf = null;
            }
            return;
        }

        if (home && isValidResourceDeliveryPosition(unit, home)) {
            targetX = unit.x;
            targetY = unit.y;
        }
        monitorResourceDeliveryProgress(unit, home, deltaTime);
        const dx = targetX - unit.x;
        const dy = targetY - unit.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Consider delivery successful when within a generous radius of the nearest edge
        const depositRadius = 16; // pixels, a bit more generous
        if (distance > depositRadius) {
            // Try to use a path when available (recompute periodically)
            unit.returnPathTimer = (unit.returnPathTimer || 0) + deltaTime;
            const needsReturnPath = !unit.returnPath || unit.returnPath.length === 0;
            const returnRetryDelay = unit.returnPathFailed ? (unit.returnPathRetryDelay || 1800) : 0;
            if ((needsReturnPath && unit.returnPathTimer >= returnRetryDelay) ||
                (!needsReturnPath && unit.returnPathTimer > 2000)) {
                const nextPath = findPath(unit.x, unit.y, targetX, targetY, unit);
                unit.returnPath = nextPath;
                unit.returnPathTimer = 0;
                unit.returnPathFailed = !(nextPath && nextPath.length > 0);
                if (unit.returnPathFailed) {
                    unit.returnPathFailCount = (unit.returnPathFailCount || 0) + 1;
                    unit.returnPathRetryDelay = Math.min(7000, 1500 + unit.returnPathFailCount * 900) + Math.random() * 500;
                } else {
                    unit.returnPathFailCount = 0;
                    unit.returnPathRetryDelay = 0;
                }
            }

            if (takeLeg(unit, unit.returnPath)) return;
            if (unit.returnPath && unit.returnPath.length > 0) {
                const waypoint = unit.returnPath[0];
                const wx = waypoint.x - unit.x;
                const wy = waypoint.y - unit.y;
                const wd = Math.hypot(wx, wy);
                if (wd < 16 && canAdvanceWaypoint(unit, unit.returnPath)) {
                    unit.returnPath.shift();
                }
                if (wd > 2) {
                    // LOS skip for return path
                    if (!pathfindingGrid?.useGroundPlans && unit.returnPath.length > 1) {
                        const far = unit.returnPath[Math.min(2, unit.returnPath.length - 1)];
                        if (hasLOSForUnit(unit.x, unit.y, far.x, far.y, unit)) {
                            unit.returnPath.shift();
                        }
                    }
                    const dirX = wx / wd, dirY = wy / wd;
                    const nx = unit.x + dirX * config.speed;
                    const ny = unit.y + dirY * config.speed;
                    const ok = canTakeNavigationStep(unit, nx, ny);
                    if (ok && !isPositionOccupied(nx, ny, unit, 8, true)) {
                        unit.x = nx; unit.y = ny;
                    } else {
                        // slight alternatives
                        const alternatives = [-0.4, 0.4];
                        let moved = false;
                        for (const off of alternatives) {
                            const ang = Math.atan2(wy, wx) + off;
                            const ax = unit.x + Math.cos(ang) * config.speed;
                            const ay = unit.y + Math.sin(ang) * config.speed;
                            if (canTakeNavigationStep(unit, ax, ay) && !isPositionOccupied(ax, ay, unit, 8, true)) {
                                unit.x = ax; unit.y = ay; moved = true; break;
                            }
                        }
                        if (!moved) {
                            // axis slide
                            const sx = unit.x + dirX * config.speed;
                            if (canTakeNavigationStep(unit, sx, unit.y) && !isPositionOccupied(sx, unit.y, unit, 8, true)) {
                                unit.x = sx; moved = true;
                            } else {
                                const sy = unit.y + dirY * config.speed;
                                if (canTakeNavigationStep(unit, unit.x, sy) && !isPositionOccupied(unit.x, sy, unit, 8, true)) {
                                    unit.y = sy; moved = true;
                                }
                            }
                        }
                        if (!moved) {
                            unit.returnPath = null;
                            unit.returnPathTimer = 0;
                            unit.returnPathFailed = true;
                            unit.returnPathRetryDelay = 750 + Math.random() * 750;
                        }
                    }
                }
            } else {
                // Fallback direct step towards nearest edge
                const newX = unit.x + (dx / distance) * config.speed;
                const newY = unit.y + (dy / distance) * config.speed;
                const isValidMove = canTakeNavigationStep(unit, newX, newY);
                if (isValidMove && !isPositionOccupied(newX, newY, unit, 8, true)) {
                    unit.x = newX;
                    unit.y = newY;
                } else {
                    const alternativeAngles = [-0.5, 0.5];
                    let moved = false;
                    for (const angleOffset of alternativeAngles) {
                        const adjustedAngle = Math.atan2(dy, dx) + angleOffset;
                        const altX = unit.x + Math.cos(adjustedAngle) * config.speed;
                        const altY = unit.y + Math.sin(adjustedAngle) * config.speed;
                        const isValidAltMove = canTakeNavigationStep(unit, altX, altY);
                        if (isValidAltMove && !isPositionOccupied(altX, altY, unit, 8, true)) {
                            unit.x = altX;
                            unit.y = altY;
                            moved = true;
                            break;
                        }
                    }
                    if (!moved) {
                        const rx = unit.x + (dx / distance) * (config.speed * 0.3);
                        const ry = unit.y + (dy / distance) * (config.speed * 0.3);
                        if (canTakeNavigationStep(unit, rx, ry)) {
                            unit.x = rx;
                            unit.y = ry;
                        }
                    }
                }
            }
        } else {
            // Deposit resources
            if (unit.gatheredAmount > 0 && unit.gatherType) {
                const resources = getResourcesForPlayer(unit.player);
                resources[unit.gatherType] = (resources[unit.gatherType] || 0) + unit.gatheredAmount;
                if (typeof SFX !== 'undefined' && isLocalPlayerEntity(unit)) SFX.resourceDeposit();
                if (isLocalPlayerEntity(unit)) showNotification(`+${Math.floor(unit.gatheredAmount)} ${unit.gatherType}`);
            }

            const lastGatherType = unit.gatherType;

            unit.gatheredAmount = 0;
            unit.gatherType = null;
            unit.dropOffX = undefined;
            unit.dropOffY = undefined;
            unit.dropSide = undefined;
            unit.returnPlanBuildingId = undefined;
            unit._returnStuckTime = 0;
            unit._returnLastX = undefined;
            unit._returnLastY = undefined;
            unit.returnPath = null;
            unit.returnPathTimer = 0;
            unit.returnPathFailed = false;
            unit.returnPathFailCount = 0;
            unit.returnPathRetryDelay = 0;
            // Resume the SAME resource if it still has amount; else become idle
            const resumeRes = unit.returnResource;
            unit.returnResource = null;
            const resumeOffset = unit.returnGatherOffset;
            unit.returnGatherOffset = null;
            if (resumeRes && resumeRes.amount > 0) {
                unit.state = 'gathering';
                unit.targetResource = resumeRes;
                unit.gatherType = lastGatherType || resumeRes.resourceType;
                if (resumeOffset) unit.gatherOffset = resumeOffset;
                unit.gatherPath = null;
                unit.gatherPathTimer = 0;
                unit.gatherPathFailed = false;
                unit.gatherPathFailCount = 0;
                unit.gatherPathRetryDelay = 0;
            } else if (!resumeRes || !moveToNextResource(unit, resumeRes, lastGatherType || resumeRes.resourceType)) {
                unit.state = 'idle';
                spreadIdleUnits(unit);
            }
        }
    }
}

// Decide animation for units (GIFs animate in the DOM; this keeps state only)
function updateUnitAnimation(unit, deltaTime) {
    if (!unit.anim) {
        unit.anim = { action: 'idle', frame: 0, elapsed: 0, direction: 'south' };
    }
    // Basic movement-based state and direction (GIFs animate on their own in DOM)
    const dx = unit.x - (unit.prevX ?? unit.x);
    const dy = unit.y - (unit.prevY ?? unit.y);
    const moving = Math.hypot(dx, dy) > 0.2;
    const newAction = moving ? 'walk' : 'idle';
    if (unit.anim.action !== newAction) {
        unit.anim.action = newAction;
        unit.anim.elapsed = 0;
    }
    if (moving) {
        const angle = Math.atan2(dy, dx);
        const dirs = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
        const idx = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8; // 0..7
        unit.anim.direction = dirs[idx];
    }
    unit.anim.elapsed += deltaTime;
    unit.prevX = unit.x;
    unit.prevY = unit.y;
}

// Update unit animation state based on movement
function updateUnitAnimations() {
    gameState.units.forEach(unit => {
        if (!unit.anim) unit.anim = { action: 'idle', frame: 0 };

        // Update animation based on unit state
        if (unit.state === 'moving' && unit.targetX !== undefined && unit.targetY !== undefined) {
            unit.anim.action = 'walk';
        } else {
            unit.anim.action = 'idle';
        }
    });

    gameState.enemyUnits.forEach(unit => {
        if (!unit.anim) unit.anim = { action: 'idle', frame: 0 };

        // Simple enemy animation logic
        if (unit.state === 'moving') {
            unit.anim.action = 'walk';
        } else {
            unit.anim.action = 'idle';
        }
    });
}

function updateTrainingQueue(deltaTime) {
    // Process training per building: one unit at a time per building
    const allPlayerBuildings = getAllBuildings().filter(b => isHumanFaction(b));
    for (const b of allPlayerBuildings) {
        if (b.underConstruction) continue;
        if (!b.trainingQueue || b.trainingQueue.length === 0) continue;
        const population = getPopulationForPlayer(b.player);
        if (population.current >= population.max) continue;
        const t = b.trainingQueue[0];
        t.timeRemaining -= deltaTime;
        if (t.timeRemaining <= 0) {
            const newUnit = spawnUnit(t.type, b);
            if (newUnit && b.rallyPoint) {
                setUnitDestination(newUnit, b.rallyPoint.x, b.rallyPoint.y);
            }
            if (newUnit) {
                b.trainingQueue.shift();
            } else {
                // Keep completed training queued until population or deployment
                // space opens. Losing the unit or forcing an unsafe spawn both
                // feel worse than a paused queue.
                t.timeRemaining = 250;
            }
        }
    }
}

// Simple LOS check for a specific unit using terrain validator
function hasLOSForUnit(x0, y0, x1, y1, unit) {
    if (typeof pathfinder !== 'undefined' && pathfinder &&
        typeof pathfindingGrid !== 'undefined' && pathfindingGrid) {
        const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;
        const clearanceCells = pathfinder.getClearanceCellsForUnit(unit.type);
        return typeof pathfinder.hasComfortLineOfSight === 'function'
            ? pathfinder.hasComfortLineOfSight(x0, y0, x1, y1, isVessel, clearanceCells)
            : pathfinder.hasLineOfSight(x0, y0, x1, y1, isVessel, clearanceCells);
    }
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return true;
    const step = 8; // px sample
    const steps = Math.max(2, Math.ceil(dist / step));
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const sx = x0 + dx * t;
        const sy = y0 + dy * t;
        if (!validateTerrainMovement(unit, sx, sy)) return false;
        if (typeof isSpawnPathable === 'function' && !isSpawnPathable(sx, sy, unit)) return false;
    }
    return true;
}

// Minimum distance a spawn must keep from any building edge. It is not enough to
// merely satisfy validateTerrainMovement(): the A* grid quantises clearance to
// whole cells, so a unit can sit at a legal-but-tight offset whose grid cell is
// unwalkable — a spot it can occupy but cannot path out of. Reserve a full
// pathfinding cell beyond the terrain radius so every spawn starts on a cell A*
// will actually expand.
function getSpawnClearance(unitType) {
    const terrainRadius = typeof getTerrainClearanceRadius === 'function'
        ? getTerrainClearanceRadius(unitType)
        : 16;
    const cellSize = (typeof pathfindingGrid !== 'undefined' && pathfindingGrid)
        ? pathfindingGrid.cellSize
        : (GAME_CONFIG.pathfinding?.cellSize || 32);
    return terrainRadius + cellSize;
}

// True when the position sits on a grid cell A* can route through for this unit.
function isSpawnPathable(x, y, unitOrType) {
    const unit = typeof unitOrType === 'string' ? undefined : unitOrType;
    const unitType = unit?.type || unitOrType;
    if (typeof pathfindingGrid === 'undefined' || !pathfindingGrid || !pathfinder) return true;
    if (pathfindingGrid._dirty && onAuthoredMap()) updatePathfindingGrid();
    const cell = pathfindingGrid.worldToGrid(x, y);
    if (!pathfindingGrid.isValidCell(cell.x, cell.y)) return false;
    const isShip = !!GAME_CONFIG.units[unitType]?.vessel;
    const clearanceCells = pathfinder.getClearanceCellsForUnit(unitType);
    return pathfinder.isWalkable(cell.x, cell.y, isShip, clearanceCells, unit);
}

// Validate that a unit of unitType can safely exist and move from a position
function isValidSpawnPosition(x, y, unitType, buildingCenter) {
    const worldW = GAME_CONFIG.world.width;
    const worldH = GAME_CONFIG.world.height;
    const edgeMargin = 8; // treat world edges as no-go margin
    if (x < edgeMargin || y < edgeMargin || x > worldW - edgeMargin || y > worldH - edgeMargin) return false;

    // Terrain and collision checks
    const isVessel = !!GAME_CONFIG.units[unitType]?.vessel;
    const inWater = typeof isPointInWater === 'function' ? isPointInWater(x, y) : false;
    const onBridge = typeof isPointOnBridge === 'function' ? isPointOnBridge(x, y) : false;
    if (isVessel) {
        if (!inWater || onBridge) return false; // ships only in open water
    } else {
        if (inWater && !onBridge) return false; // land units not in water unless on bridge
    }

    // Keep clear of every building by the full spawn clearance, not just the
    // 17px collision buffer, so the unit is not born wedged against a wall.
    const spawnClearance = getSpawnClearance(unitType);
    for (const b of [...gameState.buildings, ...gameState.enemyBuildings]) {
        if (isPointInRoundedRectangle(x, y, b, spawnClearance)) return false;
    }

    // Not occupied by other units. Pass a typed probe so the water/land rule is
    // evaluated for THIS unit type — a null probe reports all water occupied,
    // which made every vessel spawn check fail.
    const dummyUnit = { type: unitType };
    if (isPositionOccupied(x, y, dummyUnit, 15)) return false;

    // Respect obstacles/no-go via movement validator
    if (!validateTerrainMovement(dummyUnit, x, y)) return false;

    // The decisive check: the unit must land on a cell A* can route out of.
    if (!isSpawnPathable(x, y, unitType)) return false;

    // Ensure the unit can move at least a few pixels in some direction from here (not stuck)
    const steps = [
        [6, 0], [-6, 0], [0, 6], [0, -6], [4, 4], [-4, 4], [4, -4], [-4, -4]
    ];
    let canMove = false;
    for (const [dx, dy] of steps) {
        const nx = x + dx, ny = y + dy;
        if (nx < edgeMargin || ny < edgeMargin || nx > worldW - edgeMargin || ny > worldH - edgeMargin) continue;
        if (validateTerrainMovement(dummyUnit, nx, ny)) { canMove = true; break; }
    }
    if (!canMove) return false;

    // Optional: ensure outward direction from building center is movable
    if (buildingCenter) {
        const vx = x - buildingCenter.x, vy = y - buildingCenter.y;
        const m = Math.hypot(vx, vy) || 1;
        const ox = x + (vx / m) * 6, oy = y + (vy / m) * 6;
        if (ox >= edgeMargin && oy >= edgeMargin && ox <= worldW - edgeMargin && oy <= worldH - edgeMargin) {
            if (!validateTerrainMovement(dummyUnit, ox, oy)) return false;
        }
    }
    return true;
}

// Deploy beyond the front of the model, starting on the door or gate's centerline.
function findSpawnPointNearBuilding(building, unitType) {
    const bounds = buildingInteractionBounds(building);
    const isVessel = !!GAME_CONFIG.units[unitType]?.vessel;
    const entrance = getBuildingGroundParts(building)?.find(part => part.name === (isVessel ? 'dock' : 'hall')) || building;
    const center = { x: entrance.x + entrance.width / 2, y: bounds.y + bounds.height / 2 };
    const frontY = bounds.y + bounds.height;
    const spacing = 24;
    const firstRow = frontY + Math.ceil(getSpawnClearance(unitType)) + 2;
    const searchDepth = isVessel ? 120 : 480;
    for (let depth = 0; depth <= searchDepth; depth += spacing) {
        const y = firstRow + depth;
        if (isValidSpawnPosition(center.x, y, unitType, center)) return { x: center.x, y };
        const halfWidth = bounds.width / 2 + spacing + depth / 2;
        for (let offset = spacing; offset <= halfWidth; offset += spacing) {
            for (const x of [center.x - offset, center.x + offset]) {
                if (isValidSpawnPosition(x, y, unitType, center)) return { x, y };
            }
        }
    }
    return null;
}

// BFS outward from building to find the nearest water cell for vessel spawning
function findWaterSpawnPoint(building, unitType = 'transportLarge') {
    if (!pathfindingGrid) return null;
    const dock = getBuildingGroundParts(building)?.find(part => part.name === 'dock') || building;
    const cx = dock.x + dock.width / 2;
    const cy = dock.y + dock.height / 2;
    const startCell = pathfindingGrid.worldToGrid(cx, cy);
    const visited = new Set();
    const bfsQ = [startCell];
    let bfsHead = 0;
    visited.add(`${startCell.x},${startCell.y}`);
    const bfsDirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    // Search up to ~200px radius (200/16 ≈ 13 cells, but BFS covers more)
    const maxCells = 8000;
    const probe = { type: unitType };
    while (bfsHead < bfsQ.length && bfsHead < maxCells) {
        const c = bfsQ[bfsHead++];
        if (pathfindingGrid.isValidCell(c.x, c.y) && pathfindingGrid.grid[c.y][c.x].isWater) {
            const wp = pathfindingGrid.gridToWorld(c.x, c.y);
            // Pass the vessel as the probe: with a null probe, isPositionOccupied()
            // reports every water tile as occupied, so this BFS could never return
            // a water cell and ships ended up spawned on land, unable to move.
            if (!isPositionOccupied(wp.x, wp.y, probe, 15) &&
                validateTerrainMovement(probe, wp.x, wp.y) &&
                isSpawnPathable(wp.x, wp.y, unitType)) {
                return wp;
            }
        }
        for (const [ddx, ddy] of bfsDirs) {
            const nx = c.x + ddx, ny = c.y + ddy;
            const nk = `${nx},${ny}`;
            if (!visited.has(nk) && pathfindingGrid.isValidCell(nx, ny)) {
                visited.add(nk);
                bfsQ.push({ x: nx, y: ny });
            }
        }
    }
    return null;
}

function spawnUnit(type, spawnAnchor) {
    let spawnBuilding = spawnAnchor || gameState.selectedBuilding;
    const owner = spawnBuilding?.player || getLocalPlayerId();

    // Check population limit before spawning
    const population = getPopulationForPlayer(owner);
    if (population.current >= population.max) {
        showNotification('Cannot complete training: population limit reached!');
        return;
    }

    if (!spawnBuilding || (spawnBuilding.player && spawnBuilding.player !== owner)) {
        const capable = {
            villager: ['town-center'],
            militia: ['barracks'], warrior: ['barracks'], axeman: ['barracks'],
            archer: ['archeryRange'], crossbowman: ['archeryRange'],
            elite: ['barracks'], cavalry: ['stable'],
            ballista: ['craftery'], catapult: ['craftery'], vehicle: ['craftery'],
            fishingBoat: ['navy'], transportLarge: ['navy'], warship: ['navy']
        };
        const types = capable[type] || [];
        const ownerBuildings = getBuildingsForPlayer(owner);
        const b = ownerBuildings.find(b => b.player === owner && !b.underConstruction && types.includes(b.type));
        spawnBuilding = b || ownerBuildings.find(b =>
            b.type === 'town-center' && b.player === owner && !b.underConstruction
        );
    }
    if (!spawnBuilding) return;

    // The grid must reflect current buildings before any spawn decision, or the
    // clearance checks below read a stale map and place the unit in a pocket.
    if (typeof pathfindingGrid !== 'undefined' && pathfindingGrid?._dirty &&
        typeof updatePathfindingGrid === 'function') {
        updatePathfindingGrid();
    }

    let position = findSpawnPointNearBuilding(spawnBuilding, type);
    if (!position && GAME_CONFIG.units[type]?.vessel) {
        position = findWaterSpawnPoint(spawnBuilding, type);
    }
    if (!position) {
        showNotification(`No clear space to deploy ${unitName(type, owner)} near this building.`);
        return null;
    }

    const newUnit = {
        id: generateId(),
        type,
        player: owner,
        faction: owner,
        factionName: getFactionName(owner),
        factionColor: getFactionColor(owner),
        x: position.x,
        y: position.y,
        health: getEffectiveUnitConfig({ type, player: owner }).maxHealth,
        state: 'idle',
        target: null,
        isSelected: false,
        // Enhanced animation defaults for GIF support
        anim: type === 'villager' ? {
            action: 'idle',
            direction: 'down',
            frame: 0,
            elapsed: 0
        } : undefined,
        prevX: position.x,
        prevY: position.y
    };
    getUnitContainerForPlayer(owner).push(newUnit);
    addPopulationForPlayer(owner, 1);
    if (typeof ParticleSystem !== 'undefined') {
        ParticleSystem.emitUnitTrainEffect(position.x, position.y);
    }
    if (typeof SFX !== 'undefined') SFX.unitTrained(newUnit);
    if (owner === getLocalPlayerId()) showNotification(`${unitName(type, owner)} ready.`);
    return newUnit;
}

function trainUnit(type, producingBuilding = null) {
    const b = producingBuilding || gameState.selectedBuilding;
    if (!b || b.health <= 0 || !GAME_CONFIG.production[b.type]?.includes(type)) return false;
    const owner = b?.player || getLocalPlayerId();
    const currentAge = getAgeForPlayer(owner);

    if (!isAgeAtLeast(currentAge, UNIT_AGES[type])) {
        showNotification(`${unitName(type, owner)} requires the ${UNIT_AGES[type]}.`);
        return;
    }

    const unitConfig = getCivilizationModifiedUnit(type, owner);
    if (!canAfford(unitConfig.cost, owner)) {
        showNotification(`Not enough resources!`);
        return;
    }
    const population = getPopulationForPlayer(owner);
    if (population.current >= population.max) {
        showNotification('Population limit reached. Build more houses.');
        return;
    }
    if (b.underConstruction) {
        showNotification(`${displayName(b.type)} is still under construction.`);
        return;
    }
    if ((b.trainingQueue?.length || 0) >= (GAME_CONFIG.limits?.trainingQueue || 20)) {
        showNotification('Training queue is full.');
        return;
    }
    deductResources(unitConfig.cost, owner);
    // Initialize per-building queue
    const trainingTime = typeof getProductionTimeMs === 'function'
        ? getProductionTimeMs(unitConfig.buildTime / getTrainingMultiplier(type, owner), 'unit', owner)
        : unitConfig.buildTime * 1000;
    b.trainingQueue = b.trainingQueue || [];
    b.trainingQueue.push({
        type,
        timeRemaining: trainingTime,
        totalTime: trainingTime
    });
    const qLen = b.trainingQueue.length;
    showNotification(`Queued ${unitName(type, owner)} at ${buildingName(b.type, owner)} (${qLen} in line)`);
}

function trainUnitFromBuilding(type, building) {
    if (!building || building.health <= 0) {
        showNotification('Building is not available!');
        return;
    }
    if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
        if (typeof isLocalPlayerEntity === 'function' && !isLocalPlayerEntity(building)) return;
        Multiplayer.sendCommand({
            action: 'TRAIN',
            buildingId: building.id,
            unitType: type
        });
        showNotification(`Queued ${unitName(type)}.`);
        return;
    }
    trainUnit(type, building);
}

// NEW EMBARK FUNCTION: Simple distance-based embark when units are near transport
function embarkUnitsNearTransport(selectedUnits, transport) {
    if (!isTransport(transport)) return;

    const capacity = GAME_CONFIG.units[transport.type].capacity || 0;
    transport.cargo = transport.cargo || [];
    let embarked = 0;

    for (const unit of selectedUnits) {
        if (unit === transport) continue; // Don't embark the transport itself
        if (GAME_CONFIG.units[unit.type]?.vessel) continue; // Only land units can embark
        if (transport.cargo.length >= capacity) break; // No more space

        const dist = Math.hypot(unit.x - transport.x, unit.y - transport.y);
        if (dist <= 40) { // Within embark range
            // Store unit in transport cargo
            unit.state = 'embarked';
            unit.embarkedIn = transport.id;
            transport.cargo.push(unit);

            // Remove from active owner container
            const unitContainer = getUnitContainerForPlayer(unit.player);
            const unitIndex = unitContainer.indexOf(unit);
            if (unitIndex > -1) unitContainer.splice(unitIndex, 1);

            // Clean up unit selection
            if (unit.isSelected) {
                unit.isSelected = false;
                const selIndex = gameState.selectedUnits.indexOf(unit);
                if (selIndex > -1) {
                    gameState.selectedUnits.splice(selIndex, 1);
                }
            }

            // Clean up DOM overlay
            if (unit._domGif && unit._domGif.parentNode) {
                unit._domGif.parentNode.removeChild(unit._domGif);
                unit._domGif = null;
            }

            embarked++;
        }
    }

    if (embarked > 0) {
        showNotification(`${embarked} unit(s) embarked!`);
        updateSelectionInfo();
    }
}

// NEW DISEMBARK FUNCTION: Land units near shore in spread formation
function disembarkCargoNearShore(transport) {
    if (!isTransport(transport) || !transport.cargo || transport.cargo.length === 0) return;

    const disembarked = [];
    const baseX = transport.x;
    const baseY = transport.y;

    // Find safe landing spots in a spread pattern
    for (let i = 0; i < transport.cargo.length; i++) {
        const unit = transport.cargo[i];
        let landingSpot = null;

        // Try different angles and distances to find a safe landing spot on land
        for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
            for (let radius = 25; radius <= 60; radius += 10) {
                const testX = baseX + Math.cos(angle) * radius;
                const testY = baseY + Math.sin(angle) * radius;

                // Must be on valid land terrain (not water, not in no-go zones, not in buildings)
                // Use validateTerrainMovement with the actual cargo unit type so
                // its own clearance rules apply.
                const probe = { type: unit.type };
                if (!isPointInWater(testX, testY) &&
                    validateTerrainMovement(probe, testX, testY) &&
                    !isPositionOccupied(testX, testY, probe, 15) &&
                    // Do not unload troops onto a spot they cannot walk away from.
                    isSpawnPathable(testX, testY, unit) &&
                    testX >= 0 && testY >= 0 &&
                    testX < GAME_CONFIG.world.width && testY < GAME_CONFIG.world.height) {

                    landingSpot = { x: testX, y: testY };
                    break;
                }
            }
            if (landingSpot) break;
        }

        if (landingSpot) {
            // Place unit on land
            unit.x = landingSpot.x;
            unit.y = landingSpot.y;
            unit.state = 'idle';
            unit.embarkedIn = null;

            // Add back to active owner container
            getUnitContainerForPlayer(unit.player).push(unit);

            // Clean up DOM overlay to ensure visibility
            if (unit._domGif) {
                try {
                    if (unit._domGif.parentNode) {
                        unit._domGif.parentNode.removeChild(unit._domGif);
                    }
                } catch (e) { }
                unit._domGif = null;
            }

            disembarked.push(unit);
        }
    }

    // Remove disembarked units from cargo
    transport.cargo = transport.cargo.filter(unit => !disembarked.includes(unit));

    if (disembarked.length > 0) {
        showNotification(`${disembarked.length} unit(s) disembarked!`);
    }
}

function handleUnitDeath(unit) {
    if (unit._deathHandled) return;
    unit._deathHandled = true;
    if (unit._domGif) {
        unit._domGif.remove();
        unit._domGif = null;
    }
    gameState.selectedUnits = gameState.selectedUnits.filter(selected => selected !== unit);
    if (Array.isArray(unit.cargo)) {
        for (const passenger of unit.cargo) {
            if (isHumanFaction(passenger)) addPopulationForPlayer(passenger.player, -1);
        }
        unit.cargo.length = 0;
    }
    unit.path = unit.attackPath = unit.returnPath = unit.gatherPath = null;
    unit.target = unit.targetResource = null;
    if (typeof ParticleSystem !== 'undefined') {
        if (GAME_CONFIG.units[unit.type]?.vessel) ParticleSystem.emitNavalImpact(unit.x,unit.y);
        else if (unit.type==='ballista' || unit.type==='catapult') ParticleSystem.emitDust(unit.x,unit.y);
        else ParticleSystem.emitBlood(unit.x, unit.y);
    }
    if (typeof SFX !== 'undefined' && canPlayerSeeEntity(unit)) SFX.unitDeath();
    const container = getUnitContainerForPlayer(unit.player);
    const index = container.indexOf(unit);
    if (index > -1) {
        container.splice(index, 1);
        if (isHumanFaction(unit)) addPopulationForPlayer(unit.player, -1);
    }
    if (unit.type === 'resource' && unit.amount !== undefined) {
        unit.amount = 0;
    }
}

// Rounded rectangle collision detection for buildings
function isPointInRoundedRectangle(x, y, building, buffer) {
    if (x < building.x - buffer || y < building.y - buffer ||
        x > building.x + building.width + buffer || y > building.y + building.height + buffer) return false;
    const parts = getBuildingGroundParts(building);
    if (parts) {
        const distance = buffer * buffer;
        return parts.some(part => distanceSquaredToGroundPart(x, y, part) <= distance);
    }
    const cornerRadius = Math.min(32, Math.min(building.width, building.height) * 0.4); // Much more rounded corners

    // Expand the building bounds by the buffer
    const left = building.x - buffer;
    const right = building.x + building.width + buffer;
    const top = building.y - buffer;
    const bottom = building.y + building.height + buffer;

    // Check if point is in the main rectangle (excluding corners)
    if (x >= left + cornerRadius && x <= right - cornerRadius && y >= top && y <= bottom) {
        return true; // In horizontal band
    }
    if (y >= top + cornerRadius && y <= bottom - cornerRadius && x >= left && x <= right) {
        return true; // In vertical band
    }

    // Check rounded corners
    const corners = [
        { cx: left + cornerRadius, cy: top + cornerRadius },     // Top-left
        { cx: right - cornerRadius, cy: top + cornerRadius },    // Top-right
        { cx: left + cornerRadius, cy: bottom - cornerRadius },  // Bottom-left
        { cx: right - cornerRadius, cy: bottom - cornerRadius }  // Bottom-right
    ];

    for (const corner of corners) {
        const dx = x - corner.cx;
        const dy = y - corner.cy;
        const distanceSquared = dx * dx + dy * dy;

        if (distanceSquared <= cornerRadius * cornerRadius) {
            return true; // In corner circle
        }
    }

    return false;
}

const __blockingWorldObjectsCache = {
    source: null,
    length: -1,
    objects: []
};

function getBlockingWorldObjects() {
    const worldObjects = gameState.worldObjects || [];
    if (__blockingWorldObjectsCache.source === worldObjects &&
        __blockingWorldObjectsCache.length === worldObjects.length) {
        return __blockingWorldObjectsCache.objects;
    }
    __blockingWorldObjectsCache.source = worldObjects;
    __blockingWorldObjectsCache.length = worldObjects.length;
    __blockingWorldObjectsCache.objects = worldObjects.filter(obj =>
        obj.type === 'obstacle' || obj.type === 'no-go' || obj.type === 'noZone'
    );
    return __blockingWorldObjectsCache.objects;
}

function isPositionOccupied(x, y, excludeUnit = null, radius = 15, ignoreUnits = false) {
    // Check unit collisions only if not ignoring units
    if (!ignoreUnits) {
        const radiusSq = radius * radius;

        if (excludeUnit && excludeUnit.type === 'villager') {
            for (const unit of gameState.units) {
                if (unit === excludeUnit || !isUnitOnBattlefield(unit)) continue;

                if (unit.type === 'villager' && excludeUnit.state === 'moving') {
                    continue;
                }

                const dx = x - unit.x;
                const dy = y - unit.y;
                if (dx * dx + dy * dy < radiusSq) {
                    return true;
                }
            }
            for (const unit of gameState.enemyUnits) {
                if (unit === excludeUnit || !isUnitOnBattlefield(unit)) continue;

                if (unit.type === 'villager' && excludeUnit.state === 'moving') {
                    continue;
                }

                const dx = x - unit.x;
                const dy = y - unit.y;
                if (dx * dx + dy * dy < radiusSq) {
                    return true;
                }
            }
        } else {
            for (const unit of gameState.units) {
                if (unit === excludeUnit || !isUnitOnBattlefield(unit)) continue;
                const dx = x - unit.x;
                const dy = y - unit.y;
                if (dx * dx + dy * dy < radiusSq) {
                    return true;
                }
            }
            for (const unit of gameState.enemyUnits) {
                if (unit === excludeUnit || !isUnitOnBattlefield(unit)) continue;
                const dx = x - unit.x;
                const dy = y - unit.y;
                if (dx * dx + dy * dy < radiusSq) {
                    return true;
                }
            }
        }
    }

    for (const building of gameState.buildings) {
        if (isPointInRoundedRectangle(x, y, building, 17)) {
            return true;
        }
    }
    for (const building of gameState.enemyBuildings) {
        if (isPointInRoundedRectangle(x, y, building, 17)) {
            return true;
        }
    }

    // Use isPointInWater() for consistent tilemap-aware water detection
    const inWater = typeof isPointInWater === 'function' ? isPointInWater(x, y) :
        gameState.worldObjects.some(obj => obj.type === 'water' &&
            x >= obj.x && x <= obj.x + obj.width && y >= obj.y && y <= obj.y + obj.height);
    const onBridge = isPointOnBridge(x, y);

    // Determine unit type for terrain validation - works even when excludeUnit is null
    // by checking if the position is in water and not on a bridge (invalid for land units)
    if (excludeUnit) {
        const isVessel = !!GAME_CONFIG.units[excludeUnit.type]?.vessel;
        if (!isVessel) {
            // Land units cannot enter water unless on a bridge
            if (inWater && !onBridge) return true;
        } else {
            // Vessels must remain in water
            if (!inWater) return true;
        }
    } else {
        // When no excludeUnit is provided (spawn checks, disembark, etc.),
        // still validate water/bridge consistency to prevent invalid placements
        if (inWater && !onBridge) return true;
    }

    return false;
}

function getAvailablePosition(x, y, radius = 18) {
    let attempts = 0;
    const maxAttempts = 50;
    let currentX = x;
    let currentY = y;
    const radiusSq = radius * radius;

    while (attempts < maxAttempts) {
        let foundCollision = false;

        for (const unit of gameState.units) {
            const dx = currentX - unit.x;
            const dy = currentY - unit.y;
            if (dx * dx + dy * dy < radiusSq) {
                foundCollision = true;
                break;
            }
        }
        if (!foundCollision) {
            for (const unit of gameState.enemyUnits) {
                const dx = currentX - unit.x;
                const dy = currentY - unit.y;
                if (dx * dx + dy * dy < radiusSq) {
                    foundCollision = true;
                    break;
                }
            }
        }

        for (const building of gameState.buildings) {
            if (isPointInRoundedRectangle(currentX, currentY, building, 18)) {
                foundCollision = true;
                break;
            }
        }
        if (!foundCollision) {
            for (const building of gameState.enemyBuildings) {
                if (isPointInRoundedRectangle(currentX, currentY, building, 18)) {
                    foundCollision = true;
                    break;
                }
            }
        }

        if (!foundCollision) {
            return { x: currentX, y: currentY };
        }

        const angle = (attempts / maxAttempts) * Math.PI * 2 * 3;
        const distance = Math.min((attempts / maxAttempts) * 80, 80);
        currentX = x + Math.cos(angle) * distance;
        currentY = y + Math.sin(angle) * distance;

        currentX = Math.max(20, Math.min(GAME_CONFIG.world.width - 20, currentX));
        currentY = Math.max(20, Math.min(GAME_CONFIG.world.height - 20, currentY));

        attempts++;
    }

    return { x: currentX, y: currentY };
}

// STRICT TERRAIN VALIDATION FUNCTION
// Ensures units can never violate terrain rules
function validateTerrainMovement(unit, newX, newY) {
    // The grid knows where nothing at all is near. Most steps are taken there.
    if (typeof pathfindingGrid !== 'undefined' && pathfindingGrid?.useGroundPlans && !pathfindingGrid._dirty &&
        pathfinder._isOpenGround(newX, newY, unit)) return true;
    const unitConfig = GAME_CONFIG.units[unit.type];
    const isVessel = !!unitConfig?.vessel;
    const clearanceRadius = (typeof getTerrainClearanceRadius === 'function')
        ? getTerrainClearanceRadius(unit)
        : 16;

    // Rectangular bounds fallback (still useful for extreme edges)
    if (newX - clearanceRadius < 0 || newY - clearanceRadius < 0 ||
        newX + clearanceRadius >= GAME_CONFIG.world.width ||
        newY + clearanceRadius >= GAME_CONFIG.world.height) {
        return false;
    }

    // Circular map boundaries
    const cx = GAME_CONFIG.world.width / 2;
    const cy = GAME_CONFIG.world.height / 2;
    const distFromCenter = Math.hypot(newX - cx, newY - cy);
    if (distFromCenter + clearanceRadius > GAME_CONFIG.world.radius) {
        return false;
    }

    // Building collision checks use the full unit footprint, not only the center.
    for (const buildings of [gameState.buildings, gameState.enemyBuildings]) {
        for (const building of buildings) {
            const wall = building.wallFootprint, ground = wall || building;
            // Most of the kingdom is far away: rule it out before looking at its walls.
            if (newX < ground.x - 48 || newY < ground.y - 48 || newX > ground.x + ground.width + 48 || newY > ground.y + ground.height + 48) continue;
            if (wall && getWallOpening(building) && !unitMayUseGate(unit, building)) {
                if (distanceSquaredToGroundPart(newX, newY, wall) <= clearanceRadius * clearanceRadius) return false;
            } else if (isPointInRoundedRectangle(newX, newY, building, clearanceRadius)) {
                return false;
            }
        }
    }

    if (!isVessel && typeof Terrain !== 'undefined' && (unit.climbs ? Terrain.sheerWithin : Terrain.cliffWithin)(newX, newY, clearanceRadius) &&
        !isPointOnBridge(newX, newY)) return false;

    if (!isVessel && typeof solidBlocks === 'function' && solidBlocks(unit, newX, newY)) return false;

    // Block generic no-go zones using an inflated rectangle so corners cannot clip.
    for (const obj of getBlockingWorldObjects()) {
        if (onAuthoredMap()) {
            if (distanceSquaredToGroundPart(newX, newY, obj) <= clearanceRadius * clearanceRadius) return false;
            continue;
        }
        const left = obj.x - clearanceRadius;
        const right = obj.x + obj.width + clearanceRadius;
        const top = obj.y - clearanceRadius;
        const bottom = obj.y + obj.height + clearanceRadius;
        if (newX >= left && newX <= right && newY >= top && newY <= bottom) {
            return false;
        }
    }

    if (typeof isTerrainFootprintAllowedForUnit === 'function') {
        return isTerrainFootprintAllowedForUnit(unit, newX, newY, clearanceRadius);
    }

    const isInWater = isPointInWater(newX, newY);
    const isOnBridge = isPointOnBridge(newX, newY);
    return isVessel ? isInWater && !isOnBridge : (!isInWater || isOnBridge);
}
