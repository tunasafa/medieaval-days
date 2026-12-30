/**
 * Collection of utility functions for game mechanics including distance calculations,
 * resource management, terrain validation, collision detection, and coordinate transformations.
 * Provides core mathematical and validation operations used throughout the game engine.
 */

const EDGE_CLEARANCE = 20;

// Normalized ground plans shared by the 3D models and the simulation.
// Each part contains its type, left, top, width and depth within the building plot.
const BUILDING_GROUND_PLANS = {
    // A palace: the court lies between the gardens, with a centrepiece to walk around.
    'town-center': [
        ['keep', 0.2291, 0.0467, 0.5418, 0.34], ['stairs', 0.4055, 0.3867, 0.1891, 0.0644],
        ['tower', 0.0836, 0.0333, 0.1273, 0.1556], ['wing', 0.0891, 0.1889, 0.1064, 0.5167],
        ['tower', 0.0864, 0.7056, 0.1227, 0.1456], ['wall', 0.2091, 0.7578, 0.1964, 0.04],
        ['garden', 0.1955, 0.3867, 0.2045, 0.3711], ['tower', 0.7891, 0.0333, 0.1273, 0.1556],
        ['wing', 0.8045, 0.1889, 0.1064, 0.5167], ['tower', 0.7909, 0.7056, 0.1227, 0.1456],
        ['wall', 0.5945, 0.7578, 0.1964, 0.04], ['garden', 0.6, 0.3867, 0.2045, 0.3711],
        ['fountain', 0.4582, 0.5544, 0.0836, 0.1022]
    ],
    shrine: [['hall', 0.2, 0.12, 0.6, 0.58]],
    house: [['hall', 0.17, 0.18, 0.67, 0.61]],
    barracks: [['keep', 0.13, 0.17, 0.74, 0.53], ['tower', 0.71, 0.11, 0.17, 0.24]],
    archeryRange: [['hall', 0.11, 0.14, 0.71, 0.38], ['targets', 0.18, 0.72, 0.64, 0.055]],
    craftery: [['hall', 0.14, 0.14, 0.72, 0.48], ['porch', 0.22, 0.62, 0.57, 0.20]],
    stable: [['hall', 0.08, 0.10, 0.84, 0.34], ['shed', 0.08, 0.44, 0.22, 0.30]],
    blacksmith: [['hall', 0.14, 0.13, 0.71, 0.53], ['forge', 0.24, 0.66, 0.30, 0.17]],
    university: [['hall', 0.12, 0.15, 0.76, 0.48], ['dome', 0.35, 0.45, 0.30, 0.27]],
    defenseTower: [['tower', 0.12, 0.12, 0.76, 0.76]],
    lift: [['frame', 0.1, 0.1, 0.8, 0.8]],
    navy: [['hall', 0.13, 0.17, 0.44, 0.45], ['dock', 0.52, 0.47, 0.35, 0.39]]
};

// Four peoples build their palace on ground of their own. World units from the centre of the
// plot: name, x and z of the middle, width and depth. `both` also stands mirrored.
const seat = (parts, w = 1260, d = 1020) => parts.flatMap(([name, x, z, width, depth, both]) => (both ? [-x, x] : [x]).map(at =>
    [name, (at - width / 2 + w / 2) / w, (z - depth / 2 + d / 2) / d, width / w, depth / d]));
const SEATS = {
    // The castle wall with its towers and gatehouse; inside, the great hall and what leans on the wall
    kingdom: seat([
        ['wall', 588, -15, 40, 900, 1], ['wall', 350, 440, 440, 40, 1], ['tower', 94, 440, 92, 92, 1],
        ['tower', 580, -460, 98, 98, 1], ['tower', 580, 430, 98, 98, 1], ['tower', 586, -26, 84, 84, 1],
        ['keep', 0, -330, 716, 300], ['keep', 0, -470, 190, 76], ['wing', 463, -430, 230, 80], ['wing', -463, -430, 230, 80],
        ['stairs', 0, -145, 104, 82], ['wing', 463, -190, 230, 400], ['keep', 450, -10, 118, 74],
        ['wing', -514, -200, 130, 344], ['tower', -502, 54, 152, 128], ['wing', 514, 238, 130, 250], ['garden', -490, 268, 170, 236],
        ['garden', 212, 46, 178, 116, 1], ['garden', 212, 234, 178, 116, 1], ['fountain', 0, 140, 92, 92], ['statue', 70, 330, 34, 34, 1]
    ]),
    // One wide front with the great arch and the domed bay behind it, a terraced mansion down each side, the
    // garden court, corner gatehouses. Drawn on 1100 by 900 and widened with the plot.
    emirate: seat([
        ['keep', 0, -288, 704, 196], ['keep', 0, -406, 120, 72], ['keep', 0, -166, 200, 48], ['stairs', 0, -118, 116, 48],
        ['wing', 438, -127, 178, 518, 1], ['wing', 396, 142, 92, 22, 1], ['tower', 466, 212, 106, 98, 1],
        ['wall', 256, 250, 320, 32, 1], ['garden', 328, 40, 50, 174, 1], ['pool', 0, 40, 312, 212]
    ], 1100, 900),
    // The ring wall with its towers and two gates, the king's hall on its terrace, covered walks to a hall on each side.
    // The narrow strips behind the halls count as solid: they lead nowhere.
    'warlike-clan': seat([
        ...Array.from({ length: 44 }, (_, i) => (i + 0.5) * Math.PI / 22).filter(angle => Math.abs(angle % Math.PI - Math.PI / 2) > 0.17)
            .map(angle => ['wall', Math.cos(angle) * 588, 6 + Math.sin(angle) * 458, 74, 64]),
        ...[-0.86, 0, 0.86].map(angle => ['tower', Math.cos(angle) * 578, 6 + Math.sin(angle) * 458, 100, 100, 1]),
        ['tower', 84, 464, 70, 82, 1], ['tower', 84, -452, 70, 82, 1], ['keep', 0, -210, 794, 264], ['keep', 0, -78, 200, 88], ['keep', 0, -376, 470, 90],
        ['wing', 434, 30, 182, 390, 1], ['ship', -196, 300, 150, 92], ['store', 210, 290, 240, 110], ['fountain', 0, 95, 92, 92]
    ]),
    // A square of halls with a tower at each corner, the gatehouse, the podium of the throne hall
    'iron-host': seat([
        ['wing', 552, 0, 132, 1000, 1], ['wing', 404, -430, 176, 100, 1], ['wall', 318, 436, 344, 48, 1], ['tower', 104, 436, 96, 108, 1],
        ['keep', 0, -300, 656, 316], ['stairs', 0, -109, 194, 86], ['stairs', 0, -474, 110, 52], ['stairs', 170, -140, 100, 26, 1],
        ['garden', 400, -302, 62, 166, 1], ['statue', 150, 26, 44, 58, 1], ['fountain', 0, 120, 92, 92]
    ])
};

