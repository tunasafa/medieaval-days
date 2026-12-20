// Browser checks of the 3D battlefield: every civilization's models, picking, felling, gates and
// crowds. Set FIELD_PROOF=<path prefix> to save the pictures used in docs/field-art.md.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson, delay } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

const SHIPS = ['fishingBoat', 'transportSmall', 'transportLarge', 'warship'];

// Five civilizations, one per owner, on cleared ground beside the first town.
function prepare() {
    cancelAnimationFrame(__gameFrameId);
    scheduleGameFrame = () => {};
    FogOfWar.setEnabled(false);
    const tc = gameState.buildings.find(b => b.type === 'town-center');
    window.home = { x: tc.x + tc.width / 2, y: tc.y + tc.height / 2 };
    window.owners = ['player', ...GAME_CONFIG.enemyFactions.map(f => f.id)];
    window.clearField = () => {
        for (const list of [gameState.buildings, gameState.units, gameState.enemyBuildings, gameState.enemyUnits]) list.length = 0;
        gameState.worldObjects = gameState.worldObjects.filter(o => Math.hypot(o.x - home.x, o.y - home.y) > 1500);
    };
    window.unitAt = (type, player, x, y) => {
        const unit = { type, player, faction: player, x, y, prevX: x, prevY: y, id: generateId(), state: 'idle' };
        unit.health = getEffectiveUnitConfig(unit).maxHealth;
        (player === 'player' ? gameState.units : gameState.enemyUnits).push(unit);
        return unit;
    };
    window.buildingAt = (type, player, x, y) => {
        const { width, height, maxHealth } = getBuildingConfig(type);
        const building = { type, player, faction: player, id: generateId(), x: x - width / 2, y: y - height / 2, width, height, health: maxHealth, maxHealth, trainingQueue: [] };
        (player === 'player' ? gameState.buildings : gameState.enemyBuildings).push(building);
        return building;
    };
    window.look = (x, y, zoom) => {
        gameState.zoomLevel = zoom;
        gameState.camera.x = x - GAME_CONFIG.canvas.width / 2 / zoom;
        gameState.camera.y = y - GAME_CONFIG.canvas.height / 2 / zoom;
    };
    window.draw = now => {
        const canvas = document.getElementById('gameCanvas'), ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, GAME_CONFIG.canvas.width, GAME_CONFIG.canvas.height);
        buildUnitSpatialIndex();
        Battlefield3D.render(canvas, ctx, now);
        return Battlefield3D.stats();
    };
    window.clock = performance.now();
    window.settle = (frames = 40) => { let stats; for (let i = 0; i < frames; i++) stats = draw(clock += 33); return stats; };
}

function roster(ships) {
    clearField();
    const roles = Object.keys(GAME_CONFIG.units).filter(type => !ships.includes(type)), columns = 11;
    owners.forEach((owner, row) => roles.forEach((type, i) => unitAt(type, owner, home.x + (i - (columns - 1) / 2) * 118, home.y + (row - 2) * 165)));
    look(home.x, home.y, .9);
    return settle();
}

function fleet(ships) {
    clearField();
    // Twenty berths, a ship's length apart, where the water is widest.
    const { width, height } = GAME_CONFIG.world, deep = (x, y) => [[0, 0], [110, 0], [-110, 0], [0, 110], [0, -110]].every(([i, j]) => isPointInWater(x + i, y + j)), waters = [], berths = [];
    for (let x = 600; x < width - 600; x += 60) for (let y = 600; y < height - 600; y += 60) if (deep(x, y)) waters.push({ x, y });
    const away = from => (a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y);
    const room = spot => waters.filter(w => Math.abs(w.x - spot.x) < 700 && Math.abs(w.y - spot.y) < 500).length;
    const harbour = waters.filter((_, i) => i % 9 === 0).map(spot => ({ ...spot, room: room(spot) })).sort((a, b) => b.room - a.room)[0];
    for (const spot of waters.sort(away(harbour))) if (berths.length < owners.length * ships.length && berths.every(b => Math.hypot(b.x - spot.x, b.y - spot.y) > 170)) berths.push(spot);
    owners.forEach((owner, i) => ships.forEach((type, j) => { const { x, y } = berths[i * ships.length + j]; unitAt(type, owner, x, y); }));
    const middle = axis => berths.reduce((sum, b) => sum + b[axis], 0) / berths.length;
    look(middle('x'), middle('y'), .5);
    return settle();
}

