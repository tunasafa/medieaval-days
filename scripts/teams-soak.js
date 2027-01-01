// Two friends against computer kingdoms, in two real browsers over the LAN server: the lobby, sides,
// shared sight, goods for a friend, computer workers, the goal and the ending on both screens.
// Or, with host-quits or guest-quits: what the other one sees when a player chooses Quit game.
//   node scripts/teams-soak.js [friends|versus|none] [hill|palaces|host-quits|guest-quits]
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { connect, evaluate, fetchJson, delay } = require('./perf-smoke');

const [alliance = 'friends', goal = 'hill'] = process.argv.slice(2);
const quits = goal.endsWith('-quits');
const browserPath = process.env.CHROME_BIN || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const debugPort = Number(process.env.CDP_PORT || 9226), serverPort = Number(process.env.SOAK_SIGNAL_PORT || 9106);
const profile = `/tmp/medieval-teams-${process.pid}`;

async function waitFor(page, expression, tries = 200) {
    for (let i = 0; i < tries; i++) {
        if (await evaluate(page, expression)) return;
        await delay(150);
    }
    throw new Error(`Timed out: ${expression}`);
}

async function main() {
    const server = spawn(process.execPath, ['server.js', '--lan'], { cwd: path.join(__dirname, '..'), stdio: 'ignore',
        env: { ...process.env, HOST: '127.0.0.1', PORT: String(serverPort) } });
    const browser = spawn(browserPath, ['--headless=new', '--mute-audio', `--remote-debugging-port=${debugPort}`, '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--no-first-run', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
    const pages = [], errors = [];
    let control;
    try {
        await fetchJson(`http://127.0.0.1:${serverPort}/healthz`);
        control = await connect((await fetchJson(`http://127.0.0.1:${debugPort}/json/version`)).webSocketDebuggerUrl);
        for (const query of ['', '?room=TEAM']) {
            const { targetId } = await control.send('Target.createTarget', { url: 'about:blank', newWindow: true });
            const page = await connect((await fetchJson(`http://127.0.0.1:${debugPort}/json/list`)).find(tab => tab.id === targetId).webSocketDebuggerUrl);
            pages.push(page);
            await page.send('Page.enable');
            await page.send('Runtime.enable');
            page.on('Runtime.exceptionThrown', ({ exceptionDetails: e }) => errors.push(e.exception?.description || e.text));
            page.on('Runtime.consoleAPICalled', e => { if (e.type === 'error') errors.push(e.args.map(arg => arg.description || arg.value).join(' ')); });
            await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
            const loaded = new Promise(resolve => page.on('Page.loadEventFired', resolve));
            await page.send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/${query}` });
            await loaded;
        }
        const [host, guest] = pages;

        await evaluate(host, `(() => {
            const set = (id, value) => { const list = document.getElementById(id); list.value = value; list.dispatchEvent(new Event('change')); };
            document.getElementById('btn-menu-lan').click();
            document.getElementById('mp-room-input').value = 'TEAM';
            for (const [id, value] of Object.entries({ 'lan-civilization': 'night-court', 'mp-enemy-count': '2', 'mp-difficulty': 'hard', 'mp-goal': '${quits ? 'palaces' : goal}', 'mp-length': 'short', 'mp-map': 'river-valley' })) set(id, value);
            document.getElementById('btn-mp-host').click();
        })()`);
        await waitFor(host, '!!Multiplayer.lanLobby');
        // The host may still change who plays while nobody has joined.
        await evaluate(host, `for (const [id, value] of [['mp-enemy-count', '3'], ['mp-alliance', '${alliance}']]) { const list = document.getElementById(id); list.value = value; list.dispatchEvent(new Event('change')); }`);
        await waitFor(host, `Multiplayer.lanLobby.computers === 2 && Multiplayer.lanLobby.alliance === '${alliance}'`);
        await evaluate(guest, `document.getElementById('lan-civilization').value = 'random'; document.getElementById('btn-mp-join').click()`);
        await waitFor(host, 'Multiplayer.canStartLanMatch()');
        await waitFor(guest, alliance === 'none' ? 'Multiplayer.connected && !!Multiplayer.lanLobby' : `document.getElementById('lan-lineup').textContent.includes('against 2 computer kingdoms')`);
        await evaluate(host, `document.getElementById('btn-mp-start-game').click()`);
        await waitFor(guest, 'gameState.ui.hasStarted && getAllBuildings().length > 0 && !!gameState.goal');
        await waitFor(host, 'gameState.gameTime > 2500');

        if (quits) {
            const [leaver, other] = goal === 'host-quits' ? [host, guest] : [guest, host];
            await evaluate(leaver, "document.getElementById('btn-main-menu').click()");
            const menu = await evaluate(leaver, "[...document.querySelectorAll('.menu-actions button')].filter(button => button.offsetParent).map(button => button.textContent.trim())");
            assert.deepEqual(menu, ['Resume', 'LAN multiplayer', 'Settings', 'Quit game']);
            await evaluate(leaver, "document.getElementById('btn-menu-quit').click(); document.getElementById('leave-go').click()");
            await waitFor(leaver, "document.readyState === 'complete' && typeof gameState !== 'undefined' && !gameState.ui.hasStarted && isMainMenuOpen() && !document.querySelector('.modal-overlay.open')");
            const told = () => evaluate(other, "({ over: gameState.gameOver, title: gameState.gameOver ? document.getElementById('gameOverText').textContent : '', note: document.getElementById(gameState.gameOver ? 'gameOverSubtext' : 'notification').textContent, time: gameState.gameTime })");
            await delay(700);
            const first = await told();
            await delay(1500);
            const then = await told();
            if (goal === 'host-quits') assert.deepEqual([then.over, then.title], [true, alliance === 'none' ? 'Victory!' : 'Match over']);
            else {
                assert.equal(then.over, false, 'the computers are still to be beaten');
                assert.ok(then.time > first.time, 'the match runs on');
                assert.match(then.note, alliance === 'none' ? /has surrendered/ : /fight on alone/);
                await evaluate(other, "getAllBuildings().filter(building => building.type === 'town-center' && isComputerFaction(building)).forEach(building => { building.health = 0; handleBuildingDestruction(building); })");
                await waitFor(other, 'gameState.gameOver');
                assert.equal((await told()).title, 'Victory!');
            }
            assert.deepEqual(errors, [], 'no browser errors');
            return console.log(JSON.stringify({ passed: true, alliance, goal, note: then.note }));
        }

        const view = `({ sides: gameState.sides, people: gameState.civilizations, goal: gameState.goal.kind, hostile: areHostile('player', 'player2'), rivals: areHostile('enemy-2', 'enemy-3'),
            sees: getAllUnits().some(unit => unit.player === getRemoteHumanPlayerId() && canPlayerSeeEntity(unit)), gifts: !document.querySelector('.match-gifts').hidden })`;
        const seen = [await evaluate(host, view), await evaluate(guest, view)];
        assert.deepEqual(seen[0], seen[1], 'both friends are told the same');
        assert.equal(new Set(Object.values(seen[0].people)).size, 4, 'four different peoples');
        assert.deepEqual([seen[0].goal, seen[0].hostile, seen[0].rivals, seen[0].sees, seen[0].gifts], [goal, false, alliance !== 'versus', true, true]);

        const [wood, food] = [await evaluate(host, "getResourcesForPlayer('player').wood"), await evaluate(guest, "getResourcesForPlayer('player2').food")];
        await evaluate(guest, "document.querySelector('[data-send=wood]').click()");
        await waitFor(host, `getResourcesForPlayer('player').wood >= ${wood + 100}`);
        await evaluate(host, "document.querySelector('[data-send=food]').click()");
        await waitFor(guest, `getResourcesForPlayer('player2').food >= ${food + 100}`);

        const soldier = await evaluate(guest, `(() => {
            const mine = getAllUnits().find(unit => unit.player === 'player2'), friend = getAllUnits().find(unit => unit.player === 'player');
            Multiplayer.sendCommand({ action: 'ATTACK', unitIds: [mine.id], targetId: friend.id });
            return mine.id;
        })()`);
        await delay(500);
        assert.notEqual(await evaluate(host, `findUnitById(${soldier}).state`), 'attacking', 'nobody can attack a friend');
        assert.deepEqual(await evaluate(host, "['enemy-2', 'enemy-3'].map(id => Wits.workersOf(id).length >= 3)"), [true, true], 'the computers have workers');

        // My palace falls, and the match goes on for as long as my friend stands.
        const raze = who => evaluate(host, `getAllBuildings().filter(building => building.type === 'town-center' && (${who})(building)).forEach(building => { building.health = 0; handleBuildingDestruction(building); })`);
        await raze("building => building.player === 'player'");
        await delay(1200);
        for (const page of pages) assert.ok(!await evaluate(page, 'gameState.gameOver'), 'one friend can carry on alone');
        if (goal === 'hill') {
            await evaluate(host, `(() => { const { x, y } = gameState.goal.site; for (let i = 0; i < 6; i++) { const player = i % 2 ? 'player2' : 'player';
                getUnitContainerForPlayer(player).push({ id: generateId(), type: 'warrior', player, faction: player, x: x - 90 + i * 36, y: y + 110, prevX: x, prevY: y, health: 60, state: 'idle', target: null, anim: { action: 'idle', direction: 'south', frame: 0, elapsed: 0 } }); } })()`);
            await waitFor(guest, "gameState.goal.holder === 'friends' && gameState.goal.held.friends >= 1000");
            await evaluate(host, 'gameState.goal.held.friends = gameState.goal.need - 1500');
        } else await raze('isComputerFaction');
        for (const page of pages) {
            await waitFor(page, 'gameState.gameOver');
            assert.equal(await evaluate(page, "document.getElementById('gameOverText').textContent"), 'Victory!', 'both friends win');
            assert.deepEqual(await evaluate(page, 'gameState.outcome'), { winner: 'friends', reason: goal });
        }
        assert.deepEqual(errors, [], 'no browser errors');
        console.log(JSON.stringify({ passed: true, alliance, goal }));
    } finally {
        for (const page of pages) page.close();
        control?.close();
        const exits = [browser, server].map(child => child.exitCode == null ? once(child, 'exit') : null);
        browser.kill();
        server.kill();
        await Promise.all(exits);
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
