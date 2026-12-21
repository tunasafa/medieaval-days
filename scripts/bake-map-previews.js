// Draws the map picker's pictures into assets/ui/maps, so that the New game box opens at once
// instead of shaping every map first. Run it again after changing how a map is made.
//   node scripts/bake-map-previews.js [map ...]
const fs = require('fs'), http = require('http'), path = require('path');
const fieldBrowser = require('./field-browser.js');

// Twice the size the picker shows, for sharp screens.
const MAP_PREVIEW = { width: 384, height: 294 };
const root = path.join(__dirname, '..'), folder = path.join(root, 'assets/ui/maps'), only = process.argv.slice(2);
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((request, response) => {
    const file = path.join(root, decodeURIComponent(request.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(root)) return response.writeHead(404).end();
    fs.readFile(file, (error, data) => {
        response.writeHead(error ? 404 : 200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
        response.end(data);
    });
}).listen(0, '127.0.0.1', async () => {
    try {
        fs.mkdirSync(folder, { recursive: true });
        await fieldBrowser(async (client, run) => {
            await client.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
            await new Promise(resolve => setTimeout(resolve, 2500));
            for (const map of (await run('Object.keys(GAME_CONFIG.maps)')).filter(name => !only.length || only.includes(name))) {
                // Three towns, as in a usual match.
                const picture = await run(`Terrain.preview(${JSON.stringify(map)}, 3, ${MAP_PREVIEW.width}, ${MAP_PREVIEW.height}).toDataURL('image/webp', 0.86)`);
                const image = Buffer.from(picture.split(',')[1], 'base64');
                fs.writeFileSync(path.join(folder, map + '.webp'), image);
                console.log(map, Math.round(image.length / 1024) + ' KB');
            }
        });
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
    server.close();
});
