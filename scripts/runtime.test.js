const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { EventEmitter } = require('node:events');

// Units need the shared rules wherever they are simulated.
const UNIT_RULES = ['js/lan-rules.js', 'js/upgrades.js', 'js/civilizations.js', 'js/water-shape.js', 'js/terrain.js', 'js/solids.js', 'js/climbing.js', 'js/lifts.js', 'js/walking.js', 'js/sailing.js', 'js/farms.js', 'js/carts.js', 'js/crafts.js', 'js/ways.js', 'js/fishing.js', 'js/faith.js', 'js/storms.js', 'js/droughts.js', 'js/witch.js', 'js/villages.js', 'js/goals.js', 'js/wits.js'];

function load(files, globals = {}) {
    const context = vm.createContext({ console, ...globals });
    if (files.includes('js/units.js')) {
        files = files.filter(file => !UNIT_RULES.includes(file));
        files.splice(files.indexOf('js/utilities.js') + 1, 0, ...UNIT_RULES);
    }
    for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename:file });
    return context;
}

test('simulation runs at the same speed at 30, 60 and 144 Hz, with bounded resume work', () => {
    for (const fps of [30, 60, 144]) {
        let ticks = 0;
        const context = load(['js/config.js', 'js/game-state.js', 'js/game-loop.js'], {
            performance:{now:() => 0}, requestAnimationFrame:() => 1, cancelAnimationFrame:() => {},
            document:{addEventListener:() => {},getElementById:() => ({getContext:() => new Proxy({}, {get:() => () => {}})})},
            window:{devicePixelRatio:1}, tilemap:{draw:() => {}}, updateUnits:() => ticks++, Wildlife:{update:() => {}},
            checkWinConditions:() => {}, drawWorldObjects:() => {}, drawBuildings:() => {}, drawUnits:() => {},
            drawPlacingBuilding:() => {}, drawMinimap:() => {}, updateUI:() => {}, updateTrainingQueueUI:() => {}
        });
        vm.runInContext(`gameState.ui.modalOpen=null; gameLoop();
            for(let i=1;i<=${fps * 10};i++) gameLoop(i*1000/${fps});`, context);
        assert.equal(ticks, 600, `${fps} Hz`);
        vm.runInContext('gameLoop(3600000)', context);
        assert(ticks <= 606, 'resuming a suspended tab simulates at most a tenth of a second, not an hour of backlog');
    }
});

test('hidden hosts use a timer and resume with only one scheduled loop', () => {
    let visibility;
    let timers=0;
    let frames=0;
    const context=load(['js/config.js','js/game-state.js','js/game-loop.js'], {
        performance:{now:()=>0}, Multiplayer:{isHost:true,isClient:false},
        document:{hidden:true,addEventListener:(name,fn)=>{visibility=fn;},
            getElementById:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})},
        window:{devicePixelRatio:1}, tilemap:{draw:()=>{}},
        setTimeout:()=>{timers++;return 1;},clearTimeout:()=>{timers--;},
        requestAnimationFrame:()=>{frames++;return 2;},cancelAnimationFrame:()=>{frames--;},
        updateUnits:()=>{},checkWinConditions:()=>{},drawWorldObjects:()=>{},drawBuildings:()=>{},
        drawUnits:()=>{},drawPlacingBuilding:()=>{},drawMinimap:()=>{},updateUI:()=>{},updateTrainingQueueUI:()=>{}
    });
    vm.runInContext('gameLoop(); gameLoop()',context);
    assert.equal(timers,1);
    context.document.hidden=false;
    visibility();
    assert.equal(timers,0);
    assert.equal(frames,1);
});

test('canvas resizing uses the content box and bounds high-DPI work', () => {
    const canvas={parentElement:{clientWidth:350,clientHeight:470},style:{}};
    const context=load(['js/config.js','js/event-listeners.js'],{
        document:{getElementById:()=>canvas},window:{devicePixelRatio:4}
    });
    for(let i=0;i<100;i++)context.resizeCanvas();
    assert.equal(canvas.width,700);
    assert.equal(canvas.height,940);
    assert.equal(canvas.style.width,'350px');
});

test('the minimap captures a drag, stops at the edge of the map and works at mobile size', () => {
    const listeners = new Map();
    const captures = [];
    const rect = { left: 100, top: 200, width: 200, height: 153.6 };
    const minimap = {
        addEventListener: (name, handler) => listeners.set(name, handler),
        getBoundingClientRect: () => rect,
        setPointerCapture: id => captures.push(id)
    };
    const context = load(['js/config.js', 'js/game-state.js', 'js/faith.js', 'js/storms.js', 'js/droughts.js', 'js/witch.js', 'js/villages.js', 'js/event-listeners.js', 'js/init-game.js', 'js/ui.js'], {
        document: { addEventListener: () => {} }
    });
    vm.runInContext('Object.assign(GAME_CONFIG.canvas, { width: 800, height: 600 }); gameState.zoomLevel = 2;', context);
    context.setupMinimapNavigation(minimap);
    const send = (name, clientX, clientY, pointerId = 1) =>
        listeners.get(name)({ clientX, clientY, pointerId, button: 0 });
    const camera = () => Array.from(vm.runInContext('[gameState.camera.x, gameState.camera.y]', context), Math.round);

    send('pointerdown', 200, 276.8);
    assert.deepEqual(camera(), [9800, 7530]);
    assert.deepEqual(captures, [1]);
    send('pointermove', 360, 276.8, 2);
    assert.deepEqual(camera(), [9800, 7530]);
    send('pointermove', 360, 276.8);
    assert.deepEqual(camera(), [19600, 7530]);
    send('pointermove', 60, 900);
    assert.deepEqual(camera(), [0, 15060]);
    send('lostpointercapture', 360, 276.8);
    send('pointermove', 200, 276.8);
    assert.deepEqual(camera(), [0, 15060]);

    // The corners belong to the map.
    Object.assign(rect, { width: 100, height: 76.8 });
    send('pointerdown', 199, 201, 3);
    assert.deepEqual(camera(), [19600, 50]);
    assert.deepEqual(captures, [1, 3]);
});

test('the minimap outlines the ground on the screen, turned with the 3D camera and square before it is up', () => {
    const lines = [], noop = () => {}, ctx = { clearRect: noop, beginPath: noop, closePath: noop, drawImage: noop, stroke: noop,
        moveTo: (...at) => lines.push(at), lineTo: (...at) => lines.push(at) };
    let turned = true;
    const context = load(['js/config.js', 'js/game-state.js', 'js/faith.js', 'js/storms.js', 'js/droughts.js', 'js/witch.js', 'js/villages.js', 'js/goals.js', 'js/minimap.js'], {
        Battlefield3D: { active: () => turned, groundView: () => [{ x: 10000, y: 3840 }, { x: 15000, y: 7680 }, { x: 10000, y: 11520 }, { x: 5000, y: 7680 }] },
        performance: { now: () => turned ? 0 : 1000 },
        document: { getElementById: () => ({ width: 160, height: 122.88, getContext: () => ctx }) },
        getAllUnits: () => [], getAllBuildings: () => []
    });
    vm.runInContext(`Object.assign(GAME_CONFIG.canvas, { width: 1000, height: 750 }); gameState.zoomLevel = 0.5;
        gameState.camera = { x: 4000, y: 9250 }; getMinimapBaseLayer = () => ({}); drawMinimap();`, context);
    assert.deepEqual(lines.splice(0), [[80, 30.72], [120, 61.44], [80, 92.16], [40, 61.44]]);
    turned = false;
    vm.runInContext('drawMinimap()', context);
    assert.deepEqual(lines, [[32, 74], [48, 74], [48, 86], [32, 86]]);
});

test('battlefield resizing preserves the camera focus and zoom relative to the overview', () => {
    const canvas = { parentElement: { clientWidth: 380, clientHeight: 535 }, style: {} };
    const context = load(['js/config.js', 'js/game-state.js', 'js/water-shape.js', 'js/terrain.js', 'js/event-listeners.js'], {
        document: { getElementById: () => canvas }, window: { devicePixelRatio: 2 }
    });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.canvas, { width: 1018, height: 711 });
        gameState.waterLayout = GAME_CONFIG.defaultMap;
        Terrain.active = () => true;
        gameState.ui.hasStarted = true;
        gameState.zoomLevel = getBattlefieldZoomRange().min * 1.2;
        gameState.camera = { x: 7000, y: 6800 };
        const focus = () => ({ x: gameState.camera.x + GAME_CONFIG.canvas.width / (2 * gameState.zoomLevel),
            y: gameState.camera.y + GAME_CONFIG.canvas.height / (2 * gameState.zoomLevel) });
        const before = focus();
        resizeCanvas();
        return { before, after: focus(), relative: gameState.zoomLevel / getBattlefieldZoomRange().min };
    })())`, context));
    assert.ok(Math.hypot(result.before.x - result.after.x, result.before.y - result.after.y) < 0.001);
    assert.ok(Math.abs(result.relative - 1.2) < 0.001);
});

test('LAN vision belongs to the unit owner and loses current contact when scouting moves away', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/fog-of-war.js'], {
        document: { createElement: () => ({ getContext: () => ({}) }) }
    });
    assert.equal(vm.runInContext(`(() => {
        FogOfWar.init(4000, 4000);
        FogOfWar.setEnabled(false);
        const host = { id: 1, type: 'villager', player: 'player', x: 900, y: 900, health: 25 };
        const guest = { id: 2, type: 'villager', player: 'player2', x: 2200, y: 900, health: 25 };
        gameState.units.push(host);
        gameState.enemyUnits.push(guest);
        if (canFactionSeeEntity('player', guest) || canFactionSeeEntity('player2', host)) return false;
        guest.x = 1100;
        gameState.gameTime = 200;
        if (!canFactionSeeEntity('player', guest) || !canFactionSeeEntity('player2', host)) return false;
        guest.x = 2200;
        gameState.gameTime = 400;
        return !canFactionSeeEntity('player2', host) && canFactionSeeEntity('player2', host, false);
    })()`, context), true);
});

function loadCombatSimulation(extra = [], globals = {}) {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js',
        'js/units.js', 'js/ai.js', 'js/projectiles.js', 'js/fog-of-war.js', 'js/event-listeners.js', ...extra
    ], { document: { createElement: () => ({ getContext: () => ({}) }) }, ...globals });
    vm.runInContext(`
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        gameState.waterLayout = 'river-valley';
        FogOfWar.init(3200, 3200);
        function combatUnit(id, type, player, x, y, health) {
            const unit = { id, type, player, x, y, health, state: 'idle' };
            getUnitContainerForPlayer(player).push(unit);
            return unit;
        }
        function combatTick(unit) {
            const dt = 1000 / 60;
            gameState.gameTime += dt;
            buildUnitSpatialIndex();
            updateUnit(unit, dt);
            updateUnitSpatialIndexEntry(unit);
            ProjectileSystem.update(dt);
        }
    `, context);
    return context;
}

test('solo games show the land in half shadow without giving away rivals or game; network games start black', () => {
    const canvas = () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) });
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/fog-of-war.js'], {
        performance: { now: () => 1000 }, document: { createElement: canvas }
    });
    const look = landKnown => JSON.parse(vm.runInContext(`(() => {
        const at = extra => ({ x: 3000, y: 3000, width: 60, height: 60, health: 50, ...extra });
        gameState.units = [{ id: 1, type: 'villager', player: 'player', x: 500, y: 500, health: 25, state: 'idle' }];
        FogOfWar.init(4000, 4000, { landKnown: ${landKnown} });
        FogOfWar.update();
        const known = object => FogOfWar.isLandmarkKnown(object);
        return JSON.stringify({ tree: known(at({ type: 'resource' })), crossing: known(at({ type: 'bridge', player: 'neutral' })),
            rivalBridge: known(at({ type: 'bridge', player: 'enemy-1' })), carcass: known(at({ type: 'resource', species: 'deer' })),
            rivalTown: canPlayerSeeEntity(at({ type: 'town-center', player: 'enemy-1' }), false), animal: canPlayerSeeEntity({ x: 3000, y: 3000, player: 'wild' }),
            explored: FogOfWar.isExplored(3000, 3000), near: FogOfWar.isVisible(500, 500) });
    })()`, context));
    const hidden = { rivalBridge: false, carcass: false, rivalTown: false, animal: false, explored: false, near: true };
    assert.deepEqual(look(true), { tree: true, crossing: true, ...hidden });
    assert.deepEqual(look(false), { tree: false, crossing: false, ...hidden });
});

test('idle troops prioritize a city attacker, pursue, switch targets and walk back to their post', () => {
    const context = loadCombatSimulation();
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        const guard = combatUnit(1, 'militia', 'player', 1500, 1600, 40);
        const passer = combatUnit(2, 'militia', 'enemy-1', 1590, 1700, 6);
        const raider = combatUnit(3, 'axeman', 'enemy-1', 1745, 1600, 6);
        const house = { type: 'house', player: 'player', x: 1220, y: 1540, width: 120, height: 120, health: 100 };
        gameState.buildings.push(house);
        assignAttackTarget(raider, house);
        combatTick(guard);
        const first = guard.target?.id;
        while (raider.health > 0 && gameState.gameTime < 5000) combatTick(guard);
        const pursued = guard.x > 1650;
        const second = guard.target?.id;
        while (guard.state !== 'idle' && gameState.gameTime < 14000) combatTick(guard);
        return { first, pursued, second, passerHealth: passer.health, state: guard.state,
            distanceHome: Math.hypot(guard.x - 1500, guard.y - 1600) };
    })())`, context));
    assert.deepEqual(result, { first: 3, pursued: true, second: 2, passerHealth: 0, state: 'idle', distanceHome: 0 });
});

test('a guest archer continues after a manual kill, closes to range and returns after the enemy flees', () => {
    const context = loadCombatSimulation();
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        gameState.civilizations = { player: 'kingdom', player2: 'emirate' };
        const archer = combatUnit(1, 'archer', 'player2', 1400, 1600, 30);
        const first = combatUnit(2, 'militia', 'player', 1500, 1600, 4);
        const second = combatUnit(3, 'militia', 'player', 1930, 1600, 20);
        assignAttackTarget(archer, first);
        while (first.health > 0 && gameState.gameTime < 2000) combatTick(archer);
        combatTick(archer);
        const retargeted = archer.target === second;
        while (ProjectileSystem.getCount() === 0 && gameState.gameTime < 5500) combatTick(archer);
        const firingDistance = second.x - archer.x;
        second.x = 2800;
        for (let i = 0; i < 180; i++) combatTick(archer);
        return { retargeted, firingDistance, position: archer.x, state: archer.state };
    })())`, context));
    assert.equal(result.retargeted, true);
    assert.ok(result.firingDistance <= 480 && result.firingDistance > 400);
    assert.equal(result.position, 1400);
    assert.equal(result.state, 'idle');
});

test('a warship moves into range on water and its shore bombardment damages everyone near impact, its own side too', () => {
    const context = loadCombatSimulation();
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        gameState.worldObjects.push({ type: 'water', x: 1050, y: 600, width: 510, height: 1900 });
        const ship = combatUnit(1, 'warship', 'player', 1290, 1050, 220);
        const victim = combatUnit(2, 'militia', 'enemy-1', 1720, 1680, 40);
        const dodger = combatUnit(3, 'militia', 'enemy-1', 1740, 1720, 40);
        const friendly = combatUnit(4, 'militia', 'player', 1700, 1700, 40);
        const house = { type: 'house', player: 'enemy-1', x: 1740, y: 1670, width: 100, height: 100, health: 100 };
        const shed = { type: 'house', player: 'player', x: 1600, y: 1650, width: 100, height: 100, health: 100 };
        gameState.enemyBuildings.push(house);
        gameState.buildings.push(shed);
        gameState.selectedUnits = [ship];
        handleRightClick(1720, 1700, null, true);
        let stayedInWater = true;
        while (ProjectileSystem.getCount() === 0 && gameState.gameTime < 10000) {
            combatTick(ship);
            stayedInWater &&= validateTerrainMovement(ship, ship.x, ship.y);
        }
        const shot = ProjectileSystem.serializeShots(() => true, false)[0];
        const distance = Math.hypot(ship.x - 1720, ship.y - 1700);
        dodger.x += 150;
        while (ProjectileSystem.getCount() > 0 && gameState.gameTime < 12000) {
            gameState.gameTime += 16;
            buildUnitSpatialIndex();
            ProjectileSystem.update(16);
        }
        const [impact] = ProjectileSystem.serializeNavalImpacts(() => true);
        return { stayedInWater, distance, shot: shot?.type, impact: [impact?.x, impact?.y],
            health: [victim.health, dodger.health, friendly.health, house.health, shed.health], orderComplete: !ship.bombardPoint };
    })())`, context));
    assert.equal(result.stayedInWater, true);
    assert.ok(result.distance <= 640 && result.distance > 600);
    assert.deepEqual(result.impact, [1720, 1700]);
    assert.deepEqual(result.health, [20, 40, 20, 80, 80]);
    assert.equal(result.shot, 'naval_bomb');
    assert.equal(result.orderComplete, true);
});

test('the archers on a warship shoot at enemies close by, and only at those', () => {
    const context = loadCombatSimulation();
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        gameState.worldObjects.push({ type: 'water', x: 1050, y: 600, width: 510, height: 1900 });
        FogOfWar.setEnabled(false);
        const fight = (distance, player, state = 'idle') => {
            gameState.units.length = gameState.enemyUnits.length = 0;
            const ship = combatUnit(1, 'warship', 'player', 1290, 1050, 220), other = combatUnit(2, 'militia', player, 1290 + distance, 1050, 1000);
            const types = new Set();
            ship.state = state;
            // The guns stay silent, so all harm comes from the bows.
            for (let t = 0; t < 7200; t += 1000 / 60) {
                gameState.gameTime += 1000 / 60;
                buildUnitSpatialIndex();
                updateDeckArchers();
                ProjectileSystem.serializeShots(() => true, false).forEach(shot => types.add(shot.type));
                ProjectileSystem.update(1000 / 60);
            }
            for (let t = 0; t < 1500; t += 16) ProjectileSystem.update(16);
            return [1000 - other.health, [...types].join()];
        };
        return { near: fight(330, 'enemy-1'), sailing: fight(330, 'enemy-1', 'moving'), far: fight(450, 'enemy-1'), friend: fight(330, 'player'), turtle: getCivilizationUnit('warship', 'iron-host').deckArchers };
    })())`, context));
    for (const [harm, types] of [result.near, result.sailing]) {
        assert.ok(harm >= 24 && harm <= 27, JSON.stringify(result));            // three archers, an arrow each every 2.4 s
        assert.equal(types, 'arrow');
    }
    assert.deepEqual([result.far, result.friend, result.turtle], [[0, ''], [0, ''], null]);
});

test('ship guns, catapult splash and burning pitch hurt game animals within reach, and bring them down for the meat', () => {
    const notices = [];
    const context = loadCombatSimulation(['js/wildlife.js'], { showNotification: text => notices.push(text), canPlayerSeeEntity: () => true });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        const deer = (id, x, y) => ({ id, type: 'deer', player: 'wild', x, y, health: GAME_CONFIG.wildlife.deer.health, state: 'idle', heading: 0, herd: id, trail: [] });
        // A warship hunting a deer on the shore: it fires on it, it never gives chase on land.
        gameState.worldObjects.push({ type: 'water', x: 1050, y: 600, width: 510, height: 1900 });
        const ship = combatUnit(1, 'warship', 'player', 1290, 1050, 220);
        const prey = deer('d1', 1720, 1700), safe = deer('d2', 2100, 1700);
        gameState.wildlife = [prey, safe];
        FogOfWar.setEnabled(false);
        gameState.selectedUnits = [ship];
        handleRightClick(prey.x, prey.y, prey);
        let shots = 0, stayedInWater = true;
        while (gameState.wildlife.includes(prey) && gameState.gameTime < 30000) {
            combatTick(ship);
            stayedInWater &&= validateTerrainMovement(ship, ship.x, ship.y);
            shots = Math.max(shots, ProjectileSystem.getCount());
        }
        const carcass = gameState.worldObjects.find(Wildlife.isCarcass);
        // A catapult stone landing beside a herd, and the pitch it leaves burning.
        const near = deer('d3', 3000, 3000), far = deer('d4', 3000, 3200);
        gameState.wildlife = [near, far];
        splashDamage({ blast: { splash: 80, burn: 6 }, targetX: 3040, targetY: 3000, fromPlayer: 'player', attackerType: 'catapult', damage: 20, target: null });
        const splashed = near.health;
        gameState.gameTime += 1000;
        updateSupportEffects(1000);
        return { stayedInWater, fired: shots > 0, caught: !gameState.wildlife.includes(prey), carcass: carcass?.species, safe: safe.health,
            full: GAME_CONFIG.wildlife.deer.health, splashed, burnt: near.health, far: far.health, fled: near.state };
    })())`, context));
    assert.equal(result.stayedInWater, true);
    assert.equal(result.fired, true);
    assert.equal(result.caught, true);
    assert.equal(result.carcass, 'deer');
    assert.equal(result.safe, result.full);
    assert.ok(result.splashed < result.full);
    assert.ok(result.burnt < result.splashed);
    assert.equal(result.far, result.full);
    assert.ok(notices.some(text => /Red deer brought down/.test(text)));
});

