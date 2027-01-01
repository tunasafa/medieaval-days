function canCrewDefenseTower(unit) {
    return isUnitOnBattlefield(unit) && (unit.type === 'archer' || unit.type === 'crossbowman');
}

function assignTowerCrew(tower, units) {
    if (!hasFortifications() || tower.type !== 'defenseTower' || tower.underConstruction || tower.health <= 0) return 0;
    let remaining = GAME_CONFIG.buildings.defenseTower.capacity - (tower.crew?.length || 0) -
        getAllUnits().filter(unit => unit.garrisonTargetId === tower.id).length;
    let assigned = 0;
    for (const unit of units) {
        if (remaining <= 0) break;
        if (unit.player !== tower.player || !canCrewDefenseTower(unit) || unit.garrisonTargetId === tower.id) continue;
        const entrance = findSpawnPointNearBuilding(tower, unit.type);
        if (!entrance || !setUnitDestination(unit, entrance.x, entrance.y)) continue;
        unit.garrisonTargetId = tower.id;
        unit.target = null;
        unit.targetResource = null;
        assigned++;
        remaining--;
    }
    return assigned;
}

function boardDefenseTower(unit) {
    if (unit.garrisonTargetId == null) return false;
    const tower = findBuildingById(unit.garrisonTargetId);
    if (!tower || tower.health <= 0 || tower.underConstruction || tower.player !== unit.player ||
        (unit.state !== 'moving' && unit.state !== 'idle')) {
        unit.garrisonTargetId = null;
        return false;
    }
    const front = buildingInteractionBounds(tower);
    const doorX = front.x + front.width / 2;
    const doorY = front.y + front.height;
    const reach = getSpawnClearance(unit.type) + 35;
    // In a wall, a tower is entered from whichever side its crew can get to.
    const nearDoor = unit.y >= doorY && Math.hypot(unit.x - doorX, unit.y - doorY) <= reach ||
        towerHasWall(tower) && Math.hypot(Math.max(front.x - unit.x, 0, unit.x - front.x - front.width), Math.max(front.y - unit.y, 0, unit.y - doorY)) <= reach;
    if (!nearDoor && unit.state === 'moving') return false;
    unit.garrisonTargetId = null;
    tower.crew ||= [];
    if (!nearDoor || tower.crew.length >= GAME_CONFIG.buildings.defenseTower.capacity) return false;
    unit.state = 'garrisoned';
    unit.isSelected = false;
    unit.path = null;
    unit.targetX = unit.targetY = undefined;
    unit.requestedTargetX = unit.requestedTargetY = undefined;
    gameState.selectedUnits = gameState.selectedUnits.filter(selected => selected !== unit);
    tower.crew.push(unit);
    if (typeof ParticleSystem !== 'undefined') ParticleSystem.emitDust(doorX,doorY);
    return true;
}

function releaseDefenseTowerCrew(tower, destroyed = false) {
    if (tower.type !== 'defenseTower' || !tower.crew?.length) return 0;
    const remaining = [];
    for (const unit of tower.crew) {
        const exit = findSpawnPointNearBuilding(tower, unit.type);
        if (exit) {
            unit.x = unit.prevX = exit.x;
            unit.y = unit.prevY = exit.y;
            unit.state = 'idle';
            if (typeof ParticleSystem !== 'undefined') ParticleSystem.emitDust(exit.x,exit.y);
            unit.nextDefenseAt = (gameState.gameTime || 0) + 500;
        } else if (destroyed) {
            unit.health = 0;
            handleUnitDeath(unit);
        } else remaining.push(unit);
    }
    const removed = tower.crew.length - remaining.length;
    tower.crew = remaining;
    return removed;
}

function updateDefenseTowers() {
    if (!hasFortifications()) return;
    const config = GAME_CONFIG.buildings.defenseTower;
    for (const tower of getAllBuildings()) {
        if (tower.type !== 'defenseTower' || tower.underConstruction || tower.health <= 0 ||
            gameState.gameTime < (tower.nextVolleyAt || 0)) continue;
        const center = { ...getCombatCenter(tower), player: tower.player };
        const target = findNearestHostileUnit(center, config.attackRange, enemy => canFactionSeeEntity(tower.player, enemy) &&
            hasGroundLineOfFire(center, enemy, config.firingHeight));
        if (!target) {
            tower.nextVolleyAt = gameState.gameTime + 250;
            continue;
        }
        tower.nextVolleyAt = gameState.gameTime + config.reloadMs;
        const type = getFactionConfig(tower).assetFolder === 'desert' ? 'arrow' : 'bolt';
        const bonus = getModifiersForPlayer(tower.player).towerDamage;
        ProjectileSystem.spawn(center, target, null, { type, damage: config.projectileDamage + bonus, firingHeight: config.firingHeight });
        (tower.crew || []).forEach((unit, index) => {
            const origin = { ...center, x: center.x + (index + 1) * 5 - 12 };
            ProjectileSystem.spawn(origin, target, null, { type: ProjectileSystem.getProjectileType(unit.type),
                damage: config.crewDamage + bonus, firingHeight: config.firingHeight });
        });
    }
}
