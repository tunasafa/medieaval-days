// UI Functions

// Carved icons of the technologies, by upgrade. Files are in assets/ui.
const UPGRADE_ICONS = {
    iron_weapons: 'sword', watered_steel: 'sword', fletching: 'arrow', ballistics: 'arrow', tower_ammunition: 'tower', masonry: 'stone',
    climbing_irons: 'rope', chemistry: 'flask', copper_kettle: 'flask', pull_cart: 'wheel', beast_cart: 'cart', beast_plough: 'plough', deep_plough: 'plough2', gravel_ways: 'gravelway', paved_ways: 'pavedway',
    timber_scaffold: 'scaffold', site_hoist: 'hoist', cast_nets: 'castnet', ring_nets: 'ringnet', stirrups: 'horn', war_drums: 'horn', bell_rope: 'horn', coded_bells: 'horn',
    survey_chain: 'compass', triangulation: 'compass', timber_grading: 'wood', quarry_sledge: 'stone', log_tongs: 'wood', panniers: 'food',
    letters_of_credit: 'scroll', relay_schedules: 'scroll', folding_cot: 'herbs', field_medicine: 'herbs', lamellar_plates: 'shield',
    treadwheel_crane: 'lift', basket_ropeway: 'lift', cliff_gallery: 'lift', night_gondola: 'lift', log_incline: 'lift'
};
const upgradeIcon = id => `<i class="goods ${UPGRADE_ICONS[id] || 'hammer'}"></i>`;

let __lastHudUpdateAt = -Infinity;
let __lastQueueUiUpdateAt = -Infinity;
const HUD_UPDATE_MS = 180;
const QUEUE_UI_UPDATE_MS = 100;