test('catapult splash and burning pitch hurt their own side as much as the enemy, and spare those out of reach', () => {
    const context = loadCombatSimulation();
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        const target = combatUnit(1, 'militia', 'enemy-1', 1600, 1600, 100);
        const foe = combatUnit(2, 'militia', 'enemy-1', 1640, 1600, 100);
        const friend = combatUnit(3, 'militia', 'player', 1600, 1640, 100);
        const away = combatUnit(4, 'militia', 'player', 1800, 1600, 100);
        buildUnitSpatialIndex();
        splashDamage({ blast: { splash: 80, burn: 6 }, targetX: 1600, targetY: 1600, fromPlayer: 'player', attackerType: 'archer', damage: 40, target });
        const splashed = [target.health, foe.health, friend.health, away.health];
        gameState.gameTime += 1000;
        updateSupportEffects(1000);
        return { splashed, burnt: [foe.health, friend.health, away.health] };
    })())`, context));
    assert.equal(result.splashed[0], 100);
    assert.ok(result.splashed[1] < 100);
    assert.equal(result.splashed[2], result.splashed[1]);
    assert.equal(result.splashed[3], 100);
    assert.ok(result.burnt[0] < result.splashed[1]);
    assert.equal(result.burnt[1], result.burnt[0]);
    assert.equal(result.burnt[2], 100);
});

test('LAN and single-player tower crews add projectiles and each shot receives one ammunition bonus', () => {
    const shots = [];
    const context = load(['js/config.js', 'js/game-state.js', 'js/lan-rules.js', 'js/utilities.js', 'js/ai.js', 'js/defense-towers.js'], {
        canFactionSeeEntity: () => true,
        getModifiersForPlayer: () => ({ towerDamage: 2 }),
        ProjectileSystem: { spawn: (...args) => shots.push(args[3]), getProjectileType: () => 'arrow' }
    });
    vm.runInContext(`canFactionSeeEntity = () => true;
        gameState.buildings.push({ type:'defenseTower', player:'player', health:500, x:800, y:800, width:110, height:110,
            crew:[{type:'archer'}, {type:'archer'}, {type:'archer'}, {type:'archer'}] });
        gameState.enemyUnits.push({ type:'militia', player:'enemy', health:40, x:1200, y:800 });
        gameState.waterLayout = 'river-valley';
        gameState.matchMode = 'online';
        updateDefenseTowers();
        gameState.matchMode = 'singleplayer';
        updateDefenseTowers(); updateDefenseTowers();
        gameState.matchMode = 'lan';
        gameState.civilizations = { player: 'emirate', player2: 'kingdom' };
        gameState.enemyUnits[0].player = 'player2';
        gameState.gameTime += GAME_CONFIG.buildings.defenseTower.reloadMs;
        updateDefenseTowers(); updateDefenseTowers();`, context);
    assert.deepEqual(shots.map(shot => shot.damage), [8, 5, 5, 5, 5, 8, 5, 5, 5, 5]);
    assert.equal(shots[0].type, 'bolt');
    assert.equal(shots[5].type, 'arrow');
});

test('edge scrolling follows the inset battlefield and stays off outside its playable area', () => {
    const canvas = { getBoundingClientRect: () => ({ left: 80, top: 150, width: 900, height: 500 }) };
    const context = load(['js/config.js', 'js/game-state.js', 'js/game-loop.js'], {
        document: { addEventListener: () => {}, getElementById: () => canvas },
        window: { innerWidth: 1400, innerHeight: 900 }
    });
    const moves = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        gameState.ui.modalOpen = null;
        const pan = (mouseX, mouseY, mouseOverBattlefield = true) => {
            gameState.camera = { x: 4000, y: 4000 };
            Object.assign(gameState.input, { mouseX, mouseY, mouseOverBattlefield });
            handleInput();
            return [gameState.camera.x - 4000, gameState.camera.y - 4000];
        };
        const active = [[84, 400], [976, 400], [530, 154], [530, 646]].map(([x, y]) => pan(x, y));
        const inactive = [pan(530, 400), pan(2, 400), pan(1398, 400), pan(982, 400), pan(976, 400, false)];
        gameState.settings.edgeScrolling = false;
        inactive.push(pan(84, 400));
        return { active, inactive };
    })())`, context));
    assert.deepEqual(moves.active, [[-12, 0], [12, 0], [0, -12], [0, 12]]);
    assert.ok(moves.inactive.every(([x, y]) => x === 0 && y === 0));
});

test('Great Waterfall separates both banks until a bridge is built on every layout', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/units.js'],
        { document: { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ data: [] }) }) }) }, Path2D: class { moveTo() {} lineTo() {} closePath() {} } });
    // On seed 5 the border cliffs used to hide the real brink, and the
    // four-town road planner tried to cross the plateau instead of the bridge.
    const report = JSON.parse(vm.runInContext(`JSON.stringify(Terrain.recipes['great-waterfall'].seeds
        .flatMap(seed => [2, 3, 4, 5].map(towns => [seed, towns])).concat([[5, 4]]).map(([seed, towns]) => {
        gameState.waterLayout = 'great-waterfall';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'great-waterfall', seed, towns });
        const { cells, cellRows, cell, data } = Terrain, seen = new Uint8Array(cells * cellRows), from = data.towns[0];
        tilemap = new Tilemap(cells, cellRows, cell);
        tilemap.applyWaterField(gameState.waterField);
        // Independently flood the playable tiles, including every climbable slope.
        const at = p => Math.floor(p.y / cell) * cells + Math.floor(p.x / cell), queue = [at(from)]; seen[queue[0]] = 1;
        while (queue.length) { const k = queue.pop(), i = k % cells, j = (k - i) / cells;
            for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const n = y * cells + x;
                if (x < 0 || y < 0 || x >= cells || y >= cellRows || seen[n] || tilemap.tiles[y][x] === TILE_TYPES.WATER || data.sheer[n]) continue;
                seen[n] = 1; queue.push(n); } }
        const apart = data.towns.filter(t => !seen[at(t)]);
        const linked = t => Terrain.sameLand(from.x, from.y, t.x, t.y);
        const agrees = data.towns.every(t => linked(t) === !!seen[at(t)]);
        const river = data.streams[0]?.points;
        const sealed = river && edgeDistance(river[0].x, river[0].y) <= 0 && river.every(({ x, y }) =>
            edgeDistance(x, y) < 0 || (!validateTerrainMovement({ type: 'villager' }, x, y) &&
            !validateTerrainMovement({ type: 'militia', climbs: true }, x, y)));
        const gap = seed === 7741 && towns === 2 && (!isPointInWater(16480, 7200) || data.water.sdf(16480, 7200) >= 0);
        const bridged = data.sites.some(site => {
            const bridge = computeBridgeBlockAt(site.x, site.y);
            if (!bridge.ok || Terrain.roadDistance(site.x, site.y) > 104) return false;
            // The AI must be able to stand at one end and see the other bank.
            const { x, y, width, height } = bridge;
            const ends = bridge.orientation === 'horizontal'
                ? [[x + 16, y + height / 2], [x + width - 16, y + height / 2]]
                : [[x + width / 2, y + 16], [x + width / 2, y + height - 16]];
            if (Terrain.sameLand(...ends[0], ...ends[1]) || ends.some(end => !data.towns.some(t => Terrain.sameLand(t.x, t.y, ...end)))) return false;
            gameState.worldObjects.push({ ...bridge, type: 'bridge', id: 'test' });
            const joined = data.towns.every(linked);
            gameState.worldObjects.pop();
            return joined;
        });
        return { seed, towns, apart: apart.length, agrees, sealed, gap, bridged, reachable: data.towns.every(t => Terrain.isReachable(t.x, t.y)) };
    }))`, context));
    for (const r of report) {
        assert.ok(r.apart && r.agrees && r.sealed && !r.gap, 'river can be crossed: ' + JSON.stringify(r));
        assert.ok(r.bridged && r.reachable, 'no usable crossing: ' + JSON.stringify(r));
    }
});

test('every map is deterministic, keeps all towns connected (by sea where the lands lie apart) and blocks movement on its cliffs and water', () => {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/units.js'
    ], { document: { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ data: [] }) }) }) }, Path2D: class { moveTo() {} lineTo() {} closePath() {} } });
    const report = JSON.parse(vm.runInContext(`JSON.stringify(Object.keys(GAME_CONFIG.maps).map(map => {
        const build = () => buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: map, seed: Terrain.recipes[map].seeds[0], towns: 2 });
        gameState.waterLayout = map;
        gameState.waterField = build();
        const { cells, cell } = Terrain, data = Terrain.data, probe = { type: 'villager' }, sum = data.height.reduce((a, v) => a + v, 0);
        const first = kind => { for (let k = 0; k < cells * Terrain.cellRows; k++) if (kind(k)) return [(k % cells + .5) * cell, (Math.floor(k / cells) + .5) * cell]; return null; };
        const inside = k => edgeDistance((k % cells + .5) * cell, (Math.floor(k / cells) + .5) * cell) > 1000;
        const dry = k => data.shore[Math.floor(k / cells) * Terrain.nodes + k % cells] > 120;
        const cliff = first(k => data.blocked[k] && inside(k) && dry(k));
        const towns = data.towns.map(t => ({ x: t.x, y: t.y }));
        // Lands that lie apart each hold one town, and every one of them reaches the open sea.
        const sea = t => { for (let r = 1500; r < 7000; r += 250) for (let a = 0; a < 6.28; a += 0.1) { const x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r; if (data.shore[Math.round(y / cell) * Terrain.nodes + Math.round(x / cell)] < -600) return true; } return false; };
        const linked = data.apart ? towns.every((a, i) => towns.every((b, j) => i === j || !Terrain.sameLand(a.x, a.y, b.x, b.y)) && sea(a)) : towns.every(t => Terrain.sameLand(towns[0].x, towns[0].y, t.x, t.y) || data.sites.length);
        const result = { map, towns: towns.length, linked, reachable: towns.every(t => Terrain.isReachable(t.x, t.y) && validateTerrainMovement(probe, t.x, t.y)),
            cliff: cliff && !validateTerrainMovement(probe, cliff[0], cliff[1]), relief: data.height.some(h => h > 100) };
        gameState.waterField = build();
        const ground = new Tilemap(cells, Terrain.cellRows, cell);
        ground.applyWaterField(gameState.waterField);
        // The rules know the same water as the picture, so the sea cannot turn out to be dry land.
        const wet = ground.tiles.reduce((sum, row) => sum + row.filter(tile => tile === TILE_TYPES.WATER).length, 0), seen = data.shore.filter(d => d < 0).length;
        result.water = wet > 2000 && Math.abs(wet - seen) < seen * 0.08;
        result.same = Terrain.data.height.reduce((a, v) => a + v, 0) === sum;
        result.passable = Terrain.shutters(Terrain.data, Terrain.thorns()).size === 0;          // no row of cacti closes a valley
        return result;
    }))`, context));
    assert.equal(report.length, 12);
    for (const { map, ...entry } of report) assert.deepEqual(entry, { towns: 2, linked: true, reachable: true, cliff: true, relief: true, water: true, same: true, passable: true }, map);
});
test('woods never shut off a valley, marchers do not drive idle soldiers along, and crowds all hand in their loads', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [], resources: { food: 0, wood: 0, stone: 0, gold: 0 } });
        const { towns } = Terrain.data, [town] = towns, out = {};
        // A closed ring of trees round open ground
        const ring = { x: town.x, y: town.y };
        for (let i = 0; i < 60; i++) gameState.worldObjects.push({ id: i + 1, type: 'resource', resourceType: 'wood', spriteName: 'wood1', amount: 100, fullAmount: 100, width: 126, height: 126,
            x: ring.x + Math.cos(i * Math.PI / 30) * 340 - 63, y: ring.y + Math.sin(i * Math.PI / 30) * 340 - 63 });
        const felled = openPassages();
        out.opened = felled > 0 && felled < 5 && openPassages() === 0;
        gameState.worldObjects = []; forgetSolids(); initializePathfinding();
        let ids = 100;
        const person = (type, x, y, more) => { const unit = { id: ids++, type, player: 'player', x, y, prevX: x, prevY: y, health: 25, state: 'idle', gatheredAmount: 0, anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 }, ...more }; gameState.units.push(unit); return unit; };
        const run = (seconds, each = () => {}) => { for (let i = 0; i < seconds * 60; i++) { gameState.gameTime += 1000 / 60; updateUnits(1000 / 60); each(); } };
        const idle = person('militia', town.x, town.y), marcher = person('militia', town.x - 200, town.y);
        setUnitDestination(marcher, town.x + 300, town.y);
        run(10);
        out.leftAlone = Math.hypot(idle.x - town.x, idle.y - town.y) < 40 && Math.hypot(marcher.x - town.x - 300, marcher.y - town.y) < 4 && marcher.state === 'idle';
        gameState.units = [];
        gameState.buildings = [{ id: 'tc', type: 'town-center', player: 'player', x: town.x - 300, y: town.y - 900, width: 600, height: 600, health: 1000, maxHealth: 1000 }];
        initializePathfinding();
        for (let i = 0; i < 12; i++) person('villager', town.x - 60 + i % 4 * 30, town.y + 100 + Math.floor(i / 4) * 30, { state: 'returning', gatheredAmount: 10, gatherType: 'food' });
        run(20);
        out.delivered = gameState.resources.food;
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { opened: true, leftAlone: true, delivered: 120 });
});

test('villagers sow, reap and sow again; water, care and enemy feet change the harvest, and burnt fields mean smaller waves', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [], resources: { food: 0, wood: 100, stone: 0, gold: 0 } });
        const [town] = Terrain.data.towns, out = {};
        gameState.buildings = [{ id: 'tc', type: 'town-center', player: 'player', x: town.x - 300, y: town.y - 900, width: 600, height: 600, health: 1000, maxHealth: 1000 }];
        let ids = 100;
        const person = (type, player, x, y) => { const unit = { id: ids++, type, player, x, y, prevX: x, prevY: y, health: 25, state: 'idle', gatheredAmount: 0, anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } };
            (player === 'player' ? gameState.units : gameState.enemyUnits).push(unit); return unit; };
        const run = seconds => { for (let i = 0; i < seconds * 60; i++) { gameState.gameTime += 1000 / 60; updateUnits(1000 / 60); } };
        const crew = [0, 1, 2, 3, 4].map(i => person('villager', 'player', town.x - 300 + i * 30, town.y + 20));
        initializePathfinding();
        const before = Terrain.elevation(town.x, town.y);
        out.placed = placeBuilding('farm', town.x, town.y + 60, { workerIds: crew.slice(0, 4).map(unit => unit.id), allowUnassigned: false }) !== false;
        const farm = gameState.buildings.find(building => building.type === 'farm');
        farm.watered = false;
        out.overlap = canPlaceBuilding('farm', town.x + 100, town.y + 60);
        for (let i = 0; i < 60 && farm.underConstruction; i++) run(1);
        out.built = !farm.underConstruction;
        out.crew = Farms.farmersOf(farm).length;
        out.full = Farms.assign(farm, [crew[4]]);
        for (let i = 0; i < 40 && farm.crop.phase === 'sow'; i++) run(1);
        out.growing = farm.crop.phase;
        let seconds = 0;
        while (farm.crop.phase === 'grow' && seconds < 90) { run(1); seconds++; }
        out.quicker = seconds < 40 && seconds > 15;
        out.ripe = farm.crop.food > 300;
        const inside = crew.slice(0, 4).filter(unit => unit.x > farm.x && unit.x < farm.x + farm.width && unit.y > farm.y && unit.y < farm.y + farm.height).length;
        out.inside = inside;
        for (seconds = 0; farm.crop.phase === 'ripe' && seconds < 200; seconds++) run(1);
        out.harvest = Math.round(gameState.resources.food + crew.reduce((sum, unit) => sum + unit.gatheredAmount, 0));
        for (seconds = 0; farm.crop.phase === 'sow' && seconds < 60; seconds++) run(1);
        out.again = farm.crop.phase === 'grow';
        // Marchers cross a field; an enemy in it ruins the crop.
        for (const unit of crew) { unit.health = 0; } gameState.units = [];
        const walker = person('militia', 'player', farm.x - 60, farm.y + 120);
        initializePathfinding();
        setUnitDestination(walker, farm.x + 160, farm.y + 120);
        run(8);
        out.crossed = Math.hypot(walker.x - farm.x - 160, walker.y - farm.y - 120) < 6;
        gameState.units = [];
        Object.assign(farm.crop, { phase: 'grow', growth: 0.5 });
        Farms.update(5000); const alone = farm.crop.growth;
        farm.watered = true; farm.crop.growth = 0.5; Farms.update(5000); out.water = farm.crop.growth > alone;
        farm.watered = false; farm.crop.growth = 0.5;
        person('militia', 'enemy-1', farm.x + 100, farm.y + 100); person('militia', 'enemy-1', farm.x + 160, farm.y + 100); person('militia', 'enemy-1', farm.x + 160, farm.y + 60);
        updateUnits(0);
        Farms.update(5000); out.trampled = farm.crop.growth < 0.5;
        gameState.enemyBuildings = [0, 1, 2].map(i => ({ id: 'f' + i, type: 'farm', player: 'enemy-1', x: 9000 + i * 400, y: 9000, width: 320, height: 240, health: 9 }));
        gameState.farmsAtStart = { 'enemy-1': 3 };
        out.supply = [Farms.supply('enemy-1')];
        gameState.enemyBuildings.length = 1; out.supply.push(+Farms.supply('enemy-1').toFixed(2));
        gameState.enemyBuildings.length = 0; out.supply.push(Farms.supply('enemy-1'), Farms.supply('enemy-2'));
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { placed: true, overlap: false, built: true, crew: 4, full: 0, growing: 'grow', quicker: true, ripe: true, inside: 4, harvest: 360, again: true,
        crossed: true, water: true, trampled: true, supply: [1, 0.8, 0.7, 1] });
});

