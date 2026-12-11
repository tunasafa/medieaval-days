const GAME_CONFIG = {
    canvas: { width: 5000, height: 2500 },
    battlefieldView: {
        heading: 45,
        elevation: 42,
        minElevation: 39,
        maxElevation: 84,
        fitWidth: 1780,
        fitHeight: 1160,
        overviewScale: 0.56,
        inspectionZoom: 1.55
    },
    minimap: { width: 200, height: 200 },
    world: { width: 16000, height: 16000, radius: 8000, numPlayers: 3, enemyCount: 2 },
    multiplayer: {
        signalUrl: 'wss://medieaval-days-signal.onrender.com'
    },
    limits: {
        unitsPerPlayer: 200,
        unitsPerComputer: 120,
        trainingQueue: 20
    },
    production: {
        'town-center': ['villager'],
        barracks: ['militia', 'warrior', 'axeman'],
        archeryRange: ['archer', 'crossbowman'],
        craftery: ['ballista', 'catapult'],
        navy: ['fishingBoat', 'transportLarge', 'warship']
    },
    pathfinding: {
        cellSize: 32,
        maxSearchCells: 30000,
        cacheClusterCells: 8,
        cacheMaxEntries: 300,
        shorelineHardClearanceCells: 3,
        shorelinePreferredClearanceCells: 7,
        shorelineCostWeight: 14,
        shipShorelinePreferredClearanceCells: 4,
        shipShorelineCostWeight: 3
    },
    construction: {
        minWorkers: 1,
        maxWorkers: 4,
        workRange: 30
    },
    enemyFactions: [
        { id: 'enemy-1', name: 'Iron Host', assetFolder: 'enemy', color: '#e35f44' },
        { id: 'enemy-2', name: 'Sun Emirate', assetFolder: 'desert', color: '#f2b84b' },
        { id: 'enemy-3', name: 'Night Court', assetFolder: 'gothic_vampiric', color: '#b45cff' },
        { id: 'enemy-4', name: 'Warlike Clan', assetFolder: 'jagged_warlike', color: '#4cc7d9' }
    ],
    // Terrain/water tuning. terrain.tileSize is the logical water-mask resolution
    // that all gameplay reads; bridgeBlockSize is kept independent so bridge
    // footprints stay the same size regardless of how fine the mask gets.
    terrain: {
        tileSize: 32,          // logical water-mask resolution in world units
        bridgeBlockSize: 128,  // bridge lane width, decoupled from tileSize
        bridgeBankApron: 64,   // land overlap on each bank so paths connect cleanly
        bridgeMaxSpan: 960,    // maximum river width one bridge placement can cross
        contourStep: 32,       // marching-squares sampling step for the drawn coast
        maxWaterDepth: 3       // number of depth bands for shading
    },
    units: {
        villager: {
            cost: { food: 50 },
            health: 25,
            maxHealth: 25,
            speed: 1.5,
            attackRange: 0,
            attack: 2,
            gatherRate: 3,
            buildTime: 25
        },
        militia: {
            cost: { food: 60, gold: 20 },
            health: 40,
            maxHealth: 40,
            attack: 6,
            speed: 1.2,
            attackRange: 30,
            buildTime: 21
        },
    archer: {
            cost: { wood: 25, gold: 45 },
            health: 30,
            maxHealth: 30,
            attack: 4,
            speed: 1.0,
            attackRange: 480,
            buildTime: 35
        },
        crossbowman: {
            cost: { wood: 35, gold: 65 },
            health: 35,
            maxHealth: 35,
            attack: 5,
            speed: 1.0,
            attackRange: 600,
            buildTime: 40
        },
        axeman: {
            cost: { food: 60, gold: 75 },
            health: 100,
            maxHealth: 100,
            attack: 10,
            speed: 1.8,
            attackRange: 25,
            buildTime: 45
        },
        warrior: {
            cost: { food: 80, gold: 40 },
            health: 60,
            maxHealth: 60,
            attack: 8,
            speed: 1.3,
            attackRange: 30,
            buildTime: 35
        },
    catapult: {
            cost: { wood: 200, gold: 200 },
            requiresLargeGate: true,
            health: 150,
            maxHealth: 150,
            attack: 40,
            speed: 0.8,
            attackRange: 960,
            buildTime: 60
        },
        ballista: {
            cost: { wood: 120, gold: 150 },
            requiresLargeGate: true,
            health: 80,
            maxHealth: 80,
            attack: 25,
            speed: 0.9,
            attackRange: 780,
            buildTime: 50
        },
        transportSmall: {
            cost: { wood: 120 },
            health: 120,
            maxHealth: 120,
            attack: 0,
            speed: 1.2,
            attackRange: 0,
            buildTime: 35,
            vessel: true,
            capacity: 4
        },
        transportLarge: {
            cost: { wood: 220 },
            health: 200,
            maxHealth: 200,
            attack: 0,
            speed: 1.5,
            attackRange: 0,
            buildTime: 50,
            vessel: true,
            capacity: 8
        },
    warship: {
            cost: { wood: 220, gold: 120 },
            health: 220,
            maxHealth: 220,
            attack: 18,
            speed: 1.4,
            attackRange: 640,
            reloadMs: 2400,
            blastRadius: 64,
            buildTime: 55,
            vessel: true
        },
    fishingBoat: {
            cost: { wood: 90 },
            health: 110,
            maxHealth: 110,
            attack: 0,
            speed: 1.5,
            attackRange: 0,
            buildTime: 30,
            vessel: true,
            gatherRate: 2.5
        }
    },
    buildings: {
        townCenter: {
            cost: { wood: 400, stone: 300 },
            health: 2400,
            maxHealth: 2400,
            buildTime: 120,
            width: 740,
            height: 640
        },
        house: {
            cost: { wood: 25 },
            health: 550,
            maxHealth: 550,
            buildTime: 18,
            population: 5,
            width: 180,
            height: 156
        },
        barracks: {
            cost: { wood: 175 },
            health: 1200,
            maxHealth: 1200,
            buildTime: 45,
            width: 288,
            height: 244
        },
        archeryRange: {
            cost: { wood: 150 },
            health: 1000,
            maxHealth: 1000,
            buildTime: 40,
            width: 320,
            height: 262
        },
        craftery: {
            cost: { wood: 200, stone: 100 },
            health: 1500,
            maxHealth: 1500,
            buildTime: 50,
            width: 284,
            height: 234
        },
        blacksmith: {
            cost: { wood: 150, gold: 100 },
            health: 1200,
            maxHealth: 1200,
            buildTime: 45,
            width: 268,
            height: 230
        },
        university: {
            cost: { wood: 200, stone: 150 },
            health: 1400,
            maxHealth: 1400,
            buildTime: 55,
            width: 322,
            height: 280
        },
        navy: {
            cost: { wood: 200, stone: 50 },
            health: 1000,
            maxHealth: 1000,
            buildTime: 45,
            width: 300,
            height: 250
        },
        defenseTower: {
            cost: { wood: 70, stone: 80 },
            health: 500, maxHealth: 500, buildTime: 38,
            width: 110, height: 110, capacity: 4,
            attackRange: 540, reloadMs: 1800, projectileDamage: 6, crewDamage: 3, firingHeight: 74
        },
        cityWall: { cost: { wood: 5, stone: 12 }, health: 460, maxHealth: 460, buildTime: 9, width: 160, height: 40 },
        smallGate: { health: 460, maxHealth: 460 },
        largeGate: { health: 460, maxHealth: 460 },
        bridge: {
            cost: { wood: 15, stone: 5 },
            health: 200,
            maxHealth: 200,
            width: 32,
            height: 32
        }
    },
    worldObjects: {
        berryBush: { type: 'resource', resourceType: 'food', amount: 100, width: 84, height: 84, color: '#8B0000' },
        tree: { type: 'resource', resourceType: 'wood', amount: 150, width: 126, height: 126, color: '#228B22' },
        stoneMine: { type: 'resource', resourceType: 'stone', amount: 100, width: 132, height: 126, color: '#A9A9A9' },
        goldMine: { type: 'resource', resourceType: 'gold', amount: 100, width: 120, height: 102, color: '#FFD700' },
        rock: { type: 'obstacle', width: 30, height: 30, color: '#696969' },
        water: { type: 'water', width: 1200, height: 100, color: '#47ABA9' },
        lake: { type: 'water', width: 1000, height: 800, color: '#3A9391' },
    }
};