function displayName(type) {
    if (typeof formatEntityName === 'function') return formatEntityName(type);
    return String(type || '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, char => char.toUpperCase());
}

// Cards show the real model of the local civilization once the 3D view is running.
const modelPortraits = new WeakMap();
function getModelPortraitSrc(kind, type) {
    const canvas = typeof Battlefield3D !== 'undefined' && Battlefield3D.portrait(kind, type, getLocalPlayerId());
    if (!canvas) return '';
    if (!modelPortraits.has(canvas)) modelPortraits.set(canvas, canvas.toDataURL());
    return modelPortraits.get(canvas);
}

globalThis.addEventListener?.('battlefield-ready', () => {
    drawUIIcons();
    updateUI(true);
});

function getUnitPortraitSrc(unitType) {
    return getModelPortraitSrc('unit', unitType);
}

function formatNumber(value, digits = 1) {
    if (!Number.isFinite(value)) return '0';
    return Number.isInteger(value) ? String(value) : value.toFixed(digits);
}

function setResourceCounter(resource, value) {
    const el = document.getElementById(`${resource}-count`);
    if (!el) return;
    const next = Math.floor(value);
    const prev = gameState.ui.resourceValues[resource];
    if (prev === next) return;
    el.textContent = next < 100000 ? next : `${Math.floor(next / 1000)}k`;
    if (prev !== undefined && next > prev) {
        el.classList.remove('bounce-text');
        void el.offsetWidth;
        el.classList.add('bounce-text');
    }
    gameState.ui.resourceValues[resource] = next;
}

function setTextIfChanged(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    const text = String(value);
    if (Language.textOf(el) !== text) el.textContent = text;
}

function updateUI(force = false) {
    const now = performance.now();
    if (!force && now - __lastHudUpdateAt < HUD_UPDATE_MS) return;
    __lastHudUpdateAt = now;
    const owner = getLocalPlayerId();
    const resources = getResourcesForPlayer(owner);
    const population = getPopulationForPlayer(owner);
    setResourceCounter('food', resources.food);
    setResourceCounter('wood', resources.wood);
    setResourceCounter('stone', resources.stone);
    setResourceCounter('gold', resources.gold);
    setTextIfChanged('population', `${population.current}/${population.max}`);
    document.getElementById('population')?.parentElement?.classList.toggle('short', population.current >= population.max);
    document.querySelectorAll('[data-good]').forEach(price =>
        price.classList.toggle('short', resources[price.dataset.good] < Number(price.dataset.amount)));
    Faith.refreshCounter();
    Storms.watch();
    Droughts.watch();
    Witch.watch();
    Villages.watch();
    Goals.watch();
    updateAgeProgress(resources);
    updateSelectionHealth();
    updateRealmSummary();
}

function updateTrainingQueueUI(force = false) {
    const now = performance.now();
    if (!force && now - __lastQueueUiUpdateAt < QUEUE_UI_UPDATE_MS) return;
    __lastQueueUiUpdateAt = now;
    const b = gameState.selectedBuilding;
    if (!b) return;
    const list = document.querySelector('#building-unit-list');
    if (!list) return;
    if (b.type === 'defenseTower' && !b.underConstruction) {
        const crew = b.crew?.length ?? b.garrisonCount ?? 0;
        setTextIfChanged('tower-crew-count', `${crew}/${GAME_CONFIG.buildings.defenseTower.capacity}`);
        const unload = document.getElementById('btn-unload-tower');
        if (unload) unload.disabled = crew === 0;
    }
    if (b.type === 'farm' && !b.underConstruction) Farms.refreshPanel(b, list);
    if (b.type === 'shrine' && !b.underConstruction) Faith.refreshPanel(list);
    if (b.underConstruction) {
        const pct = typeof getConstructionProgressPct === 'function' ? getConstructionProgressPct(b) : 0;
        const workers = typeof getConstructionWorkers === 'function' ? getConstructionWorkers(b).length : 0;
        const fill = list.querySelector('.construction-progress .progress-fill');
        const pctEl = list.querySelector('.construction-pct');
        const workerEl = list.querySelector('.construction-workers');
        if (fill) fill.style.width = `${pct}%`;
        if (pctEl) pctEl.textContent = `${Math.floor(pct)}%`;
        if (workerEl) workerEl.textContent = `${workers}/${GAME_CONFIG.construction?.maxWorkers || 4}`;
        updateSelectionInfo();
        return;
    }
    const current = (b.trainingQueue || [])[0] || null;
    list.querySelectorAll('.unit').forEach(unitEl => {
        const type = unitEl.dataset.type;
        const progressFill = unitEl.querySelector('.progress-bar .progress-fill');
        const pill = unitEl.querySelector('.queue-pill');
        const items = (b.trainingQueue || []).filter(t => t.type === type);
        const queuedCount = items.length;
        if (pill) {
            pill.style.display = queuedCount > 0 ? 'inline-flex' : 'none';
            if (queuedCount > 0) pill.textContent = queuedCount;
        }
        if (progressFill) {
            if (current && current.type === type) {
                const pct = 1 - (current.timeRemaining / current.totalTime);
                progressFill.style.width = `${Math.max(0, Math.min(100, pct * 100))}%`;
            } else {
                progressFill.style.width = '0%';
            }
        }
    });
    updateTrainingLine(b);
    updateResearchQueueUI();
}

// Orders stand as tall cards in one row when there is room for that, and in two rows otherwise.
function layOutOrders(list = document.querySelector('.building-list')) {
    const count = list.querySelectorAll('.command-tile:not([hidden])').length;
    const room = list.closest('.command-well').clientWidth - 32 - (list.querySelector('.training') ? 140 : 0);
    const cards = count <= 6 || room / count >= 92;
    list.classList.toggle('cards', cards);
    list.style.setProperty('--columns', cards ? count : Math.ceil(count / 2));
}

function renderTrainingQueue(building, list) {
    const panel = document.createElement('div');
    panel.className = 'training';
    panel.innerHTML = '<p class="training-note"></p><div class="training-line"></div>';
    list.append(panel);
    updateTrainingLine(building);
}

// Everyone in line, in order. A click takes one out and returns the price.
function updateTrainingLine(building) {
    const panel = document.querySelector('#building-unit-list .training');
    if (!panel) return;
    const queue = building.trainingQueue || [], population = getPopulationForPlayer(building.player);
    const note = !queue.length ? 'Nobody in training. Right-click the ground to choose where new units gather.' :
        population.current >= population.max ? 'Waiting for room. Build more houses.' : 'In training. Click to cancel.';
    const label = panel.firstElementChild, line = panel.lastElementChild, key = queue.map(item => item.type).join();
    if (Language.textOf(label) !== note) label.textContent = note;
    if (line.dataset.shown !== key) {
        line.dataset.shown = key;
        line.replaceChildren(...queue.map((item, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'training-unit';
            button.title = button.ariaLabel = `Cancel ${unitName(item.type)}`;
            button.innerHTML = `<img src="${getUnitPortraitSrc(item.type)}" alt="">${index ? '' : '<span class="progress-bar"><span class="progress-fill"></span></span>'}`;
            button.addEventListener('click', () => cancelTrainingAt(building, index, item.type));
            return button;
        }));
    }
    const fill = line.querySelector('.progress-fill');
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, (1 - queue[0].timeRemaining / queue[0].totalTime) * 100))}%`;
}

function tooltipHTML({ name, note = '', cost = null, stats = [] }) {
    const rows = stats.filter(row => row && row[1] !== undefined && row[1] !== '');
    return `<strong>${name}</strong>${cost ? costMarkup(cost) : ''}${note ? `<p>${note}</p>` : ''}
        ${rows.length ? `<dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>` : ''}`;
}

// Every people has its own names, so the card says in plain words what a thing is for.
const UNIT_ROLES = {
    villager: 'Worker. Gathers goods and puts up buildings.',
    militia: 'Foot soldier. Cheap and quick to train.',
    warrior: 'Foot soldier. Sturdier in close combat.',
    axeman: 'Foot soldier. Hits hard up close.',
    archer: 'Bow soldier. Shoots from a distance.',
    crossbowman: 'Crossbow soldier. Strong shots from a distance.',
    ballista: 'Engine that shoots heavy bolts from far away.',
    fishingBoat: 'Fishing boat. Brings food from the water.',
    transportSmall: 'Small ferry for troops.',
    transportLarge: 'Large ferry for troops.',
    warship: 'Warship. Fights ships and shells the shore.'
};
const BUILDING_ROLES = {
    barracks: 'Trains foot soldiers.', archeryRange: 'Trains bow and crossbow soldiers.', stable: 'Trains riders.',
    craftery: 'Builds engines of war.', blacksmith: 'Smithy. Improves weapons and tools.', university: 'Place of learning. Researches inventions.',
    navy: 'Shipyard. Must stand by the water.', defenseTower: 'Tower that shoots at enemies. Archers can man it.'
};

// The build menu carries the names of the people being played.
let __buildNamesFor = '';
function syncBuildNames() {
    const people = gameState.ui.hasStarted ? getCivilizationId() : '';
    if (!people || people === __buildNamesFor) return;
    __buildNamesFor = people;
    document.querySelectorAll('.building.command-tile[data-type]').forEach(tile => {
        if (CIVILIZATIONS[people].buildings[tile.dataset.type]) tile.querySelector('.command-name').textContent = buildingName(tile.dataset.type);
    });
}

function getUnitTooltipHTML(unitType) {
    const base = GAME_CONFIG.units[unitType] || {};
    const cfg = typeof getEffectiveUnitConfig === 'function'
        ? getEffectiveUnitConfig({ type: unitType, player: getLocalPlayerId() })
        : base;
    const notes = [cfg.note || UNIT_ROLES[unitType]];
    if (unitType === 'villager') notes.push('Right-click an animal to hunt it, or a carcass to cut it up.');
    if (unitType === 'warship' && cfg.deckArchers) notes.push('Archers on deck shoot at enemies close by.');
    if (unitType === 'warship') notes.push('Shift + right-click to bombard a point.');
    return tooltipHTML({
        name: unitName(unitType), cost: base.cost || {}, note: notes.filter(Boolean).join(' '), stats: [
            ['Health', cfg.maxHealth || cfg.health || 0],
            cfg.armor && ['Armour', cfg.armor],
            ['Attack', formatNumber(cfg.attack || 0)],
            ['Range', formatNumber(cfg.attackRange || 0, 0)],
            ['Speed', formatNumber(cfg.speed || 0, 2)],
            unitType === 'villager' && ['Carries', getUnitCarryCapacity({ type: unitType, player: getLocalPlayerId() })],
            base.capacity && ['Room for', base.capacity],
            ['Training', `${typeof formatProductionSeconds === 'function' ? formatProductionSeconds(base.buildTime || 0, 'unit') : base.buildTime || 0} s`]
        ]
    });
}

function getBuildingTooltipHTML(buildingType) {
    const cfg = getBuildingConfig(buildingType) || {};
    const maxHealth = typeof getEffectiveBuildingMaxHealth === 'function'
        ? getEffectiveBuildingMaxHealth(buildingType, getLocalPlayerId())
        : cfg.maxHealth;
    return tooltipHTML({
        name: buildingName(buildingType), cost: cfg.cost || {},
        note: buildingType === 'house' ? `Room for ${cfg.population} more people. Workers also bring food, wood, stone and gold here, so build houses close to the work.` :
            buildingType === 'farm' ? `Up to ${FARM.crew} workers sow it, tend it and bring in ${FARM.harvest} food each harvest, again and again. It follows gentle slopes, and grows faster near water. Keep enemies off the crop.` :
            buildingType === 'shrine' ? `Home of ${FAITHS[getCivilizationId()].name}. ${FAITHS[getCivilizationId()].creed} Trains priests and gathers Faith, which pays for blessings.` :
            buildingType === 'lift' ? `${GAME_UPGRADES[Lifts.kindOf(getLocalPlayerId()).id].desc} Workers must first reach both ends on foot.` :
            buildingType === 'cityWall' ? 'The price is for each section. Drag to lay a wall, then add gates.' : BUILDING_ROLES[buildingType] || '',
        stats: [
            ['Health', maxHealth || 0],
            cfg.buildTime && ['Building', `${cfg.buildTime} s with 1 worker`],
            cfg.buildTime && ['Workers', `${GAME_CONFIG.construction?.minWorkers || 1} to ${GAME_CONFIG.construction?.maxWorkers || 4}`]
        ]
    });
}

function getBuildingHealthText(building) {
    const maxHealth = building.maxHealth || (
        typeof getEffectiveBuildingMaxHealth === 'function'
            ? getEffectiveBuildingMaxHealth(building)
            : getBuildingConfig(building.type).maxHealth
    );
    return `${Math.ceil(building.health)}/${maxHealth}`;
}

function selectionMaxHealth(entity) {
    if (!entity.width) return getEffectiveUnitConfig(entity).maxHealth;
    return entity.maxHealth || (typeof getEffectiveBuildingMaxHealth === 'function'
        ? getEffectiveBuildingMaxHealth(entity) : getBuildingConfig(entity.type).maxHealth);
}

function selectionCard(entity, name, portrait, stats) {
    return `
        ${portrait ? `<div class="niche"><img src="${portrait}" alt=""></div>` : ''}
        <div class="selection-text">
            <strong class="selection-name">${name}</strong>
            <span class="faction">${getFactionName(entity)}</span>
            <div class="health"><i></i><span id="selected-health"></span></div>
            <dl>${stats.filter(Boolean).map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
        </div>`;
}

// ---- With nobody selected the panel shows who does what. A click selects them.
const REALM_JOBS = [['food', 'food', 'Gathering food'], ['wood', 'wood', 'Cutting wood'], ['stone', 'stone', 'Cutting stone'], ['gold', 'gold', 'Mining gold'], ['building', 'hammer', 'Building'], ['army', 'sword', 'Army']];

function jobOf(unit) {
    if (!isUnitOnBattlefield(unit)) return null;
    if (unit.type !== 'villager') return GAME_CONFIG.units[unit.type]?.attack > 0 ? 'army' : null;
    if (unit.state === 'idle') return 'idle';
    if (unit.buildTargetId || unit.state === 'building') return 'building';
    return unit.gatherType || unit.targetResource?.resourceType || (unit.target?.player === 'wild' ? 'food' : null);
}

function realmSummary() {
    return `<div class="selection-text realm-summary">
        <strong class="selection-name">${getFactionName({ player: getLocalPlayerId() })}</strong>
        <div class="jobs">${REALM_JOBS.map(([job, icon, label]) => `<button type="button" data-job="${job}" title="${label}"><i class="goods ${icon}"></i><span>0</span></button>`).join('')}</div>
        <p>Drag over your people to give orders.</p>
    </div>`;
}

function updateRealmSummary() {
    const jobs = document.querySelector('.jobs');
    if (!jobs) return;
    const name = jobs.previousElementSibling, realm = getFactionName({ player: getLocalPlayerId() });
    if (Language.textOf(name) !== realm) name.textContent = realm;
    const counts = {};
    for (const unit of getUnitsForPlayer(getLocalPlayerId())) { const job = jobOf(unit); counts[job] = (counts[job] || 0) + 1; }
    for (const button of jobs.children) {
        const count = counts[button.dataset.job] || 0, label = button.lastElementChild;
        if (label.textContent !== String(count)) label.textContent = count;
        button.disabled = !count;
    }
}

function selectUnits(units) {
    gameState.selectedUnits.forEach(unit => unit.isSelected = false);
    getAllBuildings().forEach(building => building.isSelected = false);
    gameState.selectedBuilding = null;
    gameState.selectedUnits = units;
    units.forEach(unit => unit.isSelected = true);
    document.getElementById('building-actions').style.display = 'none';
    document.getElementById('general-units').style.display = 'block';
    updateSelectionInfo();
    if (typeof SFX !== 'undefined' && units.length) SFX.unitSelected();
}

// ---- Soldiers and ships cannot build, so their orders take the place of the building cards.
const armyNow = () => getUnitsForPlayer(getLocalPlayerId()).filter(unit => jobOf(unit) === 'army');
function updateArmyOrders() {
    const box = document.getElementById('army-orders'), units = gameState.selectedUnits;
    if (!box) return;
    const troops = units.length > 0 && !units.some(unit => unit.type === 'villager') && units.every(isLocalPlayerEntity);
    document.querySelector('.building-list').hidden = troops;
    box.hidden = !troops;
    if (!troops) return;
    const types = [...new Set(units.map(unit => unit.type))], key = types.join();
    if (box.dataset.shown === key) return;
    box.dataset.shown = key;
    const palace = () => getBuildingsForPlayer(getLocalPlayerId()).find(building => building.type === 'town-center');
    const sameKind = () => getUnitsForPlayer(getLocalPlayerId()).filter(unit => isUnitOnBattlefield(unit) && types.includes(unit.type));
    const orders = [
        ['Halt', 'Drop the order and stand', '<i class="goods shield"></i>', 'The selected units drop what they are doing and stand where they are.', () => {
            if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'STOP', unitIds: gameState.selectedUnits.map(unit => unit.id) });
            else haltUnits(gameState.selectedUnits);
        }],
        palace() && !types.every(type => GAME_CONFIG.units[type]?.vessel) && ['Fall back', 'March to the palace', `<img src="${getModelPortraitSrc('building', 'town-center')}" alt="">`, 'The selected units march back to the front of your palace.', () => {
            const home = palace();
            if (home) marchTo(home.x + home.width / 2, home.y + home.height + 140);
        }],
        [types.length > 1 ? 'All of these' : `Every ${unitName(types[0])}`, 'Select across the map', `<img src="${getUnitPortraitSrc(types[0])}" alt="">`, 'Selects all your units of the same kind, wherever they are.', () => selectUnits(sameKind())],
        ['Whole army', 'Select every fighter', '<i class="goods horn"></i>', 'Selects every soldier, siege engine and warship you have.', () => selectUnits(armyNow())]
    ].filter(Boolean);
    box.replaceChildren(...orders.map(([name, line, picture, note, act]) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'command-tile order';
        tile.innerHTML = `<span class="tile-scene">${picture}</span><span class="command-name">${name}</span><span class="command-cost">${line}</span>`;
        tile.querySelectorAll('img').forEach(image => { image.onerror = () => { image.style.display = 'none'; }; });
        tile.addEventListener('click', act);
        attachGameTooltip(tile, () => tooltipHTML({ name, note }));
        return tile;
    }));
    layOutOrders(box);
}

// The bars follow the fight without rebuilding the cards.
function updateSelectionHealth() {
    document.querySelectorAll('.selection-unit-card').forEach(card => {
        const units = gameState.selectedUnits.filter(unit => unit.type === card.dataset.type);
        const share = units.reduce((sum, unit) => sum + Math.max(0, unit.health) / selectionMaxHealth(unit), 0) / (units.length || 1);
        const bar = card.querySelector('.progress-fill');
        bar.style.width = `${Math.round(share * 100)}%`;
        bar.classList.toggle('hurt', share < 0.5);
    });
    const label = document.getElementById('selected-health');
    const entity = gameState.selectedBuilding || gameState.selectedUnits[0];
    if (!label || !entity) return;
    const max = selectionMaxHealth(entity), share = Math.max(0, Math.min(1, entity.health / max)), text = `${Math.max(0, Math.ceil(entity.health))}/${max}`;
    if (label.textContent === text) return;
    label.textContent = text;
    const bar = label.previousElementSibling;
    bar.style.width = `${share * 100}%`;
    bar.className = share > 0.58 ? '' : share > 0.28 ? 'hurt' : 'dying';
}

function updateSelectionInfo() {
    const info = document.getElementById('selection-info');

    if (gameState.selectedBuilding) {
        const building = gameState.selectedBuilding;
        const research = typeof getActiveResearchForBuilding === 'function' ? getActiveResearchForBuilding(building) : null;
        info.innerHTML = selectionCard(building, buildingName(building.type, building.player), getModelPortraitSrc('building', building.type), [
            building.underConstruction && ['Built', `${Math.floor(getConstructionProgressPct(building))}%`],
            building.underConstruction && ['Workers', `${getConstructionWorkers(building).length} of ${GAME_CONFIG.construction?.maxWorkers || 4}`],
            research && GAME_UPGRADES[research.id] && ['Research', `${GAME_UPGRADES[research.id].name}, ${Math.floor(getResearchProgressPct(research))}%`]
        ]);
    } else if (gameState.selectedUnits.length === 0) {
        if (!info.querySelector('.realm-summary')) {
            info.innerHTML = realmSummary();
            info.querySelectorAll('[data-job]').forEach(button => button.addEventListener('click', () =>
                selectUnits(getUnitsForPlayer(getLocalPlayerId()).filter(unit => jobOf(unit) === button.dataset.job))));
        }
        updateRealmSummary();
    } else if (gameState.selectedUnits.length === 1) {
        const unit = gameState.selectedUnits[0];
        const cfg = typeof getEffectiveUnitConfig === 'function'
            ? getEffectiveUnitConfig(unit)
            : GAME_CONFIG.units[unit.type];
        const cargo = unit.cargo?.length || 0;
        info.innerHTML = selectionCard(unit, unitName(unit.type, unit.player), getUnitPortraitSrc(unit.type), [
            ['Attack', formatNumber(cfg.attack || 0)],
            ['Range', formatNumber(cfg.attackRange || 0, 0)],
            cfg.armor ? ['Armour', cfg.armor] : ['Speed', formatNumber(cfg.speed || 0, 2)],
            isTransport(unit) && ['Cargo', `${cargo}/${cfg.capacity || 0}`]
        ]);
        if (isTransport(unit) && cargo) {
            const button = document.createElement('button');
            button.className = 'plank';
            button.textContent = `Land ${cargo} ${cargo === 1 ? 'unit' : 'units'}`;
            button.onclick = () => {
                if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
                    Multiplayer.sendCommand({ action: 'DISEMBARK', transportId: unit.id, targetX: unit.x, targetY: unit.y });
                } else {
                    disembarkCargoNearShore(unit);
                }
            };
            info.querySelector('.selection-text').append(button);
        }
    } else {
        const groups = new Map();
        gameState.selectedUnits.forEach(unit => {
            const list = groups.get(unit.type) || [];
            list.push(unit);
            groups.set(unit.type, list);
        });
        info.innerHTML = `<div class="selection-text"><strong class="selection-name">${gameState.selectedUnits.length} units</strong><div class="selection-unit-grid"></div></div>`;
        const grid = info.querySelector('.selection-unit-grid');
        groups.forEach((units, type) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'selection-unit-card';
            card.setAttribute('aria-label', `Select only the ${units.length} ${unitName(type)}`);
            card.dataset.type = type;
            card.innerHTML = `<img src="${getUnitPortraitSrc(type)}" alt=""><span class="count">${units.length}</span><span class="progress-bar"><span class="progress-fill"></span></span>`;
            card.addEventListener('click', () => subSelectUnitsByType(type));
            attachGameTooltip(card, () => getUnitTooltipHTML(type));
            grid.appendChild(card);
        });
    }
    info.querySelectorAll('img').forEach(image => { image.onerror = () => { image.style.display = 'none'; }; });
    updateSelectionHealth();
    updateArmyOrders();
}

globalThis.addEventListener?.('resize', () => document.querySelectorAll('.command-grid').forEach(list => { if (list.children.length) layOutOrders(list); }));

function subSelectUnitsByType(type) {
    const nextSelection = gameState.selectedUnits.filter(unit => unit.type === type);
    if (nextSelection.length) selectUnits(nextSelection);
}

function renderResearchActions(building, container) {
    if (!building || !container || typeof getUpgradesForBuilding !== 'function') return;
    const upgrades = getUpgradesForBuilding(building.type).filter(([id]) => Crafts.offered(id, building.player));
    if (upgrades.length === 0) return;

    upgrades.forEach(([upgradeId, upgrade]) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.dataset.upgradeId = upgradeId;
        card.innerHTML = `
            <span class="tile-scene">${upgradeIcon(upgradeId)}</span>
            <span class="command-name">${upgrade.name}</span>
            <span class="command-cost"></span>
            <span class="progress-bar"><span class="progress-fill research-fill"></span></span>
        `;
        card.addEventListener('click', () => { if (card.getAttribute('aria-disabled') === 'false') startResearchUpgrade(upgradeId, building); });
        attachGameTooltip(card, () => getUpgradeTooltipHTML(upgradeId, building));
        container.appendChild(card);
        paintResearchCard(card, building);
    });
}

// Short words for the tile; the tooltip has the whole reason.
function paintResearchCard(card, building) {
    const upgradeId = card.dataset.upgradeId, owner = building.player || getLocalPlayerId();
    const status = getUpgradeStatus(upgradeId, building);
    const active = status.active || getActiveResearchForUpgrade(upgradeId, owner);
    const pct = active ? getResearchProgressPct(active) : 0;
    const open = status.state === 'available' || status.state === 'unaffordable';
    card.className = `research-card command-tile ${status.state}${open || active ? '' : ' disabled'}`;
    card.setAttribute('aria-disabled', String(!open));
    const key = active ? Math.floor(pct) : status.state;
    card.querySelector('.research-fill').style.width = `${pct}%`;
    if (card.dataset.shown === String(key)) return;
    card.dataset.shown = key;
    card.querySelector('.command-cost').innerHTML = active ? `${Math.floor(pct)}%` :
        open ? costMarkup(GAME_UPGRADES[upgradeId].cost) : status.state === 'researched' ? 'Known' : status.label.replace('Requires ', '');
}

function updateResearchQueueUI() {
    const list = document.querySelector('#building-unit-list');
    const building = gameState.selectedBuilding;
    if (!list || !building || typeof getUpgradeStatus !== 'function') return;
    const cards = [...list.querySelectorAll('.research-card')];
    if (cards.some(card => !Crafts.offered(card.dataset.upgradeId, building.player))) { showBuildingActions(building); return; }      // its next step takes its place
    cards.forEach(card => paintResearchCard(card, building));
}

function getUpgradeTooltipHTML(upgradeId, building = null) {
    const upgrade = GAME_UPGRADES[upgradeId];
    if (!upgrade) return '';
    const owner = building?.player || getLocalPlayerId();
    const status = getUpgradeStatus(upgradeId, building);
    return tooltipHTML({
        name: upgrade.name, cost: upgrade.cost, note: upgrade.desc, stats: [
            ['Time', `${typeof formatProductionSeconds === 'function' ? formatProductionSeconds(upgrade.time, 'research', owner) : upgrade.time} s`],
            ['At', buildingName(upgrade.researchedAt, owner)],
            ['Status', status.label]
        ]
    });
}

function renderTechTreeModal() {
    const root = document.getElementById('tech-tree-content');
    if (!root || typeof getUpgradeEntries !== 'function') return;
    const columns = [
        { key: 'banner', name: 'Banner Days' },
        { key: 'tower', name: 'Tower Days' }
    ];
    root.innerHTML = columns.map(column => `
        <section>
            <h3>${column.name}</h3>
            ${getUpgradeEntries().filter(([, upgrade]) => normalizeAge(upgrade.requiredAge) === column.key).map(([upgradeId, upgrade]) => {
                const status = getUpgradeStatus(upgradeId);
                const active = status.active || getActiveResearchForUpgrade(upgradeId, getLocalPlayerId());
                const seconds = typeof formatProductionSeconds === 'function' ? formatProductionSeconds(upgrade.time, 'research', getLocalPlayerId()) : upgrade.time;
                return `
                    <article class="tech ${status.state}">
                        ${upgradeIcon(upgradeId)}
                        <div>
                            <h4>${upgrade.name}</h4>
                            <p>${upgrade.desc}</p>
                            <p class="tech-price">${costMarkup(upgrade.cost)} <span>${seconds} s at the ${buildingName(upgrade.researchedAt)}</span></p>
                            ${status.state === 'available' ? '' : `<p class="tech-status">${status.label}</p>`}
                            ${upgrade.kind ? `<p class="tech-own">${upgrade.kind === 'tool' ? 'A tool only your kingdom has' : 'An invention only your kingdom has'}</p>` : ''}
                            ${active ? `<span class="progress-bar"><span class="progress-fill" style="width: ${getResearchProgressPct(active)}%;"></span></span>` : ''}
                        </div>
                    </article>`;
            }).join('')}
        </section>`).join('');
}

function setModalOpen(id, open) {
    const modal = document.getElementById(id);
    if (!modal) return false;
    modal.classList.toggle('open', open);
    modal.setAttribute('aria-hidden', open ? 'false' : 'true');
    gameState.ui.modalOpen = open ? id : (isMainMenuOpen() ? 'main-menu' : null);
    return true;
}

function toggleTechTreeModal(forceOpen = null) {
    renderTechTreeModal();
    const modal = document.getElementById('tech-tree-modal');
    const open = forceOpen === null ? !modal?.classList.contains('open') : forceOpen;
    setModalOpen('settings-modal', false);
    setModalOpen('mp-modal', false);
    return setModalOpen('tech-tree-modal', open);
}

function toggleSettingsModal(forceOpen = null) {
    const modal = document.getElementById('settings-modal');
    const open = forceOpen === null ? !modal?.classList.contains('open') : forceOpen;
    setModalOpen('tech-tree-modal', false);
    setModalOpen('mp-modal', false);
    if (open) window.dispatchEvent(new Event('settings-opened'));
    return setModalOpen('settings-modal', open);
}

function toggleMultiplayerModal(forceOpen = null) {
    const modal = document.getElementById('mp-modal');
    const open = forceOpen === null ? !modal?.classList.contains('open') : forceOpen;
    setModalOpen('tech-tree-modal', false);
    setModalOpen('settings-modal', false);
    const didToggle = setModalOpen('mp-modal', open);
    syncMultiplayerStartButton();
    return didToggle;
}

function getDefaultMultiplayerSignalUrl() {
    return GAME_CONFIG.multiplayer?.signalUrl || 'ws://localhost:9000';
}

function createMultiplayerRoomCode() {
    return `MD-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function normalizeMultiplayerRoomCode(value) {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
}

function getMultiplayerRoomCode(createIfMissing = false) {
    const input = document.getElementById('mp-room-input');
    if (!input) return '';
    let roomCode = normalizeMultiplayerRoomCode(input.value);
    if (!roomCode && createIfMissing) roomCode = createMultiplayerRoomCode();
    input.value = roomCode;
    syncMultiplayerRoomCode(roomCode);
    return roomCode;
}

function getMultiplayerSignalUrl() {
    const input = document.getElementById('mp-signal-input');
    if (!input) return getDefaultMultiplayerSignalUrl();
    const value = input.value.trim() || getDefaultMultiplayerSignalUrl();
    input.value = value;
    return value;
}

function isLanPage() {
    return !!document.querySelector('meta[name="medieval-days-mode"][content="lan"]');
}

// Hand off to the host's copy of the game so the LAN socket stays same-origin.
// Only accept local IPv4 addresses and the links generated by the LAN lobby.
function lanLobbyUrl(value) {
    const address = value.trim();
    const match = /^(https?:\/\/)?(localhost|\d{1,3}(?:\.\d{1,3}){3})(:\d+)?(?=[/?]|$)/i.exec(address);
    if (!match) return null;
    const [, scheme, host, port] = match;
    let url;
    try {
        url = new URL(scheme ? address : 'http://' + address);
    } catch {
        return null;
    }
    if (host.toLowerCase() !== url.hostname || url.port === '0' || url.hash ||
        !['/', '/index.html'].includes(url.pathname)) return null;
    const [a, b] = url.hostname.split('.').map(Number);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' ||
        a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
    if (!local) return null;
    if (!scheme && !port) url.port = '9000';
    const room = url.searchParams.get('room');
    if (room !== null && !/^[a-z0-9-]{1,24}$/i.test(room)) return null;
    url.pathname = '/';
    url.search = room ? '?room=' + room.toUpperCase() : '?lan=join';
    return url.href;
}

function openMultiplayerMenu(lan, joining = false) {
    const needsServer = lan && !isLanPage();
    document.getElementById('mp-title').textContent = lan ? 'LAN multiplayer' : 'Online multiplayer';
    document.getElementById('lan-connect').hidden = !needsServer;
    document.getElementById('mp-room-options').hidden = needsServer;
    if (needsServer) {
        document.getElementById('lan-address-error').textContent = '';
    } else {
        const signal = document.getElementById('mp-signal-input');
        if (!lan && !signal.value.trim()) signal.value = getDefaultMultiplayerSignalUrl();
        const code = getMultiplayerRoomCode(!joining);
        setMultiplayerStatus(joining && !code ? 'Enter the host’s room code and choose Join LAN.' : '');
        syncLanLobby();
    }
    toggleMultiplayerModal(true);
    document.getElementById('mp-close').focus();
    if (needsServer) watchForLocalLanServer();
}

function multiplayerOptions(roomId, mode) {
    if (!isLanPage()) return { signalUrl: getMultiplayerSignalUrl(), roomId, mode };
    return {
        lan: true, roomId, mode,
        civilization: document.getElementById('lan-civilization').value,
        preset: document.getElementById('lan-preset').value,
        computers: getSelectedEnemyCount(true) - 1,
        alliance: getMatchChoice('mp', 'alliance')
    };
}

function syncLanLobby() {
    if (!isLanPage()) return;
    const lobby = Multiplayer.lanLobby;
    const locked = !!lobby || gameState.ui.gameLoading || gameState.ui.hasStarted;
    // A host waiting alone may still change their civilization and the rules.
    const waiting = !!lobby && Multiplayer.isHost && !lobby.started && !lobby.civilizations?.player2;
    document.getElementById('lan-setup').hidden = (!!lobby && !waiting) || !!gameState.ui.gameLoading || !!gameState.ui.hasStarted;
    document.getElementById('lan-lobby').hidden = !lobby;
    document.getElementById('mp-room-input').readOnly = locked;
    document.getElementById('btn-mp-host').disabled = locked;
    document.getElementById('btn-mp-join').disabled = locked;
    document.getElementById('btn-lan-leave').hidden = !!lobby?.started || gameState.ui.gameLoading;
    // Once a guest is in, the kingdoms of the lineup they joined are the ones that play.
    document.getElementById('mp-enemy-count').disabled = document.getElementById('mp-alliance').disabled = locked && !waiting;
    const share = document.getElementById('lan-share');
    share.hidden = !lobby || !Multiplayer.isHost || lobby.started;
    if (!lobby) return;

    const { player, player2 } = lobby.civilizations;
    const host = player === LAN_RULES.randomChoice ? 'Random' : LAN_RULES.civilizations[player].name;
    const guest = LAN_RULES.civilizations[player2]?.name || 'Waiting for guest';
    const rules = lobby.preset === 'sandbox' ? 'sandbox' : 'standard';
    const hostLabel = Multiplayer.isHost ? `${host} (you)` : host;
    const guestLabel = Multiplayer.isHost ? guest : `${guest} (you)`;
    const { computers = 0, alliance } = lobby, others = computers ? `${computers} computer kingdom${computers > 1 ? 's' : ''}` : '';
    document.getElementById('lan-lineup').textContent = `${hostLabel} ${gameState.ui.hasStarted || !others || alliance === 'none' ? 'vs.' : 'and'} ${guestLabel}${others ? ` ${alliance === 'none' ? 'vs.' : 'against'} ${others}${alliance === 'versus' && computers > 1 ? ', united' : ''}` : ''}, ${rules} rules`;
    if (!share.hidden) {
        const invite = new URL('/', location.origin);
        if (['localhost', '127.0.0.1'].includes(invite.hostname) && lobby.addresses?.length) {
            invite.hostname = lobby.addresses[0];
        }
        invite.searchParams.set('room', Multiplayer.roomId);
        document.getElementById('lan-invite').value = invite.href;
    }
}

function setupLanMenu() {
    document.getElementById('btn-menu-lan').addEventListener('click', () => openMultiplayerMenu(true));
    if (!isLanPage()) {
        document.getElementById('lan-download').hidden = location.protocol === 'file:';
        describeLanLauncher();
        const address = document.getElementById('lan-address');
        const error = document.getElementById('lan-address-error');
        address.addEventListener('input', () => { error.textContent = ''; });
        document.getElementById('lan-join-form').addEventListener('submit', event => {
            event.preventDefault();
            const url = lanLobbyUrl(address.value);
            if (url) return location.assign(url);
            error.textContent = 'Enter a LAN invite link or a local IP such as 192.168.1.25.';
            address.focus();
        });
        return;
    }

    // The local server only runs LAN rooms and never uses online signaling.
    document.getElementById('btn-menu-mp').hidden = true;
    document.getElementById('btn-mp-host').textContent = 'Host LAN';
    document.getElementById('btn-mp-join').textContent = 'Join LAN';
    document.getElementById('mp-advanced').hidden = true;
    document.getElementById('mp-enemy-count').value = '1';
    const selection = document.getElementById('lan-civilization');
    selection.add(new Option('Random', LAN_RULES.randomChoice));
    for (const [id, civilization] of Object.entries(LAN_RULES.civilizations)) {
        selection.add(new Option(civilization.name, id));
    }
    const invite = document.getElementById('lan-invite');
    invite.addEventListener('focus', () => invite.select());
    document.getElementById('btn-lan-leave').addEventListener('click', () => {
        Multiplayer.disconnect();
        syncLanLobby();
    });
    for (const id of ['lan-civilization', 'lan-preset', 'mp-enemy-count', 'mp-alliance']) {
        document.getElementById(id).addEventListener('change', () => {
            const { civilization, preset, computers, alliance } = multiplayerOptions();
            Multiplayer.updateLanSetup({ civilization, preset, computers, alliance });
        });
    }
    const query = new URLSearchParams(location.search);
    const roomCode = normalizeMultiplayerRoomCode(query.get('room'));
    const joining = !!roomCode || query.get('lan') === 'join';
    if (query.get('lan') === 'host' && !roomCode) {
        // Opened by the launcher: host a room at once. The host's choices stay open until a guest joins.
        history.replaceState(null, '', '/?lan=1');
        openMultiplayerMenu(true);
        const playable = typeof graphicsSupport !== 'function' || graphicsSupport().ok;
        if (playable) setTimeout(() => document.getElementById('btn-mp-host').click());
    } else if (joining || query.get('lan') === '1') {
        document.getElementById('mp-room-input').value = roomCode;
        openMultiplayerMenu(true, joining);
    } else {
        syncLanLobby();
    }
}

// The copy of the game on the web cannot start the LAN server: a page may not run programs. It
// names the launcher for this computer, and while the box is open it looks for a server already
// running here (the server answers /healthz to any page), to offer its lobby instead of the steps.
// Safari, and a browser whose user declined access to local devices, never see it: the steps stay.
function describeLanLauncher() {
    const platform = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
    const system = /win/.test(platform) ? 'windows' : /mac/.test(platform) ? 'mac' : /linux|x11|cros/.test(platform) ? 'linux' : null;
    const launcher = document.getElementById('lan-launcher'), note = document.getElementById('lan-first-run');
    const first = 'The first start may download Node.js (40 to 60 MB). Your browser then opens on a room ready to share.';
    if (system === 'windows') {
        launcher.textContent = 'Start LAN.cmd';
        note.textContent = `${first} If Windows warns about an unknown app, choose More info, then Run anyway.`;
    } else if (system === 'mac') {
        launcher.textContent = 'Start LAN.command';
        note.textContent = `${first} If macOS will not open it, go to System Settings, Privacy & Security, and choose Open Anyway.`;
    } else if (system === 'linux') {
        launcher.textContent = 'Start LAN.command';
        note.textContent = `${first} On Linux, run it from a terminal in that folder: sh "Start LAN.command".`;
    } else {
        launcher.textContent = 'Start LAN.cmd (Windows) or Start LAN.command (Mac)';
    }
}

let lanServerWatch = null;
function watchForLocalLanServer() {
    clearTimeout(lanServerWatch);
    const look = async () => {
        if (!document.getElementById('mp-modal')?.classList.contains('open') || document.getElementById('lan-connect').hidden) return;
        const running = await localLanServerRunning();
        document.getElementById('lan-running').hidden = !running;
        document.getElementById('lan-steps').hidden = running;
        document.querySelector('.lan-recheck').hidden = running;
        lanServerWatch = setTimeout(look, 4000);
    };
    look();
}

async function localLanServerRunning() {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 1500);
    try {
        const response = await fetch('http://localhost:9000/healthz', { cache: 'no-store', signal: controller.signal });
        const health = await response.json();
        return health?.service === 'medieval-days-signaling' && health.lan === true;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

function syncMultiplayerRoomCode(roomCode = null) {
    const code = normalizeMultiplayerRoomCode(roomCode ?? document.getElementById('mp-room-input')?.value);
    const roomCodeEl = document.getElementById('mp-room-code');
    const copyBtn = document.getElementById('btn-mp-copy-code');
    if (roomCodeEl) roomCodeEl.textContent = code || 'MEDIEVAL';
    if (copyBtn) copyBtn.disabled = !code;
}

async function copyMultiplayerRoomCode() {
    const roomCode = getMultiplayerRoomCode(true);
    if (!roomCode) {
        setMultiplayerStatus('Create a room code first.', 'error');
        return;
    }

    const copyBtn = document.getElementById('btn-mp-copy-code');
    try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(roomCode);
        if (copyBtn) copyBtn.textContent = 'Copied';
        setMultiplayerStatus(`Room ${roomCode} copied.`, 'success');
    } catch (error) {
        const input = document.getElementById('mp-room-input');
        if (input) {
            input.focus();
            input.select();
        }
        setMultiplayerStatus('Room code selected.', 'neutral');
    } finally {
        if (copyBtn) setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
    }
}

function setMultiplayerStatus(message, tone = 'neutral') {
    const statusEl = document.getElementById('mp-status');
    if (statusEl) {
        statusEl.textContent = message;
        const colors = {
            neutral: 'var(--dim)',
            success: 'var(--leaf)',
            error: 'var(--short)'
        };
        statusEl.style.color = colors[tone] || colors.neutral;
    }
    syncMultiplayerStartButton();
}

function syncMultiplayerStartButton() {
    const startBtn = document.getElementById('btn-mp-start-game');
    if (!startBtn) return;

    const multiplayerReady = typeof Multiplayer !== 'undefined' && (isLanPage()
        ? Multiplayer.canStartLanMatch() : Multiplayer.isHost && Multiplayer.connected);
    const locked = !multiplayerReady || !!gameState.ui.gameLoading || !!gameState.ui.hasStarted;
    startBtn.disabled = locked;

    if (gameState.ui.gameLoading) {
        startBtn.textContent = 'Starting...';
    } else if (gameState.ui.hasStarted) {
        startBtn.textContent = 'Game started';
    } else {
        startBtn.textContent = 'Start game';
    }
}

function closeOpenModal() {
    const hadOpen = !!document.querySelector('.modal-overlay.open');
    setModalOpen('tech-tree-modal', false);
    setModalOpen('settings-modal', false);
    setModalOpen('mp-modal', false);
    setModalOpen('solo-modal', false);
    setModalOpen('leave-modal', false);
    return hadOpen;
}

function isMainMenuOpen() {
    return !!document.getElementById('main-menu')?.classList.contains('open');
}

function syncMainMenuButtons() {
    const startBtn = document.getElementById('btn-menu-start');
    if (startBtn) {
        if (gameState.ui.gameLoading) {
            startBtn.lastElementChild.textContent = 'Shaping the land...';
            startBtn.disabled = true;
        } else {
            startBtn.lastElementChild.textContent = gameState.ui.hasStarted ? 'Resume' : 'Solo game';
            startBtn.disabled = false;
        }
    }
    if (gameState.ui.hasStarted) {
        // During a match: back to it, its own lobby, start over (alone only), settings, and out.
        const shown = { mp: gameState.matchMode === 'online', lan: gameState.matchMode === 'lan', restart: gameState.matchMode === 'singleplayer', quit: true };
        for (const [name, show] of Object.entries(shown)) document.getElementById(`btn-menu-${name}`).hidden = !show;
    }
    const menuBtn = document.getElementById('btn-main-menu');
    if (menuBtn) {
        menuBtn.title = isMainMenuOpen() ? 'Resume' : 'Menu';
    }
    const loading = !!gameState.ui.gameLoading;
    document.querySelectorAll('#solo-form input, #btn-solo-start').forEach(control => {
        control.disabled = loading;
    });
    const soloStart = document.getElementById('btn-solo-start');
    if (soloStart) soloStart.textContent = loading ? 'Shaping the land...' : 'Start game';
    syncMultiplayerStartButton();
}

function setupSoloMenu() {
    const civilizations = document.getElementById('solo-civilizations');
    for (const [id, civ] of Object.entries(LAN_RULES.civilizations)) {
        const option = document.createElement('label');
        option.innerHTML = `<input type="radio" name="solo-civilization" value="${id}" ${id === 'kingdom' ? 'checked' : ''}>
            <img src="assets/ui/civ-${id}.webp" alt="" loading="lazy"><span>${civ.name}</span>`;
        option.querySelector('input').addEventListener('change', updateSoloSetup);
        civilizations.append(option);
    }
    setupMapPicker();
    setupMatchChoices();
    document.querySelectorAll('input[name="enemy-count"]').forEach(input => {
        input.addEventListener('change', updateSoloSetup);
    });
    document.getElementById('btn-menu-start').addEventListener('click', () => {
        if (gameState.ui.hasStarted) return beginGameFromMenu();
        setModalOpen('solo-modal', true);
        document.querySelector('input[name="solo-civilization"]:checked').focus();
        paintMapPreviews();
    });
    const close = () => {
        setModalOpen('solo-modal', false);
        document.getElementById('btn-menu-start').focus();
    };
    document.getElementById('solo-close').addEventListener('click', close);
    document.getElementById('solo-modal').addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        close();
    });
    document.getElementById('solo-form').addEventListener('submit', event => {
        event.preventDefault();
        if (gameState.ui.gameLoading) return;
        // An open room would otherwise turn this into a multiplayer match.
        if (Multiplayer.isMultiplayer) Multiplayer.disconnect({ quiet: true });
        beginGameFromMenu();
    });
    updateSoloSetup();
}

