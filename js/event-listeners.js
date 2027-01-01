// Event Listeners
function setupEventListeners() {
    const canvas = document.getElementById('gameCanvas');
    const towerTile = document.getElementById('defense-tower-tile');
    if (towerTile) towerTile.hidden = !hasFortifications();
    const wallTile = document.getElementById('city-wall-tile');
    if (wallTile) wallTile.hidden = !hasFortifications();
    layOutOrders();
    setInterval(Lifts.updateTile, 500);
    setInterval(syncBuildNames, 500);
    let mouseDown = false;
    let orbitStart = null;
    let dragStart = { x: 0, y: 0 };
    const view3D = () => typeof Battlefield3D !== 'undefined' && Battlefield3D.active() ? Battlefield3D : null;

    const getCanvasPoint = (e) => {
        const rect = canvas.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        const zoom = gameState.zoomLevel || 1;
        const ground = view3D()?.screenToWorld(screenX, screenY);
        return {
            screenX,
            screenY,
            worldX: ground?.x ?? screenX / zoom + gameState.camera.x,
            worldY: ground?.y ?? screenY / zoom + gameState.camera.y
        };
    };

    canvas.addEventListener('mousemove', (e) => {
        gameState.input.mouseX = e.clientX;
        gameState.input.mouseY = e.clientY;
        gameState.input.mouseOverBattlefield = true;
    });
    canvas.addEventListener('mouseleave', () => {
        gameState.input.mouseOverBattlefield = false;
        view3D()?.setHoverPoint(null);
    });
    window.addEventListener('blur', () => {
        gameState.input.mouseOverBattlefield = false;
        orbitStart = null;
    });
    document.getElementById('camera-turn-left')?.addEventListener('click', () => view3D()?.rotate(-Math.PI / 6));
    document.getElementById('camera-turn-right')?.addEventListener('click', () => view3D()?.rotate(Math.PI / 6));
    document.getElementById('camera-reset-view')?.addEventListener('click', () => view3D()?.resetView());
    window.addEventListener('mouseup', (e) => { if (e.button === 1) orbitStart = null; });

    const minimap = document.getElementById('minimapCanvas');
    if (minimap) setupMinimapNavigation(minimap);
    canvas.addEventListener('mousedown', (e) => {
        if (e.button === 1 && view3D()) {
            e.preventDefault();
            orbitStart = { x: e.clientX, y: e.clientY };
            return;
        }
        if (e.button === 0) {
            if (Aiming.chosen()) {
                const { worldX, worldY } = getCanvasPoint(e);
                Aiming.send(worldX, worldY);
                return;
            }
            if (gameState.placingBuilding) {
                const { worldX, worldY } = getCanvasPoint(e);
                if (gameState.placingBuilding === 'cityWall') {
                    handleWallPlacementClick(worldX, worldY, canvas);
                    return;
                }
                const spot = gameState.placingBuilding === 'defenseTower' ? snapTower(worldX, worldY) : { x: worldX, y: worldY };
                // Multiplayer client: send BUILD command to host
                if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
                    Multiplayer.sendCommand({
                        action: 'BUILD',
                        buildingType: gameState.placingBuilding,
                        workerIds: gameState.placingWorkerIds || [],
                        ...spot
                    });
                    if (gameState.placingWorkerIds?.length && typeof SFX !== 'undefined') {
                        SFX.speak('build',getBuilderUnitsFromIds(gameState.placingWorkerIds,getLocalPlayerId()));
                    }
                    cancelBuildingPlacement('');
                    return;
                }
                // A bad spot keeps the order, so that the next click can try elsewhere.
                if (!canPlaceBuilding(gameState.placingBuilding, spot.x, spot.y, getLocalPlayerId())) {
                    showNotification('Cannot place building here. Try another spot, or right-click to cancel.');
                    return;
                }
                placeBuilding(gameState.placingBuilding, spot.x, spot.y);
                cancelBuildingPlacement('');
                return;
            }

            const { screenX, screenY, worldX, worldY } = getCanvasPoint(e);
            const picked = view3D()?.entityAt(screenX, screenY);
            if (picked ? picked.hut : Witch.at(worldX, worldY)) { Witch.open(); return; }
            Witch.close();
            const village = picked ? picked.village && Villages.all().find(({ id }) => id === picked.village) : Villages.at(worldX, worldY);
            if (village) { Villages.open(village); return; }
            Villages.close();

            // Check for building clicks first
            const clickedBuilding = picked ? (picked.player && picked.width && isLocalPlayerEntity(picked) ? picked : null) : getAllBuildings().find(building =>
                isLocalPlayerEntity(building) &&
                pointOnBuildingGround(worldX, worldY, building)
            );

            if (clickedBuilding) {
                selectBuilding(clickedBuilding);
                return;
            }

            // Check for unit clicks with a small tolerance area (20 pixels radius)
            const clickedUnit = picked ? (picked.player && !picked.width && isLocalPlayerEntity(picked) ? picked : null) : getAllUnits().find(unit => {
                if (!isUnitOnBattlefield(unit) || !isLocalPlayerEntity(unit)) return false;
                const distance = Math.hypot(unit.x - worldX, unit.y - worldY);
                return distance <= 20; // 20 pixel radius for easier clicking
            });

            if (clickedUnit) {
                // Single unit selection with multi-select support
                const isMultiSelect = e.ctrlKey || e.metaKey; // Ctrl on Windows/Linux, Cmd on Mac

                if (!isMultiSelect) {
                    // Clear previous selection
                    gameState.selectedUnits.forEach(unit => unit.isSelected = false);
                    getAllBuildings().forEach(building => building.isSelected = false);
                    gameState.selectedUnits = [clickedUnit];
                    gameState.selectedBuilding = null;
                    clickedUnit.isSelected = true;
                } else {
                    // Add to existing selection or remove if already selected
                    if (clickedUnit.isSelected) {
                        // Remove from selection
                        clickedUnit.isSelected = false;
                        const index = gameState.selectedUnits.indexOf(clickedUnit);
                        if (index > -1) {
                            gameState.selectedUnits.splice(index, 1);
                        }
                    } else {
                        // Add to selection
                        clickedUnit.isSelected = true;
                        gameState.selectedUnits.push(clickedUnit);
                    }
                }

                document.getElementById('building-actions').style.display = 'none';
                document.getElementById('general-units').style.display = 'block';
                updateSelectionInfo();
                if (clickedUnit.isSelected && typeof SFX !== 'undefined') SFX.speak('select',[clickedUnit]);
                return;
            }

            mouseDown = true;
            dragStart.x = screenX;
            dragStart.y = screenY;
            gameState.isSelecting = true;
            gameState.selectionStart = { ...dragStart };
        }
    });
    canvas.addEventListener('mousemove', (e) => {
        if (orbitStart && view3D()) {
            view3D().rotate((orbitStart.x - e.clientX) * 0.008, (e.clientY - orbitStart.y) * 0.005);
            orbitStart = { x: e.clientX, y: e.clientY };
            return;
        }
        const view = view3D();
        if (view) {
            const rect = canvas.getBoundingClientRect();
            view.setHoverPoint({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }
        if (gameState.placingBuilding) {
            const { worldX, worldY } = getCanvasPoint(e);
            if (gameState.placingBuilding === 'cityWall') {
                canvas.classList.toggle('invalid-placement', !!updateWallPreview(worldX, worldY).reason);
                return;
            }
            const spot = gameState.placingBuilding === 'defenseTower' ? snapTower(worldX, worldY) : { x: worldX, y: worldY };
            Object.assign(gameState.placingBuildingPosition, spot);
            if (gameState.placingBuilding === 'lift') Lifts.hint(worldX, worldY);
            if (canPlaceBuilding(gameState.placingBuilding, spot.x, spot.y, getLocalPlayerId())) {
                canvas.classList.remove('invalid-placement');
            } else {
                canvas.classList.add('invalid-placement');
            }
            return;
        }
        if (mouseDown && gameState.isSelecting) {
            const { screenX: currentX, screenY: currentY } = getCanvasPoint(e);

            // Only show selection box if drag distance is meaningful (> 3 pixels)
            const dragDistance = Math.hypot(currentX - dragStart.x, currentY - dragStart.y);
            if (dragDistance > 3) {
                updateSelectionBox(dragStart, { x: currentX, y: currentY });
            }
        }
        const { worldX, worldY } = getCanvasPoint(e);
        let cursor = 'default';

        // NEW CURSOR HINTS for embark/disembark
        const transports = gameState.selectedUnits.filter(u => isTransport(u));
        if (transports.length === 1) {
            const t = transports[0];
            const others = gameState.selectedUnits.filter(u => u !== t && canEmbark(u));
            const cap = GAME_CONFIG.units[t.type].capacity || 0;
            const used = (t.cargo || []).length;
            const nearMouseToTransport = Math.hypot(worldX - t.x, worldY - t.y) < 50;
            const anyEmbarkableNearby = others.some(u => Math.hypot(u.x - t.x, u.y - t.y) < 40);

            if (nearMouseToTransport && anyEmbarkableNearby && used < cap) {
                cursor = 'alias'; // embark cursor
            } else if ((t.cargo && t.cargo.length > 0) && !isPointInWater(worldX, worldY)) {
                cursor = 'copy'; // disembark cursor
            }
        }
        const canvasEl = document.getElementById('game-canvas');
        if (canvasEl) canvasEl.style.cursor = cursor;
    });
    canvas.addEventListener('mouseup', (e) => {
        if (gameState.placingBuilding) return;
        if (e.button === 0 && mouseDown) {
            mouseDown = false;
            if (gameState.isSelecting) {
                const { screenX: endX, screenY: endY } = getCanvasPoint(e);

                // Calculate the drag distance
                const dragDistance = Math.hypot(endX - dragStart.x, endY - dragStart.y);

                // If drag distance is very small (less than 5 pixels), treat as a click to deselect
                if (dragDistance < 5) {
                    // Deselect all units and buildings
                    gameState.selectedUnits.forEach(unit => unit.isSelected = false);
                    getAllBuildings().forEach(building => building.isSelected = false);
                    gameState.selectedUnits = [];
                    gameState.selectedBuilding = null;

                    document.getElementById('building-actions').style.display = 'none';
                    document.getElementById('general-units').style.display = 'block';
                    updateSelectionInfo();
                } else {
                    // Perform box selection
                    finishSelection(dragStart, { x: endX, y: endY }, e.ctrlKey || e.metaKey);
                }

                gameState.isSelecting = false;
                hideSelectionBox();
            }
        }
    });
    canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (Aiming.cancel()) return;
        if (gameState.placingBuilding) {
            cancelBuildingPlacement();
            return;
        }
        const { worldX: x, worldY: y, screenX, screenY } = getCanvasPoint(e);
        const transports = gameState.selectedUnits.filter(u => isTransport(u));
        if (transports.length === 1) {
            const t = transports[0];
            const canvasEl = document.getElementById('game-canvas');
            if (canvasEl) {
                if (Math.hypot(x - t.x, y - t.y) < 30) canvasEl.style.cursor = 'alias';
                else if (!isPointInWater(x, y) || isPointOnBridge(x, y)) canvasEl.style.cursor = 'copy';
                setTimeout(() => { if (canvasEl) canvasEl.style.cursor = 'default'; }, 150);
            }
        }
        handleRightClick(x, y, view3D()?.entityAt(screenX, screenY), e.shiftKey);
    });

    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const previousZoom = gameState.zoomLevel;
        const view = view3D();
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const { min, max } = getBattlefieldZoomRange();
        let nextZoom;
        if (view || (typeof Terrain !== 'undefined' && Terrain.active())) {
            const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? GAME_CONFIG.canvas.height : 1);
            nextZoom = clamp(previousZoom * Math.exp(-delta * 0.0015), min, max);
        } else {
            nextZoom = clamp(previousZoom - e.deltaY * 0.001, min, max);
        }
        if (view) {
            view.zoomAt(mouseX, mouseY, nextZoom);
            return;
        }
        gameState.zoomLevel = nextZoom;

        // Adjust camera to zoom into mouse cursor
        const worldX = mouseX / previousZoom + gameState.camera.x;
        const worldY = mouseY / previousZoom + gameState.camera.y;

        gameState.camera.x = worldX - mouseX / gameState.zoomLevel;
        gameState.camera.y = worldY - mouseY / gameState.zoomLevel;
        if (typeof clampCameraToBounds === 'function') clampCameraToBounds();
    }, { passive: false });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && typeof closeOpenModal === 'function' && closeOpenModal()) {
            e.preventDefault();
            return;
        }
        if (e.key === 'Escape' && typeof isMainMenuOpen === 'function' && isMainMenuOpen()) {
            e.preventDefault();
            toggleMainMenu(false);
            return;
        }
        if (e.key === 'Escape' && (Aiming.cancel() || Witch.close() || Villages.close())) {
            e.preventDefault();
            return;
        }
        if (gameState.placingBuilding && e.key === 'Escape') {
            e.preventDefault();
            cancelBuildingPlacement();
            return;
        }
        if (typeof Hotkeys !== 'undefined' && Hotkeys.handleKeyDown(e)) {
            return;
        }
        if (gameState.ui?.modalOpen) {
            return;
        }
        const key = e.key.toLowerCase();
        gameState.keys[key] = true;
        if (key === ' ') {
            e.preventDefault();
            centerOnTownCenter();
        }
    });
    document.addEventListener('keyup', (e) => {
        gameState.keys[e.key.toLowerCase()] = false;
    });

    document.querySelectorAll('.unit, .building').forEach(element => {
        element.addEventListener('click', () => {
            const type = element.dataset.type;
            if (type in GAME_CONFIG.units) {
                trainUnit(type);
            } else if (type in GAME_CONFIG.buildings) {
                startPlacingBuilding(type);
            }
        });
    });
    document.getElementById('btn-age-up').addEventListener('click', advanceAge);
    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) {
        fsBtn.addEventListener('click', toggleFullscreen);
        document.addEventListener('fullscreenchange', () => {
            fsBtn.title = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
            resizeCanvas();
        });
    }
    window.addEventListener('resize', () => {
        resizeCanvas();
        if (typeof clampCameraToBounds === 'function') clampCameraToBounds();
    });
    const areaEl = canvas.parentElement;
    if (window.ResizeObserver && areaEl) {
        const ro = new ResizeObserver(() => {
            resizeCanvas();
            if (typeof clampCameraToBounds === 'function') clampCameraToBounds();
        });
        ro.observe(areaEl);
        window.addEventListener('beforeunload', () => ro.disconnect(), { once: true });
    }
}

