// Portraits for the kingdom cards of the New game screen: the best-known face of each
// people in front of their own palace, photographed from the battlefield's models.
//   node scripts/bake-heroes.js
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

async function bake() {
    const ready = new Promise(resolve => addEventListener('battlefield-ready', resolve, { once: true }));
    await beginGameFromMenu();
    await ready;
    await new Promise(resolve => setTimeout(resolve, 6000));          // the surfaces arrive after the shapes
    // zoom and middle frame head and shoulders; sky runs from top to horizon; glow lights the rim
    const heroes = {
        kingdom: { type: 'cavalry', colour: 0x3f78e8, zoom: 2.3, middle: 0.74, x: -4, sky: ['#3d6ea6', '#e9dcb8'], glow: '#fff0c4' },
        emirate: { type: 'cavalry', colour: 0xe58a2e, zoom: 2.75, middle: 0.79, x: 0, sky: ['#c8743a', '#ffe0a0'], glow: '#ffe2a6' },
        'iron-host': { type: 'elite', colour: 0xc8321f, zoom: 2.5, middle: 0.8, x: -8, sky: ['#5c6f86', '#f2cdb8'], glow: '#ffe6d2' },
        'night-court': { type: 'elite', colour: 0x7d45d8, zoom: 2.9, middle: 0.74, x: 0, sky: ['#140f2b', '#6c4f9c'], glow: '#b9a4ff' },
        'warlike-clan': { type: 'cavalry', colour: 0x3f9a4a, zoom: 1.95, middle: 0.66, x: 6, sky: ['#46606a', '#d9b27c'], glow: '#ffe0b0' }
    };
    const W = 480, H = 540, pictures = {};
    const layer = draw => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); draw(c.getContext('2d')); return c; };
    for (const [people, { type, colour, zoom, middle, x, sky, glow }] of Object.entries(heroes)) {
        const person = (await Battlefield3D.still(type, { people, colour, zoom, middle, turn: 0.42, lift: 0.06, size: 620 })).canvas;
        const palace = (await Battlefield3D.still('town-center', { people, colour, turn: -0.35, lift: 0.2, size: 620, zoom: 1.5, middle: 0.5 })).canvas;
        const figure = layer(c => { c.imageSmoothingQuality = 'high'; c.drawImage(person, (W - H * 1.04) / 2 + x, -H * 0.02, H * 1.04, H * 1.04); });
        const tint = (shape, fill) => layer(c => { c.drawImage(shape, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = fill; c.fillRect(0, 0, W, H); });
        const picture = layer(c => {
            const air = c.createLinearGradient(0, 0, 0, H * 0.8); air.addColorStop(0, sky[0]); air.addColorStop(1, sky[1]);
            c.fillStyle = air; c.fillRect(0, 0, W, H);
            const sun = c.createRadialGradient(W * 0.72, H * 0.26, 0, W * 0.72, H * 0.26, H * 0.7); sun.addColorStop(0, glow); sun.addColorStop(1, 'transparent');
            c.globalAlpha = 0.75; c.fillStyle = sun; c.fillRect(0, 0, W, H);
            c.globalAlpha = 1; c.filter = 'blur(1.6px) saturate(0.9)'; c.drawImage(palace, -W * 0.36, -H * 0.06, W * 1.72, W * 1.72);
            c.filter = 'none'; c.globalAlpha = 1;
            const haze = c.createLinearGradient(0, H * 0.1, 0, H); haze.addColorStop(0, 'transparent'); haze.addColorStop(0.55, sky[1] + '38'); haze.addColorStop(1, '#140d08');
            c.fillStyle = haze; c.fillRect(0, 0, W, H);
            // A dark halo parts the person from the walls, then a thin light along the sunny side
            c.filter = 'blur(16px)'; c.globalAlpha = 0.6; c.drawImage(tint(figure, '#0d0805'), 0, 6);
            c.filter = 'blur(1px)'; c.globalAlpha = 0.95; c.drawImage(tint(figure, glow), 2.5, -2.5);
            c.globalAlpha = 1; c.filter = 'contrast(1.12) saturate(1.15) brightness(1.06)'; c.drawImage(figure, 0, 0); c.filter = 'none';
            const foot = c.createLinearGradient(0, H * 0.62, 0, H); foot.addColorStop(0, 'transparent'); foot.addColorStop(1, 'rgba(16,10,6,0.82)'); c.fillStyle = foot; c.fillRect(0, 0, W, H);
            const rim = c.createRadialGradient(W / 2, H * 0.45, H * 0.35, W / 2, H * 0.5, H * 0.75); rim.addColorStop(0, 'transparent'); rim.addColorStop(1, 'rgba(12,7,4,0.6)'); c.fillStyle = rim; c.fillRect(0, 0, W, H);
        });
        pictures[people] = picture.toDataURL('image/webp', 0.9).split(',')[1];
    }
    return pictures;
}

fieldBrowser(async (client, run) => {
    const port = process.env.FIELD_PORT || 9145;
    const server = spawn(process.execPath, ['server.js', '--lan'], { env: { ...process.env, PORT: port, HOST: '127.0.0.1' }, stdio: 'ignore' });
    try {
        const url = 'http://127.0.0.1:' + port + '/';
        for (let tries = 0; ; tries++) try { await fetchJson(url + 'healthz'); break; } catch (error) { if (tries > 40) throw error; await new Promise(resolve => setTimeout(resolve, 250)); }
        const loaded = new Promise(resolve => client.on('Page.loadEventFired', resolve));
        await client.send('Page.navigate', { url });
        await loaded;
        for (const [people, picture] of Object.entries(await run('(' + bake.toString() + ')()'))) fs.writeFileSync(`assets/ui/civ-${people}.webp`, Buffer.from(picture, 'base64'));
    } finally { server.kill(); }
}).catch(error => { console.error(error); process.exitCode = 1; });