function setupMapPicker() {
    const root = document.getElementById('solo-maps');
    const hosted = document.getElementById('mp-map');
    for (const [id, map] of Object.entries(GAME_CONFIG.maps)) {
        const option = document.createElement('label');
        option.className = 'map-option';
        // Pictures drawn ahead of time (scripts/bake-map-previews.js): shaping a map takes a moment.
        option.innerHTML = `<input type="radio" name="solo-map" value="${id}" ${id === GAME_CONFIG.defaultMap ? 'checked' : ''}>
            <img src="assets/ui/maps/${id}.webp" width="192" height="147" alt="" decoding="async"><span>${map.name}</span>`;
        option.querySelector('img').addEventListener('error', () => {
            option.dataset.missing = 'true';
            if (document.getElementById('solo-modal')?.classList.contains('open')) paintMapPreviews();
        }, { once: true });
        option.querySelector('input').addEventListener('change', updateSoloSetup);
        root.append(option);
        hosted.add(new Option(map.name, id));
    }
}

// Only for a map whose picture is missing: shape it here, one map per task so the menu stays responsive.
function paintMapPreviews() {
    const options = [...document.querySelectorAll('.map-option[data-missing]')].filter(option => !option.dataset.painted);
    const next = () => {
        const option = options.shift();
        if (!option || gameState.ui.hasStarted || gameState.ui.gameLoading) return;
        option.dataset.painted = 'true';
        option.querySelector('img').replaceWith(Terrain.preview(option.querySelector('input').value, 3, 192, 147));
        setTimeout(next, 20);
    };
    setTimeout(next, 60);
}

