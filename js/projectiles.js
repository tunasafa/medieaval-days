// ============================================================
// Projectile System
// ============================================================

const ProjectileSystem = (function () {
    const projectiles = [];
    let remoteShots = [];
    const navalImpacts = [];
    let nextImpactId = 0;
    let lastRemoteImpactId = 0;
    const PROJECTILE_TYPES = {
        arrow: { speed: 600, size: 8, width: 1.5, color: '#8B5A2B', tipColor: '#CFD8DC', trailLength: 3, arc: false, impactFn: 'emitArrowImpact' },
        bolt: { speed: 550, size: 10, width: 2, color: '#5D4037', tipColor: '#B0BEC5', trailLength: 4, arc: false, impactFn: 'emitArrowImpact' },
        catapult_stone: { speed: 300, size: 6, width: 6, color: '#8C8C84', tipColor: '#A0A0A0', trailLength: 5, arcHeight: 200, worldArcHeight: 170, impactFn: 'emitSiegeImpact' },
        ballista_bolt: { speed: 500, size: 14, width: 2.5, color: '#6D4C41', tipColor: '#CFD8DC', trailLength: 5, arc: false, impactFn: 'emitSiegeImpact' },
        javelin: { speed: 520, size: 16, width: 2, color: '#7A5A34', tipColor: '#D8DEE2', trailLength: 3, worldArcHeight: 20, impactFn: 'emitArrowImpact' },
        pitch_pot: { speed: 290, size: 8, width: 8, color: '#2B211C', tipColor: '#FF8A2B', trailLength: 7, arcHeight: 180, worldArcHeight: 130, impactFn: 'emitFireburst' },
        naval_bomb: { speed: 460, size: 8, width: 8, color: '#37302B', tipColor: '#F6AE55', trailLength: 7, arcHeight: 104, worldArcHeight: 104, impactFn: 'emitNavalImpact' }
    };

    // Shots leave from the hands that loose them (js/render/moves.mjs), or from the crew on a wagon.
    const HANDS = { arrow: 35, bolt: 35, javelin: 41 }, WAGON = 20;
    const launchHeight = (type, unitType) => HANDS[type] ? HANDS[type] + (unitType === 'vehicle' ? WAGON : 0) : 22;

    function getProjectileType(unitType, owner = null) {
        const config = owner && typeof getCivilizationModifiedUnit === 'function' ? getCivilizationModifiedUnit(unitType, owner) : null;
        if (config?.projectile !== undefined) return config.projectile;
        switch (unitType) {
            case 'archer': return 'arrow'; case 'crossbowman': return 'bolt';
            case 'catapult': return 'catapult_stone'; case 'ballista': return 'ballista_bolt';
            case 'warship': return 'naval_bomb'; default: return null;
        }
    }

    function spawn(fromUnit, target, targetPoint, options = {}) {
        const projType = options.type || getProjectileType(fromUnit.type, fromUnit.player);
        if (!projType) return null;
        const config = PROJECTILE_TYPES[projType];

        let tx, ty;
        if (projType === 'naval_bomb' && targetPoint) {
            ({ x: tx, y: ty } = targetPoint);
        }
        else if (target && target.width && getBuildingGroundParts(target)) {
            ({ x: tx, y: ty } = closestBuildingGroundPoint(fromUnit.x, fromUnit.y, target));
        }
        else if (target && target.width) { tx = target.x + target.width/2; ty = target.y + target.height/2; }
        else if (targetPoint) { tx = targetPoint.x; ty = targetPoint.y; }
        else if (target) { tx = target.x; ty = target.y; }
        else return null;

        const dx = tx - fromUnit.x, dy = ty - fromUnit.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1 && projType !== 'naval_bomb') return null;

        const damage = options.damage ?? (typeof getUnitAttack === 'function'
            ? getUnitAttack(fromUnit)
            : GAME_CONFIG.units[fromUnit.type]?.attack || 0);

        const modifiers = typeof getModifiersForPlayer === 'function' && typeof isHumanFaction === 'function' && isHumanFaction(fromUnit)
            ? getModifiersForPlayer(fromUnit.player)
            : null;
        // Apply ballistics tech speed multiplier for the firing player's own tech state.
        const speedMult = 1 + (modifiers?.projectileSpeedMult || 0);
        const finalSpeed = config.speed * speedMult;

        const unitConfig = options.type ? null : getEffectiveUnitConfig(fromUnit);
        const volley = options.volley ? 1 : unitConfig?.volley || 1;
        for (let shot = 1; shot < volley; shot++) {
            const side = (shot - (volley - 1) / 2) * 26;
            spawn({ ...fromUnit, x: fromUnit.x - dy / Math.max(1, dist) * side, y: fromUnit.y + dx / Math.max(1, dist) * side },
                target, targetPoint, { volley: true });
        }
        const totalDist = Math.max(1, dist);
        const launch = options.firingHeight || unitConfig?.crewHeight || launchHeight(projType, fromUnit.type);
        const proj = {
            x: fromUnit.x, y: fromUnit.y, startX: fromUnit.x, startY: fromUnit.y, targetX: tx, targetY: ty,
            totalDist, traveled: 0, speed: finalSpeed, vx: dx / totalDist * finalSpeed, vy: dy / totalDist * finalSpeed,
            type: projType, config, target, damage, fromPlayer: fromUnit.player, angle: Math.atan2(dy, dx),
            trail: [], arcOffset: 0, height: launch, launch, alive: true, attackerType: options.type ? null : fromUnit.type, shooter: options.volley || options.type ? null : fromUnit,
            blast: unitConfig?.splash ? { splash: unitConfig.splash, burn: unitConfig.burn } : null
        };
        if (options.firingHeight || unitConfig?.crewHeight) proj.firingHeight = options.firingHeight || unitConfig.crewHeight;
        projectiles.push(proj);
        return proj;
    }

    function damageTarget(target, damage, shot = null) {
        if (!isUnitOnBattlefield(target)) return;
        if (shot?.attackerType && typeof strikeDamage === 'function') {
            damage = strikeDamage({ type: shot.attackerType, player: shot.fromPlayer }, target, damage);
        }
        wound(target, damage, shot?.shooter);
    }

    function blastNavalBomb(bomb) {
        const radius = GAME_CONFIG.units.warship.blastRadius;
        const impact = { x: bomb.targetX, y: bomb.targetY, id: ++nextImpactId, time: gameState.gameTime || 0 };
        navalImpacts.push(impact);
        for (const unit of getNearbyUnits(impact, radius)) {
            if (caughtInBlast(unit) && getCombatDistance(impact, unit) <= radius) damageTarget(unit, bomb.damage);       // friend or foe
        }
        for (const animal of animalsWithin(impact, radius)) wound(animal, bomb.damage, bomb.shooter || { ...impact, player: bomb.fromPlayer });
        for (const building of getAllBuildings()) {
            if (building.health > 0 && caughtInBlast(building) &&
                getBuildingBoundaryDistance(impact.x, impact.y, building) <= radius) damageTarget(building, bomb.damage);
        }
    }

    function playImpact(type, x, y) {
        const impactFn = PROJECTILE_TYPES[type].impactFn;
        if (typeof ParticleSystem !== 'undefined') ParticleSystem[impactFn](x, y);
        if (typeof SFX === 'undefined' || (typeof FogOfWar !== 'undefined' && !FogOfWar.isVisible(x,y))) return;
        if (type === 'arrow' || type === 'bolt') {
            SFX.arrowHit(x, y);
        } else {
            SFX.siegeHit(x, y);
        }
    }

    function update(dt) {
        while (navalImpacts.length && (gameState.gameTime || 0) - navalImpacts[0].time > 500) navalImpacts.shift();
        const dtSec = dt / 1000;
        for (let i = projectiles.length - 1; i >= 0; i--) {
            const p = projectiles[i];
            if (!p.alive) { projectiles.splice(i, 1); continue; }

            p.trail.push({ x: p.x, y: p.y - p.arcOffset });
            if (p.trail.length > p.config.trailLength) p.trail.shift();

            // Game keeps running while the arrow flies.
            if (p.target?.player === 'wild' && p.target.health > 0) { p.targetX = p.target.x; p.targetY = p.target.y; }
            p.traveled += p.speed * dtSec;
            const t = Math.min(1, p.traveled / p.totalDist);
            const arc = 4 * t * (1 - t);
            p.x = p.startX + (p.targetX - p.startX) * t;
            p.y = p.startY + (p.targetY - p.startY) * t;
            p.arcOffset = (p.config.arcHeight || 0) * arc;
            p.height = 22 + (p.launch - 22) * (1 - t) + (p.config.worldArcHeight || 0) * arc;

            if (t >= 1) {
                if (p.type === 'naval_bomb') blastNavalBomb(p);
                else damageTarget(p.target, p.damage, p);
                if (p.blast) splashDamage(p);
                playImpact(p.type, p.x, p.y);
                projectiles.splice(i, 1);
            }
        }
    }

    function draw(ctx, camera) {
        if (!projectiles.length && !remoteShots.length) return;
        ctx.save();
        for (const p of [...projectiles, ...remoteShots]) {
            const sx = p.x - camera.x, sy = p.y - camera.y - p.arcOffset;
            if (sx < -30 || sx > GAME_CONFIG.canvas.width + 30 || sy < -30 || sy > GAME_CONFIG.canvas.height + 30) continue;

            const cfg = p.config;
            const projectileModifiers = typeof getModifiersForPlayer === 'function' && typeof isHumanFaction === 'function' && isHumanFaction(p.fromPlayer)
                ? getModifiersForPlayer(p.fromPlayer)
                : null;
            const isFireArrow = (p.type === 'arrow' || p.type === 'bolt') && !!projectileModifiers?.projectileFire;

            if (p.trail.length > 1) {
                ctx.save(); ctx.globalAlpha = 0.3;
                ctx.strokeStyle = isFireArrow ? '#FF6B00' : cfg.color;
                ctx.lineWidth = isFireArrow ? cfg.width * 1.5 : cfg.width * 0.6;
                ctx.beginPath(); ctx.moveTo(p.trail[0].x - camera.x, p.trail[0].y - camera.y);
                for (let j = 1; j < p.trail.length; j++) ctx.lineTo(p.trail[j].x - camera.x, p.trail[j].y - camera.y);
                ctx.lineTo(sx, sy); ctx.stroke(); ctx.restore();
            }

            ctx.save(); ctx.translate(sx, sy);
            if (cfg.arcHeight) {
                ctx.fillStyle = cfg.color; ctx.beginPath(); ctx.arc(0, 0, cfg.width/2, 0, Math.PI*2); ctx.fill();
                if (p.type === 'naval_bomb') {
                    ctx.fillStyle = cfg.tipColor;
                    ctx.beginPath(); ctx.arc(-2, -3, 2, 0, Math.PI * 2); ctx.fill();
                }
            } else {
                ctx.rotate(p.angle);
                ctx.strokeStyle = cfg.color; ctx.lineWidth = cfg.width;
                ctx.beginPath(); ctx.moveTo(-cfg.size, 0); ctx.lineTo(0, 0); ctx.stroke();
                ctx.fillStyle = cfg.tipColor; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(-2, -2); ctx.lineTo(-2, 2); ctx.fill();
            }
            ctx.restore();
        }
        ctx.restore();
    }

    function serializeShots(canSee, includeTowerShots) {
        return projectiles.filter(p => canSee(p))
            .slice(0, 256).map(p => ({
                x: Math.round(p.x), y: Math.round(p.y), vx: p.vx, vy: p.vy, type: p.type,
                angle: p.angle, height: Math.round(p.height), arcOffset: Math.round(p.arcOffset)
            }));
    }

    function showRemoteShots(shots, impacts) {
        remoteShots = shots.filter(shot => PROJECTILE_TYPES[shot.type]).map(shot => ({
            ...shot, arcOffset: shot.arcOffset || 0, config: PROJECTILE_TYPES[shot.type], trail: []
        }));
        for (const impact of impacts) {
            if (impact.id <= lastRemoteImpactId) continue;
            lastRemoteImpactId = impact.id;
            playImpact('naval_bomb', impact.x, impact.y);
        }
    }

    return { spawn, update, draw, getProjectileType, serializeShots, showRemoteShots,
        resetRemoteShots: () => { remoteShots = []; lastRemoteImpactId = 0; },
        serializeNavalImpacts: canSee => navalImpacts.filter(canSee),
        getCount: () => projectiles.length,
        forEachActive: visit => {
            projectiles.forEach(p => { if (p.alive) visit(p); });
            remoteShots.forEach(visit);
        } };
})();
