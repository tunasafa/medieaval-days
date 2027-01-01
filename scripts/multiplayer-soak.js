const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const { connect, evaluate, fetchJson, delay } = require('./perf-smoke');

const browserPath = process.env.CHROME_BIN || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const debugPort = Number(process.env.CDP_PORT || 9225);
const signalPort = Number(process.env.SOAK_SIGNAL_PORT || 9105);
const duration = Number(process.env.SOAK_SECONDS || 60);
const lan = process.env.SOAK_LAN === '1';
const lanRules = require('../js/lan-rules');
const lanHost = process.env.SOAK_LAN_RANDOM === '1' ? lanRules.randomChoice : 'night-court';
const lanPreset = process.env.SOAK_LAN_SANDBOX === '1' ? 'sandbox' : 'standard';
const relayOnly = lan || process.env.SOAK_DIRECT !== '1';
const url = lan ? `http://127.0.0.1:${signalPort}/` : process.env.PERF_URL || 'http://127.0.0.1:8000/';

// Change a little of everything on the host just after a periodic refresh (so that no refresh
// can paper over a lost change), pause it so the guest catches up, then compare both worlds.
async function verifySameWorld(host, guest, when) {
    const refreshes = await evaluate(host, 'window.networkStats.refreshes || 0');
    for (let i = 0; i < 80 && await evaluate(host, 'window.networkStats.refreshes || 0') === refreshes; i++) await delay(150);
    await evaluate(host, `(() => {
        getAllUnits().forEach((unit, i) => {
            if (i % 3 === 0) unit.health = Math.max(1, unit.health - 7);
            if (i % 4 === 0) { unit.x += 40; unit.y -= 25; }
        });
        gameState.worldObjects.filter(o => o.type === 'resource').slice(0, 40).forEach(o => { o.amount = Math.max(1, o.amount - 13); });
        gameState.worldObjects = gameState.worldObjects.filter((o, i) => o.type !== 'decoration' || i % 9);
        getAllBuildings().forEach(b => { b.health = Math.max(1, b.health - 30); });
        gameState.wildlife.forEach((animal, i) => { if (i % 2) animal.x += 30; });
    })()`);
    await delay(400);
    await evaluate(host, 'cancelAnimationFrame(__gameFrameId); __gameFrameId = null');
    await delay(1500);
    const picture = `(() => {
        const round = value => Math.round(value || 0);
        const rows = list => list.map(e => [e.id, e.type, e.player, round(e.x), round(e.y), round(e.health), e.state || null, !!e.underConstruction].join()).sort();
        return { units: rows(gameState.units), enemyUnits: rows(gameState.enemyUnits), buildings: rows(gameState.buildings),
            enemyBuildings: rows(gameState.enemyBuildings), wildlife: rows(gameState.wildlife),
            world: gameState.worldObjects.map(o => [o.id, o.type, round(o.x), round(o.y), o.type === 'resource' ? o.amount : ''].join()).sort() };
    })()`;
    const [want, got] = [await evaluate(host, picture), await evaluate(guest, picture)];
    for (const list of Object.keys(want)) {
        const missing = want[list].filter(row => !got[list].includes(row)), extra = got[list].filter(row => !want[list].includes(row));
        assert(!missing.length && !extra.length, `${list} ${when}: host has ${missing.slice(0, 3)}; guest has ${extra.slice(0, 3)}`);
    }
    await evaluate(host, 'gameLoop()');
}

