const fs = require('node:fs/promises');
const { networkInterfaces } = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createReadStream } = require('node:fs');

const directories = new Set(['assets', 'css', 'js', 'vendor']);
const types = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2',
    '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream'
};

function addresses(host) {
    if (host !== '0.0.0.0') return [host];
    return [...new Set(Object.values(networkInterfaces()).flat().filter(address =>
        address.family === 'IPv4' && !address.internal).map(address => address.address))];
}

async function serveLanGame(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD' }).end();
        return;
    }
    try {
        const requestPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const index = requestPath === '/' || requestPath === '/index.html';
        const parts = requestPath.split('/').slice(1);
        const type = index ? types['.html'] : types[path.extname(requestPath).toLowerCase()];
        if (!type || (!index && (!directories.has(parts[0]) ||
            parts.some(part => !part || part.startsWith('.') || part.includes('\\'))))) {
            res.writeHead(404).end();
            return;
        }
        const root = await fs.realpath(__dirname);
        const filename = await fs.realpath(path.join(root, ...(index ? ['index.html'] : parts)));
        const allowed = index ? path.join(root, 'index.html') : path.join(root, parts[0]) + path.sep;
        if ((index ? filename !== allowed : !filename.startsWith(allowed)) || !(await fs.stat(filename)).isFile()) {
            res.writeHead(404).end();
            return;
        }
        const headers = { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
        if (index) {
            const html = (await fs.readFile(filename, 'utf8'))
                .replace('<!-- LAN mode -->', '<meta name="medieval-days-mode" content="lan">')
                .replace(/<!-- Online fonts -->[\s\S]*?<!-- End online fonts -->/, '');
            res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : html);
            return;
        }
        res.writeHead(200, headers);
        if (req.method === 'HEAD') res.end();
        else await pipeline(createReadStream(filename), res);
    } catch (error) {
        if (!res.headersSent) res.writeHead(error instanceof URIError ? 400 : 404).end();
        else res.destroy();
    }
}

module.exports = { addresses, serveLanGame };