function setupMinimapNavigation(minimap) {
    const input = gameState.input;

    // Gives the point of the map under the pointer to `use`.
    function pointAt(event, use) {
        const rect = minimap.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const share = value => Math.max(0, Math.min(1, value));
        use(share((event.clientX - rect.left) / rect.width) * GAME_CONFIG.world.width,
            share((event.clientY - rect.top) / rect.height) * GAME_CONFIG.world.height);
    }

    const moveCamera = event => pointAt(event, centerCameraOn);

    minimap.addEventListener('pointerdown', event => {
        if (event.button !== 0 || input.minimapPointerId != null) return;
        if (Aiming.chosen()) { pointAt(event, Aiming.send); return; }
        moveCamera(event);
        minimap.setPointerCapture(event.pointerId);
        input.minimapPointerId = event.pointerId;
    });
    minimap.addEventListener('pointermove', event => {
        if (event.pointerId === input.minimapPointerId) moveCamera(event);
    });
    minimap.addEventListener('lostpointercapture', event => {
        if (event.pointerId === input.minimapPointerId) input.minimapPointerId = null;
    });
}

function resizeCanvas() {
    const canvas = document.getElementById('gameCanvas');
    const area = canvas.parentElement;
    // Use the content box: including borders feeds growth back into ResizeObserver.
    const cssWidth = Math.max(1, area.clientWidth);
    const cssHeight = Math.max(1, area.clientHeight);
    // The overlay holds bars and markers: five million pixels are sharp enough for those.
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.max(1, Math.sqrt(5e6 / (cssWidth * cssHeight))));
    const { width: oldWidth, height: oldHeight } = GAME_CONFIG.canvas;

    canvas.style.width = cssWidth + 'px';
    canvas.style.height = cssHeight + 'px';

    const bufferWidth = Math.floor(cssWidth * dpr);
    const bufferHeight = Math.floor(cssHeight * dpr);
    if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
        canvas.width = bufferWidth;
        canvas.height = bufferHeight;
    }

    GAME_CONFIG.canvas.width = cssWidth;
    GAME_CONFIG.canvas.height = cssHeight;
    GAME_CONFIG.canvas.pixelRatio = dpr;
    if ((oldWidth !== cssWidth || oldHeight !== cssHeight) && typeof gameState !== 'undefined' &&
        gameState.ui?.hasStarted && typeof Terrain !== 'undefined' && Terrain.active()) {
        const oldZoom = gameState.zoomLevel;
        const previousMin = getBattlefieldZoomRange(oldWidth, oldHeight).min;
        const { min, max } = getBattlefieldZoomRange();
        const zoom = Math.max(min, Math.min(max, min * (oldZoom / previousMin)));
        gameState.zoomLevel = zoom;
        gameState.camera.x += oldWidth / (2 * oldZoom) - cssWidth / (2 * zoom);
        gameState.camera.y += oldHeight / (2 * oldZoom) - cssHeight / (2 * zoom);
    }
}

