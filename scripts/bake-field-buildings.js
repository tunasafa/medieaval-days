// Paint the building sheets that browsers without WebGL 2 fall back to. They show the same
// models as the battlefield, in each civilization's heraldic colour.
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

async function bake() {
    const heraldry = { kingdom: ['kingdom', '#3f73b8'], emirate: ['desert', '#2f9aa0'], 'iron-host': ['host', '#b0402f'],
        'night-court': ['gothic', '#6f4a9c'], 'warlike-clan': ['clan', '#5d8a3c'] };
    const peoples = Object.keys(heraldry), owners = ['player', 'enemy-1', 'enemy-2', 'enemy-3', 'enemy-4'];
    buildSoloCivilizations = () => Object.fromEntries(owners.map((owner, i) => [owner, peoples[i]]));
    getSelectedEnemyCount = () => 4;
    getFactionColor = owner => heraldry[peoples[owners.indexOf(owner)]]?.[1] || '#888888';
    const ready = new Promise(resolve => addEventListener('battlefield-ready', resolve, { once: true }));
    await beginGameFromMenu();
    await ready;
    const types = ['town-center', 'house', 'barracks', 'archeryRange', 'craftery', 'blacksmith', 'university', 'defenseTower', 'navy', 'stable'];
    const sheets = {};
    for (const [i, owner] of owners.entries()) {
        const [style] = heraldry[peoples[i]], atlas = document.createElement('canvas'), ctx = atlas.getContext('2d');
        atlas.width = 1152;
        atlas.height = 1728;
        // The ground-calibrated wall sections in the fourth row stay as they are.
        const previous = new Image();
        previous.src = 'assets/art/field/' + style + '-buildings.webp';
        await previous.decode();
        ctx.drawImage(previous, 0, 1152, 1152, 192, 0, 1152, 1152, 192);
        for (const [j, type] of types.entries()) {
            ctx.drawImage(Battlefield3D.portrait('building', type, owner, 192), j % 3 * 384, j === 9 ? 1344 : Math.floor(j / 3) * 384, 384, 384);
        }
        sheets[style + '-buildings'] = atlas.toDataURL('image/webp', .94).split(',')[1];
    }
    return sheets;
}

fieldBrowser(async (client, run) => {
    const port = process.env.FIELD_PORT || 9143;
    const server = spawn(process.execPath, ['server.js', '--lan'], { env: { ...process.env, PORT: port, HOST: '127.0.0.1' }, stdio: 'ignore' });
    try {
        const url = 'http://127.0.0.1:' + port + '/';
        await fetchJson(url + 'healthz');
        const loaded = new Promise(resolve => client.on('Page.loadEventFired', resolve));
        await client.send('Page.navigate', { url });
        await loaded;
        const sheets = await run('(' + bake.toString() + ')()');
        for (const [style, sheet] of Object.entries(sheets)) {
            const data = Buffer.from(sheet, 'base64');
            fs.writeFileSync('assets/art/field/' + style + '.webp', data);
            console.log(style, data.length);
        }
    } finally { server.kill(); }
}).catch(e => { console.error(e); process.exitCode = 1; });
