const KingdomArt = (() => {
    const frameSize = 40;
    const objectSize = 96;
    const unitTypes = [
        'villager', 'militia', 'warrior', 'axeman', 'archer', 'crossbowman', 'catapult', 'ballista',
        'fishingBoat', 'transportSmall', 'transportLarge', 'warship'
    ];
    const buildings = ['townCenter', 'house', 'barracks', 'archeryRange', 'craftery', 'blacksmith', 'university', 'navy'];
    const scenery = [
        'food1', 'food2', 'food3', 'food4', 'food5', 'wood1', 'wood2', 'wood3', 'wood4',
        'stone1', 'stone2', 'gold1', 'gold2', 'tree1', 'tree2', 'tree3', 'bush1', 'bush2', 'bush3', 'bush4'
    ];
    const unitRows = new Map(unitTypes.map((name, row) => [name, row]));
    const objects = new Map([...buildings, ...scenery].map((name, index) => [name, index]));
    const combatTypes = new Set(unitTypes.filter(type => !['fishingBoat', 'transportSmall', 'transportLarge', 'villager'].includes(type)));
    const unitScale = { catapult: 4, ballista: 4, fishingBoat: 3.3, transportSmall: 3.8, transportLarge: 4.7, warship: 5.2 };

    function image(name) {
        if (!assetManager.isLoaded('art', name)) return null;
        const loaded = assetManager.getAsset('art', name);
        return loaded.naturalWidth > 0 ? loaded : null;
    }

    function usesKingdomArt(owner) {
        const civilization = gameState.civilizations?.[owner];
        return civilization ? civilization === 'kingdom' : owner === 'player';
    }

    function portrait(type, owner = 'player') {
        return usesKingdomArt(owner) && unitRows.has(type) ? `assets/art/portraits/${type}.png` : '';
    }

    function drawObject(ctx, name, x, y, width, height, opacity = 1) {
        const index = objects.get(name);
        if (index === undefined) return false;
        const atlas = image('valley-objects');
        if (!atlas) return false;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowBlur = 0;
        ctx.globalAlpha *= opacity;
        ctx.drawImage(atlas, index % 6 * objectSize, Math.floor(index / 6) * objectSize, objectSize, objectSize,
            x, y, width, height);
        ctx.restore();
        return true;
    }

    function drawBuilding(ctx, type, owner, width, height, opacity = 1) {
        if (type === 'defenseTower') {
            ctx.save();
            ctx.globalAlpha *= opacity;
            ctx.scale(width / 100, height / 100);
            ctx.fillStyle = '#514c40';
            ctx.fillRect(18, 30, 66, 64);
            ctx.fillStyle = getFactionConfig(owner).assetFolder === 'desert' ? '#c29c65' : '#9a9682';
            ctx.fillRect(13, 14, 69, 66);
            ctx.fillStyle = '#292a22';
            ctx.fillRect(26, 26, 42, 34);
            ctx.fillRect(44, 66, 12, 14);
            ctx.fillStyle = getFactionColor(owner);
            ctx.fillRect(50, 14, 24, 9);
            ctx.restore();
            return true;
        }
        if (!usesKingdomArt(owner)) return false;
        if (type !== 'town-center') return drawObject(ctx, type, 0, 0, width, height, opacity);
        return drawObject(ctx, 'townCenter', width * 0.08, height * 0.08, width * 0.84, height * 0.84, opacity);
    }

    function isUnit(unit) {
        return usesKingdomArt(unit.player) && unitRows.has(unit.type);
    }

    function facing(dx, dy) {
        return (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
    }

    function frameFor(unit, now) {
        const x = unit.__renderX ?? unit.x;
        const y = unit.__renderY ?? unit.y;
        const dx = x - (unit.__artX ?? x);
        const dy = y - (unit.__artY ?? y);
        unit.__artX = x;
        unit.__artY = y;
        const moving = dx * dx + dy * dy > 0.02;
        let frame = 0;
        if (moving) unit.__artFacing = facing(dx, dy);
        const phase = typeof unit.id === 'number' ? unit.id % 4 : 0;
        if (unit.state === 'attacking' && unit.target && combatTypes.has(unit.type)) {
            const { tx, ty } = computeAttackAim(unit, unit.target, unit.targetPoint);
            const range = GAME_CONFIG.units[unit.type].attackRange;
            if (Math.hypot(tx - unit.x, ty - unit.y) <= range + 30) {
                unit.__artFacing = facing(tx - unit.x, ty - unit.y);
                frame = 5 + (Math.floor(now / 145) + phase) % 3;
            }
        } else if (unit.state === 'fishing' || (!moving && unit.type === 'villager' &&
                   (unit.state === 'gathering' || unit.state === 'building'))) {
            const target = unit.targetResource || (unit.buildTargetId && findBuildingById(unit.buildTargetId));
            if (target) unit.__artFacing = facing(target.x + (target.width || 0) / 2 - unit.x,
                target.y + (target.height || 0) / 2 - unit.y);
            frame = 5 + (Math.floor(now / 155) + phase) % 3;
        }
        if (!frame && (moving || unit.state === 'moving' || unit.state === 'returning')) {
            frame = 1 + (Math.floor(now / 105) + phase) % 4;
        }
        return frame;
    }

    function drawUnit(ctx, unit, now) {
        if (!isUnit(unit)) return false;
        const atlas = image('kingdom-units');
        if (!atlas) return false;
        const frame = frameFor(unit, now);
        const scale = unitScale[unit.type] || 2.8;
        const size = frameSize * scale;
        unit.__spriteDrawWidth = size;
        unit.__spriteDrawHeight = size;
        ctx.shadowBlur = 0;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(atlas, (unit.__artFacing ?? 2) * frameSize,
            (unitRows.get(unit.type) * 8 + frame) * frameSize, frameSize, frameSize,
            -20 * scale, -24 * scale, size, size);
        return true;
    }

    return { image, portrait, drawObject, drawBuilding, drawUnit };
})();