function toggleFullscreen() {
    const elem = document.documentElement;
    if (!document.fullscreenElement) {
        // Keep Esc for the game while in full screen (holding Esc still leaves it), where the browser allows it.
        const keepEscape = () => navigator.keyboard?.lock?.(['Escape']).catch(() => {});
        if (elem.requestFullscreen) elem.requestFullscreen().then(keepEscape, () => {});
        else if (elem.webkitRequestFullscreen) elem.webkitRequestFullscreen();
        else if (elem.mozRequestFullScreen) elem.mozRequestFullScreen();
        else if (elem.msRequestFullscreen) elem.msRequestFullscreen();
    } else {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        else if (document.mozCancelFullScreen) document.mozCancelFullScreen();
        else if (document.msExitFullscreen) document.msExitFullscreen();
    }
}

function updateSelectionBox(start, end) {
    const box = document.getElementById('selectionBox');
    const left = Math.min(start.x, end.x);
    const top = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    box.style.left = left + 'px';
    box.style.top = top + 'px';
    box.style.width = width + 'px';
    box.style.height = height + 'px';
    box.style.display = 'block';
}

function finishSelection(start, end, isMultiSelect = false) {
    const zoom = gameState.zoomLevel || 1;
    const left = Math.min(start.x, end.x) / zoom + gameState.camera.x;
    const top = Math.min(start.y, end.y) / zoom + gameState.camera.y;
    const right = Math.max(start.x, end.x) / zoom + gameState.camera.x;
    const bottom = Math.max(start.y, end.y) / zoom + gameState.camera.y;
    const view3D = typeof Battlefield3D !== 'undefined' && Battlefield3D.active() ? Battlefield3D : null;

    if (!isMultiSelect) {
        // Clear previous selection only if not multi-selecting
        gameState.selectedUnits.forEach(unit => unit.isSelected = false);
        getAllBuildings().forEach(building => building.isSelected = false);
        gameState.selectedUnits = [];
        gameState.selectedBuilding = null;
    }

    document.getElementById('building-actions').style.display = 'none';
    document.getElementById('general-units').style.display = 'block';

    // More precise unit selection - check if unit center or any part is within selection box
    getAllUnits().forEach(unit => {
        if (isUnitOnBattlefield(unit) && isLocalPlayerEntity(unit)) {
            // Check if unit center is in selection box OR if selection box overlaps with unit area
            const unitLeft = unit.x - 8; // Small buffer around unit
            const unitRight = unit.x + 8;
            const unitTop = unit.y - 8;
            const unitBottom = unit.y + 8;

            const screen = view3D?.project(unit.__renderX ?? unit.x, unit.__renderY ?? unit.y);
            const isInSelectionBox = screen ? (
                screen.x >= Math.min(start.x, end.x) - 7 && screen.x <= Math.max(start.x, end.x) + 7 &&
                screen.y >= Math.min(start.y, end.y) - 7 && screen.y <= Math.max(start.y, end.y) + 7
            ) : (
                // Unit center is in selection
                (unit.x >= left && unit.x <= right && unit.y >= top && unit.y <= bottom) ||
                // Or selection box overlaps with unit area
                (unitLeft <= right && unitRight >= left && unitTop <= bottom && unitBottom >= top)
            );

            if (isInSelectionBox) {
                if (isMultiSelect && unit.isSelected) {
                    // Remove from selection if already selected
                    unit.isSelected = false;
                    const index = gameState.selectedUnits.indexOf(unit);
                    if (index > -1) {
                        gameState.selectedUnits.splice(index, 1);
                    }
                } else if (!unit.isSelected) {
                    // Add to selection
                    unit.isSelected = true;
                    gameState.selectedUnits.push(unit);
                }
            }
        }
    });

    updateSelectionInfo();
    if (gameState.selectedUnits.length && typeof SFX !== 'undefined') SFX.unitSelected();
}