// The plan a building stands on: its people's own palace, or the plan all peoples share.
function buildingPlanFor(building, type) {
    return type === 'town-center' && typeof getCivilizationId === 'function' && SEATS[getCivilizationId(building.player)] || BUILDING_GROUND_PLANS[type];
}

const buildingPlanCache = new WeakMap();

// The authored battlefields use detailed ground plans and allow fortifications.
function onAuthoredMap() {
    return Object.hasOwn(GAME_CONFIG.maps, gameState.waterLayout || '');
}

function getBuildingGroundParts(building) {
    if (building.wallFootprint) return getWallGroundParts(building);
    const type = building.type === 'townCenter' ? 'town-center' : building.type;
    const plan = buildingPlanFor(building, type);
    if (!plan || !onAuthoredMap()) return null;
    const { x, y, width, height } = building;
    const cached = buildingPlanCache.get(building);
    if (cached && x === cached.x && y === cached.y && width === cached.width && height === cached.height && plan === cached.plan) {
        return cached.parts;
    }
    const parts = plan.map(([name, left, top, across, deep]) => ({
        name, x: x + left * width, y: y + top * height, width: across * width, height: deep * height
    }));
    buildingPlanCache.set(building, { x, y, width, height, plan, parts });
    return parts;
}

function distanceSquaredToGroundPart(x, y, part) {
    if (part.ux !== undefined) {
        const dx = x - part.cx, dy = y - part.cy;
        const along = Math.max(0, Math.abs(dx * part.ux + dy * part.uy) - part.length / 2);
        const across = Math.max(0, Math.abs(dy * part.ux - dx * part.uy) - part.depth / 2);
        return along * along + across * across;
    }
    const dx = Math.max(part.x - x, 0, x - part.x - part.width);
    const dy = Math.max(part.y - y, 0, y - part.y - part.height);
    return dx * dx + dy * dy;
}

function pointOnBuildingGround(x, y, building) {
    const parts = getBuildingGroundParts(building);
    return parts ? parts.some(part => distanceSquaredToGroundPart(x, y, part) === 0)
        : distanceSquaredToGroundPart(x, y, building) === 0;
}

function closestBuildingGroundPoint(x, y, building) {
    let best = null;
    let distance = Infinity;
    for (const part of getBuildingGroundParts(building) || [building]) {
        let px = clamp(x, part.x, part.x + part.width);
        let py = clamp(y, part.y, part.y + part.height);
        if (part.ux !== undefined) {
            const dx = x - part.cx, dy = y - part.cy;
            const along = clamp(dx * part.ux + dy * part.uy, -part.length / 2, part.length / 2);
            const across = clamp(dy * part.ux - dx * part.uy, -part.depth / 2, part.depth / 2);
            px = part.cx + part.ux * along - part.uy * across;
            py = part.cy + part.uy * along + part.ux * across;
        }
        const squared = (px - x) ** 2 + (py - y) ** 2;
        if (squared < distance) {
            best = { x: px, y: py };
            distance = squared;
        }
    }
    return best;
}

function buildingInteractionBounds(building) {
    const parts = getBuildingGroundParts(building);
    if (!parts) return building;
    const x = Math.min(...parts.map(part => part.x));
    const y = Math.min(...parts.map(part => part.y));
    return { x, y,
        width: Math.max(...parts.map(part => part.x + part.width)) - x,
        height: Math.max(...parts.map(part => part.y + part.height)) - y };
}
const HUMAN_FACTIONS = ['player', 'player2'];
const DEFAULT_RESOURCE_POOL = { food: 999999, wood: 999999, stone: 999999, gold: 999999 };
const DEFAULT_POPULATION_POOL = { current: 0, max: 5 };
let nextEntityId = Date.now() * 1024;

function hasFortifications() {
    return !!gameState.civilizations ||
        (gameState.matchMode === 'singleplayer' && onAuthoredMap());
}

/**
 * Host-owned monotonic IDs avoid collisions during large same-frame spawns.
 * @returns {number} Unique identifier within this page's lifetime
 */
function generateId() {
    return ++nextEntityId;
}

function getFactionId(entityOrFaction) {
    if (!entityOrFaction) return 'neutral';
    if (typeof entityOrFaction === 'string') return entityOrFaction;
    return entityOrFaction.faction || entityOrFaction.player || 'neutral';
}

