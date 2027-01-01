/**
 * Medieval Days WebRTC signaling server.
 *
 * Usage:
 *   npm install
 *   npm run server
 *
 * The server does not run game logic.
 * It places players in rooms, forwards WebRTC offer/answer/ICE messages, and
 * relays gameplay packets as a fallback when direct browser-to-browser traffic
 * cannot be established over the public internet.
 */

const http = require('http');
// The one library the server needs travels with the game (ws 8, MIT), so the LAN launchers need no
// npm step. The copy in node_modules is only for the test scripts.
const { WebSocketServer, WebSocket } = require('./server-vendor/ws');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 9000);
const lanMode = !!process.argv?.includes('--lan');
const lanFiles = lanMode ? require('./lan-files') : null;
const lanRules = lanMode ? require('./js/lan-rules') : null;
const lanAddresses = lanMode ? lanFiles.addresses(HOST) : [];
const lanOrigins = lanMode ? new Set(['localhost', '127.0.0.1', ...lanAddresses].map(address =>
    new URL(`http://${address}:${PORT}`).origin)) : null;

const clients = new Map(); // ws -> { id, roomId, role }
const rooms = new Map();   // roomId -> { host, clients: Map<number, WebSocket> }
let nextPlayerId = 1;

const server = http.createServer((req, res) => {
    const path = String(req.url || '/').split('?')[0];

    if (path === '/healthz') {
        // Any page may ask whether a server runs here: the copy of the game on the web looks
        // for one on this computer. Nothing else is shared, and nothing is accepted.
        const open = { 'access-control-allow-origin': '*', 'access-control-allow-private-network': 'true', 'cache-control': 'no-store' };
        if (req.method === 'OPTIONS') {
            res.writeHead(204, { ...open, 'access-control-allow-methods': 'GET', 'access-control-max-age': '600' }).end();
            return;
        }
        res.writeHead(200, { ...open, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
            ok: true,
            service: 'medieval-days-signaling',
            rooms: rooms.size,
            clients: clients.size,
            ...(lanMode ? { lan: true, protocolVersion: lanRules.protocolVersion } : {})
        }));
        return;
    }

    if (lanMode) return lanFiles.serveLanGame(req, res);

    if (path === '/') {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Medieval Days multiplayer server is online.\n');
        return;
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found\n');
});

const MAX_BUFFERED_BYTES = 256 * 1024;
const MAX_RELIABLE_BUFFERED_BYTES = 2 * 1024 * 1024;
const LAN_GUEST_MESSAGE_LIMIT = 16384;
const LAN_GUEST_RATE = 40;
const lanHostMessages = new Set(['host-quit', 'state-snapshot', 'game-start', 'room-full', 'wall-order-rejected']);
const lanGuestMessages = new Set(['command', 'snapshot-ack', 'start-ack']);
const wss = new WebSocketServer({
    server, maxPayload: 2 * 1024 * 1024, perMessageDeflate: false,
    ...(lanMode ? {
        path: '/lan',
        verifyClient: ({ origin, req }) => lanOrigins.has(origin) && origin === `http://${req.headers.host}`
    } : {})
});

