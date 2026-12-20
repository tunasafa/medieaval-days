// Carves the interface art into assets/ui (see ui-relief.js and ui-pieces.js).
//   node scripts/bake-ui.js [piece ...]
const fs = require('fs'), http = require('http'), path = require('path');
const fieldBrowser = require('./field-browser.js');

const only = process.argv.slice(2), folder = path.join(__dirname, '../assets/ui');
const page = `<style>@font-face { font-family: Almendra; font-weight: 700; src: url(/almendra.woff2); }</style>
    <script src="/ui-relief.js"></script><script src="/ui-pieces.js"></script>`;
const server = http.createServer((request, response) => {
    const script = ['/ui-relief.js', '/ui-pieces.js'].find(name => name === request.url);
    if (request.url === '/almendra.woff2') return response.end(fs.readFileSync(path.join(__dirname, '../assets/fonts/almendra.woff2')));
    response.setHeader('content-type', script ? 'text/javascript' : 'text/html');
    response.end(script ? fs.readFileSync(path.join(__dirname, script)) : page);
}).listen(0, '127.0.0.1', async () => {
    try {
        fs.mkdirSync(folder, { recursive: true });
        await fieldBrowser(async (client, run) => {
            await client.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
            await new Promise(resolve => setTimeout(resolve, 1500));
            await run(`document.fonts.load('700 72px Almendra').then(() => true)`);
            for (const name of (await run('Object.keys(PIECES)')).filter(name => !only.length || only.includes(name))) {
                const image = Buffer.from((await run(`PIECES[${JSON.stringify(name)}]()`)).split(',')[1], 'base64');
                fs.writeFileSync(path.join(folder, name + '.webp'), image);
                console.log(name, Math.round(image.length / 1024) + ' KB');
            }
        });
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
    server.close();
});