function getFactionConfig(entityOrFaction) {
    const factionId = getFactionId(entityOrFaction);
    // Every people has a colour of its own, whoever leads it.
    const lineup = gameState.civilizations?.[factionId] || gameState.soloCivilizations?.[factionId];
    const civilization = typeof LAN_RULES !== 'undefined' && LAN_RULES.civilizations[lineup];
    if (civilization) return { ...civilization, id: factionId };
    if (factionId === 'player') {
        return { id: 'player', name: 'Kingdom', color: '#1fc4bd', assetFolder: '' };
    }
    if (factionId === 'player2') {
        return { id: 'player2', name: 'Shamsar', color: '#3fa845', assetFolder: 'desert' };
    }
    const factions = GAME_CONFIG.enemyFactions || [];
    // Online, the second player already leads the green Shamsar, so the computer's flies blue.
    if (factionId === 'enemy-2' && gameState.matchMode === 'online') return { ...factions[1], color: '#4f8cff' };
    return factions.find(faction => faction.id === factionId) ||
        (factionId === 'enemy' ? factions[0] : null) ||
        { id: factionId, name: factionId, color: '#e35f44', assetFolder: 'enemy' };
}

function getFactionName(entityOrFaction) {
    return getFactionConfig(entityOrFaction).name;
}

function getFactionColor(entityOrFaction) {
    return getFactionConfig(entityOrFaction).color;
}

function isEnemyFaction(entityOrFaction) {
    const factionId = getFactionId(entityOrFaction);
    return factionId !== 'player' && factionId !== 'neutral';
}

function isHumanFaction(entityOrFaction) {
    return HUMAN_FACTIONS.includes(getFactionId(entityOrFaction));
}

function isComputerFaction(entityOrFaction) {
    const factionId = getFactionId(entityOrFaction);
    return factionId !== 'neutral' && !isHumanFaction(factionId);
}

function getLocalPlayerId() {
    return (typeof Multiplayer !== 'undefined' && Multiplayer.isClient) ? 'player2' : 'player';
}

function getRemoteHumanPlayerId() {
    return getLocalPlayerId() === 'player' ? 'player2' : 'player';
}

function isLocalPlayerEntity(entityOrFaction) {
    return getFactionId(entityOrFaction) === getLocalPlayerId();
}

function isRemoteHumanEntity(entityOrFaction) {
    return getFactionId(entityOrFaction) === getRemoteHumanPlayerId();
}

function isPlayerVisionOpponent(entityOrFaction) {
    const factionId = getFactionId(entityOrFaction);
    return factionId !== 'neutral' && !onSameSide(factionId, getLocalPlayerId());
}

function getAllUnits() {
    return [...(gameState.units || []), ...(gameState.enemyUnits || [])];
}

function isUnitOnBattlefield(unit) {
    return !!unit && unit.health > 0 && unit.state !== 'embarked' && unit.state !== 'garrisoned';
}

function getAllBuildings() {
    return [...(gameState.buildings || []), ...(gameState.enemyBuildings || [])];
}

function findUnitById(id) {
    return gameState.units.find(unit => unit.id === id) ||
        gameState.enemyUnits.find(unit => unit.id === id) || null;
}

function findBuildingById(id) {
    return gameState.buildings.find(building => building.id === id) ||
        gameState.enemyBuildings.find(building => building.id === id) || null;
}

function getUnitsForPlayer(owner = getLocalPlayerId()) {
    return getAllUnits().filter(unit => getFactionId(unit) === owner);
}

function getBuildingsForPlayer(owner = getLocalPlayerId()) {
    return getAllBuildings().filter(building => getFactionId(building) === owner);
}

function getUnitContainerForPlayer(owner = 'player') {
    return owner === 'player' ? gameState.units : gameState.enemyUnits;
}

function getBuildingContainerForPlayer(owner = 'player') {
    return owner === 'player' ? gameState.buildings : gameState.enemyBuildings;
}

function getEntityVisionPoints(entity) {
    if (!entity) return [];
    const hasArea = Number.isFinite(entity.width) && Number.isFinite(entity.height);
    if (!hasArea) return [{ x: entity.x, y: entity.y }];

    const left = entity.x;
    const top = entity.y;
    const right = entity.x + entity.width;
    const bottom = entity.y + entity.height;
    const cx = left + entity.width / 2;
    const cy = top + entity.height / 2;
    const insetX = Math.min(entity.width * 0.18, 72);
    const insetY = Math.min(entity.height * 0.18, 72);
    return [
        { x: cx, y: cy },
        { x: left + insetX, y: top + insetY },
        { x: right - insetX, y: top + insetY },
        { x: left + insetX, y: bottom - insetY },
        { x: right - insetX, y: bottom - insetY }
    ];
}

function isVisibleThroughPlayerFog(entity, requireCurrentVisibility = true) {
    if (!entity) return false;
    if (typeof FogOfWar === 'undefined' ||
        typeof FogOfWar.isEnabled !== 'function' ||
        !FogOfWar.isEnabled()) {
        return true;
    }

    const checker = requireCurrentVisibility ? FogOfWar.isVisible : FogOfWar.isExplored;
    if (typeof checker !== 'function') return true;
    return getEntityVisionPoints(entity).some(point => checker(point.x, point.y));
}

function canPlayerSeeEntity(entity, requireCurrentVisibility = true) {
    if (gameState.civilizations) return canFactionSeeEntity(getLocalPlayerId(), entity);
    return !isPlayerVisionOpponent(entity) || isVisibleThroughPlayerFog(entity, requireCurrentVisibility);
}