function getSelectedMap(online = false) {
    const selected = online ? document.getElementById('mp-map') : document.querySelector('input[name="solo-map"]:checked');
    return Object.hasOwn(GAME_CONFIG.maps, selected?.value) ? selected.value : GAME_CONFIG.defaultMap;
}

function buildSoloCivilizations(enemyCount) {
    const chosen = document.querySelector('input[name="solo-civilization"]:checked')?.value;
    const player = LAN_RULES.isCivilization(chosen) ? chosen : 'kingdom';
    const rivals = ['iron-host', 'emirate', 'night-court', 'warlike-clan', 'kingdom'].filter(id => id !== player);
    const lineup = { player };
    GAME_CONFIG.enemyFactions.slice(0, enemyCount).forEach((faction, i) => { lineup[faction.id] = rivals[i]; });
    return lineup;
}

function getSelectedEnemyCount(online = false) {
    const selected = online ? document.getElementById('mp-enemy-count') :
        document.querySelector('input[name="enemy-count"]:checked');
    const fallback = gameState.ui.selectedEnemyCount || GAME_CONFIG.world.enemyCount || 2;
    const value = Number.parseInt(selected?.value || String(fallback), 10);
    return Math.max(1, Math.min(4, Number.isFinite(value) ? value : 2));
}

