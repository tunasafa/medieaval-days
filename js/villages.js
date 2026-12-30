// Free villages. No army can take one: it sides with whoever it trusts.
//   - Now and then a village asks for something: bread, a priest for its sick, or soldiers to keep watch.
//   - Whoever helps first is trusted more, the others a little less.
//   - The kingdom trusted most, and enough, is its friend: the village flies its colours and sends goods.
//   - It remembers harm. A storm, a drought or a curse called down on it costs its caller dearly.

const VILLAGE = {
    near: 340,                                  // how close helpers have to stand
    helped: 30, slighted: 10, friend: 50,
    first: 60000, rest: 75000, waits: 150000,   // before the first wish, between two, and how long one stands
    gift: { food: 45, wood: 30 }, every: 30000
};
const WISHES = {
    bread: { ask: 'We are hungry. Bring us 100 food.', cost: { food: 100 }, news: 'is hungry and asks for bread' },
    care: { ask: 'Our people are sick. Let a priest stay with us for 12 seconds.', takes: 12000, news: 'has sick people and asks for a priest' },
    watch: { ask: 'We hear steps at night. Let 4 soldiers keep watch here for 30 seconds.', takes: 30000, crew: 4, news: 'is afraid and asks for 4 soldiers' }
};
const VILLAGE_NAMES = ['Quernhollow', 'Little Ambry', 'Sallowmere', 'Oxlip End', 'Fernwarden'];

