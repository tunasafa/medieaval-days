const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const { connect, evaluate, fetchJson, delay } = require('./perf-smoke');

const browserPath = process.env.CHROME_BIN || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const debugPort = Number(process.env.CDP_PORT || 9225);
const signalPort = Number(process.env.SOAK_SIGNAL_PORT || 9105);
const duration = Number(process.env.SOAK_SECONDS || 60);
const relayOnly = process.env.SOAK_DIRECT !== '1';
const url = process.env.PERF_URL || 'http://127.0.0.1:8000/';

async function main() {
    const server = spawn(process.execPath, ['server.js'], {
        cwd: require('node:path').join(__dirname, '..'),
        env: { ...process.env, HOST: '127.0.0.1', PORT: String(signalPort) },
        stdio: 'ignore'
    });
    const browser = spawn(browserPath, [
        '--headless=new', `--remote-debugging-port=${debugPort}`,
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows', '--no-first-run',
        `--user-data-dir=/tmp/medieval-soak-${process.pid}`, 'about:blank'
    ], { stdio: 'ignore' });
    const clients = [];
    const errors = [];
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
            await client.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
            await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `
                ${relayOnly ? 'window.RTCPeerConnection = undefined;' : ''}
                let seed = 12345;
                Math.random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
                window.networkStats = { snapshots: 0, compact: 0, direct: 0, bytes: 0, largest: 0 };
                if (window.RTCDataChannel) {
                    const directSend=RTCDataChannel.prototype.send;
                    RTCDataChannel.prototype.send=function(raw) {
                        if(JSON.parse(raw).type==='state-snapshot') window.networkStats.direct++;
                        return directSend.call(this,raw);
                    };
                }
                const send = WebSocket.prototype.send;
                WebSocket.prototype.send = function(raw) {
                    const msg = JSON.parse(raw);
                    if (msg.data?.type === 'state-snapshot') {
                        const stats = window.networkStats;
                        stats.snapshots++; stats.bytes += raw.length; stats.largest = Math.max(stats.largest, raw.length);
                        if (!msg.data.state.worldObjects) stats.compact++;
                    }
                    return send.call(this, raw);
                };
            ` });
            const loaded = new Promise(resolve => client.on('Page.loadEventFired', resolve));
            await client.send('Page.navigate', { url });
            await loaded;
        }
        const [host, guest] = clients;
        await evaluate(host, `Multiplayer.connect({signalUrl:'ws://127.0.0.1:${signalPort}', roomId:'SOAK', mode:'host'})`);
        await evaluate(guest, `Multiplayer.connect({signalUrl:'ws://127.0.0.1:${signalPort}', roomId:'SOAK', mode:'client'})`);
        assert.equal(await evaluate(host, 'beginGameFromMenu()'), true);
        for (let attempt = 0; attempt < 240; attempt++) {
            if (await evaluate(guest, 'gameState.ui.hasStarted && !!tilemap && !gameState.ui.modalOpen && gameState.gameTime > 0')) break;
            await delay(250);
        }
        await delay(1500);
        const joined = await evaluate(guest, "({ owner:getLocalPlayerId(), time:gameState.gameTime, started:gameState.ui.hasStarted, modal:gameState.ui.modalOpen })");
        const hostState = await evaluate(host, '({time:gameState.gameTime,over:gameState.gameOver,connected:Multiplayer.connected,network:window.networkStats})');
        assert(joined.owner === 'player2' && joined.time > 0, JSON.stringify({ joined, hostState, errors }));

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
                    sprites:document.querySelectorAll('#unit-overlay img').length,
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
            assert(last.sprites <= last.units, 'at most one sprite per active unit');
        }
        if (relayOnly) assert(samples.at(-1).pages[0].network.compact > 10, 'compact relay snapshots are flowing');
        else assert(samples.at(-1).pages[0].network.direct > 10, 'direct WebRTC snapshots are flowing');

        // A guest that temporarily stops applying snapshots must not accumulate work.
        await evaluate(guest, 'cancelAnimationFrame(__gameFrameId); __gameFrameId=null');
        const stalledBefore = await evaluate(host, 'window.networkStats.snapshots');
        await delay(3500);
        const stalledAfter = await evaluate(host, 'window.networkStats.snapshots');
        if (relayOnly) assert(stalledAfter - stalledBefore <= 6, 'host throttles an unresponsive guest');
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
        assert.deepEqual(errors, [], 'no browser exceptions');
        console.log(JSON.stringify({ passed:true, relayOnly, duration, setup, lag, errors }));
    } finally {
        for (const client of clients) client.close();
        if (control) control.close();
        const exits = [browser, server].map(child => child.exitCode == null ? once(child, 'exit') : Promise.resolve());
        browser.kill('SIGTERM');
        server.kill('SIGTERM');
        await Promise.all(exits);
    }
}

main().catch(error => { console.error(error); process.exitCode=1; });
