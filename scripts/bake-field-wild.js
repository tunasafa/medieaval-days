// Paint the game animals, carcasses and dry-country plants for browsers without WebGL 2, from
// the same models as the battlefield. Prints the table that js/kingdom-art.js keeps as `wild`.
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

async function bake() {
    const ready = new Promise(resolve => addEventListener('battlefield-ready', resolve, { once: true }));
    await beginGameFromMenu();
    await ready;
    const poses = [['idle', 0.1], ['graze', 0.5], ['walk', 0.1], ['walk', 0.6], ['run', 0.3], ['die', 1], ['cut', 0.5], ['cut', 1]];
    const plants = ['cactus', 'pear', 'barrel', 'juniper', 'juniper2', 'joshua', 'mesquite', 'cottonwood'];
    const species = Object.keys(GAME_CONFIG.wildlife), size = 128, sheet = document.createElement('canvas'), ctx = sheet.getContext('2d'), table = {};
    sheet.width = poses.length * size;
    sheet.height = (species.length + 1) * size;
    ctx.imageSmoothingQuality = 'high';
    const paint = (shot, column, row) => ctx.drawImage(shot.canvas, column * size, row * size, size, size);
    for (const [row, type] of species.entries()) for (const [column, [clip, at]] of poses.entries()) {
        const shot = await Battlefield3D.still(type, { row: clip, at });
        paint(shot, column, row);
        table[type] = [Math.round(shot.span), Number(shot.foot.toFixed(3))];
    }
    for (const [column, name] of plants.entries()) {
        const shot = await Battlefield3D.still(name, { climate: 'canyon', turn: 0 });
        paint(shot, column, species.length);
        table[name] = [Number(shot.span.toFixed(1)), Number(shot.foot.toFixed(3))];
    }
    return { sheet: sheet.toDataURL('image/webp', 0.92).split(',')[1], table };
}

fieldBrowser(async (client, run) => {
    const port = process.env.FIELD_PORT || 9144;
    const server = spawn(process.execPath, ['server.js', '--lan'], { env: { ...process.env, PORT: port, HOST: '127.0.0.1' }, stdio: 'ignore' });
    try {
        const url = 'http://127.0.0.1:' + port + '/';
        for (let tries = 0; ; tries++) try { await fetchJson(url + 'healthz'); break; } catch (error) { if (tries > 40) throw error; await new Promise(resolve => setTimeout(resolve, 250)); }
        const loaded = new Promise(resolve => client.on('Page.loadEventFired', resolve));
        await client.send('Page.navigate', { url });
        await loaded;
        const { sheet, table } = await run('(' + bake.toString() + ')()');
        fs.writeFileSync('assets/art/field/wild.webp', Buffer.from(sheet, 'base64'));
        console.log(JSON.stringify(table));
    } finally { server.kill(); }
}).catch(error => { console.error(error); process.exitCode = 1; });