// The choices every kind of match offers: plates in the solo menu, lists when hosting.
const MATCH_CHOICES = () => ({
    difficulty: [GAME_CONFIG.difficulties, GAME_CONFIG.defaultDifficulty],
    goal: [GAME_CONFIG.goals, GAME_CONFIG.defaultGoal],
    length: [Object.fromEntries(Object.entries(GAME_CONFIG.matchLengths).map(([id, name]) => [id, { name }])), 'normal'],
    alliance: [GAME_CONFIG.alliances, 'none']
});
function setupMatchChoices() {
    for (const [name, [table, usual]] of Object.entries(MATCH_CHOICES())) {
        const plates = document.getElementById(`solo-${name}`), list = document.getElementById(`mp-${name}`);
        for (const [id, { name: label }] of Object.entries(table)) {
            list.add(new Option(label, id, id === usual, id === usual));
            if (!plates) continue;
            const option = document.createElement('label');
            option.innerHTML = `<input type="radio" name="solo-${name}" value="${id}" ${id === usual ? 'checked' : ''}><span>${label}</span>`;
            option.querySelector('input').addEventListener('change', updateSoloSetup);
            plates.append(option);
        }
        list.addEventListener('change', updateHostSetup);
    }
    document.getElementById('mp-enemy-count').addEventListener('change', updateHostSetup);
    updateHostSetup();
}
function getMatchChoice(menu, name) {
    const [table, usual] = MATCH_CHOICES()[name];
    const selected = (menu === 'solo' ? document.querySelector(`input[name="solo-${name}"]:checked`) : document.getElementById(`mp-${name}`))?.value;
    return Object.hasOwn(table, selected) ? selected : usual;
}
function updateHostSetup() {
    const goal = getMatchChoice('mp', 'goal'), computers = getSelectedEnemyCount(true) > 1;
    document.getElementById('mp-computers').hidden = !computers;
    document.getElementById('mp-length-box').hidden = goal === 'palaces';
    document.getElementById('mp-rules-note').textContent = [computers && GAME_CONFIG.difficulties[getMatchChoice('mp', 'difficulty')].note,
        Goals.describe(goal, getMatchChoice('mp', 'length'))].filter(Boolean).join(' ');
}

