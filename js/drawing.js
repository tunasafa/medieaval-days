// Drawing Functions
// Simple DOM overlay for animated GIF units so they animate like regular images
let __unitOverlayDiv = null;
let __overlaySyncAt = 0;
let __overlayRectKey = '';
let __unitOverlayCleanupAt = 0;
let __lastMinimapDrawAt = -Infinity;
const __minimapBaseCache = {
    key: null,
    canvas: null
};

function getUnitOverlay() {
    if (!__unitOverlayDiv) {
        __unitOverlayDiv = document.createElement('div');
        __unitOverlayDiv.id = 'unit-overlay';
        __unitOverlayDiv.style.position = 'absolute';
        __unitOverlayDiv.style.left = '0px';
        __unitOverlayDiv.style.top = '0px';
        __unitOverlayDiv.style.width = '0px';
        __unitOverlayDiv.style.height = '0px';
        __unitOverlayDiv.style.pointerEvents = 'none';
        __unitOverlayDiv.style.overflow = 'hidden';
        __unitOverlayDiv.style.zIndex = '2'; // above canvas
        document.body.appendChild(__unitOverlayDiv);
    }
    return __unitOverlayDiv;
}

function getMinimapBaseLayer(minimapCanvas, scaleX, scaleY) {
    const tileVersion = tilemap?.version || 0;
    const key = [
        minimapCanvas.width,
        minimapCanvas.height,
        GAME_CONFIG.world.width,
        GAME_CONFIG.world.height,
        tileVersion,
        gameState.worldObjects.length
    ].join('|');

    if (__minimapBaseCache.key === key && __minimapBaseCache.canvas) {
        return __minimapBaseCache.canvas;
    }

    const base = document.createElement('canvas');
    base.width = minimapCanvas.width;
    base.height = minimapCanvas.height;
    const baseCtx = base.getContext('2d');

    const painted = typeof Terrain !== 'undefined' && Terrain.active();
    if (painted) baseCtx.drawImage(Terrain.paint(base.width, base.height), 0, 0);
    else {
        baseCtx.fillStyle = '#2a8f52';
        baseCtx.fillRect(0, 0, base.width, base.height);
    }

    if (!painted && tilemap && tilemap.hasWater) {
        const cellW = tilemap.tileSize * scaleX;
        const cellH = tilemap.tileSize * scaleY;
        for (let ty = 0; ty < tilemap.height; ty++) {
            for (let tx = 0; tx < tilemap.width; tx++) {
                if (tilemap.getTile(tx, ty) !== TILE_TYPES.WATER) continue;
                const worldX = (tx + 0.5) * tilemap.tileSize;
                const worldY = (ty + 0.5) * tilemap.tileSize;
                const depth = typeof tilemap.depthAt === 'function' ? tilemap.depthAt(worldX, worldY) : 1;
                const palette = WATER_PALETTE[Math.max(0, Math.min(WATER_PALETTE.length - 1, depth))] || WATER_PALETTE[1];
                baseCtx.fillStyle = `rgb(${palette.primary[0]}, ${palette.primary[1]}, ${palette.primary[2]})`;
                baseCtx.fillRect(tx * tilemap.tileSize * scaleX, ty * tilemap.tileSize * scaleY, Math.ceil(cellW) + 1, Math.ceil(cellH) + 1);
            }
        }
    }

    gameState.worldObjects.forEach(obj => {
        if (obj.type === 'resource' || obj.type === 'decoration' || (tilemap?.hasWater && obj.type === 'water')) return;
        baseCtx.fillStyle = obj.type === 'water' || obj.type === 'bridge' ? obj.color : '#696969';
        baseCtx.fillRect(obj.x * scaleX, obj.y * scaleY,
            Math.max(1, obj.width * scaleX), Math.max(1, obj.height * scaleY));
    });

    __minimapBaseCache.key = key;
    __minimapBaseCache.canvas = base;
    return base;
}

function syncOverlayToCanvas() {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) return;
    const now = performance.now();
    const zoom = (typeof gameState !== 'undefined' && gameState.zoomLevel) || 1.0;
    const quickKey = `${canvas.clientWidth}|${canvas.clientHeight}|${zoom}`;
    if (now - __overlaySyncAt < 250 && __overlayRectKey === quickKey) return;
    __overlaySyncAt = now;
    const rect = canvas.getBoundingClientRect();
    const overlay = getUnitOverlay();
    const left = `${rect.left + window.scrollX}px`;
    const top = `${rect.top + window.scrollY}px`;
    if (overlay.style.left !== left) overlay.style.left = left;
    if (overlay.style.top !== top) overlay.style.top = top;

    // Match the canvas zoom level
    const width = `${rect.width / zoom}px`;
    const height = `${rect.height / zoom}px`;
    const transform = `scale(${zoom})`;
    if (overlay.style.width !== width) overlay.style.width = width;
    if (overlay.style.height !== height) overlay.style.height = height;
    if (overlay.style.transform !== transform) overlay.style.transform = transform;
    if (overlay.style.transformOrigin !== '0px 0px') overlay.style.transformOrigin = '0 0';
    __overlayRectKey = quickKey;
}

// Compute the aim point for attack direction/range checks.
// If targetPoint is provided, use it. If target has width/height (e.g., a building),
// aim at the nearest point on its rectangle to the unit. Otherwise, aim at target center.
function computeAttackAim(unit, target, targetPoint) {
    // If target is a building (has width/height), always aim at the nearest point
    // on its rectangle to the unit, regardless of a provided targetPoint.
    if (target && typeof target.x === 'number' && typeof target.y === 'number') {
        const hasBox = target.width != null && target.height != null;
        if (hasBox) {
            const point = closestBuildingGroundPoint(unit.x, unit.y, target);
            return { tx: point.x, ty: point.y };
        }
    }
    // For point/unit targets without a bounding box, prefer explicit targetPoint
    if (targetPoint && typeof targetPoint.x === 'number' && typeof targetPoint.y === 'number') {
        return { tx: targetPoint.x, ty: targetPoint.y };
    }
    if (target && typeof target.x === 'number' && typeof target.y === 'number') {
        const cx = target.x + (target.width ? target.width / 2 : 0);
        const cy = target.y + (target.height ? target.height / 2 : 0);
        return { tx: cx, ty: cy };
    }
    return { tx: unit.x, ty: unit.y };
}


function mapDirForAssets(dir) {
    switch (dir) {
        case 'southeast': return 'southwest';
        case 'southwest': return 'southeast';
        case 'northeast': return 'northwest';
        case 'northwest': return 'northeast';
        case 'east': return 'west';
        case 'west': return 'east';
        default: return dir;
    }
}

const FACTION_ASSET_FOLDERS = {
    enemy: 'enemy',
    'enemy-1': 'enemy',
    'enemy-2': 'desert',
    'enemy-3': 'gothic_vampiric',
    'enemy-4': 'jagged_warlike',
    desert: 'desert',
    eastern: 'eastern',
    gothic: 'gothic_vampiric',
    vampiric: 'gothic_vampiric',
    vampire: 'gothic_vampiric',
    vampires: 'gothic_vampiric',
    gothic_vampiric: 'gothic_vampiric',
    warlike: 'jagged_warlike',
    jagged: 'jagged_warlike',
    jagged_warlike: 'jagged_warlike'
};

function getFactionAssetName(owner, name) {
    const faction = typeof getFactionConfig === 'function' ? getFactionConfig(owner) : null;
    const folder = faction?.assetFolder || FACTION_ASSET_FOLDERS[String(owner || '').toLowerCase()];
    return folder ? `${folder}/${name}` : name;
}

function getLoadedUnitAssetName(unit, name) {
    if (!name) return null;
    const preferred = getFactionAssetName(unit.player, name);
    if (assetManager.isLoaded('units', preferred) && assetManager.isGifAsset('units', preferred)) {
        return preferred;
    }
    if (
        preferred !== name &&
        assetManager.isLoaded('units', preferred) &&
        assetManager.isLoaded('units', name) &&
        assetManager.isGifAsset('units', name)
    ) {
        return name;
    }
    if (preferred === name && assetManager.isLoaded('units', name) && assetManager.isGifAsset('units', name)) {
        return name;
    }
    return null;
}

function queueUnitAssetLoad(unit, name) {
    if (!name) return;
    const preferred = getFactionAssetName(unit.player, name);
    assetManager.loadAsset('units', preferred).then(() => {
        if (
            preferred !== name &&
            assetManager.isLoaded('units', preferred) &&
            !assetManager.isGifAsset('units', preferred)
        ) {
            assetManager.loadAsset('units', name).catch(() => {});
        }
    }).catch(() => {});
}