function logServerError(err) {
    process.exitCode = 1;
    if (err.code === 'EADDRINUSE' && lanMode && process.argv.includes('--open')) {
        reopenRunningServer();
        return;
    }
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Stop the other server or set PORT before running npm run ${lanMode ? 'lan' : 'server'}.`);
    } else {
        console.error('Signaling server error:', err.message);
    }
}

function sanitizeRoomId(value) {
    return String(value || 'DEFAULT').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'DEFAULT';
}

function send(ws, message) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (message.type === 'relay' && message.data?.type === 'state-snapshot' &&
        ws.bufferedAmount > MAX_BUFFERED_BYTES) return;
    if (ws.bufferedAmount > MAX_RELIABLE_BUFFERED_BYTES) {
        ws.terminate();
        return;
    }
    ws.send(JSON.stringify(message));
}

function getRoom(roomId) {
    if (!rooms.has(roomId)) rooms.set(roomId, { host: null, clients: new Map() });
    return rooms.get(roomId);
}

function getPeerById(room, id) {
    if (room.host && clients.get(room.host)?.id === id) return room.host;
    return room.clients.get(id) || null;
}

function removeEmptyRoom(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    if (!room.host && room.clients.size === 0) rooms.delete(roomId);
}

function leaveCurrentRoom(ws) {
    const info = clients.get(ws);
    if (!info || !info.roomId) return;

    const room = rooms.get(info.roomId);
    if (!room) {
        info.roomId = null;
        info.role = null;
        return;
    }

    if (room.host === ws) {
        room.host = null;
        for (const client of room.clients.values()) {
            send(client, { type: 'host-disconnected', roomId: info.roomId });
            const clientInfo = clients.get(client);
            if (clientInfo) {
                clientInfo.roomId = null;
                clientInfo.role = null;
            }
        }
        room.clients.clear();
    } else {
        room.clients.delete(info.id);
        if (room.host) send(room.host, { type: 'player-left', playerId: info.id, roomId: info.roomId });
        if (lanMode) {
            if (!room.started) room.lineup = null;
            sendLanLobby(room);
        }
    }

    removeEmptyRoom(info.roomId);
    info.roomId = null;
    info.role = null;
}

// Wait for both preferences so a random host never takes the guest's explicit pick.
function chooseLanLineup(host, guest) {
    const draw = excluded => {
        const available = Object.keys(lanRules.civilizations).filter(id => id !== excluded);
        return available[Math.floor(Math.random() * available.length)];
    };
    const player = host === lanRules.randomChoice ? draw(guest) : host;
    const player2 = guest === lanRules.randomChoice ? draw(player) : guest;
    return { player, player2 };
}

function joinRoom(ws, message) {
    const info = clients.get(ws);
    const roomId = sanitizeRoomId(message.roomId);
    const requestedMode = message.mode || 'auto';
    if (lanMode && (message.protocolVersion !== lanRules.protocolVersion ||
        (message.civilization !== lanRules.randomChoice && !lanRules.isCivilization(message.civilization)) ||
        !['host', 'client'].includes(requestedMode))) {
        send(ws, { type: 'error', message: 'LAN setup mismatch. Reload the game from the host address and choose a civilization.' });
        return;
    }

    leaveCurrentRoom(ws);
    const room = getRoom(roomId);

    if (requestedMode === 'host' || (requestedMode === 'auto' && !room.host)) {
        if (room.host && room.host.readyState === WebSocket.OPEN) {
            send(ws, { type: 'error', message: `Room ${roomId} already has a host.` });
            return;
        }
        room.host = ws;
        info.roomId = roomId;
        info.role = 'host';
        if (lanMode) {
            room.hostChoice = message.civilization;
            room.lineup = null;
            room.preset = message.preset === 'sandbox' ? 'sandbox' : 'standard';
            room.rules = lanRules.matchRules(message);
            room.started = false;
        }
        send(ws, { type: 'role-assigned', role: 'host', playerId: info.id, roomId });
        if (lanMode) sendLanLobby(room);
        console.log(`[room ${roomId}] Player ${info.id} joined as host`);
        return;
    }

    if (!room.host || room.host.readyState !== WebSocket.OPEN) {
        send(ws, { type: 'error', message: `Room ${roomId} has no host yet.` });
        removeEmptyRoom(roomId);
        return;
    }

    if (room.clients.size >= 1) {
        send(ws, { type: 'error', message: `Room ${roomId} is full.` });
        return;
    }
    if (lanMode && room.started) {
        send(ws, { type: 'error', message: 'This LAN match has started. Ask the host to open a new room.' });
        return;
    }
    if (lanMode) {
        const lineup = chooseLanLineup(room.hostChoice, message.civilization);
        if (!lanRules.isValidLineup(lineup)) {
            const name = lanRules.civilizations[room.hostChoice].name;
            send(ws, { type: 'error', message: `${name} is already taken. Choose another civilization or Random.` });
            return;
        }
        room.lineup = lineup;
    }
    room.clients.set(info.id, ws);
    info.roomId = roomId;
    info.role = 'client';
    send(ws, {
        type: 'role-assigned',
        role: 'client',
        playerId: info.id,
        roomId,
        hostId: clients.get(room.host)?.id
    });
    send(room.host, { type: 'player-joined', playerId: info.id, roomId });
    if (lanMode) sendLanLobby(room);
    console.log(`[room ${roomId}] Player ${info.id} joined as client`);
}

function sendLanLobby(room) {
    if (!room.host) return;
    const guest = room.clients.values().next().value;
    const message = {
        type: 'lan-lobby', preset: room.preset, ...room.rules, started: room.started,
        civilizations: guest ? room.lineup : { player: room.lineup?.player ?? room.hostChoice, player2: null }
    };
    send(room.host, { ...message, addresses: lanAddresses });
    if (guest) send(guest, message);
}

// A host waiting alone may still change their civilization and the rules; once a guest is in,
// the lineup they joined is the one that plays.
function changeLanSetup(ws, message) {
    const info = clients.get(ws), room = rooms.get(info?.roomId);
    if (!room || room.host !== ws || room.started || room.clients.size) return;
    if (message.civilization !== lanRules.randomChoice && !lanRules.isCivilization(message.civilization)) return;
    room.hostChoice = message.civilization;
    room.preset = message.preset === 'sandbox' ? 'sandbox' : 'standard';
    room.rules = lanRules.matchRules(message);
    sendLanLobby(room);
}

function startLanMatch(ws) {
    const room = rooms.get(clients.get(ws)?.roomId);
    const guest = room?.clients.values().next().value;
    if (room?.host !== ws || room.started || guest?.readyState !== WebSocket.OPEN ||
        !lanRules.isValidLineup(room.lineup)) {
        send(ws, { type: 'error', message: 'Both players must be ready to start the LAN match.' });
        return;
    }
    room.started = true;
    sendLanLobby(room);
}

function relaySignal(ws, message) {
    const info = clients.get(ws);
    if (!info || !info.roomId) return;
    const room = rooms.get(info.roomId);
    if (!room) return;

    const target = getPeerById(room, message.targetId);
    if (!target) {
        send(ws, { type: 'error', message: 'WebRTC peer is no longer available.' });
        return;
    }

    send(target, {
        type: 'signal',
        roomId: info.roomId,
        fromId: info.id,
        data: message.data
    });
}

function relayRoomMessage(ws, message) {
    const info = clients.get(ws);
    if (!info || !info.roomId) return;
    const room = rooms.get(info.roomId);
    if (!room) return;
    if (lanMode && !room.started) return;

    if (!message.data || typeof message.data !== 'object') {
        send(ws, { type: 'error', message: 'Bad relay message.' });
        return;
    }
    if (lanMode) {
        if (info.role === 'host' && !lanHostMessages.has(message.data.type)) return;
        if (info.role === 'client' && !lanGuestMessages.has(message.data.type)) return;
    }

    const relay = {
        type: 'relay',
        roomId: info.roomId,
        fromId: info.id,
        data: message.data
    };

    if (info.role === 'host') {
        if (message.targetId != null) {
            const target = room.clients.get(Number(message.targetId));
            if (target) {
                send(target, relay);
            } else {
                send(ws, { type: 'error', message: 'Relay target is no longer available.' });
            }
            return;
        }

        for (const client of room.clients.values()) {
            send(client, relay);
        }
        return;
    }

    if (info.role === 'client') {
        if (room.host && room.host.readyState === WebSocket.OPEN) {
            send(room.host, relay);
        } else {
            send(ws, { type: 'host-disconnected', roomId: info.roomId });
        }
    }
}

wss.on('connection', ws => {
    if (lanMode && clients.size >= 24) {
        ws.close(1013, 'LAN server is busy.');
        return;
    }
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const playerId = nextPlayerId++;
    const info = { id: playerId, roomId: null, role: null, tokens: LAN_GUEST_RATE, rateAt: Date.now() };
    clients.set(ws, info);
    send(ws, {
        type: 'connected',
        playerId,
        capabilities: { relay: true }
    });

    ws.on('message', raw => {
        if (lanMode && info.role !== 'host') {
            if (raw.length > LAN_GUEST_MESSAGE_LIMIT) return;
            const now = Date.now();
            info.tokens = Math.min(LAN_GUEST_RATE, info.tokens + Math.max(0, now - info.rateAt) * LAN_GUEST_RATE / 1000);
            info.rateAt = now;
            if (info.tokens < 1) return;
            info.tokens--;
        }
        let message;
        try {
            message = JSON.parse(raw);
        } catch (err) {
            send(ws, { type: 'error', message: 'Bad JSON message.' });
            return;
        }

        if (!message || typeof message !== 'object') return;
        if (lanMode && info.role === 'client' && message.type === 'relay' && message.data?.type === 'command') {
            const ids = message.data.unitIds || message.data.workerIds;
            const extraCost = Array.isArray(ids) ? Math.min(20, ids.length / 10) : 0;
            if (info.tokens < extraCost) return;
            info.tokens -= extraCost;
        }
        switch (message.type) {
            case 'join-room':
                joinRoom(ws, message);
                break;

            case 'signal':
                if (!lanMode) relaySignal(ws, message);
                break;

            case 'start-lan-match':
                if (lanMode) startLanMatch(ws);
                break;

            case 'lan-setup':
                if (lanMode) changeLanSetup(ws, message);
                break;

            case 'relay':
                relayRoomMessage(ws, message);
                break;

            default:
                break;
        }
    });

    ws.on('close', () => {
        const info = clients.get(ws);
        if (info) console.log(`[room ${info.roomId || '-'}] Player ${info.id} disconnected`);
        leaveCurrentRoom(ws);
        clients.delete(ws);
    });

    ws.on('error', err => {
        const info = clients.get(ws);
        console.error(`WebSocket error for player ${info?.id || '?'}:`, err.message);
    });
});

// Reclaim rooms whose browsers or network connections disappeared without closing.
const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
        if (!ws.isAlive) {
            ws.terminate();
            continue;
        }
        ws.isAlive = false;
        ws.ping();
    }
}, 30000);
heartbeat.unref();
wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, HOST, () => {
    console.log('');
    console.log(lanMode ? 'Medieval Days LAN server' : 'Medieval Days WebRTC signaling server');
    console.log(`Listening on ${HOST}:${PORT}`);
    if (lanMode) {
        const lobbyUrl = `${localOrigin()}/?lan=1`;
        console.log(`On this machine: ${lobbyUrl}`);
        for (const address of lanAddresses) console.log(`On your network: http://${address}:${PORT}/`);
        console.log('Keep this window open during play. Press Ctrl+C to stop the server.');
        if (process.argv.includes('--open')) openBrowser(`${localOrigin()}/?lan=host`);
    }
    console.log('Waiting for rooms...');
    console.log('');
});

