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
    unit.embarkTargetId = null;
    unit.autoDefensePost = null;
    unit.bombardPoint = null;
    unit.state = 'attacking';
    unit.target = target;
    unit.huntMs = 0;
    unit.targetPoint = target && target.width && target.height
        ? getCombatCenter(target)
        : undefined;
    unit.path = null;
    unit.targetX = unit.targetY = undefined;
    unit.requestedTargetX = unit.requestedTargetY = undefined;
    resetAttackPath(unit);
    unit.attackPathTimer = -Math.random() * 350;
}

function resetAttackPath(unit) {
    unit.attackPath = null;
    unit.attackPathGoal = null;
    unit.attackPathTimer = 0;
    unit.attackPathFailed = false;
    unit.attackPathFailCount = 0;
    unit.attackPathRetryDelay = 0;
    unit.attackStallMs = 0;
}

function assignBombardment(unit, x, y) {
    if (unit.type !== 'warship' || !isUnitOnBattlefield(unit) || !Number.isFinite(x) || !Number.isFinite(y) || edgeDistance(x, y) < 0) return false;
    assignAttackTarget(unit, null);
    unit.bombardPoint = { x, y };
    return true;
}

function hasGroundLineOfFire(from, to, startHeight = 24) {
    if (typeof Terrain === 'undefined' || !Terrain.active()) return true;
    const dx = to.x - from.x, dy = to.y - from.y;
    const steps = Math.ceil(Math.hypot(dx, dy) / 24);
    const origin = Terrain.elevation(from.x, from.y) + startHeight;
    const destination = Terrain.elevation(to.x, to.y) + 22;
    for (let step = 1; step < steps; step++) {
        const t = step / steps;
        if (Terrain.elevation(from.x + dx * t, from.y + dy * t) >= origin + (destination - origin) * t) return false;
    }
    return true;
}

function getDefenseRadius(config) {
    return Math.max(320, config.attackRange + 160);
}

function canAutoDefend(unit, config) {
    return config.attackRange > 0 && config.attack > 0 && unit.garrisonTargetId == null && unit.embarkTargetId == null;
}

function findDefenseTarget(unit, config, post) {
    const radius = getDefenseRadius(config);
    const now = gameState.gameTime || 0;
    const skipped = unit.defenseTargetRetry;
    if (skipped) {
        for (const [target, retryAt] of skipped) {
            if (retryAt <= now || !isUnitOnBattlefield(target)) skipped.delete(target);
        }
    }

    let target = null;
    let bestDistance = radius;
    let bestIsAttacker = false;
    for (const enemy of getNearbyUnits(post, radius)) {
        if (!isUnitOnBattlefield(enemy) || !areHostile(unit, enemy) || skipped?.has(enemy)) continue;
        if (config.attackRange <= 64 && GAME_CONFIG.units[enemy.type]?.vessel) continue;
        const distance = getCombatDistance(post, enemy);
        if (distance > radius || getCombatDistance(unit, enemy) > radius) continue;
        const isAttacker = enemy.state === 'attacking' && enemy.target?.health > 0 &&
            getFactionId(unit) === getFactionId(enemy.target);
        if (target && (isAttacker === bestIsAttacker ? distance >= bestDistance : !isAttacker)) continue;
        if (!canFactionSeeEntity(unit.player, enemy)) continue;
        target = enemy;
        bestDistance = distance;
        bestIsAttacker = isAttacker;
    }
    return target;
}

function startAutoDefense(unit, config, post) {
    const target = findDefenseTarget(unit, config, post);
    if (!target) return false;
    assignAttackTarget(unit, target);
    unit.autoDefensePost = post;
    return true;
}

function updateIdleDefense(unit, config) {
    if (unit.state !== 'idle' || !canAutoDefend(unit, config)) return;
    const now = gameState.gameTime || 0;
    if (now < (unit.nextDefenseAt || 0)) return;
    unit.nextDefenseAt = now + 240 + unit.id % 80;
    startAutoDefense(unit, config, { x: unit.x, y: unit.y });
}