function district() {
    clearField();
    for (const [type, dx, dy] of [['town-center', 0, -160], ['university', 780, -330], ['barracks', 780, 40], ['archeryRange', -800, 60], ['stable', -780, -330],
        ['house', -300, -740], ['house', 0, -760], ['house', 300, -740], ['craftery', 420, 450], ['blacksmith', -420, 450]]) buildingAt(type, 'player', home.x + dx, home.y + dy);
    const gates = { '-2': 'smallGate', 0: 'largeGate' };
    for (let i = -5; i <= 5; i++) {
        const footprint = wallBox(home.x + i * WALL_SPACING, home.y + 640, WALL_SPACING, WALL_DEPTH, 1, 0);
        const wall = { ...buildingAt(gates[i] || 'cityWall', 'player', 0, 0), ...footprint, wallFootprint: footprint, gateLocked: false };
        gameState.buildings[gameState.buildings.length - 1] = wall;
    }
    for (const dx of [-560, -440, 120, 240]) unitAt('warrior', 'player', home.x + dx, home.y + 760);
    look(home.x, home.y, .6);
    return settle();
}

// Redoing the routing grid around changed buildings must give what a full rebuild gives.
function routingByArea() {
    const grid = pathfindingGrid, fields = ['walkable', 'cost', 'blocksUnits', 'solidDistanceSq', 'builtSq', 'clearance', 'waterClearance'];
    const snap = () => [grid.grid.flatMap(row => row.flatMap(cell => fields.map(f => cell[f]))), [...grid.gateCells].map(([k, v]) => k + ':' + v.map(b => b.id)).sort().join()];
    const differences = [];
    const check = (label, change) => {
        updatePathfindingGrid();
        change();
        updatePathfindingGrid();
        const area = snap();
        grid.markDirty();
        updatePathfindingGrid();
        const whole = snap(), wrong = area[0].filter((v, i) => v !== whole[0][i]).length + (area[1] === whole[1] ? 0 : 1);
        if (wrong) differences.push(label + ': ' + wrong);
    };
    // A house on the most open ground near home: every cell around it takes its distance from it.
    updatePathfindingGrid();
    let open = null;
    for (let y = home.y - 2400; y <= home.y + 2400; y += 64) for (let x = home.x - 2400; x <= home.x + 2400; x += 64) {
        const at = grid.worldToGrid(x, y), cell = grid.isValidCell(at.x, at.y) && grid.grid[at.y][at.x];
        if (cell && cell.walkable && (!open || cell.clearance > open.clearance)) open = { x, y, clearance: cell.clearance };
    }
    const list = gameState.buildings, gate = list.find(b => b.type === 'smallGate');
    const house = buildingAt('house', 'player', open.x, open.y);
    list.pop();
    check('house up', () => { list.push(house); markPathfindingDirty(house); });
    check('house down', () => { list.splice(list.indexOf(house), 1); markPathfindingDirty(house); });
    check('gate locked', () => { gate.gateLocked = true; markPathfindingDirty(gate); });
    check('gate open', () => { gate.gateLocked = false; markPathfindingDirty(gate); });
    return differences;
}

function checkCanvasArt() {
    const cv=document.createElement('canvas');
    cv.width=cv.height=384;
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    const verify=(label,paint)=>{
        ctx.clearRect(0,0,384,384);
        if(!paint()) throw Error('Missing Canvas art for '+label);
        const rgba=ctx.getImageData(0,0,384,384).data;
        if(!rgba.some((v,i)=>i%4===3 && v>180)) throw Error('Empty Canvas art for '+label);
    };
    for (const player of ['player',...GAME_CONFIG.enemyFactions.map(f=>f.id)]) {
        for(const type of [...Object.keys(BUILDING_GROUND_PLANS),'cityWall']) {
            verify(player+' '+type,()=>KingdomArt.drawBuilding(ctx,type,player,384,384));
        }
        for (const type of ['cityWall','smallGate','largeGate']) for (const dy of [0,1]) {
            const n=Math.hypot(1,dy);
            const wallFootprint=wallBox(192,192,WALL_SPACING*n,WALL_DEPTH,1/n,dy/n);
            verify(player+' '+type,()=>KingdomArt.drawWall(ctx,{x:0,y:0,player,type,wallFootprint}));
        }
    }
    for (const player of ['player',...GAME_CONFIG.enemyFactions.map(f=>f.id)]) for (const type of Object.keys(GAME_CONFIG.units)) {
        verify(player+' '+type,()=>{
            ctx.save(); ctx.translate(192,300);
            const drawn=KingdomArt.drawUnit(ctx,{id:1,type,player,x:0,y:0,state:'idle',health:1},0);
            ctx.restore();
            return drawn;
        });
    }
    return true;
}

