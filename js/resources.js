// Resource-related Functions
let __resourceRatesUpdatedAt = -Infinity;
function setResourceRateText(id, value) {
    const el = document.getElementById(id);
    if (el && el.textContent !== value) el.textContent = value;
}

function updateResourceRates() {
    const now = performance.now();
    if (now - __resourceRatesUpdatedAt < 250) return;
    __resourceRatesUpdatedAt = now;
    const makeRates = () => ({ food: 0, wood: 0, stone: 0, gold: 0 });
    gameState.resourceRates = makeRates();
    gameState.p2ResourceRates = makeRates();
    const units = typeof getAllUnits === 'function' ? getAllUnits() : gameState.units;
    units.forEach(unit => {
        if (typeof isHumanFaction === 'function' && !isHumanFaction(unit)) return;
        const rates = typeof getResourceRatesForPlayer === 'function'
            ? getResourceRatesForPlayer(unit.player)
            : gameState.resourceRates;
        if (unit.state === 'gathering' && unit.gatherType && unit.gatheredAmount > 0) {
            const config = GAME_CONFIG.units[unit.type];
            rates[unit.gatherType] += config.gatherRate;
        } else if (unit.type === 'fishingBoat' && unit.state === 'fishing') {
            const config = GAME_CONFIG.units[unit.type];
            rates.food += (config.gatherRate || 2.5);
        }
    });
    const localRates = typeof getResourceRatesForPlayer === 'function'
        ? getResourceRatesForPlayer(getLocalPlayerId())
        : gameState.resourceRates;
    setResourceRateText('food-rate', localRates.food.toFixed(1));
    setResourceRateText('wood-rate', localRates.wood.toFixed(1));
    setResourceRateText('stone-rate', localRates.stone.toFixed(1));
    setResourceRateText('gold-rate', localRates.gold.toFixed(1));
}

function findNearestResource(unit, resourceType, except = []) {
     let closest = null;
     let closestDist = Infinity;
     gameState.worldObjects.forEach(obj => {
         if (obj.type === 'resource' && obj.resourceType === resourceType && obj.amount > 0 && !except.includes(obj.id)) {
             const dist = getDistance(unit, {x: obj.x + obj.width/2, y: obj.y + obj.height/2});
             if (dist < closestDist) {
                 closestDist = dist;
                 closest = obj;
             }
         }
     });
     return closest;
}

// How far a resource is used up, in steps the eye can follow: 0 untouched to 3 nearly gone.
function resourceStage(object) {
    const share = object.amount / (object.fullAmount || object.amount);
    return object.type !== 'resource' || !(share < 0.85) ? 0 : share > 0.58 ? 1 : share > 0.3 ? 2 : 3;
}

// Take a load away. The rock gets smaller, and its workers step closer.
function takeFromResource(resource, load) {
    const before = resourceStage(resource);
    resource.amount = Math.max(0, resource.amount - load);
    if (resource.amount > 0 && resourceStage(resource) === before) return;
    if (!SOLID_SHARE[resource.spriteName] || (resource.amount > 0 && !solidWears(resource))) return;
    clearSolid(resource);
    for (const unit of getAllUnits()) if (unit.workSpotOf === resource.id) unit.workSpotOf = null;
}

// Once a tree or mine is spent, its workers go on to the next one near it.
const NEXT_RESOURCE_RANGE = 1400;
function moveToNextResource(unit, spent, type) {
    if (spent.species && Wildlife.nextHunt(unit, spent)) return true;
    const from = { x: spent.x + spent.width / 2, y: spent.y + spent.height / 2 }, next = findNearestResource(from, type);
    Object.assign(unit, { workSpotOf: null, gatherOffset: null, gatherPath: null, gatherPathTimer: 0, gatherPathFailed: false, gatherPathFailCount: 0, gatherPathRetryDelay: 0, atWork: false });
    if (!next || getDistance(from, { x: next.x + next.width / 2, y: next.y + next.height / 2 }) > NEXT_RESOURCE_RANGE) {
        Object.assign(unit, { state: 'idle', targetResource: null });
        return false;
    }
    Object.assign(unit, { state: 'gathering', targetResource: next, gatherType: type });
    return true;
}