// The launchers start the server with --open: the browser opens on a room already hosted.
function localOrigin() {
    return `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`;
}

function openBrowser(url) {
    const opener = { win32: 'explorer.exe', darwin: 'open' }[process.platform] || 'xdg-open';
    const browser = require('node:child_process').spawn(opener, [url], { stdio: 'ignore' });
    browser.on('error', () => console.log(`Open ${url} in your browser.`));
}

// Started a second time: if the game's LAN server already holds the port, open its lobby again
// instead of failing. Anything else on the port is a real conflict.
function reopenRunningServer() {
    const probe = http.get(`http://127.0.0.1:${PORT}/healthz`, { timeout: 3000 }, res => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { if (body.length < 4096) body += chunk; });
        res.on('end', () => {
            let running = false;
            try { const health = JSON.parse(body); running = health.service === 'medieval-days-signaling' && health.lan === true; } catch { /* not ours */ }
            if (!running) return portTaken();
            process.exitCode = 0;
            console.log('Medieval Days LAN is already running on this computer. Opening its lobby...');
            openBrowser(`${localOrigin()}/?lan=host`);
            server.close();
        });
    });
    probe.on('timeout', () => probe.destroy());
    probe.on('error', portTaken);
    function portTaken() {
        process.exitCode = 1;
        console.error(`Port ${PORT} is in use by another program. Close that program and start again.`);
        server.close();
    }
}

server.on('error', logServerError);
wss.on('error', err => {
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES' || err.code === 'EPERM') return;
    logServerError(err);
});
