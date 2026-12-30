// The minimap: terrain painted once per map, units and buildings as dots, the view on the ground.
let __lastMinimapDrawAt = -Infinity;
const __minimapBaseCache = { key: null, canvas: null };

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

    baseCtx.drawImage(Terrain.paint(base.width, base.height), 0, 0);

    gameState.worldObjects.forEach(obj => {
        if (obj.type === 'resource' || obj.type === 'decoration' || obj.type === 'water' || obj.hut || obj.village || obj.moot) return;
        baseCtx.fillStyle = obj.type === 'water' || obj.type === 'bridge' ? obj.color : '#696969';
        baseCtx.fillRect(obj.x * scaleX, obj.y * scaleY,
            Math.max(1, obj.width * scaleX), Math.max(1, obj.height * scaleY));
    });

    __minimapBaseCache.key = key;
    __minimapBaseCache.canvas = base;
    return base;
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
    ctx.drawImage(getMinimapBaseLayer(minimapCanvas, scaleX, scaleY), 0, 0);
    getAllUnits()
        .filter(unit => isUnitOnBattlefield(unit) && (isLocalPlayerEntity(unit) ||
            typeof canPlayerSeeEnemyUnit !== 'function' ||
            canPlayerSeeEnemyUnit(unit)))
        .forEach(unit => {
            ctx.fillStyle = getFactionColor(unit);
            ctx.fillRect(unit.x * scaleX - 1.5, unit.y * scaleY - 1.5, 3, 3);
        });
    const seen = getAllBuildings()
        .filter(building => isLocalPlayerEntity(building) ||
            typeof hasPlayerExploredEnemyEntity !== 'function' ||
            hasPlayerExploredEnemyEntity(building))
        .map(building => [building, building.x * scaleX, building.y * scaleY,
            Math.max(4, building.width * scaleX), Math.max(4, building.height * scaleY)]);
    // A dark edge round each town keeps green and turquoise clear of the grass and the water.
    ctx.fillStyle = '#1b130c';
    for (const [, x, y, width, height] of seen) ctx.fillRect(x - 1, y - 1, width + 2, height + 2);
    for (const [building, x, y, width, height] of seen) {
        ctx.fillStyle = getFactionColor(building);
        ctx.fillRect(x, y, width, height);
    }
    Witch.drawOnMap(ctx, scaleX, scaleY);
    Villages.drawOnMap(ctx, scaleX, scaleY);
    Goals.drawOnMap(ctx, scaleX, scaleY);
    Droughts.drawOnMap(ctx, scaleX, scaleY);
    Storms.drawOnMap(ctx, scaleX, scaleY);
    // The ground on the screen: a rectangle, turned with the camera in 3D.
    const { x, y } = gameState.camera, zoom = gameState.zoomLevel || 1;
    const right = x + GAME_CONFIG.canvas.width / zoom, bottom = y + GAME_CONFIG.canvas.height / zoom;
    const view = typeof Battlefield3D !== 'undefined' && Battlefield3D.active() ? Battlefield3D.groundView() :
        [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }];   // before the battlefield is up
    ctx.beginPath();
    view.forEach((corner, i) => ctx[i ? 'lineTo' : 'moveTo'](corner.x * scaleX, corner.y * scaleY));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(20, 13, 8, 0.7)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#fff3d0';
    ctx.lineWidth = 2;
    ctx.stroke();
}