function updateSoloSetup() {
    const count = getSelectedEnemyCount();
    const { player, ...rivals } = buildSoloCivilizations(count);
    document.getElementById('solo-rivals').textContent =
        `You will face ${Object.values(rivals).map(id => LAN_RULES.civilizations[id].name).join(', ')}. ${GAME_CONFIG.difficulties[getMatchChoice('solo', 'difficulty')].note} ${Goals.describe(getMatchChoice('solo', 'goal'), getMatchChoice('solo', 'length'))}`;
    document.getElementById('solo-length-box').hidden = getMatchChoice('solo', 'goal') === 'palaces';
    document.getElementById('solo-creed').textContent = CIVILIZATIONS[player].creed;
    const map = GAME_CONFIG.maps[getSelectedMap()];
    document.getElementById('solo-map-note').textContent = `${map.note} Game: ${map.wildlife.map(type => GAME_CONFIG.wildlife[type].plural.toLowerCase()).join(' and ')}.`;
}

async function beginGameFromMenu() {
    if (gameState.ui.hasStarted) {
        toggleMainMenu(false);
        toggleMultiplayerModal(false);
        return true;
    }
    if (gameState.ui.gameLoading) return false;
    const lanMatch = typeof Multiplayer !== 'undefined' && Multiplayer.isLan;
    if (lanMatch && !Multiplayer.isHost) return false;
    gameState.matchMode = lanMatch ? 'lan' :
        (typeof Multiplayer !== 'undefined' && Multiplayer.isMultiplayer ? 'online' : 'singleplayer');

    gameState.ui.gameLoading = true;
    const enemyCount = getSelectedEnemyCount(gameState.matchMode !== 'singleplayer');
    gameState.soloCivilizations = gameState.matchMode === 'singleplayer' ? buildSoloCivilizations(enemyCount) : null;
    const menu = gameState.matchMode === 'singleplayer' ? 'solo' : 'mp';
    gameState.difficulty = getMatchChoice(menu, 'difficulty');
    gameState.sides = menu === 'mp' ? alliedSides(getMatchChoice('mp', 'alliance'), enemyCount - 1) : null;
    Goals.choose(getMatchChoice(menu, 'goal'), getMatchChoice(menu, 'length'));
    gameState.selectedMap = getSelectedMap(gameState.matchMode !== 'singleplayer');
    gameState.ui.selectedEnemyCount = enemyCount;
    GAME_CONFIG.world.enemyCount = enemyCount;
    GAME_CONFIG.world.numPlayers = enemyCount + 1;
    syncMainMenuButtons();

    try {
        if (lanMatch) {
            const lobby = await Multiplayer.lockLanMatch();
            Multiplayer.applyLanLineup(lobby);
            const resources = lobby.preset === 'standard' ? GAME_CONFIG.startingResources : LAN_RULES.sandboxResources;
            gameState.resources = cloneResourcePool(resources);
            gameState.p2Resources = cloneResourcePool(resources);
        }
        const initResult = initGame();
        if (initResult && typeof initResult.then === 'function') {
            await initResult;
        }
        toggleMainMenu(false);
        closeOpenModal();

        // In multiplayer, host broadcasts initial state to all clients
        if (typeof Multiplayer !== 'undefined' && Multiplayer.isHost && Multiplayer.connected) {
            // Small delay to ensure all initial state is settled
            setTimeout(() => Multiplayer.broadcastGameStart(), 500);
        }
        return true;
    } catch (error) {
        console.error(error);
        if (lanMatch) setMultiplayerStatus(error.message, 'error');
        showNotification('World generation failed. Check the console for details.');
        return false;
    } finally {
        gameState.ui.gameLoading = false;
        syncMainMenuButtons();
    }
}