const Villages = (() => {
    const clock = () => gameState.gameTime || 0;
    const all = () => gameState.villages ||= [];
    const spotOf = village => ({ x: village.x, y: village.y });
    const trustOf = (village, owner) => village.trust[owner] || 0;
    const objectOf = village => (gameState.worldObjects || []).find(object => object.village === village.id);
    const isSoldier = unit => unit.type !== 'villager' && unit.type !== 'priest' && !GAME_CONFIG.units[unit.type]?.vessel && !ENGINES.has(unit.type);
    const helpers = (village, owner, wanted = () => true) => getNearbyUnits(village, VILLAGE.near).filter(unit => unit.player === owner && isUnitOnBattlefield(unit) && getDistance(unit, village) <= VILLAGE.near && wanted(unit));

    // ---- Where they lie: one within reach of each town, on its own land ----
    const WIDE = 380, DEEP = 300;
    function settle() {
        gameState.villages = [];
        if (!Terrain.active()) return;
        const towns = Terrain.data.towns, { width, height } = GAME_CONFIG.world;
        towns.forEach((town, n) => {
            let best = null, least = Infinity;
            for (let i = 0; i < 2600; i++) {
                const x = 700 + Math.random() * (width - 1400), y = 700 + Math.random() * (height - 1400), way = Math.hypot(x - town.x, y - town.y), off = Math.abs(way - 3200);
                if (off >= least || way < 1900 || towns.some(other => other !== town && Math.hypot(x - other.x, y - other.y) < way) || !Terrain.sameLand(town.x, town.y, x, y) || !isRectOnLand(x - 220, y - 180, 440, 360)) continue;
                if (Witch.huts().some(hut => Math.hypot(hut.x - x, hut.y - y) < 1100) || Goals.covers({ x: x - 400, y: y - 400, width: 800, height: 800 }) || gameState.villages.some(other => getDistance(other, { x, y }) < 1800)) continue;
                if (![0, 1, 2, 3, 4, 5, 6, 7, 8].every(k => { const a = k * Math.PI / 4, r = k === 8 ? 0 : 270; return isOpenGround(x + Math.cos(a) * r, y + Math.sin(a) * r); })) continue;
                least = off; best = { x: Math.round(x), y: Math.round(y) };
            }
            if (!best) return;
            const id = n + 1;
            gameState.worldObjects = gameState.worldObjects.filter(object => !['resource', 'decoration'].includes(object.type) || Math.hypot(object.x + object.width / 2 - best.x, object.y + object.height / 2 - best.y) > 300);
            gameState.worldObjects.push({ id: generateId(), type: 'obstacle', village: id, x: best.x - WIDE / 2, y: best.y - DEEP / 2, width: WIDE, height: DEEP });
            gameState.villages.push({ id, name: VILLAGE_NAMES[n % VILLAGE_NAMES.length], ...best, trust: {}, wish: null, next: VILLAGE.first + n * 9000, friend: null, gave: 0 });
        });
    }
    const at = (x, y) => all().find(village => Math.abs(x - village.x) < WIDE / 2 + 10 && Math.abs(y - village.y) < DEEP / 2 + 10) || null;
    const greenOf = village => ({ x: village.x, y: village.y + DEEP / 2 + 60 });

    // ---- Trust ----
    function choose(village) {
        let friend = trustOf(village, village.friend) >= VILLAGE.friend ? village.friend : null;
        for (const [owner, trust] of Object.entries(village.trust)) if (trust >= VILLAGE.friend && trust > (friend ? trustOf(village, friend) : 0)) friend = owner;
        if (friend !== village.friend) { village.friend = friend; village.gave = clock(); }
    }
    function grant(village, owner) {
        for (const other of Object.keys(village.trust)) if (other !== owner) village.trust[other] = Math.max(0, village.trust[other] - VILLAGE.slighted);
        village.trust[owner] = Math.min(100, trustOf(village, owner) + VILLAGE.helped);
        village.wish = null;
        village.next = clock() + VILLAGE.rest;
        choose(village);
        if (owner === getLocalPlayerId()) showNotification(`${village.name} thanks you.`);
    }
    // Harm done to whoever lives within `reach` of a place
    function offend(owner, spot, reach, loss, hungry = false) {
        for (const village of all()) {
            if (getDistance(village, spot) > reach + 120) continue;
            village.trust[owner] = Math.max(0, trustOf(village, owner) - loss);
            choose(village);
            if (hungry) village.wish = { kind: 'bread', until: clock() + VILLAGE.waits, done: {} };
            if (owner === getLocalPlayerId()) showNotification(`${village.name} will remember what you did.`);
        }
    }

    function give(owner, id) {
        const village = all().find(other => other.id === id), say = text => { if (owner === getLocalPlayerId()) showNotification(text); return false; };
        if (village?.wish?.kind !== 'bread') return say('They do not ask for that now.');
        if (!helpers(village, owner).length) return say('Send someone to the village first.');
        if (!canAfford(WISHES.bread.cost, owner)) return say('You do not have 100 food.');
        deductResources(WISHES.bread.cost, owner);
        grant(village, owner);
        return true;
    }

    let since = 0, thought = 0;
    function update(deltaTime) {
        if ((since += deltaTime) < 500) return;
        const step = since, now = clock();
        since = 0;
        const owners = [...new Set(getAllBuildings().filter(building => building.type === 'town-center' && building.health > 0).map(building => building.player))];
        for (const village of all()) {
            if (village.friend && !owners.includes(village.friend)) { delete village.trust[village.friend]; choose(village); }
            if (village.friend && now - village.gave >= VILLAGE.every) {
                village.gave = now;
                if (isHumanFaction(village.friend)) { const goods = getResourcesForPlayer(village.friend); for (const [kind, amount] of Object.entries(VILLAGE.gift)) goods[kind] = (goods[kind] || 0) + amount; }
            }
            if (!village.wish) {
                if (now >= village.next) { const kinds = Object.keys(WISHES); village.wish = { kind: kinds[Math.floor(Math.random() * kinds.length)], until: now + VILLAGE.waits, done: {} }; }
                continue;
            }
            const { kind, until, done } = village.wish, { takes, crew = 1 } = WISHES[kind];
            if (now > until) { village.wish = null; village.next = now + VILLAGE.rest / 2; continue; }
            if (takes) for (const owner of owners) {
                if (helpers(village, owner, kind === 'care' ? Faith.isPriest : isSoldier).length < crew) continue;
                done[owner] = (done[owner] || 0) + step;
                if (done[owner] >= takes) { grant(village, owner); break; }
            }
        }
        if ((thought += step) < 4000) return;
        thought = 0;
        if (gameState.goal?.kind === 'villages' ? Wits.level().goal : gameState.difficulty !== 'easy' && Wits.level().schemes) for (const owner of owners) if (isComputerFaction(owner)) decide(owner);
    }

    // A computer cares for the village nearest its town; where villages win the match, for as many as it needs.
    function decide(owner) {
        const town = getBuildingsForPlayer(owner).find(building => building.type === 'town-center'), centre = getCombatCenter(town);
        const wanted = gameState.goal?.kind === 'villages' ? Math.floor(all().length / 2) + 1 : 1;
        const near = all().filter(other => Terrain.sameLand(centre.x, centre.y, other.x, other.y + DEEP / 2 + 60)).sort((a, b) => getDistance(a, centre) - getDistance(b, centre)).slice(0, wanted);
        near.forEach((village, i) => {
            const errand = i ? `village-${village.id}` : 'village', sent = Envoys.of(owner, errand);
            Wits.befriend(owner, village);
            if (village.wish?.kind === 'watch') { if (sent.length < WISHES.watch.crew) Envoys.send(owner, errand, greenOf(village), WISHES.watch.crew + 1 - sent.length); }
            else if (sent.length) Envoys.release(sent, town);
        });
    }
    // Friends feed a computer's waves (js/ai.js).
    const support = owner => 1 + 0.15 * all().filter(village => village.friend === owner).length;

    // ---- What each player is told ----
    const known = new Map();
    function watch() {
        refresh();
        const me = getLocalPlayerId();
        for (const village of all()) {
            const before = known.get(village.id) || { friend: null, wish: null }, wish = village.wish?.kind || null;
            if (village.friend !== before.friend && (village.friend === me || before.friend === me)) showNotification(village.friend === me ? `${village.name} is your friend and will send food and wood.` : `${village.name} no longer trusts you most.`, village.friend !== me);
            else if (wish && wish !== before.wish && trustOf(village, me) > 0) showNotification(`${village.name} ${WISHES[wish].news}.`);
            known.set(village.id, { friend: village.friend, wish });
        }
    }

    // ---- The panel over the battlefield ----
    let panel = null, shown = null;
    const put = (element, text) => { if (element.textContent !== text) element.textContent = text; };
    function open(village) {
        Witch.close();
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'village-panel';
            panel.setAttribute('role', 'dialog');
            panel.setAttribute('aria-label', 'Free village');
            panel.innerHTML = `<button type="button" class="witch-close" aria-label="Close">×</button><strong class="selection-name"></strong><p class="witch-word"></p><span class="progress-bar village-done"><span class="progress-fill"></span></span>
                <button type="button" class="plank village-give">Give 100 food</button><div class="witch-debt">Trust<span class="progress-bar"><span class="progress-fill"></span></span><span class="witch-owed"></span></div>`;
            panel.querySelector('.witch-close').addEventListener('click', close);
            panel.querySelector('.village-give').addEventListener('click', () => { if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'GIVE', villageId: shown }); else give(getLocalPlayerId(), shown); });
            document.querySelector('.game-area').append(panel);
        }
        shown = village.id;
        panel.hidden = false;
        refresh();
    }
    function close() { if (!panel || panel.hidden) return false; panel.hidden = true; return true; }
    function refresh() {
        if (!panel || panel.hidden) return;
        const village = all().find(other => other.id === shown), me = getLocalPlayerId();
        if (!village) { close(); return; }
        const { wish, friend } = village, trust = Math.round(trustOf(village, me)), takes = wish && WISHES[wish.kind].takes, done = takes ? Math.min(1, (wish.done[me] || 0) / takes) : 0;
        put(panel.querySelector('.selection-name'), village.name);
        put(panel.querySelector('.witch-word'), wish ? WISHES[wish.kind].ask : friend === me ? 'Welcome, friend. We need nothing now.' : 'We belong to nobody. We need nothing now.');
        panel.querySelector('.village-done').hidden = !takes;
        panel.querySelector('.village-done .progress-fill').style.width = `${Math.round(done * 100)}%`;
        const button = panel.querySelector('.village-give');
        button.hidden = wish?.kind !== 'bread';
        button.disabled = !helpers(village, me).length;
        panel.querySelector('.witch-debt .progress-fill').style.width = `${trust}%`;
        put(panel.querySelector('.witch-owed'), friend === me ? `Your friend: sends ${VILLAGE.gift.food} food and ${VILLAGE.gift.wood} wood every 30 seconds.` : `${friend ? `Friend of ${getFactionName(friend)}. ` : ''}Friends from ${VILLAGE.friend} trust. You have ${trust}.`);
    }

    function drawOnMap(ctx, scaleX, scaleY) {
        for (const village of all()) {
            const object = objectOf(village);
            if (!object || !FogOfWar.isLandmarkKnown(object)) continue;
            const px = village.x * scaleX, py = village.y * scaleY;
            ctx.beginPath(); ctx.moveTo(px - 5, py + 4); ctx.lineTo(px - 5, py - 1); ctx.lineTo(px, py - 6); ctx.lineTo(px + 5, py - 1); ctx.lineTo(px + 5, py + 4); ctx.closePath();
            ctx.fillStyle = village.friend ? getFactionColor(village.friend) : '#e8dcc0'; ctx.fill(); ctx.strokeStyle = village.wish && trustOf(village, getLocalPlayerId()) > 0 ? '#ffd76a' : '#2a1c10'; ctx.lineWidth = 1.4; ctx.stroke();
        }
    }

    function reset() { gameState.villages = []; known.clear(); since = thought = 0; close(); }
    // A guest learns its own trust and who the friend is, not how the others stand.
    const snapshot = owner => all().map(({ id, name, x, y, trust, wish, friend }) => ({ id, name, x, y, friend, trust: { [owner]: trust[owner] || 0 }, wish: wish && { kind: wish.kind, done: { [owner]: wish.done[owner] || 0 } } }));

    return { settle, all, at, greenOf, objectOf, spotOf, trustOf, helpers, grant, offend, give, update, support, watch, open, close, drawOnMap, reset, snapshot };
})();