function canFactionSeeEntity(owner, entity, requireCurrentVisibility = true) {
    if (!entity) return false;
    if (onSameSide(getFactionId(entity), owner)) return true;
    const threshold = requireCurrentVisibility ? 2 : 1;
    return getEntityVisionPoints(entity).some(point => FogOfWar.getOwnerState(owner, point.x, point.y) >= threshold);
}

function canPlayerSeeEnemyUnit(unit) {
    return canPlayerSeeEntity(unit, true);
}

function canPlayerSeeEnemyBuilding(building) {
    return canPlayerSeeEntity(building, true);
}

function hasPlayerExploredEnemyEntity(entity) {
    return canPlayerSeeEntity(entity, false);
}

// Allies share a side: they see what the other sees, pass each other's gates and never fight.
const sideOf = entityOrFaction => { const id = getFactionId(entityOrFaction); return gameState.sides?.[id] || id; };
const onSameSide = (a, b) => sideOf(a) === sideOf(b);
const isAlly = entityOrFaction => !isLocalPlayerEntity(entityOrFaction) && onSameSide(entityOrFaction, getLocalPlayerId());

function areHostile(a, b) {
    const factionA = getFactionId(a);
    const factionB = getFactionId(b);
    if (!factionA || !factionB || factionA === factionB) return false;
    if (factionA === 'neutral' || factionB === 'neutral') return false;
    return !gameState.sides || !onSameSide(factionA, factionB);
}

function getHostileUnits(entity) {
    return getAllUnits().filter(unit =>
        unit !== entity &&
        isUnitOnBattlefield(unit) &&
        areHostile(entity, unit)
    );
}

function getHostileBuildings(entity) {
    return getAllBuildings().filter(building =>
        areHostile(entity, building)
    );
}

function cloneResourcePool(source = DEFAULT_RESOURCE_POOL) {
    return {
        food: Number(source.food) || 0,
        wood: Number(source.wood) || 0,
        stone: Number(source.stone) || 0,
        gold: Number(source.gold) || 0
    };
}

// A computer kingdom keeps stores, days and inventions of its own (js/wits.js spends them).
const isRealm = owner => typeof owner === 'string' && !HUMAN_FACTIONS.includes(owner) && owner !== 'neutral' && owner !== 'wild';
const realmOf = owner => (gameState.realms ||= {})[owner] ||= {
    resources: { food: 200, wood: 150, stone: 60, gold: 40 }, rates: { food: 0, wood: 0, stone: 0, gold: 0 },
    population: { current: 0, max: 200 }, age: 'Hearth Days', upgrades: {}, modifiers: {}
};

function ensurePlayerEconomy(owner = 'player') {
    if (isRealm(owner)) return;
    if (owner === 'player2') {
        if (!gameState.p2Resources) gameState.p2Resources = cloneResourcePool(gameState.resources || DEFAULT_RESOURCE_POOL);
        if (!gameState.p2ResourceRates) gameState.p2ResourceRates = { food: 0, wood: 0, stone: 0, gold: 0 };
        if (!gameState.p2Population) gameState.p2Population = { ...DEFAULT_POPULATION_POOL };
        if (!gameState.p2CurrentAge) gameState.p2CurrentAge = 'Hearth Days';
    } else {
        gameState.resources = gameState.resources || cloneResourcePool(DEFAULT_RESOURCE_POOL);
        gameState.resourceRates = gameState.resourceRates || { food: 0, wood: 0, stone: 0, gold: 0 };
        gameState.population = gameState.population || { current: 0, max: 5 };
        gameState.currentAge = gameState.currentAge || 'Hearth Days';
    }
}

function getResourcesForPlayer(owner = getLocalPlayerId()) {
    if (isRealm(owner)) return realmOf(owner).resources;
    ensurePlayerEconomy(owner);
    return owner === 'player2' ? gameState.p2Resources : gameState.resources;
}

function getResourceRatesForPlayer(owner = getLocalPlayerId()) {
    if (isRealm(owner)) return realmOf(owner).rates;
    ensurePlayerEconomy(owner);
    return owner === 'player2' ? gameState.p2ResourceRates : gameState.resourceRates;
}

function getPopulationForPlayer(owner = getLocalPlayerId()) {
    if (isRealm(owner)) return realmOf(owner).population;
    ensurePlayerEconomy(owner);
    return owner === 'player2' ? gameState.p2Population : gameState.population;
}

function addPopulationForPlayer(owner, amount) {
    const population = getPopulationForPlayer(owner);
    population.current = Math.max(0, (population.current || 0) + amount);
}

function addPopulationCapForPlayer(owner, amount) {
    const population = getPopulationForPlayer(owner);
    population.housing = Math.max(0, (population.housing ?? population.max ?? 0) + amount);
    population.max = Math.min(GAME_CONFIG.limits?.unitsPerPlayer || 200, population.housing);
}

function getAgeForPlayer(owner = getLocalPlayerId()) {
    if (isRealm(owner)) return realmOf(owner).age;
    ensurePlayerEconomy(owner);
    return owner === 'player2' ? gameState.p2CurrentAge : gameState.currentAge;
}

function setAgeForPlayer(owner, age) {
    if (isRealm(owner)) { realmOf(owner).age = age; return; }
    ensurePlayerEconomy(owner);
    if (owner === 'player2') gameState.p2CurrentAge = age;
    else gameState.currentAge = age;
}

