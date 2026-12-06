const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { EventEmitter } = require('node:events');

function load(files, globals = {}) {
    const context = vm.createContext({ console, ...globals });
    for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename:file });
    return context;
}

test('simulation runs at the same speed at 30, 60 and 144 Hz, with bounded resume work', () => {
    for (const fps of [30, 60, 144]) {
        let ticks = 0;
        const context = load(['js/config.js', 'js/game-state.js', 'js/game-loop.js'], {
            performance:{now:() => 0}, requestAnimationFrame:() => 1, cancelAnimationFrame:() => {},
            document:{addEventListener:() => {},getElementById:() => ({getContext:() => new Proxy({}, {get:() => () => {}})})},
            window:{devicePixelRatio:1}, tilemap:{draw:() => {}}, updateUnits:() => ticks++,
            checkWinConditions:() => {}, drawWorldObjects:() => {}, drawBuildings:() => {}, drawUnits:() => {},
            drawPlacingBuilding:() => {}, drawMinimap:() => {}, updateUI:() => {}, updateTrainingQueueUI:() => {}
        });
        vm.runInContext(`gameState.ui.modalOpen=null; gameLoop();
            for(let i=1;i<=${fps * 10};i++) gameLoop(i*1000/${fps});`, context);
        assert.equal(ticks, 600, `${fps} Hz`);
        vm.runInContext('gameLoop(3600000)', context);
        assert(ticks <= 603, 'resuming a suspended tab does not simulate an hour of backlog');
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

test('battlefield resizing preserves the camera focus and zoom relative to the overview', () => {
    const canvas = { parentElement: { clientWidth: 380, clientHeight: 535 }, style: {} };
    const context = load(['js/config.js', 'js/game-state.js', 'js/river-valley.js', 'js/event-listeners.js'], {
        document: { getElementById: () => canvas }, window: { devicePixelRatio: 2 }
    });
    const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.canvas, { width: 1018, height: 711 });
        gameState.waterLayout = RiverValley.layout;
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

test('a garrison adds projectiles to the tower volley and the ammunition bonus is applied once', () => {
    const shots = [];
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/ai.js', 'js/defense-towers.js'], {
        canFactionSeeEntity: () => true,
        getModifiersForPlayer: () => ({ towerDamage: 2 }),
        ProjectileSystem: { spawn: (...args) => shots.push(args[3]), getProjectileType: () => 'arrow' }
    });
    vm.runInContext(`canFactionSeeEntity = () => true;
        gameState.civilizations = { player: 'kingdom', player2: 'emirate' };
        gameState.buildings.push({ type:'defenseTower', player:'player', health:500, x:800, y:800, width:110, height:110,
            crew:[{type:'archer'}, {type:'archer'}, {type:'archer'}, {type:'archer'}] });
        gameState.enemyUnits.push({ type:'militia', player:'player2', health:40, x:1200, y:800 });
        updateDefenseTowers(); updateDefenseTowers();`, context);
    assert.deepEqual(shots.map(shot => shot.damage), [8, 5, 5, 5, 5]);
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

test('River Valley cliff footprints block movement and placement while the ramp stays open', () => {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/river-valley.js', 'js/water-shape.js',
        'js/tilemap.js', 'js/utilities.js', 'js/units.js'
    ]);
    assert.equal(vm.runInContext(`
        gameState.waterLayout = RiverValley.layout;
        gameState.waterField = buildWorldWaterField({ worldWidth: 16000, worldHeight: 16000,
            layout: RiverValley.layout, seed: RiverValley.seed });
        RiverValley.addCliffs();
        const probe = { type: 'villager' };
        gameState.worldObjects.some(object => object.variant === 'valley-cliff') &&
            !validateTerrainMovement(probe, 13200, 8712) &&
            validateTerrainMovement(probe, 13700, 8712) &&
            !isRectOnLand(13180, 8690, 40, 40) &&
            isRectOnLand(13680, 8690, 40, 40) &&
            isPointInWater(12800, 6900);
    `, context), true);
});

test('River Valley routes through the castle gate and uses exact points around its walls', () => {
    const context = load([
        'js/config.js', 'js/game-state.js', 'js/tilemap.js', 'js/utilities.js', 'js/pathfinding.js', 'js/units.js'
    ]);
    const result = vm.runInContext(`JSON.stringify((() => {
        Object.assign(GAME_CONFIG.world, { width: 3200, height: 3200, radius: 1600 });
        gameState.waterLayout = 'river-valley';
        gameState.buildings.push({ type:'town-center', x:1000, y:980, width:1200, height:1200, player:'player' });
        initializePathfinding();
        const probe = { type:'villager' };
        const open = validateTerrainMovement(probe, 1600, 1700);
        const wall = validateTerrainMovement(probe, 1212, 1700);
        const start = { x:1603, y:2122 };
        const goal = { x:1590, y:1691 };
        const gate = findPath(start.x, start.y, goal.x, goal.y, probe.type);
        const nextGoal = { x:1595, y:1698 };
        const repeatedCell = findPath(start.x + 1, start.y, nextGoal.x, nextGoal.y, probe.type);
        const around = findPath(1600, 1700, 1030, 1680, probe.type);
        const safe = around?.slice(1).every((point,i) => pathfinder.hasTerrainFootprintLineOfSight(
            around[i].x, around[i].y, point.x, point.y, probe.type));
        const size = GAME_CONFIG.buildings.townCenter;
        Object.assign(gameState.buildings[0], { width: size.width, height: size.height });
        updatePathfindingGrid();
        const smallerGate = findPath(1000 + size.width * 0.5, 980 + size.height * 0.92,
            1000 + size.width * 0.50, 980 + size.height * 0.61, probe.type);
        return { open, wall, gate, repeatedCell, around: around?.length, safe, smallerGate: smallerGate?.length };
    })())`, context);
    const actual = JSON.parse(result);
    assert.equal(actual.open, true);
    assert.equal(actual.wall, false);
    assert.deepEqual(actual.gate, [{ x: 1603, y: 2122 }, { x: 1590, y: 1691 }]);
    assert.deepEqual(actual.repeatedCell, [{ x: 1604, y: 2122 }, { x: 1595, y: 1698 }]);
    assert.ok(actual.around > 2);
    assert.equal(actual.safe, true);
    assert.equal(actual.smallerGate, 2);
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
    vm.runInContext('gameState.enemyUnits.splice(0,10); AIManager.tick(60000)', context);
    assert.equal(vm.runInContext('gameState.enemyUnits.length', context), 120);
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

test('unit death releases selection, cargo population, paths and its sprite exactly once', () => {
    let removed = 0;
    const context = load(['js/config.js', 'js/game-state.js', 'js/utilities.js', 'js/units.js'], {
        sprite:{remove:() => removed++}
    });
    vm.runInContext(`gameState.population.current=3;
        const boat={id:1,player:'player',type:'transportLarge',health:0,path:[{}],
            _domGif:sprite,cargo:[{player:'player'},{player:'player'}]};
        gameState.units.push(boat); gameState.selectedUnits.push(boat);
        handleUnitDeath(boat); handleUnitDeath(boat);`, context);
    assert.equal(removed, 1);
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
