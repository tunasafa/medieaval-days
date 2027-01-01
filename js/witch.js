// The witch under the ship. She lives far from every town and belongs to nobody. Whoever has
// someone at her door may bargain. She takes no gold: every bargain is owed, and the debt is Doom.
//   - A curse falls on all foes in the circle you choose, on ground you can see.
//   - After each bargain her door stays shut for a while, for everyone.
//   - Doom does not fade. Praying priests pay it off, and gather no Faith meanwhile (js/faith.js).
//   - At full Doom comes the Reckoning: every curse bought since the last one falls on one's own whole people.
// Where water parts the towns there is a door on each side, all of them hers.

const DOOM = { most: 100, paid: 0.1, door: 330, shut: 25000, reach: 420 };          // paid: a second, for each praying priest

const CURSES = {
    blunt: { name: 'Blunted Iron', doom: 25, lasts: 40000, hue: 0xd2643c, desc: 'Enemy troops in the circle deal 35% less damage for 40 seconds.' },
    sleep: { name: 'Leaden Sleep', doom: 40, lasts: 12000, hue: 0x8a72ff, desc: 'Enemy troops in the circle fall asleep for 12 seconds. A blow wakes the one it strikes. Ships and siege engines do not sleep.' },
    worm: { name: 'Woodworm', doom: 30, lasts: 40000, hue: 0xa6c24a, desc: 'Enemy buildings and walls in the circle take 60% more damage for 40 seconds.' }
};
for (const id of Object.keys(CURSES)) AIMED[id] = { reach: DOOM.reach, sight: true, how: 'Click where the curse should fall, on ground your people can see.', dropped: 'No bargain was made.' };