function getBattlefieldZoomRange(width = GAME_CONFIG.canvas.width, height = GAME_CONFIG.canvas.height) {
    if (typeof RiverValley === 'undefined' || !RiverValley.active()) return { min: 0.5, max: 2 };
    const view = GAME_CONFIG.battlefieldView;
    const fit = Math.min(width / view.fitWidth, height / view.fitHeight);
    return {
        min: fit * view.overviewScale,
        max: Math.max(view.inspectionZoom, fit * 1.35)
    };
}

// Natural water palette. Index 0 is shallow shore water through 3 deep water.
// The renderer uses broad animated bands, not high-frequency dither.
const WATER_PALETTE = [
    { primary: [99, 151, 134], secondary: [109, 159, 144], specular: [164, 207, 183] },
    { primary: [67, 130, 127], secondary: [75, 141, 135], specular: [137, 190, 172] },
    { primary: [53, 109, 119], secondary: [55, 121, 129], specular: [115, 170, 172] },
    { primary: [44, 91, 107],  secondary: [45, 98, 116],  specular: [96, 142, 147] }
];

// Shore band colours: foam and sand tones used along the smoothed coastline.
const SHORE_PALETTE = {
    foam: [210, 234, 228],
    wetSand: [143, 133, 95],
    drySand: [182, 170, 121]
};