// ---- Restart and Quit game ----
// Both load the page anew, so nothing of the old match can linger. Restart leaves the choices of the
// solo menu behind for the new page, which starts with them at once.
const RESTART_KEY = 'medieval-days-restart';
function askToLeave(restart) {
    const online = gameState.matchMode !== 'singleplayer' && Multiplayer.connected && !gameState.gameOver;
    const allied = online && onSameSide('player', 'player2');
    document.getElementById('leave-title').textContent = restart ? 'Restart this match?' : 'Quit this match?';
    document.getElementById('leave-note').textContent = restart ? 'You begin again with the same settings. This match will be lost.'
        : !online ? 'You go back to the main menu. This match will be lost.'
        : !allied ? 'Quitting is surrender: you lose this match.'
        : Multiplayer.isHost ? 'You lose this match, and it ends for your friend too.' : 'You lose this match, and your friend fights on alone.';
    const go = document.getElementById('leave-go');
    go.textContent = restart ? 'Restart' : 'Quit game';
    go.onclick = () => leaveMatch(restart);
    setModalOpen('leave-modal', true);
    document.getElementById('leave-stay').focus();
}
async function leaveMatch(restart) {
    document.querySelectorAll('#leave-modal button').forEach(button => { button.disabled = true; });
    try {
        if (restart) sessionStorage.setItem(RESTART_KEY, JSON.stringify(Object.fromEntries(new FormData(document.getElementById('solo-form')))));
        if (document.fullscreenElement) sessionStorage.setItem('medieval-days-full-screen', 'yes');
    } catch { /* Without storage it ends in the main menu. */ }
    // A moment for the word to reach the other player.
    if (Multiplayer.quitMatch()) await new Promise(done => setTimeout(done, 500));
    // Without the room of an invite link, which would open the lobby again.
    const hud = new URLSearchParams(location.search).get('hud');
    location.replace(location.pathname + (hud ? `?hud=${encodeURIComponent(hud)}` : ''));
}
function restartIfAsked() {
    let choices = null;
    try { choices = JSON.parse(sessionStorage.getItem(RESTART_KEY)); sessionStorage.removeItem(RESTART_KEY); } catch { /* optional */ }
    if (!choices) return;
    for (const input of document.querySelectorAll('#solo-form input[type="radio"]')) if (choices[input.name] === input.value) input.checked = true;
    updateSoloSetup();
    beginGameFromMenu();
}

function toggleMainMenu(forceOpen = null) {
    const menu = document.getElementById('main-menu');
    if (!menu) return false;
    const open = forceOpen === null ? !menu.classList.contains('open') : forceOpen;
    if (open) {
        closeOpenModal();
    }
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('menu-open', open);
    if (gameState.ui.hasStarted && document.documentElement.dataset.hud) {
        document.body.classList.toggle('match-menu', open);
        document.querySelector('.game-container').inert = open;
        if (open) {
            menu.querySelector('.menu-title').hidden = true;
            menu.querySelector('.match-title').hidden = false;
            document.getElementById('match-map').textContent = GAME_CONFIG.maps[gameState.waterLayout]?.name || '';
            document.getElementById('btn-menu-start').focus({ preventScroll: true });
        }
    }
    gameState.ui.modalOpen = open ? 'main-menu' : null;
    if (!open) {
        const firstLaunch = !gameState.ui.hasStarted;
        gameState.ui.hasStarted = true;
        if (firstLaunch) {
            showNotification(`Your reign begins. ${Goals.describe(gameState.goal?.kind || GAME_CONFIG.defaultGoal, gameState.goal?.length)}`);
        }
    }
    syncMainMenuButtons();
    return true;
}

function updateGameTimerUI() {
    const timer = document.getElementById('game-timer');
    if (!timer) return;
    const totalSeconds = Math.floor((gameState.gameTime || 0) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const text = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    if (timer.textContent !== text) timer.textContent = text;
}

function scanIdleVillagers() {
    gameState.ui.idleVillagers = getUnitsForPlayer(getLocalPlayerId()).filter(unit =>
        unit.type === 'villager' &&
        unit.state === 'idle' &&
        unit.health > 0
    );
    if (gameState.ui.idleVillagerIndex >= gameState.ui.idleVillagers.length) {
        gameState.ui.idleVillagerIndex = -1;
    }
}

function updateIdleVillagerUI() {
    const count = document.getElementById('idle-villager-count');
    if (count) count.textContent = gameState.ui.idleVillagers.length;
}

function updateTimedUI(deltaTime) {
    updateGameTimerUI();
    gameState.ui.secondTick = (gameState.ui.secondTick || 0) + deltaTime;
    if (gameState.ui.secondTick >= 1000) {
        gameState.ui.secondTick = 0;
        scanIdleVillagers();
        updateIdleVillagerUI();
    }
}

function centerCameraOn(x, y) {
    const zoom = gameState.zoomLevel || 1;
    gameState.camera.x = x - (GAME_CONFIG.canvas.width / zoom) / 2;
    gameState.camera.y = y - (GAME_CONFIG.canvas.height / zoom) / 2;
    if (typeof clampCameraToBounds === 'function') clampCameraToBounds();
}

function selectNextIdleVillager() {
    scanIdleVillagers();
    const idle = gameState.ui.idleVillagers;
    updateIdleVillagerUI();
    if (idle.length === 0) {
        showNotification('No idle workers found.');
        return false;
    }
    gameState.ui.idleVillagerIndex = (gameState.ui.idleVillagerIndex + 1) % idle.length;
    const villager = idle[gameState.ui.idleVillagerIndex];
    selectUnits([villager]);
    centerCameraOn(villager.x, villager.y);
    return true;
}

function attachGameTooltip(element, contentProvider) {
    if (!element || element.dataset.tooltipBound === 'true') return;
    element.dataset.tooltipBound = 'true';
    const tooltip = document.getElementById('game-tooltip');
    if (!tooltip) return;

    const move = (event) => {
        const pad = 14;
        const width = tooltip.offsetWidth || 220;
        const height = tooltip.offsetHeight || 80;
        let x = event.clientX + pad;
        let y = event.clientY + pad;
        if (x + width > window.innerWidth - 8) x = event.clientX - width - pad;
        if (y + height > window.innerHeight - 8) y = event.clientY - height - pad;
        tooltip.style.left = `${Math.max(8, x)}px`;
        tooltip.style.top = `${Math.max(8, y)}px`;
    };
    element.addEventListener('mouseenter', event => {
        tooltip.innerHTML = typeof contentProvider === 'function' ? contentProvider() : contentProvider;
        tooltip.style.display = 'block';
        move(event);
    });
    element.addEventListener('mousemove', move);
    element.addEventListener('mouseleave', () => {
        tooltip.style.display = 'none';
    });
}

function setupStaticTooltips() {
    document.querySelectorAll('.building-list .building').forEach(el => {
        el.querySelector('.command-cost').innerHTML = costMarkup(getBuildingConfig(el.dataset.type).cost);
        attachGameTooltip(el, () => getBuildingTooltipHTML(el.dataset.type));
    });
    const ageBtn = document.getElementById('btn-age-up');
    attachGameTooltip(ageBtn, () => tooltipHTML({ name: 'Next age', cost: AGE_STEPS[getAgeForPlayer(getLocalPlayerId())]?.cost, note: 'Stronger units and new technologies.' }));
}

function setupUiControls() {
    if (gameState.ui.controlsReady) return;
    gameState.ui.controlsReady = true;

    const idleBtn = document.getElementById('btn-idle-villager');
    if (idleBtn) idleBtn.addEventListener('click', selectNextIdleVillager);
    syncAgeUiForLocalPlayer();
    updateSelectionInfo();
    const mainMenuBtn = document.getElementById('btn-main-menu');
    if (mainMenuBtn) mainMenuBtn.addEventListener('click', () => toggleMainMenu());
    Language.setup();
    setupSoloMenu();
    const menuSettingsBtn = document.getElementById('btn-menu-settings');
    if (menuSettingsBtn) menuSettingsBtn.addEventListener('click', () => toggleSettingsModal(true));
    document.getElementById('btn-menu-restart').addEventListener('click', () => askToLeave(true));
    document.getElementById('btn-menu-quit').addEventListener('click', () => askToLeave(false));
    document.getElementById('leave-stay').addEventListener('click', () => setModalOpen('leave-modal', false));
    // Once the renderer, a module, is there too.
    window.addEventListener('load', restartIfAsked, { once: true });
    const techBtn = document.getElementById('btn-tech-tree');
    if (techBtn) techBtn.addEventListener('click', () => toggleTechTreeModal());
    const settingsBtn = document.getElementById('btn-settings');
    if (settingsBtn) settingsBtn.addEventListener('click', () => toggleSettingsModal());
    const techClose = document.getElementById('tech-tree-close');
    if (techClose) techClose.addEventListener('click', () => toggleTechTreeModal(false));
    const settingsClose = document.getElementById('settings-close');
    if (settingsClose) settingsClose.addEventListener('click', () => toggleSettingsModal(false));

    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.addEventListener('mousedown', event => {
            if (event.target === modal) closeOpenModal();
        });
    });

    setupGraphicsSetting();
    const edgeToggle = document.getElementById('setting-edge-scrolling');
    if (edgeToggle) {
        edgeToggle.checked = !!gameState.settings.edgeScrolling;
        edgeToggle.addEventListener('change', () => {
            gameState.settings.edgeScrolling = edgeToggle.checked;
        });
    }

    setupStaticTooltips();
    renderTechTreeModal();
    scanIdleVillagers();
    updateIdleVillagerUI();
    updateGameTimerUI();
    syncMainMenuButtons();

    // ─── Multiplayer UI Controls ────────────────────
    const onlineButton = document.getElementById('btn-menu-mp');
    onlineButton.addEventListener('click', () => openMultiplayerMenu(false));
    // The online server may be asleep: start waking it the moment online play is in view.
    const wakeOnlineServer = () => {
        if (typeof Multiplayer === 'undefined' || isLanPage()) return;
        const typed = document.getElementById('mp-signal-input')?.value.trim();
        Multiplayer.wake(typed || getDefaultMultiplayerSignalUrl());
    };
    for (const type of ['pointerenter', 'focus', 'click']) onlineButton.addEventListener(type, wakeOnlineServer);

    const mpClose = document.getElementById('mp-close');
    if (mpClose) {
        mpClose.addEventListener('click', () => toggleMultiplayerModal(false));
    }
    document.getElementById('mp-modal').addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            toggleMultiplayerModal(false);
        }
    });

    const mpRoomInput = document.getElementById('mp-room-input');
    if (mpRoomInput) {
        mpRoomInput.addEventListener('input', () => syncMultiplayerRoomCode());
        mpRoomInput.addEventListener('blur', () => getMultiplayerRoomCode(false));
    }

    const mpCopyBtn = document.getElementById('btn-mp-copy-code');
    if (mpCopyBtn) {
        mpCopyBtn.addEventListener('click', copyMultiplayerRoomCode);
        syncMultiplayerRoomCode();
    }

    const mpHostBtn = document.getElementById('btn-mp-host');
    if (mpHostBtn) {
        mpHostBtn.addEventListener('click', async () => {
            const roomCode = getMultiplayerRoomCode(true);
            const hostInfo = document.getElementById('mp-host-info');
            const roomCodeEl = document.getElementById('mp-room-code');
            if (roomCodeEl) roomCodeEl.textContent = roomCode;
            if (hostInfo) hostInfo.style.display = 'none';
            setMultiplayerStatus('Opening room...');
            mpHostBtn.disabled = true;
            document.getElementById('btn-mp-join').disabled = true;
            try {
                await Multiplayer.connect(multiplayerOptions(roomCode, 'host'));
                if (hostInfo && !isLanPage()) hostInfo.style.display = 'block';
                setMultiplayerStatus('Room ready. Waiting for friend...', 'success');
            } catch (e) {
                setMultiplayerStatus(e?.message || 'Could not open the room.', 'error');
            } finally {
                mpHostBtn.disabled = false;
                document.getElementById('btn-mp-join').disabled = false;
                syncMultiplayerStartButton();
                syncLanLobby();
            }
        });
    }

    const mpJoinBtn = document.getElementById('btn-mp-join');
    if (mpJoinBtn) {
        mpJoinBtn.addEventListener('click', async () => {
            const roomCode = getMultiplayerRoomCode(false);
            if (!roomCode) {
                setMultiplayerStatus('Enter a room code.', 'error');
                return;
            }
            setMultiplayerStatus('Joining room...');
            mpJoinBtn.disabled = true;
            document.getElementById('btn-mp-host').disabled = true;
            try {
                await Multiplayer.connect(multiplayerOptions(roomCode, 'client'));
                setMultiplayerStatus('Connected. Waiting for host to start the game...', 'success');
            } catch (e) {
                setMultiplayerStatus(e?.message || 'Connection failed.', 'error');
            } finally {
                mpJoinBtn.disabled = false;
                document.getElementById('btn-mp-host').disabled = false;
                syncMultiplayerStartButton();
                syncLanLobby();
            }
        });
    }

    const mpStartBtn = document.getElementById('btn-mp-start-game');
    if (mpStartBtn) {
        mpStartBtn.addEventListener('click', async () => {
            syncMultiplayerStartButton();
            if (mpStartBtn.disabled) return;
            setMultiplayerStatus('Starting multiplayer match...');
            const started = await beginGameFromMenu();
            if (!started && !isLanPage()) setMultiplayerStatus('Could not start the match.', 'error');
        });
    }

    window.addEventListener('multiplayer-status', event => {
        const { message, tone } = event.detail || {};
        if (message) setMultiplayerStatus(message, tone);
        syncMultiplayerStartButton();
        syncLanLobby();
    });
    setupLanMenu();
}

