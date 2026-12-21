/**
 * Medieval Days client-side multiplayer networking.
 *
 * Architecture: WebRTC data channel with WebSocket room relay fallback.
 * - The host runs the simulation and sends snapshots.
 * - WebRTC is preferred when the direct data channel opens.
 * - The signaling server relays gameplay packets when WebRTC cannot connect.
 * - The client renders host snapshots and sends player commands.
 */

const Multiplayer = (() => {
    let ws = null;
    let manualDisconnect = false;
    let _role = null;
    let _playerId = null;
    let _roomId = '';
    let _signalUrl = '';
    let _connected = false;
    let _relayReady = false;
    let _serverRelaySupported = false;
    let lan = false;
    let lanLobby = null;
    let pendingLanStart = null;
    let snapshotInterval = null;
    let connectResolve = null;
    let connectReject = null;
    let connectTimer = null;
    let gameStartInProgress = false;
    let clientGameReady = false;
    // Guest: updates waiting for the next frame, in order, and the last one the chain reached.
    let pendingStates = [];
    let chainSequence = null;
    let lastAppliedSnapshot = -1;
    let keyframeAskedAt = -Infinity;
    const knownRows = new Map();
    let gameStartRetryInterval = null;
    let gameStartRetryCount = 0;
    let snapshotSequence = 0;
    let lastReceivedSnapshot = -1;
    let lastSnapshotAck = 0;
    let lastSnapshotSent = 0;
    let lastSnapshotWasFinal = false;
    let lastSnapshotSentAt = 0;
    // Host: what the guest was last sent, so that only changes need to travel.
    let sentState = null;
    let keyframeWanted = true;
    let lastKeyframeAt = -Infinity;
    let lastRefreshAt = -Infinity;

    const peers = new Map();
    const dataChannels = new Map();
    const pendingCandidates = new Map();
    const remoteOwners = new Map();
    const roomPeerIds = new Set();
    const startAcks = new Set();
    const guestKnownBridges = new Set();

    const TICK_RATE = 15;
    const TICK_MS = Math.round(1000 / TICK_RATE);
    const CONNECT_TIMEOUT_MS = 22000;
    const START_RETRY_MS = 1000;
    const START_RETRY_LIMIT = 10;
    const DATA_CHANNEL_LABEL = 'medieval-days-game';
    const MAX_SNAPSHOT_BUFFERED_BYTES = 256 * 1024;
    // Copies now and then, in case a change ever went astray unnoticed: troops, buildings
    // and animals whole every ten seconds, the long list of trees and resources every minute.
    const REFRESH_MS = 10000;
    const KEYFRAME_MS = 60000;
    const REFRESHED_LISTS = new Set(['units', 'enemyUnits', 'buildings', 'enemyBuildings', 'wildlife']);
    // Beyond this many unapplied updates a stalled guest starts again from a full copy.
    const MAX_PENDING_STATES = 45;
    // Lists in a snapshot. Rows are arrays (first item the id) or objects with an id.
    const SNAPSHOT_LISTS = ['units', 'enemyUnits', 'buildings', 'enemyBuildings', 'wildlife', 'worldObjects', 'resourceAmounts'];
    const CLIENT_PLAYER_SLOTS = ['player2'];
    const LAN_BUILDINGS = new Set(['house', 'barracks', 'archeryRange', 'stable', 'craftery', 'blacksmith', 'university', 'navy', 'bridge', 'defenseTower', 'lift']);
    // Compact snapshots share this field order instead of repeating keys per unit.
    const UNIT_SNAPSHOT_FIELDS = ['id', 'type', 'player', 'faction', 'x', 'y', 'health',
        'maxHealth', 'state', 'gatherType', 'gatheredAmount', 'targetX', 'targetY',
        'targetId', 'targetResourceId', 'buildTargetId', 'rallyPoint', 'isSelected', 'anim', 'cargo', 'way', 'heading'];
    const ICE_SERVERS = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ];

    function normalizeSignalUrl(value) {
        const fallback = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.multiplayer?.signalUrl)
            || 'ws://localhost:9000';
        const raw = String(value || fallback).trim();
        if (/^wss?:\/\//i.test(raw)) return raw;
        if (/^https?:\/\//i.test(raw)) return raw.replace(/^http/i, 'ws');
        return `ws://${raw}`;
    }

    function normalizeConnectOptions(optionsOrHost, roomOrPort, mode) {
        if (optionsOrHost && typeof optionsOrHost === 'object') {
            return {
                signalUrl: optionsOrHost.lan ? new URL('/lan', location.origin.replace(/^http/, 'ws')).href
                    : normalizeSignalUrl(optionsOrHost.signalUrl),
                roomId: String(optionsOrHost.roomId || '').trim().toUpperCase(),
                mode: optionsOrHost.mode || 'auto',
                lan: !!optionsOrHost.lan,
                civilization: optionsOrHost.civilization,
                preset: optionsOrHost.preset
            };
        }

        if (typeof roomOrPort === 'number') {
            return {
                signalUrl: normalizeSignalUrl(`${optionsOrHost || 'localhost'}:${roomOrPort}`),
                roomId: 'DEFAULT',
                mode: mode || 'auto'
            };
        }

        return {
            signalUrl: normalizeSignalUrl(optionsOrHost),
            roomId: String(roomOrPort || 'DEFAULT').trim().toUpperCase(),
            mode: mode || 'auto'
        };
    }

    function emitStatus(message, tone = 'neutral') {
        if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
        window.dispatchEvent(new CustomEvent('multiplayer-status', { detail: { message, tone } }));
    }

    function showMultiplayerNotice(message) {
        if (typeof showNotification === 'function') showNotification(message);
    }

    function clearConnectTimer() {
        if (connectTimer) {
            clearTimeout(connectTimer);
            connectTimer = null;
        }
    }

    function resolveConnection(value) {
        clearConnectTimer();
        if (!connectResolve) return;
        connectResolve(value);
        connectResolve = null;
        connectReject = null;
    }

    function rejectConnection(error) {
        clearConnectTimer();
        if (!connectReject) return;
        connectReject(error);
        connectResolve = null;
        connectReject = null;
    }

    function finishLanStart(error = null) {
        if (!pendingLanStart) return;
        const { resolve, reject, timer } = pendingLanStart;
        pendingLanStart = null;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(lanLobby);
    }

    function canStartLanMatch() {
        return lan && _role === 'host' && _connected && LAN_RULES.isValidLineup(lanLobby?.civilizations) && !lanLobby.started;
    }

    function lockLanMatch() {
        if (!canStartLanMatch() || pendingLanStart) return Promise.reject(new Error('Both LAN players must be ready.'));
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => finishLanStart(new Error('LAN start timed out.')), 5000);
            pendingLanStart = { resolve, reject, timer };
            if (!sendSignalServerMessage({ type: 'start-lan-match' })) finishLanStart(new Error('LAN host disconnected.'));
        });
    }

    // While no guest has joined, the host may change their civilization and the rules.
    function updateLanSetup(civilization, preset) {
        if (!lan || _role !== 'host' || lanLobby?.started || lanLobby?.civilizations?.player2) return false;
        return sendSignalServerMessage({ type: 'lan-setup', civilization, preset });
    }

    function applyLanLineup(lobby) {
        if (!lobby?.started || !LAN_RULES.isValidLineup(lobby.civilizations)) {
            throw new Error('LAN requires two different civilizations.');
        }
        gameState.matchMode = 'lan';
        gameState.civilizations = { ...lobby.civilizations };
        GAME_CONFIG.world.enemyCount = 1;
        GAME_CONFIG.world.numPlayers = 2;
    }

    function sendSignalServerMessage(message) {
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        ws.send(JSON.stringify(message));
        return true;
    }

    function sendPeerSignal(targetId, data) {
        return sendSignalServerMessage({
            type: 'signal',
            roomId: _roomId,
            targetId,
            data
        });
    }

    function isSignalSocketOpen() {
        return !!ws && ws.readyState === WebSocket.OPEN;
    }

    function hasOpenDataChannel(targetId = null) {
        for (const [remoteId, channel] of dataChannels.entries()) {
            if (targetId != null && String(remoteId) !== String(targetId)) continue;
            if (channel.readyState === 'open') return true;
        }
        return false;
    }

    function hasRelayGameplayPeer() {
        if (!_serverRelaySupported || !isSignalSocketOpen() || !_relayReady) return false;
        return _role === 'host' ? roomPeerIds.size > 0 : _role === 'client';
    }

    function updateConnectedFlag() {
        _connected = hasOpenDataChannel() || hasRelayGameplayPeer();
        if (!_connected) stopBroadcasting();
        return _connected;
    }

    function claimRemoteOwner(remoteId) {
        if (_role !== 'host' || !remoteId) return null;
        if (remoteOwners.has(remoteId)) return remoteOwners.get(remoteId);

        const usedOwners = new Set(remoteOwners.values());
        const owner = CLIENT_PLAYER_SLOTS.find(slot => !usedOwners.has(slot));
        if (!owner) return null;
        remoteOwners.set(remoteId, owner);
        return owner;
    }

    function getRemoteOwner(remoteId) {
        return remoteOwners.get(remoteId) || claimRemoteOwner(remoteId);
    }

    function closePeer(remoteId) {
        const channel = dataChannels.get(remoteId);
        if (channel) {
            channel.onopen = null;
            channel.onmessage = null;
            channel.onclose = null;
            channel.onerror = null;
            if (channel.readyState === 'open' || channel.readyState === 'connecting') channel.close();
        }
        dataChannels.delete(remoteId);

        const peer = peers.get(remoteId);
        if (peer) {
            peer.onicecandidate = null;
            peer.onconnectionstatechange = null;
            peer.ondatachannel = null;
            peer.close();
        }
        peers.delete(remoteId);
        pendingCandidates.delete(remoteId);
        updateConnectedFlag();
    }

    function stopGameStartRetries() {
        if (gameStartRetryInterval) {
            clearInterval(gameStartRetryInterval);
            gameStartRetryInterval = null;
        }
        gameStartRetryCount = 0;
    }

    function closeAllPeers() {
        lastReceivedSnapshot = -1;
        lastSnapshotAck = lastSnapshotSent = snapshotSequence = 0;
        lastSnapshotWasFinal = false;
        sentState = null;
        keyframeWanted = true;
        lastKeyframeAt = lastRefreshAt = -Infinity;
        forgetReceivedRows();
        if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.resetRemoteShots();
        for (const remoteId of [...peers.keys()]) closePeer(remoteId);
        for (const remoteId of [...dataChannels.keys()]) closePeer(remoteId);
        pendingCandidates.clear();
        remoteOwners.clear();
        roomPeerIds.clear();
        startAcks.clear();
        guestKnownBridges.clear();
        stopGameStartRetries();
        _relayReady = false;
        _connected = false;
    }

    function connect(optionsOrHost, roomOrPort, mode) {
        if (typeof WebSocket === 'undefined') {
            return Promise.reject(new Error('This browser does not support multiplayer rooms.'));
        }

        const options = normalizeConnectOptions(optionsOrHost, roomOrPort, mode);
        if (!options.roomId) return Promise.reject(new Error('Room code is required.'));

        disconnect({ quiet: true });
        manualDisconnect = false;
        _roomId = options.roomId;
        _signalUrl = options.signalUrl;
        lan = !!options.lan;

        return new Promise((resolve, reject) => {
            connectResolve = resolve;
            connectReject = reject;
            connectTimer = setTimeout(() => {
                rejectConnection(new Error('Connection timed out. Check the room code and try again.'));
                disconnect({ quiet: true });
            }, CONNECT_TIMEOUT_MS);

            let signalSocket;
            try {
                signalSocket = new WebSocket(_signalUrl);
            } catch (err) {
                rejectConnection(err);
                if (lan) disconnect({ quiet: true });
                return;
            }

            ws = signalSocket;

            signalSocket.onopen = () => {
                sendSignalServerMessage({
                    type: 'join-room',
                    roomId: _roomId,
                    mode: options.mode,
                    ...(lan ? { protocolVersion: LAN_RULES.protocolVersion, civilization: options.civilization, preset: options.preset } : {})
                });
            };

            signalSocket.onmessage = event => {
                if (ws !== signalSocket) return;
                let message;
                try {
                    message = JSON.parse(event.data);
                } catch (err) {
                    console.warn('[MP] Bad signaling message:', err);
                    return;
                }
                handleSignalServerMessage(message);
            };

            signalSocket.onerror = () => {
                if (ws !== signalSocket) return;
                const joiningLan = lan && !!connectReject;
                rejectConnection(new Error('Could not reach the multiplayer server.'));
                if (joiningLan) disconnect({ quiet: true });
            };

            signalSocket.onclose = () => {
                if (ws !== signalSocket) return;
                const wasManual = manualDisconnect;
                const keepGuestView = lan && _role === 'client' && gameState.ui?.hasStarted;
                ws = null;
                finishLanStart(new Error('LAN server disconnected.'));
                lanLobby = null;
                lan = false;
                clearConnectTimer();
                closeAllPeers();
                _role = keepGuestView ? 'client' : null;
                _playerId = null;
                _roomId = '';
                _relayReady = false;
                _serverRelaySupported = false;
                gameStartInProgress = false;
                clientGameReady = false;
                forgetReceivedRows();
                if (!wasManual) {
                    rejectConnection(new Error('Multiplayer server disconnected.'));
                    showMultiplayerNotice('Multiplayer server disconnected.');
                    emitStatus('Multiplayer server disconnected.', 'error');
                }
                manualDisconnect = false;
            };
        });
    }

    function disconnect(options = {}) {
        const quiet = !!options.quiet;
        manualDisconnect = true;
        rejectConnection(new Error('Connection closed.'));
        finishLanStart(new Error('LAN connection closed.'));
        lanLobby = null;
        lan = false;
        stopBroadcasting();
        closeAllPeers();
        if (ws) {
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
            ws = null;
        }
        clearConnectTimer();
        if (!quiet) emitStatus('Disconnected.', 'neutral');
        _role = null;
        _playerId = null;
        _roomId = '';
        _signalUrl = '';
        _connected = false;
        _relayReady = false;
        _serverRelaySupported = false;
        gameStartInProgress = false;
        clientGameReady = false;
        forgetReceivedRows();
        startAcks.clear();
        connectResolve = null;
        connectReject = null;
        manualDisconnect = false;
    }

    function handleSignalServerMessage(message) {
        switch (message.type) {
            case 'connected':
                _serverRelaySupported = !!message.capabilities?.relay || message.relay === true;
                updateConnectedFlag();
                break;

            case 'role-assigned':
                _role = message.role;
                _playerId = message.playerId;
                _roomId = message.roomId || _roomId;
                _relayReady = true;
                if (_role === 'host') {
                    resolveConnection({ role: _role, playerId: _playerId, roomId: _roomId });
                } else if (_role === 'client') {
                    updateConnectedFlag();
                    if (_serverRelaySupported) {
                        resolveConnection({ role: _role, playerId: _playerId, roomId: _roomId });
                    }
                }
                console.log(`[MP] Joined room ${_roomId} as ${_role}`);
                break;

            case 'player-joined':
                if (_role === 'host') {
                    if (!claimRemoteOwner(message.playerId)) {
                        sendRelayMessage({
                            type: 'room-full',
                            message: 'This match currently supports one friend.'
                        }, message.playerId);
                        closePeer(message.playerId);
                        emitStatus('Room is full.', 'error');
                        break;
                    }
                    roomPeerIds.add(message.playerId);
                    updateConnectedFlag();
                    if (!lan) startOffer(message.playerId);
                    emitStatus(
                        hasRelayGameplayPeer() ? 'Friend joined. Start Game is ready.' : 'Friend found. Connecting...',
                        hasRelayGameplayPeer() ? 'success' : 'neutral'
                    );
                    showMultiplayerNotice('Friend joined the multiplayer room.');
                    sendGameStartToPeerIfRunning(message.playerId);
                }
                break;

            case 'player-left':
                roomPeerIds.delete(message.playerId);
                remoteOwners.delete(message.playerId);
                startAcks.delete(message.playerId);
                closePeer(message.playerId);
                updateConnectedFlag();
                emitStatus('Friend left the room.', 'neutral');
                showMultiplayerNotice('Friend left the multiplayer room.');
                break;

            case 'host-disconnected':
                if (lan && !gameState.ui?.hasStarted && !gameStartInProgress) disconnect({ quiet: true });
                else {
                    closeAllPeers();
                    lanLobby = null;
                }
                emitStatus('Host disconnected.', 'error');
                showMultiplayerNotice('Host disconnected. Game cannot continue.');
                break;

            case 'signal':
                if (!lan) handlePeerSignal(message);
                break;

            case 'lan-lobby':
                if (!lan) break;
                lanLobby = message;
                if (message.started) {
                    finishLanStart();
                    if (message.civilizations.player2) emitStatus('Starting LAN match…', 'success');
                    else emitStatus('Your guest left the match.', 'error');
                } else if (message.civilizations.player2) {
                    emitStatus('Both players are ready.', 'success');
                } else {
                    emitStatus('LAN room open. Share the link with your guest.');
                }
                break;

            case 'relay':
                handleRelayMessage(message);
                break;

            case 'error': {
                const joiningLan = lan && !!connectReject;
                rejectConnection(new Error(message.message || 'Multiplayer server error.'));
                finishLanStart(new Error(message.message || 'Could not start the LAN match.'));
                if (joiningLan) disconnect({ quiet: true });
                emitStatus(message.message || 'Multiplayer server error.', 'error');
                break;
            }

            default:
                break;
        }
    }

    function createPeer(remoteId, isOfferer) {
        if (typeof RTCPeerConnection === 'undefined') return null;
        closePeer(remoteId);
        const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        peers.set(remoteId, peer);

        peer.onicecandidate = event => {
            if (event.candidate) sendPeerSignal(remoteId, { candidate: event.candidate });
        };

        peer.onconnectionstatechange = () => {
            if (peer.connectionState === 'failed') {
                emitStatus(
                    hasRelayGameplayPeer() ? 'Direct connection failed. Using relay.' : 'Connection failed.',
                    hasRelayGameplayPeer() ? 'neutral' : 'error'
                );
                closePeer(remoteId);
            } else if (peer.connectionState === 'disconnected' || peer.connectionState === 'closed') {
                closePeer(remoteId);
            }
        };

        if (!isOfferer) {
            peer.ondatachannel = event => {
                registerDataChannel(remoteId, event.channel);
            };
        }

        return peer;
    }

    async function startOffer(remoteId) {
        if (typeof RTCPeerConnection === 'undefined') {
            emitStatus(
                hasRelayGameplayPeer()
                    ? 'Friend joined through relay. Start Game is ready.'
                    : 'This browser cannot create a direct multiplayer connection.',
                hasRelayGameplayPeer() ? 'success' : 'error'
            );
            return;
        }

        try {
            const peer = createPeer(remoteId, true);
            if (!peer) return;
            const channel = peer.createDataChannel(DATA_CHANNEL_LABEL, { ordered: true });
            registerDataChannel(remoteId, channel);
            const offer = await peer.createOffer();
            await peer.setLocalDescription(offer);
            sendPeerSignal(remoteId, { description: peer.localDescription });
        } catch (err) {
            console.error('[MP] Failed to create WebRTC offer:', err);
            emitStatus('Could not start connection.', 'error');
        }
    }

    async function handlePeerSignal(message) {
        if (typeof RTCPeerConnection === 'undefined') return;
        const remoteId = message.fromId;
        if (!remoteId || !message.data) return;

        let peer = peers.get(remoteId);
        if (!peer) peer = createPeer(remoteId, false);
        if (!peer) return;

        try {
            if (message.data.description) {
                await peer.setRemoteDescription(message.data.description);
                await flushPendingCandidates(remoteId, peer);

                if (message.data.description.type === 'offer') {
                    const answer = await peer.createAnswer();
                    await peer.setLocalDescription(answer);
                    sendPeerSignal(remoteId, { description: peer.localDescription });
                }
            }

            if (message.data.candidate) {
                if (peer.remoteDescription && peer.remoteDescription.type) {
                    await peer.addIceCandidate(message.data.candidate);
                } else {
                    const queue = pendingCandidates.get(remoteId) || [];
                    queue.push(message.data.candidate);
                    pendingCandidates.set(remoteId, queue);
                }
            }
        } catch (err) {
            console.error('[MP] Failed to apply WebRTC signal:', err);
            if (hasRelayGameplayPeer()) {
                emitStatus('Direct connection setup failed. Using relay.', 'neutral');
            } else {
                emitStatus('Connection setup failed.', 'error');
                rejectConnection(err);
            }
        }
    }

    async function flushPendingCandidates(remoteId, peer) {
        const queue = pendingCandidates.get(remoteId) || [];
        pendingCandidates.delete(remoteId);
        for (const candidate of queue) await peer.addIceCandidate(candidate);
    }

    function registerDataChannel(remoteId, channel) {
        dataChannels.set(remoteId, channel);
        channel.onopen = () => {
            if (_role === 'host' && !claimRemoteOwner(remoteId)) {
                channel.send(JSON.stringify({
                    type: 'room-full',
                    message: 'This match currently supports one friend.'
                }));
                closePeer(remoteId);
                emitStatus('Room is full.', 'error');
                return;
            }
            if (_role === 'host') roomPeerIds.add(remoteId);
            if (_role === 'client') _relayReady = true;
            updateConnectedFlag();
            if (_role === 'client') {
                resolveConnection({ role: _role, playerId: _playerId, roomId: _roomId });
            }
            emitStatus(
                _role === 'host'
                    ? 'Friend connected. Start Game is ready.'
                    : 'Connected. Waiting for host to start the game...',
                'success'
            );
            showMultiplayerNotice('Friend connected.');
            sendGameStartToPeerIfRunning(remoteId);
        };

        channel.onmessage = event => {
            let message;
            try {
                message = JSON.parse(event.data);
            } catch (err) {
                console.warn('[MP] Bad WebRTC data message:', err);
                return;
            }
            handleDataMessage(message, remoteId);
        };

        channel.onclose = () => {
            dataChannels.delete(remoteId);
            updateConnectedFlag();
            if (_role === 'host' && hasRelayGameplayPeer()) {
                emitStatus('Direct connection closed. Using relay.', 'neutral');
            } else if (_role === 'host') {
                emitStatus('Waiting for friend...', 'neutral');
            }
        };

        channel.onerror = () => {
            emitStatus(
                hasRelayGameplayPeer() ? 'Direct connection error. Using relay.' : 'Connection error.',
                hasRelayGameplayPeer() ? 'neutral' : 'error'
            );
        };
    }

    function sendDataMessage(message, targetId = null) {
        let payload = null;
        let sent = false;
        for (const [remoteId, channel] of dataChannels.entries()) {
            if (targetId != null && String(remoteId) !== String(targetId)) continue;
            if (channel.readyState !== 'open') continue;
            if (message.type === 'state-snapshot' && channel.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES) continue;
            payload ??= JSON.stringify(message);
            const maxMessageSize = peers.get(remoteId)?.sctp?.maxMessageSize || 65536;
            if (new TextEncoder().encode(payload).byteLength > maxMessageSize) continue;
            try {
                channel.send(payload);
                sent = true;
            } catch (err) {
                // The channel can close between the ready-state check and send.
                console.warn('[MP] Direct send failed:', err.message);
            }
        }
        return sent;
    }

    function sendRelayMessage(message, targetId = null) {
        if (!_serverRelaySupported) return false;
        if (!isSignalSocketOpen()) return false;
        if (message.type === 'state-snapshot' && ws.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES) return false;
        return sendSignalServerMessage({
            type: 'relay',
            roomId: _roomId,
            targetId,
            data: message
        });
    }

    function sendGameplayMessage(message, options = {}) {
        if (message.type === 'state-snapshot' && hasOpenDataChannel(options.targetId)) {
            for (const channel of dataChannels.values()) {
                if (channel.readyState === 'open' && channel.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES) return false;
            }
        }
        const directSent = sendDataMessage(message, options.targetId);
        if (options.alwaysRelay || !directSent) {
            const relaySent = sendRelayMessage(message, options.targetId);
            return directSent || relaySent;
        }
        return directSent;
    }

    function handleRelayMessage(message) {
        if (!message.data || message.fromId === _playerId) return;
        if (_role === 'host' && message.fromId) {
            if (!remoteOwners.has(message.fromId) && !claimRemoteOwner(message.fromId)) {
                sendRelayMessage({
                    type: 'room-full',
                    message: 'This match currently supports one friend.'
                }, message.fromId);
                return;
            }
            roomPeerIds.add(message.fromId);
            updateConnectedFlag();
        }
        handleDataMessage(message.data, message.fromId || null);
    }

    function handleDataMessage(message, remoteId = null) {
        switch (message.type) {
            case 'game-start':
                if (_role === 'client') {
                    console.log('[MP] Received game-start from host. Initializing...');
                    receiveGameStart(message);
                }
                break;

            case 'state-snapshot':
                if (_role === 'client') receiveSnapshot(message.state);
                break;
            case 'snapshot-ack':
                // A guest that missed a change asks for everything again.
                if (_role === 'host' && message.resync) keyframeWanted = true;
                if (_role === 'host' && Number.isSafeInteger(message.sequence) &&
                    message.sequence > lastSnapshotAck && message.sequence <= lastSnapshotSent) {
                    lastSnapshotAck = message.sequence;
                    if (lastSnapshotWasFinal && lastSnapshotAck === lastSnapshotSent) stopBroadcasting();
                }
                break;

            case 'command':
                if (_role === 'host') executeRemoteCommand(message, remoteId);
                break;

            case 'lift-order-rejected':
                showNotification('The lift could not be built there. Both stations need level ground your workers can reach.');
                break;
            case 'wall-order-rejected':
                if (lan && _role === 'client') showNotification('Wall order declined. Check the site, builders and resources.');
                break;

            case 'start-ack':
                if (_role === 'host') handleStartAck(remoteId);
                break;

            case 'chat':
                showMultiplayerNotice(`Player ${message.from}: ${message.message}`);
                break;

            case 'room-full':
                emitStatus(message.message || 'Room is full.', 'error');
                showMultiplayerNotice(message.message || 'Room is full.');
                break;

            default:
                break;
        }
    }

    function forgetReceivedRows() {
        pendingStates = [];
        chainSequence = null;
        lastAppliedSnapshot = -1;
        knownRows.clear();
    }

    // Each update names the one it builds on. When that is not the last one received,
    // something went missing on the way: ask for a full copy and wait for it.
    function askForKeyframe() {
        const now = performance.now();
        if (now - keyframeAskedAt < 700) return;
        keyframeAskedAt = now;
        sendGameplayMessage({ type: 'snapshot-ack', sequence: lastAppliedSnapshot, resync: true });
    }

    function receiveSnapshot(state) {
        if (!state) return;
        if (Number.isSafeInteger(state.sequence)) {
            if (state.sequence <= lastReceivedSnapshot) return;
            lastReceivedSnapshot = state.sequence;
        }
        if (state.key) pendingStates = [state];
        else if (chainSequence !== null && state.base === chainSequence) pendingStates.push(state);
        else return askForKeyframe();
        chainSequence = state.sequence;
        if (pendingStates.length > MAX_PENDING_STATES) {
            pendingStates = [];
            chainSequence = null;
            return askForKeyframe();
        }
        if (clientGameReady && gameState.gameOver && !gameStartInProgress) updateClient();
    }

    function applyPendingStates() {
        if (!pendingStates.length) return;
        const states = pendingStates;
        pendingStates = [];
        for (const state of states) deserializeState(state);
        const last = states.at(-1);
        if (Number.isSafeInteger(last.sequence)) {
            lastAppliedSnapshot = last.sequence;
            sendGameplayMessage({ type: 'snapshot-ack', sequence: last.sequence });
        }
    }

    function updateClient(now = performance.now()) {
        if (_role !== 'client' || !clientGameReady || gameStartInProgress) return;
        applyPendingStates();
        for (const units of [gameState.units, gameState.enemyUnits, gameState.wildlife]) {
            for (const unit of units) {
                if (unit.__snapshotAt == null) continue;
                const t = Math.max(0, Math.min(1, (now - unit.__snapshotAt) / TICK_MS));
                unit.__renderX = unit.__snapshotX + (unit.x - unit.__snapshotX) * t;
                unit.__renderY = unit.__snapshotY + (unit.y - unit.__snapshotY) * t;
            }
        }
    }

    async function receiveGameStart(message) {
        if (gameStartInProgress) {
            receiveSnapshot(message.state);
            return;
        }
        if (clientGameReady || gameState.ui.hasStarted) {
            sendStartAck();
            return;
        }

        gameStartInProgress = true;
        try {
            await applyGameStart(message);
            clientGameReady = true;
            applyPendingStates();
            sendStartAck();
            emitStatus('Joined match as Player 2.', 'success');
        } catch (err) {
            console.error('[MP] Failed to join host game:', err);
            emitStatus('Could not join the host game.', 'error');
            showMultiplayerNotice('Could not join the host game. Check the console for details.');
        } finally {
            gameStartInProgress = false;
        }
    }

    function sendStartAck() {
        sendGameplayMessage({ type: 'start-ack' });
    }

    function handleStartAck(remoteId) {
        if (remoteId != null) startAcks.add(remoteId);
        if (!remoteId || [...roomPeerIds].every(id => startAcks.has(id))) {
            stopGameStartRetries();
        }
        emitStatus('Friend joined the match.', 'success');
    }

    async function applyGameStart(message) {
        if (lan) {
            applyLanLineup(lanLobby);
        } else {
            gameState.matchMode = 'online';
        }
        if (typeof SFX !== 'undefined') SFX.prepare();
        if (message.worldObjects) gameState.worldObjects = message.worldObjects;
        deserializeState(message.state);
        hydrateWaterState(message.state);

        document.body.classList.remove('menu-open');
        const mainMenu = document.getElementById('main-menu');
        if (mainMenu) {
            mainMenu.classList.remove('open');
            mainMenu.setAttribute('aria-hidden', 'true');
        }
        gameState.ui.modalOpen = null;
        gameState.ui.hasStarted = true;

        const mpModal = document.getElementById('mp-modal');
        if (mpModal) {
            mpModal.classList.remove('open');
            mpModal.setAttribute('aria-hidden', 'true');
        }

        if (typeof resizeCanvas === 'function') resizeCanvas();
        gameState.zoomLevel = getBattlefieldZoomRange().min;
        if (typeof initTilemap === 'function') await initTilemap();
        if (tilemap && gameState.worldObjects) tilemap.markWaterAreas(gameState.worldObjects);
        if (typeof initializePathfinding === 'function') initializePathfinding();
        if (typeof FogOfWar !== 'undefined') FogOfWar.init(GAME_CONFIG.world.width, GAME_CONFIG.world.height);
        if (typeof FogOfWar !== 'undefined' && typeof FogOfWar.update === 'function') FogOfWar.update();
        if (typeof setupEventListeners === 'function') setupEventListeners();
        if (typeof drawUIIcons === 'function') await drawUIIcons();

        const p2TC = (typeof getBuildingsForPlayer === 'function' ? getBuildingsForPlayer('player2') : gameState.enemyBuildings)
            .find(b => b.type === 'town-center' && b.player === 'player2');
        if (p2TC) {
            const zoom = gameState.zoomLevel || 1;
            gameState.camera.x = p2TC.x + p2TC.width / 2 - (GAME_CONFIG.canvas.width / zoom) / 2;
            gameState.camera.y = p2TC.y + p2TC.height / 2 - (GAME_CONFIG.canvas.height / zoom) / 2;
            if (typeof clampCameraToBounds === 'function') clampCameraToBounds();
        }

        gameState.lastUpdate = Date.now();
        gameLoop();
        showMultiplayerNotice('Connected to host. You are Player 2.');
    }

    function hydrateWaterState(state) {
        if (!state || typeof buildWorldWaterField !== 'function') return;
        if (state.waterSeed == null || !state.waterLayout) return;
        gameState.waterSeed = state.waterSeed;
        gameState.waterLayout = state.waterLayout;
        if (typeof startMapAudio === 'function') startMapAudio(state.waterLayout);
        gameState.waterField = buildWorldWaterField({
            worldWidth: GAME_CONFIG.world.width,
            worldHeight: GAME_CONFIG.world.height,
            layout: state.waterLayout,
            seed: state.waterSeed,
            towns: state.mapTowns
        });
    }

    // Everything the guest is allowed to know, as rows and settings.
    function captureState() {
        ensureWorldObjectIds();
        const visible = entity => !lan || canFactionSeeEntity('player2', entity);
        const unitVisible = unit => !lan || unit.player === 'player2' || (isUnitOnBattlefield(unit) && visible(unit));
        const encodeUnit = unit => {
            const ownUnit = !lan || unit.player === 'player2';
            const state = serializeUnit(unit, ownUnit, !unit.target || visible(unit.target));
            return UNIT_SNAPSHOT_FIELDS.map(field => state[field] ?? null);
        };
        const encodeBuilding = building => serializeBuilding(building, !lan || building.player === 'player2');
        const resourceVisible = object => !lan || visible(object);
        const world = gameState.worldObjects.filter(object => {
            if (!lan || object.type !== 'bridge') return true;
            if (visible(object)) guestKnownBridges.add(object.id);
            return guestKnownBridges.has(object.id);
        });
        return {
            lists: {
                units: gameState.units.filter(unitVisible).map(encodeUnit),
                buildings: gameState.buildings.filter(visible).map(encodeBuilding),
                enemyUnits: gameState.enemyUnits.filter(unitVisible).map(encodeUnit),
                enemyBuildings: gameState.enemyBuildings.filter(visible).map(encodeBuilding),
                wildlife: Wildlife.snapshot(visible),
                // What is left in a resource travels in resourceAmounts, and only while it is in sight.
                worldObjects: world.map(object => {
                    if (object.type !== 'resource') return object;
                    const { amount, ...rest } = object;
                    return rest;
                }),
                resourceAmounts: (gameState.worldObjects || [])
                    .filter(obj => obj.type === 'resource' && resourceVisible(obj)).map(obj => [obj.id, obj.amount])
            },
            settings: {
                resources: lan ? undefined : gameState.resources,
                resourceRates: lan ? undefined : gameState.resourceRates,
                population: lan ? undefined : gameState.population,
                upgrades: lan ? undefined : gameState.upgrades,
                modifiers: lan ? undefined : gameState.modifiers,
                currentAge: lan ? undefined : gameState.currentAge,
                waterLayout: gameState.waterLayout,
                waterSeed: gameState.waterSeed,
                mapTowns: gameState.mapTowns,
                p2Resources: gameState.p2Resources || null,
                p2ResourceRates: gameState.p2ResourceRates || null,
                p2Population: gameState.p2Population || null,
                p2CurrentAge: gameState.p2CurrentAge || 'Dark Age',
                p2Upgrades: gameState.p2Upgrades || null,
                p2Modifiers: gameState.p2Modifiers || null
            },
            gameTime: gameState.gameTime,
            gameOver: gameState.gameOver,
            soundEvents: typeof SFX !== 'undefined' ? SFX.guestSounds() : undefined,
            projectileShots: ProjectileSystem.serializeShots(visible, lan),
            navalImpacts: ProjectileSystem.serializeNavalImpacts(visible)
        };
    }

    const rowId = row => Array.isArray(row) ? row[0] : row.id;
    // Objects inside a row are compared by their text: the live object may change in place.
    const frozen = value => value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
    function freezeRow(row) {
        if (Array.isArray(row)) return row.map(frozen);
        const out = {};
        for (const key in row) if (row[key] !== undefined) out[key] = frozen(row[key]);
        return out;
    }
    // The fields of a row that differ from what was sent: [id, index, value, ...] or { id, field: value }.
    function rowPatch(sent, row, now) {
        if (Array.isArray(row)) {
            const patch = [row[0]];
            for (let i = 1; i < row.length; i++) if (now[i] !== sent[i]) patch.push(i, row[i]);
            return patch.length > 1 ? patch : null;
        }
        let patch = null;
        for (const key in now) if (now[key] !== sent[key]) (patch ||= { id: row.id })[key] = row[key];
        return patch;
    }

    // 'full' holds everything and stands alone; 'refresh' sends the REFRESHED_LISTS whole;
    // 'delta' only what changed since `sentState`. A whole list carries `whole: true`.
    function encodeState(current, mode) {
        const base = mode === 'full' || !sentState ? null : sentState;
        const state = { sequence: ++snapshotSequence, base: base ? base.sequence : null, key: !base, lists: {},
            gameTime: current.gameTime, gameOver: current.gameOver, soundEvents: current.soundEvents,
            projectileShots: current.projectileShots, navalImpacts: current.navalImpacts };
        const next = { sequence: state.sequence, lists: {}, settings: {} };
        for (const name of SNAPSHOT_LISTS) {
            const whole = !base || (mode === 'refresh' && REFRESHED_LISTS.has(name));
            const before = whole ? null : base.lists[name], after = new Map(), change = whole ? { whole: true, set: [] } : {};
            const add = (part, value) => (change[part] ||= []).push(value);
            for (const row of current.lists[name]) {
                const id = rowId(row), now = freezeRow(row), sent = before?.get(id);
                after.set(id, now);
                if (!sent) { add('set', row); continue; }
                const patch = rowPatch(sent, row, now);
                if (patch) name === 'resourceAmounts' ? add('set', row) : add('patch', patch);
            }
            if (before) for (const id of before.keys()) if (!after.has(id)) add('gone', id);
            next.lists[name] = after;
            if (whole || Object.keys(change).length) state.lists[name] = change;
        }
        for (const [key, value] of Object.entries(current.settings)) {
            const text = JSON.stringify(value ?? null);
            next.settings[key] = text;
            if (!base || base.settings[key] !== text) state[key] = value;
        }
        return { state, next };
    }

    function ensureWorldObjectIds() {
        (gameState.worldObjects || []).forEach(obj => {
            if (obj.id == null) obj.id = typeof generateId === 'function'
                ? generateId()
                : Date.now() + Math.random();
        });
    }

    function serializeUnit(unit, ownUnit, visibleTarget) {
        return {
            id: unit.id,
            type: unit.type,
            player: unit.player,
            faction: unit.faction,
            x: Math.round(unit.x),
            y: Math.round(unit.y),
            health: Math.round(unit.health),
            maxHealth: getEffectiveUnitConfig(unit).maxHealth,
            state: unit.state,
            way: unit.way || null,
            heading: GAME_CONFIG.units[unit.type]?.vessel ? Math.round((unit.heading ?? 0) * 50) / 50 : undefined,      // where the bow points
            gatherType: ownUnit ? unit.gatherType || null : null,
            gatheredAmount: ownUnit ? unit.gatheredAmount || 0 : 0,
            targetX: ownUnit && Number.isFinite(unit.targetX) ? Math.round(unit.targetX * 10) / 10 : undefined,
            targetY: ownUnit && Number.isFinite(unit.targetY) ? Math.round(unit.targetY * 10) / 10 : undefined,
            targetId: ownUnit && visibleTarget ? unit.target?.id || null : null,
            targetResourceId: ownUnit ? unit.targetResource?.id || null : null,
            buildTargetId: ownUnit ? unit.buildTargetId || null : null,
            rallyPoint: ownUnit ? unit.rallyPoint || null : null,
            isSelected: false,
            cargo: ownUnit && unit.cargo?.length ? unit.cargo.map(passenger => ({ id: passenger.id, type: passenger.type })) : null,
            anim: unit.anim ? {
                action: unit.anim.action,
                direction: unit.anim.direction,
                frame: unit.anim.frame
            } : null
        };
    }

    function serializeBuilding(building, ownBuilding) {
        return {
            id: building.id,
            type: building.type,
            player: building.player,
            faction: building.faction,
            factionName: building.factionName,
            factionColor: building.factionColor,
            x: building.x,
            y: building.y,
            width: building.width,
            height: building.height,
            health: Math.round(building.health),
            maxHealth: building.maxHealth,
            wallFootprint: building.wallFootprint,
            lift: building.lift,
            wallRunId: ownBuilding ? building.wallRunId : undefined,
            gateLocked: building.wallFootprint ? !!building.gateLocked : undefined,
            underConstruction: building.underConstruction || false,
            rallyPoint: ownBuilding ? building.rallyPoint || null : null,
            activeResearchId: ownBuilding ? building.activeResearchId || null : null,
            garrisonCount: ownBuilding && building.type === 'defenseTower' ? (building.crew?.length || 0) : undefined,
            trainingQueue: ownBuilding && Array.isArray(building.trainingQueue)
                ? building.trainingQueue.map(item => ({ ...item }))
                : [],
            construction: building.underConstruction ? {
                totalTime: building.construction?.totalTime,
                timeRemaining: building.construction?.timeRemaining
            } : undefined
        };
    }

    function deserializeState(state) {
        if (!state) return;
        const wasGameOver = gameState.gameOver;
        const selected = gameState.selectedBuilding;
        const wasUnderConstruction = selected?.underConstruction;
        const selectedType = selected?.type;
        const wasLocked = selected?.gateLocked;

        if (state.resources) gameState.resources = state.resources;
        if (state.resourceRates) gameState.resourceRates = state.resourceRates;
        if (state.population) gameState.population = state.population;
        if (state.upgrades) gameState.upgrades = state.upgrades;
        if (state.modifiers) gameState.modifiers = state.modifiers;
        gameState.gameTime = state.gameTime;
        if (state.currentAge) gameState.currentAge = state.currentAge;
        gameState.gameOver = state.gameOver;
        if (state.waterLayout) gameState.waterLayout = state.waterLayout;
        if (state.waterSeed != null) gameState.waterSeed = state.waterSeed;

        if (state.p2Resources) gameState.p2Resources = state.p2Resources;
        if (state.p2ResourceRates) gameState.p2ResourceRates = state.p2ResourceRates;
        if (state.p2Population) gameState.p2Population = state.p2Population;
        if (state.p2CurrentAge) gameState.p2CurrentAge = state.p2CurrentAge;
        if (state.p2Upgrades) gameState.p2Upgrades = state.p2Upgrades;
        if (state.p2Modifiers) gameState.p2Modifiers = state.p2Modifiers;
        if (typeof SFX !== 'undefined') SFX.receive(state.soundEvents);
        ProjectileSystem.showRemoteShots(state.projectileShots || [], state.navalImpacts || []);
        const lists = state.lists || {}, key = !!state.key;
        applyWorldObjects(lists.worldObjects, key);
        if (lists.resourceAmounts?.set) {
            const byId = new Map(gameState.worldObjects.map(obj => [obj.id, obj]));
            for (const [id, amount] of lists.resourceAmounts.set) {
                const obj = byId.get(id);
                if (obj) obj.amount = amount;
            }
        }
        const unitFields = patch => {
            const fields = {};
            for (let i = 1; i < patch.length; i += 2) fields[UNIT_SNAPSHOT_FIELDS[patch[i]]] = patch[i + 1];
            return fields;
        };
        const unitFromRow = row => Object.fromEntries(UNIT_SNAPSHOT_FIELDS.map((field, i) => [field, row[i]]));
        const copy = row => ({ ...row });
        const animal = row => Wildlife.receive([row])[0];
        applyEntities('units', gameState.units, lists.units, key, unitFromRow, unitFields, true);
        applyEntities('buildings', gameState.buildings, lists.buildings, key, copy, null, false);
        applyEntities('enemyUnits', gameState.enemyUnits, lists.enemyUnits, key, unitFromRow, unitFields, true);
        applyEntities('enemyBuildings', gameState.enemyBuildings, lists.enemyBuildings, key, copy, null, false);
        applyEntities('wildlife', gameState.wildlife, lists.wildlife, key, animal, null, true);
        const selectedIds = new Set(gameState.selectedUnits.map(unit => unit.id));
        gameState.selectedUnits = getAllUnits().filter(unit => selectedIds.has(unit.id));
        for (const unit of gameState.selectedUnits) unit.isSelected = true;
        if (gameState.selectedBuilding) {
            gameState.selectedBuilding = findBuildingById(gameState.selectedBuilding.id);
            const current = gameState.selectedBuilding;
            if (current && ((wasUnderConstruction && !current.underConstruction) ||
                selectedType !== current.type || wasLocked !== current.gateLocked)) {
                showBuildingActions(current);
                updateSelectionInfo();
            } else if (!current && selected?.wallFootprint) {
                clearBuildingSelection();
            }
        }
        relinkSnapshotReferences();
        if (typeof ensurePlayerEconomy === 'function') {
            ensurePlayerEconomy('player');
            ensurePlayerEconomy('player2');
        }
        if (typeof ensureUpgradeState === 'function') {
            ensureUpgradeState('player');
            ensureUpgradeState('player2');
        }
        if (typeof syncAgeUiForLocalPlayer === 'function') syncAgeUiForLocalPlayer();
        if (state.gameOver && !wasGameOver && typeof endGame === 'function') {
            const survived = getBuildingsForPlayer('player2').some(building =>
                building.type === 'town-center' && building.health > 0);
            endGame(survived, survived ? 'Victory! The opposing command has fallen.' : 'Defeat! Your empire has fallen!');
        }
    }

    // The rows a guest holds, per list, so that a change can name only the fields that moved.
    function receivedRows(name, key) {
        let rows = knownRows.get(name);
        if (!rows || key) knownRows.set(name, rows = new Map());
        return rows;
    }

    // Apply one list's change: `set` brings whole rows, `patch` changed fields, `gone` ids.
    // `decode` turns a row into an entity, `fieldsOf` a patch into fields (else the row is decoded again).
    function applyEntities(name, local, change, keyframe, decode, fieldsOf, moving) {
        const key = keyframe || !!change?.whole, rows = receivedRows(name, key);
        if (!change && !key) return;
        const fresh = new Map();
        for (const row of change?.set || []) {
            rows.set(rowId(row), row);
            fresh.set(rowId(row), decode(row));
        }
        for (const patch of change?.patch || []) {
            const id = rowId(patch), row = rows.get(id);
            if (!row) { askForKeyframe(); continue; }
            if (Array.isArray(row)) {
                for (let i = 1; i < patch.length; i += 2) row[patch[i]] = patch[i + 1];
                fresh.set(id, fieldsOf ? fieldsOf(patch) : decode(row));
            } else {
                Object.assign(row, patch);
                fresh.set(id, patch);
            }
        }
        for (const id of change?.gone || []) {
            rows.delete(id);
            fresh.set(id, null);
        }
        const now = performance.now();
        for (let i = local.length - 1; i >= 0; i--) {
            const entity = local[i], fields = fresh.get(entity.id);
            if (fields === null || (key && !rows.has(entity.id))) {
                entity.target = entity.targetResource = null;
                local.splice(i, 1);
                continue;
            }
            if (!fields) continue;
            if (moving && clientGameReady && Number.isFinite(entity.x) && (fields.x !== undefined || fields.y !== undefined)) {
                const x = fields.x ?? entity.x, y = fields.y ?? entity.y;
                const teleport = (x - entity.x) ** 2 + (y - entity.y) ** 2 > 256 * 256;
                entity.__snapshotX = teleport ? x : (entity.__renderX ?? entity.x);
                entity.__snapshotY = teleport ? y : (entity.__renderY ?? entity.y);
                entity.__snapshotAt = now;
            }
            Object.assign(entity, fields);
            fresh.delete(entity.id);
        }
        for (const [id, fields] of fresh) if (fields && rows.has(id)) local.push(decode(rows.get(id)));
    }

    // Trees, resources, bridges. A new list is made whenever one comes or goes, since
    // caches elsewhere notice a change of list rather than of its contents.
    function applyWorldObjects(change, keyframe) {
        const key = keyframe || !!change?.whole, rows = receivedRows('worldObjects', key);
        if (!change && !key) return;
        const byId = new Map((gameState.worldObjects || []).filter(obj => obj.id != null).map(obj => [obj.id, obj]));
        const added = [], gone = new Set(change?.gone || []);
        const take = (id, fields) => {
            const obj = byId.get(id);
            if (obj) Object.assign(obj, fields);
            else if (rows.has(id)) { const fresh = { ...rows.get(id) }; byId.set(id, fresh); added.push(fresh); }
        };
        for (const row of change?.set || []) { rows.set(row.id, row); take(row.id, row); }
        for (const patch of change?.patch || []) {
            const row = rows.get(patch.id);
            if (!row) { askForKeyframe(); continue; }
            Object.assign(row, patch);
            take(patch.id, patch);
        }
        for (const id of gone) rows.delete(id);
        if (key) gameState.worldObjects = [...rows.keys()].map(id => byId.get(id));
        else if (added.length || gone.size) gameState.worldObjects = [...gameState.worldObjects.filter(obj => !gone.has(obj.id)), ...added];
    }

    function relinkSnapshotReferences() {
        const entityById = new Map();
        const resourceById = new Map();
        const allUnits = typeof getAllUnits === 'function' ? getAllUnits() : [...gameState.units, ...gameState.enemyUnits];
        const allBuildings = typeof getAllBuildings === 'function' ? getAllBuildings() : [...gameState.buildings, ...gameState.enemyBuildings];
        [...allUnits, ...allBuildings, ...gameState.wildlife].forEach(entity => entityById.set(entity.id, entity));
        (gameState.worldObjects || []).forEach(obj => {
            if (obj.id != null) resourceById.set(obj.id, obj);
        });
        allUnits.forEach(unit => {
            unit.target = unit.targetId ? entityById.get(unit.targetId) || null : null;
            unit.targetResource = unit.targetResourceId ? resourceById.get(unit.targetResourceId) || null : null;
        });
    }

    function sendCommand(command) {
        if (_role !== 'client' || !_connected) return;
        sendGameplayMessage({ type: 'command', ...command });
    }

    function getOwnedCommandUnits(ids, owner, predicate = null) {
        if (!Array.isArray(ids) || ids.length > GAME_CONFIG.limits.unitsPerPlayer) return [];
        return [...new Set(ids)]
            .map(id => (typeof findUnitById === 'function' ? findUnitById(id) : null))
            .filter(unit =>
                unit &&
                unit.health > 0 && unit.player === owner &&
                unit.state !== 'embarked' &&
                unit.state !== 'garrisoned' &&
                (!predicate || predicate(unit))
            );
    }

    function getOwnedCommandBuilding(id, owner) {
        const building = typeof findBuildingById === 'function' ? findBuildingById(id) : null;
        return building && building.health > 0 && building.player === owner ? building : null;
    }

    function getCommandTarget(id) {
        if (typeof findUnitById === 'function') {
            const unit = findUnitById(id);
            if (unit) return unit;
        }
        return Wildlife.find(id) || (typeof findBuildingById === 'function' ? findBuildingById(id) : null);
    }

    function issueMoveCommand(units, targetX, targetY) {
        if (!units.length || !Number.isFinite(targetX) || !Number.isFinite(targetY)) return;
        const offsets = typeof computeFormationOffsets === 'function'
            ? computeFormationOffsets(units.length, formationSpacing(units))
            : units.map(() => ({ dx: 0, dy: 0 }));
        units.forEach((unit, idx) => {
            const off = offsets[idx] || { dx: 0, dy: 0 };
            const clamped = typeof clampTargetToAllowed === 'function'
                ? clampTargetToAllowed(unit, targetX + off.dx, targetY + off.dy)
                : { x: targetX + off.dx, y: targetY + off.dy };
            const free = typeof getAvailablePosition === 'function'
                ? getAvailablePosition(clamped.x, clamped.y, 15)
                : clamped;
            if (typeof setUnitDestination === 'function') {
                if (!setUnitDestination(unit, free.x, free.y)) return;
            } else {
                unit.state = 'moving';
                unit.targetX = free.x;
                unit.targetY = free.y;
            }
            unit.target = null;
            unit.targetResource = null;
            unit.autoDefensePost = null;
        });
    }

    function getWorldObjectById(id) {
        if (id == null) return null;
        return (gameState.worldObjects || []).find(item => item.id === id) || null;
    }

    function issueGatherCommand(units, resource) {
        if (!units.length || !resource || resource.type !== 'resource' || resource.amount <= 0) return;
        const offsets = typeof computeFormationOffsets === 'function'
            ? computeFormationOffsets(units.length, formationSpacing(units))
            : units.map(() => ({ dx: 0, dy: 0 }));
        units.forEach((unit, idx) => {
            const off = offsets[idx] || { dx: 0, dy: 0 };
            if (unit.type === 'villager') {
                unit.state = 'gathering';
                unit.targetResource = resource;
                unit.gatherType = resource.resourceType;
                unit.gatherStartTime = null;
                unit.gatheredAmount = 0;
                unit.gatherPath = null;
                unit.gatherPathTimer = 0;
                unit.gatherPathFailed = false;
                unit.gatherPathFailCount = 0;
                unit.gatherPathRetryDelay = 0;
                unit.gatherOffset = { dx: off.dx, dy: off.dy };
                unit.workSpotOf = unit.closedResources = null;
            } else {
                const tx = resource.x + resource.width / 2 + off.dx;
                const ty = resource.y + resource.height / 2 + off.dy;
                const clamped = typeof clampTargetToAllowed === 'function'
                    ? clampTargetToAllowed(unit, tx, ty)
                    : { x: tx, y: ty };
                if (typeof setUnitDestination === 'function') setUnitDestination(unit, clamped.x, clamped.y);
                unit.target = null;
                unit.targetResource = null;
            }
        });
    }

    function executeRemoteCommand(command, remoteId = null) {
        if (!gameState.ui.hasStarted || gameState.gameOver || !remoteOwners.has(remoteId)) return;
        const owner = getRemoteOwner(remoteId);
        if (!owner) {
            console.warn('[MP] Ignoring remote command without an assigned player slot:', command.action);
            return;
        }
        const validPoint = (x, y) => Number.isFinite(x) && Number.isFinite(y) &&
            x >= 0 && x < GAME_CONFIG.world.width && y >= 0 && y < GAME_CONFIG.world.height;

        switch (command.action) {
            case 'MOVE': {
                if (!validPoint(command.targetX, command.targetY)) break;
                const units = getOwnedCommandUnits(command.unitIds, owner);
                issueMoveCommand(units, command.targetX, command.targetY);
                break;
            }

            case 'ATTACK': {
                const attackers = getOwnedCommandUnits(command.unitIds, owner);
                const target = getCommandTarget(command.targetId);
                if (attackers.length && target?.health > 0 && target.state !== 'embarked' && target.state !== 'garrisoned' &&
                    (!lan || canFactionSeeEntity(owner, target)) && typeof assignAttackTarget === 'function') {
                    attackers
                        .filter(unit => typeof areHostile !== 'function' || areHostile(unit, target))
                        .forEach(unit => assignAttackTarget(unit, target));
                }
                break;
            }

            case 'BOMBARD': {
                if (!validPoint(command.targetX, command.targetY)) break;
                const ships = getOwnedCommandUnits(command.unitIds, owner, unit => unit.type === 'warship');
                ships.forEach(unit => assignBombardment(unit, command.targetX, command.targetY));
                break;
            }

            case 'BUILD': {
                if (!validPoint(command.x, command.y) || typeof command.buildingType !== 'string' ||
                    !Object.hasOwn(GAME_CONFIG.buildings, command.buildingType) ||
                    (lan && !LAN_BUILDINGS.has(command.buildingType))) break;
                if (command.buildingType === 'lift') {
                    if (!Lifts.build(owner, getOwnedCommandUnits(command.workerIds, owner, unit => unit.type === 'villager').map(unit => unit.id),
                        command.x, command.y)) sendRelayMessage({ type: 'lift-order-rejected' }, remoteId);
                    break;
                }
                if (
                    typeof canPlaceBuilding === 'function' &&
                    typeof placeBuilding === 'function' &&
                    canPlaceBuilding(command.buildingType, command.x, command.y)
                ) {
                    placeBuilding(command.buildingType, command.x, command.y, {
                        owner,
                        workerIds: getOwnedCommandUnits(command.workerIds, owner, unit => unit.type === 'villager')
                            .slice(0, GAME_CONFIG.construction.maxWorkers).map(unit => unit.id)
                    });
                }
                break;
            }

            case 'BUILD_WALL': {
                if (!lan || !validPoint(command.x, command.y) || !validPoint(command.startX, command.startY)) break;
                const workers = getOwnedCommandUnits(command.workerIds, owner, unit => unit.type === 'villager');
                if (!placeWallRun({ x: command.startX, y: command.startY }, { x: command.x, y: command.y },
                    workers.map(worker => worker.id), owner)) sendRelayMessage({ type: 'wall-order-rejected' }, remoteId);
                break;
            }

            case 'WALL_GATE': {
                if (!lan || (command.upgrade !== undefined && typeof command.upgrade !== 'string')) break;
                const building = getOwnedCommandBuilding(command.buildingId, owner);
                if (!configureWallGate(building, owner, command)) sendRelayMessage({ type: 'wall-order-rejected' }, remoteId);
                break;
            }

            case 'ASSIGN_BUILDERS': {
                const building = getOwnedCommandBuilding(command.buildingId, owner);
                const workers = getOwnedCommandUnits(command.unitIds, owner, unit => unit.type === 'villager');
                if (building && (building.underConstruction || canRepairBuilding(building)) && workers.length && typeof assignWorkersToConstruction === 'function') {
                    assignWorkersToConstruction(building, workers);
                }
                break;
            }

            case 'RALLY': {
                const building = getOwnedCommandBuilding(command.buildingId, owner);
                if (building && !building.wallFootprint && validPoint(command.targetX, command.targetY)) {
                    building.rallyPoint = { x: command.targetX, y: command.targetY };
                }
                break;
            }

            case 'TRAIN': {
                const building = getOwnedCommandBuilding(command.buildingId, owner);
                if (building && typeof trainUnit === 'function') trainUnit(command.unitType, building);
                break;
            }

            case 'CANCEL_TRAIN': {
                cancelTraining(getOwnedCommandBuilding(command.buildingId, owner), command.index, command.unitType);
                break;
            }

            case 'STOP':
                haltUnits(getOwnedCommandUnits(command.unitIds, owner));
                break;

            case 'RESEARCH': {
                const building = getOwnedCommandBuilding(command.buildingId, owner);
                if (building && typeof command.upgradeId === 'string' && Object.hasOwn(GAME_UPGRADES, command.upgradeId)) {
                    startResearchUpgrade(command.upgradeId, building);
                }
                break;
            }

            case 'AGE_UP':
                if (typeof advanceAgeForPlayer === 'function') advanceAgeForPlayer(owner);
                break;

            case 'GATHER': {
                const gatherers = getOwnedCommandUnits(command.unitIds, owner);
                const resource = getWorldObjectById(command.resourceId);
                if (resource && (!lan || canFactionSeeEntity(owner, resource, false))) issueGatherCommand(gatherers, resource);
                break;
            }

            case 'EMBARK': {
                const transport = getOwnedCommandUnits([command.transportId], owner, unit =>
                    typeof isTransport === 'function' && isTransport(unit)
                )[0];
                const units = getOwnedCommandUnits(command.unitIds, owner, unit =>
                    typeof canEmbark !== 'function' || canEmbark(unit)
                );
                if (transport && units.length && typeof embarkUnitsNearTransport === 'function') {
                    embarkUnitsNearTransport(units, transport);
                }
                break;
            }

            case 'DISEMBARK': {
                const transport = getOwnedCommandUnits([command.transportId], owner, unit =>
                    typeof isTransport === 'function' && isTransport(unit)
                )[0];
                if (transport && transport.cargo?.length && validPoint(command.targetX, command.targetY)) {
                    const clamped = typeof clampTargetToAllowed === 'function'
                        ? clampTargetToAllowed(transport, command.targetX, command.targetY)
                        : { x: command.targetX, y: command.targetY };
                    if (typeof setUnitDestination === 'function') setUnitDestination(transport, clamped.x, clamped.y);
                    transport._pendingDisembark = true;
                }
                break;
            }

            case 'GARRISON': {
                const tower = getOwnedCommandBuilding(command.buildingId, owner);
                if (lan && tower?.type === 'defenseTower') assignTowerCrew(tower, getOwnedCommandUnits(command.unitIds, owner));
                break;
            }

            case 'UNGARRISON': {
                const tower = getOwnedCommandBuilding(command.buildingId, owner);
                if (lan && tower?.type === 'defenseTower') releaseDefenseTowerCrew(tower);
                break;
            }

            default:
                console.warn('[MP] Unknown command action:', command.action);
        }
    }

    function startBroadcasting() {
        if (snapshotInterval) return;
        snapshotInterval = setInterval(() => {
            if (_role !== 'host' || !_connected) return;
            const now = performance.now();
            if (lastSnapshotSent - lastSnapshotAck >= 2 && now - lastSnapshotSentAt < 1000) return;
            if (hasOpenDataChannel()) {
                if ([...dataChannels.values()].some(channel => channel.readyState === 'open' &&
                    channel.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES)) return;
            } else if (ws?.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES) return;
            try {
                const mode = keyframeWanted || !sentState || now - lastKeyframeAt >= KEYFRAME_MS ? 'full'
                    : now - lastRefreshAt >= REFRESH_MS ? 'refresh' : 'delta';
                const { state, next } = encodeState(captureState(), mode);
                const sent = sendGameplayMessage({
                    type: 'state-snapshot',
                    state
                });
                if (sent) {
                    sentState = next;
                    if (state.key) {
                        keyframeWanted = false;
                        lastKeyframeAt = now;
                    }
                    if (mode !== 'delta') lastRefreshAt = now;
                    lastSnapshotSent = state.sequence;
                    lastSnapshotWasFinal = state.gameOver;
                    lastSnapshotSentAt = now;
                }
            } catch (err) {
                console.error('[MP] Failed to send snapshot:', err);
            }
        }, TICK_MS);
    }

    function stopBroadcasting() {
        if (snapshotInterval) {
            clearInterval(snapshotInterval);
            snapshotInterval = null;
        }
    }

    function createGameStartPayload() {
        return {
            type: 'game-start',
            state: encodeState(captureState(), 'full').state
        };
    }

    function sendGameStartPayload(targetId = null) {
        console.log('[MP] Sending game-start to client...');
        return sendGameplayMessage(createGameStartPayload(), {
            targetId,
            alwaysRelay: true
        });
    }

    function startGameStartRetries(targetId = null) {
        if (gameStartRetryInterval) return;
        gameStartRetryCount = 0;
        gameStartRetryInterval = setInterval(() => {
            if (_role !== 'host' || !_connected) {
                stopGameStartRetries();
                return;
            }
            const allAcked = [...roomPeerIds].every(id => startAcks.has(id));
            if (allAcked || gameStartRetryCount >= START_RETRY_LIMIT) {
                stopGameStartRetries();
                return;
            }
            gameStartRetryCount += 1;
            sendGameStartPayload(targetId);
        }, START_RETRY_MS);
    }

    function sendGameStartToPeerIfRunning(remoteId) {
        if (_role !== 'host' || !remoteId || !gameState.ui?.hasStarted) return;
        startAcks.delete(remoteId);
        keyframeWanted = true;
        sendGameStartPayload(remoteId);
        startGameStartRetries(remoteId);
        startBroadcasting();
    }

    function broadcastGameStart() {
        updateConnectedFlag();
        if (_role !== 'host' || !_connected) return;
        startAcks.clear();
        keyframeWanted = true;
        sendGameStartPayload();
        startGameStartRetries();
        startBroadcasting();
    }

    return Object.freeze({
        connect,
        disconnect,
        sendCommand,
        broadcastGameStart,
        startBroadcasting,
        stopBroadcasting,
        updateClient,
        canStartLanMatch,
        lockLanMatch,
        updateLanSetup,
        applyLanLineup,

        get role() { return _role; },
        get isLan() { return lan; },
        get lanLobby() { return lanLobby; },
        get connected() { return _connected; },
        get playerId() { return _playerId; },
        get roomId() { return _roomId; },
        get signalUrl() { return _signalUrl; },
        get isHost() { return _role === 'host'; },
        get isClient() { return _role === 'client'; },
        get isMultiplayer() { return _role !== null; }
    });
})();