function selectUnitGifAsset(unit, candidates) {
    for (const name of candidates) {
        const loadedName = getLoadedUnitAssetName(unit, name);
        if (loadedName) {
            return assetManager.getAsset('units', loadedName);
        }
    }
    candidates.forEach(name => queueUnitAssetLoad(unit, name));
    return null;
}

function getUnitHealthBarMetrics(unit) {
    if (unit.type === 'catapult' || unit.type === 'ballista') {
        const spriteHeight = unit.__spriteDrawHeight || 96;
        return {
            x: -18,
            y: -Math.ceil(spriteHeight / 2 + 10),
            width: 36,
            height: 4
        };
    }

    return { x: -15, y: -35, width: 30, height: 4 };
}

function getBuildingAssetName(building, name) {
    const preferred = getFactionAssetName(building.player, name);
    if (preferred !== name && !assetManager.isLoaded('buildings', preferred)) {
        assetManager.loadAsset('buildings', preferred).catch(() => {});
    }
    if (
        preferred !== name &&
        assetManager.isLoaded('buildings', preferred) &&
        assetManager.getAsset('buildings', preferred).src
    ) {
        return preferred;
    }
    return name;
}

function getBuildingRenderAssetName(type) {
    if (type === 'town-center') return 'townCenter';
    if (type === 'blacksmith') return 'craftery';

    return type;
}

function drawPolygon(ctx, points, fillStyle, strokeStyle = null, lineWidth = 1) {
    if (!points || points.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
    }
    if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
}

function interpolatePoint(a, b, t) {
    return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t
    };
}

function getBridgeIsoGeometry(x, y, width, height, orientation = 'horizontal') {
    const isHorizontal = orientation !== 'vertical';
    const cross = isHorizontal ? height : width;
    const long = isHorizontal ? width : height;
    const deckCross = Math.min(cross * 0.66, Math.max(64, cross - 32));
    const endInset = Math.min(34, Math.max(18, long * 0.06));
    const skew = Math.min(22, Math.max(12, deckCross * 0.24));
    const drop = Math.min(13, Math.max(7, deckCross * 0.12));
    const railGap = Math.max(9, Math.min(14, deckCross * 0.12));

    if (isHorizontal) {
        const top = y + (height - deckCross) / 2;
        const bottom = top + deckCross;
        const left = x + endInset;
        const right = x + width - endInset;
        return {
            isHorizontal,
            drop,
            railGap,
            leftEnd: [
                { x: x + 4, y: y + height / 2 + skew * 0.35 },
                { x: left, y: top + skew },
                { x: left, y: bottom + skew },
                { x: x + 4, y: y + height / 2 + deckCross * 0.46 + skew * 0.35 }
            ],
            rightEnd: [
                { x: right, y: top - skew },
                { x: x + width - 4, y: y + height / 2 - deckCross * 0.46 - skew * 0.35 },
                { x: x + width - 4, y: y + height / 2 - skew * 0.35 },
                { x: right, y: bottom - skew }
            ],
            topFace: [
                { x: left, y: top + skew },
                { x: right, y: top - skew },
                { x: right, y: bottom - skew },
                { x: left, y: bottom + skew }
            ]
        };
    }

    const left = x + (width - deckCross) / 2;
    const right = left + deckCross;
    const top = y + endInset;
    const bottom = y + height - endInset;
    return {
        isHorizontal,
        drop,
        railGap,
        leftEnd: [
            { x: x + width / 2 - deckCross * 0.46 - skew * 0.35, y: y + 4 },
            { x: x + width / 2 - skew * 0.35, y: y + 4 },
            { x: right - skew, y: top },
            { x: left - skew, y: top }
        ],
        rightEnd: [
            { x: left + skew, y: bottom },
            { x: right + skew, y: bottom },
            { x: x + width / 2 + skew * 0.35, y: y + height - 4 },
            { x: x + width / 2 - deckCross * 0.46 + skew * 0.35, y: y + height - 4 }
        ],
        topFace: [
            { x: left - skew, y: top },
            { x: right - skew, y: top },
            { x: right + skew, y: bottom },
            { x: left + skew, y: bottom }
        ]
    };
}

function drawBridgePlacementOutline(ctx, width, height, orientation, isValidPlacement) {
    const geom = getBridgeIsoGeometry(0, 0, width, height, orientation);
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2;
    drawPolygon(ctx, geom.topFace, null, isValidPlacement ? '#00ff00' : '#ff0000', 2);
    ctx.restore();
}