// These dimensions define the draw area, while placementWidth/placementHeight
// provide a compact interaction footprint for transparent 256px art. Using
// one fixed 30-50px box made the newer resources look incorrectly small.
const RESOURCE_VARIANTS = {
    food: [
        { spriteName: 'food1', variant: 'berry-bush', width: 84, height: 84, amountRange: [900, 1700] },
        { spriteName: 'food2', variant: 'crop-field', width: 126, height: 108, amountRange: [1300, 2400] },
        { spriteName: 'food3', variant: 'fruit-tree', width: 120, height: 126, amountRange: [1200, 2200] },
        { spriteName: 'food4', variant: 'grain-field', width: 138, height: 114, amountRange: [1500, 2700] },
        { spriteName: 'food5', variant: 'mushroom-patch', width: 108, height: 96, amountRange: [800, 1600] }
    ],
    wood: [
        { spriteName: 'wood1', variant: 'broadleaf-tree', width: 126, height: 126, amountRange: [300, 500] },
        { spriteName: 'wood2', variant: 'pine-tree', width: 96, height: 150, amountRange: [300, 450] },
        { spriteName: 'wood3', variant: 'autumn-tree', width: 126, height: 126, amountRange: [300, 500] },
        { spriteName: 'wood4', variant: 'broadleaf-tree', width: 126, height: 126, amountRange: [300, 500] }
    ],
    stone: [
        { spriteName: 'stone1', variant: 'large-stone-outcrop', width: 132, height: 126, amountRange: [1300, 2400] },
        { spriteName: 'stone2', variant: 'stone-quarry', width: 150, height: 132, amountRange: [1500, 2800] }
    ],
    gold: [
        { spriteName: 'gold1', variant: 'metal-vein', width: 120, height: 102, amountRange: [1300, 2400] },
        { spriteName: 'gold2', variant: 'large-metal-crystal', width: 138, height: 126, amountRange: [1600, 3000] }
    ]
};

function chooseResourceVariant(resourceType) {
    const variants = RESOURCE_VARIANTS[resourceType] || [];
    return variants[Math.floor(Math.random() * variants.length)] || {
        spriteName: null,
        variant: resourceType,
        width: 50,
        height: 50,
        amountRange: [800, 1600]
    };
}

function getWorldObjectPlacementRect(obj) {
    const scale = obj.type === 'decoration' ? 0.42 : 0.58;
    const width = Math.max(32, Math.round(obj.placementWidth || obj.width * scale));
    const height = Math.max(32, Math.round(obj.placementHeight || obj.height * scale));
    return {
        x: obj.x + (obj.width - width) / 2,
        y: obj.y + (obj.height - height) / 2,
        width,
        height
    };
}

function isOpenGround(x, y) {
    if (typeof Terrain === 'undefined' || !Terrain.active()) return true;
    return Terrain.isReachable(x, y) && Terrain.roadDistance(x, y) > 130 && !Terrain.thornNear(x, y, 85);
}

function placementRectsOverlap(a, b) {
    return a.x + a.width > b.x && a.x < b.x + b.width &&
        a.y + a.height > b.y && a.y < b.y + b.height;
}

function createResourceNode(resourceType, variant, x, y, amount) {
    const { width, height, spriteName } = variant;
    const placement = getWorldObjectPlacementRect({ type: 'resource', width, height, x, y });
    return {
        id: generateId(), type: 'resource', resourceType, resourceVariant: variant.variant,
        amount, fullAmount: amount, width, height, placementWidth: placement.width, placementHeight: placement.height,
        x, y, color: '#696969', spriteName
    };
}

function addStartingResources() {
    // Every town starts on level ground with open land on both sides of its gate.
    const offsets = [ ['food', -300, 560], ['wood', 300, 560], ['stone', -640, 330], ['gold', 640, 330] ];
    for (const town of getAllBuildings().filter(building => building.type === 'town-center')) {
        for (const [type, dx, dy] of offsets) {
            const variant = RESOURCE_VARIANTS[type][0];
            const x = town.x + (town.width - variant.width) / 2 + dx;
            const y = town.y + (town.height - variant.height) / 2 + dy;
            gameState.worldObjects.push(createResourceNode(type, variant, x, y, variant.amountRange[0]));
        }
    }
}