async function main() {
    const server = spawn(process.execPath, lan ? ['server.js', '--lan'] : ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, HOST: '127.0.0.1', PORT: String(signalPort) },
        stdio: 'ignore'
    });
    const browser = spawn(browserPath, [
        '--headless=new', '--mute-audio', `--remote-debugging-port=${debugPort}`,
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows', '--no-first-run',
        `--user-data-dir=/tmp/medieval-soak-${process.pid}`, 'about:blank'
    ], { stdio: 'ignore' });
    const clients = [];
    const errors = [];
    const externalRequests = [];
    let control;
    try {
        await fetchJson(`http://127.0.0.1:${signalPort}/healthz`);
        const version = await fetchJson(`http://127.0.0.1:${debugPort}/json/version`);
        control = await connect(version.webSocketDebuggerUrl);
        for (let i = 0; i < 2; i++) {
            const { targetId } = await control.send('Target.createTarget', { url: 'about:blank', newWindow: true });
            const tabs = await fetchJson(`http://127.0.0.1:${debugPort}/json/list`);
            const client = await connect(tabs.find(tab => tab.id === targetId).webSocketDebuggerUrl);
            clients.push(client);
            await client.send('Page.enable');
            await client.send('Runtime.enable');
            await client.send('Performance.enable');
            client.on('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails?.exception?.description || e.exceptionDetails.text));
            client.on('Runtime.consoleAPICalled', e => {
                if (e.type === 'error') console.error('Browser:', ...e.args.map(arg => arg.description || arg.value));
            });
            if (lan) {
                await client.send('Network.enable');
                await client.send('Network.setBlockedURLs', { urls: ['https://*'] });
                client.on('Network.requestWillBeSent', ({ request }) => {
                    // The downloaded copy looks for the LAN launcher on this computer (js/ui.js): not outside.
                    if (request.url === 'http://localhost:9000/healthz') return;
                    if (/^https?:/.test(request.url) && !request.url.startsWith(url)) externalRequests.push(request.url);
                });
            }
            await client.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
            await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `performance.setResourceTimingBufferSize(5000);
                ${lan ? `window.rtcAttempts = 0;
                    window.RTCPeerConnection = class { constructor() { window.rtcAttempts++; throw Error('LAN attempted WebRTC'); } };`
                    : relayOnly ? 'window.RTCPeerConnection = undefined;' : ''}
                let seed = 12345;
                const makeGain = AudioContext.prototype.createGain;
                AudioContext.prototype.createGain = function() {
                    window.gameAudio = this;
                    return makeGain.call(this);
                };
                Math.random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
                window.networkStats = { snapshots: 0, compact: 0, direct: 0, unordered: 0, bytes: 0, largest: 0, keyframes: 0, dropped: 0, resyncs: 0 };
                // A guest asking for a full copy, by either road.
                const countResync = msg => { if (msg?.type === 'snapshot-ack' && msg.resync) window.networkStats.resyncs++; };
                // A rough connection (window.roughNetwork): its own dice, so the game's are left alone.
                let dice = 99991;
                const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647;
                const countRefresh = state => { if (Object.values(state.lists || {}).some(list => list.whole) && !state.key) window.networkStats.refreshes = (window.networkStats.refreshes || 0) + 1; };
                if (window.RTCDataChannel) {
                    const directSend=RTCDataChannel.prototype.send;
                    RTCDataChannel.prototype.send=function(raw) {
                        const msg = JSON.parse(raw);
                        countResync(msg);
                        if(msg.type==='state-snapshot') {
                            const stats = window.networkStats;
                            // Lose one update on the direct road, as a dropped packet would.
                            if (window.dropNextSnapshot && !msg.state.key && !this.ordered) { window.dropNextSnapshot = false; stats.dropped++; return; }
                            if (window.roughNetwork && !msg.state.key && !this.ordered) {
                                const r = roll();
                                if (r < 0.15) { stats.dropped++; return; }
                                if (r < 0.3) { stats.late = (stats.late || 0) + 1; setTimeout(() => { try { directSend.call(this, raw); } catch {} }, 150); return; }
                            }
                            countRefresh(msg.state);
                            stats.direct++;
                            if (!this.ordered) stats.unordered++;
                            if (msg.state.key) stats.keyframes++;
                        }
                        return directSend.call(this,raw);
                    };
                }
                const send = WebSocket.prototype.send;
                WebSocket.prototype.send = function(raw) {
                    const msg = JSON.parse(raw);
                    countResync(msg.data);
                    if (msg.data?.type === 'state-snapshot') {
                        const stats = window.networkStats;
                        // Lose one update on the way, as a busy relay would.
                        if (window.dropNextSnapshot && !msg.data.state.key) { window.dropNextSnapshot = false; stats.dropped++; return; }
                        if (window.roughNetwork && !msg.data.state.key && roll() < 0.15) { stats.dropped++; return; }
                        stats.snapshots++; stats.bytes += raw.length; stats.largest = Math.max(stats.largest, raw.length);
                        if (!msg.data.state.key) stats.compact++; else stats.keyframes++;
                        if (Object.values(msg.data.state.lists || {}).some(list => list.whole)) stats.refreshes = (stats.refreshes || 0) + 1;
                    }
                    return send.call(this, raw);
                };
            ` });
            const pageLoaded = () => new Promise(resolve => client.on('Page.loadEventFired', resolve));
            const loaded = pageLoaded();
            const fromDownload = lan && i === 1;
            const file = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
            await client.send('Page.navigate', { url: fromDownload ? file : url });
            await loaded;
            if (fromDownload) {
                assert(await evaluate(client, `document.getElementById('btn-menu-mp').offsetWidth > 0 &&
                    document.getElementById('btn-menu-lan').offsetWidth > 0`), 'both modes appear in the downloaded game');
                await evaluate(client, "document.getElementById('btn-menu-lan').click()");
                assert(await evaluate(client, `document.getElementById('lan-connect').offsetWidth > 0 &&
                    !document.getElementById('mp-room-options').offsetWidth`), 'LAN entry is separate from online rooms');
                const lobbyLoaded = pageLoaded();
                await evaluate(client, `document.getElementById('lan-address').value = '${url}?room=SOAK';
                    document.getElementById('lan-join-form').requestSubmit()`);
                await lobbyLoaded;
            }
        }
        const [host, guest] = clients;
        let expectedLineup;
        if (lan) {
            for (const client of clients) {
                assert.deepEqual(await evaluate(client,
                    "Array.from(document.getElementById('lan-civilization').options, option => option.value)"),
                    [lanRules.randomChoice, ...Object.keys(lanRules.civilizations)]);
            }
            await evaluate(host, `document.getElementById('btn-menu-lan').click();
                document.getElementById('mp-room-input').value = 'SOAK';
                document.getElementById('lan-civilization').value = '${lanHost}';
                document.getElementById('lan-preset').value = '${lanPreset}';
                document.getElementById('btn-mp-host').click()`);
            await waitFor(host, `Multiplayer.lanLobby?.civilizations.player === "${lanHost}"`);
            assert(await evaluate(host, 'document.getElementById("btn-mp-start-game").disabled'), 'host waits for the guest');
            assert(await evaluate(host, 'document.getElementById("lan-invite").value.endsWith("?room=SOAK")'), 'invite includes room code');
            assert(await evaluate(guest, 'document.getElementById("mp-modal").classList.contains("open")'), 'invite opens the LAN lobby');
            if (lanHost !== lanRules.randomChoice) {
                await evaluate(guest, `document.getElementById('lan-civilization').value = '${lanHost}';
                    document.getElementById('btn-mp-join').click()`);
                await waitFor(guest, `document.getElementById('mp-status').textContent.includes('already taken') &&
                    !document.getElementById('btn-mp-join').disabled && !document.getElementById('lan-setup').hidden`);
                assert.equal(await evaluate(host, 'Multiplayer.canStartLanMatch()'), false);
            }
            await evaluate(guest, `document.getElementById('lan-civilization').value = 'random';
                document.getElementById('btn-mp-join').click()`);
            await waitFor(host, 'Multiplayer.canStartLanMatch()');
            await waitFor(guest, '!!Multiplayer.lanLobby?.civilizations.player2');
            expectedLineup = await evaluate(host, 'Multiplayer.lanLobby.civilizations');
            assert(lanRules.isValidLineup(expectedLineup));
            if (lanHost !== lanRules.randomChoice) assert.equal(expectedLineup.player, lanHost);
            assert.deepEqual(await evaluate(guest, 'Multiplayer.lanLobby.civilizations'), expectedLineup);
            for (const client of clients) {
                const label = await evaluate(client, 'document.getElementById("lan-lineup").textContent');
                const own = client === host ? expectedLineup.player : expectedLineup.player2;
                assert(label.includes(lanRules.civilizations[own].name + ' (you)'), label);
            }
            await evaluate(host, 'document.getElementById("btn-mp-start-game").click()');
        } else {
            await evaluate(host, `Multiplayer.connect({signalUrl:'ws://127.0.0.1:${signalPort}', roomId:'SOAK', mode:'host'})`);
            await evaluate(guest, `Multiplayer.connect({signalUrl:'ws://127.0.0.1:${signalPort}', roomId:'SOAK', mode:'client'})`);
            assert.equal(await evaluate(host, 'beginGameFromMenu()'), true);
        }
        for (let attempt = 0; attempt < 240; attempt++) {
            if (await evaluate(guest, 'gameState.ui.hasStarted && !!tilemap && !gameState.ui.modalOpen && gameState.gameTime > 0')) break;
            await delay(250);
        }
        await delay(1500);
        const joined = await evaluate(guest, "({ owner:getLocalPlayerId(), time:gameState.gameTime, started:gameState.ui.hasStarted, modal:gameState.ui.modalOpen })");
        const hostState = await evaluate(host, '({time:gameState.gameTime,over:gameState.gameOver,connected:Multiplayer.connected,network:window.networkStats})');
        assert(joined.owner === 'player2' && joined.time > 0, JSON.stringify({ joined, hostState, errors }));
        if (lan) {
            const expected = lanPreset === 'standard' ? await evaluate(host, 'GAME_CONFIG.startingResources') : { ...lanRules.sandboxResources };
            for (const client of clients) {
                const lineup = await evaluate(client, `({ host: getFactionConfig('player'), guest: getFactionConfig('player2'),
                    resources: gameState.resources, guestResources: gameState.p2Resources, towns: getAllBuildings().length,
                    rtcAttempts: window.rtcAttempts })`);
                assert.deepEqual(await evaluate(client, 'gameState.civilizations'), expectedLineup);
                for (const [seat, id] of [['host', expectedLineup.player], ['guest', expectedLineup.player2]]) {
                    assert.equal(lineup[seat].assetFolder, lanRules.civilizations[id].assetFolder);
                    assert.equal(lineup[seat].name, lanRules.civilizations[id].name);
                }
                assert.notEqual(lineup.host.color, lineup.guest.color);
                if (client === host) assert.deepEqual(lineup.resources, expected);
                assert.deepEqual(lineup.guestResources, expected);
                assert.equal(lineup.towns, client === host ? 2 : 1);
                assert.equal(lineup.rtcAttempts, 0);
            }
            assert.equal(await evaluate(guest, 'gameState.units.length'), 0, 'unseen rival units are absent from LAN state');
            const startingSites = await evaluate(host, `gameState.worldObjects.filter(object => object.type === 'resource').slice(0, 8).map(object =>
                [object.resourceType, object.amount, isRectOnLand(object.x, object.y, object.width, object.height) && Terrain.flatGround(object)])`);
            assert.deepEqual(startingSites.slice(0, 4), startingSites.slice(4));
            assert.equal(new Set(startingSites.map(site => site[0])).size, 4);
            assert(startingSites.every(site => site[2]), 'starting resources are on flat land');
            await verifyAudio(host,guest,expectedLineup);
            await verifyDefenseTowers(host, guest);
            await verifyWalls(host, guest);
            await verifyLift(host, guest);
            await verifyOrders(host, guest);
            await verifyStorm(host, guest);
        } else {
            for (const client of clients) {
                assert.equal(await evaluate(client,
                    `document.getElementById('city-wall-tile').hidden && document.getElementById('defense-tower-tile').hidden`), true);
            }
        }

        const setup = await evaluate(host, `(() => {
            for (const owner of ['player', 'player2']) {
                const tc = getBuildingsForPlayer(owner).find(b => b.type === 'town-center');
                const container = getUnitContainerForPlayer(owner);
                for (let i = 0; i < 180; i++) {
                    const angle = i * 2.399963;
                    const radius = 850 + (i % 10) * 28;
                    const x = tc.x + tc.width / 2 + Math.cos(angle) * radius;
                    const y = tc.y + tc.height / 2 + Math.sin(angle) * radius;
                    if (!isSpawnPathable(x, y, 'militia')) continue;
                    container.push({ id: generateId(), type:'militia', player:owner, faction:owner,
                        x, y, health:40, state:'idle', anim:{action:'idle', direction:'south',frame:0,elapsed:0} });
                }
            }
            const unit = getUnitsForPlayer('player2').find(u => u.type === 'militia');
            for (const owner of ['player','player2']) {
                for (const carrier of getUnitsForPlayer(owner).filter(u=>u.type==='militia').slice(-12)) {
                    carrier.type='villager'; carrier.health=25; carrier.state='returning';
                    carrier.gatheredAmount=25; carrier.gatherType='food';
                }
            }
            window.commandUnitId = unit.id;
            return { units:getAllUnits().length, id:unit.id, x:unit.x, y:unit.y,
                worldObjects:gameState.worldObjects.length };
        })()`);
        await delay(1200);
        await evaluate(guest, `Multiplayer.sendCommand({action:'MOVE', unitIds:[${setup.id}], targetX:${setup.x + 150}, targetY:${setup.y}})`);
        await delay(1500);
        assert.equal(await evaluate(host, `(() => { const u=findUnitById(${setup.id}); return Math.hypot(u.x-${setup.x},u.y-${setup.y}) > 5; })()`), true, 'guest move order reaches host');

        for (const client of clients) {
            await evaluate(client, `(() => {
                const unit=getUnitsForPlayer(getLocalPlayerId()).find(u=>u.type==='militia');
                centerCameraOn(unit.x,unit.y);
                gameState.selectedUnits=[unit]; unit.isSelected=true;
            })()`);
        }
        await delay(2000);

        for (const client of clients) {
            await evaluate(client, `(() => {
                window.frameStats = { count:0, total:0, max:0, slow:0 };
                let last = performance.now();
                function sample(now) {
                    const ms=now-last; last=now;
                    const s=window.frameStats; s.count++; s.total+=ms; s.max=Math.max(s.max,ms); if(ms>50)s.slow++;
                    window.sampleFrame=requestAnimationFrame(sample);
                }
                window.sampleFrame=requestAnimationFrame(sample);
            })()`);
            await client.send('HeapProfiler.collectGarbage');
        }
        const samples = [];
        for (let second = 0; second <= duration; second += 10) {
            if (second) await delay(10000);
            const sample = { second, pages: [] };
            for (const client of clients) {
                await client.send('HeapProfiler.collectGarbage');
                const { metrics } = await client.send('Performance.getMetrics');
                const state = await evaluate(client, `({ time:gameState.gameTime, units:getAllUnits().length,
                    frames:window.frameStats, network:window.networkStats })`);
                sample.pages.push({ ...state, heap: metrics.find(m => m.name === 'JSHeapUsedSize').value });
            }
            samples.push(sample);
            console.log(JSON.stringify(sample));
        }
        for (let page = 0; page < 2; page++) {
            const first = samples[0].pages[page];
            const last = samples.at(-1).pages[page];
            assert(last.time > first.time + duration * 700, 'simulation keeps advancing');
            assert(last.heap < first.heap + 12 * 1024 * 1024, 'retained heap stays bounded after warmup');
        }
        if (relayOnly) assert(samples.at(-1).pages[0].network.compact > 10, 'relay snapshots carry only changes');
        else {
            assert(samples.at(-1).pages[0].network.direct > 10, 'direct WebRTC snapshots are flowing');
            assert(samples.at(-1).pages[0].network.unordered > 10, 'updates travel on the channel that never waits for a lost packet');
        }

        if (!lan && relayOnly) {
            // Only changes travel: a big battle must fit an ordinary home connection.
            const first = samples[0].pages[0].network, last = samples.at(-1).pages[0].network;
            const perSecond = (last.bytes - first.bytes) / duration;
            assert(perSecond < 120 * 1024, `the host sends ${Math.round(perSecond / 1024)} kB a second`);
        }
        if (!lan) {
            // A lost update is covered by the next one: no full copy is asked for, and both worlds agree.
            await verifySameWorld(host, guest, 'during a battle');
            const resyncs = await evaluate(guest, 'window.networkStats.resyncs');
            await evaluate(host, 'window.dropNextSnapshot = true');
            await delay(3000);
            assert.equal(await evaluate(host, 'window.networkStats.dropped'), 1);
            assert.equal(await evaluate(guest, 'window.networkStats.resyncs'), resyncs, 'a guest that missed an update carries on without a full copy');
            await verifySameWorld(host, guest, 'after a lost update');
            // A rough connection: one update in seven lost, and on the direct road another in seven
            // held back until the next has overtaken it. Still no full copy, and the worlds agree.
            await evaluate(host, 'window.roughNetwork = true');
            await delay(5000);
            await verifySameWorld(host, guest, 'on a rough connection');
            await evaluate(host, 'window.roughNetwork = false');
            const rough = await evaluate(host, 'window.networkStats');
            console.log('rough connection:', JSON.stringify({ dropped: rough.dropped, late: rough.late || 0 }));
            assert(rough.dropped > 10, 'updates were lost on the rough connection');
            assert.equal(await evaluate(guest, 'window.networkStats.resyncs'), resyncs, 'a rough connection needs no full copy');
        }

        // A guest that temporarily stops applying snapshots must not accumulate work.
        await evaluate(guest, 'cancelAnimationFrame(__gameFrameId); __gameFrameId=null');
        const stalledBefore = await evaluate(host, 'window.networkStats.snapshots');
        await delay(3500);
        const stalledAfter = await evaluate(host, 'window.networkStats.snapshots');
        // At most the updates sent ahead of confirmation (MAX_UNCONFIRMED in js/multiplayer.js), then one a second.
        if (relayOnly) assert(stalledAfter - stalledBefore <= 10, 'host throttles an unresponsive guest');
        await evaluate(guest, 'gameLoop()');
        await delay(1200);
        const lag = await evaluate(host, 'gameState.gameTime') - await evaluate(guest, 'gameState.gameTime');
        assert(Math.abs(lag) < 500, 'guest catches up after resuming');

        for (const [index, client] of clients.entries()) {
            const shot = await client.send('Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(`/tmp/medieval-soak-${index}.png`, Buffer.from(shot.data, 'base64'));
        }
        await guest.send('Emulation.setDeviceMetricsOverride', { width:390, height:844, deviceScaleFactor:1, mobile:true });
        await delay(1000);
        const dimensions = await evaluate(guest, '({width:gameCanvas.width,height:gameCanvas.height})');
        await delay(1000);
        assert.deepEqual(await evaluate(guest, '({width:gameCanvas.width,height:gameCanvas.height})'), dimensions, 'canvas size settles after resizing');
        assert(await evaluate(guest, 'gameCanvas.clientWidth <= gameCanvas.parentElement.clientWidth'), 'canvas fits the mobile battlefield');
        const mobile = await guest.send('Page.captureScreenshot', { format:'png' });
        fs.writeFileSync('/tmp/medieval-soak-mobile.png', Buffer.from(mobile.data, 'base64'));
        await evaluate(host, "gameState.buildings = gameState.buildings.filter(b=>b.type!=='town-center'); checkWinConditions()");
        await delay(1200);
        assert.equal(await evaluate(guest, "gameState.gameOver && document.getElementById('gameOverText').textContent === 'Victory!'"), true, 'guest receives the final match result');
        const finalCount = await evaluate(host, 'networkStats.snapshots+networkStats.direct');
        await delay(1200);
        assert.equal(await evaluate(host, 'networkStats.snapshots+networkStats.direct'), finalCount, 'snapshot timer stops after the final state is acknowledged');
        for (const page of [host, guest]) assert.equal(await evaluate(page, 'FogOfWar.isLandMapped()'), false, 'land stays black in a network game');
        assert.deepEqual(errors, [], 'no browser exceptions');
        assert.deepEqual(externalRequests, [], 'LAN runs without requests outside the game server');
        console.log(JSON.stringify({ passed:true, lan, relayOnly, duration, setup, lag, errors }));
    } finally {
        for (const client of clients) client.close();
        if (control) control.close();
        const exits = [browser, server].map(child => child.exitCode == null ? once(child, 'exit') : Promise.resolve());
        browser.kill('SIGTERM');
        server.kill('SIGTERM');
        await Promise.all(exits);
        fs.rmSync(`/tmp/medieval-soak-${process.pid}`, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
}

// A guest cancels a trainee and halts a march; the host refunds and obeys.
async function verifyOrders(host, guest) {
    const before = await evaluate(host, `(() => {
        const town = getBuildingsForPlayer('player2').find(b => b.type === 'town-center'), stock = getResourcesForPlayer('player2');
        stock.food = 500;
        getPopulationForPlayer('player2').max = 60;
        const worker = getUnitsForPlayer('player2').find(unit => unit.type === 'villager' && unit.health > 0);
        return { town: town.id, worker: worker.id };
    })()`);
    await waitFor(guest, `getResourcesForPlayer('player2').food >= 500`);
    await evaluate(guest, `selectBuilding(findBuildingById(${before.town})); for (let i = 0; i < 2; i++) document.querySelector('.unit[data-type=villager]').click()`);
    await waitFor(guest, `document.querySelectorAll('.training-unit').length === 2`);
    const paid = await evaluate(host, `getResourcesForPlayer('player2').food`);
    await evaluate(guest, `document.querySelectorAll('.training-unit')[1].click()`);
    await waitFor(guest, `document.querySelectorAll('.training-unit').length === 1`);
    assert(await evaluate(host, `getResourcesForPlayer('player2').food`) > paid, 'a cancelled trainee is refunded');
    await evaluate(guest, `selectUnits([findUnitById(${before.worker})]); const unit = gameState.selectedUnits[0]; marchTo(unit.x + 500, unit.y)`);
    await waitFor(host, `findUnitById(${before.worker}).state === 'moving'`);
    await evaluate(guest, `Multiplayer.sendCommand({ action: 'STOP', unitIds: [${before.worker}] })`);
    await waitFor(host, `findUnitById(${before.worker}).state === 'idle'`);
    await evaluate(guest, `selectUnits([])`);
}

// A guest sends a storm from their shrine; both see the same one walk and break.
async function verifyStorm(host, guest) {
    const goal = await evaluate(host, `(() => {
        const town = getBuildingsForPlayer('player2').find(b => b.type === 'town-center'), x = town.x + town.width / 2, y = town.y + town.height / 2;
        gameState.enemyBuildings.push({ id: generateId(), type: 'shrine', player: 'player2', faction: 'player2', x: x - 900, y, width: 240, height: 220, health: 480, maxHealth: 480, trainingQueue: [] });
        Faith.purse('player2').points = 200;
        return { x, y: y - 200 };
    })()`);
    await waitFor(guest, `getBuildingsForPlayer('player2').some(Faith.isShrine) && Faith.purse('player2').points >= 120`);
    await evaluate(guest, `Faith.orderBlessing('storm'); if (Aiming.chosen() !== 'storm') throw new Error('not aiming'); Aiming.send(${goal.x}, ${goal.y})`);
    await waitFor(host, `gameState.storms.length === 1 && gameState.storms[0].owner === 'player2'`);
    await waitFor(guest, `gameState.storms.length === 1 && gameState.bolts.length > 0`);
    assert(await evaluate(guest, `Faith.purse('player2').points`) < 120, 'a storm costs the guest Faith');
    await evaluate(host, `gameState.storms.length = 0; gameState.enemyBuildings = gameState.enemyBuildings.filter(b => b.type !== 'shrine'); const hurt = getBuildingsForPlayer('player2').find(b => b.type === 'town-center'); hurt.health = hurt.maxHealth`);
    await waitFor(guest, `gameState.storms.length === 0`);
    // The same for a drought: the guest sees it dry, and where, from the host's word alone.
    await evaluate(host, `Droughts.call('player2', { x: ${goal.x}, y: ${goal.y} })`);
    await waitFor(guest, `gameState.droughts.length === 1 && Droughts.radiusOf(gameState.droughts[0]) >= 160`);
    const spots = JSON.stringify([[0, 0], [60, 60], [900, 0]]);
    const dryness = client => evaluate(client, `${spots}.map(([x, y]) => Droughts.at(${goal.x} + x, ${goal.y} + y) > 0)`);
    assert.deepEqual(await dryness(guest), await dryness(host));
    await evaluate(host, `gameState.droughts.length = 0`);
    await waitFor(guest, `gameState.droughts.length === 0`);
    // The guest bargains with the witch: both see the same house, the debt and the sleepers.
    await evaluate(host, `(() => {
        const hut = Witch.huts()[0], door = Witch.doorOf(hut), mine = getUnitsForPlayer('player2')[0], foe = getUnitsForPlayer('player')[0];
        window.__places = [mine, foe].map(({ x, y }) => ({ x, y }));
        Object.assign(mine, { x: door.x, y: door.y, state: 'idle', path: null });
        Object.assign(foe, { x: door.x + 90, y: door.y + 30, state: 'idle', path: null });
    })()`);
    await waitFor(guest, `Witch.huts().length > 0 && Witch.callers('player2').length > 0 && getUnitsForPlayer('player').length > 0`);
    await evaluate(guest, `(() => { Aiming.start('sleep'); const { x, y } = Witch.doorOf(Witch.huts()[0]); Aiming.send(x + 60, y); })()`);
    await waitFor(guest, `gameState.doom?.player2?.points === CURSES.sleep.doom && getUnitsForPlayer('player').some(Witch.isAsleep)`);
    assert.equal(await evaluate(host, `gameState.doom.player2.points`), 40);
    await evaluate(host, `[getUnitsForPlayer('player2')[0], getUnitsForPlayer('player')[0]].forEach((unit, i) => { Object.assign(unit, window.__places[i]); unit.curse = null; }); gameState.doom = {}; 0`);
    // The host's cart shows on the guest's screen, though its inventions stay secret.
    await evaluate(host, `ensureUpgradeState('player').modifiers.cart = 2; 0`);
    await evaluate(host, `(() => { const [mine, foe] = ['player2', 'player'].map(owner => getUnitsForPlayer(owner).find(unit => unit.type === 'villager')); window.__cart = { x: foe.x, y: foe.y }; foe.x = mine.x + 60; foe.y = mine.y; })()`);
    await waitFor(guest, `getUnitsForPlayer('player').some(unit => Carts.levelOf(unit) === 2)`);
    await evaluate(host, `ensureUpgradeState('player').modifiers.cart = 0; Object.assign(getUnitsForPlayer('player').find(unit => unit.type === 'villager'), window.__cart); 0`);
    // Crafts: the guest sends a worker fishing and sees the host's nets, a ploughed field and a paved way, all from the host's word.
    const water = await evaluate(host, `(() => {
        const mine = getUnitsForPlayer('player2').find(unit => unit.type === 'villager');
        window.__fisher = { id: mine.id, x: mine.x, y: mine.y };
        for (let r = 200; r < 9000; r += 90) for (let i = 0; i < 24; i++) {
            const x = mine.x + Math.cos(i * 0.262) * r, y = mine.y + Math.sin(i * 0.262) * r;
            if (Fishing.isShore(x, y) && Fishing.stands(mine, x, y, 1, []).length) return { x, y, id: mine.id };
        }
        return null;
    })()`);
    assert.ok(water, 'no water to fish in near the guest');
    await evaluate(guest, `Fishing.order([findUnitById(${water.id})], ${water.x}, ${water.y})`);
    await waitFor(host, `!!findUnitById(${water.id}).shore`);
    await evaluate(host, `(() => { const unit = findUnitById(${water.id}), { x, y } = unit.shore; Object.assign(unit, { x, y }); ensureUpgradeState('player2').modifiers.net = 1; for (let i = 0; i < 80; i++) Ways.tread(x, y, 6, 255); window.__trod = Ways.at(x, y); return 0; })()`);
    await waitFor(guest, `(() => { const unit = findUnitById(${water.id}), view = unit && Fishing.viewOf(unit); return view && view.level === 1 && Ways.at(unit.x, unit.y) > 130; })()`);
    await evaluate(host, `(() => { const unit = findUnitById(${water.id}); ensureUpgradeState('player2').modifiers.net = 0; Object.assign(unit, { x: window.__fisher.x, y: window.__fisher.y, state: 'idle', shore: null }); return 0; })()`);
    // A guest feeds a village: the bread is paid for on the host, and the guest sees the trust.
    await evaluate(host, `(() => {
        const village = Villages.all()[0], mine = getUnitsForPlayer('player2')[0], green = Villages.greenOf(village);
        window.__home = { x: mine.x, y: mine.y };
        Object.assign(mine, { x: green.x, y: green.y, state: 'idle', path: null });
        village.wish = { kind: 'bread', until: gameState.gameTime + 1e6, done: {} };
        gameState.p2Resources.food += 100;
    })()`);
    await waitFor(guest, `Villages.all()[0]?.wish?.kind === 'bread' && Villages.helpers(Villages.all()[0], 'player2').length > 0`);
    await evaluate(guest, `(() => { Villages.open(Villages.all()[0]); document.querySelector('.village-give').click(); Villages.close(); })()`);
    await waitFor(guest, `Villages.all()[0].trust.player2 === 30`);
    await evaluate(host, `Object.assign(getUnitsForPlayer('player2')[0], window.__home); 0`);
}

async function verifyDefenseTowers(host, guest) {
    const tower = await evaluate(host, `(() => {
        const town = getBuildingsForPlayer('player2').find(b => b.type === 'town-center');
        const config = GAME_CONFIG.buildings.defenseTower;
        const cx = town.x + town.width / 2, cy = town.y + town.height / 2;
        const site = Array.from({ length: 72 }, (_, i) => [cx + Math.cos(i * Math.PI / 12) * (town.width / 2 + 60 + Math.floor(i / 24) * 60), cy + Math.sin(i * Math.PI / 12) * (town.height / 2 + 60 + Math.floor(i / 24) * 60)])
            .find(([x,y]) => canPlaceBuilding('defenseTower',x,y) && canFactionSeeEntity('player2',{x,y}));
        if (!site) return null;
        const [x,y] = site;
        const guard = { id:generateId(), type:'defenseTower', player:'player2', faction:'player2',
            x:x-config.width/2, y:y-config.height/2, width:config.width, height:config.height,
            health:config.maxHealth, maxHealth:config.maxHealth };
        gameState.enemyBuildings.push(guard);
        updatePathfindingGrid();
        const point = findSpawnPointNearBuilding(guard, 'archer');
        const bow = { id:generateId(), type:'archer', player:'player2', faction:'player2',
            x:point.x, y:point.y, health:30, state:'idle' };
        gameState.enemyUnits.push(bow);
        return {id:guard.id, crewId:bow.id, x,y};
    })()`);
    assert(tower, 'a visible tower site is reachable');
    await waitFor(guest, `!!findBuildingById(${tower.id}) && !!findUnitById(${tower.crewId})`);
    await evaluate(guest, `gameState.selectedUnits=[findUnitById(${tower.crewId})];
        handleRightClick(${tower.x},${tower.y},findBuildingById(${tower.id}))`);
    await waitFor(guest, `findBuildingById(${tower.id})?.garrisonCount === 1`);
    const target = await evaluate(host, `(() => {
        const target = { id:generateId(),type:'villager',player:'player',faction:'player',
            x:${tower.x + 242}, y:${tower.y}, health:100, state:'idle' };
        gameState.units.push(target);
        return target.id;
    })()`);
    await waitFor(host, `findUnitById(${target})?.health <= 91`);
    await evaluate(guest, `selectBuilding(findBuildingById(${tower.id})); document.getElementById('btn-unload-tower').click()`);
    await waitFor(guest, `findBuildingById(${tower.id})?.garrisonCount === 0 && findUnitById(${tower.crewId})?.state !== 'garrisoned'`);
    const clearedAt = await evaluate(host, `gameState.units = gameState.units.filter(u => u.id !== ${target});
        gameState.enemyUnits = gameState.enemyUnits.filter(u => u.id !== ${tower.crewId});
        gameState.enemyBuildings = gameState.enemyBuildings.filter(b => b.id !== ${tower.id});
        updatePathfindingGrid();
        gameState.gameTime`);
    // Let both vision caches expire after the guest receives the tower removal.
    // Otherwise the next test can choose a site visible only from the removed tower.
    await waitFor(guest, `!findBuildingById(${tower.id}) && !findUnitById(${tower.crewId}) &&
        gameState.gameTime >= ${clearedAt + 250}`);
}

async function verifyAudio(host,guest,lineup) {
    for (const [client,army] of [[host,lineup.player],[guest,lineup.player2]]) {
        // A synthetic DOM .click() doesn't grant Web Audio activation.
        await client.send('Input.dispatchMouseEvent',{ type:'mousePressed',x:3,y:3,button:'left',clickCount:1 });
        await client.send('Input.dispatchMouseEvent',{ type:'mouseReleased',x:3,y:3,button:'left',clickCount:1 });
        await waitFor(client,"window.gameAudio?.state==='running'",35);
        const initialized = await evaluate(client,`(async()=>{
            const [sounds,voice] = await SFX.prepare();
            if (!sounds || !voice) return false;
            const proto = AudioBufferSourceNode.prototype;
            window.originalStart = proto.start;
            window.heard = [];
            proto.start = function(time,offset,duration) {
                // Anything else is a people's own call, from a bank of its own (the alarm, here).
                const bank = [voice, sounds].find(({ buffer }) => buffer === this.buffer);
                const cue = bank ? Object.entries(bank.cues).find(([,range])=>range[0]===offset)?.[0] : 'call';
                heard.push(cue);
                return originalStart.call(this,time,offset,duration);
            };
            const villager = getAllUnits().find(u=>u.type==='villager' && isLocalPlayerEntity(u));
            SFX.speak('select',[villager]);
            return performance.getEntriesByType('resource').some(r=>r.name.endsWith('/audio/${army}.mp3'));
        })()`);
        assert.ok(initialized,'Local voice and alert banks decoded for '+army);
        assert.deepEqual(await evaluate(client,'heard'),['worker.select.0'],army+' villager answered');
    }
    await evaluate(host,`for(let i=0;i<50;i++) SFX.underAttack({player:'player2'});
        SFX.unitTrained({player:'player2',type:'warship'});
        SFX.unitTrained({player:'player',type:'catapult'});`);
    await waitFor(guest,"heard.includes('warship')",50);
    assert.deepEqual(await evaluate(guest,'heard'),['worker.select.0','call','herald.attack.0','warship']);
    assert.deepEqual(await evaluate(host,'heard'),['worker.select.0','catapult']);
    for (const client of [host,guest]) {
        await evaluate(client,'AudioBufferSourceNode.prototype.start=originalStart; true');
    }
}

async function waitFor(client, expression, attempts = 120) {
    for (let attempt = 0; attempt < attempts; attempt++) {
        if (await evaluate(client, expression)) return;
        await delay(100);
    }
    assert.fail(`Timed out waiting for ${expression}`);
}

// The guest orders its people's lift at a cliff; the host lays out both stations and the guest sees them.
async function verifyLift(host, guest) {
    const site = await evaluate(host, `(() => {
        const people = LIFT_KINDS[getCivilizationId('player2')], workers = getUnitsForPlayer('player2').filter(unit => unit.type === 'villager'), [worker] = workers;
        getUpgradeStateForPlayer('player2').upgrades.researched.push(people.id);
        Object.assign(getResourcesForPlayer('player2'), { food: 2000, wood: 2000, stone: 2000, gold: 2000 });
        const explored = FogOfWar.getOwnerState;
        for (let reach = 300; reach < 5200; reach += 60) for (let i = 0; i < 24; i++) {
            const x = worker.x + Math.cos(i * 0.2618) * reach, y = worker.y + Math.sin(i * 0.2618) * reach, plan = Lifts.plan('player2', x, y);
            if (plan.reason || !workers.length) continue;
            const ends = [plan.low, plan.high].map(([px, py]) => findPath(worker.x, worker.y, px, py, worker, true)?.at(-1));
            if (ends.some((end, n) => !end || Math.hypot(end.x - [plan.low, plan.high][n][0], end.y - [plan.low, plan.high][n][1]) > 60)) continue;
            FogOfWar.getOwnerState = () => 2;                                  // this test is about the order, not the scouting
            window.restoreScouting = () => { FogOfWar.getOwnerState = explored; };
            return { x, y, ids: workers.map(unit => unit.id) };
        }
        return null;
    })()`);
    assert(site, 'there is a cliff for the guest to build a lift at');
    await evaluate(guest, `Multiplayer.sendCommand({ action: 'BUILD', buildingType: 'lift', x: ${site.x}, y: ${site.y}, workerIds: ${JSON.stringify(site.ids)} })`);
    await waitFor(host, `getBuildingsForPlayer('player2').filter(building => building.lift).length === 2`);
    await waitFor(guest, `getBuildingsForPlayer('player2').filter(building => building.lift).length === 2`);
    await evaluate(host, `getBuildingsForPlayer('player2').filter(building => building.lift).forEach(station => station.construction && (station.construction.timeRemaining = 0)); restoreScouting()`);
    await waitFor(guest, `getBuildingsForPlayer('player2').some(building => building.lift && Lifts.isReady(building.lift))`);
    assert.equal(await evaluate(guest, `getBuildingsForPlayer('player2').find(building => building.lift).lift.owner`), 'player2');
    await evaluate(host, `handleBuildingDestruction(getBuildingsForPlayer('player2').find(building => building.lift))`);
    await waitFor(guest, `!getBuildingsForPlayer('player2').some(building => building.lift)`);
}

async function verifyWalls(host, guest) {
    const site = await evaluate(host, `(() => {
        const workers = getUnitsForPlayer('player2').filter(unit => unit.type === 'villager');
        const worker = workers[0];
        const reasons = new Set();
        const spots = [];
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) spots.push([i, j]);
        spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
        for (const [i, j] of spots) for (const [dx, dy] of [[1,0],[0,1],[-1,0]]) {
            const start = snapWallPoint(worker.x + i * WALL_SPACING, worker.y + j * WALL_SPACING);
            const end = { x: start.x + dx * WALL_SPACING * 2 + dy * 57, y: start.y + dy * WALL_SPACING * 2 + dx * 57 };      // aslant
            const plan = wallPlacementPlan(start, end, 'player2');
            if (!plan.reason && !plan.stopped) return { start, end, ids: workers.map(unit => unit.id), cost: plan.cost,
                stock: { ...getResourcesForPlayer('player2') } };
            reasons.add(plan.reason);
        }
        return { reasons: [...reasons] };
    })()`);
    assert(site.start, 'a visible wall site is available to guest builders: ' + site.reasons);
    const placement = await evaluate(guest, `(() => {
        gameState.selectedUnits = ${JSON.stringify(site.ids)}.map(findUnitById);
        const start = ${JSON.stringify(site.start)}, end = ${JSON.stringify(site.end)};
        const canvas = document.getElementById('gameCanvas');
        centerCameraOn((start.x + end.x) / 2, (start.y + end.y) / 2);
        const rect = canvas.getBoundingClientRect();
        const point = ground => Battlefield3D.active() ? Battlefield3D.project(ground.x, ground.y)
            : { x: (ground.x - gameState.camera.x) * gameState.zoomLevel, y: (ground.y - gameState.camera.y) * gameState.zoomLevel };
        const eventAt = (event, ground) => {
            const p = point(ground);
            canvas.dispatchEvent(new MouseEvent(event, { button: 0, clientX: rect.left + p.x, clientY: rect.top + p.y }));
        };
        document.getElementById('city-wall-tile').click();
        eventAt('mousedown', start);
        eventAt('mousemove', end);
        const preview = gameState.wallPreview;
        eventAt('mousedown', end);
        return { preview, placing: gameState.placingBuilding, start: gameState.wallStart,
            notice: document.getElementById('notification').textContent, projected: [point(start), point(end)] };
    })()`);
    assert(placement?.preview?.sections.length === 2 && !placement.preview.reason && !placement.placing,
        JSON.stringify({ site, placement }));
    try {
        await waitFor(guest, `getBuildingsForPlayer('player2').filter(b => b.type === 'cityWall').length === 2`);
    } catch (error) {
        const [authority, replica] = await Promise.all([
            evaluate(host, `({ walls: getBuildingsForPlayer('player2').filter(b => b.wallFootprint),
                workers: ${JSON.stringify(site.ids)}.map(id => { const unit = findUnitById(id); return [unit?.x, unit?.y, unit?.state]; }),
                plan: wallPlacementPlan(${JSON.stringify(site.start)}, ${JSON.stringify(site.end)}, 'player2'),
                time: gameState.gameTime })`),
            evaluate(guest, `({ walls: getBuildingsForPlayer('player2').filter(b => b.wallFootprint),
                notice: document.getElementById('notification').textContent, time: gameState.gameTime })`)
        ]);
        throw new Error(JSON.stringify({ error: error.message, site, placement, authority, replica }));
    }
    const sections = await evaluate(guest, `getBuildingsForPlayer('player2').filter(b => b.type === 'cityWall').map(b => b.id)`);
    await waitForWallConstruction(host, guest, sections[0], site.ids);
    const stock = await evaluate(host, `getResourcesForPlayer('player2')`);
    assert.equal(stock.wood, site.stock.wood - site.cost.wood);
    assert.equal(stock.stone, site.stock.stone - site.cost.stone);
    await evaluate(guest, `selectBuilding(findBuildingById(${sections[0]}));
        document.querySelector('#building-unit-list .order').click()`);
    assert.equal(await evaluate(guest, `isWallRunSelected(findBuildingById(${sections[1]}))`), true);
    await waitFor(guest, `findBuildingById(${sections[0]})?.type === 'smallGate' &&
        [...document.querySelectorAll('#building-unit-list .order')].some(button => button.textContent.startsWith('Lock gate'))`);
    await evaluate(guest, `[...document.querySelectorAll('#building-unit-list .order')].find(button => button.textContent.startsWith('Lock gate')).click()`);
    await waitFor(guest, `findBuildingById(${sections[0]})?.gateLocked === true`);
    await evaluate(guest, `[...document.querySelectorAll('#building-unit-list .order')].find(button => button.textContent.startsWith('Unlock gate')).click()`);
    await waitFor(guest, `findBuildingById(${sections[0]})?.gateLocked === false`);
    await waitForWallConstruction(host, guest, sections[1], site.ids);
    assert.equal(await evaluate(host, `(() => {
        const gate = findBuildingById(${sections[0]});
        const { cx, cy } = gate.wallFootprint;
        const guest = { type: 'villager', player: 'player2' };
        const host = { type: 'villager', player: 'player' };
        return validateTerrainMovement(guest, cx, cy) && !validateTerrainMovement(host, cx, cy);
    })()`), true, 'the authoritative simulation applies guest gate permissions');
    const screenshot = await guest.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('/tmp/medieval-lan-walls.png', Buffer.from(screenshot.data, 'base64'));
    await evaluate(host, `handleBuildingDestruction(findBuildingById(${sections[0]}))`);
    await waitFor(guest, `!findBuildingById(${sections[0]}) && !!findBuildingById(${sections[1]})`);
}

async function waitForWallConstruction(host, guest, sectionId, workerIds) {
    try {
        await waitFor(guest, `findBuildingById(${sectionId})?.underConstruction === false`, 300);
    } catch (error) {
        const progress = await evaluate(host, `({ section: findBuildingById(${sectionId}), time: gameState.gameTime,
            workers: ${JSON.stringify(workerIds)}.map(id => {
                const u = findUnitById(id);
                return u && { x: u.x, y: u.y, state: u.state, spot: u.buildSpot, target: u.buildTargetId };
            }) })`);
        throw new Error(JSON.stringify({ error: error.message, progress }));
    }
}

main().catch(error => { console.error(error); process.exitCode=1; });
