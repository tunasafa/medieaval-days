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
const { WebSocketServer, WebSocket } = require('ws');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 9000);

const clients = new Map(); // ws -> { id, roomId, role }
const rooms = new Map();   // roomId -> { host, clients: Map<number, WebSocket> }
let nextPlayerId = 1;

const server = http.createServer((req, res) => {
    const path = String(req.url || '/').split('?')[0];

    if (path === '/healthz') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
            ok: true,
            service: 'medieval-days-signaling',
            rooms: rooms.size,
            clients: clients.size
        }));
        return;
    }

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
const wss = new WebSocketServer({ server, maxPayload: 2 * 1024 * 1024, perMessageDeflate: false });

function logServerError(err) {
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Stop the other server or run with PORT=XXXX npm run server`);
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
    }

    removeEmptyRoom(info.roomId);
    info.roomId = null;
    info.role = null;
}

function joinRoom(ws, message) {
    const info = clients.get(ws);
    const roomId = sanitizeRoomId(message.roomId);
    const requestedMode = message.mode || 'auto';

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
        send(ws, { type: 'role-assigned', role: 'host', playerId: info.id, roomId });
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
    console.log(`[room ${roomId}] Player ${info.id} joined as client`);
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

    if (!message.data || typeof message.data !== 'object') {
        send(ws, { type: 'error', message: 'Bad relay message.' });
        return;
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
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const playerId = nextPlayerId++;
    clients.set(ws, { id: playerId, roomId: null, role: null });
    send(ws, {
        type: 'connected',
        playerId,
        capabilities: { relay: true }
    });

    ws.on('message', raw => {
        let message;
        try {
            message = JSON.parse(raw);
        } catch (err) {
            send(ws, { type: 'error', message: 'Bad JSON message.' });
            return;
        }

        if (!message || typeof message !== 'object') return;
        switch (message.type) {
            case 'join-room':
                joinRoom(ws, message);
                break;

            case 'signal':
                relaySignal(ws, message);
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
    console.log('Medieval Days WebRTC signaling server');
    console.log(`Listening on ${HOST}:${PORT}`);
    console.log('Waiting for rooms...');
    console.log('');
});

server.on('error', logServerError);
wss.on('error', err => {
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES' || err.code === 'EPERM') return;
    logServerError(err);
});