test('priests pray, follow orders and heal; blessings cost Faith, rest between uses and change blows, speed and walls', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], units: [], faith: {}, miracles: [], civilizations: { player: 'kingdom', 'enemy-1': 'warlike-clan' } });
        const [town] = Terrain.data.towns, out = {};
        const shrine = { id: 7, type: 'shrine', player: 'player', x: town.x - 120, y: town.y - 110, width: 240, height: 220, health: 480, maxHealth: 480, trainingQueue: [] };
        gameState.buildings = [shrine]; gameState.enemyBuildings = [];
        let ids = 100;
        const person = (type, player, x, y) => { const unit = { id: ids++, type, player, x, y, prevX: x, prevY: y, health: getEffectiveUnitConfig({ type, player }).maxHealth, state: 'idle' };
            (player === 'player' ? gameState.units : gameState.enemyUnits).push(unit); return unit; };
        const run = seconds => { for (let i = 0; i < seconds * 60; i++) { gameState.gameTime += 1000 / 60; updateUnits(1000 / 60); } };
        const priests = [0, 1, 2, 3, 4, 5].map(i => person('priest', 'player', town.x - 150 + i * 60, town.y + 330));
        initializePathfinding();
        out.sent = Faith.sendToPray(shrine, priests);
        run(12);
        out.praying = priests.filter(unit => unit.state === 'praying').length;
        const own = Faith.purse('player'), start = own.points;
        run(10);
        out.gain = Math.round((own.points - start) * 10) / 10;
        // An order elsewhere ends the prayer and frees the place.
        setUnitDestination(priests[0], town.x + 330, town.y + 330);
        out.place = Faith.sendToPray(shrine, [priests[5]]);
        run(12);
        out.left = [priests[0].state, priests[5].state];
        const hurt = person('warrior', 'player', town.x + 380, town.y + 330), full = hurt.health;
        hurt.health = full - 20;
        run(8);
        out.healed = hurt.health >= full - 0.1;
        // Sent at an enemy, a priest follows but never strikes.
        const foe = person('warrior', 'enemy-1', town.x + 900, town.y + 330);
        assignAttackTarget(priests[0], foe); run(0.2);
        out.peaceful = priests[0].state !== 'attacking' && !priests[0].target;
        gameState.enemyUnits = [];
        own.points = 0; out.poor = Faith.speak('player', 'kingdom');
        own.points = 200; out.foreign = Faith.speak('player', 'emirate');
        Object.assign(hurt, { x: priests[1].x + 40, y: priests[1].y + 40, state: 'idle', path: null, targetX: undefined }); run(0.1);
        out.oath = Faith.speak('player', 'kingdom'); out.left80 = Math.round(own.points) === 120; out.again = Faith.speak('player', 'kingdom');
        out.signs = gameState.miracles.length > 0;
        const loss = (target, by) => { const before = target.health; wound(target, 10, by); return +(before - target.health).toFixed(2); };
        out.guarded = loss(hurt);
        gameState.gameTime += 26000; out.over = loss(hurt);
        const later = gameState.gameTime + 9000;
        hurt.blessing = { kind: 'fury', until: later }; out.fury = loss(person('warrior', 'enemy-1', 0, 0), hurt);
        hurt.blessing = { kind: 'thirst', until: later }; const was = hurt.health; loss(person('warrior', 'enemy-1', 0, 0), hurt); out.thirst = +(hurt.health - was).toFixed(2);
        hurt.blessing = { kind: 'road', until: later }; out.road = +Faith.paceOf(hurt, { speed: 1 }).speed.toFixed(2);
        own.ward = later; out.ward = loss(shrine);
        gameState.units = []; own.points = 100;
        gameState.buildings = []; out.noShrine = Faith.speak('player', 'mending');
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { sent: 5, praying: 5, gain: 20.5, place: 1, left: ['idle', 'praying'], healed: true, peaceful: true, poor: false, foreign: false, oath: true, left80: true, again: false,
        signs: true, guarded: 6, over: 10, fury: 14, thirst: 4, road: 1.4, ward: 2.5, noShrine: false });
});

test('a storm walks from the shrine, strikes the highest thing, spares people beside a tower, waters fields and is driven back by priests', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], faith: {}, miracles: [], storms: [], bolts: [], wildlife: [], civilizations: { player: 'kingdom', 'enemy-1': 'warlike-clan' } });
        canFactionSeeEntity = (owner, spot) => spot.x > 0;
        const [town] = Terrain.data.towns, out = {};
        const shrine = { id: 7, type: 'shrine', player: 'player', x: town.x - 120, y: town.y - 110, width: 240, height: 220, health: 480, maxHealth: 480, trainingQueue: [] };
        gameState.buildings = [shrine];
        let ids = 100;
        const person = (type, player, x, y) => { const unit = { id: ids++, type, player, x, y, prevX: x, prevY: y, health: getEffectiveUnitConfig({ type, player }).maxHealth, state: 'idle' };
            (player === 'player' ? gameState.units : gameState.enemyUnits).push(unit); return unit; };
        initializePathfinding();
        const own = Faith.purse('player'), goal = { x: town.x + 1500, y: town.y };
        const tick = seconds => { for (let i = 0; i < seconds * 60; i++) { gameState.gameTime += 1000 / 60; Storms.update(1000 / 60); } };
        own.points = 100; out.poor = Faith.speak('player', 'storm', goal);
        own.points = 200; out.nowhere = Faith.speak('player', 'storm'); out.unseen = Faith.speak('player', 'storm', { x: -5, y: 9 });
        out.called = Faith.speak('player', 'storm', goal); out.left80 = own.points === 80; out.again = Faith.speak('player', 'storm', goal);
        const [storm] = gameState.storms;
        out.starts = Math.round(storm.x - town.x);
        tick(3); out.walks = Math.round(storm.x - town.x); out.calm = gameState.bolts.length;
        // Beside a tower one is safe; in the open, or beneath a tree, one is not.
        const tower = { id: 8, type: 'defenseTower', player: 'enemy-1', x: town.x + 3000, y: town.y, width: 110, height: 110, health: 500, maxHealth: 500 };
        gameState.enemyBuildings.push(tower);
        const beside = person('warrior', 'enemy-1', tower.x + 150, tower.y + 50), whole = beside.health;
        out.tower = Storms.strike(beside).kind; out.sheltered = beside.health === whole; out.towerHurt = tower.health < 500;
        gameState.enemyBuildings = [];
        const open = person('warrior', 'player', town.x + 5000, town.y), before = open.health;
        out.open = Storms.strike(open).kind; out.openHurt = open.health < before; open.health = before;
        gameState.worldObjects.push({ id: 9, type: 'resource', resourceType: 'wood', amount: 50, x: open.x + 20, y: open.y - 15, width: 30, height: 30 });
        out.tree = Storms.strike(open).kind; out.treeHurt = open.health < before;
        gameState.worldObjects = []; gameState.units = [];
        // A computer sends one at an army before its door, unless the game is easy.
        const host = Array.from({ length: 8 }, (_, i) => person('warrior', 'player', tower.x + 300 + i * 30, tower.y));
        gameState.enemyBuildings = [tower]; gameState.difficulty = 'easy'; out.easy = Storms.targetFor('enemy-1');
        gameState.difficulty = 'medium'; const aim = Storms.targetFor('enemy-1'); out.aims = !!aim && Math.abs(aim.x - host[0].x) < 300;
        gameState.units = []; gameState.enemyUnits = [];
        const field = { id: 10, type: 'farm', player: 'enemy-1', x: goal.x - 160, y: goal.y - 120, width: 320, height: 240, health: 260, crop: { phase: 'grow', growth: 0, food: 0, sown: 1 } };
        gameState.enemyBuildings = [field];
        tick(5); out.breaks = storm.broke != null; out.bolts = gameState.bolts.length > 0; out.watered = field.crop.growth > 0.1;
        const at = storm.x; person('priest', 'enemy-1', storm.x + 200, storm.y); person('priest', 'enemy-1', storm.x + 240, storm.y);
        out.held = Storms.drivers(storm); gameState.enemyUnits.forEach(unit => { unit.health = 1e6; }); tick(3); out.driven = storm.x < at - 200;
        person('priest', 'player', storm.x, storm.y); person('priest', 'player', storm.x, storm.y + 30); gameState.units.forEach(unit => { unit.health = 1e6; });
        out.even = Storms.drivers(storm);
        tick(16); out.gone = gameState.storms.length;
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { poor: false, nowhere: false, unseen: false, called: true, left80: true, again: false, starts: 0, walks: 720, calm: 0,
        tower: 'building', sheltered: true, towerHurt: true, open: 'unit', openHurt: true, tree: 'tree', treeHurt: true, easy: null, aims: true, breaks: true, bolts: true, watered: true, held: 2, driven: true, even: 0, gone: 0 });
});

test('a drought creeps, spares moist land, withers fields that nobody waters, slows all but the Shamsar and ends in rain', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], faith: {}, miracles: [], storms: [], droughts: [], bolts: [], wildlife: [], civilizations: { player: 'kingdom', 'enemy-1': 'emirate' } });
        canFactionSeeEntity = () => true;
        const out = {}, shore = Terrain.data.shore; let dry, moist;
        for (let y = 1500; y < 14000; y += 200) for (let x = 1500; x < 18500; x += 200) { const far = Terrain.sample(shore, x, y); if (far > 1700) dry ||= { x, y }; if (far > 60 && far < 200) moist ||= { x, y }; }
        const shrine = { id: 7, type: 'shrine', player: 'player', x: dry.x - 3000, y: dry.y, width: 240, height: 220, health: 480, maxHealth: 480, trainingQueue: [] };
        const field = (id, player, x, y) => ({ id, type: 'farm', player, x: x - 160, y: y - 120, width: 320, height: 240, health: 260, maxHealth: 260, crop: { phase: 'grow', growth: 0.5, food: 0, sown: 1, hands: 0 } });
        const lone = field(8, 'player', dry.x, dry.y), kept = field(9, 'player', dry.x + 500, dry.y), wet = field(10, 'player', moist.x, moist.y);
        gameState.buildings = [shrine, lone, kept, wet];
        initializePathfinding();
        const own = Faith.purse('player'); own.points = 200;
        out.called = Faith.speak('player', 'drought', dry); out.cost = 200 - own.points;
        const [drought] = gameState.droughts, tick = seconds => { for (let i = 0; i < seconds * 10; i++) { gameState.gameTime += 100; Storms.update(100); Droughts.update(100); Farms.update(100); } };
        out.small = Math.round(Droughts.radiusOf(drought));
        tick(4); out.falls = lone.crop.growth < 0.5; out.beyond = kept.crop.growth > 0.5;
        Droughts.call('enemy-1', moist); out.moist = Droughts.at(moist.x, moist.y); gameState.droughts.pop();
        // Four workers with water hold a field; it neither grows nor withers.
        out.held = Droughts.toll(lone, 4, 500).loss; out.half = Droughts.toll(lone, 2, 500).loss * 2 === Droughts.toll(lone, 0, 500).loss;
        const walker = (type, player) => Droughts.paceOf({ type, player, ...dry }, { speed: 1 }).speed;
        out.pace = [walker('warrior', 'player'), walker('warrior', 'enemy-1'), walker('catapult', 'player')];
        tick(30); out.withered = lone.crop.phase; tick(30); out.grown = Math.round(Droughts.radiusOf(drought)); out.reached = Droughts.at(dry.x + 500, dry.y);
        gameState.difficulty = 'easy'; out.easy = Droughts.targetFor('enemy-1'); gameState.difficulty = 'medium'; const aim = Droughts.targetFor('enemy-1'); out.aims = Math.abs(aim.x - dry.x) <= 500 && aim.y === dry.y;
        Storms.call('player', { x: dry.x + 200, y: dry.y }, [{ x: dry.x - 700, y: dry.y, width: 0, height: 0 }]);
        tick(6); out.ended = gameState.droughts.length;
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { called: true, cost: 100, small: 160, falls: true, beyond: true, moist: 0, held: 0, half: true, pace: [0.8, 1, 1], withered: 'sow', grown: 900, reached: 1, easy: null, aims: true, ended: 0 });
});

test('the witch sells curses for Doom, prayer pays it off, and full Doom turns every curse on the buyer', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [], faith: {}, miracles: [], storms: [], droughts: [], bolts: [], wildlife: [], civilizations: { player: 'kingdom', 'enemy-1': 'emirate' } });
        canFactionSeeEntity = () => true; globalThis.FogOfWar = { getOwnerState: () => 2 };
        const out = {}, towns = Terrain.data.towns;
        Witch.reset(); Witch.settle();
        const [hut] = Witch.huts(), ways = towns.map(town => Math.min(...Witch.huts().filter(({ x, y }) => Terrain.sameLand(town.x, town.y, x - 40, y - 40)).map(({ x, y, width, height }) => Math.hypot(town.x - x - width / 2, town.y - y - height / 2))));
        out.far = Math.min(...ways) > 1900; out.fair = Math.max(...ways) / Math.min(...ways) < 1.25;
        initializePathfinding();
        const door = Witch.doorOf(hut), open = pathfindingGrid.worldToGrid(door.x, door.y), inside = pathfindingGrid.worldToGrid(hut.x + hut.width / 2, hut.y + hut.height / 2);
        out.door = pathfindingGrid.grid[open.y][open.x].walkable; out.solid = !pathfindingGrid.grid[inside.y][inside.x].walkable;
        const field = { x: door.x + 2500, y: door.y }, person = (id, type, player, x, y) => ({ id, type, player, x, y, health: 100, state: 'idle', target: null });
        const foe = person(1, 'warrior', 'enemy-1', field.x, field.y), engine = person(2, 'catapult', 'enemy-1', field.x + 60, field.y), away = person(3, 'warrior', 'enemy-1', field.x + 900, field.y);
        const mine = person(4, 'warrior', 'player', field.x + 2000, field.y);
        const wall = (id, player, x, y) => ({ id, type: 'house', player, x, y, width: 180, height: 156, health: 5000, maxHealth: 5000, trainingQueue: [] });
        const theirs = wall(5, 'enemy-1', field.x, field.y + 100), ours = wall(6, 'player', field.x + 2000, field.y + 300);
        gameState.enemyUnits = [foe, engine, away]; gameState.enemyBuildings = [theirs]; gameState.units = [mine]; gameState.buildings = [ours];
        gameState.gameTime = 100000;
        out.absent = Witch.bargain('player', 'sleep', field);
        gameState.units.push(person(7, 'villager', 'player', door.x, door.y));
        out.empty = Witch.bargain('player', 'sleep', { x: field.x, y: field.y + 3000 });
        out.free = gameState.doom.player?.points || 0;
        out.sleep = Witch.bargain('player', 'sleep', field);
        out.asleep = [foe, engine, away, mine].map(Witch.isAsleep);
        out.shut = Witch.bargain('player', 'blunt', field);
        const loss = (target, damage, attacker) => { const was = target.health; wound(target, damage, attacker); return +(was - target.health).toFixed(2); };
        gameState.gameTime += 500; loss(foe, 10, mine); out.woken = !Witch.isAsleep(foe);
        gameState.gameTime += 26000;
        out.blunt = Witch.bargain('player', 'blunt', field); out.weak = [loss(mine, 10, foe), loss(mine, 10, away)];
        out.owed = gameState.doom.player.points;
        Witch.atone('player', 5, 10); out.paid = +(out.owed - gameState.doom.player.points).toFixed(2);
        gameState.gameTime += 26000;
        out.worm = Witch.bargain('player', 'worm', field); out.eaten = [loss(theirs, 100, mine), loss(ours, 100, away)];
        out.kept = [mine, ours].map(Witch.marks);
        gameState.gameTime += 50000;
        out.last = Witch.bargain('player', 'blunt', field);
        out.reckoned = [Witch.marks(mine), Witch.marks(ours), gameState.doom.player.points, gameState.doom.player.bought.length];
        gameState.gameTime += 41000; out.over = [Witch.marks(mine), Witch.marks(ours)];
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { far: true, fair: true, door: true, solid: true, absent: false, empty: false, free: 0, sleep: true, asleep: [true, false, false, false], shut: false, woken: true,
        blunt: true, weak: [6.5, 10], owed: 65, paid: 5, worm: true, eaten: [160, 100], kept: ['', ''], last: true, reckoned: ['blunt sleep', 'worm', 0, 0], over: ['', ''] });
});

test('free villages trust whoever helps them, send friends goods, remember harm, and computers keep watch', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }, FogOfWar: { getOwnerState: () => 2 }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'blackwood-moor'; gameState.difficulty = 'medium';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'blackwood-moor', seed: Terrain.recipes['blackwood-moor'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [], faith: {}, miracles: [], storms: [], droughts: [], bolts: [], wildlife: [], civilizations: { player: 'kingdom', 'enemy-1': 'emirate' } });
        canFactionSeeEntity = () => true;
        const out = {}, towns = Terrain.data.towns, town = (id, player, { x, y }) => ({ id, type: 'town-center', player, x: x - 630, y: y - 510, width: 1260, height: 1020, health: 5000, maxHealth: 5000, trainingQueue: [] });
        gameState.buildings = [town(1, 'player', towns[0])]; gameState.enemyBuildings = [town(2, 'enemy-1', towns[1])];
        Witch.reset(); Witch.settle(); Villages.reset(); Villages.settle();
        initializePathfinding();
        const [home, far] = Villages.all(), green = Villages.greenOf(home), person = (id, type, player, { x, y }, i = 0) => ({ id, type, player, x: x + i * 30, y, health: 100, state: 'idle', target: null });
        out.count = Villages.all().length;
        out.land = Villages.all().every((village, i) => { const spot = Villages.greenOf(village); return Terrain.sameLand(spot.x, spot.y, towns[i].x, towns[i].y); });
        const tick = seconds => { for (let i = 0; i < seconds * 2; i++) { gameState.gameTime += 500; Villages.update(500); } }, wish = (village, kind) => { village.wish = { kind, until: gameState.gameTime + 150000, done: {} }; };
        gameState.gameTime = 0; tick(61); out.asks = !!home.wish;
        const goods = getResourcesForPlayer('player'); goods.food = 150; goods.wood = 0;
        wish(home, 'bread'); out.alone = Villages.give('player', home.id);
        gameState.units = [person(10, 'villager', 'player', green)];
        out.bread = Villages.give('player', home.id); out.food = goods.food; out.poor = (wish(home, 'bread'), Villages.give('player', home.id)); out.trust = home.trust.player; out.early = home.friend;
        gameState.units.push(person(11, 'priest', 'player', green)); wish(home, 'care'); tick(11); out.nearly = home.trust.player; tick(2); out.cared = home.trust.player; out.friend = home.friend;
        const wood = goods.wood; tick(31); out.sent = [goods.food - out.food, goods.wood - wood];
        gameState.units.push(...[0, 1, 2].map(i => person(20 + i, 'warrior', 'player', green, i))); wish(home, 'watch'); tick(31); out.few = home.trust.player;
        gameState.units.push(person(23, 'warrior', 'player', green, 3)); wish(home, 'watch'); tick(31); out.many = home.trust.player;
        Villages.offend('player', home, 420, 25); out.harm = home.trust.player; Villages.offend('player', home, 900, 25, true); out.hungry = home.wish.kind; out.lost = [home.trust.player, home.friend];
        // A computer sends a third of its army at most, and its soldiers stay until the watch is done.
        gameState.enemyUnits = Array.from({ length: 18 }, (_, i) => ({ ...person(40 + i, 'warrior', 'enemy-1', Villages.greenOf(far), i % 6), y: Villages.greenOf(far).y + 420 + (i / 6 | 0) * 30, state: 'attacking', target: gameState.buildings[0] }));
        wish(far, 'watch'); tick(5); const sent = Envoys.of('enemy-1', 'village'); out.envoys = sent.length;
        for (const unit of sent) Object.assign(unit, { x: unit.envoy.x, y: unit.envoy.y, state: 'idle' });
        updateEnemyAI(sent[0], 5000); out.stays = sent[0].state; const before = Villages.support('enemy-1');
        tick(40); out.won = far.trust['enemy-1']; far.trust['enemy-1'] = 60; far.next = 1e9; Villages.grant(far, 'enemy-1'); out.support = [before, +Villages.support('enemy-1').toFixed(2)]; tick(5); out.back = Envoys.of('enemy-1', 'village').length;
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { count: 2, land: true, asks: true, alone: false, bread: true, food: 50, poor: false, trust: 30, early: null, nearly: 30, cared: 60, friend: 'player', sent: [45, 30], few: 60, many: 90,
        harm: 65, hungry: 'bread', lost: [40, null], envoys: 5, stays: 'idle', won: 30, support: [1, 1.15], back: 0 });
});