function finishUnitAttack(unit, config, failed = false) {
    const post = unit.autoDefensePost;
    const now = gameState.gameTime || 0;
    if (failed && unit.target?.health > 0) {
        unit.defenseTargetRetry ??= new Map();
        unit.defenseTargetRetry.set(unit.target, now + 4000);
    }
    unit.state = 'idle';
    unit.target = null;
    unit.targetPoint = undefined;
    unit.bombardPoint = null;
    unit.autoDefensePost = null;
    unit._dirX = unit._dirY = 0;
    resetAttackPath(unit);

    const origin = post || { x: unit.x, y: unit.y };
    if (canAutoDefend(unit, config) && startAutoDefense(unit, config, origin)) return;
    unit.nextDefenseAt = now + 240 + unit.id % 80;
    if (post && getCombatDistance(post, unit) > 4) {
        const destination = validateTerrainMovement(unit, post.x, post.y)
            ? post
            : findNearestPathableUnitPosition(unit, post.x, post.y, 96);
        if (destination) setUnitDestination(unit, destination.x, destination.y);
    }
}

// On a map without bridges, a computer town cut off by water from its target bridges the river
// at the crossing that brings it nearest, one bridge a wave.
function bridgeTowards(town, target) {
    const sites = typeof Terrain !== 'undefined' && Terrain.active() && Terrain.data.sites;
    if (!sites || !sites.length || typeof computeBridgeBlockAt !== 'function') return null;
    const from = getCombatCenter(town), to = getCombatCenter(target);
    if (Terrain.sameLand(from.x, from.y, to.x, to.y)) return null;
    let best = null;
    for (const site of sites) {
        const blk = computeBridgeBlockAt(site.x, site.y);
        if (!blk.ok) continue;
        const across = blk.orientation === 'horizontal';
        const ends = across ? [[blk.x + 16, blk.y + blk.height / 2], [blk.x + blk.width - 16, blk.y + blk.height / 2]]
            : [[blk.x + blk.width / 2, blk.y + 16], [blk.x + blk.width / 2, blk.y + blk.height - 16]];
        const ours = ends.findIndex(([x, y]) => Terrain.sameLand(from.x, from.y, x, y));
        if (ours < 0 || Terrain.sameLand(from.x, from.y, ...ends[1 - ours])) continue;
        const far = Math.hypot(site.x - to.x, site.y - to.y);
        if (!best || far < best.far) best = { blk, far };
    }
    return best ? raiseBridge(town.player, best.blk) : null;
}

// Where the lands lie apart, a wave crosses by sea. Along the line from one place to another: the
// last dry ground and the first open water past it.
function shoreTowards(from, to, aside = 0) {
    const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy) || 1, ux = dx / length, uy = dy / length;
    let land = null;
    for (let d = 0; d < length; d += 48) {
        const bend = aside * Math.sin(Math.PI * Math.min(1, d / 1200)), x = from.x + ux * d - uy * bend, y = from.y + uy * d + ux * bend;
        if (!isPointInWater(x, y)) { land = { x, y }; continue; }
        if (land) return { land, water: { x, y } };
    }
    return null;
}

// Open water round a point with room for a hull of this kind.
function berthNear(point, type = 'transportLarge') {
    const probe = { type };
    for (let r = 0; r <= 720; r += 48) for (let a = 0; a < Math.PI * 2; a += r ? Math.min(1, 60 / r) : 7) {
        const x = point.x + Math.cos(a) * r, y = point.y + Math.sin(a) * r;
        if (isPointInWater(x, y) && validateTerrainMovement(probe, x, y) && hasBerth(type, x, y) && isSpawnPathable(x, y, type)) return { x, y };
    }
    return null;
}

// The wave goes aboard transports at the town's own shore and lands on the shore nearest its target.
function ferryWave(town, target, units) {
    const from = getCombatCenter(town), to = getCombatCenter(target), ships = Math.ceil(units.length / (GAME_CONFIG.units.transportLarge.capacity || 8));
    const out = shoreTowards(from, to);
    if (!out) return 0;
    let sent = 0;
    for (let k = 0; k < ships; k++) {
        const berth = berthNear(out.water), landing = shoreTowards(to, from, (k - (ships - 1) / 2) * 420) || shoreTowards(to, from);
        if (!berth || !landing) break;
        const cfg = getEffectiveUnitConfig({ type: 'transportLarge', player: town.player });
        const ship = { id: generateId(), type: 'transportLarge', player: town.player, faction: town.player, factionName: getFactionName(town), factionColor: getFactionColor(town),
            x: berth.x, y: berth.y, prevX: berth.x, prevY: berth.y, health: cfg.maxHealth, state: 'idle', cargo: [], heading: Math.atan2(to.y - from.y, to.x - from.x),
            ferry: { home: berth, landing: landing.water, tries: 0 }, anim: { action: 'idle', direction: 'south', frame: 0, elapsed: 0 } };
        for (const unit of units.splice(0, cfg.capacity || 8)) {
            Object.assign(unit, { x: ship.x, y: ship.y, prevX: ship.x, prevY: ship.y, state: 'embarked', embarkedIn: ship.id, target: null, targetPoint: undefined, waveTarget: target });
            ship.cargo.push(unit);
            sent++;
        }
        gameState.enemyUnits.push(ship);
        setUnitDestination(ship, landing.water.x, landing.water.y);
        ship._pendingDisembark = true;
    }
    return sent;
}