function drawBridgeDeck(ctx, x, y, width, height, orientation = 'horizontal', options = {}) {
    const alpha = options.alpha ?? 1;
    const valid = options.valid !== false;
    const geom = getBridgeIsoGeometry(x, y, width, height, orientation);
    const valley = typeof Terrain !== 'undefined' && Terrain.active();
    const deck = valid ? (valley ? '#a98156' : options.color || '#A66C3C') : '#A64A45';
    const deckDark = valid ? '#58351E' : '#672828';
    const rail = valid ? '#5C3720' : '#713333';
    const railLight = valid ? (valley ? '#c29c61' : '#B98249') : '#B96D68';
    const stone = valid ? '#9E9883' : '#8A6660';
    const stoneDark = valid ? '#625F54' : '#614443';
    const plankDark = valid ? 'rgba(54, 30, 17, 0.62)' : 'rgba(70, 20, 20, 0.45)';
    const plankLight = valid ? 'rgba(238, 188, 105, 0.34)' : 'rgba(255, 210, 210, 0.24)';
    const sideDrop = geom.drop;

    ctx.save();
    ctx.globalAlpha *= alpha;

    const shadow = geom.topFace.map(p => ({ x: p.x + 7, y: p.y + sideDrop + 4 }));
    drawPolygon(ctx, shadow, 'rgba(24, 16, 10, 0.28)');

    drawPolygon(ctx, geom.leftEnd, stone, stoneDark, 1.5);
    drawPolygon(ctx, geom.rightEnd, stone, stoneDark, 1.5);

    const top = geom.topFace;
    const sideFace = [
        top[3],
        top[2],
        { x: top[2].x + 4, y: top[2].y + sideDrop },
        { x: top[3].x + 4, y: top[3].y + sideDrop }
    ];
    drawPolygon(ctx, sideFace, deckDark, 'rgba(35, 21, 12, 0.65)', 1);
    drawPolygon(ctx, top, deck, deckDark, 2);

    ctx.strokeStyle = plankDark;
    ctx.lineWidth = 1.5;
    const planks = Math.max(4, Math.floor((geom.isHorizontal ? width : height) / 26));
    for (let i = 1; i < planks; i++) {
        const t = i / planks;
        const a = interpolatePoint(top[0], top[1], t);
        const b = interpolatePoint(top[3], top[2], t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
    }

    ctx.strokeStyle = plankLight;
    ctx.lineWidth = 1;
    const midA = interpolatePoint(top[0], top[3], 0.5);
    const midB = interpolatePoint(top[1], top[2], 0.5);
    ctx.beginPath();
    ctx.moveTo(midA.x, midA.y);
    ctx.lineTo(midB.x, midB.y);
    ctx.stroke();

    ctx.strokeStyle = rail;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const railTopA = interpolatePoint(top[0], top[3], 0.18);
    const railTopB = interpolatePoint(top[1], top[2], 0.18);
    const railBottomA = interpolatePoint(top[0], top[3], 0.82);
    const railBottomB = interpolatePoint(top[1], top[2], 0.82);
    ctx.beginPath();
    ctx.moveTo(railTopA.x, railTopA.y);
    ctx.lineTo(railTopB.x, railTopB.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(railBottomA.x, railBottomA.y);
    ctx.lineTo(railBottomB.x, railBottomB.y);
    ctx.stroke();

    ctx.strokeStyle = railLight;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(railTopA.x, railTopA.y - 1);
    ctx.lineTo(railTopB.x, railTopB.y - 1);
    ctx.stroke();

    const postCount = Math.max(3, Math.floor((geom.isHorizontal ? width : height) / 80));
    ctx.fillStyle = rail;
    for (let i = 0; i <= postCount; i++) {
        const t = i / postCount;
        const pa = interpolatePoint(railTopA, railTopB, t);
        const pb = interpolatePoint(railBottomA, railBottomB, t);
        ctx.fillRect(pa.x - 2, pa.y - geom.railGap * 0.4, 4, geom.railGap);
        ctx.fillRect(pb.x - 2, pb.y - geom.railGap * 0.4, 4, geom.railGap);
    }

    ctx.restore();
}

function drawWorldObjects(ctx) {
    const zoom = gameState.zoomLevel || 1.0;
    const viewW = GAME_CONFIG.canvas.width / zoom;
    const viewH = GAME_CONFIG.canvas.height / zoom;

    const valleyArt = typeof Terrain !== 'undefined' && Terrain.active() && typeof KingdomArt !== 'undefined';
    const now = performance.now(), climate = valleyArt ? Terrain.data?.climate : null;
    if (valleyArt) for (const thorn of Terrain.thorns()) {
        const x = thorn.x - gameState.camera.x, y = thorn.y - gameState.camera.y;
        if (x > -60 && x < viewW + 60 && y > -60 && y < viewH + 90) KingdomArt.drawPlant(ctx, thorn.spriteName, x, y, thorn.size);
    }
    gameState.worldObjects.forEach(obj => {
        const drawX = obj.x - gameState.camera.x;
        const drawY = obj.y - gameState.camera.y;
        if (drawX + obj.width < 0 || drawX > viewW ||
            drawY + obj.height < 0 || drawY > viewH) return;
        if (typeof FogOfWar !== 'undefined' && !FogOfWar.isLandmarkKnown(obj)) return;

        if (obj.species) {
            if (typeof KingdomArt !== 'undefined') KingdomArt.drawCarcass(ctx, obj, drawX + obj.width / 2, drawY + obj.height / 2);
            return;
        }
        const tree = valleyArt && KingdomArt.treePose(obj,now);
        if (obj.type === 'resource' && obj.amount <= 0 && !tree) return;
        if (tree) {
            ctx.save();
            ctx.translate(drawX + obj.width/2,drawY + obj.height);
            ctx.rotate(-tree.angle);
            KingdomArt.drawTree(ctx,obj.spriteName,climate,-obj.width/2,-obj.height,obj.width,obj.height);
            ctx.restore();
            return;
        }
        // The flat view has one picture of each, so a used-up heap is drawn smaller.
        const left = [1, 0.86, 0.72, 0.55][resourceStage(obj)];
        if (valleyArt && obj.spriteName && KingdomArt.drawTree(ctx, obj.spriteName, climate, drawX + obj.width * (1 - left) / 2,
            drawY + obj.height * (1 - left) * 0.8, obj.width * left, obj.height * left)) return;

    if (obj.type === 'resource') {
            ctx.save();
            ctx.translate(drawX, drawY);
            // The object footprint is now the source of truth for rendering.
            // Do not apply category-specific multipliers here: they made the
            // new large tree, stone, and metal artwork visually inconsistent
            // with the space reserved for it during placement.
            const scaleW = obj.width;
            const scaleH = obj.height;
            const offsetX = 0;
            const offsetY = 0;
            if (obj.spriteName) {
                drawAssetFitted(ctx, 'resources', obj.spriteName, offsetX, offsetY, scaleW, scaleH);
            } else {
                if (obj.resourceType === 'food') {
                    drawFoodIcon(ctx, obj.width / 8);
                } else if (obj.resourceType === 'wood') {
                    drawWoodIcon(ctx, obj.width / 8);
                } else if (obj.resourceType === 'stone') {
                    drawStoneIcon(ctx, obj.width / 8);
                } else if (obj.resourceType === 'gold') {
                    drawGoldIcon(ctx, obj.width / 8);
                }
            }
            ctx.restore();
        } else if (obj.type === 'decoration') {
            const offsetX = 0;
            const offsetY = 0;

            if (obj.spriteName) {
                drawAssetFitted(ctx, 'textures', obj.spriteName, drawX + offsetX, drawY + offsetY, obj.width, obj.height);
            }
        } else if (obj.type === 'water') {
            // Water is drawn by the tilemap system. Skip rectangle overlay.
            return;
        } else if (obj.type === 'bridge') {
            drawBridgeDeck(ctx, drawX, drawY, obj.width, obj.height, obj.orientation, { color: obj.color });
        } else {
            ctx.fillStyle = obj.color;
            ctx.fillRect(drawX, drawY, obj.width, obj.height);
        }
    });
}


function getUnitDomId(unit) {
    if (!unit.__uid) {
        unit.__uid = unit.id != null ? String(unit.id) : `${unit.type}-${Math.random().toString(36).slice(2)}`;
    }
    return unit.__uid;
}

function drawUnits(ctx) {

    syncOverlayToCanvas();
    const allUnits = getAllUnits();
    const now = performance.now();
    for (const animal of gameState.wildlife || []) {
        if (!canPlayerSeeEntity(animal)) continue;
        const x = animal.x - gameState.camera.x, y = animal.y - gameState.camera.y;
        KingdomArt.drawAnimal(ctx, animal, x, y, now);
        if (animal.health >= animal.maxHealth) continue;
        ctx.fillStyle = 'rgba(20,14,8,.7)';
        ctx.fillRect(x - 17, y - 52, 34, 5);
        ctx.fillStyle = '#d9a441';
        ctx.fillRect(x - 16, y - 51, 32 * Math.max(0, animal.health / animal.maxHealth), 3);
    }
    for (const unit of allUnits) {
        if (isUnitOnBattlefield(unit) && (isLocalPlayerEntity(unit) ||
            typeof canPlayerSeeEnemyUnit !== 'function' || canPlayerSeeEnemyUnit(unit))) {
            drawUnit(ctx, unit, now);
        } else if (unit._domGif) {
            unit._domGif.remove();
            unit._domGif = null;
        }
    }

    if (now - __unitOverlayCleanupAt < 500) return;
    __unitOverlayCleanupAt = now;
    const overlay = getUnitOverlay();
    const validIds = new Set(allUnits.map(u => getUnitDomId(u)));
    overlay.querySelectorAll('img[data-unit-id]').forEach(img => {
        if (!validIds.has(img.dataset.unitId)) {
            if (img.parentNode) img.parentNode.removeChild(img);
        }
    });
}

function drawUnit(ctx, unit, now = performance.now()) {
    const drawX = (unit.__renderX ?? unit.x) - gameState.camera.x;
    const drawY = (unit.__renderY ?? unit.y) - gameState.camera.y;
    const zoom = gameState.zoomLevel || 1.0;
    const viewW = GAME_CONFIG.canvas.width / zoom;
    const viewH = GAME_CONFIG.canvas.height / zoom;

    const margin = Math.max(110, unit.__spriteDrawWidth || 0, unit.__spriteDrawHeight || 0) / 2;
    const inView = !(drawX < -margin || drawX > viewW + margin ||
                    drawY < -margin || drawY > viewH + margin);
    if (!inView) {
        if (unit._domGif) {
            unit._domGif.remove();
            unit._domGif = null;
        }
        return;
    }

    ctx.save();
    ctx.translate(drawX, drawY);
    if (typeof KingdomArt !== 'undefined' && KingdomArt.drawUnit(ctx, unit, now)) {
        if (unit._domGif) {
            unit._domGif.remove();
            unit._domGif = null;
        }
        drawUnitIndicators(ctx, unit);
        ctx.restore();
        return;
    }
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    const unitSize = 24;

    let hasGif = false;
    let img = null;
    if (unit.type === 'villager' || unit.type === 'militia' || unit.type === 'warrior' || unit.type === 'axeman' || unit.type === 'archer') {
        const prevX = unit.__drawPrevX ?? unit.x;
        const prevY = unit.__drawPrevY ?? unit.y;
        const dx = unit.x - prevX;
        const dy = unit.y - prevY;
        unit.__drawPrevX = unit.x;
        unit.__drawPrevY = unit.y;
        const moving = Math.hypot(dx, dy) > 0.15;
        const dirs = ['east','northeast','north','northwest','west','southwest','south','southeast'];
        if (!unit._faceDir) unit._faceDir = 'south';
        if (moving) {
            const angle = Math.atan2(dy, dx);
            const idx = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
            unit._faceDir = dirs[idx];
        }

    let dir = unit._faceDir;

    unit._lastFaceNatural = unit._faceDir;


        let useGather = false;
        if (unit.type === 'villager' && unit.state === 'gathering' && unit.targetResource) {
            const rx = unit.targetResource.x + unit.targetResource.width / 2 + (unit.gatherOffset?.dx || 0);
            const ry = unit.targetResource.y + unit.targetResource.height / 2 + (unit.gatherOffset?.dy || 0);
            const gdx = rx - unit.x;
            const gdy = ry - unit.y;
            const dist = Math.hypot(gdx, gdy);
            if (dist <= 20) {
                const gAngle = Math.atan2(gdy, gdx);
                const gIdx = (Math.round(((gAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                const faceToward = dirs[gIdx];
                dir = faceToward;
                useGather = true;
            }
        }
        if (unit.type === 'villager' && unit.state === 'building' && unit.buildTargetId) {
            const targetBuilding = typeof findBuildingById === 'function'
                ? findBuildingById(unit.buildTargetId)
                : [...gameState.buildings, ...gameState.enemyBuildings].find(building => building.id === unit.buildTargetId);
            if (targetBuilding) {
                const bx = targetBuilding.x + targetBuilding.width / 2;
                const by = targetBuilding.y + targetBuilding.height / 2;
                const bdx = bx - unit.x;
                const bdy = by - unit.y;
                const bAngle = Math.atan2(bdy, bdx);
                const bIdx = (Math.round(((bAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                dir = dirs[bIdx];
                useGather = true;
            }
        }

        const prefix = unit.type;
    let fileBase;
    let altBase;
    let fileCandidates = null;
    let useAttack = false;
    let attackDir = dir;
    if ((unit.type === 'archer' || unit.type === 'militia' || unit.type === 'warrior' || unit.type === 'axeman' || unit.type === 'crossbowman') && unit.state === 'attacking' && unit.target) {
        const cfg = typeof getEffectiveUnitConfig === 'function'
            ? getEffectiveUnitConfig(unit)
            : GAME_CONFIG.units[unit.type] || {};
        const range = cfg.attackRange || 40;
        const { tx, ty } = computeAttackAim(unit, unit.target, unit.targetPoint);
        const adx = tx - unit.x;
        const ady = ty - unit.y;
        const dist = Math.hypot(adx, ady);
            if (dist <= range + 5) {

                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                const rawAttackDir = dirs[aIdx];

                attackDir = rawAttackDir;
                useAttack = true;
            }

            const justAttacked = unit.lastAttack && (Date.now() - unit.lastAttack < 800);
            if (!useAttack && justAttacked) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                const rawAttackDir = dirs[aIdx];
                attackDir = rawAttackDir;
                useAttack = true;
            }
        }
        if (unit.type === 'villager' && useGather) {

            const hyphenDir = mapDirForAssets(dir).replace('northeast','north-east')
                                 .replace('northwest','north-west')
                                 .replace('southeast','south-east')
                                 .replace('southwest','south-west');
            fileBase = `villager/gather/villager_gathering_${hyphenDir}`;
            altBase = fileBase;
        } else if (useAttack) {

            if (unit.type === 'militia') {
                const finalAttackDir = mapDirForAssets(attackDir);
                const hyphenDir = finalAttackDir.replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');
                fileBase = `militia/attack/militia_attack_${hyphenDir}`;
            } else if (unit.type === 'warrior') {
                const finalAttackDir = mapDirForAssets(attackDir);
                const hyphenDir = finalAttackDir.replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');
                fileCandidates = [
                    `warrior/attack/warrior_attack_${hyphenDir}`,
                    `warrior/attack/warrior_attack_${finalAttackDir}`
                ];
            } else if (unit.type === 'axeman') {
                const finalAttackDir = mapDirForAssets(attackDir);
                const hyphenDir = finalAttackDir.replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');
                fileCandidates = [
                    `axeman/attack/axeman_attack_${finalAttackDir}`,
                    `axeman/attack/axeman_attack_${hyphenDir}`
                ];
            } else {

                const finalAttackDir = mapDirForAssets(attackDir);
                const hyphenDir = finalAttackDir.replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');
                fileCandidates = [
                    `archer/attack/archer_attack_${finalAttackDir}`,
                    `archer/attack/archer_attack_${hyphenDir}`
                ];
            }
            altBase = fileBase;
        } else if (unit.type === 'villager' && unit.state === 'idle') {
            const idleFaceRaw = unit._lastFaceNatural || 'south';
            const idleDir = mapDirForAssets(idleFaceRaw)
                .replace('northeast','north-east')
                .replace('northwest','north-west')
                .replace('southeast','south-east')
                .replace('southwest','south-west');
            fileBase = `villager/idle/villager-idle_${idleDir}`;
            altBase = fileBase;
    } else if (unit.type === 'militia' && unit.state === 'idle') {

            const idleFaceRaw = unit._lastFaceNatural || 'south';
            const idleDir = mapDirForAssets(idleFaceRaw)
                .replace('northeast','north-east')
                .replace('northwest','north-west')
                .replace('southeast','south-east')
                .replace('southwest','south-west');
            fileBase = `militia/idle/militia_idle-idle_${idleDir}`;
            altBase = fileBase;
    } else if (unit.type === 'warrior' && unit.state === 'idle') {
            // Warrior idle: use last natural facing
            const idleFaceRaw = unit._lastFaceNatural || 'south';
            const hyphenDir = mapDirForAssets(idleFaceRaw)
                .replace('northeast','north-east')
                .replace('northwest','north-west')
                .replace('southeast','south-east')
                .replace('southwest','south-west');
            fileCandidates = [
                `warrior/idle/warrior_idle_${hyphenDir}`
            ];
    } else if (unit.type === 'axeman' && unit.state === 'idle') {
            // Axeman idle: use last natural facing
            const idleFaceRaw = unit._lastFaceNatural || 'south';
            const hyphenDir = mapDirForAssets(idleFaceRaw)
                .replace('northeast','north-east')
                .replace('northwest','north-west')
                .replace('southeast','south-east')
                .replace('southwest','south-west');
            fileCandidates = [
                `axeman/idle/axeman_idle_${idleFaceRaw}`,
                `axeman/idle/axeman_idle_${hyphenDir}`
            ];
        } else if (unit.type === 'archer' && unit.state === 'idle') {
            // Archer idle: use last natural facing
            const idleFaceRaw = unit._lastFaceNatural || 'south';
            const hyphenDir = mapDirForAssets(idleFaceRaw)
                .replace('northeast','north-east')
                .replace('northwest','north-west')
                .replace('southeast','south-east')
                .replace('southwest','south-west');
            fileCandidates = [
                `archer/idle/archer_idle_${idleFaceRaw}`,
                `archer/idle/archer_idle_${hyphenDir}`
            ];
        } else {
            // Walking animations
            if (prefix === 'militia') {
                const hyphenDir = mapDirForAssets(dir).replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');
                fileBase = `militia/walking/militia_walking_${hyphenDir}`;
                altBase = fileBase;
            } else if (prefix === 'warrior') {
                const hyphenDir = mapDirForAssets(dir).replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');

                fileCandidates = [
                    `warrior/walking/warrior_walking_${hyphenDir}`,
                    `warrior/walking/warrior_walking_${mapDirForAssets(dir)}`
                ];
            } else if (prefix === 'axeman') {
                const hyphenDir = mapDirForAssets(dir).replace('northeast','north-east')
                                     .replace('northwest','north-west')
                                     .replace('southeast','south-east')
                                     .replace('southwest','south-west');
                fileCandidates = [
                    `axeman/walking/axeman_walking_${mapDirForAssets(dir)}`,
                    `axeman/walking/axeman_walking_${hyphenDir}`
                ];
        } else {
                const md = mapDirForAssets(dir);
                fileBase = `${prefix}/walk/${prefix}_walk_${md}`;
                altBase = fileBase;
            }
        }
        // Build a unified candidate list (supports warrior arrays + fileBase/altBase strings)
        const candidates = [];
        if (fileCandidates && Array.isArray(fileCandidates)) candidates.push(...fileCandidates);
        if (fileBase) candidates.push(fileBase);
        if (altBase) candidates.push(altBase);
        const selectedGif = selectUnitGifAsset(unit, candidates);
        if (selectedGif) {
            img = selectedGif;
            hasGif = true;
        }
    } else if (unit.type === 'crossbowman') {
        // Crossbowman: 8-direction idle/walk/attack using files crossbowman/{state}/crossbowman_{dir}.gif
        const prevX = unit.__drawPrevX ?? unit.x;
        const prevY = unit.__drawPrevY ?? unit.y;
        const dx = unit.x - prevX;
        const dy = unit.y - prevY;
        unit.__drawPrevX = unit.x;
        unit.__drawPrevY = unit.y;
        const moving = Math.hypot(dx, dy) > 0.15;
        const dirs = ['east','northeast','north','northwest','west','southwest','south','southeast'];
        if (!unit._faceDir) unit._faceDir = 'south';
        if (moving) {
            const angle = Math.atan2(dy, dx);
            const idx = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
            unit._faceDir = dirs[idx];
            unit._lastFaceNatural = unit._faceDir;
        }
        // Attack direction when in range
        const cfg = typeof getEffectiveUnitConfig === 'function'
            ? getEffectiveUnitConfig(unit)
            : GAME_CONFIG.units[unit.type] || {};
        let useAttack = false;
        let dir = unit._faceDir;
        if (unit.state === 'attacking' && unit.target) {
            const range = cfg.attackRange || 60;
            const { tx, ty } = computeAttackAim(unit, unit.target, unit.targetPoint);
            const adx = tx - unit.x;
            const ady = ty - unit.y;
            const dist = Math.hypot(adx, ady);
            if (dist <= range + 2) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                dir = dirs[aIdx];
                useAttack = true;
            }
            const justAttacked = unit.lastAttack && (Date.now() - unit.lastAttack < 800);
            if (!useAttack && justAttacked) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                dir = dirs[aIdx];
                useAttack = true;
            }
        }
    // Apply filename direction mapping for all states
    const renderDir = mapDirForAssets(dir);
        const hyphenDir = (d) => d.replace('northeast','north-east')
                                   .replace('northwest','north-west')
                                   .replace('southeast','south-east')
                                   .replace('southwest','south-west');
        let candidates = [];
        if (useAttack) {
            candidates = [
                `crossbowman/attack/crossbowman_${renderDir}`,
                `crossbowman/attack/crossbowman_${hyphenDir(renderDir)}`
            ];
        } else if (unit.state === 'idle') {
            const idleDir = mapDirForAssets(unit._lastFaceNatural || 'south');
            candidates = [
                `crossbowman/idle/crossbowman_${idleDir}`,
                `crossbowman/idle/crossbowman_${hyphenDir(idleDir)}`
            ];
        } else {
            const moveDir = mapDirForAssets(unit._faceDir);
            candidates = [
                `crossbowman/walk/crossbowman_${moveDir}`,
                `crossbowman/walk/crossbowman_${hyphenDir(moveDir)}`
            ];
        }
        const selectedGif = selectUnitGifAsset(unit, candidates);
        if (selectedGif) {
            img = selectedGif;
            hasGif = true;
        }
    } else if (unit.type === 'ballista') {
        // Directional GIF selection for Ballista (8-way idle/move/attack). No left/right inversion.
        const prevX = unit.__drawPrevX ?? unit.x;
        const prevY = unit.__drawPrevY ?? unit.y;
        const dx = unit.x - prevX;
        const dy = unit.y - prevY;
        unit.__drawPrevX = unit.x;
        unit.__drawPrevY = unit.y;
        const moving = Math.hypot(dx, dy) > 0.15;
        const dirs = ['east','northeast','north','northwest','west','southwest','south','southeast'];
        if (!unit._faceDir) unit._faceDir = 'south';
        if (moving) {
            const angle = Math.atan2(dy, dx);
            const idx = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
            unit._faceDir = dirs[idx];
        }
    let dir = unit._faceDir;
        // Attack direction when in range
        let useAttack = false;
        if (unit.state === 'attacking' && unit.target) {
            const cfg = typeof getEffectiveUnitConfig === 'function'
                ? getEffectiveUnitConfig(unit)
                : GAME_CONFIG.units[unit.type] || {};
            const range = cfg.attackRange || 40;
            const { tx, ty } = computeAttackAim(unit, unit.target, unit.targetPoint);
            const adx = tx - unit.x;
            const ady = ty - unit.y;
            const dist = Math.hypot(adx, ady);
            if (dist <= range + 2) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                dir = dirs[aIdx];
                useAttack = true;
            }
            const justAttacked = unit.lastAttack && (Date.now() - unit.lastAttack < 800);
            if (!useAttack && justAttacked) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                dir = dirs[aIdx];
                useAttack = true;
            }
        }
    // No inversions for ballista; apply mapping for filenames
    let renderDir = mapDirForAssets(dir);

        const hyphenDir = renderDir.replace('northeast','north-east')
                                   .replace('northwest','north-west')
                                   .replace('southeast','south-east')
                                   .replace('southwest','south-west');
        let candidates = [];
        if (useAttack) {
            candidates = [
                `ballista/attack/ballista_attack_${renderDir}`,
                `ballista/attack/ballista_attack_${hyphenDir}`
            ];
        } else if (unit.state === 'idle') {
            // Actual files are ballista/idle/ballista_{dir}.gif (no "idle" in filename)
            candidates = [
                `ballista/idle/ballista_${renderDir}`,
                `ballista/idle/ballista_${hyphenDir}`,
                // Fall back to previously assumed naming just in case
                `ballista/idle/ballista_idle_${renderDir}`,
                `ballista/idle/ballista_idle_${hyphenDir}`
            ];
        } else {
            // Movement: actual files are ballista/walk/ballista_{dir}.gif
            candidates = [
                `ballista/walk/ballista_${renderDir}`,
                `ballista/walk/ballista_${hyphenDir}`
            ];
        }
        const selectedGif = selectUnitGifAsset(unit, candidates);
        if (selectedGif) {
            img = selectedGif;
            hasGif = true;
        }
    } else if (unit.type === 'catapult') {
        // Catapult directional selection (8-way idle/move/attack).
        const prevX = unit.__drawPrevX ?? unit.x;
        const prevY = unit.__drawPrevY ?? unit.y;
        const dx = unit.x - prevX;
        const dy = unit.y - prevY;
        unit.__drawPrevX = unit.x;
        unit.__drawPrevY = unit.y;
        const moving = Math.hypot(dx, dy) > 0.15;
        const dirs = ['east','northeast','north','northwest','west','southwest','south','southeast'];
        if (!unit._faceDir) unit._faceDir = 'south';
        if (moving) {
            const angle = Math.atan2(dy, dx);
            const idx = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
            unit._faceDir = dirs[idx];
        }
    let dir = unit._faceDir;
        let renderDir = mapDirForAssets(dir);
        let candidates = [];
        const cfg = typeof getEffectiveUnitConfig === 'function'
            ? getEffectiveUnitConfig(unit)
            : GAME_CONFIG.units[unit.type] || {};
        let useAttack = false;
        if (unit.state === 'attacking' && unit.target) {
            const range = cfg.attackRange || 40;
            const { tx, ty } = computeAttackAim(unit, unit.target, unit.targetPoint);
            const adx = tx - unit.x;
            const ady = ty - unit.y;
            const dist = Math.hypot(adx, ady);
            if (dist <= range + 2) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
        dir = dirs[aIdx];
                useAttack = true;
            }
            const justAttacked = unit.lastAttack && (Date.now() - unit.lastAttack < 800);
            if (!useAttack && justAttacked) {
                const aAngle = Math.atan2(ady, adx);
                const aIdx = (Math.round(((aAngle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
                dir = dirs[aIdx];
                useAttack = true;
            }
        }
        // Refresh renderDir after any potential attack-direction change
        renderDir = mapDirForAssets(dir);
    const hyphenDir = renderDir.replace('northeast','north-east')
                   .replace('northwest','north-west')
                   .replace('southeast','south-east')
                   .replace('southwest','south-west');
    if (useAttack) {
            // Use raw direction for attack animations
            candidates = [
        `catapult/attack/catapult_attack_${renderDir}`,
                `catapult/attack/catapult_attack_${hyphenDir}`
            ];
        } else if (unit.state === 'idle') {
            candidates = [
        `catapult/idle/catapult_idle_${renderDir}`,
                `catapult/idle/catapult_idle_${hyphenDir}`
            ];
        } else {
            candidates = [
        `catapult/move/catapult_move_${renderDir}`,
                `catapult/move/catapult_move_${hyphenDir}`
            ];
        }
        const selectedGif = selectUnitGifAsset(unit, candidates);
        if (selectedGif) {
            img = selectedGif;
            hasGif = true;
        }
    } else if (unit.type === 'fishingBoat' || unit.type === 'transportLarge' || unit.type === 'warship') {
    // Navy units: use the same directional GIFs for all states (idle/move/attack/fishing), no inversions
        const prevX = unit.__drawPrevX ?? unit.x;
        const prevY = unit.__drawPrevY ?? unit.y;
        const dx = unit.x - prevX;
        const dy = unit.y - prevY;
        unit.__drawPrevX = unit.x;
        unit.__drawPrevY = unit.y;
        const moving = Math.hypot(dx, dy) > 0.15;
        const dirs = ['east','northeast','north','northwest','west','southwest','south','southeast'];
        if (!unit._faceDir) unit._faceDir = 'south';
        if (moving) {
            const angle = Math.atan2(dy, dx);
            const idx = (Math.round(((angle + Math.PI) / (Math.PI / 4))) % 8 + 8) % 8;
            unit._faceDir = dirs[idx];
        }
        let dir = unit._faceDir;
    const renderDir = mapDirForAssets(dir);
        const hyphenDir = renderDir.replace('northeast','north-east')
                             .replace('northwest','north-west')
                             .replace('southeast','south-east')
                             .replace('southwest','south-west');
        // Folder and filename base per unit type
        let folder, base;
        if (unit.type === 'fishingBoat') { folder = 'FishingBoat'; base = 'fishingboat_'; }
        else if (unit.type === 'transportLarge') { folder = 'TransportLarge'; base = 'transport_'; }
        else { folder = 'warship'; base = 'warship_'; }
        const candidates = [
            `${folder}/${base}${renderDir}`,
            `${folder}/${base}${hyphenDir}`
        ];
        const selectedGif = selectUnitGifAsset(unit, candidates);
        if (selectedGif) {
            img = selectedGif;
            hasGif = true;
        }
    }
    if (hasGif) {
        const nW = img.naturalWidth || img.width || 2;
        const nH = img.naturalHeight || img.height || 2;
        const circleRadius = 18;
        const maxD = circleRadius * 2 - 4;
        const scale = Math.min(maxD / nW, maxD / nH);
        let dw = Math.max(1, Math.floor(nW * scale));
        let dh = Math.max(1, Math.floor(nH * scale));
    // Scale units: Axeman 6x (2x bigger than current 3x), other infantry 3x
    if (unit.type === 'axeman') {
            dw = Math.max(1, Math.floor(dw * 6));
            dh = Math.max(1, Math.floor(dh * 6));
    } else if (unit.type === 'crossbowman') {
            dw = Math.max(1, Math.floor(dw * 6));
            dh = Math.max(1, Math.floor(dh * 6));
    } else if (unit.type === 'villager' || unit.type === 'archer' || unit.type === 'militia' || unit.type === 'warrior') {
            dw = Math.max(1, Math.floor(dw * 3));
            dh = Math.max(1, Math.floor(dh * 3));
        } else if (unit.type === 'ballista') {
            // Make ballista 3x bigger
            dw = Math.max(1, Math.floor(dw * 3));
            dh = Math.max(1, Math.floor(dh * 3));
        } else if (unit.type === 'catapult') {
            // Make catapult 3x bigger
            dw = Math.max(1, Math.floor(dw * 3));
            dh = Math.max(1, Math.floor(dh * 3));
        } else if (unit.type === 'fishingBoat' || unit.type === 'transportLarge' || unit.type === 'warship') {
            // Navy per-unit scaling
            if (unit.type === 'fishingBoat') {
                dw = Math.max(1, Math.floor(dw * 2));
                dh = Math.max(1, Math.floor(dh * 2));
            } else if (unit.type === 'transportLarge') {
                dw = Math.max(1, Math.floor(dw * 4));
                dh = Math.max(1, Math.floor(dh * 4));
            } else {
                dw = Math.max(1, Math.floor(dw * 7));
                dh = Math.max(1, Math.floor(dh * 7));
            }
        }
        const screenX = drawX; // overlay is aligned to canvas CSS pixels
        const screenY = drawY;
        // Create/update a DOM <img> for this unit
        if (!unit._domGif) {
            const el = document.createElement('img');
            el.src = img.src;
            el.style.position = 'absolute';
            el.style.pointerEvents = 'none';
            el.dataset.unitId = getUnitDomId(unit);
            unit._domGif = el;
            getUnitOverlay().appendChild(el);
        }
        const el = unit._domGif;
        // Swap source when direction changes
        if (el.src !== img.src) el.src = img.src;
        if (el.style.display !== 'block') el.style.display = 'block';
        const width = `${dw}px`;
        const height = `${dh}px`;
        if (el.style.width !== width) el.style.width = width;
        if (el.style.height !== height) el.style.height = height;
        unit.__spriteDrawWidth = dw;
        unit.__spriteDrawHeight = dh;
        const transform = `translate(${Math.round(screenX - dw/2)}px, ${Math.round(screenY - dh/2)}px)`;
        if (el.style.transform !== transform) el.style.transform = transform;
        // Skip canvas image draw; we still draw selection/health below
    } else {
        // No GIF: hide any existing overlay for this unit and draw fallback icons
        if (unit.type === 'militia') {
            // Show militia using a safe idle GIF directly, even if not preloaded
            const idleFaceRaw = unit._lastFaceNatural || 'south';
            const idleFace = mapDirForAssets(idleFaceRaw);
            const idleDir = idleFace.replace('northeast','north-east').replace('northwest','north-west').replace('southeast','south-east').replace('southwest','south-west');
            const fallbackName = `militia/idle/militia_idle-idle_${idleDir}`;
            const srcName = getFactionAssetName(unit.player, fallbackName);
            const src = `${assetManager.basePath}units/${srcName}.gif`;
            if (!unit._domGif) {
                const el = document.createElement('img');
                el.style.position = 'absolute';
                el.style.pointerEvents = 'none';
                el.dataset.unitId = getUnitDomId(unit);
                unit._domGif = el;
                getUnitOverlay().appendChild(el);
            }
            const el = unit._domGif;
            if (el.src !== src) el.src = src;
            if (el.style.display !== 'block') el.style.display = 'block';
            const dw = 24 * 3; // default 3x size
            const dh = 24 * 3;
            const screenX = drawX;
            const screenY = drawY;
            const width = `${dw}px`;
            const height = `${dh}px`;
            if (el.style.width !== width) el.style.width = width;
            if (el.style.height !== height) el.style.height = height;
            unit.__spriteDrawWidth = dw;
            unit.__spriteDrawHeight = dh;
            const transform = `translate(${Math.round(screenX - dw/2)}px, ${Math.round(screenY - dh/2)}px)`;
            if (el.style.transform !== transform) el.style.transform = transform;
            // Also queue the asset in manager for cache
            queueUnitAssetLoad(unit, fallbackName);
        } else {
            // Hide overlay for this unit and draw fallback icons
            if (unit._domGif) unit._domGif.style.display = 'none';
            if (unit.type === 'archer') {
                drawArcherIcon(ctx, unitSize, unitSize);
            } else if (unit.type === 'crossbowman') {
        drawCrossbowmanIcon(ctx, unitSize, unitSize);
    } else if (unit.type === 'axeman') {
        drawAxemanIcon(ctx, unitSize, unitSize);
    } else if (unit.type === 'warrior') {
        drawWarriorIcon(ctx, unitSize, unitSize);
    } else if (unit.type === 'catapult') {
        drawCatapultIcon(ctx, unitSize * 1.5, unitSize * 1.5); // Siege units slightly larger
    } else if (unit.type === 'ballista') {
        drawBallistaIcon(ctx, unitSize * 1.5, unitSize * 1.5);
    } else if (unit.type === 'fishingBoat' || unit.type === 'transportLarge' || unit.type === 'warship') {
        drawShipIcon(ctx, unit.type, 1.2); // Use specific navy sprite as fallback
    }
        }
    }

    drawUnitIndicators(ctx, unit);
    ctx.restore();
}

function drawUnitIndicators(ctx, unit) {
    if (gameState.civilizations && !unit.isSelected) {
        ctx.strokeStyle = getFactionColor(unit);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    if (unit.isSelected) {
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.stroke();
    }

    const maxHealth = (typeof getEffectiveUnitConfig === 'function'
        ? getEffectiveUnitConfig(unit)
        : GAME_CONFIG.units[unit.type]).maxHealth;
    const healthPercent = unit.health / maxHealth;
    if (healthPercent < 1) {
        const bar = getUnitHealthBarMetrics(unit);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
        ctx.fillStyle = healthPercent > 0.6 ? '#4CAF50' : healthPercent > 0.3 ? '#FF9800' : '#F44336';
        ctx.fillRect(bar.x, bar.y, bar.width * healthPercent, bar.height);
    }

}

function drawBuildings(ctx) {
    const zoom = gameState.zoomLevel || 1.0;
    const viewW = GAME_CONFIG.canvas.width / zoom;
    const viewH = GAME_CONFIG.canvas.height / zoom;

    getAllBuildings().forEach(building => {
        if (building.health <= 0) return;
        if (!isLocalPlayerEntity(building) &&
            typeof hasPlayerExploredEnemyEntity === 'function' &&
            !hasPlayerExploredEnemyEntity(building)) return;
        const drawX = building.x - gameState.camera.x;
        const drawY = building.y - gameState.camera.y;
        const margin = building.wallFootprint ? 180 : Math.abs(building.width-building.height);
        if (drawX + building.width < -margin || drawX > viewW+margin ||
            drawY + building.height < -margin || drawY > viewH+margin) return;

        ctx.save();
        ctx.translate(drawX, drawY);
        if (building.wallFootprint) {
            ctx.globalAlpha = building.underConstruction ? 0.55 : 1;
            if (typeof KingdomArt === 'undefined' || !KingdomArt.drawWall(ctx,building)) {
                for (const part of getWallGroundParts(building)) {
                    paintWallFootprint(ctx, part, building.x, building.y, '#969585', '#484239');
                }
            }
            ctx.globalAlpha = 1;
        }
        if (building.lift?.end === 'low' && typeof KingdomArt !== 'undefined') KingdomArt.drawLine(ctx, building);
        const drawn = building.wallFootprint || typeof KingdomArt !== 'undefined' && KingdomArt.drawBuilding(ctx, building.type, building.player,
            building.width, building.height, building.underConstruction ? 0.55 : 1);
        const renderAssetName = drawn ? null : getBuildingRenderAssetName(building.type);
        if (renderAssetName) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetY = 3;
            const assetName = getBuildingAssetName(building, renderAssetName);
            if (building.underConstruction) {
                drawAssetTinted(ctx, 'buildings', assetName, 0, 0, building.width, building.height, 0.48, 'rgba(210, 218, 220, 0.22)');
            } else {
                drawSprite(ctx, 'buildings', assetName, building.width, building.height);
            }
        }

        if (building.isSelected) {
            ctx.strokeStyle = '#00ff00';
            ctx.lineWidth = 3;
            // Draw rounded selection rectangle with much more rounded corners
            const cornerRadius = Math.min(32, Math.min(building.width, building.height) * 0.4);
            drawRoundedRect(ctx, 0, 0, building.width, building.height, cornerRadius, false, true);

            // Draw Rally Point if set
            if (building.rallyPoint) {
                const rx = building.rallyPoint.x - drawX - gameState.camera.x;
                const ry = building.rallyPoint.y - drawY - gameState.camera.y;
                const cx = building.width / 2;
                const cy = building.height / 2;

                // Dotted line to rally point
                ctx.beginPath();
                ctx.setLineDash([5, 5]);
                ctx.moveTo(cx, cy);
                ctx.lineTo(rx, ry);
                ctx.strokeStyle = 'rgba(255, 255, 0, 0.7)';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.setLineDash([]);

                // Rally flag
                ctx.beginPath();
                ctx.moveTo(rx, ry);
                ctx.lineTo(rx, ry - 20); // pole
                ctx.strokeStyle = '#fff';
                ctx.stroke();

                ctx.fillStyle = 'red';
                ctx.beginPath();
                ctx.moveTo(rx, ry - 20);
                ctx.lineTo(rx + 15, ry - 15);
                ctx.lineTo(rx, ry - 10);
                ctx.fill();
            }
        }

        // Draw collision border for debugging (optional)
        if (gameState.showBuildingCollision) {
            ctx.strokeStyle = 'rgba(255, 0, 0, 0.3)';
            ctx.lineWidth = 1;
            const buffer = 12;
            const cornerRadius = Math.min(32, Math.min(building.width, building.height) * 0.4);
            drawRoundedRect(ctx, -buffer, -buffer, building.width + 2*buffer, building.height + 2*buffer, cornerRadius, false, true);
        }

        if (building.underConstruction && typeof getConstructionProgressPct === 'function') {
            const barWidth = building.width * 0.55;
            const barHeight = 5;
            const barY = -20;
            const barX = building.width * 0.225;
            const progress = getConstructionProgressPct(building) / 100;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
            ctx.fillRect(barX, barY, barWidth, barHeight);
            ctx.fillStyle = '#d8af5c';
            ctx.fillRect(barX, barY, barWidth * progress, barHeight);
            ctx.strokeStyle = 'rgba(255,255,255,0.5)';
            ctx.lineWidth = 1;
            ctx.strokeRect(barX, barY, barWidth, barHeight);
        }

        const activeResearch = typeof getActiveResearchForBuilding === 'function'
            ? getActiveResearchForBuilding(building)
            : null;
        if (activeResearch) {
            const barWidth = building.width * 0.5;
            const barHeight = 4;
            const barY = -18;
            const barX = building.width * 0.25;
            const progress = getResearchProgressPct(activeResearch) / 100;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
            ctx.fillRect(barX, barY, barWidth, barHeight);
            ctx.fillStyle = '#4bb4f5';
            ctx.fillRect(barX, barY, barWidth * progress, barHeight);
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 1;
            ctx.strokeRect(barX, barY, barWidth, barHeight);
        }

        const bcfg = getBuildingConfig(building.type);
        const maxHealth = building.maxHealth || (
            typeof getEffectiveBuildingMaxHealth === 'function'
                ? getEffectiveBuildingMaxHealth(building)
                : bcfg?.maxHealth
        );
        if (bcfg && maxHealth && (!drawn || building.isSelected || building.underConstruction ||
            building.health < maxHealth || (building.wallFootprint && isWallRunSelected(building)))) {
            const healthPercent = Math.max(0, building.health / maxHealth);
            const barWidth = building.width * 0.5; // Half the building width
            const barHeight = 3; // Half the original height (was 6)
            const barY = -8; // Adjusted position
            const barX = building.width * 0.25; // Center the smaller health bar
            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fillRect(barX, barY, barWidth, barHeight);
            ctx.fillStyle = healthPercent > 0.6 ? '#4CAF50' : healthPercent > 0.3 ? '#FF9800' : '#F44336';
            ctx.fillRect(barX, barY, barWidth * healthPercent, barHeight);
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 1;
            ctx.strokeRect(barX, barY, barWidth, barHeight);
        }

        ctx.restore();
    });
}

function paintWallFootprint(ctx, part, originX, originY, fill, border) {
    ctx.save();
    ctx.translate(part.cx - originX, part.cy - originY);
    ctx.rotate(Math.atan2(part.uy, part.ux));
    ctx.fillStyle = fill;
    ctx.strokeStyle = border;
    ctx.lineWidth = 3;
    ctx.fillRect(-part.length / 2, -part.depth / 2, part.length, part.depth);
    ctx.strokeRect(-part.length / 2, -part.depth / 2, part.length, part.depth);
    ctx.restore();
}

function drawPlacingBuilding(ctx) {
    if (gameState.placingBuilding) {
        const type = gameState.placingBuilding;
        if (type === 'cityWall') {
            const preview = gameState.wallPreview;
            if (!preview) return;
            const sections = preview.sections.length ? preview.sections :
                [{ footprint: wallBox(preview.end.x, preview.end.y, WALL_DEPTH, WALL_DEPTH, 1, 0) }];
            for (const { footprint } of sections) {
                paintWallFootprint(ctx, footprint, gameState.camera.x, gameState.camera.y,
                    preview.reason ? '#d9766588' : '#9fe49588', preview.reason ? '#f27666' : '#ade396');
            }
            return;
        }
        const config = getBuildingConfig(type);
        let ghostX = gameState.placingBuildingPosition.x;
        let ghostY = gameState.placingBuildingPosition.y;
        let ghostW = config.width;
        let ghostH = config.height;
        let ghostOrientation = 'horizontal';
        let isValidPlacement = canPlaceBuilding(type, ghostX, ghostY);
        if (type === 'bridge') {
            const blk = computeBridgeBlockAt(ghostX, ghostY);
            isValidPlacement = blk.ok;
            ghostW = blk.width;
            ghostH = blk.height;
            ghostX = blk.x + blk.width / 2;
            ghostY = blk.y + blk.height / 2;
            ghostOrientation = blk.orientation;
        }
        const drawX = ghostX - gameState.camera.x - ghostW / 2;
        const drawY = ghostY - gameState.camera.y - ghostH / 2;

        ctx.save();
        ctx.translate(drawX, drawY);

        // Draw the building asset with ghost effect
        if (type === 'bridge') {
            drawBridgeDeck(ctx, 0, 0, ghostW, ghostH, ghostOrientation, {
                alpha: 0.76,
                valid: isValidPlacement
            });
        } else {
            const drawn = typeof KingdomArt !== 'undefined' && KingdomArt.drawBuilding(ctx, type, getLocalPlayerId(),
                config.width, config.height, isValidPlacement ? 0.76 : 0.45);
            if (!drawn) drawSpriteGhost(ctx, 'buildings', getBuildingRenderAssetName(type), config.width, config.height, isValidPlacement);
        }

        // Draw placement validity outline
        if (type === 'bridge') {
            drawBridgePlacementOutline(ctx, ghostW, ghostH, ghostOrientation, isValidPlacement);
        } else {
            ctx.strokeStyle = isValidPlacement ? '#00ff00' : '#ff0000';
            ctx.lineWidth = 2;
            const cornerRadius = Math.min(32, Math.min(ghostW, ghostH) * 0.4);
            drawRoundedRect(ctx, 0, 0, ghostW, ghostH, cornerRadius, false, true);
        }

        ctx.restore();
    }
}

function drawMinimap() {
    const now = performance.now();
    const drawInterval = gameState.input.minimapPointerId == null ? 120 : 32;
    if (now - __lastMinimapDrawAt < drawInterval) return;
    __lastMinimapDrawAt = now;
    const minimapCanvas = document.getElementById('minimapCanvas');
    const ctx = minimapCanvas.getContext('2d');
    ctx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
    const scaleX = minimapCanvas.width / GAME_CONFIG.world.width;
    const scaleY = minimapCanvas.height / GAME_CONFIG.world.height;
    const mapCx = minimapCanvas.width / 2;
    const mapCy = minimapCanvas.height / 2;
    const mapRadius = Math.min(minimapCanvas.width, minimapCanvas.height) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(mapCx, mapCy, mapRadius, 0, Math.PI * 2);
    ctx.clip();

    ctx.drawImage(getMinimapBaseLayer(minimapCanvas, scaleX, scaleY), 0, 0);
    getAllUnits()
        .filter(unit => isUnitOnBattlefield(unit) && (isLocalPlayerEntity(unit) ||
            typeof canPlayerSeeEnemyUnit !== 'function' ||
            canPlayerSeeEnemyUnit(unit)))
        .forEach(unit => {
            ctx.fillStyle = getFactionColor(unit);
            ctx.fillRect(unit.x * scaleX - 1, unit.y * scaleY - 1, 2, 2);
        });
    getAllBuildings()
        .filter(building => isLocalPlayerEntity(building) ||
            typeof hasPlayerExploredEnemyEntity !== 'function' ||
            hasPlayerExploredEnemyEntity(building))
        .forEach(building => {
            ctx.fillStyle = getFactionColor(building);
            ctx.fillRect(building.x * scaleX, building.y * scaleY,
                       Math.max(2, building.width * scaleX), Math.max(2, building.height * scaleY));
        });
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    const zoom = gameState.zoomLevel || 1;
    const halfWidth = GAME_CONFIG.canvas.width / (2 * zoom);
    const halfHeight = GAME_CONFIG.canvas.height / (2 * zoom);
    const camCX = (gameState.camera.x + halfWidth) * scaleX;
    const camCY = (gameState.camera.y + halfHeight) * scaleY;
    const radius = typeof Battlefield3D !== 'undefined' && Battlefield3D.active()
        ? Battlefield3D.groundViewRadius() * Math.min(scaleX, scaleY)
        : Math.max(halfWidth * scaleX, halfHeight * scaleY);

    ctx.beginPath();
    ctx.arc(camCX, camCY, Math.max(3, radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function drawUnitIcon(ctx, unitType, scale) {
    switch(unitType) {
        case 'villager': drawVillagerIcon(ctx, scale); break;
        case 'militia': drawMilitiaIcon(ctx, scale); break;
        case 'archer': drawArcherIcon(ctx, scale); break;
        case 'crossbowman': drawCrossbowmanIcon(ctx, scale); break;
    case 'axeman': drawAxemanIcon(ctx, scale); break;
        case 'warrior': drawWarriorIcon(ctx, scale); break;
        case 'catapult': drawCatapultIcon(ctx, scale); break;
        case 'ballista': drawBallistaIcon(ctx, scale); break;
        case 'fishingBoat':
        case 'transportLarge':
        case 'warship':
            drawShipIcon(ctx, scale); break;
    }
}

// --- Unit Menu Icon Drawing Helpers ---
function __iconSetup(ctx) {
    const c = ctx.canvas;
    const w = c.width, h = c.height;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    return { w, h };
}

function drawVillagerIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx);
    const cx = w / 2, cy = h / 2;
    // Head
    ctx.fillStyle = '#f2d2b6';
    ctx.beginPath(); ctx.arc(cx, cy - 6, 5, 0, Math.PI * 2); ctx.fill();
    // Body
    ctx.fillStyle = '#3a7bd5';
    ctx.fillRect(cx - 5, cy - 2, 10, 12);
    // Tool
    ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 6, cy - 2); ctx.lineTo(cx + 12, cy - 10); ctx.stroke();
    ctx.restore();
}

function drawMilitiaIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx); const cx = w/2, cy = h/2;
    ctx.fillStyle = '#f2d2b6'; ctx.beginPath(); ctx.arc(cx, cy - 7, 4.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#5c6bc0'; ctx.fillRect(cx - 6, cy - 2, 12, 13);
    // Sword
    ctx.strokeStyle = '#cfd8dc'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + 6, cy + 1); ctx.lineTo(cx + 12, cy - 8); ctx.stroke();
    ctx.restore();
}

function drawWarriorIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx); const cx = w/2, cy = h/2;
    ctx.fillStyle = '#f2d2b6'; ctx.beginPath(); ctx.arc(cx, cy - 7, 4.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(cx - 6, cy - 2, 12, 13);
    // Shield
    ctx.fillStyle = '#b0bec5'; ctx.beginPath(); ctx.arc(cx - 10, cy + 3, 5, Math.PI*0.5, Math.PI*1.5); ctx.fill();
    // Spear
    ctx.strokeStyle = '#cfd8dc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 5, cy + 4); ctx.lineTo(cx + 13, cy - 8); ctx.stroke();
    ctx.restore();
}

function drawAxemanIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx); const cx = w/2, cy = h/2;
    ctx.fillStyle = '#f2d2b6'; ctx.beginPath(); ctx.arc(cx, cy - 7, 4.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#6d4c41'; ctx.fillRect(cx - 6, cy - 2, 12, 13);
    // Axe
    ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 4, cy + 4); ctx.lineTo(cx + 12, cy - 6); ctx.stroke();
    ctx.fillStyle = '#cfd8dc'; ctx.fillRect(cx + 10, cy - 9, 5, 6);
    ctx.restore();
}

function drawArcherIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx); const cx = w/2, cy = h/2;
    ctx.fillStyle = '#f2d2b6'; ctx.beginPath(); ctx.arc(cx, cy - 7, 4.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#388e3c'; ctx.fillRect(cx - 6, cy - 2, 12, 13);
    // Bow
    ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + 7, cy + 1, 8, -Math.PI/3, Math.PI/3); ctx.stroke();
    // Arrow string
    ctx.beginPath(); ctx.moveTo(cx + 7, cy - 6); ctx.lineTo(cx + 7, cy + 8); ctx.stroke();
    ctx.restore();
}

function drawCrossbowmanIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx); const cx = w/2, cy = h/2;
    ctx.fillStyle = '#f2d2b6'; ctx.beginPath(); ctx.arc(cx, cy - 7, 4.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#00796b'; ctx.fillRect(cx - 6, cy - 2, 12, 13);
    // Crossbow
    ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 6, cy + 1); ctx.lineTo(cx + 12, cy + 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 9, cy - 5); ctx.lineTo(cx + 9, cy + 7); ctx.stroke();
    ctx.restore();
}

function drawCatapultIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx);
    // Base
    ctx.fillStyle = '#8b5a2b'; ctx.fillRect(6, h - 14, w - 12, 10);
    // Arm
    ctx.strokeStyle = '#a1887f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(10, h - 14); ctx.lineTo(w - 8, 10); ctx.stroke();
    // Sling
    ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(w - 8, 10, 4, 0, Math.PI*2); ctx.fill();
    ctx.restore();
}

function drawBallistaIcon(ctx, scale = 6) {
    const { w, h } = __iconSetup(ctx);
    // Base
    ctx.fillStyle = '#795548'; ctx.fillRect(8, h - 16, w - 16, 12);
    // Bow arms
    ctx.strokeStyle = '#a1887f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, h - 16); ctx.lineTo(w/2, 10); ctx.lineTo(w - 10, h - 16); ctx.stroke();
    // Bolt
    ctx.strokeStyle = '#cfd8dc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w/2, 10); ctx.lineTo(w/2, h - 16); ctx.stroke();
    ctx.restore();
}

function drawShipIcon(ctx, arg1 = 6, arg2) {
    const scale = (typeof arg1 === 'number') ? arg1 : (arg2 || 6);
    const { w, h } = __iconSetup(ctx);
    // Water base
    ctx.fillStyle = '#1976d2'; ctx.fillRect(0, h - 8, w, 8);
    // Hull
    ctx.fillStyle = '#6d4c41'; ctx.beginPath();
    ctx.moveTo(6, h - 10); ctx.lineTo(w - 6, h - 10); ctx.lineTo(w - 12, h - 4); ctx.lineTo(12, h - 4); ctx.closePath(); ctx.fill();
    // Mast & sail
    ctx.strokeStyle = '#795548'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w/2, h - 10); ctx.lineTo(w/2, 8); ctx.stroke();
    ctx.fillStyle = '#fafafa'; ctx.beginPath(); ctx.moveTo(w/2, 10); ctx.lineTo(w/2 + 10, 18); ctx.lineTo(w/2, 26); ctx.closePath(); ctx.fill();
    ctx.restore();
}

// Helper function to draw rounded rectangles
function drawRoundedRect(ctx, x, y, width, height, radius, fill = false, stroke = false) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();

    if (fill) {
        ctx.fill();
    }
    if (stroke) {
        ctx.stroke();
    }
}