/**
 * Calculates Euclidean distance between two game objects or points.
 * Handles objects with position properties (x,y) and optional dimensions (width,height).
 * Uses center-to-center calculation for objects with dimensions.
 * @param {Object} obj1 - First object with x,y coordinates
 * @param {Object} obj2 - Second object with x,y coordinates
 * @returns {number} Distance in pixels between the two objects
 */
function getDistance(obj1, obj2) {
    const dx = (obj1.x || obj1.x + (obj1.width||0)/2) - (obj2.x || obj2.x + (obj2.width||0)/2);
    const dy = (obj1.y || obj1.y + (obj1.height||0)/2) - (obj2.y || obj2.y + (obj2.height||0)/2);
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Validates if player has sufficient resources to afford a given cost.
 * Checks all resource types in the cost object against current player resources.
 * @param {Object} cost - Resource cost object with keys like {food: 50, wood: 100}
 * @returns {boolean} True if player can afford the cost, false otherwise
 */
function canAfford(cost, owner = getLocalPlayerId()) {
    const resources = getResourcesForPlayer(owner);
    for (const [resource, amount] of Object.entries(cost)) {
        if ((resources[resource] || 0) < amount) return false;
    }
    return true;
}

/**
 * Deducts specified resource costs from player's current resources.
 * Should only be called after canAfford() validation to prevent negative resources.
 * @param {Object} cost - Resource cost object to deduct from player resources
 */
function deductResources(cost, owner = getLocalPlayerId()) {
    const resources = getResourcesForPlayer(owner);
    for (const [resource, amount] of Object.entries(cost)) {
        resources[resource] = (resources[resource] || 0) - amount;
    }
}

/**
 * Retrieves building configuration data from GAME_CONFIG for a given building type.
 * Handles special case mapping for 'town-center' to 'townCenter' key.
 * @param {string} type - Building type identifier
 * @returns {Object} Building configuration with stats, dimensions, and costs
 */
function getBuildingConfig(type) {
    if (type === 'town-center') return GAME_CONFIG.buildings.townCenter;
    return GAME_CONFIG.buildings[type];
}

/**
 * Constrains a value within specified minimum and maximum bounds.
 * Standard mathematical clamp function for value range enforcement.
 * @param {number} val - Value to constrain
 * @param {number} min - Minimum allowed value
 * @param {number} max - Maximum allowed value
 * @returns {number} Clamped value within [min, max] range
 */
function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

/**
 * Determines if a point is located in water terrain using tilemap or fallback method.
 * Prioritizes tilemap water detection when available, otherwise checks world objects.
 * Used for vessel movement validation and building placement restrictions.
 * @param {number} x - X coordinate to check
 * @param {number} y - Y coordinate to check
 * @returns {boolean} True if point is in water, false if on land
 */
function isPointInWater(x, y) {
    if (tilemap && tilemap.isLoaded) {
        return tilemap.isWater(x, y);
    }
    if (gameState.waterField && typeof gameState.waterField.contains === 'function') {
        return gameState.waterField.contains(x, y);
    }
    return gameState.worldObjects.some(o => (o.type === 'water' || o.type === 'lake') &&
        x >= o.x && x <= o.x + o.width && y >= o.y && y <= o.y + o.height);
}

function hasWaterTerrain() {
    return !!((tilemap && tilemap.hasWater) ||
        (gameState.waterField && typeof gameState.waterField.contains === 'function') ||
        gameState.worldObjects.some(o => o.type === 'water' || o.type === 'lake'));
}

const __bridgeWorldObjectsCache = {
    source: null,
    length: -1,
    objects: []
};

function getBridgeWorldObjects() {
    const worldObjects = gameState.worldObjects || [];
    if (__bridgeWorldObjectsCache.source === worldObjects &&
        __bridgeWorldObjectsCache.length === worldObjects.length) {
        return __bridgeWorldObjectsCache.objects;
    }
    __bridgeWorldObjectsCache.source = worldObjects;
    __bridgeWorldObjectsCache.length = worldObjects.length;
    __bridgeWorldObjectsCache.objects = worldObjects.filter(o => o.type === 'bridge');
    return __bridgeWorldObjectsCache.objects;
}

/**
 * Validates that an entire rectangular area is on land by sampling multiple points.
 * Checks corners, edge midpoints, and center to ensure no water intersects the rectangle.
 * Used for building placement validation to prevent structures spanning water boundaries.
 * @param {number} x - Left edge of rectangle
 * @param {number} y - Top edge of rectangle
 * @param {number} w - Width of rectangle
 * @param {number} h - Height of rectangle
 * @returns {boolean} True if entire rectangle is on land, false if any part touches water
 */
function isRectOnLand(x, y, w, h) {
    if (typeof Terrain !== 'undefined' && Terrain.intersectsCliff(x, y, w, h)) return false;
    // Sample corners
    const pts = [
        [x, y], [x + w, y], [x, y + h], [x + w, y + h],
        // Mid-edges
        [x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2],
        // Center
        [x + w / 2, y + h / 2]
    ];
    for (const [px, py] of pts) {
        if (isPointInWater(px, py)) return false;
    }
    return true;
}

function isPointOnBridge(x, y) {
    for (const bridge of getBridgeWorldObjects()) {
        if (x >= bridge.x && x <= bridge.x + bridge.width &&
            y >= bridge.y && y <= bridge.y + bridge.height) {
            return true;
        }
    }
    return false;
}

// Shoreline border/inner-band helpers removed: only land vs water checks remain

// Selection ring radius used in drawing (currently constant 18px)
function getSelectionRadius(unitOrType) {
    // If called with a string type, keep consistent behavior
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    // Could be customized per type; for now all units share the same radius as drawUnits()
    return 18;
}

function getTerrainClearanceRadius(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    const isVessel = !!GAME_CONFIG.units[type]?.vessel;
    const visualRadius = getSelectionRadius(unitOrType);
    return Math.max(isVessel ? 18 : 16, visualRadius - 1);
}

const terrainFootprints = new Map();

// Offsets of the centre, eight rim points and four inner points a unit must keep on its ground.
function getTerrainFootprint(radius) {
    let offsets = terrainFootprints.get(radius);
    if (!offsets) {
        offsets = [[0, 0]];
        if (radius > 0) {
            for (let i = 0; i < 8; i++) offsets.push([Math.cos(i * Math.PI / 4) * radius, Math.sin(i * Math.PI / 4) * radius]);
            for (let i = 0; i < 8; i += 2) offsets.push([Math.cos(i * Math.PI / 4) * radius * 0.55, Math.sin(i * Math.PI / 4) * radius * 0.55]);
        }
        terrainFootprints.set(radius, offsets);
    }
    return offsets;
}

function isTerrainPointAllowedForUnit(unitOrType, x, y) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    const isVessel = !!GAME_CONFIG.units[type]?.vessel;
    const inWater = isPointInWater(x, y);
    const onBridge = isPointOnBridge(x, y);

    if (isVessel) {
        return inWater && !onBridge;
    }
    if (onBridge) return true;
    if (inWater) return false;
    if (unitOrType?.climbs) return true;                // sheer walls are checked by the caller
    return typeof Terrain === 'undefined' || !Terrain.active() ||
        !Terrain.isCliffCell(Math.floor(x / Terrain.cell), Math.floor(y / Terrain.cell));
}