// Transports that have put their troops ashore sail home and are laid up there. One that could not
// get close enough to land tries again.
function tendFerries() {
    for (let i = gameState.enemyUnits.length - 1; i >= 0; i--) {
        const ship = gameState.enemyUnits[i], ferry = ship.ferry;
        if (!ferry || ship.health <= 0 || ship._pendingDisembark || ship.state === 'moving') continue;
        if (ship.cargo?.length && ferry.tries < 8) {
            if (++ferry.tries > 4) ferry.landing = clampTargetToAllowed(ship, ...Object.values(findNearestLandPoint({ type: 'militia' }, ship.x, ship.y, 900)));
            setUnitDestination(ship, ferry.landing.x, ferry.landing.y);
            ship._pendingDisembark = true;
        } else if (!ferry.homeward) {
            ship.cargo = [];
            ferry.homeward = true;
            setUnitDestination(ship, ferry.home.x, ferry.home.y);
        } else if (!getAllUnits().some(unit => unit.target === ship) && !((gameState.gameTime || 0) - ship.lastHurt < 8000)) {
            // Laid up out of a fight only: under fire she would vanish from under the guns, which went on
            // shooting at the empty water. Off the battlefield, so nothing can take her for a target any more.
            ship.state = 'embarked';
            if (ship.isSelected) gameState.selectedUnits = gameState.selectedUnits.filter(unit => unit !== ship);
            gameState.enemyUnits.splice(i, 1);
        }
    }
}

function selectWaveTarget(enemyTC) {
    return findNearestHostileBuilding(enemyTC, Infinity, 'town-center') ||
        findNearestHostileBuilding(enemyTC);
}