function advanceAge() {
    if (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) {
        Multiplayer.sendCommand({ action: 'AGE_UP' });
        showNotification('New days requested.');
        return;
    }

    const owner = getLocalPlayerId();
    advanceAgeForPlayer(owner);
}

const AGE_STEPS = {
    'Hearth Days': { next: 'Banner Days', cost: { food: 500 }, unlocks: 'New soldiers and crafts unlocked.' },
    'Banner Days': { next: 'Tower Days', cost: { food: 800, gold: 200 }, unlocks: 'Engines, veterans and greater crafts unlocked.' },
    'Tower Days': { next: 'Golden Days', cost: { food: 1000, gold: 800 }, unlocks: '' }
};

function advanceAgeForPlayer(owner = getLocalPlayerId()) {
    const resources = getResourcesForPlayer(owner);
    const step = AGE_STEPS[getAgeForPlayer(owner)];
    if (!step) return false;
    if (Object.entries(step.cost).some(([good, amount]) => resources[good] < amount)) {
        if (owner === getLocalPlayerId()) showNotification(`The ${step.next} need ${formatCost(step.cost).replace(', ', ' and ')}.`);
        return false;
    }
    for (const [good, amount] of Object.entries(step.cost)) resources[good] -= amount;
    setAgeForPlayer(owner, step.next);
    Goals.earn(owner, RENOWN.days);
    if (owner === getLocalPlayerId()) showNotification(`The ${step.next} begin! ${step.unlocks}`.trim());

    if (typeof SFX !== 'undefined') SFX.signal(owner,'age');
    syncAgeUiForLocalPlayer();
    if (gameState.selectedBuilding) showBuildingActions(gameState.selectedBuilding);
    renderTechTreeModal();
    return true;
}

function syncAgeUiForLocalPlayer() {
    const age = getAgeForPlayer(getLocalPlayerId());
    setTextIfChanged('age-display', age);
    const button = document.getElementById('btn-age-up');
    if (!button) return;
    const step = AGE_STEPS[age];
    button.disabled = !step;
    button.innerHTML = step ? `<i class="age-fill"></i><span>${step.next}</span>${costMarkup(step.cost)}` : '<span>The last days are reached</span>';
}

// The plank fills up as the treasury nears the price of the next age.
function updateAgeProgress(resources) {
    const step = AGE_STEPS[getAgeForPlayer(getLocalPlayerId())];
    const fill = document.querySelector('.age-fill');
    if (!step || !fill) return;
    const share = Math.min(...Object.entries(step.cost).map(([good, amount]) => Math.min(1, resources[good] / amount)));
    const width = `${Math.floor(share * 100)}%`;
    if (fill.style.width !== width) fill.style.width = width;
}

// Who has won: the last side with a palace, or whoever reached the goal of the match (js/goals.js).
function checkWinConditions() {
    if (!gameState.gameOver) Goals.checkPalaces();
}

const END_ART = { victory: ['beacon', 'banner'], defeat: ['crown', 'burning'] };

function endGame(victory, message, title = victory ? 'Victory!' : 'Defeat!') {
    if (typeof SFX !== 'undefined') SFX.signal(getLocalPlayerId(),victory ? 'victory' : 'defeat');
    if (typeof Music !== 'undefined') Music.end(victory);
    gameState.gameOver = true;
    // It may come while a friend's menu is open.
    closeOpenModal();
    if (isMainMenuOpen()) toggleMainMenu(false);
    const gameOverDiv = document.getElementById('gameOver');
    const gameOverText = document.getElementById('gameOverText');
    const gameOverSubtext = document.getElementById('gameOverSubtext');
    gameOverText.textContent = title;
    gameOverText.classList.toggle('plain', !['Victory!', 'Defeat!'].includes(title));
    gameOverDiv.classList.toggle('defeat', !victory);
    gameOverSubtext.textContent = message;
    gameOverDiv.style.display = 'flex';
    // One of the pictures for this ending, faded in once it is ready to paint.
    const names = END_ART[victory ? 'victory' : 'defeat'], picture = new Image();
    picture.alt = '';
    picture.src = `assets/ui/end/${names[Math.floor(Math.random() * names.length)]}.webp`;
    document.getElementById('gameOverArt').replaceChildren(picture);
    picture.decode().then(() => picture.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1400, easing: 'ease-out' }), () => {});
}

let notificationTimer;
let warningUntil = 0;
// Battlefield3D is a module and may load after this: until then the choice is only stored.
function setupGraphicsSetting() {
    const select = document.getElementById('setting-graphics'), now = document.getElementById('setting-graphics-now');
    if (!select) return;
    const show = () => {
        const view = typeof Battlefield3D !== 'undefined' ? Battlefield3D.graphics() : null;
        select.value = readGraphicsSetting().choice || 'auto';
        const parts = [];
        if (view?.recoveryMode) parts.push('normal after graphics reset');
        else if (view?.live && select.value === 'auto') parts.push(`now ${view.level.toLowerCase()}`);
        if (view?.reloadForEdges) parts.push('edge smoothing changes after reloading the page');
        now.textContent = parts.length ? `(${parts.join('; ')})` : '';
    };
    select.addEventListener('change', () => {
        if (typeof Battlefield3D !== 'undefined') Battlefield3D.setGraphics(select.value);
        else saveGraphicsSetting({ choice: select.value, recoveryCard: null });
        show();
    });
    window.addEventListener('settings-opened', show);
    show();
}

function showNotification(message, urgent = false) {
    const now = performance.now();
    if (!urgent && now < warningUntil) return;
    if (urgent) warningUntil = now+2200;
    clearTimeout(notificationTimer);
    const notification = document.getElementById('notification');
    notification.textContent = message;
    notification.style.display = 'block';
    notificationTimer = setTimeout(() => {
        notification.style.display = 'none';
    }, 3500);
}

// Removed legacy PNG sprite-sheet debug/preload; units load via AssetManager GIFs.

function centerOnTownCenter() {
    const townCenter = getBuildingsForPlayer(getLocalPlayerId()).find(b => b.type === 'town-center');
    if (townCenter) {
        centerCameraOn(townCenter.x + townCenter.width / 2, townCenter.y + townCenter.height / 2);
    }
}

// Initialize the game when the page loads
document.addEventListener('DOMContentLoaded', function() {
    console.log('dw loaded, awaiting game setup...');
    setupUiControls();
});
