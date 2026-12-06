// AI Functions
function getCombatCenter(entity) {
    return {
        x: entity.x + (entity.width ? entity.width / 2 : 0),
        y: entity.y + (entity.height ? entity.height / 2 : 0)
    };
}

function getCombatDistance(a, b) {
    const ac = getCombatCenter(a);
    const bc = getCombatCenter(b);
    return Math.hypot(ac.x - bc.x, ac.y - bc.y);
}

function findNearestHostileUnit(source, maxDistance = Infinity, canTarget = () => true) {
    let nearest = null;
    let bestDistance = maxDistance;
    const units = Number.isFinite(maxDistance) && typeof getNearbyUnits === 'function'
        ? getNearbyUnits(source, maxDistance)
        : getAllUnits();
    for (const unit of units) {
        if (unit === source || unit.health <= 0 || unit.state === 'embarked' ||
            unit.state === 'garrisoned' || !areHostile(source, unit)) continue;
        const distance = getCombatDistance(source, unit);
        if (distance < bestDistance && canTarget(unit)) {
            bestDistance = distance;
            nearest = unit;
        }
    }
    return nearest;
}

function findNearestHostileBuilding(source, maxDistance = Infinity, type = null) {
    let nearest = null;
    let bestDistance = maxDistance;
    const buildings = typeof getAllBuildings === 'function' ? getAllBuildings() : [...gameState.buildings, ...gameState.enemyBuildings];
    for (const building of buildings) {
        if (!areHostile(source, building) || (type && building.type !== type)) continue;
        const distance = getCombatDistance(source, building);
        if (distance < bestDistance) {
            bestDistance = distance;
            nearest = building;
        }
    }
    return nearest;
}

function assignAttackTarget(unit, target) {
    unit.garrisonTargetId = null;
    unit.autoDefensePost = null;
    unit.state = 'attacking';
    unit.target = target;
    unit.targetPoint = target && target.width && target.height
        ? getCombatCenter(target)
        : undefined;
    unit.attackPath = null;
    unit.attackPathTimer = -Math.random() * 700;
    unit.attackPathFailed = false;
    unit.attackPathFailCount = 0;
    unit.attackPathRetryDelay = 0;
}

function hasGroundLineOfFire(from, to, startHeight = 24) {
    if (typeof RiverValley === 'undefined' || !RiverValley.active()) return true;
    const dx = to.x - from.x, dy = to.y - from.y;
    const steps = Math.ceil(Math.hypot(dx, dy) / 24);
    const origin = RiverValley.elevation(from.x, from.y) + startHeight;
    const destination = RiverValley.elevation(to.x, to.y) + 22;
    for (let step = 1; step < steps; step++) {
        const t = step / steps;
        if (RiverValley.elevation(from.x + dx * t, from.y + dy * t) >= origin + (destination - origin) * t) return false;
    }
    return true;
}

function updateIdleDefense(unit, config) {
    if (unit.state !== 'idle' || !config.attackRange || unit.type === 'villager') return;
    const now = gameState.gameTime;
    if (now < (unit.nextDefenseAt || 0)) return;
    unit.nextDefenseAt = now + 240 + unit.id % 80;
    const ranged = config.attackRange > 64;
    const target = findNearestHostileUnit(unit, ranged ? config.attackRange : 112, enemy =>
        (ranged || !!config.vessel === !!GAME_CONFIG.units[enemy.type]?.vessel) &&
        canFactionSeeEntity(unit.player, enemy) && hasGroundLineOfFire(unit, enemy));
    if (!target) return;
    assignAttackTarget(unit, target);
    unit.autoDefensePost = { x: unit.x, y: unit.y, ranged };
}

function selectWaveTarget(enemyTC) {
    return findNearestHostileBuilding(enemyTC, Infinity, 'town-center') ||
        findNearestHostileBuilding(enemyTC);
}

function createEnemyBase() {
    const enemyTCs = gameState.enemyBuildings.filter(b =>
        b.type === 'town-center' &&
        (typeof isComputerFaction !== 'function' || isComputerFaction(b))
    );

    const composition = [
        { type: 'axeman', count: 2 },
        { type: 'crossbowman', count: 2 },
        { type: 'warrior', count: 3 },
        { type: 'archer', count: 4 }
    ];
    for (const enemyTC of enemyTCs) {
        for (const { type, count } of composition) {
            for (let i = 0; i < count; i++) {
                const spawn = findSpawnPointNearBuilding(enemyTC, type);
                if (!spawn) continue;
                gameState.enemyUnits.push({
                    id: generateId(),
                    type,
                    player: enemyTC.player,
                    faction: enemyTC.player,
                    factionName: getFactionName(enemyTC),
                    factionColor: getFactionColor(enemyTC),
                    x: spawn.x,
                    y: spawn.y,
                    health: GAME_CONFIG.units[type].maxHealth,
                    state: 'idle',
                    target: null,
                    anim: { action: 'idle', direction: 'south', frame: 0, elapsed: 0 },
                    _faceDir: 'south',
                    _lastFaceNatural: 'south',
                    prevX: spawn.x,
                    prevY: spawn.y
                });
            }
        }
    }
}