// A computer town starts as a small settlement, not a lone keep.
function settleVillage(town) {
    if (typeof Terrain === 'undefined' || !Terrain.active()) return;
    const centre = getCombatCenter(town);
    const inward = Math.atan2(GAME_CONFIG.world.height / 2 - centre.y, GAME_CONFIG.world.width / 2 - centre.x);
    const plots = [['barracks', 0.75, 850], ['stable', -0.75, 870], ['archeryRange', 1.5, 830], ['blacksmith', -1.5, 820],
        ['craftery', 0.2, 990], ['university', -2.3, 840], ['house', 2.2, 780], ['house', 2.65, 820], ['house', -1.12, 1040], ['house', 1.12, 1040],
        ['defenseTower', -0.28, 920], ['shrine', -0.45, 1190], ['farm', -1.95, 1010], ['farm', 1.85, 1050], ['farm', 2.95, 960]];
    for (const [type, turn, reach] of plots) {
        for (let attempt = 0; attempt < 40; attempt++) {
            const angle = inward + turn + (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * 0.11;
            const away = reach + (attempt < 14 ? attempt * 12 : attempt % 5 * 46 - 60);            // a cramped isle: any gap round the keep will do
            const x = centre.x + Math.cos(angle) * away, y = centre.y + Math.sin(angle) * away;
            if (!canPlaceBuilding(type, x, y)) continue;
            const { width, height } = getBuildingConfig(type), { maxHealth } = getBuildingConfig(type);
            const building = { id: generateId(), type, player: town.player, faction: town.player, factionName: getFactionName(town),
                factionColor: getFactionColor(town), x: x - width / 2, y: y - height / 2, width, height, health: maxHealth, maxHealth,
                rallyPoint: null, trainingQueue: [] };
            getBuildingContainerForPlayer(town.player).push(building);
            if (type === 'farm') Object.assign(building, { crop: { ...Farms.newCrop(), phase: 'grow', sown: 1, growth: Math.random() * 0.8 } });
            else Terrain.settle(building);
            clearDecorations(building);
            break;
        }
    }
    (gameState.farmsAtStart ||= {})[town.player] = getBuildingsForPlayer(town.player).filter(Farms.isFarm).length;
    markPathfindingDirty();
    updatePathfindingGrid();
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
        { type: 'archer', count: 4 },
        { type: 'cavalry', count: 2 }
    ];
    for (const enemyTC of enemyTCs) settleVillage(enemyTC);
    if (typeof Wits !== 'undefined') for (const enemyTC of enemyTCs) Wits.settle(enemyTC);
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
                    health: getEffectiveUnitConfig({ type, player: enemyTC.player }).maxHealth,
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

// Soldiers a computer sends on an errand (js/witch.js, js/villages.js) stay there, defend themselves and join no attack.
const Envoys = (() => {
    const of = (owner, errand) => getUnitsForPlayer(owner).filter(unit => unit.envoy?.errand === errand && isUnitOnBattlefield(unit));
    // Taken from those farthest from any fight, and never more than a third of the army
    function send(owner, errand, spot, count) {
        const now = gameState.gameTime || 0, troops = getUnitsForPlayer(owner).filter(unit => isUnitOnBattlefield(unit) && !unit.leg && !['villager', 'priest'].includes(unit.type) && !GAME_CONFIG.units[unit.type]?.vessel && !ENGINES.has(unit.type));
        const free = troops.filter(unit => !unit.envoy && now - (unit.lastHurt ?? -1e9) > 10000 && Terrain.sameLand(unit.x, unit.y, spot.x, spot.y)).sort((a, b) => getDistance(a, spot) - getDistance(b, spot));
        const room = Math.floor(troops.length / 3) - troops.filter(unit => unit.envoy).length;
        if (room < count || free.length < count) return 0;
        free.slice(0, count).forEach((unit, i) => {
            const place = clampTargetToAllowed(unit, spot.x + (i - (count - 1) / 2) * 34, spot.y + i % 2 * 26);
            Object.assign(unit, { envoy: { errand, x: place.x, y: place.y }, state: 'idle', target: null, targetPoint: undefined });
            resetAttackPath(unit);
            Wits.march(unit, place);
        });
        return count;
    }
    function release(units, town) {
        const target = selectWaveTarget(town);
        for (const unit of units) { unit.envoy = null; if (target) assignAttackTarget(unit, target); }
    }
    const keep = unit => { if (unit.state === 'idle' && getDistance(unit, unit.envoy) > 70) Wits.march(unit, unit.envoy); };
    return { of, send, release, keep };
})();

function updateEnemyAI(unit, deltaTime = 16) {
    unit.aiThinkElapsed = (unit.aiThinkElapsed || 0) + deltaTime;
    const thinkInterval = unit.aiThinkInterval || (260 + Math.floor(Math.random() * 180));
    if (unit.aiThinkElapsed < thinkInterval) return;
    unit.aiThinkElapsed = 0;
    unit.aiThinkInterval = thinkInterval;
    if (unit.envoy) { Envoys.keep(unit); return; }

    if ((unit.state === 'idle' || unit.state === 'patrol') && getEffectiveUnitConfig(unit).attackRange > 0) {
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
    const difficulty = () => GAME_CONFIG.difficulties[gameState.difficulty] || GAME_CONFIG.difficulties[GAME_CONFIG.defaultDifficulty];

    let sinceFerries = 0;
    function tick(deltaTime) {
        if (!gameState.enemyBuildings || gameState.enemyBuildings.length === 0) return; // Enemy defeated

        if ((sinceFerries += deltaTime) >= 500) { sinceFerries = 0; tendFerries(); }
        if (typeof Wits !== 'undefined') Wits.tick(deltaTime);
        timeSinceLastWave += deltaTime;
        if (timeSinceLastWave >= (waveCount ? difficulty().waveMs : difficulty().peaceMs)) {
            timeSinceLastWave = 0;
            waveCount++;
            launchWave();
        }
    }

    // So many soldiers, in the mix for that many minutes of war. Everybody left over by rounding is on foot.
    function waveOf(size, age) {
        const share = age < 3 ? { militia: 0.6, archer: 0.4 } : age < 9 ? { warrior: 0.4, archer: 0.4, cavalry: 0.2 } : { warrior: 0.3, crossbowman: 0.3, cavalry: 0.2, elite: 0.2 };
        const total = Math.max(2, Math.round(size)), groups = Object.entries(share).map(([type, part]) => ({ type, count: Math.floor(total * part) }));
        groups[0].count += total - groups.reduce((sum, { count }) => sum + count, 0);
        if (age >= 9 && total >= 8) groups.push({ type: waveCount % 2 ? 'catapult' : waveCount % 4 ? 'vehicle' : 'ballista', count: Math.ceil(total / 16) });
        if (age >= 3 && total >= 5) groups.push({ type: 'priest', count: 1 });
        return groups.filter(({ count }) => count);
    }

    function launchWave() {
        const enemyTCs = gameState.enemyBuildings.filter(b =>
            b.type === 'town-center' &&
            (typeof isComputerFaction !== 'function' ? isEnemyFaction(b) : isComputerFaction(b))
        );
        if (enemyTCs.length === 0) return;

        // Waves grow with the minutes since the first, in number and in kind.
        const { men, more, most, growth, waveMs, units } = difficulty(), minutes = (waveCount - 1) * waveMs / 60000;
        // Several computers march at the same time: each sends fewer, or nobody could stand against three.
        const size = Math.min(most, men + more * minutes) / enemyTCs.length ** 0.75;
        const composition = waveOf(size, minutes * growth);

        let spawnedCount = 0;
        enemyTCs.forEach(enemyTC => {
            let remaining = units -
                gameState.enemyUnits.filter(unit => unit.player === enemyTC.player && unit.type !== 'villager' && unit.health > 0).length;
            if (remaining <= 0) return;
            const thinks = typeof Wits !== 'undefined' && typeof Terrain !== 'undefined' && Terrain.active(), fresh = [];
            const targetBuilding = thinks ? Wits.targetFor(enemyTC.player, enemyTC) : selectWaveTarget(enemyTC);
            const goal = thinks && !Terrain.data.apart ? Wits.hillFor(enemyTC.player, enemyTC) : null;
            if (goal?.abroad) bridgeTowards(enemyTC, goal);
            else if (targetBuilding) bridgeTowards(enemyTC, targetBuilding);
            const from = getCombatCenter(enemyTC), to = targetBuilding && getCombatCenter(targetBuilding);
            hill = thinks && Terrain.data.apart ? Wits.hillFor(enemyTC.player, enemyTC) : null, crew = [];
            // To the hill first, where it is the goal: by ship only if it lies on another land
            const bySea = hill ? hill.abroad : to && typeof Terrain !== 'undefined' && Terrain.active() && Terrain.data.apart && !Terrain.sameLand(from.x, from.y, to.x, to.y);
            let baseSpawnedCount = 0;
            const fed = Farms.supply(enemyTC.player) * Villages.support(enemyTC.player);         // burnt fields feed fewer soldiers, friendly villages more
            (thinks && targetBuilding ? Wits.compose(enemyTC.player, composition, targetBuilding.player) : composition).forEach(group => {
                if (group.type === 'priest' && !getBuildingsForPlayer(enemyTC.player).some(Faith.isShrine)) return;
                for (let i = 0; i < Math.max(1, Math.round(group.count * fed)); i++) {
                    if (remaining <= 0) break;
                    const cfg = getEffectiveUnitConfig({ type: group.type, player: enemyTC.player });
                    if (!cfg.maxHealth) continue;
                    const spawn = bySea ? from : findSpawnPointNearBuilding(enemyTC, group.type);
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

                    if (bySea) crew.push(newUnit);
                    else { gameState.enemyUnits.push(newUnit); fresh.push(newUnit); }
                    remaining--;
                    spawnedCount++;
                    baseSpawnedCount++;
                }
            });
            if (bySea) {
                const all = [...crew], sent = ferryWave(enemyTC, hill || targetBuilding, crew);
                if (hill) Wits.guardHill(all.filter(unit => unit.embarkedIn), hill);
                spawnedCount -= baseSpawnedCount - sent;
                baseSpawnedCount = sent;
            } else if (thinks) Wits.dispatch(enemyTC.player, enemyTC, fresh, targetBuilding);

            if (baseSpawnedCount > 0 && targetBuilding && typeof SFX !== 'undefined') {
                SFX.signal(targetBuilding.player,'wave');
            }
            if (baseSpawnedCount > 0 && typeof UI !== 'undefined' && UI.minimapPing) {
                UI.minimapPing(enemyTC.x, enemyTC.y, getFactionColor(enemyTC));
            }
        });

        if (spawnedCount > 0) {
            showNotification(`Warning! An enemy wave of ${spawnedCount} units approaches!`);
        }
    }

    const reset = () => { timeSinceLastWave = waveCount = sinceFerries = 0; };
    return { tick, reset };
})();
