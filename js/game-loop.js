/**
 * Main game loop that runs at 60fps using requestAnimationFrame. Handles delta time
 * calculation, input processing, game state updates, and rendering pipeline. Manages
 * camera position snapping, unit animation updates, and conditional tilemap rendering.
 */
const SIMULATION_STEP_MS = 1000 / 60;
let __gameFrameId = null;
let __gameFrameAt = null;
let __simulationAccumulator = 0;
let __gameBackgroundTimer = null;

// Milliseconds from one picture to the next. A moving view is drawn sixty times a second,
// a resting one thirty times, and a paused game ten times, so the machine can stay cool.
const __view = { key: '', movedAt: -Infinity, pace: 16 };
function framePace() { return __view.pace; }

function updateFramePace(now) {
    const { camera, zoomLevel } = gameState;
    const key = `${Math.round(camera.x)},${Math.round(camera.y)},${zoomLevel},${typeof Battlefield3D !== 'undefined' ? Battlefield3D.viewKey() : ''}`;
    if (key !== __view.key || gameState.isSelecting || gameState.placingBuilding) {
        __view.key = key;
        __view.movedAt = now;
    }
    const alone = typeof Multiplayer === 'undefined' || (!Multiplayer.isHost && !Multiplayer.isClient);
    __view.pace = gameState.ui?.modalOpen && alone ? 100 : now - __view.movedAt < 700 || anyKeyHeld() ? 16 : 33;
}

function anyKeyHeld() {
    for (const key in gameState.keys) if (gameState.keys[key]) return true;
    return false;
}

function scheduleGameFrame() {
    if (gameState.gameOver) return;
    if (document.hidden && typeof Multiplayer !== 'undefined' && Multiplayer.isHost) {
        __gameBackgroundTimer = setTimeout(() => gameLoop(performance.now()), SIMULATION_STEP_MS);
    } else {
        __gameFrameId = requestAnimationFrame(gameLoop);
    }
}

document.addEventListener('visibilitychange', () => {
    if (__gameFrameAt === null || gameState.gameOver) return;
    // rAF is suspended in hidden tabs; keep a hosting tab on a bounded timer.
    gameLoop();
});

function gameLoop(timestamp) {
    if (__gameFrameId !== null) cancelAnimationFrame(__gameFrameId);
    if (__gameBackgroundTimer !== null) clearTimeout(__gameBackgroundTimer);
    __gameFrameId = null;
    __gameBackgroundTimer = null;
    const now = Number.isFinite(timestamp) ? timestamp : performance.now();
    if (__gameFrameAt !== null && Number.isFinite(timestamp) && !document.hidden) {
        updateFramePace(now);
        // Screen refreshes come a little early or late: allow for a quarter of one.
        if (now - __gameFrameAt < __view.pace - 4) { scheduleGameFrame(); return; }
    }
    if (!Number.isFinite(timestamp)) {
        __gameFrameAt = now;
        __simulationAccumulator = 0;
    }
    const rawDeltaTime = Math.min(100, Math.max(0, now - (__gameFrameAt ?? now)));
    __gameFrameAt = now;
    gameState.lastUpdate = Date.now();
    const uiPaused = !!gameState.ui?.modalOpen;
    // Multiplayer client skips all simulation — state comes from host snapshots
    const isClientMP = typeof Multiplayer !== 'undefined' && Multiplayer.isClient;
    const isHostMP = typeof Multiplayer !== 'undefined' && Multiplayer.isHost;
    const simulationPaused = (uiPaused && !isHostMP) || isClientMP;
    const deltaTime = uiPaused && !isHostMP ? 0 : rawDeltaTime;
    if (isClientMP) Multiplayer.updateClient(now);
    if (!uiPaused) handleInput(rawDeltaTime);
    gameState.camera.x = Math.round(gameState.camera.x || 0);
    gameState.camera.y = Math.round(gameState.camera.y || 0);
    if (simulationPaused) __simulationAccumulator = 0;
    else __simulationAccumulator = Math.min(__simulationAccumulator + rawDeltaTime, SIMULATION_STEP_MS * 6);
    // Bound catch-up work so a delayed frame cannot cause an endless backlog. A slow
    // computer draws fewer pictures but must not play in slow motion: give the rules
    // up to a third of each picture's time to catch up with the clock.
    const simulationStartedAt = performance.now(), simulationBudget = Math.max(10, Math.min(30, rawDeltaTime * 0.34));
    while (__simulationAccumulator + 0.001 >= SIMULATION_STEP_MS && !gameState.gameOver) {
        __simulationAccumulator -= SIMULATION_STEP_MS;
        gameState.gameTime = (gameState.gameTime || 0) + SIMULATION_STEP_MS;
        if (typeof updateResearchQueues === 'function') updateResearchQueues(SIMULATION_STEP_MS);
        updateUnits(SIMULATION_STEP_MS);
        if (typeof updateSupportEffects === 'function') updateSupportEffects(SIMULATION_STEP_MS);
        Wildlife.update(SIMULATION_STEP_MS);
        if (typeof updateDefenseTowers === 'function') updateDefenseTowers();
        if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.update(SIMULATION_STEP_MS);
        if (typeof AIManager !== 'undefined') AIManager.tick(SIMULATION_STEP_MS);
        checkWinConditions();
        if (performance.now() - simulationStartedAt >= simulationBudget) {
            __simulationAccumulator %= SIMULATION_STEP_MS;
            break;
        }
    }
    if (typeof ParticleSystem !== 'undefined') ParticleSystem.update(deltaTime);
    if ((!uiPaused || isHostMP) && typeof FogOfWar !== 'undefined') {
        FogOfWar.update();
    }
    if (document.hidden && isHostMP) {
        scheduleGameFrame();
        return;
    }
    if (!uiPaused && tilemap && typeof tilemap.tickWaterAnimation === 'function') {
        tilemap.tickWaterAnimation(deltaTime);
    }
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const dpr = GAME_CONFIG.canvas.pixelRatio || Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, GAME_CONFIG.canvas.width, GAME_CONFIG.canvas.height);

    const rendered3D = typeof Battlefield3D !== 'undefined' && Battlefield3D.render(canvas, ctx, now);
    if (!rendered3D) {
        // Apply camera zoom
        const zoom = gameState.zoomLevel || 1.0;
        ctx.scale(zoom, zoom);

        // Apply screen shake
        if (gameState.camera.shakeTime > 0) {
            const shake = gameState.camera.shakeIntensity || 5;
            ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
            gameState.camera.shakeTime -= deltaTime;
        }

        if (tilemap) {
            tilemap.draw(ctx, gameState.camera);
        } else {
            const gradient = ctx.createLinearGradient(0, 0, GAME_CONFIG.canvas.width, GAME_CONFIG.canvas.height);
            gradient.addColorStop(0, '#2a8f52');
            gradient.addColorStop(1, '#1e6b3d');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, GAME_CONFIG.canvas.width, GAME_CONFIG.canvas.height);
        }
        drawWorldObjects(ctx);
        drawBuildings(ctx);
        drawUnits(ctx);
        if (typeof ProjectileSystem !== 'undefined') {
            ProjectileSystem.draw(ctx, gameState.camera);
        }
        if (typeof ParticleSystem !== 'undefined') {
            ParticleSystem.draw(ctx, gameState.camera);
        }
        if (typeof FogOfWar !== 'undefined') {
            FogOfWar.draw(ctx, gameState.camera);
        }
        drawPlacingBuilding(ctx);
    }
    drawMinimap();
    updateUI();
    updateTrainingQueueUI();
    if (typeof updateTimedUI === 'function') {
        updateTimedUI(deltaTime);
    }
    scheduleGameFrame();
}

