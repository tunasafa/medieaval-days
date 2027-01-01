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
    world: { width: 20000, height: 15360, numPlayers: 3, enemyCount: 2 },
    multiplayer: {
        signalUrl: 'wss://medieaval-days-signal.onrender.com'
    },
    limits: {
        unitsPerPlayer: 200,
        trainingQueue: 20
    },
    production: {
        'town-center': ['villager'],
        barracks: ['militia', 'warrior', 'axeman', 'elite'],
        archeryRange: ['archer', 'crossbowman'],
        stable: ['cavalry'],
        craftery: ['ballista', 'catapult', 'vehicle'],
        shrine: ['priest'],
        navy: ['fishingBoat', 'transportLarge', 'warship']
    },
    pathfinding: {
        cellSize: 32,
        maxSearchCells: 320000,                 // every cell of the largest map
        cellsPerStep: 4000,                     // searched per simulation step before attackers wait their turn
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
        { id: 'enemy-1', name: 'Ferrgard', assetFolder: 'enemy', color: '#e35f44' },
        { id: 'enemy-2', name: 'Shamsar', assetFolder: 'desert', color: '#3fa845' },
        { id: 'enemy-3', name: 'Noctharn', assetFolder: 'gothic_vampiric', color: '#b45cff' },
        { id: 'enemy-4', name: 'Skarnvik', assetFolder: 'jagged_warlike', color: '#f0a92e' }
    ],
    // Terrain/water tuning. terrain.tileSize is the logical water-mask resolution
    // that all gameplay reads; bridgeBlockSize is kept independent so bridge
    // footprints stay the same size regardless of how fine the mask gets.
    terrain: {
        tileSize: 32,          // logical water-mask resolution in world units
        bridgeBlockSize: 128,  // bridge lane width, decoupled from tileSize
        bridgeBankApron: 64,   // land overlap on each bank so paths connect cleanly
        bridgeMaxSpan: 960     // maximum river width one bridge placement can cross
    },
    // What every player begins with, in every kind of match.
    startingResources: { food: 300, wood: 250, stone: 125, gold: 100 },
    // Computer kingdoms, in one choice: how hard they press (AIManager, js/ai.js) and how cleverly they play (js/wits.js).
    // Their soldiers are as strong as anybody's.
    //   peaceMs   before their first wave; waveMs: the time between waves
    //   men       soldiers in the first wave, more: how many join with every minute after it, most: in any wave
    //             (one computer's; several share the work, see launchWave in js/ai.js)
    //   growth    how fast waves turn to stronger troops
    //   units     the most soldiers a kingdom keeps
    //   workers   the most they keep; workers gather real goods, and everything below is paid with those
    //   study     the shortest time between two inventions, new days or new buildings
    //   rebuild   put up again what was torn down; `extras` more than they began with; arms: better weapons too
    //   schemes   storms, droughts, the witch and the free villages
    //   goal      go for the goal of the match, with this many soldiers
    //   aim       march on the nearest rival, or on the one that is easiest to beat
    //   counter   choose troops against those they have seen; muster: gather before the attack; guard: come home to defend
    //   raid      send riders against fields and workers; retreat: break off a lost fight
    difficulties: {
        easy: { name: 'Easy', peaceMs: 360000, waveMs: 120000, men: 3, more: 0.6, most: 14, growth: 0.6, units: 60, workers: 0, study: Infinity,
            note: 'Six minutes of peace, then a small attack every two minutes. They only march straight at you.' },
        medium: { name: 'Medium', peaceMs: 240000, waveMs: 90000, men: 4, more: 1, most: 24, growth: 1, units: 120, workers: 5, study: 150000, rebuild: true, schemes: true, goal: 8, aim: 'near',
            note: 'Four minutes of peace, then attacks that keep growing. They farm, build and invent at an easy pace.' },
        hard: { name: 'Hard', peaceMs: 180000, waveMs: 60000, men: 4, more: 1.2, most: 36, growth: 1.4, units: 120, workers: 11, study: 60000, rebuild: true, extras: ['defenseTower', 'farm', 'house', 'defenseTower', 'farm', 'house', 'defenseTower'],
            schemes: true, goal: 18, arms: true, aim: 'weak', counter: true, muster: true, guard: true, raid: true, retreat: true,
            note: 'Three minutes of peace, then an attack every minute, soon large. They counter your troops, raid your fields and develop fast.' }
    },
    defaultDifficulty: 'medium',
    // What wins the match (js/goals.js). The last palace standing always wins too. `need` is in minutes, by length.
    goals: {
        palaces: { name: 'Last palace', note: 'Bring down every rival palace.' },
        hill: { name: 'Hold the hill', need: { short: 3, normal: 5, long: 8 }, note: 'Keep soldiers on the Moot Hill, alone, for {n} minutes in all.' },
        villages: { name: 'Village friend', need: { short: 4, normal: 7, long: 12 }, note: 'Be the friend of more than half the free villages for {n} minutes in all.' },
        renown: { name: 'Most renown', need: { short: 15, normal: 30, long: 50 }, note: 'Have the most renown after {n} minutes. Won fights, new days and village friends earn it.' }
    },
    defaultGoal: 'palaces',
    matchLengths: { short: 'Short', normal: 'Normal', long: 'Long' },
    // Who stands with whom when a friend plays along (js/goals.js).
    alliances: {
        none: { name: 'Everyone for themselves' },
        friends: { name: 'You and your friend together' },
        versus: { name: 'You two against all computers united' }
    },
    // Battlefields. js/terrain.js holds the recipe for each id. Colours are the
    // ones used on the minimap and the map picker.
    maps: {
        'river-valley': { name: 'River Valley', climate: 'temperate', wildlife: ['deer', 'boar'], note: 'Green hills split by a forked river. Bridge it where the roads meet the water.' },
        'red-canyon': { name: 'Red Canyon', climate: 'canyon', wildlife: ['bison', 'bighorn'], note: 'Stepped mesas above a deep river gorge. Few ways down.' },
        'frost-peaks': { name: 'Frost Peaks', climate: 'alpine', wildlife: ['reindeer', 'snowBear'], note: 'A snowbound massif with narrow passes and cold lakes.' },
        'emerald-isles': { name: 'Emerald Isles', climate: 'coast', wildlife: ['tortoise', 'peafowl'], note: 'Home islands joined by causeways. Fleets decide it.' },
        'dune-sea': { name: 'Dune Sea', climate: 'desert', wildlife: ['gazelle', 'ostrich'], note: 'Open dunes, rock outcrops and a handful of oases.' },
        'blackwood-moor': { name: 'Blackwood Moor', climate: 'moor', wildlife: ['moose', 'aurochs'], note: 'Dark woods, winding water and old granite tors.' },
        'great-waterfall': { name: 'Great Waterfall', climate: 'highland', wildlife: ['ibex', 'chamois'], note: 'A great fall pours off a high plateau into a lake. The river below has no bridges: build your own.' },
        volcano: { name: 'Volcano', climate: 'volcanic', wildlife: ['goat', 'mouflon'], note: 'Lava wells up in the crater and runs down every side of the mountain. Ridges between the flows lead up to flat shelves you can build on. Old cold flows can be crossed; live lava cannot. The gold lies near the heat.' },
        'sunken-ruins': { name: 'Sunken Ruins', climate: 'ruins', wildlife: ['buffalo', 'junglefowl'], note: 'A drowned city of canals, old streets and colonnades. Bridge the canals to reach your rivals.' },
        'autumn-forest': { name: 'Autumn Forest', climate: 'autumn', wildlife: ['brownBear', 'wapiti'], note: 'Deep red and gold woods cut by a river with no bridges. Fell your own way through and build your own crossings.' },
        fjords: { name: 'Fjords', climate: 'fjord', wildlife: ['muskox', 'capercaillie'], note: 'High country cut by long arms of the sea. Ships can land troops far inland.' },
        // Four lands round an inland sea. Each town starts on its own land; only ships cross.
        mediterranean: { name: 'Mediterranean', climate: 'mediterranean', wildlife: ['wildHorse', 'pheasant'], note: 'Four warm lands round an inland sea, none joined to another. Build a harbour: only ships can carry an army across.',
            sites: { 2: [[0.6, 0.58], [-0.6, -0.58]], 3: [[0.6, 0.58], [-0.6, 0.58], [-0.6, -0.58]], 4: [[0.6, 0.58], [-0.6, 0.58], [-0.6, -0.58], [0.6, -0.58]],
                5: [[0.6, 0.58], [-0.6, 0.58], [-0.6, -0.58], [0.36, -0.74], [0.86, -0.46]] } }
    },
    // Game animals. Speeds are steps per tick, as for units: a villager does 1.5 and
    // cavalry 2.3. `wind` is how many seconds an animal can run flat out before it
    // slows to `tired`. Those with an attack turn on whoever wounds them.
    // `wary` is how close people may come, `herd` how many keep together.
    wildlife: {
        deer: { name: 'Red deer', plural: 'Red deer', health: 30, food: 220, walk: 0.5, run: 2.1, tired: 1.3, wind: 6, wary: 190, herd: [4, 6], count: 36, radius: 20 },
        boar: { name: 'Wild boar', plural: 'Wild boar', health: 48, food: 260, walk: 0.45, run: 1.75, tired: 1.25, wind: 6, wary: 110, herd: [1, 3], count: 20, radius: 18, attack: 4 },
        bison: { name: 'Bison', plural: 'Bison', health: 120, food: 620, walk: 0.4, run: 1.65, tired: 1.2, wind: 7, wary: 130, herd: [4, 7], count: 30, radius: 28, attack: 9 },
        bighorn: { name: 'Bighorn sheep', plural: 'Bighorn sheep', health: 36, food: 200, walk: 0.45, run: 1.95, tired: 1.3, wind: 6, wary: 180, herd: [3, 5], count: 27, radius: 18 },
        reindeer: { name: 'Reindeer', plural: 'Reindeer', health: 38, food: 260, walk: 0.5, run: 1.9, tired: 1.3, wind: 7, wary: 170, herd: [5, 8], count: 39, radius: 20 },
        snowBear: { name: 'Snow bear', plural: 'Snow bears', health: 130, food: 480, walk: 0.5, run: 1.7, tired: 1.2, wind: 6, wary: 0, herd: [1, 1], count: 12, radius: 27, attack: 12 },
        tortoise: { name: 'Giant tortoise', plural: 'Giant tortoises', health: 80, food: 240, walk: 0.16, run: 0.3, tired: 0.2, wind: 8, wary: 60, herd: [1, 3], count: 21, radius: 18, armor: 2 },
        peafowl: { name: 'Peafowl', plural: 'Peafowl', health: 14, food: 90, walk: 0.35, run: 1.75, tired: 1.2, wind: 4, wary: 130, herd: [3, 6], count: 36, radius: 13 },
        gazelle: { name: 'Gazelle', plural: 'Gazelles', health: 24, food: 150, walk: 0.5, run: 2.45, tired: 1.65, wind: 8, wary: 210, herd: [5, 8], count: 42, radius: 16 },
        ostrich: { name: 'Ostrich', plural: 'Ostriches', health: 42, food: 260, walk: 0.5, run: 2.6, tired: 1.7, wind: 9, wary: 190, herd: [2, 4], count: 21, radius: 18 },
        moose: { name: 'Moose', plural: 'Moose', health: 100, food: 520, walk: 0.45, run: 1.85, tired: 1.3, wind: 6, wary: 140, herd: [1, 2], count: 20, radius: 26, attack: 9 },
        aurochs: { name: 'Aurochs', plural: 'Aurochs', health: 125, food: 600, walk: 0.4, run: 1.5, tired: 1.15, wind: 6, wary: 100, herd: [3, 5], count: 24, radius: 27, attack: 10 },
        ibex: { name: 'Alpine ibex', plural: 'Ibex', health: 40, food: 240, walk: 0.45, run: 2, tired: 1.35, wind: 7, wary: 170, herd: [3, 6], count: 30, radius: 19 },
        goat: { name: 'Wild goat', plural: 'Wild goats', health: 30, food: 180, walk: 0.45, run: 1.9, tired: 1.3, wind: 6, wary: 150, herd: [3, 6], count: 33, radius: 17 },
        buffalo: { name: 'Water buffalo', plural: 'Water buffalo', health: 130, food: 640, walk: 0.38, run: 1.5, tired: 1.15, wind: 6, wary: 90, herd: [3, 5], count: 24, radius: 28, attack: 10 },
        brownBear: { name: 'Brown bear', plural: 'Brown bears', health: 125, food: 460, walk: 0.5, run: 1.75, tired: 1.2, wind: 6, wary: 0, herd: [1, 1], count: 12, radius: 26, attack: 12 },
        muskox: { name: 'Musk ox', plural: 'Musk oxen', health: 115, food: 560, walk: 0.38, run: 1.55, tired: 1.15, wind: 6, wary: 110, herd: [4, 7], count: 27, radius: 27, attack: 9 },
        wildHorse: { name: 'Wild horse', plural: 'Wild horses', health: 70, food: 380, walk: 0.5, run: 2.4, tired: 1.6, wind: 8, wary: 200, herd: [4, 7], count: 30, radius: 24 },
        pheasant: { name: 'Pheasant', plural: 'Pheasants', health: 10, food: 70, walk: 0.35, run: 1.8, tired: 1.2, wind: 4, wary: 120, herd: [2, 5], count: 40, radius: 12 },
        chamois: { name: 'Chamois', plural: 'Chamois', health: 30, food: 190, walk: 0.5, run: 2.1, tired: 1.35, wind: 7, wary: 180, herd: [3, 6], count: 33, radius: 17 },
        mouflon: { name: 'Mouflon', plural: 'Mouflon', health: 36, food: 220, walk: 0.45, run: 1.9, tired: 1.3, wind: 6, wary: 160, herd: [3, 6], count: 33, radius: 19 },
        wapiti: { name: 'Wapiti', plural: 'Wapiti', health: 55, food: 340, walk: 0.5, run: 2, tired: 1.3, wind: 7, wary: 190, herd: [4, 6], count: 33, radius: 23 },
        junglefowl: { name: 'Red junglefowl', plural: 'Junglefowl', health: 10, food: 60, walk: 0.35, run: 1.8, tired: 1.2, wind: 4, wary: 110, herd: [3, 6], count: 42, radius: 12 },
        capercaillie: { name: 'Capercaillie', plural: 'Capercaillie', health: 14, food: 90, walk: 0.32, run: 1.7, tired: 1.15, wind: 4, wary: 120, herd: [2, 4], count: 36, radius: 13 }
    },
    defaultMap: 'river-valley',
    climates: {
        temperate: { map: { low: [104, 124, 62], high: [134, 138, 84], shore: [168, 150, 104], rock: [118, 112, 100], road: [162, 136, 94], shallow: [88, 148, 140], deep: [34, 82, 104] } },
        canyon: { map: { low: [184, 128, 80], high: [196, 116, 68], shore: [122, 130, 72], rock: [150, 78, 48], road: [206, 162, 112], shallow: [92, 148, 132], deep: [36, 94, 104] } },
        alpine: { map: { low: [130, 138, 112], high: [206, 214, 220], shore: [152, 154, 148], rock: [104, 108, 116], road: [158, 146, 126], peak: [240, 245, 250], shallow: [124, 168, 182], deep: [42, 84, 112] } },
        coast: { map: { low: [92, 134, 62], high: [78, 110, 56], shore: [218, 200, 148], rock: [124, 118, 102], road: [198, 172, 120], shallow: [72, 178, 172], deep: [18, 82, 122] } },
        desert: { map: { low: [214, 182, 124], high: [222, 190, 134], shore: [114, 136, 68], rock: [162, 122, 84], road: [196, 160, 108], shallow: [82, 158, 148], deep: [30, 96, 112] } },
        moor: { map: { low: [84, 92, 60], high: [112, 98, 88], shore: [98, 88, 62], rock: [106, 108, 110], road: [134, 112, 82], shallow: [72, 104, 98], deep: [26, 50, 60] } },
        highland: { map: { low: [96, 118, 64], high: [124, 110, 92], shore: [150, 140, 104], rock: [120, 118, 112], road: [150, 128, 96], shallow: [80, 140, 132], deep: [28, 70, 84] } },
        volcanic: { map: { low: [76, 70, 62], high: [92, 86, 80], shore: [58, 56, 54], rock: [46, 42, 40], road: [112, 100, 90], peak: [128, 122, 116], shallow: [80, 130, 120], deep: [26, 60, 66] } },
        ruins: { map: { low: [88, 124, 60], high: [100, 128, 64], shore: [160, 148, 112], rock: [150, 134, 104], road: [176, 158, 120], paving: [196, 182, 150], shallow: [78, 150, 138], deep: [26, 84, 88] } },
        autumn: { map: { low: [150, 104, 52], high: [142, 112, 62], shore: [140, 128, 100], rock: [128, 122, 112], road: [140, 114, 86], shallow: [84, 120, 108], deep: [30, 56, 62] } },
        fjord: { map: { low: [84, 112, 66], high: [96, 104, 78], shore: [130, 130, 122], rock: [112, 116, 120], road: [134, 122, 102], peak: [236, 242, 248], shallow: [66, 128, 132], deep: [12, 54, 80] } },
        mediterranean: { map: { low: [156, 154, 96], high: [146, 140, 88], shore: [232, 214, 168], rock: [196, 188, 166], road: [208, 184, 144], shallow: [64, 184, 184], deep: [16, 70, 128] } },
        farmland: { map: { low: [128, 142, 72], high: [120, 140, 70], shore: [160, 150, 120], rock: [140, 134, 118], road: [176, 150, 112], paving: [168, 160, 146], shallow: [88, 148, 140], deep: [34, 82, 104] } }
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
        // Heals and prays, never fights; see js/faith.js.
        priest: { cost: { food: 70, gold: 30 }, health: 45, maxHealth: 45, speed: 1.35, attackRange: 0, attack: 0, buildTime: 18 },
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
        // The next three are roles. js/civilizations.js gives every people its
        // own mount, exclusive troop and field vehicle for them.
        cavalry: {
            cost: { food: 90, gold: 70 },
            health: 120,
            maxHealth: 120,
            attack: 11,
            speed: 2.3,
            attackRange: 34,
            buildTime: 42,
            mounted: true,
            separation: 50
        },
        elite: {
            cost: { food: 90, gold: 90 },
            health: 90,
            maxHealth: 90,
            attack: 12,
            speed: 1.4,
            attackRange: 32,
            buildTime: 46
        },
        vehicle: {
            cost: { wood: 160, gold: 110 },
            requiresLargeGate: true,
            health: 170,
            maxHealth: 170,
            attack: 8,
            speed: 1.2,
            attackRange: 420,
            buildTime: 52,
            separation: 66
        },
    catapult: {
            cost: { wood: 200, gold: 200 },
            requiresLargeGate: true,
            health: 150,
            maxHealth: 150,
            attack: 40,
            speed: 0.8,
            attackRange: 960,
            buildTime: 60,
            separation: 72
        },
        ballista: {
            cost: { wood: 120, gold: 150 },
            requiresLargeGate: true,
            health: 80,
            maxHealth: 80,
            attack: 25,
            speed: 0.9,
            attackRange: 780,
            buildTime: 50,
            separation: 64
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
            deckArchers: { range: 380, damage: 3, height: 54 },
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
            width: 1260,
            height: 1020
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
        stable: {
            cost: { wood: 180, food: 60 },
            health: 1100,
            maxHealth: 1100,
            buildTime: 44,
            width: 330,
            height: 270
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
        // An open field; see js/farms.js.
        farm: { cost: { wood: 60 }, health: 260, maxHealth: 260, buildTime: 12, width: 320, height: 240 },
        shrine: { cost: { wood: 120, stone: 80, gold: 40 }, health: 480, maxHealth: 480, buildTime: 30, width: 240, height: 220 },
        defenseTower: {
            cost: { wood: 70, stone: 80 },
            health: 500, maxHealth: 500, buildTime: 38,
            width: 110, height: 110, capacity: 4,
            attackRange: 540, reloadMs: 1800, projectileDamage: 6, crewDamage: 3, firingHeight: 74
        },
        // Two stations, one at the foot of a cliff and one on top. See js/lifts.js.
        lift: { cost: { wood: 220, stone: 80, gold: 40 }, health: 620, maxHealth: 620, buildTime: 34, width: 88, height: 88 },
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
    if (typeof Terrain === 'undefined' || !Terrain.active()) return { min: 0.5, max: 2 };
    const view = GAME_CONFIG.battlefieldView;
    const fit = Math.min(width / view.fitWidth, height / view.fitHeight);
    return {
        min: fit * view.overviewScale,
        max: Math.max(view.inspectionZoom, fit * 1.35)
    };
}

// How far a point lies inside the edge of the country; negative beyond it.
function edgeDistance(x, y) {
    const { width, height } = GAME_CONFIG.world;
    return Math.min(x, y, width - x, height - y);
}

// Where the towns start, as shares of the way from the middle to a frame 1,700 inside the
// edge. Neighbours are about equally far apart, whatever the number of kingdoms.
const TOWN_SITES = {
    2: [[1, 0], [-1, 0]],
    3: [[1, 0], [-0.38, 1], [-0.38, -1]],
    4: [[1, 1], [-1, 1], [-1, -1], [1, -1]],
    5: [[1, 0], [0.2, 1], [-1, 0.75], [-1, -0.75], [0.2, -1]]
};
// A map can set its own, where its land lies (the Mediterranean's lands are in the corners).
function townSites(count, map = typeof gameState !== 'undefined' ? gameState.selectedMap : null) {
    const { width, height } = GAME_CONFIG.world, inset = Math.min(1700, width * 0.1), n = Math.max(2, Math.min(5, count));
    return (GAME_CONFIG.maps[map]?.sites?.[n] || TOWN_SITES[n]).map(([u, v]) => ({ x: width / 2 + u * (width / 2 - inset), y: height / 2 + v * (height / 2 - inset) }));
}
