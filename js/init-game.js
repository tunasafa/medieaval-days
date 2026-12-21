// Each map has its own music and sounds of place: wind, water, birds or lava.
function startMapAudio(map) {
    if (typeof Music !== 'undefined') Music.game(map);
    if (typeof SFX !== 'undefined') SFX.scene(map);
}

// Game Initialization
async function initGame() {
    // Preload terrain, shared materials and the armies in this match.
    console.log('Loading game assets...');
    if (typeof SFX !== 'undefined') SFX.prepare();
    await assetManager.preloadGameAssets();
    console.log('All assets loaded successfully!');

    await drawUIIcons();
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    resizeCanvas();

    // Create player buildings first so water can avoid overlapping them
    createInitialBuildings();

    // Now create world objects (water/resources) with knowledge of existing buildings
    createWorldObjects();
    startMapAudio(gameState.waterLayout);
    gameState.zoomLevel = getBattlefieldZoomRange().min;

    // Initialize tilemap system after world objects are created
    console.log('Initializing tilemap system...');
    await initTilemap();
    console.log('Tilemap system initialized!');
    // Re-mark water areas with new shapes
    if (tilemap && gameState && gameState.worldObjects) {
        tilemap.markWaterAreas(gameState.worldObjects);
    }
    // Ensure resources/decorations never remain in water after water is finalized
    if (typeof enforceLandForWorldObjects === 'function') {
        enforceLandForWorldObjects();
    }

    // Build the navigation grid before placing units so spawn validation can
    // reject positions A* would not be able to route out of. It is rebuilt again
    // below once every late terrain adjustment has settled.
    initializePathfinding();
    createEnemyBase();
    createInitialUnits();
    // Ensure water does not overlap buildings or units by re-marking after spawns
    if (tilemap && gameState && gameState.worldObjects) {
        tilemap.markWaterAreas(gameState.worldObjects);
    }
    // Re-enforce land-only for resources/decorations after any late changes
    if (typeof enforceLandForWorldObjects === 'function') {
        enforceLandForWorldObjects();
    }
    openPassages();
    initializePathfinding(); // Initialize the pathfinding system
    if (typeof FogOfWar !== 'undefined') {
        FogOfWar.init(GAME_CONFIG.world.width, GAME_CONFIG.world.height, {
            landKnown: typeof Multiplayer === 'undefined' || !Multiplayer.isMultiplayer
        });
    }
    Wildlife.populate();
    setupEventListeners();
    const playerTC = (typeof getBuildingsForPlayer === 'function' ? getBuildingsForPlayer('player') : gameState.buildings)
        .find(b => b.type === 'town-center' && b.player === 'player');
    if (playerTC) {
        const zoom = gameState.zoomLevel || 1;
        gameState.camera.x = playerTC.x + playerTC.width / 2 - (GAME_CONFIG.canvas.width / zoom) / 2;
        gameState.camera.y = playerTC.y + playerTC.height / 2 - (GAME_CONFIG.canvas.height / zoom) / 2;
        clampCameraToBounds();
    }
    gameLoop();
    showNotification(location.protocol === 'file:'
        ? 'Browsers limit games opened from a file to a flat 2D view. Use the Start LAN launcher for the full 3D battlefield.'
        : 'Welcome to Medieval Days! Gather goods, raise an army, and bring down every rival town center.');
}