test('carts come one after the other, carry more, speed up only supply trips and roads, and stay below a climb', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        let road = false; Terrain.active = () => true; Terrain.roadDistance = () => road ? 20 : 900;
        const out = {}, hall = { id: 1, type: 'town-center', player: 'player', x: 0, y: 0, width: 1260, height: 1020, health: 5000, maxHealth: 5000, trainingQueue: [] };
        gameState.buildings = [hall]; gameState.enemyBuildings = []; Object.assign(getResourcesForPlayer('player'), { food: 9999, wood: 9999, stone: 9999, gold: 9999 });
        const worker = { id: 2, type: 'villager', player: 'player', x: 0, y: 0, health: 25, state: 'returning', gatheredAmount: 5 }, rival = { ...worker, id: 3, player: 'enemy-1' };
        const pace = (unit = worker) => +Carts.paceOf(unit, { speed: 1 }).speed.toFixed(3), look = () => [Carts.inUse(worker), getUnitCarryCapacity(worker), pace()];
        out.hands = look(); gameState.currentAge = 'Hearth Days'; out.early = getUpgradeStatus('pull_cart', hall).state;
        gameState.currentAge = 'Tower Days'; out.order = getUpgradeStatus('beast_cart', hall).label;
        completeResearch({ id: 'pull_cart' }, 'player'); out.pull = look(); road = true; out.road = pace(); road = false;
        out.next = getUpgradeStatus('beast_cart', hall).state; completeResearch({ id: 'beast_cart' }, 'player'); out.beast = look();
        out.off = ['idle', 'moving', 'building', 'attacking'].map(state => pace({ ...worker, state })); out.climb = pace({ ...worker, leg: { kind: 'climb' } });
        out.soldier = pace({ ...worker, type: 'warrior' }); out.rival = pace(rival); out.guest = Carts.inUse({ ...rival, state: 'gathering', cart: 2 });
        return JSON.stringify(out);
    })()`, context));
    assert.deepEqual(result, { hands: [0, 25, 1], early: 'locked', order: 'Needs the Pull Cart first', pull: [1, 40, 1.15], road: 1.322, next: 'available', beast: [2, 70, 1.35],
        off: [1, 1, 1, 1], climb: 1, soldier: 1, rival: 1, guest: 2 });
});

test('crafts come step by step: ploughs, ways, building sites and nets each change the work they are meant to', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, displayName: type => type, buildingName: type => type, checkWinConditions() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ data: [] }) }) }) }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'river-valley';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'river-valley', seed: Terrain.recipes['river-valley'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [] });
        tilemap = new Tilemap(625, 480, 32); tilemap.applyWaterField(gameState.waterField); tilemap.isLoaded = true;
        initializePathfinding(); Ways.reset();
        const out = {}, mods = ensureUpgradeState('player').modifiers, me = { player: 'player' };
        Object.assign(getResourcesForPlayer('player'), { food: 9999, wood: 9999, stone: 9999, gold: 9999 }); gameState.currentAge = 'Tower Days';
        const cards = () => ['beast_plough', 'deep_plough', 'gravel_ways', 'paved_ways', 'timber_scaffold', 'site_hoist', 'cast_nets', 'ring_nets'].filter(id => Crafts.offered(id, 'player'));
        const worker = (id, x, y) => { const unit = { id, type: 'villager', player: 'player', x, y, health: 25, state: 'idle', gatheredAmount: 0, anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } }; gameState.units.push(unit); return unit; };
        const step = ms => { gameState.gameTime += 1000 / 60; updateUnits(1000 / 60); };

        // A shore: dry land with water beside it, and room for a few
        let shore = null;
        for (let x = 2000; x < 18000 && !shore; x += 90) for (let y = 2000; y < 13000 && !shore; y += 90) {
            if (isPointInWater(x, y) || !validateTerrainMovement({ type: 'villager' }, x, y)) continue;
            const spots = Fishing.stands({ type: 'villager', player: 'player', x, y }, x, y, 3, []);
            if (spots.length === 3 && Math.hypot(spots[0].x - x, spots[0].y - y) < 60) shore = { x, y };
        }
        out.first = cards();

        // Fishing: three workers find three places, catch more with nets, and less each when they crowd together
        const crew = [1, 2, 3].map(id => worker(id, shore.x, shore.y));
        out.placed = Fishing.assign(crew, shore.x, shore.y);
        out.apart = crew.every((a, i) => crew.every((b, j) => i === j || Math.hypot(a.shore.x - b.shore.x, a.shore.y - b.shore.y) >= FISHING.apart));
        out.dry = crew.every(({ shore: s }) => !isPointInWater(s.x, s.y) && isPointInWater(s.wx, s.wy));
        for (let t = 0; t < 60 * 20 && !crew.every(unit => unit.atWork); t++) step();
        out.fishing = crew.every(unit => unit.atWork && Fishing.viewOf(unit).level === 0);
        const catchIn = seconds => { crew.forEach(unit => unit.gatheredAmount = 0); for (let t = 0; t < seconds * 60; t++) step(); return crew[0].gatheredAmount; };
        const spear = catchIn(4); completeResearch({ id: 'cast_nets' }, 'player'); const net = catchIn(4);
        out.nets = +(net / spear).toFixed(2); out.crowd = +Fishing.shareOf(crew[0]).toFixed(2); out.guest = Fishing.viewOf({ type: 'villager', catch: Fishing.snapshot(crew[0]) }).level;
        // A full catch goes to the nearest house, and the fisher comes back to the same place.
        for (let r = 260; r < 900 && !gameState.buildings.length; r += 40) for (let i = 0; i < 16 && !gameState.buildings.length; i++) {
            const hx = shore.x + Math.cos(i * 0.393) * r, hy = shore.y + Math.sin(i * 0.393) * r;
            if ([-120, -40, 40, 120].every(dx => [-120, -40, 40, 120].every(dy => validateTerrainMovement(crew[0], hx + dx, hy + dy)))) gameState.buildings = [{ id: 40, type: 'house', player: 'player', x: hx - 60, y: hy - 50, width: 120, height: 100, health: 300, maxHealth: 300 }];
        }
        const place = crew[0].shore, food = getResourcesForPlayer('player').food, seen = new Set();
        crew[0].gatheredAmount = getUnitCarryCapacity(crew[0]);
        for (let t = 0; t < 60 * 45 && !(seen.has('returning') && crew[0].atWork); t++) { step(); seen.add(crew[0].state); }
        out.home = [...seen].sort(); out.fed = getResourcesForPlayer('player').food >= food + 25; out.back = crew[0].atWork && crew[0].shore === place;
        setUnitDestination(crew[1], crew[1].x + 30, crew[1].y); crew[1].state = 'moving'; out.left = Fishing.isFisher(crew[1]);
        gameState.units = [];

        // Ploughing: the furrow is one unbroken line, one team beats one digger, and the harvest grows
        let spot = null;
        for (let x = 4000; x < 16000 && !spot; x += 130) for (let y = 4000; y < 11000 && !spot; y += 130) if ([0, 60, 120, 180, 240, 320].every(dx => [0, 60, 120, 180, 240].every(dy => validateTerrainMovement({ type: 'villager' }, x + dx, y + dy)))) spot = { x, y };
        const farm = { id: 50, type: 'farm', player: 'player', x: spot.x, y: spot.y, width: 320, height: 240, health: 260, maxHealth: 260 }, { length } = Farms.furrow(farm);
        let leap = 0, last = Farms.furrowAt(farm, 0), inside = true;
        for (let d = 4; d <= length; d += 4) { const next = Farms.furrowAt(farm, d); leap = Math.max(leap, Math.hypot(next.x - last.x, next.y - last.y)); inside = inside && next.x > farm.x && next.x < farm.x + 320 && next.y > farm.y && next.y < farm.y + 240; last = next; }
        out.furrow = [leap < 4.6, inside];
        const sowing = helpers => {
            gameState.units = []; farm.crop = null; gameState.buildings = [farm];
            const hands = Array.from({ length: 1 + helpers }, (_, i) => worker(60 + i, farm.x + 40 + i * 30, farm.y + 40)); Farms.assign(farm, hands);
            let t = 0; for (; t < 60 * 90 && farm.crop?.phase !== 'grow'; t++) step();
            return Math.round(t / 60);
        };
        const dug = sowing(0); completeResearch({ id: 'beast_plough' }, 'player'); const light = sowing(0), helped = sowing(3); out.next = cards(); completeResearch({ id: 'deep_plough' }, 'player'); const deep = sowing(0);
        out.faster = dug > light * 2 && helped < light && deep < light && deep > 8; out.times = [dug, light, helped, deep];
        gameState.units = []; for (let t = 0; t < 60 * 90 && farm.crop.phase !== 'ripe'; t++) step();
        out.harvest = farm.crop.food;

        // Ways: feet wear them, only as far as the craft goes; paths heal, gravel stays; everyone is faster
        const walk = (level, steps) => { mods.way = level; for (let i = 0; i < steps; i++) Ways.tread(8000, 7000, 6, WAY.stage * (1 + level)); return Math.round(Ways.at(8000, 7000)); };
        const pace = unit => Ways.paceOf(unit, { speed: 1 }).speed, foe = { type: 'warrior', player: 'enemy-1', x: 8000, y: 7000 };
        const plain = pace({ ...foe, x: 8400 });
        out.ways = [plain, walk(0, 200), pace(foe), walk(1, 200), pace(foe), walk(2, 200), pace(foe)]; out.ship = pace({ ...foe, type: 'warship' });
        const [w1, w2] = [[9000, WAY.stage], [9400, WAY.stage * 2]]; for (const [x, most] of [w1, w2]) for (let i = 0; i < 200; i++) Ways.tread(x, 7000, 6, most);
        for (let i = 0; i < 900; i++) Ways.update(1000);
        out.heals = [Math.round(Ways.at(9000, 7000)), Math.round(Ways.at(9400, 7000))];
        gameState.gameTime += 5000; const hidden = Object.keys(Ways.snapshot(() => false)).length; gameState.gameTime += 5000; const told = { ...Ways.snapshot(() => true) };
        Ways.reset(); for (const key in told) Ways.receive(key, told[key]); out.told = [hidden, Math.abs(Ways.at(9400, 7000) - 170) < 6, pace(foe)];

        // Building sites
        const speed = () => +getBuildMultiplier('player').toFixed(2), before = speed(); completeResearch({ id: 'timber_scaffold' }, 'player'); const scaffold = speed(), hall = { id: 70, type: 'barracks', player: 'player', maxHealth: 100 }, dear = repairPrice(hall, 50).wood;
        completeResearch({ id: 'site_hoist' }, 'player'); out.sites = [+(scaffold - before).toFixed(2), +(speed() - before).toFixed(2), +(repairPrice(hall, 50).wood / dear).toFixed(1)];
        out.rival = ['plough', 'way', 'net', 'building'].map(craft => Crafts.levelOf(craft, { player: 'enemy-1' }));
        return JSON.stringify(out);
    })()`, context));
    const { times, ...rest } = result;
    assert.deepEqual(rest, { first: ['beast_plough', 'gravel_ways', 'timber_scaffold', 'cast_nets'], placed: 3, apart: true, dry: true, fishing: true, nets: 1.55, crowd: 0.81, guest: 1, home: ['gathering', 'returning'], fed: true, back: true, left: false,
        furrow: [true, true], next: ['deep_plough', 'gravel_ways', 'timber_scaffold', 'ring_nets'], faster: true, harvest: 540, ways: [1, 85, 1.1, 170, 1.2, 255, 1.3], ship: 1, heals: [0, 170], told: [0, true, 1.3],
        sites: [0.3, 0.7, 0.5], rival: [0, 0, 0, 1] }, `sowing took ${times}`);
});

test('ships sail bow first, pass each other and gather without their hulls ever touching, backing only out of a crowd', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ data: [] }) }) }) }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'emerald-isles';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'emerald-isles', seed: Terrain.recipes['emerald-isles'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [] });
        tilemap = new Tilemap(625, 480, 32); tilemap.applyWaterField(gameState.waterField); tilemap.isLoaded = true;
        initializePathfinding();
        const probe = { type: 'warship' }, open = (x, y) => [0, 1, 2, 3, 4, 5, 6, 7].every(i => [220, 440].every(r => validateTerrainMovement(probe, x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r)));
        let sea = null;
        for (let x = 1500; x < 18500 && !sea; x += 150) for (let y = 1500; y < 13800 && !sea; y += 150) if (open(x, y)) sea = { x, y };
        const around = i => ({ x: sea.x + Math.cos(i * 0.785) * 390, y: sea.y + Math.sin(i * 0.785) * 390 }), types = ['warship', 'transportLarge', 'fishingBoat', 'transportSmall'];
        const ships = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ id: i + 1, type: types[i % 4], player: 'player', ...around(i), prevX: 0, prevY: 0, health: 100, state: 'idle', anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } }));
        gameState.units = ships;
        let least = Infinity, astern = 0;
        const run = seconds => { for (let t = 0; t < seconds * 60; t++) {
            const was = ships.map(ship => [ship.x, ship.y]);
            gameState.gameTime += 1000 / 60; updateUnits(1000 / 60);
            ships.forEach((ship, i) => { if ((ship.x - was[i][0]) * Math.cos(ship.heading) + (ship.y - was[i][1]) * Math.sin(ship.heading) < -0.3) astern++; });
            if (t % 4 === 0) ships.forEach((a, i) => ships.slice(i + 1).forEach(b => least = Math.min(least, waterBetween(hullOf(a), hullOf(b)))));
        } };
        ships.forEach((ship, i) => { const to = around(i + 4); setUnitDestination(ship, to.x, to.y); });
        run(45);
        const across = ships.filter((ship, i) => Math.hypot(ship.x - around(i + 4).x, ship.y - around(i + 4).y) < 60).length, asternAcross = astern;
        ships.forEach(ship => setUnitDestination(ship, sea.x, sea.y));
        run(45);
        return JSON.stringify({ across, astern: asternAcross, backed: astern, apart: least > 0, least, together: ships.filter(ship => Math.hypot(ship.x - sea.x, ship.y - sea.y) < 380).length });
    })()`, context));
    // Eight ships meeting in one spot may back out of the jam, for a moment only.
    assert.ok(result.astern < 8 * 45 * 60 * 0.01 && result.backed < 8 * 90 * 60 * 0.01, JSON.stringify(result));
    assert.deepEqual({ ...result, least: 0, astern: 0, backed: 0 }, { across: 8, astern: 0, backed: 0, apart: true, least: 0, together: 8 }, JSON.stringify(result));
});

test('a ship lying bow on to the shore between two others backs out, and guns stop once a carrier is laid up', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, updateSelectionInfo() {}, canPlayerSeeEntity: () => true, performance: { now: () => Date.now() },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ data: [] }) }) }) }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'emerald-isles';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'emerald-isles', seed: Terrain.recipes['emerald-isles'].seeds[0], towns: 2 });
        Object.assign(gameState, { worldObjects: [], enemyUnits: [], enemyBuildings: [], units: [], buildings: [] });
        tilemap = new Tilemap(625, 480, 32); tilemap.applyWaterField(gameState.waterField); tilemap.isLoaded = true;
        initializePathfinding();
        const probe = { type: 'warship' }, fits = (x, y) => validateTerrainMovement(probe, x, y) && isSpawnPathable(x, y, 'warship');
        // A straight stretch of shore with land to the east and open water to the west.
        let berth = null;
        for (let y = 1500; y < 13800 && !berth; y += 60) for (let x = 2500; x < 18500 && !berth; x += 20)
            if (!validateTerrainMovement(probe, x + 12, y) && [-80, 0, 80].every(side => [0, 100, 200, 300, 400, 500, 600, 700].every(d => fits(x - d, y + side)))) berth = { x, y };
        const ships = [0, 80, -80].map((side, i) => ({ id: i + 1, type: 'warship', player: 'player', x: berth.x, y: berth.y + side, heading: 0, prevX: 0, prevY: 0, health: 220, state: 'idle', anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } }));
        gameState.units = ships;
        const [ship] = ships, goal = { x: berth.x - 640, y: berth.y };
        setUnitDestination(ship, goal.x, goal.y);
        let astern = 0, least = Infinity;
        for (let t = 0; t < 60 * 25; t++) {
            const { x, y } = ship;
            gameState.gameTime += 1000 / 60; updateUnits(1000 / 60);
            if ((ship.x - x) * Math.cos(ship.heading) + (ship.y - y) * Math.sin(ship.heading) < -0.3) astern++;
            least = Math.min(least, ...ships.slice(1).map(other => waterBetween(hullOf(ship), hullOf(other))));
        }
        // A computer's empty carrier at the end of her way home: not taken off while someone fires on her.
        const carrier = { id: 9, type: 'transportLarge', player: 'enemy-1', x: goal.x, y: goal.y + 300, health: 50, state: 'idle', cargo: [], ferry: { homeward: true, tries: 0 } };
        gameState.enemyUnits = [carrier];
        ship.state = 'attacking'; ship.target = carrier;
        tendFerries();
        const underFire = gameState.enemyUnits.length;
        ship.state = 'idle'; ship.target = null;
        tendFerries();
        return JSON.stringify({ left: Math.round(Math.hypot(ship.x - goal.x, ship.y - goal.y)), astern, least, underFire, after: gameState.enemyUnits.length, fairGame: isUnitOnBattlefield(carrier) });
    })()`, context));
    assert.ok(result.astern > 20 && result.left < 60 && result.least > -0.5, JSON.stringify(result));
    assert.deepEqual([result.underFire, result.after, result.fairGame], [1, 0, false]);
});