function isTerrainFootprintAllowedForUnit(unitOrType, x, y, radius = getTerrainClearanceRadius(unitOrType)) {
    for (const [dx, dy] of getTerrainFootprint(radius)) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= GAME_CONFIG.world.width || py >= GAME_CONFIG.world.height ||
            !isTerrainPointAllowedForUnit(unitOrType, px, py)) return false;
    }
    return true;
}

// Compute edge-to-edge distance between selection rings of two units
function selectionEdgeDistance(a, b) {
    const ra = getSelectionRadius(a);
    const rb = getSelectionRadius(b);
    const dx = (a.x || 0) - (b.x || 0);
    const dy = (a.y || 0) - (b.y || 0);
    return Math.hypot(dx, dy) - (ra + rb);
}

// Simplified approach: we’ll rely on clampTargetToAllowed() for embark target clamping

function clampTargetToAllowed(unit, tx, ty) {
    const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;
    // If target is inside any building footprint, clamp to a safe point outside
    if (!isVessel) {
        const bld = [...gameState.buildings, ...gameState.enemyBuildings].find(b => b.type !== 'farm' && pointOnBuildingGround(tx, ty, b));
        if (bld) {
            return getDropOffPointOutside(unit, bld, EDGE_CLEARANCE);
        }
    }
    if (isVessel) {
        if (isPointInWater(tx, ty)) return { x: tx, y: ty };
        // Grid-based BFS to find nearest water cell
        if (pathfindingGrid) {
            const startCell = pathfindingGrid.worldToGrid(tx, ty);
            const visited = new Set();
            const bfsQ = [startCell];
            let bfsHead = 0;
            visited.add(`${startCell.x},${startCell.y}`);
            const bfsDirs = [[1,0],[-1,0],[0,1],[0,-1]];
            while (bfsHead < bfsQ.length && bfsHead < 5000) {
                const c = bfsQ[bfsHead++];
                if (pathfindingGrid.isValidCell(c.x, c.y) && pathfindingGrid.grid[c.y][c.x].isWater) {
                    return pathfindingGrid.gridToWorld(c.x, c.y);
                }
                for (const [ddx, ddy] of bfsDirs) {
                    const nx = c.x + ddx, ny = c.y + ddy;
                    const nk = `${nx},${ny}`;
                    if (!visited.has(nk) && pathfindingGrid.isValidCell(nx, ny)) {
                        visited.add(nk);
                        bfsQ.push({x: nx, y: ny});
                    }
                }
            }
        }
        // Fallback: scan worldObjects
        let best = null;
        let bestDist = Infinity;
        for (const w of gameState.worldObjects) {
            if (w.type !== 'water') continue;
            const cx = Math.max(w.x + 2, Math.min(tx, w.x + w.width - 2));
            const cy = Math.max(w.y + 2, Math.min(ty, w.y + w.height - 2));
            const dx = cx - tx;
            const dy = cy - ty;
            const d = dx*dx + dy*dy;
            if (d < bestDist) { bestDist = d; best = { x: cx, y: cy }; }
        }
        return best || findNearestWaterPoint(tx, ty) || { x: tx, y: ty };
    } else {
        if (!isPointInWater(tx, ty) || isPointOnBridge(tx, ty)) return { x: tx, y: ty };
        const w = gameState.worldObjects.find(o => o.type === 'water' && tx >= o.x && tx <= o.x + o.width && ty >= o.y && ty <= o.y + o.height);
        if (!w) return findNearestLandPoint(unit, tx, ty);
        const leftDist = Math.abs(tx - w.x);
        const rightDist = Math.abs((w.x + w.width) - tx);
        const topDist = Math.abs(ty - w.y);
        const bottomDist = Math.abs((w.y + w.height) - ty);
        const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);
        if (minDist === leftDist) return { x: w.x - 3, y: clamp(unit.y, w.y, w.y + w.height) };
        if (minDist === rightDist) return { x: w.x + w.width + 3, y: clamp(unit.y, w.y, w.y + w.height) };
        if (minDist === topDist) return { x: clamp(unit.x, w.x, w.x + w.width), y: w.y - 3 };
        return { x: clamp(unit.x, w.x, w.x + w.width), y: w.y + w.height + 3 };
    }
}

