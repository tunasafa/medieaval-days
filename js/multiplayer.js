/**
 * Medieval Days client-side multiplayer networking.
 *
 * Architecture: WebRTC data channels with WebSocket room relay fallback.
 * - The host runs the simulation and sends snapshots.
 * - WebRTC is preferred when the direct data channel opens. Orders, confirmations and full
 *   copies travel on a reliable channel; the frequent updates on one that never waits for a
 *   lost packet, since each update builds on one the guest confirmed and so stands without
 *   any it missed.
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
    // Guest: updates waiting for the next frame, in order, the last one applied, and whether the
    // world it holds went wrong so that only a full copy will do.
    let pendingStates = [];
    let keyframeNeeded = false;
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
    // Host: the last update sent in full (`sentLatest`), and what each update before it changed
    // (`sentSteps`, oldest first), so that a new one can carry every change since whichever
    // update the guest last confirmed.
    let sentLatest = null;
    let sentSteps = [];
    // A full copy sent because the guest had nothing to build on (or asked), not yet confirmed:
    // until it is, updates build on it, as the guest will take nothing else meanwhile.
    let awaitedKey = null;
    let awaitedKeyRoad = null;
    let keyframeWanted = true;
    let lastKeyframeAt = -Infinity;
    let lastRefreshAt = -Infinity;

    const peers = new Map();
    const dataChannels = new Map();
    const stateChannels = new Map();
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
    const STATE_CHANNEL_LABEL = 'medieval-days-state';
    // Updates the host sends ahead of the guest's confirmations (0.4 s of them), before it slows
    // to one a second for a guest that stopped taking them; and how far back an update may build.
    const MAX_UNCONFIRMED = 6;
    const MAX_STEPS = 45;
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
    const LAN_BUILDINGS = new Set(['house', 'farm', 'shrine', 'barracks', 'archeryRange', 'stable', 'craftery', 'blacksmith', 'university', 'navy', 'bridge', 'defenseTower', 'lift']);
    // Compact snapshots share this field order instead of repeating keys per unit.
    const UNIT_SNAPSHOT_FIELDS = ['id', 'type', 'player', 'faction', 'x', 'y', 'health',
        'maxHealth', 'state', 'gatherType', 'gatheredAmount', 'targetX', 'targetY',
        'targetId', 'targetResourceId', 'buildTargetId', 'rallyPoint', 'isSelected', 'anim', 'cargo', 'way', 'heading', 'blessing', 'curse', 'cart', 'catch'];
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

    // The online server sleeps after a quiet spell (Render's free plan) and takes up to a minute
    // to wake. Asking for its health page wakes it: done as soon as someone looks at online play,
    // and awaited before joining a room, so the room is not given up on while it wakes.
    const WAKE_TIMEOUT_MS = 90000;
    const AWAKE_FOR_MS = 5 * 60000;
    let wakeRequest = null;
    let awake = { url: '', at: -Infinity };

    function healthUrl(signalUrl) {
        try {
            const url = new URL(normalizeSignalUrl(signalUrl));
            url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
            url.pathname = '/healthz';
            url.search = url.hash = '';
            return url.href;
        } catch {
            return null;
        }
    }

    // Resolves true once the server answered, false if it could not be reached; never rejects.
    function wake(signalUrl) {
        const url = healthUrl(signalUrl);
        if (!url || typeof fetch !== 'function') return Promise.resolve(false);
        if (awake.url === url && performance.now() - awake.at < AWAKE_FOR_MS) return Promise.resolve(true);
        if (wakeRequest?.url === url) return wakeRequest.promise;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = setTimeout(() => controller?.abort(), WAKE_TIMEOUT_MS);
        const promise = fetch(url, { cache: 'no-store', mode: 'no-cors', signal: controller?.signal })
            .then(() => {
                awake = { url, at: performance.now() };
                return true;
            }, () => false)
            .finally(() => {
                clearTimeout(timer);
                if (wakeRequest?.promise === promise) wakeRequest = null;
            });
        wakeRequest = { url, promise };
        return promise;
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
                preset: optionsOrHost.preset,
                alliance: optionsOrHost.alliance,
                computers: optionsOrHost.computers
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
    function updateLanSetup(setup) {
        if (!lan || _role !== 'host' || lanLobby?.started || lanLobby?.civilizations?.player2) return false;
        return sendSignalServerMessage({ type: 'lan-setup', ...setup });
    }

    function applyLanLineup(lobby) {
        if (!lobby?.started || !LAN_RULES.isValidLineup(lobby.civilizations)) {
            throw new Error('LAN requires two different civilizations.');
        }
        gameState.matchMode = 'lan';
        gameState.civilizations = { ...lobby.civilizations };
        const rivals = lobby.computers || 0;
        for (const [i, id] of LAN_RULES.rivalsOf(lobby.civilizations, rivals).entries()) gameState.civilizations[GAME_CONFIG.enemyFactions[i + 1].id] = id;
        gameState.sides = alliedSides(lobby.alliance, rivals);
        GAME_CONFIG.world.enemyCount = 1 + rivals;
        GAME_CONFIG.world.numPlayers = 2 + rivals;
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
        for (const channel of [dataChannels.get(remoteId), stateChannels.get(remoteId)]) {
            if (!channel) continue;
            channel.onopen = null;
            channel.onmessage = null;
            channel.onclose = null;
            channel.onerror = null;
            if (channel.readyState === 'open' || channel.readyState === 'connecting') channel.close();
        }
        dataChannels.delete(remoteId);
        stateChannels.delete(remoteId);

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
        sentLatest = null;
        sentSteps = [];
        awaitedKey = awaitedKeyRoad = null;
        keyframeWanted = true;
        lastKeyframeAt = lastRefreshAt = -Infinity;
        forgetReceivedRows();
        if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.resetRemoteShots();
        for (const remoteId of [...peers.keys()]) closePeer(remoteId);
        for (const remoteId of [...dataChannels.keys(), ...stateChannels.keys()]) closePeer(remoteId);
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
            // Online, the server is woken first; the time to join counts from when it answers.
            // Given up (cancelled, or another room tried) while it wakes: nothing more to do.
            if (lan) return openSignalSocket(options);
            const slow = setTimeout(() => {
                if (connectReject === reject) emitStatus('Waking the online server. After a quiet spell this takes up to a minute…');
            }, 1500);
            wake(_signalUrl).then(() => {
                clearTimeout(slow);
                if (connectReject === reject) openSignalSocket(options);
            });
        });
    }

    function openSignalSocket(options) {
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
                ...(lan ? { protocolVersion: LAN_RULES.protocolVersion, civilization: options.civilization, preset: options.preset, alliance: options.alliance, computers: options.computers } : {})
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
    }

    // Quit game: the other player is told, and nothing of this match is sent or taken in from here on.
    // By both roads, since the page closes soon after. True if there was anybody to tell.
    let matchClosed = false, quitHeard = false;
    function quitMatch() {
        if (!_connected || matchClosed || gameState.gameOver) return false;
        sendGameplayMessage(_role === 'host' ? { type: 'host-quit' } : { type: 'command', action: 'QUIT' }, { alwaysRelay: true });
        matchClosed = true;
        stopBroadcasting();
        return true;
    }

    function disconnect(options = {}) {
        const quiet = !!options.quiet;
        manualDisconnect = true;
        matchClosed = false;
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
                if (!gameState.gameOver && !quitHeard) showMultiplayerNotice('Friend left the multiplayer room.');
                quitHeard = false;
                break;

            case 'host-disconnected':
                if (lan && !gameState.ui?.hasStarted && !gameStartInProgress) disconnect({ quiet: true });
                else {
                    closeAllPeers();
                    lanLobby = null;
                }
                emitStatus('Host disconnected.', 'error');
                if (!gameState.gameOver) showMultiplayerNotice('Host disconnected. Game cannot continue.');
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
                if (event.channel.label === STATE_CHANNEL_LABEL) registerStateChannel(remoteId, event.channel);
                else registerDataChannel(remoteId, event.channel);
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
            registerStateChannel(remoteId, peer.createDataChannel(STATE_CHANNEL_LABEL, { ordered: false, maxRetransmits: 0 }));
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

    // The updates' own channel: nothing in it is resent, and nothing waits for what went before.
    // Only updates are taken from it; should it fail, they go on the reliable channel instead.
    function registerStateChannel(remoteId, channel) {
        stateChannels.set(remoteId, channel);
        channel.onmessage = event => {
            let message;
            try {
                message = JSON.parse(event.data);
            } catch (err) {
                return;
            }
            if (message?.type === 'state-snapshot') handleDataMessage(message, remoteId);
        };
        channel.onclose = () => {
            if (stateChannels.get(remoteId) === channel) stateChannels.delete(remoteId);
        };
    }

    function sendDataMessage(message, targetId = null, reliableOnly = false) {
        let payload = null;
        let sent = false;
        const update = message.type === 'state-snapshot' && !message.state?.key && !reliableOnly;
        for (const [remoteId, reliable] of dataChannels.entries()) {
            if (targetId != null && String(remoteId) !== String(targetId)) continue;
            if (reliable.readyState !== 'open') continue;
            const fast = update ? stateChannels.get(remoteId) : null;
            const channel = fast?.readyState === 'open' && fast.bufferedAmount <= MAX_SNAPSHOT_BUFFERED_BYTES ? fast : reliable;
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
                if (_role === 'client' && !matchClosed) receiveSnapshot(message.state);
                break;

            case 'host-quit':
                if (_role !== 'client' || matchClosed || gameState.gameOver || !gameState.ui.hasStarted) break;
                matchClosed = true;
                pendingStates = [];
                Goals.quit('player');
                break;

            case 'snapshot-ack':
                // A guest whose world went wrong asks for everything again; one copy on its way
                // (sent within the second) is answer enough.
                if (_role === 'host' && message.resync && (awaitedKey === null || performance.now() - lastKeyframeAt > 1000)) keyframeWanted = true;
                if (_role === 'host' && Number.isSafeInteger(message.sequence) &&
                    message.sequence > lastSnapshotAck && message.sequence <= lastSnapshotSent) {
                    lastSnapshotAck = message.sequence;
                    if (awaitedKey !== null && lastSnapshotAck >= awaitedKey) awaitedKey = awaitedKeyRoad = null;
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
        keyframeNeeded = false;
        lastAppliedSnapshot = -1;
        knownRows.clear();
    }

    // The world the guest holds went wrong (or it is too far behind): ask for a full copy, and
    // take nothing else until it comes. Asked again now and then, should the copy go astray.
    function askForKeyframe() {
        keyframeNeeded = true;
        pendingStates = [];
        const now = performance.now();
        if (now - keyframeAskedAt < 700) return;
        keyframeAskedAt = now;
        sendGameplayMessage({ type: 'snapshot-ack', sequence: lastAppliedSnapshot, resync: true });
    }

    // Each update names its base, an update the guest confirmed, and carries every change since
    // it: so it applies to the world as of the base or any later update. An update missed on the
    // way costs nothing (the next one covers it), and one that comes late is simply dropped.
    function receiveSnapshot(state) {
        if (!state) return;
        const sequence = Number.isSafeInteger(state.sequence) ? state.sequence : null;
        if (state.key) {
            // A full copy overtaken by later updates has nothing new, unless one was asked for.
            if (sequence !== null && sequence <= lastReceivedSnapshot && !keyframeNeeded) return;
            pendingStates = [state];
            keyframeNeeded = false;
        } else {
            if (keyframeNeeded) return askForKeyframe();
            if (sequence === null || sequence <= lastReceivedSnapshot) return;
            const holding = pendingStates.length ? pendingStates.at(-1).sequence : lastAppliedSnapshot;
            if (!Number.isSafeInteger(state.base) || state.base > holding) return askForKeyframe();
            pendingStates.push(state);
        }
        if (sequence !== null) lastReceivedSnapshot = sequence;
        if (pendingStates.length > MAX_PENDING_STATES) return askForKeyframe();
        if (clientGameReady && gameState.gameOver && !gameStartInProgress) updateClient();
    }

    function applyPendingStates() {
        if (!pendingStates.length) return;
        const states = pendingStates;
        pendingStates = [];
        let applied = null;
        for (const state of states) {
            deserializeState(state);
            // It went wrong: confirm nothing, and wait for the full copy asked for.
            if (keyframeNeeded) return;
            if (Number.isSafeInteger(state.sequence)) applied = state.sequence;
        }
        if (applied !== null) {
            lastAppliedSnapshot = applied;
            sendGameplayMessage({ type: 'snapshot-ack', sequence: applied });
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
        // A repeat of the start while the first is being set up: the host follows every start with
        // a full update of its own, which is the one to build on (a start's own copy is not
        // remembered by the host, so later updates cannot build on it).
        if (gameStartInProgress) return;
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
                p2CurrentAge: gameState.p2CurrentAge || 'Hearth Days',
                p2Upgrades: gameState.p2Upgrades || null,
                p2Modifiers: gameState.p2Modifiers || null,
                p2Faith: Faith.snapshot('player2'),
                p2Witch: Witch.snapshot('player2'),
                villages: Villages.snapshot('player2'),
                goal: Goals.snapshot(),
                sides: gameState.sides || null,
                gifts: gameState.gifts?.player2 ? { player2: gameState.gifts.player2 } : null,
                outcome: gameState.outcome || null,
                ...Ways.snapshot(visible)
            },
            gameTime: gameState.gameTime,
            gameOver: gameState.gameOver,
            soundEvents: typeof SFX !== 'undefined' ? SFX.guestSounds() : undefined,
            projectileShots: ProjectileSystem.serializeShots(visible, lan),
            navalImpacts: ProjectileSystem.serializeNavalImpacts(visible),
            miracles: (gameState.miracles || []).filter(visible),
            storms: Storms.snapshot(),
            droughts: Droughts.snapshot(),
            bolts: (gameState.bolts || []).filter(visible)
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
    // The fields of `row` (frozen: `now`) that differ in any of `versions`, in the same shape.
    function patchFromAny(versions, row, now) {
        if (Array.isArray(row)) {
            const patch = [row[0]];
            for (let i = 1; i < row.length; i++) if (versions.some(version => version[i] !== now[i])) patch.push(i, row[i]);
            return patch.length > 1 ? patch : null;
        }
        let patch = null;
        for (const key in now) if (versions.some(version => version[key] !== now[key])) (patch ||= { id: row.id })[key] = row[key];
        return patch;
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

    // The updates from `base` on, oldest first, when every one of them is still known.
    function stepsSince(base) {
        if (!sentLatest || !Number.isSafeInteger(base) || base > sentLatest.sequence) return null;
        if (base === sentLatest.sequence) return [];
        const first = sentSteps.findIndex(step => step.from === base);
        return first < 0 || sentSteps.length - first >= MAX_STEPS ? null : sentSteps.slice(first);
    }

    // 'full' holds everything and stands alone; 'refresh' sends the REFRESHED_LISTS whole;
    // 'delta' every change since the update the guest last confirmed. A whole list carries
    // `whole: true`. A row the guest may hold in several versions (from the base or any later
    // update) is sent with every field that differs from any of them, or whole if it may lack it.
    // Nothing is remembered until `rememberSent(next)`: an update not sent leaves no trace.
    function encodeState(current, mode) {
        const sequence = ++snapshotSequence, previous = sentLatest;
        const latest = { sequence, lists: {}, settings: {} };
        const step = { from: previous?.sequence ?? null, sequence, lists: {}, settings: new Set() };
        // What changed since the last update sent; a row that did not keeps its very picture.
        for (const name of SNAPSHOT_LISTS) {
            const before = previous?.lists[name], after = new Map(), changed = new Map();
            for (const row of current.lists[name]) {
                const id = rowId(row), sent = before?.get(id);
                let now = freezeRow(row);
                if (sent && !rowPatch(sent, row, now)) now = sent;
                else changed.set(id, sent ?? null);
                after.set(id, now);
            }
            if (before) for (const [id, sent] of before) if (!after.has(id)) changed.set(id, sent);
            latest.lists[name] = after;
            step.lists[name] = changed;
        }
        for (const [key, value] of Object.entries(current.settings)) {
            latest.settings[key] = JSON.stringify(value ?? null);
            if (previous?.settings[key] !== latest.settings[key]) step.settings.add(key);
        }

        const base = awaitedKey !== null && lastSnapshotAck < awaitedKey ? awaitedKey : lastSnapshotAck;
        const since = mode === 'full' || !previous ? null : stepsSince(base);
        const steps = since && [...since, step];
        const state = { sequence, base: steps ? base : null, key: !steps, lists: {},
            gameTime: current.gameTime, gameOver: current.gameOver, soundEvents: current.soundEvents,
            projectileShots: current.projectileShots, navalImpacts: current.navalImpacts, miracles: current.miracles, storms: current.storms, droughts: current.droughts, bolts: current.bolts };
        for (const name of SNAPSHOT_LISTS) {
            const rows = current.lists[name];
            if (!steps || (mode === 'refresh' && REFRESHED_LISTS.has(name))) {
                state.lists[name] = { whole: true, set: rows };
                continue;
            }
            const touched = new Set();
            for (const { lists } of steps) for (const id of lists[name].keys()) touched.add(id);
            if (!touched.size) continue;
            const after = latest.lists[name], change = {}, byId = new Map();
            const add = (part, value) => (change[part] ||= []).push(value);
            for (const row of rows) { const id = rowId(row); if (touched.has(id)) byId.set(id, row); }
            for (const id of touched) {
                // The versions the guest may hold, walking back from the newest.
                const held = [];
                let value = after.get(id);
                for (let k = steps.length - 1; k >= 0; k--) {
                    if (steps[k].lists[name].has(id)) value = steps[k].lists[name].get(id);
                    held.push(value ?? null);
                }
                const now = after.get(id);
                if (!now) {
                    if (held.some(Boolean)) add('gone', id);
                } else if (name === 'resourceAmounts' || held.some(version => !version)) {
                    add('set', byId.get(id));
                } else {
                    const patch = patchFromAny(held, byId.get(id), now);
                    if (patch) add('patch', patch);
                }
            }
            if (Object.keys(change).length) state.lists[name] = change;
        }
        const changedSettings = new Set();
        if (steps) for (const { settings } of steps) for (const key of settings) changedSettings.add(key);
        for (const [key, value] of Object.entries(current.settings)) if (!steps || changedSettings.has(key)) state[key] = value;
        return { state, next: { latest, step: previous ? step : null } };
    }

    // The update went out: it is the new latest, and its changes join the history, which keeps
    // only what an update built on the guest's last confirmation still needs.
    function rememberSent({ latest, step }) {
        sentLatest = latest;
        if (step) sentSteps.push(step);
        else sentSteps = [];
        const confirmed = sentSteps.findIndex(entry => entry.from === lastSnapshotAck);
        if (confirmed > 0) sentSteps.splice(0, confirmed);
        else if (confirmed < 0) sentSteps = sentSteps.filter(entry => entry.sequence > lastSnapshotAck);
        if (sentSteps.length > MAX_STEPS) sentSteps.splice(0, sentSteps.length - MAX_STEPS);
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
            blessing: Faith.blessingOf(unit),
            curse: Witch.marks(unit),
            cart: Carts.levelOf(unit) || null,
            catch: Fishing.snapshot(unit),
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
            crop: Farms.snapshot(building),
            crafts: Farms.isFarm(building) ? Crafts.levelOf('plough', building) : building.underConstruction ? Crafts.levelOf('building', building) : undefined,
            curse: Witch.marks(building),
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
        if (state.p2Faith) (gameState.faith ||= {}).player2 = state.p2Faith;
        if (state.villages) gameState.villages = state.villages;
        if ('goal' in state) gameState.goal = state.goal;
        if ('sides' in state) gameState.sides = state.sides;
        if (state.gifts) gameState.gifts = state.gifts;
        if ('outcome' in state) gameState.outcome = state.outcome;
        if (state.mapTowns) gameState.mapTowns = state.mapTowns;
        for (const key in state) if (key.startsWith('way:')) Ways.receive(key, state[key]);
        if (state.p2Witch) Witch.receive('player2', state.p2Witch);
        gameState.miracles = state.miracles || [];
        gameState.storms = state.storms || [];
        gameState.droughts = state.droughts || [];
        gameState.bolts = state.bolts || [];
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
            gameState.outcome ||= { winner: null, reason: 'palaces' };
            Goals.announce();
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
            case 'QUIT':
                quitHeard = true;
                Goals.quit(owner);
                break;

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
                    canPlaceBuilding(command.buildingType, command.x, command.y, owner)
                ) {
                    placeBuilding(command.buildingType, command.x, command.y, {
                        owner,
                        workerIds: getOwnedCommandUnits(command.workerIds, owner, unit => unit.type === 'villager')
                            .slice(0, GAME_CONFIG.construction.maxWorkers).map(unit => unit.id)
                    });
                }
                break;
            }

            case 'FARM': {
                const farm = getOwnedCommandBuilding(command.buildingId, owner);
                if (Farms.ready(farm)) Farms.assign(farm, getOwnedCommandUnits(command.unitIds, owner, unit => unit.type === 'villager'));
                break;
            }

            case 'FISH': {
                if (validPoint(command.x, command.y)) Fishing.assign(getOwnedCommandUnits(command.unitIds, owner, unit => unit.type === 'villager'), command.x, command.y);
                break;
            }

            case 'PRAY': {
                const shrine = getOwnedCommandBuilding(command.buildingId, owner);
                if (Faith.isShrine(shrine)) Faith.sendToPray(shrine, getOwnedCommandUnits(command.unitIds, owner, Faith.isPriest));
                break;
            }

            case 'BLESS': {
                if (typeof command.blessing === 'string' && Object.hasOwn(BLESSINGS, command.blessing)) Faith.speak(owner, command.blessing, validPoint(command.x, command.y) ? { x: command.x, y: command.y } : null);
                break;
            }

            case 'GIVE': {
                if (Number.isSafeInteger(command.villageId)) Villages.give(owner, command.villageId);
                break;
            }

            case 'SEND_GOODS': {
                if (typeof command.good === 'string') Goals.send(owner, command.good);
                break;
            }

            case 'CURSE': {
                if (typeof command.curse === 'string' && Object.hasOwn(CURSES, command.curse) && validPoint(command.x, command.y)) Witch.bargain(owner, command.curse, { x: command.x, y: command.y });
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
            if (lastSnapshotSent - lastSnapshotAck >= MAX_UNCONFIRMED && now - lastSnapshotSentAt < 1000) return;
            if (hasOpenDataChannel()) {
                if ([...dataChannels.values()].some(channel => channel.readyState === 'open' &&
                    channel.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES)) return;
            } else if (ws?.bufferedAmount > MAX_SNAPSHOT_BUFFERED_BYTES) return;
            try {
                const wanted = keyframeWanted || !sentLatest;
                const mode = wanted || now - lastKeyframeAt >= KEYFRAME_MS ? 'full'
                    : now - lastRefreshAt >= REFRESH_MS ? 'refresh' : 'delta';
                const { state, next } = encodeState(captureState(), mode);
                const message = { type: 'state-snapshot', state };
                // Built on a copy still on its way: sent reliably by the same road after it, so
                // as not to overtake it (the direct road may open while it travels by the relay).
                const following = state.base !== null && state.base === awaitedKey;
                let road = null;
                if (following && awaitedKeyRoad === 'relay') road = sendRelayMessage(message) ? 'relay' : null;
                else if (sendDataMessage(message, null, following)) road = 'direct';
                else if (sendRelayMessage(message)) road = 'relay';
                if (road) {
                    rememberSent(next);
                    if (state.key) {
                        // A copy sent for want of anything to build on is awaited; the minute's routine one is not.
                        if (wanted || mode !== 'full') {
                            awaitedKey = state.sequence;
                            awaitedKeyRoad = road;
                        }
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
        wake,
        disconnect,
        sendCommand,
        broadcastGameStart,
        startBroadcasting,
        stopBroadcasting,
        updateClient,
        quitMatch,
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