const Witch = (() => {
    const clock = () => gameState.gameTime || 0;
    const debtOf = owner => (gameState.doom ||= {})[owner] ||= { points: 0, bought: [], reckoned: 0 };
    const huts = () => (gameState.worldObjects || []).filter(object => object.hut);
    const middle = hut => ({ x: hut.x + hut.width / 2, y: hut.y + hut.height / 2 });
    const sleeps = unit => !GAME_CONFIG.units[unit.type]?.vessel && !ENGINES.has(unit.type);

    // ---- Where she lives ----
    const WIDE = 230, DEEP = 200;
    function settle() {
        if (!Terrain.active()) return;
        const parts = [];
        for (const town of Terrain.data.towns) {
            const part = parts.find(([first]) => Terrain.sameLand(first.x, first.y, town.x, town.y));
            if (part) part.push(town); else parts.push([town]);
        }
        const { width, height } = GAME_CONFIG.world, clear = (x, y) => isOpenGround(x, y) && [0, 1, 2, 3, 4, 5, 6, 7].every(i => { const a = i * Math.PI / 4; return isOpenGround(x + Math.cos(a) * 210, y + Math.sin(a) * 210); });
        parts.sort((a, b) => b.length - a.length);
        let usual = 3600;                             // how far those who share a door have to go; a town alone goes as far
        for (const towns of parts) {
            let best = null, most = -Infinity;
            for (let i = 0; i < 2600; i++) {
                const x = 700 + Math.random() * (width - 1400), y = 700 + Math.random() * (height - 1400), ways = towns.map(town => Math.hypot(town.x - x, town.y - y)), near = Math.min(...ways);
                // Alone on its land a town has her at a fixed distance; between several she is as far from one as from another.
                const worth = towns.length === 1 ? -Math.abs(near - usual) : near - 1.5 * (Math.max(...ways) - near);
                if (worth <= most || near < 1900 || !Terrain.sameLand(towns[0].x, towns[0].y, x, y) || !isRectOnLand(x - 130, y - 130, 260, 260) || !clear(x, y) || Goals.covers({ x: x - 700, y: y - 700, width: 1400, height: 1400 })) continue;
                most = worth; best = { x: Math.round(x), y: Math.round(y) };
            }
            if (!best) continue;
            if (towns.length > 1) usual = towns.reduce((sum, town) => sum + Math.hypot(town.x - best.x, town.y - best.y), 0) / towns.length;
            gameState.worldObjects = gameState.worldObjects.filter(object => !['resource', 'decoration'].includes(object.type) || Math.hypot(object.x + object.width / 2 - best.x, object.y + object.height / 2 - best.y) > 230);
            gameState.worldObjects.push({ id: generateId(), type: 'obstacle', hut: true, x: best.x - WIDE / 2, y: best.y - DEEP / 2, width: WIDE, height: DEEP });
        }
    }
    const at = (x, y) => huts().find(hut => x > hut.x - 12 && x < hut.x + hut.width + 12 && y > hut.y - 12 && y < hut.y + hut.height + 12) || null;
    const doorOf = hut => ({ x: hut.x + hut.width / 2, y: hut.y + hut.height + 60 });
    const callers = owner => { const doors = huts().map(middle); return getUnitsForPlayer(owner).filter(unit => isUnitOnBattlefield(unit) && doors.some(door => getDistance(unit, door) < DOOM.door)); };

    // ---- Curses on people and walls ----
    const isLaid = (entity, id) => {
        const { curse } = entity;
        if (!curse) return false;
        if (typeof curse === 'string') return curse.split(' ').includes(id);          // as a guest sees it
        return curse[id] > clock() && !(id === 'sleep' && (entity.lastHurt ?? -1e9) >= curse.since);
    };
    const marks = entity => entity.curse ? Object.keys(CURSES).filter(id => isLaid(entity, id)).join(' ') : '';
    const isAsleep = unit => !!unit.curse && isLaid(unit, 'sleep');
    function lay(entity, id) {
        const now = clock();
        entity.curse = { ...(entity.curse || {}), [id]: now + CURSES[id].lasts };
        if (id === 'sleep') entity.curse.since = now + 1;
    }
    const suffers = (entity, id) => id === 'worm' ? !!entity.width && entity.type !== 'farm' : !entity.width && isUnitOnBattlefield(entity) && (id !== 'sleep' || sleeps(entity));
    const sign = (id, x, y) => (gameState.miracles ||= []).push({ id: generateId(), blessing: id, x: Math.round(x), y: Math.round(y), time: clock() });

    // Damage as curses change it, on both sides of a blow
    function temper(target, damage, attacker) {
        if (attacker?.curse && !attacker.width && isLaid(attacker, 'blunt')) damage *= 0.65;
        if (target.width && target.curse && isLaid(target, 'worm')) damage *= 1.6;
        return damage;
    }

    // ---- Bargains ----
    function hindrance(owner, id) {
        if (!CURSES[id]) return 'She does not sell that.';
        if (!callers(owner).length) return 'Send someone to her door first.';
        const wait = (gameState.witchShut || 0) - clock();
        return wait > 0 ? `Her door opens again in ${Math.ceil(wait / 1000)} s.` : null;
    }

    const victims = (owner, id, spot) => (id === 'worm' ? getAllBuildings() : getAllUnits()).filter(entity => entity.health > 0 && areHostile(owner, entity) && suffers(entity, id) &&
        getDistance(spot, entity.width ? getCombatCenter(entity) : entity) <= DOOM.reach && canFactionSeeEntity(owner, entity));

    function bargain(owner, id, spot) {
        const say = text => { if (owner === getLocalPlayerId()) showNotification(text); return false; };
        const why = hindrance(owner, id) || Aiming.hindrance(owner, spot, id);
        if (why) return say(why);
        const struck = victims(owner, id, spot);
        if (!struck.length) return say(id === 'worm' ? 'No enemy building stands there.' : 'No enemy troops stand there.');
        for (const entity of struck) lay(entity, id);
        Villages.offend(owner, spot, DOOM.reach, 25);
        sign(id, spot.x, spot.y);
        const debt = debtOf(owner);
        gameState.witchShut = clock() + DOOM.shut;
        debt.points = Math.min(DOOM.most, debt.points + CURSES[id].doom);
        if (!debt.bought.includes(id)) debt.bought.push(id);
        say(`${CURSES[id].name}! You owe ${Math.ceil(debt.points)} Doom.`);
        if (debt.points >= DOOM.most) reckon(owner, debt);
        return true;
    }

    function reckon(owner, debt) {
        for (const id of debt.bought) for (const entity of id === 'worm' ? getBuildingsForPlayer(owner) : getUnitsForPlayer(owner)) if (entity.health > 0 && suffers(entity, id)) lay(entity, id);
        for (const { type, x, y, width, height } of getBuildingsForPlayer(owner)) if (type === 'town-center') for (const id of debt.bought) sign(id, x + width / 2, y + height + 60);
        Object.assign(debt, { points: 0, bought: [], reckoned: clock() });
    }

    const owes = owner => (gameState.doom?.[owner]?.points || 0) > 0;
    function atone(owner, priests, seconds) {
        const debt = debtOf(owner);
        debt.points = Math.max(0, debt.points - priests * DOOM.paid * seconds);
        if (!debt.points) debt.bought = [];
    }

    // ---- Computers: they keep one soldier at her door, and stop well short of the Reckoning ----
    let since = 0;
    function update(deltaTime) {
        if ((since += deltaTime) < 4000) return;
        since = 0;
        if (!Wits.level().schemes || !huts().length) return;
        for (const owner of new Set(getAllBuildings().filter(Faith.isShrine).map(shrine => shrine.player))) if (isComputerFaction(owner)) decide(owner);
    }
    function decide(owner) {
        if (!callers(owner).length) {
            const door = huts().map(doorOf).find(({ x, y }) => { const town = getBuildingsForPlayer(owner).find(building => building.type === 'town-center'), { x: tx, y: ty } = town ? getCombatCenter(town) : { x, y }; return Terrain.sameLand(tx, ty, x, y); });
            if (door && !Envoys.of(owner, 'witch').length) Envoys.send(owner, 'witch', door, 1);
            return;
        }
        const room = 85 - debtOf(owner).points, fresh = entity => clock() - (entity.lastHurt ?? -1e9) < 5000, afford = id => CURSES[id].doom <= room && !hindrance(owner, id);
        const hurt = getUnitsForPlayer(owner).filter(unit => isUnitOnBattlefield(unit) && fresh(unit)).concat(getBuildingsForPlayer(owner).filter(fresh).map(getCombatCenter));
        for (const id of ['sleep', 'blunt']) if (afford(id)) {
            const spot = hurt.slice(0, 12).find(place => victims(owner, id, place).length >= (id === 'sleep' ? 9 : 6));
            if (spot) return bargain(owner, id, { x: spot.x, y: spot.y });
        }
        if (!afford('worm')) return;
        const breach = getUnitsForPlayer(owner).filter(unit => unit.state === 'attacking' && unit.target?.width && getDistance(unit, getCombatCenter(unit.target)) < 700);
        if (breach.length >= 5) bargain(owner, 'worm', getCombatCenter(breach[0].target));
    }

    // ---- What each player is told ----
    let told = '', reckoned = 0;
    function watch() {
        refresh();
        const me = getLocalPlayerId(), own = gameState.doom?.[me], laid = new Set();
        for (const entity of [...getUnitsForPlayer(me), ...getBuildingsForPlayer(me)]) if (entity.curse) for (const id of marks(entity).split(' ')) if (id) laid.add(id);
        const last = own?.reckoned || 0, now = [...laid].join(' ');
        if (last > reckoned) showNotification('The Reckoning! Every curse you bought has come home.', true);
        else for (const id of laid) if (!told.split(' ').includes(id)) showNotification(`A witch's curse: ${CURSES[id].name} lies on your ${id === 'worm' ? 'walls' : 'troops'}!`, true);
        if (typeof SFX !== 'undefined' && (last > reckoned || [...laid].some(id => !told.split(' ').includes(id)))) SFX.signal(me, 'curse');
        reckoned = last;
        told = now;
    }

    // ---- The panel over the battlefield ----
    let panel = null;
    const doomMark = '<i class="goods doom" role="img" aria-label="Doom"></i>';
    function open() {
        Villages.close();
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'witch-panel';
            panel.setAttribute('role', 'dialog');
            panel.setAttribute('aria-label', 'The witch under the ship');
            panel.innerHTML = `<button type="button" class="witch-close" aria-label="Close">×</button><strong class="selection-name">The Witch under the Ship</strong><p class="witch-word"></p><div class="witch-cards"></div>
                <div class="witch-debt">${doomMark}<span class="progress-bar"><span class="progress-fill"></span></span><span class="witch-owed"></span></div>`;
            for (const [id, { name, doom, desc }] of Object.entries(CURSES)) {
                const tile = document.createElement('button');
                tile.type = 'button';
                tile.className = 'command-tile blessing-card';
                tile.dataset.curse = id;
                tile.innerHTML = `<span class="tile-scene"><img src="assets/ui/faith/${id}.webp" alt=""></span><span class="command-name">${name}</span><span class="command-cost">${doomMark} +${doom}</span>`;
                tile.addEventListener('click', () => { const why = hindrance(getLocalPlayerId(), id); if (why) showNotification(why); else Aiming.start(id); });
                attachGameTooltip(tile, () => `<strong>${name}</strong><div class="command-cost">${doomMark} +${doom} Doom</div><p>${desc}</p>`);
                panel.querySelector('.witch-cards').append(tile);
            }
            panel.querySelector('.witch-close').addEventListener('click', close);
            document.querySelector('.game-area').append(panel);
        }
        panel.hidden = false;
        refresh();
    }
    function close() { if (!panel || panel.hidden) return false; panel.hidden = true; return true; }
    const put = (element, text) => { if (Language.textOf(element) !== text) element.textContent = text; };
    function refresh() {
        const owed = Math.ceil(gameState.doom?.[getLocalPlayerId()]?.points || 0), box = document.getElementById('doom-box');
        if (box) { box.hidden = !owed; put(document.getElementById('doom-count'), `${owed}`); }
        if (!panel || panel.hidden) return;
        const why = hindrance(getLocalPlayerId(), 'blunt');
        put(panel.querySelector('.witch-word'), why || 'No gold. You will owe me, and I always collect.');
        put(panel.querySelector('.witch-owed'), owed ? `${owed} of ${DOOM.most} Doom. At ${DOOM.most} your curses strike you. Praying priests pay it off.` : `You owe nothing. At ${DOOM.most} Doom your curses strike you.`);
        panel.querySelector('.witch-debt .progress-fill').style.width = `${owed}%`;
        for (const tile of panel.querySelectorAll('.command-tile')) {
            tile.classList.toggle('disabled', !!why);
            tile.classList.toggle('placing', Aiming.chosen() === tile.dataset.curse);
        }
    }

    function drawOnMap(ctx, scaleX, scaleY) {
        for (const hut of huts()) {
            if (!FogOfWar.isLandmarkKnown(hut)) continue;
            const { x, y } = middle(hut), px = x * scaleX, py = y * scaleY;
            ctx.beginPath(); ctx.moveTo(px, py - 5); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 5); ctx.lineTo(px - 5, py); ctx.closePath();
            ctx.fillStyle = '#7b4fd0'; ctx.fill(); ctx.strokeStyle = '#efe2ff'; ctx.lineWidth = 1.2; ctx.stroke();
        }
    }

    function reset() { gameState.doom = {}; gameState.witchShut = 0; told = ''; reckoned = 0; since = 0; close(); }
    const snapshot = owner => { const debt = gameState.doom?.[owner]; return { shut: gameState.witchShut || 0, debt: debt ? { points: Math.ceil(debt.points), bought: [...debt.bought], reckoned: debt.reckoned } : null }; };
    function receive(owner, state) { if (!state) return; gameState.witchShut = state.shut; (gameState.doom ||= {})[owner] = state.debt || { points: 0, bought: [], reckoned: 0 }; }

    return { settle, huts, at, doorOf, callers, marks, isAsleep, lay, temper, hindrance, bargain, owes, atone, update, watch, open, close, drawOnMap, reset, snapshot, receive };
})();