function findNearestWaterPoint(x, y, maxRadius = 640, step = 32) {
    if (isPointInWater(x, y)) return { x, y };
    const samples = 24;
    for (let radius = step; radius <= maxRadius; radius += step) {
        for (let i = 0; i < samples; i++) {
            const theta = (i / samples) * Math.PI * 2;
            const px = clamp(x + Math.cos(theta) * radius, 4, GAME_CONFIG.world.width - 4);
            const py = clamp(y + Math.sin(theta) * radius, 4, GAME_CONFIG.world.height - 4);
            if (isPointInWater(px, py)) return { x: px, y: py };
        }
    }
    return null;
}

function findNearestLandPoint(unit, x, y, maxRadius = 640, step = 24) {
    const isAllowedLand = (px, py) => (!isPointInWater(px, py) || isPointOnBridge(px, py)) &&
        (typeof validateTerrainMovement !== 'function' || validateTerrainMovement(unit, px, py));

    if (isAllowedLand(x, y)) return { x, y };

    const samples = 32;
    for (let radius = step; radius <= maxRadius; radius += step) {
        for (let i = 0; i < samples; i++) {
            const theta = (i / samples) * Math.PI * 2;
            const px = clamp(x + Math.cos(theta) * radius, 4, GAME_CONFIG.world.width - 4);
            const py = clamp(y + Math.sin(theta) * radius, 4, GAME_CONFIG.world.height - 4);
            if (isAllowedLand(px, py)) return { x: px, y: py };
        }
    }

    return { x: unit.x, y: unit.y };
}

function getDropOffPointOutside(unit, building, margin = EDGE_CLEARANCE) {
    const parts = getBuildingGroundParts(building);
    if (parts) {
        const candidates = parts.flatMap(part => {
            const x = clamp(unit.x, part.x, part.x + part.width);
            const y = clamp(unit.y, part.y, part.y + part.height);
            return [{ x: part.x - margin, y }, { x: part.x + part.width + margin, y },
                { x, y: part.y - margin }, { x, y: part.y + part.height + margin }];
        });
        candidates.sort((a, b) => (a.x - unit.x) ** 2 + (a.y - unit.y) ** 2 - (b.x - unit.x) ** 2 - (b.y - unit.y) ** 2);
        const open = candidates.find(point => !parts.some(part => distanceSquaredToGroundPart(point.x, point.y, part) < margin ** 2));
        if (open) return open;
    }
    const leftDist = Math.abs(unit.x - building.x);
    const rightDist = Math.abs((building.x + building.width) - unit.x);
    const topDist = Math.abs(unit.y - building.y);
    const bottomDist = Math.abs((building.y + building.height) - unit.y);
    const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);
    if (minDist === leftDist) return { x: building.x - margin, y: clamp(unit.y, building.y, building.y + building.height) };
    if (minDist === rightDist) return { x: building.x + building.width + margin, y: clamp(unit.y, building.y, building.y + building.height) };
    if (minDist === topDist) return { x: clamp(unit.x, building.x, building.x + building.width), y: building.y - margin };
    return { x: clamp(unit.x, building.x, building.x + building.width), y: building.y + building.height + margin };
}

// Hulls need room to swing: a fleet takes up wider berths than a troop of soldiers.
// Ships keep well apart; troops are placed as far apart as the broadest among them stands.
const formationSpacing = units => units.some(unit => GAME_CONFIG.units[unit.type]?.vessel) ? 172
    : Math.max(28, ...units.map(unit => typeof getUnitSeparationDistance === 'function' ? getUnitSeparationDistance(unit) : 28));

function computeFormationOffsets(count, spacing = 24) {
    const offsets = [];
    const goldenAngle = 2.399963229728653;
    for (let i = 0; i < count; i++) {
        const r = spacing * Math.sqrt(i);
        const theta = i * goldenAngle;
        const dx = Math.cos(theta) * r;
        const dy = Math.sin(theta) * r;
        offsets.push({ dx, dy });
    }
    return offsets;
}

function isTransport(unit) {
    return unit && (unit.type === 'transportLarge' || unit.type === 'transportSmall');
}

function canEmbark(unit) {
    return !GAME_CONFIG.units[unit.type]?.vessel;
}


function scaleCost(cost, multiplier = 1) {
    const scaled = {};
    for (const [resource, amount] of Object.entries(cost || {})) {
        scaled[resource] = Math.max(0, Math.ceil(amount * multiplier));
    }
    return scaled;
}

function formatCost(cost) {
    return Object.entries(cost || {})
        .map(([resource, amount]) => `${amount} ${resource}`)
        .join(', ');
}

// Prices as icons with numbers. updateUI() marks the goods that are still missing.
function costMarkup(cost) {
    return `<span class="cost">${Object.entries(cost || {}).map(([good, amount]) =>
        `<span data-good="${good}" data-amount="${amount}"><i class="goods ${good}" role="img" aria-label="${good}"></i>${amount}</span>`).join('') || 'Free'}</span>`;
}

function rectsOverlap(a, b) {
    return !(a.x + a.width <= b.x || a.x >= b.x + b.width ||
        a.y + a.height <= b.y || a.y >= b.y + b.height);
}