// Randomly scatter resources across the map with sprite variety per category
function scatterResourcesAcrossWorld(options = {}) {
    const {
        foodCount = 192,
        woodCount = 324,
        stoneCount = 96,
        goldCount = 96,
        minSpacing = 24
    } = options;

    const placed = gameState.worldObjects.filter(object => object.type === 'resource');
    const tryPlace = (resourceType, count) => {
        let attempts = 0;
        const maxAttempts = count * 75;
        while (count > 0 && attempts < maxAttempts) {
            attempts++;
            const variant = chooseResourceVariant(resourceType);
            const { width, height } = variant;
            const placementRect = getWorldObjectPlacementRect({ type: 'resource', width, height, x: 0, y: 0 });
            const grove = resourceType === 'wood' && typeof Terrain !== 'undefined' && Terrain.active() &&
                Terrain.decorationPosition(width, height);
            const x = Math.floor(grove ? grove.x : Math.random() * (GAME_CONFIG.world.width - width));
            const y = Math.floor(grove ? grove.y : Math.random() * (GAME_CONFIG.world.height - height));
            // Reject if outside circular map radius
            const cx = GAME_CONFIG.world.width / 2;
            const cy = GAME_CONFIG.world.height / 2;
            if (Math.hypot(x + width / 2 - cx, y + height / 2 - cy) > GAME_CONFIG.world.radius) continue;
            // Reject if any part overlaps water (supports lakes/rivers)
            if (!isRectOnLand(x, y, width, height)) continue;
            // Reject spots no worker can walk to, and the middle of a road
            if (!isOpenGround(x + width / 2, y + height / 2)) continue;
            // Reject if it would stand in a building or block the way round it
            const overlapsBuilding = [...gameState.buildings, ...gameState.enemyBuildings].some(b => (
                x + width > b.x - 48 && x < b.x + b.width + 48 && y + height > b.y - 48 && y < b.y + b.height + 48
            ));
            if (overlapsBuilding) continue;
            // Reject if overlapping units (with a buffer)
            const overlapsUnit = [...gameState.units, ...gameState.enemyUnits].some(u => (
                Math.hypot((x + width/2) - u.x, (y + height/2) - u.y) < minSpacing + width * 0.6
            ));
            if (overlapsUnit) continue;
            // Reject if too close to another resource
            placementRect.x += x;
            placementRect.y += y;
            const overlapsResource = placed.some(r => placementRectsOverlap(
                placementRect,
                getWorldObjectPlacementRect(r)
            ));
            if (overlapsResource) continue;

            const amount = Math.floor(variant.amountRange[0] +
                Math.random() * (variant.amountRange[1] - variant.amountRange[0] + 1));
            const obj = createResourceNode(resourceType, variant, x, y, amount);
            gameState.worldObjects.push(obj);
            placed.push(obj);
            count--;
        }
    };

    tryPlace('food', foodCount);
    tryPlace('wood', woodCount);
    tryPlace('stone', stoneCount);
    tryPlace('gold', goldCount);
}

// Randomly scatter environmental decorations (bushes/trees) across land
function scatterDecorationsAcrossWorld(options = {}) {
    const {
        count = 360,
        minSpacing = 18
    } = options;

    const bushSprites = ['bush1','bush2','bush3','bush4'];
    const treeSprites = ['tree1','tree2','tree3'];
    const placed = [];

    const DECOR_SCALE = 3;
    const DECOR_VARIATION_MIN = 1;
    const DECOR_VARIATION_MAX = 2;
    const sizeFor = (name) => {
        // Keep the established visual scale, then vary each instance so the
        // forest does not read as a repeated stamp. The same rule applies to
        // bushes and trees.
        const base = name.startsWith('tree') ? { w: 40, h: 56 } : { w: 28, h: 24 };
        const variation = DECOR_VARIATION_MIN +
            Math.random() * (DECOR_VARIATION_MAX - DECOR_VARIATION_MIN);
        return {
            w: Math.max(1, Math.floor(base.w * DECOR_SCALE * variation)),
            h: Math.max(1, Math.floor(base.h * DECOR_SCALE * variation)),
            scale: variation
        };
    };

    const placeDecorations = (spriteNames, targetCount) => {
        let placedForGroup = 0;
        let attempts = 0;
        const maxAttempts = Math.max(1, targetCount * 100);
        while (placedForGroup < targetCount && attempts < maxAttempts) {
            attempts++;
            const sprite = spriteNames[Math.floor(Math.random() * spriteNames.length)];
        const { w, h, scale } = sizeFor(sprite);
        const candidate = options.positionFor?.(w, h);
        const x = Math.floor(candidate?.x ?? Math.random() * Math.max(1, GAME_CONFIG.world.width - w));
        const y = Math.floor(candidate?.y ?? Math.random() * Math.max(1, GAME_CONFIG.world.height - h));

        // Reject if outside circular map radius
        const cx = GAME_CONFIG.world.width / 2;
        const cy = GAME_CONFIG.world.height / 2;
        if (Math.hypot(x + w / 2 - cx, y + h / 2 - cy) > GAME_CONFIG.world.radius) continue;

        // Avoid water (reject if any sampled point is in water)
        if (!isRectOnLand(x, y, w, h) || !isOpenGround(x + w / 2, y + h / 2)) continue;
        // Avoid buildings
        const overlapsBuilding = [...gameState.buildings, ...gameState.enemyBuildings].some(b => (
            x + w > b.x - 32 && x < b.x + b.width + 32 && y + h > b.y - 32 && y < b.y + b.height + 32
        ));
        if (overlapsBuilding) continue;
        // Avoid units (with a small buffer)
        const overlapsUnit = [...gameState.units, ...gameState.enemyUnits].some(u => (
            Math.hypot((x + w/2) - u.x, (y + h/2) - u.y) < minSpacing + w * 0.3
        ));
        if (overlapsUnit) continue;
        // Avoid tight overlap with other decorations/resources
        const placementRect = getWorldObjectPlacementRect({ type: 'decoration', width: w, height: h, x, y });
        const overlapsOther = gameState.worldObjects.some(o => (
            (o.type === 'resource' || o.type === 'decoration') &&
            placementRectsOverlap(placementRect, getWorldObjectPlacementRect(o))
        ));
        if (overlapsOther) continue;

        const obj = {
            id: generateId(),
            type: 'decoration',
            width: w,
            height: h,
            placementWidth: placementRect.width,
            placementHeight: placementRect.height,
            x,
            y,
            sizeScale: +scale.toFixed(3),
            color: '#3b6b2a',
            spriteName: sprite // resources/<sprite>.png or decorations/<sprite>.png
            };
            gameState.worldObjects.push(obj);
            placed.push(obj);
            placedForGroup++;
        }
    };

    // Trees have larger footprints and otherwise lose the random placement
    // race as the map fills. Reserve 40% for trees so both resource families
    // remain visible at the increased density.
    const treeCount = Math.round(count * 0.4);
    placeDecorations(treeSprites, treeCount);
    placeDecorations(bushSprites, count - treeCount);
}