function hideSelectionBox() {
    document.getElementById('selectionBox').style.display = 'none';
}

function handleRightClick(x, y, picked = null, bombard = false) {
    if (gameState.selectedBuilding && isLocalPlayerEntity(gameState.selectedBuilding)) {
        if (gameState.selectedBuilding.wallFootprint) return;
        if (gameState.selectedBuilding.underConstruction) {
            showNotification(`${buildingName(gameState.selectedBuilding.type, gameState.selectedBuilding.player)} is still under construction.`);
            return;
        }
        if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
            Multiplayer.sendCommand({
                action: 'RALLY',
                buildingId: gameState.selectedBuilding.id,
                targetX: x,
                targetY: y
            });
            showNotification(`${gameState.selectedBuilding.type} rally point set.`);
            if (typeof SFX !== 'undefined') SFX.unitCommanded();
            return;
        }
        gameState.selectedBuilding.rallyPoint = { x, y };
        showNotification(`${gameState.selectedBuilding.type} rally point set.`);
        if (typeof SFX !== 'undefined') SFX.unitCommanded(); // Use command sound
        return;
    }

    if (gameState.selectedUnits.length === 0) return;
    if (bombard) {
        const ships = gameState.selectedUnits.filter(unit => unit.type === 'warship' && isLocalPlayerEntity(unit));
        if (ships.length) {
            if (typeof SFX !== 'undefined') SFX.speak('attack',ships);
            if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
                Multiplayer.sendCommand({ action: 'BOMBARD', unitIds: ships.map(unit => unit.id), targetX: x, targetY: y });
            } else {
                ships.forEach(unit => assignBombardment(unit, x, y));
            }
            return;
        }
    }
    // The witch's house: go and stand before her door.
    const hut = picked ? (picked.hut ? picked : null) : Witch.at(x, y);
    if (hut) { ({ x, y } = Witch.doorOf(hut)); picked = null; Witch.open(); }
    const village = picked ? picked.village && Villages.all().find(({ id }) => id === picked.village) : Villages.at(x, y);
    if (village) { ({ x, y } = Villages.greenOf(village)); picked = null; Villages.open(village); }
    const tower = hasFortifications() && getBuildingsForPlayer(getLocalPlayerId()).find(building =>
        building.type === 'defenseTower' && !building.underConstruction &&
        (picked === building || pointOnBuildingGround(x, y, building)));
    // Villagers alone at a damaged tower mend it rather than being told to send archers.
    const mendingTower = tower && canRepairBuilding(tower) && !gameState.selectedUnits.some(canCrewDefenseTower) &&
        gameState.selectedUnits.some(unit => unit.type === 'villager' && isLocalPlayerEntity(unit));
    if (tower && !mendingTower) {
        const archers = gameState.selectedUnits.filter(canCrewDefenseTower);
        if (archers.length && typeof SFX !== 'undefined') SFX.speak('move',archers);
        if (!archers.length) showNotification('Select archers or crossbowmen to crew the tower.');
        else if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'GARRISON', buildingId: tower.id, unitIds: archers.map(unit => unit.id) });
        else if (!assignTowerCrew(tower, archers)) showNotification('No crew can reach a free slot at this tower.');
        return;
    }
    // A site to raise, or a damaged building to mend
    const constructionTarget = getBuildingsForPlayer(getLocalPlayerId()).find(building =>
        (building.underConstruction || canRepairBuilding(building)) &&
        (picked === building || pointOnBuildingGround(x, y, building))
    );
    if (constructionTarget && typeof assignWorkersToConstruction === 'function') {
        const settings = typeof getConstructionSettings === 'function'
            ? getConstructionSettings()
            : { maxWorkers: 4 };
        const builders = gameState.selectedUnits
            .filter(unit => unit.type === 'villager' && isLocalPlayerEntity(unit) && unit.health > 0)
            .slice(0, settings.maxWorkers);
        const mending = !constructionTarget.underConstruction, work = mending ? 'repair' : 'build';
        // Without villagers, a right-click on a damaged building of one's own is an ordinary move.
        if (builders.length === 0 && !mending) {
            showNotification(`Select worker(s) to build ${buildingName(constructionTarget.type, constructionTarget.player)}.`);
            return;
        }
        if (builders.length > 0 && typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
            if (typeof SFX !== 'undefined') SFX.speak('build',builders);
            Multiplayer.sendCommand({
                action: 'ASSIGN_BUILDERS',
                buildingId: constructionTarget.id,
                unitIds: builders.map(unit => unit.id)
            });
            showNotification(`${builders.length} worker(s) sent to ${work} the ${buildingName(constructionTarget.type, constructionTarget.player)}.`);
            return;
        }
        if (builders.length > 0) {
            const added = assignWorkersToConstruction(constructionTarget, builders);
            if (added && typeof SFX !== 'undefined') SFX.speak('build',builders);
            const currentWorkers = typeof getConstructionWorkers === 'function'
                ? getConstructionWorkers(constructionTarget).length
                : 0;
            showNotification(added > 0
                ? `${added} worker(s) sent to ${work} the ${buildingName(constructionTarget.type, constructionTarget.player)}.`
                : currentWorkers >= settings.maxWorkers
                    ? `The ${buildingName(constructionTarget.type, constructionTarget.player)} already has the most workers it can take.`
                    : `Those worker(s) are already working on the ${buildingName(constructionTarget.type, constructionTarget.player)}.`
            );
            return;
        }
    }

    if (typeof releaseUnitFromConstruction === 'function') {
        gameState.selectedUnits.forEach(unit => releaseUnitFromConstruction(unit, 'idle'));
    }

    // NEW EMBARK SYSTEM: Right-click on friendly transport
    const clickedTransport = getAllUnits().find(u =>
        isLocalPlayerEntity(u) &&
        isTransport(u) &&
        (picked === u || Math.hypot(u.x - x, u.y - y) < 40)
    );
    if (clickedTransport) {
        const landUnits = gameState.selectedUnits.filter(u => canEmbark(u));
        if (landUnits.length > 0) {
            if (typeof SFX !== 'undefined') SFX.speak('move',landUnits);
            if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
                Multiplayer.sendCommand({
                    action: 'EMBARK',
                    unitIds: landUnits.map(unit => unit.id),
                    transportId: clickedTransport.id
                });
                showNotification(`${landUnits.length} unit(s) moving to embark...`);
                return;
            }
            // Check if any units are already close enough to embark immediately
            const nearbyUnits = landUnits.filter(u => Math.hypot(u.x - clickedTransport.x, u.y - clickedTransport.y) <= 40);
            const farUnits = landUnits.filter(u => Math.hypot(u.x - clickedTransport.x, u.y - clickedTransport.y) > 40);

            // Embark nearby units immediately
            if (nearbyUnits.length > 0) {
                embarkUnitsNearTransport(nearbyUnits, clickedTransport);
            }

            // Send far units toward the transport for future embarking
            // Use pathfinding to a point near the transport (on land side) to avoid walking on water
            for (const u of farUnits) {
                // Clamp target to allowed terrain for this unit type (land units can't path to water)
                const clamped = clampTargetToAllowed(u, clickedTransport.x, clickedTransport.y);
                setUnitDestination(u, clamped.x, clamped.y);
                u.embarkTargetId = clickedTransport.id;
            }

            if (farUnits.length > 0) {
                showNotification(`${farUnits.length} unit(s) moving to embark...`);
            }

            updateSelectionInfo();
            return;
        }
    }
    const commandSource = gameState.selectedUnits[0] || getLocalPlayerId();
    const enemyUnit = getAllUnits().find(unit =>
        !isLocalPlayerEntity(unit) &&
        areHostile(commandSource, unit) &&
        (typeof canPlayerSeeEnemyUnit !== 'function' || canPlayerSeeEnemyUnit(unit)) &&
        (picked === unit || getDistance(unit, { x, y }) < 20)
    );
    const enemyBuilding = getAllBuildings().find(building =>
        !isLocalPlayerEntity(building) &&
        areHostile(commandSource, building) &&
        (typeof canPlayerSeeEnemyBuilding !== 'function' || canPlayerSeeEnemyBuilding(building)) &&
        (picked === building || pointOnBuildingGround(x, y, building))
    );
    const game = !enemyUnit && !enemyBuilding && Wildlife.at(x, y, picked);
    const enemyTarget = enemyUnit || enemyBuilding || game;
    if (enemyTarget) {
        if (typeof SFX !== 'undefined') SFX.speak(game ? 'hunt' : 'attack');
        const order = game ? `Hunting: ${Wildlife.label(game)}.` : 'Attack command issued!';
        // Multiplayer client: send ATTACK command to host
        if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
            Multiplayer.sendCommand({
                action: 'ATTACK',
                unitIds: gameState.selectedUnits.map(u => u.id),
                targetId: enemyTarget.id
            });
            showNotification(order);
            return;
        }
        gameState.selectedUnits.forEach(unit => assignAttackTarget(unit, enemyTarget));
        showNotification(order);
        return;
    }
    // One's own shrine: priests kneel before it.
    const shrine = getBuildingsForPlayer(getLocalPlayerId()).find(building => Faith.isShrine(building) && (picked === building || pointOnBuildingGround(x, y, building)));
    if (shrine && gameState.selectedUnits.some(Faith.isPriest)) {
        const sent = Faith.orderPrayer(shrine, gameState.selectedUnits);
        if (sent && typeof SFX !== 'undefined') SFX.unitCommanded();
        showNotification(sent ? 'To prayer.' : `Only ${FAITH.crew} priests can pray at one shrine.`);
        return;
    }
    // One's own field: villagers work it, everyone else just walks there.
    const field = Farms.at(x, y), hands = gameState.selectedUnits.filter(unit => unit.type === 'villager');
    if (field && isLocalPlayerEntity(field) && hands.length) {
        const added = Farms.order(field, hands);
        if (added && typeof SFX !== 'undefined') SFX.speak('food');
        showNotification(added ? 'To the field!' : 'This field has all the workers it can use.');
        return;
    }
    const resource = picked?.type === 'resource' ? picked : gameState.worldObjects.find(obj =>
        obj.type === 'resource' && obj.amount > 0 &&
        x >= obj.x && x <= obj.x + obj.width &&
        y >= obj.y && y <= obj.y + obj.height
    );
    if (resource) {
        if (typeof SFX !== 'undefined') SFX.speak(resource.resourceType);
        if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
            Multiplayer.sendCommand({
                action: 'GATHER',
                unitIds: gameState.selectedUnits.map(u => u.id),
                resourceId: resource.id
            });
            showNotification('Gather command issued!');
            return;
        }
        const offsets = computeFormationOffsets(gameState.selectedUnits.length, formationSpacing(gameState.selectedUnits));
        gameState.selectedUnits.forEach((unit, idx) => {
            if (unit.type === 'villager') {
                unit.state = 'gathering';
                unit.targetResource = resource;
                unit.gatherType = resource.resourceType;
                unit.gatherStartTime = null;
                unit.gatheredAmount = 0;
                unit.gatherPath = null;
                unit.gatherPathTimer = 0;
                unit.gatherPathFailed = false;
                unit.gatherPathFailCount = 0;
                unit.gatherPathRetryDelay = 0;
                const off = offsets[idx] || { dx: 0, dy: 0 };
                unit.gatherOffset = { dx: off.dx, dy: off.dy };
                unit.workSpotOf = unit.closedResources = null;
            } else {
                const off = offsets[idx] || { dx: 0, dy: 0 };
                const clamped = clampTargetToAllowed(unit, resource.x + resource.width / 2 + off.dx, resource.y + resource.height / 2 + off.dy);
                setUnitDestination(unit, clamped.x, clamped.y);
                unit.target = null;
            }
        });
        if (gameState.selectedUnits.some(u => u.type === 'villager')) {
            showNotification('Gather command issued!');
        } else {
            showNotification('Move command issued!');
        }
        return;
    }
    // Check for selected transport ships for disembarking
    const transports = gameState.selectedUnits.filter(isTransport);
    if (transports.length === 1) {
        const transport = transports[0];

        // If right-clicking near the transport and it has cargo, embark other selected units
        if (getDistance({ x, y }, transport) < 50) {
            const landUnits = gameState.selectedUnits.filter(u => u !== transport && canEmbark(u));
            if (landUnits.length > 0) {
                embarkUnitsNearTransport(landUnits, transport);
                return;
            }
        }

        // If right-clicking on land/shore and transport has cargo, disembark
        if (!isPointInWater(x, y) || isPointOnBridge(x, y)) {
            if (transport.cargo && transport.cargo.length > 0) {
                if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
                    Multiplayer.sendCommand({
                        action: 'DISEMBARK',
                        transportId: transport.id,
                        targetX: x,
                        targetY: y
                    });
                    return;
                }
                // Use pathfinding to move transport toward shore (clamped to water for vessels)
                const clamped = clampTargetToAllowed(transport, x, y);
                setUnitDestination(transport, clamped.x, clamped.y);
                // Mark for disembark when close to shore - checked in updateUnit via flag
                transport._pendingDisembark = true;
                return;
            }
        }
    }
    // Water near a bank: a group of villagers fishes there. With others among them, all just go.
    if (!picked && hands.length && hands.length === gameState.selectedUnits.length && Fishing.isShore(x, y)) {
        const placed = Fishing.order(hands, x, y);
        if (placed) {
            if (typeof SFX !== 'undefined') SFX.speak('food');
            showNotification(placed < hands.length ? `There is room for only ${placed} to fish here.` : 'To the water, to fish!');
            return;
        }
    }
    marchTo(x, y);
}

function marchTo(x, y) {
    if (typeof SFX !== 'undefined') SFX.speak('move');
    // Multiplayer client: send MOVE command to host
    if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
        Multiplayer.sendCommand({
            action: 'MOVE',
            unitIds: gameState.selectedUnits.map(u => u.id),
            targetX: x,
            targetY: y
        });
        return;
    }
    const offsets = computeFormationOffsets(gameState.selectedUnits.length, formationSpacing(gameState.selectedUnits));
    gameState.selectedUnits.forEach((unit, idx) => {
        unit.state = 'moving';
        const off = offsets[idx] || { dx: 0, dy: 0 };
        let clamped = clampTargetToAllowed(unit, x + off.dx, y + off.dy);
        // No special shoreline band logic; clampTargetToAllowed already enforces land/water and bridges
        const free = getAvailablePosition(clamped.x, clamped.y, 15);

        // The route's own end stays the target. It is the clicked spot when that can be
        // reached, and the nearest ground to it when it cannot.
        setUnitDestination(unit, free.x, free.y);
        unit.target = null;
    });
}