function getBridgeTerrainKind(x, y) {
    if (tilemap && tilemap.isLoaded && typeof tilemap.waterKindAt === 'function') {
        return tilemap.waterKindAt(x, y);
    }
    return isPointInWater(x, y) ? 'river' : null;
}

function scanBridgeBank(centerX, centerY, axis, sign, step, maxSpan) {
    let waterDistance = 0;
    let sawLake = false;
    for (let d = step; d <= maxSpan + step; d += step) {
        const x = centerX + axis.dx * sign * d;
        const y = centerY + axis.dy * sign * d;
        if (x < 0 || y < 0 || x >= GAME_CONFIG.world.width || y >= GAME_CONFIG.world.height) {
            return { ok: false, sawLake };
        }

        const inWater = isPointInWater(x, y);
        const onBridge = isPointOnBridge(x, y);
        const kind = getBridgeTerrainKind(x, y);
        if (kind === 'lake') sawLake = true;

        if (inWater && !onBridge) {
            waterDistance = d;
            continue;
        }

        return {
            ok: waterDistance > 0,
            sawLake,
            waterDistance,
            landDistance: d
        };
    }
    return { ok: false, sawLake };
}

function buildBridgeCandidate(centerX, centerY, axis, deckWidth, bankApron, step, maxSpan) {
    const centerKind = getBridgeTerrainKind(centerX, centerY);
    if (!isPointInWater(centerX, centerY) || centerKind === 'lake' || isPointOnBridge(centerX, centerY)) {
        return { ok: false, isLake: centerKind === 'lake' };
    }

    const neg = scanBridgeBank(centerX, centerY, axis, -1, step, maxSpan);
    const pos = scanBridgeBank(centerX, centerY, axis, 1, step, maxSpan);
    const isLake = centerKind === 'lake' || neg.sawLake || pos.sawLake;
    if (!neg.ok || !pos.ok || isLake) return { ok: false, isLake };

    const waterSpan = neg.waterDistance + pos.waterDistance + step;
    if (waterSpan > maxSpan) return { ok: false, isLake: false };

    const halfDeck = deckWidth / 2;
    const startLong = axis.name === 'horizontal' ? centerX - neg.landDistance - bankApron : centerY - neg.landDistance - bankApron;
    const endLong = axis.name === 'horizontal' ? centerX + pos.landDistance + bankApron : centerY + pos.landDistance + bankApron;
    const startWide = axis.name === 'horizontal' ? centerY - halfDeck : centerX - halfDeck;
    const minLong = Math.floor(startLong / step) * step;
    const maxLong = Math.ceil(endLong / step) * step;
    const wideCells = Math.max(3, Math.ceil(deckWidth / step));
    const minWide = Math.max(0, Math.round(startWide / step) * step);
    const maxWide = minWide + wideCells * step;
    const x = axis.name === 'horizontal' ? minLong : minWide;
    const y = axis.name === 'horizontal' ? minWide : minLong;
    const width = axis.name === 'horizontal' ? maxLong - minLong : maxWide - minWide;
    const height = axis.name === 'horizontal' ? maxWide - minWide : maxLong - minLong;
    const length = axis.name === 'horizontal' ? width : height;
    const candidate = {
        ok: true,
        isLake: false,
        x,
        y,
        width,
        height,
        orientation: axis.name,
        waterSpan,
        costMultiplier: Math.max(1, Math.ceil(length / Math.max(deckWidth, step)))
    };

    return candidate;
}

// Compute an auto-sized bridge span aligned to the terrain grid.
// Returns { ok, isLake, x, y, width, height, orientation, costMultiplier }
function computeBridgeBlockAt(cx, cy) {
    const terrain = GAME_CONFIG.terrain || {};
    const step = terrain.tileSize || 32;
    const deckWidth = Math.max(step * 3, terrain.bridgeBlockSize || 160);
    const bankApron = Math.max(step, terrain.bridgeBankApron || step * 2);
    const maxSpan = Math.max(deckWidth, terrain.bridgeMaxSpan || 640);
    const centerX = Math.floor(cx / step) * step + step / 2;
    const centerY = Math.floor(cy / step) * step + step / 2;
    const axes = [
        { name: 'horizontal', dx: 1, dy: 0 },
        { name: 'vertical', dx: 0, dy: 1 }
    ];

    const scanned = axes.map(axis => buildBridgeCandidate(centerX, centerY, axis, deckWidth, bankApron, step, maxSpan));
    const candidates = scanned.filter(c => c.ok);
    const sawLake = scanned.some(c => c.isLake);

    if (candidates.length === 0) {
        return { ok: false, isLake: sawLake, x: centerX - deckWidth / 2, y: centerY - deckWidth / 2, width: deckWidth, height: deckWidth };
    }

    candidates.sort((a, b) => (a.waterSpan - b.waterSpan) || (a.width * a.height - b.width * b.height));
    const bridge = candidates[0];

    const collidesBuilding = [...gameState.buildings, ...gameState.enemyBuildings].some(b =>
        rectsOverlap(bridge, b)
    );
    const collidesObject = gameState.worldObjects.some(o =>
        (o.type === 'resource' || o.type === 'obstacle' || o.type === 'no-go' || o.type === 'noZone') &&
        rectsOverlap(bridge, o)
    );
    const collidesBridge = getBridgeWorldObjects().some(o => rectsOverlap(bridge, o));
    const withinWorld = bridge.x >= 0 && bridge.y >= 0 &&
        bridge.x + bridge.width <= GAME_CONFIG.world.width &&
        bridge.y + bridge.height <= GAME_CONFIG.world.height;

    bridge.ok = withinWorld && !collidesBuilding && !collidesObject && !collidesBridge;
    return bridge;
}