// Builders clear the shrubs and trees that nobody harvests before they lay a foundation.
function clearDecorations(building, margin = 24) {
    if (typeof Terrain !== 'undefined') Terrain.uproot(building);
    const kept = gameState.worldObjects.filter(object => (object.type !== 'decoration' && !(object.species && object.amount === 0)) ||
        object.x + object.width / 2 < building.x - margin || object.x + object.width / 2 > building.x + building.width + margin ||
        object.y + object.height / 2 < building.y - margin || object.y + object.height / 2 > building.y + building.height + margin);
    if (kept.length !== gameState.worldObjects.length) gameState.worldObjects = kept;
}

// Felled trees, empty mines and picked bones leave the ground free.
function occupiesGround(object) {
    return object.type === 'obstacle' || (object.type === 'resource' && object.amount !== 0);
}

// Ensure resources and decorations never end up in water; relocate if possible, remove otherwise
function enforceLandForWorldObjects(options = {}) {
    const {
        maxRelocateTries = 60,
        stepRadius = 16,
        angleSamples = 24,
        types = ['resource', 'decoration']
    } = options;

    const objs = gameState.worldObjects.filter(o => types.includes(o.type));
    const others = (target) => gameState.worldObjects.filter(o => o !== target && (o.type === 'resource' || o.type === 'decoration'));

    const overlapsRect = (ax, ay, aw, ah, b) => (
        ax + aw > b.x && ax < b.x + b.width && ay + ah > b.y && ay < b.y + b.height
    );

    for (const o of objs) {
        if (isRectOnLand(o.x, o.y, o.width, o.height)) continue;
        // Try to relocate near current position toward nearest land
        let relocated = false;
        // Seed: try small inward nudges first
        for (let rTry = 0; rTry < maxRelocateTries && !relocated; rTry++) {
            const radius = stepRadius * (1 + Math.floor(rTry / angleSamples));
            const k = rTry % angleSamples;
            const theta = (k / angleSamples) * Math.PI * 2;
            const nx = Math.max(0, Math.min(GAME_CONFIG.world.width - o.width, Math.floor(o.x + Math.cos(theta) * radius)));
            const ny = Math.max(0, Math.min(GAME_CONFIG.world.height - o.height, Math.floor(o.y + Math.sin(theta) * radius)));
            if (!isRectOnLand(nx, ny, o.width, o.height)) continue;
            // Avoid buildings
            const collidesBuilding = [...gameState.buildings, ...gameState.enemyBuildings].some(b => overlapsRect(nx, ny, o.width, o.height, b));
            if (collidesBuilding) continue;
            // Avoid units (approx via center distance)
            const centerX = nx + o.width / 2, centerY = ny + o.height / 2;
            const nearUnit = [...gameState.units, ...gameState.enemyUnits].some(u => Math.hypot(centerX - u.x, centerY - u.y) < 16);
            if (nearUnit) continue;
            // Avoid overlap with other resources/decorations
            const collidesOther = others(o).some(b => overlapsRect(nx, ny, o.width, o.height, b));
            if (collidesOther) continue;
            // Place here
            o.x = nx; o.y = ny;
            relocated = true;
        }
        if (!relocated) {
            // Remove object if we cannot safely relocate
            const idx = gameState.worldObjects.indexOf(o);
            if (idx >= 0) gameState.worldObjects.splice(idx, 1);
        }
    }
}