function updateEnemyAI(unit, deltaTime = 16) {
    unit.aiThinkElapsed = (unit.aiThinkElapsed || 0) + deltaTime;
    const thinkInterval = unit.aiThinkInterval || (260 + Math.floor(Math.random() * 180));
    if (unit.aiThinkElapsed < thinkInterval) return;
    unit.aiThinkElapsed = 0;
    unit.aiThinkInterval = thinkInterval;

    if (unit.state === 'idle' || unit.state === 'patrol') {
        let nearbyTarget = findNearestHostileUnit(unit, 240);
        if (!nearbyTarget) {
            nearbyTarget = findNearestHostileBuilding(unit, 440);
        }
        if (nearbyTarget) {
            assignAttackTarget(unit, nearbyTarget);
        } else if (unit.state === 'patrol') {
            if (!unit.targetX || getDistance(unit, unit.patrolCenter) > unit.patrolRadius) {
                const angle = Math.random() * Math.PI * 2;
                const px = unit.patrolCenter.x + Math.cos(angle) * (unit.patrolRadius * 0.5);
                const py = unit.patrolCenter.y + Math.sin(angle) * (unit.patrolRadius * 0.5);
                // Use pathfinding so enemy units respect terrain (water, no-go zones, buildings)
                const clamped = clampTargetToAllowed(unit, px, py);
                setUnitDestination(unit, clamped.x, clamped.y);
            }
        }
    }
}

// AI Wave Manager
const AIManager = (function() {
    let timeSinceLastWave = 0;
    let waveCount = 0;
    const waveInterval = 60000; // 60 seconds per wave

    function tick(deltaTime) {
        if (!gameState.enemyBuildings || gameState.enemyBuildings.length === 0) return; // Enemy defeated

        timeSinceLastWave += deltaTime;
        if (timeSinceLastWave >= waveInterval) {
            timeSinceLastWave = 0;
            waveCount++;
            launchWave();
        }
    }

    function launchWave() {
        const enemyTCs = gameState.enemyBuildings.filter(b =>
            b.type === 'town-center' &&
            (typeof isComputerFaction !== 'function' ? isEnemyFaction(b) : isComputerFaction(b))
        );
        if (enemyTCs.length === 0) return;

        // Scale wave based on waveCount
        const composition = [];
        if (waveCount <= 2) {
            composition.push({ type: 'militia', count: waveCount + 2 });
            composition.push({ type: 'archer', count: waveCount });
        } else if (waveCount <= 5) {
            composition.push({ type: 'warrior', count: 4 });
            composition.push({ type: 'archer', count: 4 });
            composition.push({ type: 'axeman', count: 2 });
        } else {
            composition.push({ type: 'warrior', count: 6 });
            composition.push({ type: 'crossbowman', count: 5 });
            composition.push({ type: 'catapult', count: 1 });
            composition.push({ type: 'ballista', count: 1 });
        }

        let spawnedCount = 0;
        enemyTCs.forEach(enemyTC => {
            let remaining = (GAME_CONFIG.limits?.unitsPerComputer || 120) -
                gameState.enemyUnits.filter(unit => unit.player === enemyTC.player && unit.health > 0).length;
            if (remaining <= 0) return;
            const targetBuilding = selectWaveTarget(enemyTC);
            let baseSpawnedCount = 0;
            composition.forEach(group => {
                for (let i = 0; i < group.count; i++) {
                    if (remaining <= 0) break;
                    const cfg = GAME_CONFIG.units[group.type];
                    if (!cfg) continue;
                    const spawn = findSpawnPointNearBuilding(enemyTC, group.type);
                    if (!spawn) continue;

                    const newUnit = {
                        id: generateId(),
                        type: group.type,
                        player: enemyTC.player,
                        faction: enemyTC.player,
                        factionName: getFactionName(enemyTC),
                        factionColor: getFactionColor(enemyTC),
                        x: spawn.x,
                        y: spawn.y,
                        health: cfg.maxHealth,
                        state: targetBuilding ? 'attacking' : 'idle',
                        target: targetBuilding || null,
                        targetPoint: targetBuilding ? getCombatCenter(targetBuilding) : undefined,
                        attackPath: null,
                        attackPathTimer: targetBuilding ? -Math.random() * 2500 : 0,
                        attackPathFailed: false,
                        attackPathFailCount: 0,
                        attackPathRetryDelay: 0,
                        anim: { action: 'idle', direction: 'south', frame: 0, elapsed: 0 },
                        _faceDir: 'south',
                        _lastFaceNatural: 'south',
                        prevX: spawn.x,
                        prevY: spawn.y
                    };

                    gameState.enemyUnits.push(newUnit);
                    remaining--;
                    spawnedCount++;
                    baseSpawnedCount++;
                }
            });

            if (baseSpawnedCount > 0 && typeof UI !== 'undefined' && UI.minimapPing) {
                UI.minimapPing(enemyTC.x, enemyTC.y, getFactionColor(enemyTC));
            }
        });

        if (spawnedCount > 0) {
            showNotification(`Warning! An enemy wave of ${spawnedCount} units approaches!`);
        }
    }

    return { tick };
})();