test('River Valley routes through the castle gate and uses exact points around its walls', () => {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js'
    ]);
    const result = vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        gameState.waterLayout = 'river-valley';
        // The square court of Noctharn
        if (typeof LAN_RULES !== 'undefined') gameState.soloCivilizations = { player: 'night-court' };
        gameState.buildings.push({ type:'town-center', x:1000, y:980, width:1200, height:1200, player:'player' });
        initializePathfinding();
        const probe = { type:'villager' };
        const open = validateTerrainMovement(probe, 1600, 1830);
        const wall = validateTerrainMovement(probe, 1170, 1700);
        const fountain = validateTerrainMovement(probe, 1600, 1700);
        const start = { x:1603, y:2122 };
        const goal = { x:1590, y:1831 };
        const gate = findPath(start.x, start.y, goal.x, goal.y, probe.type);
        const nextGoal = { x:1595, y:1838 };
        const repeatedCell = findPath(start.x + 1, start.y, nextGoal.x, nextGoal.y, probe.type);
        const around = findPath(1600, 1830, 1030, 1680, probe.type);
        const safe = around?.slice(1).every((point,i) => pathfinder.hasTerrainFootprintLineOfSight(
            around[i].x, around[i].y, point.x, point.y, probe.type));
        const size = GAME_CONFIG.buildings.townCenter;
        Object.assign(gameState.buildings[0], { width: size.width, height: size.height });
        updatePathfindingGrid();
        const smallerGate = findPath(1000 + size.width * 0.5, 980 + size.height * 0.92,
            1000 + size.width * 0.50, 980 + size.height * 0.71, probe.type);
        return { open, wall, fountain, gate, repeatedCell, around: around?.length, safe, smallerGate: smallerGate?.length };
    })())`, context);
    const actual = JSON.parse(result);
    assert.equal(actual.open, true);
    assert.equal(actual.wall, false);
    assert.equal(actual.fountain, false);
    assert.deepEqual(actual.gate, [{ x: 1603, y: 2122 }, { x: 1590, y: 1831 }]);
    assert.deepEqual(actual.repeatedCell, [{ x: 1604, y: 2122 }, { x: 1595, y: 1838 }]);
    assert.ok(actual.around > 2);
    assert.equal(actual.safe, true);
    assert.equal(actual.smallerGate, 2);
});

test('every palace has solid walls, an open court that can be reached from the front, and a way round', () => {
    const context = load(['js/config.js', 'js/lan-rules.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/upgrades.js', 'js/civilizations.js', 'js/pathfinding.js', 'js/units.js']);
    for (const people of ['kingdom', 'emirate', 'iron-host', 'night-court', 'warlike-clan']) {
        const seen = JSON.parse(vm.runInContext(`JSON.stringify((() => {
            Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
            gameState.waterLayout = 'river-valley';
            gameState.soloCivilizations = { player: '${people}' };
            gameState.buildings = [{ id: 1, type:'town-center', x:970, y:1090, width:1260, height:1020, player:'player' }];
            initializePathfinding();
            const parts = getBuildingGroundParts(gameState.buildings[0]), at = (x, z) => [1600 + x, 1600 + z];
            const free = (x, z) => validateTerrainMovement({ type:'villager' }, ...at(x, z));
            const way = (a, b) => (findPath(...at(...a), ...at(...b), 'elite') || []).length;
            // Every palace keeps the way open between its gate and the middle of its court
            // Wherever someone can stand within the walls, there is a way out.
            let trapped = 0;
            for (let x = -610; x <= 610; x += 53) for (let z = -490; z <= 490; z += 43) if (free(x, z) && !way([x, z], [0, 590])) trapped++;
            return { trapped, inside: parts.every(p => p.x >= 970 && p.y >= 1090 && p.x + p.width <= 2230 && p.y + p.height <= 2110),
                keep: free(0, -200), court: free(0, 232), enter: way([0, 560], [0, 232]), round: way([-670, 0], [670, -40]) };
        })())`, context));
        assert.equal(seen.inside, true, people + ' palace leaves its plot');
        assert.equal(seen.trapped, 0, people + ' palace has pockets without a way out');
        assert.equal(seen.keep, false, people + ' palace can be walked through');
        assert.equal(seen.court, true, people + ' court');
        assert.ok(seen.enter > 1, people + ' court cannot be reached');
        assert.ok(seen.round > 1, people + ' has no way round');
    }
});

test('single-player wall runs validate all sections and preserve independent health when gates are installed', () => {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/upgrades.js',
        'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js'
    ], { showNotification: () => {}, checkWinConditions: () => {} });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        let plateau = false;
        Object.assign(Terrain, { active: () => true, isCliffCell: () => false, cliffWithin: x => plateau && Math.abs(x - 1600) < 40, sheerWithin: () => false, intersectsCliff: () => false,
            cliffDistances: () => new Float32Array(1e6).fill(Infinity) });
        let hill = 160;
        Terrain.elevation = x => plateau ? hill * Math.min(1, Math.max(0, (x - 1440) / 160)) : 0;
        gameState.waterLayout = 'river-valley';
        gameState.resources = { wood: 100, stone: 100 };
        const worker = { id: 1, type: 'villager', player: 'player', x: 1340, y: 1460, health: 25, state: 'idle' };
        gameState.units.push(worker);
        const start = { x: 1280, y: 1600 }, end = { x: 1760, y: 1600 };
        const water = { type: 'water', x: 1340, y: 1590, width: 32, height: 20 };
        gameState.worldObjects.push(water);
        const wet = wallPlacementPlan(start, end, 'player').reason;
        // Water across the third section ends the wall after two.
        gameState.worldObjects[0] = { ...water, x: 1680 };
        const cut = wallPlacementPlan(start, end, 'player'), short = [cut.sections.length, cut.blocked.length, cut.stopped, cut.cost.stone];
        gameState.worldObjects[0] = { type: 'obstacle', x: 1340, y: 1587, width: 24, height: 24 };
        const obstructed = placeWallRun(start, end, [worker.id], 'player');
        const untouched = gameState.resources.stone === 100 && gameState.buildings.length === 0;
        gameState.worldObjects = [];
        plateau = true;
        const uneven = wallPlacementPlan(end, start, 'player').stopped;
        hill = 100;                             // steep ground under the whole section, but no cliff
        const sloping = wallPlacementPlan({ ...start }, end, 'player').sections.length;
        plateau = false;
        worker.y = 1600;
        const occupied = wallPlacementPlan(start, end, 'player').reason;
        worker.y = 1460;
        const placed = placeWallRun(start, end, [worker.id, worker.id], 'player');
        const [first, second, third] = gameState.buildings;
        const assigned = first.construction.workerIds.length;
        first.health -= 4;
        Object.assign(worker, worker.buildSpot);
        updateConstructionSites(9000);
        const firstHealth = first.health;
        const buildingSecond = worker.buildTargetId === second.id;
        handleBuildingDestruction(second);
        const buildingThird = worker.buildTargetId === third.id;
        Object.assign(worker, worker.buildSpot);
        updateConstructionSites(9000);
        const corner = wallPlacementPlan({ x: 1760, y: 1600 }, { x: 1920, y: 1760 }, 'player');
        const wallCost = [gameState.resources.wood, gameState.resources.stone];
        const small = configureWallGate(first, 'player', { upgrade: 'smallGate' });
        const duplicate = configureWallGate(first, 'player', { upgrade: 'smallGate' });
        const large = configureWallGate(third, 'player', { upgrade: 'largeGate' });
        gameState.selectedBuilding = first;
        const sameRun = isWallRunSelected(first) && isWallRunSelected(third) && !isWallRunSelected({ player: 'player' });
        return { wet, short, sloping, obstructed, untouched, uneven, occupied, placed, assigned, firstHealth, buildingSecond, buildingThird,
            thirdFinished: !third.underConstruction, count: gameState.buildings.length, corner: !corner.reason,
            wallCost, small, duplicate, large, sameRun,
            sections: gameState.buildings.map(section => [section.type, section.health]) };
    })())`, context));
    assert.deepEqual(result, { wet: 'Walls require dry ground.', short: [2, 1, 'Walls require dry ground.', 24], sloping: 3, obstructed: false, untouched: true,
        uneven: 'The cliff is too steep for a wall.', occupied: 'Move units clear of the wall first.',
        placed: true, assigned: 1, firstHealth: 456, buildingSecond: true, buildingThird: true,
        thirdFinished: true, count: 2, corner: true, wallCost: [85, 64], small: true, duplicate: false,
        large: true, sameRun: true, sections: [['smallGate', 456], ['largeGate', 460]] });
});

test('walls run at any angle, take hold of the ends of own walls and close a ring', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/upgrades.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js'],
        { showNotification: () => {}, checkWinConditions: () => {} });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        Terrain.elevation = () => 0; gameState.waterLayout = 'river-valley'; gameState.resources = { wood: 9999, stone: 9999 };
        const worker = { id: 1, type: 'villager', player: 'player', x: 1600, y: 1000, health: 25, state: 'idle' }; gameState.units.push(worker);
        // Every single degree is kept, and the wall ends just where it was asked to.
        let off = 0, miss = 0, shortest = Infinity;
        for (let degree = 0; degree < 360; degree++) {
            const a = degree * Math.PI / 180, end = { x: 1600 + Math.cos(a) * 500, y: 1700 + Math.sin(a) * 500 }, { sections } = wallPlacementPlan({ x: 1600, y: 1700 }, end, 'player'), { ux, uy, length } = sections[0].footprint, last = wallEnds(sections.at(-1).footprint)[1];
            off = Math.max(off, Math.abs(Math.atan2(Math.sin(Math.atan2(uy, ux) - a), Math.cos(Math.atan2(uy, ux) - a))) * 180 / Math.PI); miss = Math.max(miss, Math.hypot(last.x - end.x, last.y - end.y)); shortest = Math.min(shortest, length);
        }
        // A ring of seven corners, each clicked a little wide of the mark
        const at = i => ({ x: 1600 + Math.cos(i * Math.PI * 2 / 7) * 420, y: 1700 + Math.sin(i * Math.PI * 2 / 7) * 420 });
        const ring = Array.from({ length: 7 }, (_, i) => placeWallRun({ x: at(i).x + (i ? 13 : 0), y: at(i).y - (i ? 9 : 0) }, { x: at(i + 1).x + (i === 6 ? 20 : 0), y: at(i + 1).y }, [1], 'player')).every(Boolean);
        for (const wall of gameState.buildings) wall.underConstruction = false;
        markPathfindingDirty();
        const leaves = unit => { const end = findPath(1600, 1700, 2500, 1700, unit)?.at(-1); return !!end && Math.hypot(end.x - 2500, end.y - 1700) < 60; }, own = { type: 'villager', player: 'player' }, foe = { type: 'warrior', player: 'enemy-1' };
        const closed = !leaves(own) && !leaves(foe), gate = configureWallGate(gameState.buildings[0], 'player', { upgrade: 'largeGate' });
        const first = wallEnds(gameState.buildings[3].wallFootprint)[1];
        const stub = wallPlacementPlan({ x: 700, y: 700 }, { x: 720, y: 710 }, 'player').reason, foreign = snapWallPoint(first.x + 9, first.y, 'enemy-1').x === Math.round(first.x + 9);
        return { straight: off < 0.12, exact: miss < 0.8, long: shortest >= 156, ring, closed, gate, through: [leaves(own), leaves(foe)], again: snapWallPoint(first.x, first.y, 'player').x === first.x, stub, foreign };
    })())`, context));
    assert.deepEqual(result, { straight: true, exact: true, long: true, ring: true, closed: true, gate: true, through: [true, false], again: true, stub: 'Choose a point further away to end the wall.', foreign: true });
});

test('walls take hold of own towers at any angle, towers of wall ends and joints, without a gap and without blocking a gate', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/upgrades.js', 'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/resources.js', 'js/defense-towers.js'],
        { showNotification: () => {}, checkWinConditions: () => {} });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        Terrain.elevation = () => 0; gameState.waterLayout = 'river-valley'; gameState.resources = { wood: 99999, stone: 99999 };
        gameState.units.push({ id: 1, type: 'villager', player: 'player', x: 1600, y: 800, health: 25, state: 'idle' });
        let id = 100; const tower = (x, y, player = 'player') => { const made = { id: ++id, type: 'defenseTower', player, x: x - 55, y: y - 55, width: 110, height: 110, health: 500, maxHealth: 500 }; getBuildingContainerForPlayer(player).push(made); return made; };
        const wall = (a, b) => placeWallRun(a, b, [1], 'player'), out = {}, clear = () => { gameState.buildings = []; gameState.enemyBuildings = []; };
        const open = () => { for (const building of gameState.buildings) building.underConstruction = false; markPathfindingDirty(); }, leaves = unit => { const end = findPath(1600, 1600, 2600, 1600, unit)?.at(-1); return !!end && Math.hypot(end.x - 2600, end.y - 1600) < 60; };
        const own = { type: 'villager', player: 'player' }, foe = { type: 'warrior', player: 'enemy-1' };
        // Every direction out of a tower
        tower(1600, 1600); let bad = 0;
        for (let degree = 0; degree < 360; degree++) { const a = degree * Math.PI / 180, { reason, sections } = wallPlacementPlan({ x: 1625, y: 1580 }, { x: 1600 + Math.cos(a) * 500, y: 1600 + Math.sin(a) * 500 }, 'player'); if (reason || sections.length !== 3 || Math.abs(Math.hypot(wallEnds(sections[0].footprint)[0].x - 1600, wallEnds(sections[0].footprint)[0].y - 1600) - 26) > 0.5) bad++; }
        out.bad = bad; out.foreign = [snapWallPoint(1610, 1600, 'enemy-1').x, wallPlacementPlan({ x: 1610, y: 1600 }, { x: 2000, y: 1600 }, 'enemy-1').reason];
        out.two = [wall({ x: 1600, y: 1600 }, { x: 2000, y: 1600 }), wall({ x: 1600, y: 1600 }, { x: 1900, y: 1850 }), wallPlacementPlan({ x: 1600, y: 1600 }, { x: 2000, y: 1660 }, 'player').reason];
        // A ring: four towers, four walls
        clear(); const spots = [[1300, 1300], [1900, 1320], [1880, 1900], [1310, 1890]], towers = spots.map(spot => tower(...spot));
        out.ring = spots.map(([x, y], i) => wall({ x: x + 20, y: y - 14 }, { x: spots[(i + 1) % 4][0] - 18, y: spots[(i + 1) % 4][1] + 9 })); open();
        out.closed = [leaves(own), leaves(foe)];
        out.gate = gameState.buildings.filter(({ type }) => type === 'cityWall').slice(3, 4).map(section => configureWallGate(section, 'player', { upgrade: 'largeGate' })); out.through = [leaves(own), leaves(foe)];
        // The tower falls. Built anew it finds the same place.
        const fallen = towers[3]; gameState.buildings = gameState.buildings.filter(other => other !== fallen); markPathfindingDirty();
        const again = snapTower(1322, 1870, 'player'); out.again = Math.hypot(again.x - 1310, again.y - 1890) < 1;
        out.place = [canPlaceBuilding('defenseTower', again.x, again.y, 'player'), canPlaceBuilding('defenseTower', again.x, again.y), canPlaceBuilding('defenseTower', again.x, again.y, 'enemy-1'), canPlaceBuilding('house', again.x, again.y, 'player')];
        tower(again.x, again.y); markPathfindingDirty(); out.mended = leaves(foe);
        // Onto the free end and the joints of a wall, but not into the middle of a section or a gate
        clear(); wall({ x: 1000, y: 1000 }, { x: 1480, y: 1000 }); open();
        const end = snapTower(1500, 1020, 'player'), joint = snapTower(1170, 990, 'player'); out.end = [Math.round(end.x), Math.round(end.y)]; out.joint = [Math.round(joint.x), Math.round(joint.y)];
        out.onto = [end, joint, { x: 1080, y: 1000 }].map(({ x, y }) => canPlaceBuilding('defenseTower', x, y, 'player'));
        out.beside = configureWallGate(gameState.buildings[1], 'player', { upgrade: 'largeGate' }); out.blocked = canPlaceBuilding('defenseTower', joint.x, joint.y, 'player');
        gameState.buildings[1].type = 'cityWall'; tower(joint.x, joint.y); out.tooClose = configureWallGate(gameState.buildings[1], 'player', { upgrade: 'largeGate' }); out.far = snapTower(700, 700, 'player');
        // Towers side by side are joined by a short piece; archers climb a walled tower from behind as well.
        clear(); const left = tower(1500, 1500); tower(1640, 1500); out.short = wall({ x: 1500, y: 1500 }, { x: 1640, y: 1500 });
        const archer = { id: 7, type: 'archer', player: 'player', x: 1500, y: 1440, health: 40, state: 'idle', garrisonTargetId: left.id }; out.behind = boardDefenseTower(archer);
        return out;
    })())`, context));
    assert.deepEqual(result, { bad: 0, foreign: [1610, 'A building is in the way.'], two: [true, true, 'That corner is too sharp.'], ring: [true, true, true, true], closed: [false, false], gate: [true], through: [true, false],
        again: true, place: [true, false, false, false], mended: false, end: [1506, 1000], joint: [1160, 1000], onto: [true, true, false], beside: true, blocked: false, tooClose: false, far: { x: 700, y: 700 }, short: true, behind: true });
});

test('villagers mend a damaged building for half its price, stop when the stores run dry and stand down when it is whole', () => {
    const notes = [];
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/upgrades.js',
        'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js'
    ], { showNotification: text => notes.push(text), checkWinConditions: () => {}, displayName: type => type, buildingName: type => type });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        Object.assign(Terrain, { active: () => true, isCliffCell: () => false, cliffWithin: () => false, intersectsCliff: () => false,
            cliffDistances: () => new Float32Array(1e6).fill(Infinity) });
        Terrain.elevation = () => 0;
        gameState.resources = { wood: 20, food: 0, gold: 0, stone: 0 };
        const barracks = { id: 50, type: 'barracks', player: 'player', x: 1500, y: 1500, width: 288, height: 244, health: 600, maxHealth: 1200 };
        const site = { id: 51, type: 'house', player: 'player', x: 900, y: 900, width: 180, height: 156, health: 30, maxHealth: 550, underConstruction: true };
        gameState.buildings.push(barracks, site);
        const worker = { id: 1, type: 'villager', player: 'player', x: 1400, y: 1400, health: 25, state: 'idle' };
        gameState.units.push(worker);
        const whole = canRepairBuilding({ ...barracks, health: 1200 }) || canRepairBuilding(site) || canRepairBuilding({ ...barracks, health: 0 });
        const assigned = assignWorkersToConstruction(barracks, [worker]);
        Object.assign(worker, worker.buildSpot);
        updateRepairs(9000);                     // 9 of 45 seconds: a fifth of its health
        const mended = Math.round(barracks.health), paid = +(20 - gameState.resources.wood).toFixed(2), working = worker.state;
        gameState.resources.wood = 0;
        updateRepairs(9000);
        const stalled = Math.round(barracks.health);
        gameState.resources.wood = 1000;
        for (let i = 0; i < 6; i++) updateRepairs(9000);
        return { whole, assigned, mended, paid, working, stalled, health: barracks.health, left: !barracks.repair,
            free: worker.state === 'idle' && worker.buildTargetId === null, spent: +(1000 - gameState.resources.wood).toFixed(2) };
    })())`, context));
    result.warned = notes.filter(note => note.startsWith('Not enough')).length;
    assert.deepEqual(result, { whole: false, assigned: 1, mended: 840, paid: 17.5, working: 'building', stalled: 840, warned: 1,
        health: 1200, left: true, free: true, spent: 26.25 });
});

test('gate routes respect allegiance and vehicle size, and destroying one diagonal wall section opens a breach', () => {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/upgrades.js',
        'js/pathfinding.js', 'js/units.js', 'js/buildings.js', 'js/walls.js'
    ], { showNotification: () => {}, checkWinConditions: () => {} });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        gameState.waterLayout = 'river-valley';
        gameState.civilizations = { player: 'kingdom', player2: 'emirate' };
        const section = (x, y) => {
            const axis = Math.SQRT1_2;
            const wallFootprint = wallBox(x, y, WALL_SPACING * Math.SQRT2, WALL_DEPTH, axis, axis);
            const building = { ...wallFootprint, wallFootprint, id: generateId(), type: 'cityWall',
                player: 'player', health: 180, maxHealth: 460, gateLocked: false };
            gameState.buildings.push(building);
            return building;
        };
        const left = section(1360, 1360);
        const gate = section(1520, 1520);
        const right = section(1680, 1680);
        const villager = { id: 12, type: 'villager', player: 'player', x: 1420, y: 1620, health: 25, state: 'idle' };
        const enemy = { type: 'villager', player: 'player2' };
        const siege = { type: 'catapult', player: 'player' };
        const route = unit => findPath(1420, 1620, 1620, 1420, unit);
        const open = unit => validateTerrainMovement(unit, 1520, 1520);
        const upgraded = configureWallGate(gate, 'player', { upgrade: 'smallGate' });
        const small = [open(villager), open(enemy), open(siege), route(villager)?.length, route(enemy)?.length, route(siege)?.length];
        configureWallGate(gate, 'player', { upgrade: 'largeGate' });
        const large = [open(siege), route(siege)?.length];
        gameState.units.push(villager);
        Object.assign(villager, { x: 1520, y: 1520 });
        const occupied = configureWallGate(gate, 'player', { locked: true });
        Object.assign(villager, { x: 1420, y: 1620 });
        const locked = configureWallGate(gate, 'player', { locked: true }) && !open(villager) && route(villager)?.length > 2;
        const foreign = configureWallGate(gate, 'player2', { locked: false });
        const damage = gate.health;
        const diagonalCornerClear = validateTerrainMovement(villager, left.x + 8, left.y + left.height - 8);
        handleBuildingDestruction(gate);
        const breach = open(enemy) && route(enemy)?.length === 2;
        const neighbors = [left, right].every(b => b.health === 180 && !validateTerrainMovement(enemy, b.cx, b.cy));
        return { upgraded, small, large, locked, foreign, occupied, damage, diagonalCornerClear, breach, neighbors };
    })())`, context));
    assert.equal(result.upgraded, true);
    assert.deepEqual(result.small.slice(0, 4), [true, false, false, 2]);
    assert.ok(result.small[4] > 2 && result.small[5] > 2);
    assert.deepEqual(result.large, [true, 2]);
    assert.deepEqual({ ...result, small: undefined, large: undefined }, {
        upgraded: true, small: undefined, large: undefined, locked: true, foreign: false, occupied: false,
        damage: 180, diagonalCornerClear: true, breach: true, neighbors: true
    });
});