/**
 * Processes WASD camera movement input with bounds checking. Updates camera position
 * based on currently pressed keys, enforcing world boundaries to prevent camera from
 * moving outside the playable area. Uses configurable camera speed for smooth movement.
 */
function handleInput(deltaTime = SIMULATION_STEP_MS) {
    const view = typeof Battlefield3D !== 'undefined' && Battlefield3D.active() ? Battlefield3D : null;
    const cameraSpeed = (view ? 6 : 10) * deltaTime / SIMULATION_STEP_MS;
    const edgeSpeed = (view ? 7 : 12) * deltaTime / SIMULATION_STEP_MS;
    const edgeSize = 20;
    const zoom = gameState.zoomLevel || 1;
    const visibleWidth = GAME_CONFIG.canvas.width / zoom;
    const visibleHeight = GAME_CONFIG.canvas.height / zoom;
    const maxX = Math.max(0, GAME_CONFIG.world.width - visibleWidth);
    const maxY = Math.max(0, GAME_CONFIG.world.height - visibleHeight);
    let moveX = 0;
    let moveY = 0;

    if (gameState.keys['w']) {
        moveY -= cameraSpeed;
    }
    if (gameState.keys['s']) {
        moveY += cameraSpeed;
    }
    if (gameState.keys['a']) {
        moveX -= cameraSpeed;
    }
    if (gameState.keys['d']) {
        moveX += cameraSpeed;
    }

    const edgeEnabled = gameState.settings?.edgeScrolling &&
        gameState.input?.mouseOverBattlefield &&
        !gameState.ui?.modalOpen;
    if (edgeEnabled) {
        const rect = document.getElementById('gameCanvas').getBoundingClientRect();
        const x = gameState.input.mouseX - rect.left;
        const y = gameState.input.mouseY - rect.top;
        if (x >= 0 && x < rect.width && y >= 0 && y < rect.height) {
            if (x < edgeSize) moveX -= edgeSpeed;
            else if (x >= rect.width - edgeSize) moveX += edgeSpeed;
            if (y < edgeSize) moveY -= edgeSpeed;
            else if (y >= rect.height - edgeSize) moveY += edgeSpeed;
        }
    }

    if (view) {
        const rotation = Number(!!gameState.keys[']']) - Number(!!gameState.keys['[']);
        if (rotation) view.rotate(rotation * deltaTime * 0.0016);
        if (moveX || moveY) {
            const direction = view.screenPanVector(moveX, moveY);
            moveX = direction.x;
            moveY = direction.y;
        }
    }

    if (moveX || moveY) {
        gameState.camera.x = Math.max(0, Math.min(maxX, gameState.camera.x + moveX));
        gameState.camera.y = Math.max(0, Math.min(maxY, gameState.camera.y + moveY));
    }
}