async function drawUIIcons() {
    const dpr = window.devicePixelRatio || 1;
    const idle = document.getElementById('idle-portrait');
    if (idle) idle.src = getUnitPortraitSrc('villager');
    // A figure's portrait can arrive after its card was drawn.
    document.querySelectorAll('#building-unit-list .unit img').forEach(picture => {
        picture.src = getUnitPortraitSrc(picture.closest('.unit').dataset.type);
        picture.style.visibility = '';
    });
    updateSelectionInfo();

    // Building cards use the same faction art as the placed structures.
    layOutOrders();
    const player = getLocalPlayerId(), flatSize = 72;
    for (const type of ['house', 'barracks', 'archeryRange', 'stable', 'craftery', 'blacksmith', 'university', 'navy', 'defenseTower', 'cityWall', 'lift']) {
        const icon = document.querySelector(`.building-icon.${type}`);
        if (!icon) continue;
        const ctx = icon.getContext('2d'), model = typeof Battlefield3D !== 'undefined' && Battlefield3D.portrait('building', type, player);
        if (model) {
            icon.width = model.width;
            icon.height = model.height;
            ctx.drawImage(model, 0, 0);
            continue;
        }
        icon.width = icon.height = Math.round(flatSize * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (typeof KingdomArt === 'undefined' || !KingdomArt.drawBuilding(ctx, type, player, flatSize, flatSize)) {
            const name = getBuildingAssetName({ player }, getBuildingRenderAssetName(type));
            drawAssetFitted(ctx, 'buildings', name, 0, 0, flatSize, flatSize);
        }
    }
}

/**
 * Build the world's terrain features.
 *
 * Water is defined as a signed distance field (see js/water-shape.js) rather than
 * a set of rectangles. The field is stored on gameState so the tilemap can
 * rasterize it into the gameplay mask and derive the drawn coastline from the
 * same source -- that shared origin is what keeps the visible shore and the
 * movement border identical.
 */
function createWorldObjects() {
    const map = Object.hasOwn(GAME_CONFIG.maps, gameState.selectedMap) ? gameState.selectedMap : GAME_CONFIG.defaultMap;
    const seed = Terrain.chooseSeed(map);
    gameState.mapTowns = GAME_CONFIG.world.numPlayers;
    gameState.waterField = buildWorldWaterField({
        worldWidth: GAME_CONFIG.world.width,
        worldHeight: GAME_CONFIG.world.height,
        layout: map,
        seed,
        towns: gameState.mapTowns
    });
    gameState.waterLayout = map;
    gameState.waterSeed = seed;
    Terrain.settleBuildings();
    addNeutralBridges();
    addStartingResources();
    // A forest map has more trees to fell, a farmland map fewer.
    const counts = Terrain.counts();
    scatterResourcesAcrossWorld(counts.wood ? { woodCount: counts.wood } : {});
    scatterDecorationsAcrossWorld({ count: counts.decorations || 630, positionFor: Terrain.decorationPosition });
}

// Roads cross rivers on stone bridges that nobody owns.
function addNeutralBridges() {
    const { bridgeBlockSize: lane, bridgeBankApron: apron, tileSize } = GAME_CONFIG.terrain;
    const snap = value => Math.round(value / tileSize) * tileSize;
    for (const { x, y, axis } of Terrain.data.crossings) {
        const horizontal = axis.name === 'horizontal';
        const start = snap((horizontal ? x : y) - axis.reach[0] - apron);
        const end = snap((horizontal ? x : y) + axis.reach[1] + apron);
        const side = snap((horizontal ? y : x) - lane / 2);
        gameState.worldObjects.push({
            id: generateId(), type: 'bridge', player: 'neutral', orientation: axis.name, color: '#8d8472',
            x: horizontal ? start : side, y: horizontal ? side : start,
            width: horizontal ? end - start : lane, height: horizontal ? lane : end - start
        });
    }
}

function createStartingVillagerForTownCenter(playerTC) {
    if (!playerTC) return;

    const owner = playerTC.player || 'player';
    const spawnPosition = findSpawnPointNearBuilding(playerTC, 'villager');
    if (!spawnPosition) return;

    const unit = {
        id: generateId(),
        type: 'villager',
        player: owner,
        faction: owner,
        factionName: getFactionName(owner),
        factionColor: getFactionColor(owner),
        x: spawnPosition.x,
        y: spawnPosition.y,
        health: GAME_CONFIG.units.villager.maxHealth,
        state: 'idle',
        target: null,
        gatherType: null,
        isSelected: false,
        anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 },
        prevX: spawnPosition.x,
        prevY: spawnPosition.y
    };
    getUnitContainerForPlayer(owner).push(unit);
    if (owner === 'player2') addPopulationForPlayer(owner, 1);
}

function createInitialUnits() {
    const playerBuildings = typeof getBuildingsForPlayer === 'function'
        ? getBuildingsForPlayer('player')
        : gameState.buildings;
    createStartingVillagerForTownCenter(playerBuildings.find(b =>
        b.type === 'town-center' && b.player === 'player'
    ));

    if (typeof Multiplayer !== 'undefined' && Multiplayer.isMultiplayer) {
        ensurePlayerEconomy('player2');
        createStartingVillagerForTownCenter(gameState.enemyBuildings.find(b =>
            b.type === 'town-center' && b.player === 'player2'
        ));
    }
}

function clampCameraToBounds() {
    const zoom = gameState.zoomLevel || 1;
    const visibleWidth = GAME_CONFIG.canvas.width / zoom;
    const visibleHeight = GAME_CONFIG.canvas.height / zoom;
    gameState.camera.x = Math.max(0, Math.min(GAME_CONFIG.world.width - visibleWidth, gameState.camera.x || 0));
    gameState.camera.y = Math.max(0, Math.min(GAME_CONFIG.world.height - visibleHeight, gameState.camera.y || 0));
}