test('suspended audio does not accumulate scheduled sound nodes', () => {
    let nodes=0;
    class AudioContext {
        state='suspended';
        createGain(){return {gain:{value:0},connect:()=>{}};}
        createOscillator(){nodes++;throw new Error('must not schedule while suspended');}
        createBufferSource(){nodes++;throw new Error('must not schedule while suspended');}
    }
    const context=load(['js/sfx.js'],{window:{AudioContext},performance:{now:()=>1000}});
    vm.runInContext('for(let i=0;i<10000;i++){SFX.swordHit();SFX.siegeFire();}',context);
    assert.equal(nodes,0);
});

test('rapid entity creation does not collide and surplus housing survives the population ceiling', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js']);
    assert.equal(vm.runInContext('new Set(Array.from({length:100000},generateId)).size', context), 100000);
    vm.runInContext("addPopulationCapForPlayer('player',300); addPopulationCapForPlayer('player',-50)", context);
    assert.equal(vm.runInContext('gameState.population.max', context), 200);
    vm.runInContext("addPopulationCapForPlayer('player',-100)", context);
    assert.equal(vm.runInContext('gameState.population.max', context), 155);
});

test('four hours of reinforcements deploy in front, stay capped, and replace losses', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/units.js', 'js/ai.js'], {
        tilemap:null, showNotification:() => {}
    });
    vm.runInContext(`gameState.buildings.push({id:1, player:'player',type:'town-center',x:2000,y:2000,width:100,height:100});
        gameState.enemyBuildings.push({id:2,player:'enemy-1',type:'town-center',x:6000,y:6000,width:100,height:100});
        createEnemyBase();
        for(let minute=0;minute<240;minute++) AIManager.tick(60000);`, context);
    assert.equal(vm.runInContext('gameState.enemyUnits.length', context), 120);
    assert.equal(vm.runInContext('gameState.enemyUnits.every(unit => unit.y > 6100)', context), true);
    vm.runInContext('gameState.enemyUnits.splice(0,10); AIManager.tick(90000)', context);
    assert.equal(vm.runInContext('gameState.enemyUnits.length', context), 120);
});

test('every difficulty begins with peace, its waves keep growing, and several computers share the work', () => {
    const play = (difficulty, rivals = 1) => {
        const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/units.js', 'js/ai.js'], { tilemap: null, showNotification: () => {} });
        return JSON.parse(vm.runInContext(`gameState.difficulty=${JSON.stringify(difficulty)};
            gameState.buildings.push({id:1,player:'player',type:'town-center',x:2000,y:2000,width:100,height:100});
            for(let i=1;i<=${rivals};i++) gameState.enemyBuildings.push({id:i+1,player:'enemy-'+i,type:'town-center',x:4000+i*1500,y:6000,width:100,height:100});
            const waves=[], engines=new Set(['catapult','ballista','vehicle']); let siegeAt=0;
            for(let second=1;second<=1500;second++) { AIManager.tick(1000); const n=gameState.enemyUnits.length;
                if(n) { waves.push([second,n]); if(!siegeAt&&gameState.enemyUnits.some(unit=>engines.has(unit.type))) siegeAt=second; }
                gameState.enemyUnits.length=0; }                                     // every wave is beaten at once
            JSON.stringify({ first:waves[0], gap:waves[1][0]-waves[0][0], last:waves.at(-1)[1], grows:waves.every(([,n],i)=>!i||n>=waves[i-1][1]-1), siegeAt })`, context));
    };
    const [easy, medium, hard] = ['easy', 'medium', 'hard'].map(level => play(level));
    assert.deepEqual([easy, medium, hard].map(({ first, gap }) => [...first, gap]), [[360, 3, 120], [240, 4, 90], [180, 4, 60]]);
    for (const level of [easy, medium, hard]) assert.ok(level.grows && level.last > level.first[1] * 2, JSON.stringify(level));
    assert.ok(easy.last < medium.last && medium.last < hard.last && hard.siegeAt < medium.siegeAt && (!easy.siegeAt || medium.siegeAt < easy.siegeAt), JSON.stringify([easy, medium, hard]));
    const three = play('medium', 3);
    assert.ok(three.last > medium.last && three.last < medium.last * 2, JSON.stringify([medium, three]));
    assert.deepEqual(play('unknown'), medium);
});

test('attackers take turns to search, and a long search is carried on without changing its result', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js', 'js/ai.js'], {
        showNotification() {}, performance: { now: () => 0 }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        Object.assign(GAME_CONFIG.world, { width: 6400, height: 6400 });
        GAME_CONFIG.pathfinding.cellsPerStep = 300;
        initializePathfinding();
        const grid = pathfindingGrid;
        // Exact searches, on open ground with a wall across it that leaves one gap at the far end.
        grid.useGroundPlans = true;
        for (const row of grid.grid) for (const cell of row) Object.assign(cell, { solidDistanceSq: Infinity, objectGap: Infinity, shoreClearance: Infinity });
        const wall = gap => { for (let x = 0; x < grid.width; x++) grid.grid[100][x].walkable = !(x < grid.width - gap); grid.version++; __pathCache.clear(); };
        validateTerrainMovement = (unit, x, y) => { const c = grid.worldToGrid(x, y); return grid.isValidCell(c.x, c.y) && grid.grid[c.y][c.x].walkable; };
        const units = [1, 2, 3].map(id => ({ id, type: 'militia', player: 'enemy-1', x: 800 + id * 32, y: 2400, target: {} }));
        const run = goNear => {
            const routes = new Map(), most = []; let steps = 0;
            while (routes.size < units.length && steps < 2000) {
                steps++; const before = pathfinder.cellsSearched;
                PathTurns.begin();
                for (const unit of units) if (!routes.has(unit)) { const r = PathTurns.route(unit, 800, 4000, goNear); if (r !== undefined) routes.set(unit, r); }
                most.push(pathfinder.cellsSearched - before);
            }
            return { steps, most: Math.max(...most), ends: units.map(u => routes.get(u)?.at(-1) || null) };
        };
        wall(6); const open = run(false), whole = (__pathCache.clear(), pathfinder._routes = null, findPath(units[0].x, 2400, 800, 4000, units[0], false)?.at(-1));
        wall(0); const shut = run(false), searched = pathfinder.cellsSearched, near = run(true);
        return JSON.stringify({ open, whole, shut, near });
    })()`, context));
    assert.ok(result.open.steps > 3, 'the long search is spread over steps');
    for (const part of ['open', 'shut', 'near']) assert.ok(result[part].most <= 600, part + ' searched ' + result[part].most + ' cells in one step');
    assert.deepEqual(result.open.ends, [result.whole, result.whole, result.whole]);
    assert.deepEqual(result.shut.ends, [null, null, null]);
    assert.ok(result.shut.steps < 200 && result.near.steps < 20, 'what one has found out the others know');
    assert.ok(result.near.ends.every(end => end && end.y < 3200), 'they march to the near side of the wall');
});

test('delivery search work is bounded even when every candidate is unreachable', () => {
    let searches = 0;
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/units.js'], {
        findPath:() => { searches++; return null; }
    });
    vm.runInContext(`validateTerrainMovement=()=>true;
        getResourceDeliveryCandidates=()=>Array.from({length:100},(_,i)=>({x:100+i,y:100}));
        planResourceDelivery({x:200,y:200,type:'villager'}, {id:1,x:0,y:0,width:50,height:50});`, context);
    assert.equal(searches, 4);
});

test('unit death releases selection, cargo population and paths exactly once', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/units.js'], {});
    vm.runInContext(`gameState.population.current=3;
        const boat={id:1,player:'player',type:'transportLarge',health:0,path:[{}],
            cargo:[{player:'player'},{player:'player'}]};
        gameState.units.push(boat); gameState.selectedUnits.push(boat);
        handleUnitDeath(boat); handleUnitDeath(boat);`, context);
    assert.equal(vm.runInContext('gameState.population.current', context), 0);
    assert.equal(vm.runInContext('gameState.selectedUnits.length + gameState.units.length', context), 0);
});

test('control groups resolve current entities rather than retaining old objects', () => {
    const context=load(['js/config.js','js/game-state.js','js/utilities.js','js/hotkeys.js'],{
        showNotification:()=>{},updateSelectionInfo:()=>{}
    });
    vm.runInContext(`gameState.ui.modalOpen=null;
        const original={id:123,type:'militia',player:'player',health:40};
        gameState.units=[original];gameState.selectedUnits=[original];
        Hotkeys.handleKeyDown({key:'1',ctrlKey:true,preventDefault:()=>{}});
        const replacement={...original,x:500};gameState.units=[replacement];
        Hotkeys.handleKeyDown({key:'1',preventDefault:()=>{}});`,context);
    assert.equal(vm.runInContext('gameState.selectedUnits[0]===gameState.units[0]',context),true);
});

test('a full production queue never charges resources or grows', () => {
    let charges=0;
    const context=load(['js/config.js','js/game-state.js','js/utilities.js','js/units.js'],{
        showNotification:()=>{},canAfford:()=>true
    });
    context.recordCharge=()=>charges++;
    vm.runInContext(`deductResources=recordCharge;
        const barracks={type:'barracks',player:'player',trainingQueue:Array(20).fill({type:'militia'})};
        for(let i=0;i<1000;i++)trainUnit('militia',barracks);
        globalThis.queueLength=barracks.trainingQueue.length;`,context);
    assert.equal(context.queueLength,20);
    assert.equal(charges,0);
});

test('LAN menu accepts private host addresses and preserves the room from an invite', () => {
    const { lanLobbyUrl } = load(['js/ui.js'], { document: { addEventListener() {} }, URL });
    assert.equal(lanLobbyUrl(' 192.168.1.25 '), 'http://192.168.1.25:9000/?lan=join');
    assert.equal(lanLobbyUrl('10.0.0.8:9100'), 'http://10.0.0.8:9100/?lan=join');
    assert.equal(lanLobbyUrl('http://172.31.5.8:9000/?room=md-Test'), 'http://172.31.5.8:9000/?room=MD-TEST');
    assert.equal(lanLobbyUrl('127.0.0.1:9105/?room=SOAK'), 'http://127.0.0.1:9105/?room=SOAK');
    assert.equal(lanLobbyUrl('localhost'), 'http://localhost:9000/?lan=join');
    for (const bad of ['', 'MD-ABCD', 'javascript:alert(1)', 'file:///index.html', '10.1', '10.0.0.256',
        '192.168.0.1:65536', '172.32.0.1', 'http://localhost@evil.example', 'https://example.com/',
        'http://10.0.0.1/?room=bad%20code', 'http://10.0.0.1/settings']) {
        assert.equal(lanLobbyUrl(bad), null, bad);
    }
});

test('solo play uses the chosen civilization and never repeats it among the rivals', () => {
    const picker = { value: '' };
    const context = load(['js/config.js', 'js/lan-rules.js', 'js/game-state.js', 'js/utilities.js', 'js/ui.js'], {
        document: { addEventListener() {}, querySelector: name => name.startsWith('input[name="solo-civilization"]') ? picker : null }
    });
    const rules = require('../js/lan-rules');
    for (const [id, civilization] of Object.entries(rules.civilizations)) for (let rivals = 1; rivals <= 4; rivals++) {
        picker.value = id;
        const factions = JSON.parse(vm.runInContext(`gameState.soloCivilizations = buildSoloCivilizations(${rivals});
            JSON.stringify(Object.keys(gameState.soloCivilizations).map(getFactionConfig))`, context));
        assert.equal(factions[0].name, civilization.name);
        assert.equal(factions[0].assetFolder, civilization.assetFolder);
        assert.equal(factions.length, rivals + 1);
        assert.equal(new Set(factions.map(f => f.name)).size, rivals + 1);
        assert.equal(new Set(factions.map(f => f.color)).size, rivals + 1);
    }
});

test('LAN assigns distinct civilizations, preserves manual choices and locks the advertised lineup', () => {
    const rules = require('../js/lan-rules');
    const ids = Object.keys(rules.civilizations);
    assert.deepEqual(Object.values(rules.civilizations).map(c => c.name).sort(),
        ['Ferrgard', 'Noctharn', 'Shamsar', 'Skarnvik', 'Valmere']);
    const wss = new EventEmitter();
    const server = Object.assign(new EventEmitter(), { listen() {} });
    const modules = {
        http: { createServer: () => server },
        './server-vendor/ws': { WebSocketServer: class { constructor() { return wss; } }, WebSocket: { OPEN: 1 } },
        './lan-files': { addresses: () => ['127.0.0.1'] },
        './js/lan-rules': rules
    };
    const math = Object.create(Math);
    const context = load(['server.js'], {
        require: name => modules[name], process: { argv: ['--lan'], env: {} }, URL, Math: math,
        setInterval: () => ({ unref() {} }), console: { log() {} }
    });
    const socket = () => {
        const peer = Object.assign(new EventEmitter(), {
            readyState: 1, bufferedAmount: 0, send(raw) { this.last = JSON.parse(raw); },
            request(message) { this.emit('message', JSON.stringify(message)); },
            join(mode, civilization) {
                this.request({ type: 'join-room', roomId: 'TEST', mode, civilization, protocolVersion: rules.protocolVersion });
            }
        });
        wss.emit('connection', peer);
        return peer;
    };
    const choices = [...ids, rules.randomChoice];
    for (const hostPick of choices) {
        for (const guestPick of choices) {
            const host = socket();
            const guest = socket();
            host.join('host', hostPick);
            assert.deepEqual(host.last.civilizations, { player: hostPick, player2: null });
            guest.join('client', guestPick);
            if (hostPick === guestPick && hostPick !== rules.randomChoice) {
                assert.equal(guest.last.type, 'error');
                assert.match(guest.last.message, /already taken/);
                assert.equal(host.last.civilizations.player2, null);
                host.request({ type: 'start-lan-match' });
                assert.equal(host.last.type, 'error');
                guest.join('client', rules.randomChoice);
            }
            const lineup = host.last.civilizations;
            assert.ok(ids.includes(lineup.player) && ids.includes(lineup.player2));
            assert.notEqual(lineup.player, lineup.player2);
            if (hostPick !== rules.randomChoice) assert.equal(lineup.player, hostPick);
            if (guestPick !== rules.randomChoice && guestPick !== hostPick) assert.equal(lineup.player2, guestPick);
            assert.deepEqual(guest.last.civilizations, lineup);
            host.request({ type: 'start-lan-match' });
            for (const peer of [host, guest]) {
                assert.equal(peer.last.started, true);
                assert.deepEqual(peer.last.civilizations, lineup);
            }
            guest.emit('close');
            host.emit('close');
        }
    }

    // Enumerate all random draws without relying on a statistical sample.
    const outcomes = new Set();
    for (let i = 0; i < ids.length; i++) {
        for (let j = 0; j < ids.length - 1; j++) {
            const draws = [i / ids.length, j / (ids.length - 1)];
            math.random = () => draws.shift();
            const pair = context.chooseLanLineup('random', 'random');
            assert.ok(rules.isValidLineup(pair));
            outcomes.add(JSON.stringify(pair));
        }
    }
    assert.equal(outcomes.size, 20);
    math.random = () => 0;
    const host = socket();
    host.join('host', 'random');
    const first = socket();
    for (const invalid of ['unknown', ['kingdom'], '__proto__', null]) {
        first.join('client', invalid);
        assert.equal(first.last.type, 'error');
    }
    first.join('client', 'emirate');
    assert.equal(host.last.civilizations.player, 'kingdom');
    first.emit('close');
    assert.deepEqual(host.last.civilizations, { player: 'random', player2: null });
    const next = socket();
    next.join('client', 'kingdom');
    assert.deepEqual(host.last.civilizations, { player: 'emirate', player2: 'kingdom' });
});

test('a LAN host waiting alone may change civilization and rules, and any page may ask whether the server runs', () => {
    const rules = require('../js/lan-rules');
    const wss = new EventEmitter();
    const server = Object.assign(new EventEmitter(), { listen() {} });
    let handle = null;
    const modules = {
        http: { createServer: handler => { handle = handler; return server; } },
        './server-vendor/ws': { WebSocketServer: class { constructor() { return wss; } }, WebSocket: { OPEN: 1 } },
        './lan-files': { addresses: () => ['127.0.0.1'], serveLanGame() {} },
        './js/lan-rules': rules
    };
    load(['server.js'], {
        require: name => modules[name], process: { argv: ['--lan'], env: {} }, URL, Math,
        setInterval: () => ({ unref() {} }), console: { log() {} }
    });
    const socket = () => {
        const peer = Object.assign(new EventEmitter(), {
            readyState: 1, bufferedAmount: 0, send(raw) { this.last = JSON.parse(raw); },
            request(message) { this.emit('message', JSON.stringify(message)); }
        });
        wss.emit('connection', peer);
        return peer;
    };
    const host = socket(), guest = socket(), stranger = socket();
    host.request({ type: 'join-room', roomId: 'SETUP', mode: 'host', civilization: 'random', preset: 'standard', protocolVersion: rules.protocolVersion });
    host.request({ type: 'lan-setup', civilization: 'emirate', preset: 'sandbox' });
    assert.deepEqual([host.last.civilizations, host.last.preset], [{ player: 'emirate', player2: null }, 'sandbox']);
    for (const bad of ['unknown', '__proto__', null]) host.request({ type: 'lan-setup', civilization: bad, preset: 'standard' });
    stranger.request({ type: 'lan-setup', civilization: 'kingdom', preset: 'standard' });
    assert.deepEqual([host.last.civilizations, host.last.preset], [{ player: 'emirate', player2: null }, 'sandbox']);
    guest.request({ type: 'join-room', roomId: 'SETUP', mode: 'client', civilization: 'kingdom', protocolVersion: rules.protocolVersion });
    guest.request({ type: 'lan-setup', civilization: 'night-court', preset: 'standard' });
    host.request({ type: 'lan-setup', civilization: 'night-court', preset: 'standard' });
    assert.deepEqual([guest.last.civilizations, guest.last.preset], [{ player: 'emirate', player2: 'kingdom' }, 'sandbox']);

    const answer = method => {
        const res = { writeHead(status, headers) { this.status = status; this.headers = headers; return this; }, end(body) { this.body = body; } };
        handle({ url: '/healthz', method }, res);
        return res;
    };
    const asked = answer('GET'), checked = answer('OPTIONS');
    assert.equal(asked.headers['access-control-allow-origin'], '*');
    assert.deepEqual([JSON.parse(asked.body).lan, JSON.parse(asked.body).service], [true, 'medieval-days-signaling']);
    assert.deepEqual([checked.status, checked.headers['access-control-allow-private-network']], [204, 'true']);
});

test('the LAN launchers start the bundled server, fetch Node.js only from nodejs.org and keep their line endings', () => {
    const root = path.join(__dirname, '..'), read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
    const windows = read('Start LAN.cmd'), unix = read('Start LAN.command'), fetcher = read('scripts/lan/get-node.ps1');
    assert.ok(!/(^|[^\r])\n/.test(windows), 'Start LAN.cmd needs Windows line endings');
    assert.ok(!unix.includes('\r'), 'Start LAN.command needs Unix line endings');
    assert.ok(fs.statSync(path.join(root, 'Start LAN.command')).mode & 0o100, 'Start LAN.command must be executable');
    assert.match(windows, /scripts\\lan\\get-node\.ps1/);
    for (const script of [windows, unix]) {
        assert.match(script, /server\.js --lan --open/);
        assert.doesNotMatch(script, /npm install/);
    }
    for (const script of [unix, fetcher]) {
        assert.deepEqual([...new Set(script.match(/https:\/\/[^\s"'/]+/g))], ['https://nodejs.org']);
        assert.match(script, /SHASUMS256\.txt/);
    }
    assert.equal(require('node:child_process').spawnSync('sh', ['-n', path.join(root, 'Start LAN.command')]).status, 0);
    assert.ok(fs.existsSync(path.join(root, 'server-vendor/ws/index.js')));
});

test('relay drops stale snapshots under pressure, bounds reliable buffers and reclaims dead clients', () => {
    class FakeWSS extends EventEmitter { constructor() { super(); this.clients=new Set(); } }
    const server = new EventEmitter();
    server.listen = () => {};
    let heartbeat;
    const context = load(['server.js'], {
        require:name => name === 'http' ? {createServer:() => server} : {WebSocketServer:FakeWSS,WebSocket:{OPEN:1}},
        process:{env:{}}, setInterval:fn => { heartbeat=fn; return {unref:() => {}}; }, clearInterval:() => {}
    });
    const socket = {readyState:1,bufferedAmount:300000,sent:[],send(raw){this.sent.push(JSON.parse(raw));},terminate(){this.terminated=true;}};
    context.socket=socket;
    vm.runInContext("send(socket,{type:'relay',data:{type:'state-snapshot'}})", context);
    assert.equal(socket.sent.length, 0);
    vm.runInContext("send(socket,{type:'relay',data:{type:'command'}})", context);
    assert.equal(socket.sent.length, 1, 'commands are not dropped with snapshots');
    socket.bufferedAmount=3*1024*1024;
    vm.runInContext("send(socket,{type:'relay',data:{type:'command'}})", context);
    assert.equal(socket.terminated,true);
    const dead = new EventEmitter();
    Object.assign(dead,{readyState:1,bufferedAmount:0,send:() => {},ping:() => {},terminate(){this.emit('close');}});
    context.dead=dead;
    vm.runInContext("wss.clients.add(dead); wss.emit('connection',dead); joinRoom(dead,{roomId:'TEST',mode:'host'})",context);
    heartbeat(); heartbeat();
    assert.equal(vm.runInContext('rooms.size+clients.size',context),0);
});

test('trees, boulders and ore are solid, workers get a place beside them, and spent ones open their ground', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js'], {
        tilemap: null, generateId: () => 1, showNotification() {}
    });
    const result = vm.runInContext(`(() => {
        gameState.waterLayout = 'river-valley';
        Terrain.active = () => false;
        Terrain.cliffWithin = () => false;
        isPointInWater = () => false; isPointOnBridge = () => false;
        isTerrainFootprintAllowedForUnit = () => true;
        const rock = { id: 5, type: 'resource', resourceType: 'stone', spriteName: 'stone1', amount: 100, x: 7934, y: 6081, width: 132, height: 126 };
        const wheat = { id: 6, type: 'resource', resourceType: 'food', spriteName: 'food4', amount: 100, x: 6934, y: 5081, width: 138, height: 114 };
        gameState.worldObjects = [rock, wheat];
        initializePathfinding();
        const worker = { id: 1, type: 'villager', player: 'player', x: 7600, y: 6144, state: 'gathering', targetResource: rock, gatherType: 'stone' };
        const mate = { ...worker, id: 2 };
        gameState.units = [worker, mate];
        const middle = validateTerrainMovement(worker, 8000, 6144), field = validateTerrainMovement(worker, 7003, 5138);
        takeWorkSpot(worker); takeWorkSpot(mate);
        const path = findPath(7600, 6144, 8400, 6144, worker);
        let nearest = Infinity;
        for (let i = 1; i < path.length; i++) for (let t = 0; t <= 1; t += 0.02) nearest = Math.min(nearest,
            Math.hypot(path[i - 1].x + (path[i].x - path[i - 1].x) * t - 8000, path[i - 1].y + (path[i].y - path[i - 1].y) * t - 6144));
        // Someone standing in the rock walks out of it.
        const trapped = { id: 3, type: 'militia', player: 'player', x: 8003, y: 8002 };
        for (let i = 0; i < 200 && leaveSolid(trapped); i++);
        const out = Math.hypot(trapped.x - 8000, trapped.y - 6144);
        const radius = solidRadius(rock), spot = worker.gatherOffset, other = mate.gatherOffset;
        // Used up step by step: it shrinks, its workers step closer, and then they go to the next one.
        rock.fullAmount = 100;
        const stages = [], radii = [];
        for (const load of [0, 20, 30, 30]) { takeFromResource(rock, load); stages.push(resourceStage(rock)); radii.push(solidRadius(rock)); }
        const released = worker.workSpotOf === null;
        const second = { ...rock, id: 9, amount: 100, x: 8434 };
        gameState.worldObjects.push(second);
        takeFromResource(rock, 20);
        const movedOn = moveToNextResource(worker, rock, 'stone') && worker.targetResource === second;
        second.x = 12000;
        const tooFar = moveToNextResource(mate, rock, 'stone') || mate.state !== 'idle';
        gameState.worldObjects.pop();
        clearSolid(rock);
        Object.assign(worker, { state: 'moving', targetResource: null });
        const open = findPath(7600, 6144, 8400, 6144, worker);
        return { stages, radii, released, movedOn, tooFar, out, middle, field, radius, nearest, reach: Math.hypot(spot.dx, spot.dy), apart: Math.hypot(spot.dx - other.dx, spot.dy - other.dy),
            opened: validateTerrainMovement(worker, 8000, 6144), straight: open.length };
    })()`, context);
    assert.equal(result.stages.join(), '0,1,2,3');
    assert.ok(result.radii.every((radius, i) => !i || radius < result.radii[i - 1]), 'a used rock is a smaller rock');
    assert.ok(result.released && result.movedOn && !result.tooFar);
    assert.ok(result.out >= result.radius + 12, 'a trapped soldier gets out');
    assert.equal(result.middle, false);
    assert.equal(result.field, true);
    assert.ok(result.nearest >= result.radius + 12, 'the route goes round the rock');
    assert.ok(result.reach > result.radius + 12 && result.reach < result.radius + 40);
    assert.ok(result.apart >= 22);
    assert.equal(result.opened, true);
    assert.equal(result.straight, 2);
});

test('cacti are solid, keep clear of the towns and give way to a building', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/units.js']);
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'red-canyon';
        const build = () => buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'red-canyon', seed: Terrain.recipes['red-canyon'].seeds[0], towns: 2 });
        gameState.waterField = build();
        const thorns = Terrain.thorns(), probe = { type: 'villager', player: 'player' }, spots = thorns.map(t => t.x + ',' + t.y).join();
        const walkable = thorns.filter(t => validateTerrainMovement(probe, t.x, t.y)).length;
        const inTown = thorns.filter(t => Terrain.data.towns.some(town => Math.hypot(town.x - t.x, town.y - t.y) < 420)).length;
        const { x, y } = thorns[0];
        Terrain.uproot({ x: x - 80, y: y - 80, width: 160, height: 160 });
        const opened = validateTerrainMovement(probe, x, y) && !Terrain.thornNear(x, y, 60), left = Terrain.thorns().length;
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'river-valley', seed: Terrain.recipes['river-valley'].seeds[0], towns: 2 });
        const valley = Terrain.thorns().length;
        gameState.waterField = build();
        const same = Terrain.thorns().map(t => t.x + ',' + t.y).join() === spots;
        return JSON.stringify({ many: thorns.length > 300, walkable, inTown, opened, cleared: left < thorns.length, same, valley });
    })()`, context));
    assert.deepEqual(result, { many: true, walkable: 0, inTown: 0, opened: true, cleared: true, same: true, valley: 0 });
});