fieldBrowser(async (client, run) => {
    const port = process.env.FIELD_PORT || 9143, url = 'http://127.0.0.1:' + port + '/', proof = process.env.FIELD_PROOF;
    const server = spawn(process.execPath, ['server.js', '--lan'], { env: { ...process.env, PORT: port, HOST: '127.0.0.1' }, stdio: 'ignore' });
    const call = (fn, ...args) => run(`(${fn.toString()})(${args.map(arg => JSON.stringify(arg)).join()})`);
    try {
        await fetchJson(url + 'healthz');
        await client.send('Emulation.setDeviceMetricsOverride', { width: 1900, height: 1150, deviceScaleFactor: 1, mobile: false });
        const loaded = new Promise(resolve => client.on('Page.loadEventFired', resolve));
        await client.send('Page.navigate', { url });
        await loaded;
        const capture = async name => {
            if (!proof) return;
            const data = await run(`draw(clock += 16); document.querySelector('.battlefield-3d').toDataURL('image/webp', .9).split(',')[1]`);
            fs.writeFileSync(proof + '-' + name + '.webp', Buffer.from(data, 'base64'));
        };
        assert.ok(await run(`(() => {
            const ids = Object.keys(LAN_RULES.civilizations);
            buildSoloCivilizations = () => Object.fromEntries(['player', ...GAME_CONFIG.enemyFactions.map(f => f.id)].map((owner, i) => [owner, ids[i]]));
            getSelectedEnemyCount = () => 4;
            getSelectedMap = () => 'river-valley';
            return beginGameFromMenu();
        })()`));
        await delay(600);
        const live = await run('Battlefield3D.stats()');
        assert.ok(live?.triangles > 0, 'Expected live WebGL battlefield');
        console.log('Initial match', live.calls, 'draw calls,', live.triangles, 'triangles');
        await call(prepare);

        // Figures come in a fine and a light version; either will do.
        const figures = (stats, people, role) => (stats.batches[`figure:${people}:${role}`] || 0) + (stats.batches[`figure:${people}:${role}:far`] || 0);
        const peoples = await run('owners.map(getCivilizationId)');
        // The first look at a people fetches its figures.
        await call(roster, SHIPS);
        await delay(4000);
        const army = await call(roster, SHIPS);
        assert.equal(new Set(peoples).size, 5);
        const roles = await run('Object.keys(GAME_CONFIG.units)');
        for (const people of peoples) for (const role of roles.filter(type => !SHIPS.includes(type))) {
            assert.equal(figures(army, people, role), 1, people + ' ' + role);
        }
        await capture('army');
        const picks = await run(`[...gameState.units, ...gameState.enemyUnits].filter(u => {
            const p = Battlefield3D.project(u.x, u.y);
            return Battlefield3D.entityAt(p.x, p.y - 22 * gameState.zoomLevel)?.id === u.id;
        }).length`);
        assert.ok(picks >= 52, 'Clicking a figure selects it: ' + picks + ' of 55');

        const felled = await run(`(() => {
            clearField();
            const tree = { id: 101, type: 'resource', resourceType: 'wood', amount: 1, spriteName: 'wood1', width: 100, height: 100, x: home.x - 50, y: home.y - 50 };
            gameState.worldObjects.push(tree);
            look(home.x, home.y, 1);
            const count = stats => Object.entries(stats.batches).filter(([key]) => key.startsWith('nature:')).reduce((sum, [, n]) => sum + n, 0);
            const before = count(settle(2));
            tree.amount = 0;
            settle(27);
            const { angle } = KingdomArt.treePose(tree, clock);
            return [angle, before - count(settle(60))];
        })()`);
        assert.ok(Math.abs(felled[0]) > .7 && felled[1] === 1, 'A felled tree lands, then disappears: ' + felled);

        const crowd = await run(`(() => {
            clearField();
            const fill = n => { gameState.units.length = 0; for (let i = 0; i < n; i++) unitAt('warrior', 'player', home.x + i % 30 * 24 - 350, home.y + Math.floor(i / 30) * 24 - 240); look(home.x, home.y, 1); return settle(4); };
            const few = fill(60), many = fill(600), started = performance.now();
            settle(30);
            return { few: few.calls, many: many.calls, drawn: many.batches['figure:kingdom:warrior:far'], frame: (performance.now() - started) / 30 };
        })()`);
        console.log('600 soldiers', crowd);
        assert.equal(crowd.drawn, 600);
        assert.equal(crowd.many, crowd.few, 'A larger army needs no more draw calls');

        const town = await call(district);
        assert.equal(town.batches['door:kingdom:120'], 1);
        assert.equal(town.batches['door:kingdom:84'], 1);
        await capture('town');
        const opened = await run(`unitAt('villager', 'player', home.x, home.y + 640); settle()`);
        assert.ok(!opened.batches['door:kingdom:120'] && opened.batches['door:kingdom:84'] === 1, 'Only the occupied gate lifts');
        assert.deepEqual(await call(routingByArea), [], 'A building redoes only its own ground, exactly');

        await call(fleet, SHIPS);
        const ships = await call(fleet, SHIPS);
        for (const people of peoples) for (const role of SHIPS) assert.equal(figures(ships, people, role), 1, people + ' ' + role);
        await capture('fleet');

        await run('GAME_CONFIG.world.enemyCount = 4; assetManager.preloadGameAssets()');
        await run('assetManager.loadFlatArt()');
        assert.ok(await call(checkCanvasArt));
        console.log('Five armies, fleets, gates, felling, picking, local routing updates and the Canvas art passed.');
    } finally { server.kill(); }
}).catch(e => { console.error(e); process.exitCode = 1; });
