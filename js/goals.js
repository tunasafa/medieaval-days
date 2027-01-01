// What wins the match, and who stands with whom.
//   palaces   bring down every rival palace. This always wins, whatever else was chosen
//   hill      keep soldiers on the Moot Hill, alone, until the clock is full
//   villages  be the friend of more than half the free villages until the clock is full
//   renown    the most renown when time runs out
// Allies share a side (`gameState.sides`, js/utilities.js): one clock, one renown, one victory.
// Only the host reckons; a guest is told how things stand. Settings: `goals` in js/config.js.

const HOLD = { reach: 430, takes: 6000 };       // how near the pole soldiers stand, and how long until the flag is theirs
const RENOWN = { palace: 40, building: 6, wall: 1, strong: 3, soldier: 2, worker: 1, days: 15, friend: 1, friendEvery: 20000 };
const GIFT = 100;

// Who stands together, or null when everybody stands alone. `rivals` is the number of computer kingdoms.
function alliedSides(alliance, rivals) {
    if (!rivals || !['friends', 'versus'].includes(alliance)) return null;
    const sides = { player: 'friends', player2: 'friends' };
    if (alliance === 'versus') for (const { id } of GAME_CONFIG.enemyFactions) sides[id] = 'rivals';
    return sides;
}

const Goals = (() => {
    const clock = () => gameState.gameTime || 0;
    const goal = () => gameState.goal;
    const kind = () => goal()?.kind || 'palaces';
    const isSoldier = unit => unit.type !== 'villager' && unit.type !== 'priest' && !GAME_CONFIG.units[unit.type]?.vessel;
    // Whoever quits a match has lost it: their palaces no longer count, unless an ally fights on.
    const quitters = new Set();
    const palaces = () => getAllBuildings().filter(building => building.type === 'town-center' && building.health > 0 && !quitters.has(building.player));
    const standing = () => [...new Set(palaces().map(sideOf))];
    const membersOf = side => ['player', 'player2', ...GAME_CONFIG.enemyFactions.map(({ id }) => id)].filter(id => sideOf(id) === side);

    // ---- Setting up ----
    const read = (choice, table, fallback) => typeof choice === 'string' && Object.hasOwn(table, choice) ? choice : fallback;
    function describe(kindOf, length) {
        const { note, need } = GAME_CONFIG.goals[kindOf];
        return note.replace('{n}', need?.[length]);
    }
    function choose(wanted, wantedLength) {
        const chosen = read(wanted, GAME_CONFIG.goals, GAME_CONFIG.defaultGoal), length = read(wantedLength, GAME_CONFIG.matchLengths, 'normal'), minutes = GAME_CONFIG.goals[chosen].need?.[length];
        gameState.goal = { kind: chosen, length, need: minutes ? minutes * 60000 : 0, held: {}, renown: {}, holder: null, taker: null, taking: 0, site: null };
        gameState.outcome = null;
        quitters.clear();
    }

    // The hill lies as near the middle and as fair to every town as the land allows, on open ground.
    function settle() {
        const own = goal();
        if (own?.kind !== 'hill' || !Terrain.active()) return;
        const { towns } = Terrain.data, { width, height } = GAME_CONFIG.world;
        let best = null, least = Infinity;
        for (let i = 0; i < 5000; i++) {
            const loose = i / 5000, x = width / 2 + (Math.random() - 0.5) * width * (0.2 + 0.6 * loose), y = height / 2 + (Math.random() - 0.5) * height * (0.2 + 0.6 * loose);
            const ways = towns.map(town => Math.hypot(town.x - x, town.y - y)), nearest = Math.min(...ways);
            if (nearest < 2000) continue;
            const abroad = towns.filter(town => !Terrain.sameLand(town.x, town.y, x, y)).length;
            const worth = Math.max(...ways) - nearest + Math.hypot(x - width / 2, y - height / 2) * 0.4 + abroad * 2500;
            if (worth >= least || !Terrain.isReachable(x, y) || !isRectOnLand(x - 240, y - 240, 480, 480)) continue;
            if (![0, 1, 2, 3, 4, 5, 6, 7, 8].every(k => { const a = k * Math.PI / 4, r = k === 8 ? 0 : 210; return Terrain.isReachable(x + Math.cos(a) * r, y + Math.sin(a) * r) && Terrain.unworked(x + Math.cos(a) * r, y + Math.sin(a) * r); })) continue;
            if (Math.abs(Terrain.elevation(x - 170, y) - Terrain.elevation(x + 170, y)) + Math.abs(Terrain.elevation(x, y - 170) - Terrain.elevation(x, y + 170)) > 90) continue;
            least = worth; best = { x: Math.round(x), y: Math.round(y) };
        }
        if (!best) { choose('palaces'); return; }
        own.site = best;
        gameState.worldObjects = gameState.worldObjects.filter(object => !['resource', 'decoration'].includes(object.type) || Math.hypot(object.x + object.width / 2 - best.x, object.y + object.height / 2 - best.y) > 330);
        gameState.worldObjects.push({ id: generateId(), type: 'obstacle', moot: true, x: best.x - 26, y: best.y - 26, width: 52, height: 52 });
    }
    // Nobody builds on the hill, nor so near that the flag could be walled in.
    function covers({ x, y, width = 0, height = 0 }) {
        const site = goal()?.site;
        return !!site && Math.hypot(Math.max(x, Math.min(site.x, x + width)) - site.x, Math.max(y, Math.min(site.y, y + height)) - site.y) < HOLD.reach;
    }

    // ---- Renown ----
    function earn(owner, amount) {
        const own = goal();
        if (own?.kind !== 'renown' || !owner || ['neutral', 'wild'].includes(owner)) return;
        const side = sideOf(owner);
        own.renown[side] = (own.renown[side] || 0) + amount;
    }
    // Somebody or something fell to `attacker`.
    function felled(attacker, target) {
        if (kind() !== 'renown' || !attacker?.player || !areHostile(attacker, target)) return;
        const { palace, building, wall, strong, soldier, worker } = RENOWN;
        earn(attacker.player, target.width ? target.type === 'town-center' ? palace : target.wallFootprint ? wall : building
            : target.type === 'villager' ? worker : ['cavalry', 'elite', 'vehicle', 'catapult', 'ballista', 'warship'].includes(target.type) ? strong : soldier);
    }

    // ---- The clocks ----
    const friendsOf = side => (gameState.villages || []).filter(village => village.friend && sideOf(village.friend) === side).length;
    const mostVillages = () => Math.floor((gameState.villages || []).length / 2) + 1;
    function count(side, ms, sides) {
        const own = goal();
        if (!side || !sides.includes(side)) return;
        if ((own.held[side] = (own.held[side] || 0) + ms) >= own.need) finish(side, own.kind);
    }
    function holdHill(ms, sides) {
        const own = goal(), { site } = own;
        if (!site) return;
        const there = [...new Set(getNearbyUnits(site, HOLD.reach).filter(unit => isSoldier(unit) && isUnitOnBattlefield(unit) && !unit.leg && getFactionId(unit) !== 'neutral' && getDistance(unit, site) <= HOLD.reach).map(sideOf))].filter(side => sides.includes(side));
        own.contested = there.length > 1;
        if (there.length !== 1) { own.taking = 0; own.taker = null; return; }
        const [side] = there;
        if (own.holder === side) { own.taking = 0; own.taker = null; count(side, ms, sides); return; }
        own.taking = own.taker === side ? own.taking + ms : ms;
        own.taker = side;
        if (own.taking >= HOLD.takes) Object.assign(own, { holder: side, taker: null, taking: 0 });
    }
    function keepVillages(ms, sides) {
        const own = goal();
        own.holder = sides.find(side => friendsOf(side) >= mostVillages()) || null;
        count(own.holder, ms, sides);
    }
    let friendly = 0;
    function reckonRenown(ms, sides) {
        const own = goal();
        if ((friendly += ms) >= RENOWN.friendEvery) { friendly = 0; for (const village of gameState.villages || []) if (village.friend) earn(village.friend, RENOWN.friend); }
        const [first, second] = sides.map(side => [side, own.renown[side] || 0]).sort((a, b) => b[1] - a[1]);
        own.holder = first && first[1] > (second?.[1] ?? -1) && first[1] > 0 ? first[0] : null;
        // A tie is fought out: whoever draws ahead has won.
        if (clock() >= own.need && own.holder) finish(own.holder, 'renown');
    }

    let since = 0;
    function update(deltaTime) {
        if (kind() === 'palaces' || gameState.outcome || (since += deltaTime) < 500) return;
        const ms = since, sides = standing();
        since = 0;
        ({ hill: holdHill, villages: keepVillages, renown: reckonRenown })[kind()](ms, sides);
    }

    // ---- The end ----
    function finish(winner, reason) {
        if (gameState.outcome) return;
        gameState.outcome = { winner, reason };
        announce();
    }
    // The last side with a palace has won. A match also ends when nobody who plays it has one left.
    function checkPalaces() {
        const sides = standing(), mine = sideOf('player');
        if (sides.length === 1) finish(sides[0], 'palaces');
        else if (!sides.includes(mine)) finish(null, 'palaces');
    }
    // A player chose Quit game. The match runs on the computer of 'player', so without them it ends.
    function quit(owner) {
        if (gameState.outcome || quitters.has(owner) || !['player', 'player2'].includes(owner)) return;
        const ally = friend(owner);
        if (owner === 'player') return finish(ally ? null : sideOf('player2'), ally ? 'left' : 'quit');
        if (ally) return showNotification('Your friend has left. Their kingdom stands, but you fight on alone.', true);
        quitters.add(owner);
        const sides = standing();
        if (sides.length === 1) finish(sides[0], 'quit');
        else showNotification(`${nameOf(sideOf(owner))} has surrendered.`);
    }
    function announce() {
        const { winner, reason } = gameState.outcome, mine = sideOf(getLocalPlayerId());
        const won = winner ? winner === mine : standing().includes(mine);
        if (reason === 'left') return endGame(false, 'Your friend has left, and the match ran on their computer.', 'Match over');
        const words = {
            quit: ['Your rival has surrendered.', `${nameOf(winner)} won: a rival has surrendered.`],
            palaces: [won && !winner ? 'Your rival has lost their last palace.' : 'Every rival kingdom has fallen.', winner && gameState.sides && !palaces().some(isLocalPlayerEntity) ? 'Your side has no palace left.' : 'Your last palace has fallen.'],
            hill: ['The Moot Hill is yours for good.', `${nameOf(winner)} held the Moot Hill to the end.`],
            villages: ['The free villages have chosen you.', `The free villages have chosen ${nameOf(winner)}.`],
            renown: ['No name is spoken louder than yours.', `${nameOf(winner)} won the most renown.`]
        }[reason] || ['', ''];
        endGame(won, words[won ? 0 : 1]);
    }

    // ---- Goods for a friend ----
    const friend = owner => ['player', 'player2'].find(id => id !== owner && onSameSide(id, owner)) || null;
    function send(owner, good) {
        const other = friend(owner), say = text => { if (owner === getLocalPlayerId()) showNotification(text); return false; };
        if (!other || !['food', 'wood', 'stone', 'gold'].includes(good)) return false;
        if (!canAfford({ [good]: GIFT }, owner)) return say(`You do not have ${GIFT} ${good}.`);
        deductResources({ [good]: GIFT }, owner);
        getResourcesForPlayer(other)[good] += GIFT;
        (gameState.gifts ||= {})[other] = { good, count: (gameState.gifts[other]?.count || 0) + 1 };
        say(`${GIFT} ${good} sent to your friend.`);
        return true;
    }

    // ---- What each player is told ----
    const nameOf = side => side === 'friends' ? 'You and your friend' : side === 'rivals' ? 'The united computers' : side ? getFactionName(side) : 'Nobody';
    const colourOf = side => getFactionColor(membersOf(side)[0] || side);
    const told = { holder: null, last: new Set(), fallen: false, gifts: 0 };
    function watch() {
        const own = goal(), me = getLocalPlayerId(), mine = sideOf(me), gift = gameState.gifts?.[me];
        if (gift && gift.count > told.gifts) { told.gifts = gift.count; showNotification(`Your friend sent you ${GIFT} ${gift.good}.`); }
        if (!told.fallen && !gameState.gameOver && gameState.ui.hasStarted && getAllBuildings().length && !palaces().some(isLocalPlayerEntity)) {
            told.fallen = true;
            showNotification(friend(me) ? 'Your last palace has fallen, but your friend fights on. So can your soldiers.' : 'Your last palace has fallen. The others fight on.', true);
        }
        if (own && own.kind !== 'palaces' && !gameState.gameOver) {
            if (own.kind !== 'renown' && own.holder !== told.holder) {
                const holds = own.kind === 'hill' ? 'the Moot Hill' : 'the trust of most villages', we = own.holder === mine;
                if (own.holder) showNotification(we ? `You hold ${holds}.` : `${nameOf(own.holder)} ${own.holder === 'rivals' ? 'hold' : 'holds'} ${holds}!`, !we);
                told.holder = own.holder;
            }
            const left = own.kind === 'renown' ? [[own.holder, own.need - clock()]] : Object.entries(own.held).map(([side, held]) => [side, own.need - held]);
            for (const [side, ms] of left) {
                const key = own.kind === 'renown' ? 'end' : side;
                if (ms > 60000 || ms <= 0 || told.last.has(key)) continue;
                told.last.add(key);
                showNotification(own.kind === 'renown' ? 'One minute is left.' : side === mine ? 'One more minute and you have won.' : `${nameOf(side)} ${side === 'rivals' ? 'need' : 'needs'} only one more minute!`, side !== mine);
            }
        }
        refresh();
    }

    // The strip at the edge of the battlefield: every side's clock, and goods for a friend
    let panel = null, rows = '';
    const time = ms => `${Math.floor(Math.max(0, ms) / 60000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`;
    function refresh() {
        const own = goal(), playing = own && own.kind !== 'palaces', ally = friend(getLocalPlayerId());
        if (!panel) {
            if (!playing && !ally) return;
            panel = document.createElement('section');
            panel.id = 'match-panel';
            panel.setAttribute('aria-label', 'Goal of the match');
            panel.innerHTML = `<h2></h2><p></p><ul></ul><div class="match-gifts"><span>Send your friend ${GIFT}</span>${['food', 'wood', 'stone', 'gold'].map(good => `<button type="button" data-send="${good}" aria-label="Send ${GIFT} ${good}" title="Send ${GIFT} ${good}"><i class="goods ${good}"></i></button>`).join('')}</div>`;
            panel.querySelector('h2').addEventListener('click', () => goal()?.site && centerCameraOn(goal().site.x, goal().site.y));
            for (const button of panel.querySelectorAll('[data-send]')) button.addEventListener('click', () => Multiplayer.isClient ? Multiplayer.sendCommand({ action: 'SEND_GOODS', good: button.dataset.send }) : send(getLocalPlayerId(), button.dataset.send));
            document.querySelector('.game-area').append(panel);
        }
        panel.hidden = !playing && !ally;
        panel.querySelector('.match-gifts').hidden = !ally;
        for (const part of panel.querySelectorAll('h2, p, ul')) part.hidden = !playing;
        if (!playing) return;
        const put = (element, text) => { if (Language.textOf(element) !== text) element.textContent = text; };
        const mine = sideOf(getLocalPlayerId()), title = panel.querySelector('h2');
        put(title, GAME_CONFIG.goals[own.kind].name);
        title.classList.toggle('place', !!own.site);
        title.title = own.site ? 'Show the Moot Hill' : '';
        put(panel.querySelector('p'), own.kind === 'renown' ? (clock() < own.need ? `${time(own.need - clock())} left` : 'A tie: the next to earn renown wins')
            : own.kind === 'villages' ? `${mostVillages()} of ${(gameState.villages || []).length} villages needed` : own.contested ? 'The hill is contested' : own.taker ? `${own.taker === mine ? 'You are' : `${nameOf(own.taker)} ${own.taker === 'rivals' ? 'are' : 'is'}`} raising a flag` : own.holder ? 'Clock runs while soldiers stand there' : 'Nobody holds the hill');
        const sides = [...new Set(['player', ...(gameState.matchMode === 'singleplayer' ? [] : ['player2']), ...GAME_CONFIG.enemyFactions.slice(gameState.matchMode === 'singleplayer' ? 0 : 1, (gameState.mapTowns || GAME_CONFIG.world.numPlayers) - 1).map(({ id }) => id)].map(sideOf))];
        const score = side => own.kind === 'renown' ? own.renown[side] || 0 : own.held[side] || 0, most = own.kind === 'renown' ? Math.max(1, ...sides.map(score)) : own.need;
        const html = sides.map(side => `<li class="${side === mine ? 'mine' : ''}${side === own.holder ? ' leads' : ''}" style="--side:${colourOf(side)}"><b>${side === mine ? side === 'friends' ? 'Your side' : 'You' : side === 'rivals' ? 'Computers' : getFactionName(side)}</b><span>${own.kind === 'renown' ? Math.floor(score(side)) : `${own.kind === 'villages' ? `${friendsOf(side)} · ` : ''}${time(score(side))}`}</span><i style="width:${(Math.min(1, score(side) / most) * 100).toFixed(1)}%"></i></li>`).join('');
        if (html !== rows) panel.querySelector('ul').innerHTML = rows = html;
    }

    function drawOnMap(ctx, scaleX, scaleY) {
        const own = goal();
        if (!own?.site) return;
        const x = own.site.x * scaleX, y = own.site.y * scaleY;
        ctx.beginPath(); ctx.arc(x, y, Math.max(5, HOLD.reach * scaleX), 0, 7); ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 2, y + 4); ctx.lineTo(x - 2, y - 7); ctx.lineTo(x + 6, y - 4); ctx.lineTo(x - 2, y - 1);
        ctx.strokeStyle = '#1b130c'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.fillStyle = own.holder ? colourOf(own.holder) : '#e8dcc0'; ctx.fill(); ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 1; ctx.stroke();
    }

    function reset() {
        since = friendly = 0;
        Object.assign(told, { holder: null, last: new Set(), fallen: false, gifts: 0 });
        gameState.gifts = {};
        rows = '';
        panel?.remove();
        panel = null;
    }
    const whole = table => Object.fromEntries(Object.entries(table).map(([side, value]) => [side, Math.floor(value / 1000) * 1000]));
    const snapshot = () => { const own = goal(); return own ? { ...own, held: whole(own.held), taking: Math.floor(own.taking / 1000) * 1000 } : null; };

    return { choose, describe, settle, covers, earn, felled, friendsOf, update, checkPalaces, quit, finish, announce, send, friend, nameOf, colourOf, membersOf, watch, drawOnMap, reset, snapshot, isSoldier };
})();