test('troops go up a height step by step: round by the slope, hand over hand, or by the lift their workers built', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js', 'js/buildings.js', 'js/ai.js'], {
        showNotification() {}, checkWinConditions() {}, updateSelectionInfo() {}, updateUI() {}, updateResourceDisplay() {}, playSfx() {}, canPlayerSeeEntity: () => true,
        performance: { now: () => Date.now() }, document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        gameState.waterLayout = 'red-canyon';
        gameState.waterField = buildWorldWaterField({ worldWidth: 20000, worldHeight: 15360, layout: 'red-canyon', seed: Terrain.recipes['red-canyon'].seeds[0], towns: 2 });
        gameState.worldObjects = []; gameState.enemyUnits = []; gameState.enemyBuildings = []; gameState.units = []; gameState.buildings = [];
        gameState.resources = { food: 900, wood: 900, stone: 900, gold: 900 };
        FogOfWar = { getOwnerState: () => 2, isLandMapped: () => true };
        globalThis.SIMULATION_STEP_MS = 1000 / 60;
        initializePathfinding();
        let ids = 1;
        const soldier = (type, x, y) => { const unit = { id: ids++, type, player: 'player', x, y, prevX: x, prevY: y, health: 90, state: 'idle', gatheredAmount: 0, anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } }; gameState.units.push(unit); return unit; };
        const seen = { step: 0, rise: 0, climbed: 0, rode: 0, wall: 0 };
        const walk = (seconds, until = () => false) => {
            for (let i = 0; i < seconds * 60 && !until(); i++) {
                const before = gameState.units.map(u => [u.x, u.y, u.way?.lift ? Lifts.place(Lifts.liftOf(u.way.lift), u.way.at).h : Terrain.elevation(u.x, u.y)]);
                gameState.gameTime += 1000 / 60; updateUnits(1000 / 60); updateConstructionSites(1000 / 60);
                gameState.units.forEach((u, n) => {
                    const [x, y, h] = before[n], now = u.way?.lift ? Lifts.place(Lifts.liftOf(u.way.lift), u.way.at).h : Terrain.elevation(u.x, u.y);
                    seen.step = Math.max(seen.step, Math.hypot(u.x - x, u.y - y));
                    if (u.way === 'climb' || u.way === 'down' || u.way === 'scramble') { seen.climbed++; seen.rise = Math.max(seen.rise, Math.abs(now - h)); }
                    if (u.way?.lift) seen.rode++;
                    u.onWall = !u.leg && Terrain.cliffWithin(u.x, u.y, 0) ? (u.onWall || 0) + 1 : 0; seen.wall = Math.max(seen.wall, u.onWall);          // one leg may end there and the next begin
                });
            }
        };
        // Places with a face between them, found the way a player would point at them
        let state = 7; const random = () => (state = state * 16807 % 2147483647) / 2147483647;
        const faces = (low, high, fits = () => true) => { for (let i = 0; i < 60000; i++) {
            const x = 3000 + random() * 10000, y = 2500 + random() * 7300, a = random() * 6.283, p = [x - Math.cos(a) * 130, y - Math.sin(a) * 130], q = [x + Math.cos(a) * 130, y + Math.sin(a) * 130], rise = Terrain.elevation(...q) - Terrain.elevation(...p);
            if (rise < low || rise > high || !Terrain.cliffWithin(x, y, 0) || Terrain.cliffWithin(...p, 60) || Terrain.cliffWithin(...q, 60) || !Terrain.isReachable(...p) || !Terrain.isReachable(...q)) continue;
            const route = type => findPath(...p, ...q, { type, player: 'player' }), end = route('cavalry')?.at(-1);
            if (end && Math.hypot(end.x - q[0], end.y - q[1]) < 30 && fits((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) return { p, q, route };
        } };
        const length = path => path.reduce((sum, at, i) => sum + (i ? Math.hypot(at.x - path[i - 1].x, at.y - path[i - 1].y) : 0), 0);
        const small = faces(60, 85), sheer = faces(130, 400, (x, y) => Lifts.plan('player', x, y).rise > 120), out = {};
        out.footClimbs = small.route('militia').some(at => at.leg?.kind === 'climb');
        out.horseGoesRound = !small.route('cavalry').some(at => at.leg) && length(small.route('cavalry')) > length(small.route('militia'));
        const man = soldier('militia', ...small.p); setUnitDestination(man, ...small.q); walk(60, () => man.state === 'idle');
        out.upThere = Math.hypot(man.x - small.q[0], man.y - small.q[1]) < 40;
        out.slowly = seen.climbed > 60 && seen.rise < 1.2;
        // No one goes straight up what is too high to climb.
        const steep = sheer.route('militia').filter(at => at.leg);
        out.neverSheer = steep.every(at => Math.abs(Terrain.elevation(at.leg.x, at.leg.y) - Terrain.elevation(at.x, at.y)) <= Terrain.climbHeight + 12);
        // The invention: nothing without research, then two stations that workers reach on foot.
        const crew = [0, 1].map(i => soldier('villager', sheer.p[0] + i * 24, sheer.p[1])), middle = [0, 1].map(i => (sheer.p[i] + sheer.q[i]) / 2), list = crew.map(u => u.id);
        out.needsStudy = Lifts.build('player', list, ...middle) === false && gameState.buildings.length === 0;
        gameState.upgrades.researched.push(Lifts.kindOf('player').id);
        out.built = Lifts.build('player', list, ...middle);
        const [low, high] = gameState.buildings;
        walk(240, () => !low.underConstruction || !high.underConstruction);
        out.oneEndIsNoLift = !Lifts.isReady(low.lift);
        walk(240, () => Lifts.isReady(low.lift));
        out.running = Lifts.isReady(low.lift); walk(3);
        const { points } = Lifts.course(low.lift), foot = points[0], top = points.at(-1);
        const rider = soldier('cavalry', foot.x, foot.y); if (pathfindingGrid._dirty) updatePathfindingGrid();
        setUnitDestination(rider, top.x, top.y); out.takesTheLift = rider.path.some(at => at.leg?.kind === 'lift');
        walk(60, () => rider.state === 'idle');
        out.arrived = Math.hypot(rider.x - top.x, rider.y - top.y) < 40 && seen.rode > 60;
        out.enemiesWalk = !findPath(foot.x, foot.y, top.x, top.y, { type: 'militia', player: 'enemy' })?.some(at => at.leg?.kind === 'lift');
        handleBuildingDestruction(low); out.bothFall = gameState.buildings.length === 0;
        out.noJump = seen.step < 8; out.neverOnTheWall = seen.wall < 2;
        return JSON.stringify({ ...out, seen });
    })()`, context));
    const { seen, ...checks } = result;
    for (const [name, ok] of Object.entries(checks)) assert.ok(ok, name + ' ' + JSON.stringify(seen));
});

test('every map has two kinds of game that can be hunted, butchered and left as bones', () => {
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js', 'js/resources.js', 'js/ai.js', 'js/wildlife.js'], {
        tilemap: null, showNotification() {}, canPlayerSeeEntity: () => true, isPointInWater: () => false, isPointOnBridge: () => false,
        performance: { now: () => 0 }, document: { getElementById: () => null, querySelector: () => null }, updateSelectionInfo() {}, isEnemyFaction: unit => unit?.player && unit.player !== 'player'
    });
    const result = JSON.parse(vm.runInContext(`(() => {
        const maps = Object.values(GAME_CONFIG.maps), kinds = maps.flatMap(map => map.wildlife);
        gameState.waterLayout = 'river-valley';
        Terrain.active = () => false; Terrain.cliffWithin = () => false;
        isTerrainFootprintAllowedForUnit = () => true;
        gameState.worldObjects = []; gameState.enemyUnits = []; gameState.units = []; gameState.enemyBuildings = [];
        gameState.buildings = [{ id: 'tc', type: 'town-center', player: 'player', x: 7450, y: 5544, width: 1100, height: 900, health: 1000, maxHealth: 1000 }];
        gameState.resources = { food: 0, wood: 0, stone: 0, gold: 0 };
        initializePathfinding();
        Wildlife.populate();
        const all = gameState.wildlife, herds = new Set(all.map(a => a.type)).size, near = all.filter(a => Math.hypot(a.x - 8000, a.y - 6144) < 500).length;
        const before = all.map(a => [a.x, a.y]);
        const run = seconds => { for (let i = 0; i < seconds * 60; i++) { gameState.gameTime += 1000 / 60; updateUnits(1000 / 60); Wildlife.update(1000 / 60); } };
        let backwards = 0;
        for (let i = 0; i < 40 * 60; i++) {
            const was = all.map(a => [a.x, a.y]);
            run(1 / 60);
            all.forEach((a, n) => { if ((a.x - was[n][0]) * Math.cos(a.heading) + (a.y - was[n][1]) * Math.sin(a.heading) < -0.01) backwards++; });
        }
        const roaming = all.filter((a, i) => Math.hypot(a.x - before[i][0], a.y - before[i][1]) > 30).length / all.length;
        // Three villagers beside one deer
        gameState.wildlife = gameState.wildlife.filter(a => a.type === 'deer').slice(0, 1);
        const deer = gameState.wildlife[0]; Object.assign(deer, { x: 8000, y: 6944 });
        for (let i = 0; i < 3; i++) gameState.units.push({ id: 'v' + i, type: 'villager', player: 'player', x: 7900 + i * 100, y: 7024, prevX: 0, prevY: 0, health: 25, state: 'idle', gatheredAmount: 0, anim: { action: 'idle', direction: 'down', frame: 0, elapsed: 0 } });
        for (const unit of gameState.units) assignAttackTarget(unit, deer);
        for (let i = 0; i < 120 && gameState.wildlife.includes(deer); i++) run(1);
        const carcass = gameState.worldObjects.find(Wildlife.isCarcass), full = carcass?.fullAmount;
        for (let i = 0; i < 240 && carcass && (carcass.amount > 0 || gameState.units.some(u => u.gatheredAmount > 0)); i++) run(1);
        return JSON.stringify({ two: maps.every(map => map.wildlife.length === 2), differ: new Set(kinds).size === kinds.length, known: kinds.every(kind => GAME_CONFIG.wildlife[kind]),
            herds, near, backwards, roams: roaming > 0.5, caught: !gameState.wildlife.includes(deer), species: carcass?.species, eaten: gameState.resources.food === full, bones: gameState.worldObjects.includes(carcass) && carcass.amount === 0 });
    })()`, context));
    assert.deepEqual(result, { two: true, differ: true, known: true, herds: 2, near: 0, backwards: 0, roams: true, caught: true, species: 'deer', eaten: true, bones: true });
});

test('the LAN server hands out every kind of file the game loads', () => {
    const known = fs.readFileSync('lan-files.js', 'utf8'), kinds = new Set();
    const walk = folder => fs.readdirSync(folder, { withFileTypes: true }).forEach(entry =>
        entry.isDirectory() ? walk(folder + '/' + entry.name) : kinds.add(entry.name.slice(entry.name.lastIndexOf('.'))));
    ['assets/figures', 'assets/surfaces', 'assets/effects', 'assets/audio', 'js', 'css'].forEach(walk);
    kinds.delete('.DS_Store');
    for (const kind of kinds) assert.ok(known.includes(`'${kind}'`), kind);
});

test('a computer that draws ten pictures a second still plays at full speed', () => {
    let ticks = 0, clock = 0;
    const context = load(['js/config.js', 'js/game-state.js', 'js/game-loop.js'], {
        performance:{now:() => clock}, requestAnimationFrame:() => 1, cancelAnimationFrame:() => {},
        document:{addEventListener:() => {},getElementById:() => ({getContext:() => new Proxy({}, {get:() => () => {}})})},
        window:{devicePixelRatio:1}, tilemap:{draw:() => {}}, updateUnits:() => { ticks++; clock += 0.5; }, Wildlife:{update:() => {}},
        checkWinConditions:() => {}, drawWorldObjects:() => {}, drawBuildings:() => {}, drawUnits:() => {},
        drawPlacingBuilding:() => {}, drawMinimap:() => {}, updateUI:() => {}, updateTrainingQueueUI:() => {}
    });
    vm.runInContext(`gameState.ui.modalOpen=null; gameLoop();
        for(let i=1;i<=100;i++) gameLoop(i*100);`, context);
    assert(ticks >= 590, `ten seconds at 10 fps gave ${ticks} of 600 steps`);
});

test('the machine check plays on graphics cards only, and starts each at a fitting level', () => {
    const store = {};
    const machine = (cores, memory, screenSize = [1920, 1080], ratio = 1) => load(['js/machine.js'], {
        navigator: { hardwareConcurrency: cores, deviceMemory: memory }, screen: { width: screenSize[0], height: screenSize[1] },
        window: { devicePixelRatio: ratio }, location: { protocol: 'https:' },
        localStorage: { getItem: key => store[key] ?? null, setItem: (key, value) => { store[key] = value; } }
    });
    const context = machine(8, 8);
    const level = card => vm.runInContext(`suggestedGraphicsLevel(${JSON.stringify(card)}).level`, context);
    assert.equal(level('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 0);
    assert.equal(level('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'), 1);
    assert.equal(level('Apple GPU'), 1);
    assert.equal(level('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 2);
    assert.equal(level('Some card nobody has heard of'), 1);
    // A very small machine plays at Normal whatever its card; a weak card never goes below Normal.
    assert.equal(vm.runInContext(`suggestedGraphicsLevel('NVIDIA GeForce RTX 4070').level`, machine(4, 4)), 0);
    assert.equal(vm.runInContext(`suggestedGraphicsLevel('NVIDIA GeForce RTX 4070').level`, machine(2, 8)), 2);
    assert.equal(vm.runInContext(`suggestedGraphicsLevel('NVIDIA GeForce RTX 4070').level`, machine(8, 2)), 2);
    assert.equal(vm.runInContext(`suggestedGraphicsLevel('Intel(R) HD Graphics 4000').level`, machine(2, 2)), 2);
    // Drawing on the processor is no way to play.
    for (const card of ['Google SwiftShader', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver'])
        assert.equal(vm.runInContext(`softwareGraphics(${JSON.stringify(card)})`, context), true, card);
    assert.equal(vm.runInContext(`softwareGraphics('ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)')`, context), false);
    // A choice saved before the flat map was retired comes back as Auto.
    store['medieval-days-graphics'] = JSON.stringify({ choice: 'flat', auto: 3 });
    assert.equal(vm.runInContext('readGraphicsSetting().choice', context), 'auto');
    store['medieval-days-graphics'] = JSON.stringify({ choice: 'ultra' });
    assert.equal(vm.runInContext('readGraphicsSetting().choice', context), 'ultra');
});

const loadRealms = (globals = {}) => load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/units.js', 'js/buildings.js', 'js/walls.js', 'js/ai.js'], {
    tilemap: null, showNotification() {}, updateSelectionInfo() {}, showBuildingActions() {}, clearBuildingSelection() {}, endGame() {},
    AGE_STEPS: { 'Hearth Days': { next: 'Banner Days', cost: { food: 500 } }, 'Banner Days': { next: 'Tower Days', cost: { food: 800, gold: 200 } } }, ...globals });
const TOWN = `const town = (player, x, extra) => { const b = { id: generateId(), player, faction: player, type: 'town-center', x, y: 2000, width: 100, height: 100, health: 100, maxHealth: 100, ...extra }; getBuildingContainerForPlayer(player).push(b); return b; };
    const soldier = (player, x, y, extra) => { const u = { id: generateId(), player, faction: player, type: 'warrior', x, y, health: 60, state: 'idle', ...extra }; getUnitContainerForPlayer(player).push(u); return u; };`;

test('allies share a side: never hostile, one gate, one pair of eyes; everyone else stays an enemy', () => {
    const context = loadRealms({ Multiplayer: { isMultiplayer: true, isClient: false } });
    const result = JSON.parse(vm.runInContext(`${TOWN}
        const all = () => [areHostile('player', 'player2'), areHostile('player2', 'enemy-2'), areHostile('enemy-2', 'enemy-3'), areHostile('player', 'neutral')];
        const out = { alone: all(), nobody: [alliedSides('friends', 0), alliedSides('none', 3), alliedSides('constructor', 3)] };
        gameState.sides = alliedSides('friends', 2); out.friends = all();
        const gate = { player: 'player2', type: 'smallGate' };
        out.gate = [unitMayUseGate({ type: 'warrior', player: 'player' }, gate), unitMayUseGate({ type: 'warrior', player: 'enemy-2' }, gate)];
        out.ally = [isAlly('player2'), isAlly('player'), isAlly('enemy-2'), isPlayerVisionOpponent('player2')];
        gameState.sides = alliedSides('versus', 2); out.versus = all();
        JSON.stringify(out)`, context));
    assert.deepEqual(result, { alone: [true, true, true, false], nobody: [null, null, null], friends: [false, true, true, false],
        gate: [true, false], ally: [true, false, false, false], versus: [false, true, false, false] });
    assert.match(fs.readFileSync(path.join(__dirname, '../js/fog-of-war.js'), 'utf8'), /onSameSide\(unit\.player, owner\)/);
});

test('every computer kingdom keeps its own stores, days and inventions, apart from the player', () => {
    const result = JSON.parse(vm.runInContext(`gameState.resources = { food: 7, wood: 7, stone: 7, gold: 7 };
        deductResources({ food: 50 }, 'enemy-1'); setAgeForPlayer('enemy-1', 'Banner Days');
        completeResearch({ id: 'beast_plough' }, 'enemy-1');
        JSON.stringify([getResourcesForPlayer('player').food, getResourcesForPlayer('enemy-1').food, getResourcesForPlayer('enemy-2').food, getAgeForPlayer('player'), getAgeForPlayer('enemy-1'),
            ['player', 'enemy-1', 'enemy-2'].map(player => Crafts.levelOf('plough', { player })), Crafts.levelOf('building', { player: 'enemy-2' })])`, loadRealms()));
    assert.deepEqual(result, [7, 150, 200, 'Hearth Days', 'Banner Days', [0, 1, 0], 1]);
});

test('the difficulty decides how a computer thinks: what it learns and which troops it picks, never how many', () => {
    const result = JSON.parse(vm.runInContext(`${TOWN}
        town('enemy-1', 6000); for (const type of ['blacksmith', 'university']) town('enemy-1', 8000, { type });
        const learn = wits => { gameState.difficulty = wits; gameState.realms = {}; const steps = [];
            for (let i = 0; i < 30; i++) { const next = Wits.nextStep('enemy-1'); if (!next) break; steps.push(next.step); if (next.step === 'days') { const { next: age } = AGE_STEPS[getAgeForPlayer('enemy-1')]; setAgeForPlayer('enemy-1', age); } else completeResearch({ id: next.step }, 'enemy-1'); }
            return steps; };
        const wave = [{ type: 'warrior', count: 4 }, { type: 'archer', count: 4 }, { type: 'cavalry', count: 2 }], size = list => list.reduce((sum, { count }) => sum + count, 0);
        const against = (wits, seen) => { gameState.difficulty = wits; gameState.realms = {}; Wits.mindOf('enemy-1').seen.player = { ranged: 0, mounted: 0, melee: 0, engine: 0, ...seen }; const out = Wits.compose('enemy-1', wave, 'player'); return [size(out), out.map(({ type }) => type).at(-1)]; };
        JSON.stringify({ medium: learn('medium'), hard: learn('hard'), easy: learn('easy'), riders: against('hard', { mounted: 9 }), archers: against('hard', { ranged: 9 }), foot: against('hard', { melee: 9 }), unseen: against('hard', {}), plain: against('medium', { mounted: 9 }),
            levels: Object.values(GAME_CONFIG.difficulties).map(({ workers, study }) => [workers, study]) })`, loadRealms()));
    assert.equal(result.medium[0], 'days');
    assert.ok(!result.medium.includes('iron_weapons') && result.hard.includes('iron_weapons'), 'only the hard ones forge better weapons');
    assert.ok(result.medium.includes('beast_plough') && !result.medium.includes('cast_nets'), 'no nets without a dock');
    assert.ok(result.hard.indexOf('beast_plough') < result.hard.indexOf('deep_plough'));
    assert.deepEqual([result.riders, result.archers, result.foot, result.unseen, result.plain], [[10, 'axeman'], [10, 'cavalry'], [10, 'crossbowman'], [10, 'cavalry'], [10, 'cavalry']]);
    result.levels.reduce((before, level) => { assert.ok(level[0] > before[0] && (level[1] < (before[1] ?? Infinity))); return level; });
});

test('the goals of a match: the hill needs soldiers alone on it, villages a majority, renown a leader when time is up', () => {
    const context = loadRealms();
    const result = JSON.parse(vm.runInContext(`${TOWN}
        const home = town('player', 1000), foe = town('enemy-1', 9000), out = {}, pass = seconds => { for (let i = 0; i < seconds * 2; i++) { gameState.gameTime = (gameState.gameTime || 0) + 500; buildUnitSpatialIndex(); Goals.update(500); } };
        const start = (kind, length) => { gameState.gameTime = 0; gameState.units = []; gameState.enemyUnits = []; Goals.choose(kind, length); };
        const seconds = side => Math.round((gameState.goal.held[side] || 0) / 1000);
        start('hill', 'short'); gameState.goal.site = { x: 5000, y: 5000 };
        soldier('player', 5050, 5000, { type: 'villager' }); pass(20); out.workers = seconds('player');
        const guard = soldier('player', 5050, 5000); pass(30); out.held = [gameState.goal.holder, seconds('player')];
        const thief = soldier('enemy-1', 4950, 5000); pass(30); out.contested = seconds('player');
        guard.health = 0; pass(3); out.flagStays = gameState.goal.holder; pass(30); out.taken = [gameState.goal.holder, seconds('player') === out.contested];
        thief.health = 0; const kept = seconds('enemy-1'); pass(30); out.empty = seconds('enemy-1') === kept;
        soldier('player', 5050, 5000); pass(200); out.won = gameState.outcome;
        out.building = [Goals.covers({ x: 4900, y: 4900, width: 100, height: 100 }), Goals.covers({ x: 6000, y: 5000, width: 100, height: 100 })];
        start('villages', 'short'); gameState.villages = [1, 2, 3].map(id => ({ id, friend: id < 2 ? 'player' : null }));
        pass(30); out.one = seconds('player'); gameState.villages[1].friend = 'player'; pass(30); out.two = seconds('player'); gameState.villages[1].friend = 'enemy-1'; pass(30); out.lost = [seconds('player'), gameState.goal.holder];
        gameState.villages = [];
        start('renown', 'short'); Goals.felled({ player: 'player' }, { player: 'enemy-1', type: 'warrior' }); Goals.felled({ player: 'enemy-1' }, { player: 'player', type: 'cavalry' }); Goals.felled({ player: 'player' }, { player: 'player', type: 'cavalry' });
        out.renown = { ...gameState.goal.renown }; Goals.earn('player', 1); pass(15 * 60 + 5); out.tie = gameState.outcome; Goals.earn('enemy-1', 1); pass(1); out.ahead = gameState.outcome;
        out.odd = (Goals.choose('__proto__', 'constructor'), [gameState.goal.kind, gameState.goal.length]);
        JSON.stringify(out)`, context));
    assert.equal(result.workers, 0);
    assert.equal(result.held[0], 'player');
    assert.ok(result.held[1] >= 22 && result.held[1] <= 25, 'the flag goes up first, then the clock runs');
    assert.equal(result.contested, result.held[1]);
    assert.equal(result.flagStays, 'player');
    assert.deepEqual(result.taken, ['enemy-1', true]);
    assert.equal(result.empty, true);
    assert.deepEqual(result.won, { winner: 'player', reason: 'hill' });
    assert.deepEqual(result.building, [true, false]);
    assert.deepEqual([result.one, result.two, result.lost], [0, 30, [30, null]]);
    assert.deepEqual(result.renown, { player: 2, 'enemy-1': 3 });
    assert.equal(result.tie, null);
    assert.deepEqual(result.ahead, { winner: 'enemy-1', reason: 'renown' });
    assert.deepEqual(result.odd, ['palaces', 'normal']);
});

test('a side lives while one of its palaces stands, and the end is the same for both friends', () => {
    const play = (sides, fallen) => JSON.parse(vm.runInContext(`${TOWN}
        const ends = []; endGame = (won, words) => ends.push([won, words]); gameState.sides = ${JSON.stringify(sides)}; Goals.choose('palaces');
        for (const [i, player] of ['player', 'player2', 'enemy-2', 'enemy-3'].entries()) if (!${JSON.stringify(fallen)}.includes(player)) town(player, 1000 + i * 3000);
        Goals.checkPalaces(); JSON.stringify([ends.map(([won]) => won), gameState.outcome])`, loadRealms({ endGame: null, Multiplayer: { isMultiplayer: true, isClient: false } })));
    const friends = { player: 'friends', player2: 'friends' };
    assert.deepEqual(play(friends, []), [[], null]);
    assert.deepEqual(play(friends, ['player']), [[], null], 'my friend plays on');
    assert.deepEqual(play(friends, ['player', 'enemy-2', 'enemy-3']), [[true], { winner: 'friends', reason: 'palaces' }]);
    assert.deepEqual(play(friends, ['player', 'player2']), [[false], { winner: null, reason: 'palaces' }]);
    assert.deepEqual(play(null, ['player']), [[false], { winner: null, reason: 'palaces' }]);
    assert.deepEqual(play(null, ['player2', 'enemy-2', 'enemy-3']), [[true], { winner: 'player', reason: 'palaces' }]);
});

test('everything the game says has Turkish words, and a text is put together from its parts', () => {
    const page = { documentElement: { nodeType: 9 }, querySelectorAll: () => [], getElementById: () => null };
    const context = loadRealms({ document: page, navigator: { language: 'tr-TR' }, localStorage: { getItem: () => null, setItem() {} }, MutationObserver: class { observe() {} disconnect() {} } });
    for (const file of ['js/language.js', 'js/language-tr.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
    const say = text => vm.runInContext(`Language.translate(${JSON.stringify(text)})`, context);
    assert.equal(say('Resume'), 'Resume');
    vm.runInContext('Language.start()', context);
    assert.equal(say('Resume'), 'Devam et');
    // Names, notes and inventions, and every text written into the page.
    const texts = JSON.parse(vm.runInContext(`(() => {
        const out = [], walk = value => { for (const [key, part] of Object.entries(value)) {
            if (part && typeof part === 'object') walk(part);
            else if (typeof part === 'string' && ['name', 'note', 'desc', 'creed', 'plural'].includes(key)) out.push(part.replace('{n}', '5')); } };
        for (const table of [GAME_CONFIG, CIVILIZATIONS, GAME_UPGRADES]) walk(table);
        for (const people of Object.values(CIVILIZATIONS)) out.push(...Object.values(people.buildings));
        return JSON.stringify(out); })()`, context));
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<kbd[\s\S]*?<\/kbd>|<[^>]*translate="no"[^>]*>[^<]*/g, '');
    texts.push(...[...html.matchAll(/>([^<>]*[A-Za-z]{2}[^<>]*)</g), ...html.matchAll(/(?:title|aria-label)="([^"]+)"/g)].map(match => match[1].replace(/&amp;/g, '&')));
    assert.ok(texts.length > 400, `${texts.length} texts`);
    texts.forEach(say);
    assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([...Language.missing])', context)), [], 'add these to js/language-tr.js');
    assert.equal(say('The Banner Days need 800 food and 200 gold.'), 'Sancak Günleri için gereken: 800 yiyecek, 200 altın.');
    assert.equal(say('Red deer · 60 food · fights back'), 'Kızıl geyik · 60 yiyecek · karşılık verir');
    assert.equal(say('  3 worker(s) sent to repair the Castle. '), '  3 işçi onarıma gönderildi: Kale. ');
    assert.equal(say('Music: Castle by Gumichan01'), 'Müzik: Castle by Gumichan01');
    assert.equal(say('Nobody wrote this. Connected.'), 'Nobody wrote this. Bağlandı.');
    assert.equal(say('12/40'), '12/40');
});

test('whoever quits a match against a friend has lost it', () => {
    const play = (sides, towns, who, me = 'player') => JSON.parse(vm.runInContext(`${TOWN}
        const ends = []; endGame = won => ends.push(won); showNotification = () => {}; getLocalPlayerId = () => '${me}'; gameState.sides = ${JSON.stringify(sides)}; Goals.choose('palaces');
        for (const [i, player] of ${JSON.stringify(towns)}.entries()) town(player, 1000 + i * 3000);
        Goals.quit('${who}'); Goals.quit('${who}'); Goals.checkPalaces(); JSON.stringify([ends, gameState.outcome])`, loadRealms({ endGame: null, Multiplayer: { isMultiplayer: true, isClient: me !== 'player' } })));
    const friends = { player: 'friends', player2: 'friends' }, two = ['player', 'player2'], all = [...two, 'enemy-2'];
    assert.deepEqual(play(null, two, 'player2'), [[true], { winner: 'player', reason: 'quit' }]);
    assert.deepEqual(play(null, two, 'player', 'player2'), [[true], { winner: 'player2', reason: 'quit' }]);
    assert.deepEqual(play(null, all, 'player', 'player2'), [[true], { winner: 'player2', reason: 'quit' }], 'the match ran on the computer of the one who left');
    assert.deepEqual(play(null, all, 'player2'), [[], null], 'a computer kingdom is still to be beaten');
    assert.deepEqual(play(friends, all, 'player2'), [[], null], 'the friend fights on');
    assert.deepEqual(play(friends, all, 'player', 'player2'), [[false], { winner: null, reason: 'left' }]);
    assert.deepEqual(play(null, all, 'enemy-2'), [[], null]);
});

test('friends send each other goods, and only friends', () => {
    const result = JSON.parse(vm.runInContext(`gameState.resources = { food: 150, wood: 0, stone: 0, gold: 0 }; gameState.p2Resources = { food: 0, wood: 0, stone: 0, gold: 0 };
        const out = [Goals.send('player', 'food')]; gameState.sides = alliedSides('friends', 1);
        out.push(Goals.send('player', 'food'), Goals.send('player', 'food'), Goals.send('player', 'constructor'), Goals.send('enemy-1', 'food'), gameState.resources.food, gameState.p2Resources.food); JSON.stringify(out)`, loadRealms()));
    assert.deepEqual(result, [false, true, false, false, false, 50, 100]);
});

test('a LAN lobby takes only sensible rules, and computers lead peoples nobody took', () => {
    const rules = require('../js/lan-rules');
    assert.deepEqual(rules.matchRules({ computers: 2, alliance: 'friends' }), { computers: 2, alliance: 'friends' });
    assert.deepEqual(rules.matchRules({ computers: 99, alliance: '__proto__' }), { computers: 3, alliance: 'none' });
    assert.deepEqual(rules.matchRules({ computers: 0, alliance: 'versus' }), { computers: 0, alliance: 'none' });
    assert.deepEqual(rules.matchRules({ computers: '2' }), { computers: 0, alliance: 'none' });
    for (const player of Object.keys(rules.civilizations)) for (const player2 of Object.keys(rules.civilizations)) if (player !== player2) {
        const rivals = rules.rivalsOf({ player, player2 }, 3);
        assert.equal(new Set([player, player2, ...rivals]).size, 5);
    }
});
