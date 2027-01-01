// Shrines, priests and blessings. Each people follows a faith of its own, all of them invented.
// A shrine gathers Faith, faster while priests pray at it. In the field priests heal the wounded,
// and a blessing bought with Faith works around every priest: where they stand decides whom it helps.

const FAITH = {
    most: 200,                                  // Faith a kingdom can hold
    shrine: 0.3, prayer: 0.35,                  // a second, per shrine and per praying priest
    crew: 5,                                    // priests who find room at one shrine
    seek: 380, reach: 150, heal: 7,             // how far a priest goes to the wounded, heals from, and health a second
    circle: 360,                                // the reach of a blessing round each priest
    rest: 45000                                 // before the same blessing can be spoken again
};

// Every people knows the first two, the storm (js/storms.js) and the drought (js/droughts.js); the other belongs to its own faith.
const BLESSINGS = {
    mending: { name: 'Mending Light', cost: 40, icon: 'mending', desc: 'All your people near a priest recover 40% of their health at once.' },
    harvest: { name: 'Harvest Prayer', cost: 50, icon: 'harvest', desc: 'Every growing field of yours ripens at once.' },
    storm: { name: 'Wandering Storm', cost: 120, icon: 'storm', rests: 120000, desc: 'A storm rises from your shrine and walks to the place you choose. Lightning strikes the highest thing near it, friend or foe: towers shelter the people beside them, trees and water do not. Enemy priests can drive it back to you. Its rain makes fields grow.' },
    drought: { name: 'Creeping Drought', cost: 100, icon: 'drought', rests: 150000, desc: 'A dry spot appears where you choose and creeps outwards. Crops wither and everyone walks slower in it, except the Shamsar. Land near water stays green, four workers can save a field, and the rain of a storm ends it.' },
    kingdom: { name: 'Oath of Dawn', cost: 80, icon: 'kingdom', lasts: 25000, kind: 'oath', desc: 'Troops near a priest take 40% less damage for 25 seconds.' },
    emirate: { name: 'Lamplit Road', cost: 80, icon: 'emirate', lasts: 25000, kind: 'road', desc: 'Troops near a priest move 40% faster for 25 seconds.' },
    'iron-host': { name: 'Weight of the Mountain', cost: 80, icon: 'iron-host', lasts: 30000, ward: true, desc: 'Your buildings and walls take only a quarter of all damage for 30 seconds.' },
    'night-court': { name: 'Moonthirst', cost: 80, icon: 'night-court', lasts: 25000, kind: 'thirst', desc: 'Troops near a priest heal by 40% of the damage they deal for 25 seconds.' },
    'warlike-clan': { name: 'Elk\'s Fury', cost: 80, icon: 'warlike-clan', lasts: 25000, kind: 'fury', desc: 'Troops near a priest deal 40% more damage for 25 seconds.' }
};

// Those that are sent to a place: how wide a ring shows while aiming, and what to say
const AIMED = {
    storm: { reach: 340, how: 'Click where the storm should break, on the ground or on the small map.', dropped: 'The storm was not called.' },
    drought: { reach: 900, how: 'Click where the drought should begin, on the ground or on the small map.', dropped: 'The drought was not called.' }
};

// Choosing the place, with the mouse on the ground or on the small map (js/event-listeners.js)
const Aiming = (() => {
    let chosen = null;
    const mark = on => document.getElementById('gameCanvas')?.classList.toggle('placing-building', on);
    function hindrance(owner, spot, id = chosen) {
        if (!spot || !Number.isFinite(spot.x) || !Number.isFinite(spot.y)) return 'Choose a place first.';
        if (AIMED[id]?.sight) return FogOfWar.getOwnerState(owner, spot.x, spot.y) >= 2 ? null : 'Your people must see the place.';
        return canFactionSeeEntity(owner, spot, false) ? null : 'Your priests cannot reach land you have not seen.';
    }
    function cancel(message = AIMED[chosen]?.dropped) {
        if (!chosen) return false;
        chosen = null;
        mark(false);
        if (message) showNotification(message);
        return true;
    }
    function start(id) {
        if (chosen === id) return cancel();
        cancelBuildingPlacement('');
        chosen = id;
        mark(true);
        showNotification(`${AIMED[id].how} Right-click or Esc cancels.`);
    }
    function send(x, y) {
        const id = chosen, why = hindrance(getLocalPlayerId(), { x, y });
        if (why) return showNotification(why);
        cancel('');
        if (Multiplayer.isClient) Multiplayer.sendCommand(CURSES[id] ? { action: 'CURSE', curse: id, x, y } : { action: 'BLESS', blessing: id, x, y });
        else if (CURSES[id]) Witch.bargain(getLocalPlayerId(), id, { x, y });
        else Faith.speak(getLocalPlayerId(), id, { x, y });
    }
    return { hindrance, start, cancel, send, chosen: () => chosen };
})();

const FAITHS = {
    kingdom: { name: 'The Dawnflame', creed: 'A flame lit at the first sunrise and never let go out.' },
    emirate: { name: 'The Seven Lamps', creed: 'Seven lamps lead every traveller home across the dark.' },
    'iron-host': { name: 'The Silent Mountain', creed: 'The mountain does not answer. It stays.' },
    'night-court': { name: 'The Pale Veil', creed: 'Behind the moon\'s veil the dead keep watch.' },
    'warlike-clan': { name: 'The Thunder Elk', creed: 'When the Elk runs, the sky breaks open.' }
};

const Faith = (() => {
    const clock = () => gameState.gameTime || 0;
    const isPriest = unit => unit?.type === 'priest';
    const known = owner => ['mending', 'harvest', getCivilizationId(owner), 'storm', 'drought'];
    const purse = owner => (gameState.faith ||= {})[owner] ||= { points: 0, rate: 0, rest: {}, ward: 0 };
    const isShrine = building => building?.type === 'shrine' && !building.underConstruction && building.health > 0;
    const shrinesOf = owner => getBuildingsForPlayer(owner).filter(isShrine);
    const priestsOf = owner => getUnitsForPlayer(owner).filter(unit => isPriest(unit) && unit.health > 0 && isUnitOnBattlefield(unit));
    const isLiving = unit => { const base = GAME_CONFIG.units[unit.type]; return !!base && !base.vessel && !ENGINES.has(unit.type); };
    const mostHealth = unit => getEffectiveUnitConfig(unit).maxHealth || unit.health;

    // ---- Priests ----
    // Room to kneel, in a half circle before the shrine
    function places(shrine) {
        const front = buildingInteractionBounds(shrine), x = front.x + front.width / 2, y = shrine.y + shrine.height;
        return [0, -1, 1, -2, 2].map(i => ({ x: x + i * 44, y: y + 46 - Math.abs(i) * 9 }));
    }
    // Kneeling there or on the way; one ordered elsewhere since has given up the place.
    const bound = unit => { const { prayerSpot: spot } = unit; return !!spot && (unit.state === 'praying' || Math.hypot((unit.state === 'moving' ? unit.requestedTargetX : unit.x) - spot.x, (unit.state === 'moving' ? unit.requestedTargetY : unit.y) - spot.y) < 70); };
    const worshippers = shrine => priestsOf(shrine.player).filter(unit => unit.shrineId === shrine.id && bound(unit));

    function sendToPray(shrine, units) {
        if (!isShrine(shrine)) return 0;
        const there = worshippers(shrine), taken = new Set(there.map(unit => unit.prayer)), spots = places(shrine);
        let sent = 0;
        for (const unit of units) {
            if (!isPriest(unit) || unit.player !== shrine.player || !(unit.health > 0) || !isUnitOnBattlefield(unit) || there.includes(unit)) continue;
            const free = spots.findIndex((_, i) => !taken.has(i));
            if (free < 0) break;
            const spot = clampTargetToAllowed(unit, spots[free].x, spots[free].y);
            unit.target = null;
            Object.assign(unit, { shrineId: shrine.id, prayer: free, prayerSpot: spot, state: 'idle' });
            if (getDistance(unit, spot) > 8) setUnitDestination(unit, spot.x, spot.y);          // a way not found yet is looked for again
            taken.add(free);
            sent++;
        }
        return sent;
    }

    const rise = unit => { unit.shrineId = unit.prayer = unit.prayerSpot = null; if (unit.state === 'praying') unit.state = 'idle'; };

    function findWounded(unit) {
        let best = null, worst = 0;
        for (const ally of getNearbyUnits(unit, FAITH.seek)) {
            if (ally === unit || !onSameSide(ally, unit) || !(ally.health > 0) || !isUnitOnBattlefield(ally) || !isLiving(ally) || getDistance(unit, ally) > FAITH.seek) continue;
            const most = mostHealth(ally), need = (most - ally.health) / most;
            if (need > 0.04 && need > worst && (typeof Terrain === 'undefined' || !Terrain.active() || Terrain.sameLand(unit.x, unit.y, ally.x, ally.y))) { best = ally; worst = need; }
        }
        return best;
    }

    // A computer's priests keep up with its soldiers.
    function followArmy(unit) {
        if (!isComputerFaction(unit)) return;
        const fighter = getUnitsForPlayer(unit.player).filter(ally => !isPriest(ally) && isLiving(ally) && ally.state === 'attacking' && ally.health > 0 && isUnitOnBattlefield(ally))
            .sort((a, b) => getDistance(unit, a) - getDistance(unit, b))[0];
        if (fighter && unit.state === 'idle' && getDistance(unit, fighter) > 260) Wits.march(unit, fighter);
    }

    function goNear(unit, target, gap) {
        const goal = target.width ? getCombatCenter(target) : target, dx = unit.x - goal.x, dy = unit.y - goal.y, away = Math.hypot(dx, dy) || 1;
        if (away <= gap) return false;
        const spot = clampTargetToAllowed(unit, goal.x + dx / away * gap, goal.y + dy / away * gap);
        // A computer's priest looks for its way in turn, so that a new one never holds up the game.
        if (isComputerFaction(unit)) { Wits.march(unit, spot); return true; }
        return setUnitDestination(unit, spot.x, spot.y);
    }

    // Everything a priest does but walk. True when nothing else need look at the unit this step.
    function updatePriest(unit, deltaTime, config) {
        if (unit.state === 'attacking') {            // sent along with an attack: follow it, but strike no one
            const target = unit.target;
            unit.target = null;
            unit.state = 'idle';
            if (target) goNear(unit, target, 280 + (target.width || 0) / 2);
            return true;
        }
        if (unit.state === 'praying') {
            if (!isShrine(findBuildingById(unit.shrineId))) rise(unit);
            return true;
        }
        if (unit.state !== 'idle' && unit.state !== 'healing') { if (unit.state === 'moving' && unit.target) unit.target = null; return false; }
        if (unit.shrineId != null) {
            const shrine = findBuildingById(unit.shrineId);
            if (isShrine(shrine) && getDistance(unit, unit.prayerSpot) < 70) { unit.state = 'praying'; unit.target = shrine; return true; }
            rise(unit);
        }
        let ally = unit.state === 'healing' ? unit.target : null;
        if (ally && (!(ally.health > 0) || !isUnitOnBattlefield(ally) || ally.health >= mostHealth(ally) - 0.01 || getDistance(unit, ally) > FAITH.seek * 1.3)) ally = null;
        if (!ally) {
            if ((unit.lookIn = (unit.lookIn || 0) - deltaTime) > 0) { unit.state = 'idle'; unit.target = null; return true; }
            unit.lookIn = 500;
            ally = findWounded(unit);
            if (!ally) { unit.state = 'idle'; unit.target = null; followArmy(unit); return true; }
            Object.assign(unit, { state: 'healing', target: ally, healPath: null, atWork: false });
        }
        if (getDistance(unit, ally) > FAITH.reach) {
            unit.atWork = false;
            keepRoute(unit, 'healPath', ally, deltaTime);
            if (!followRoute(unit, 'healPath', config)) stepTowards(unit, ally.x, ally.y, config.speed);
            return true;
        }
        unit.atWork = true;
        ally.health = Math.min(mostHealth(ally), ally.health + FAITH.heal * deltaTime / 1000);
        return true;
    }

    // ---- Blessings ----
    const fighting = unit => isLiving(unit) && unit.type !== 'villager';
    function gathered(owner, wanted) {
        const found = new Set();
        for (const priest of priestsOf(owner)) for (const unit of getNearbyUnits(priest, FAITH.circle)) {
            if (unit.player === owner && unit.health > 0 && isUnitOnBattlefield(unit) && getDistance(priest, unit) <= FAITH.circle && wanted(unit)) found.add(unit);
        }
        return [...found];
    }

    // Why a blessing cannot be spoken, or null. `ids` as in BLESSINGS.
    function hindrance(owner, id) {
        const blessing = BLESSINGS[id], own = purse(owner);
        if (!blessing || !known(owner).includes(id)) return 'Your faith does not know this blessing.';
        if (!shrinesOf(owner).length) return 'You need a finished shrine.';
        const wait = (own.rest[id] || 0) - clock();
        if (wait > 0) return `Can be spoken again in ${Math.ceil(wait / 1000)} s.`;
        if (own.points < blessing.cost) return `Needs ${blessing.cost} Faith. You have ${Math.floor(own.points)}.`;
        return null;
    }

    function speak(owner, id, spot) {
        const blessing = BLESSINGS[id], say = text => { if (owner === getLocalPlayerId()) showNotification(text); return false; };
        const why = hindrance(owner, id) || (AIMED[id] ? Aiming.hindrance(owner, spot, id) : null);
        if (why) return say(why);
        const own = purse(owner), now = clock(), spots = [];
        if (id === 'mending') {
            const hurt = gathered(owner, unit => isLiving(unit) && unit.health < mostHealth(unit) - 0.5);
            if (!hurt.length) return say('No wounded stand near a priest.');
            for (const unit of hurt) { const most = mostHealth(unit); unit.health = Math.min(most, unit.health + most * 0.4); }
            spots.push(...priestsOf(owner));
        } else if (id === 'harvest') {
            const fields = Farms.ripen(owner);
            if (!fields.length) return say('No field of yours is growing.');
            spots.push(...fields.map(getCombatCenter));
        } else if (id === 'storm') {
            spots.push(Storms.call(owner, spot, shrinesOf(owner)));
            Villages.offend(owner, spot, STORM.reach, 25);
        } else if (id === 'drought') {
            spots.push(...shrinesOf(owner).slice(0, 1).map(getCombatCenter));
            Droughts.call(owner, spot);
            Villages.offend(owner, spot, DROUGHT.most, 25, true);
        } else if (blessing.ward) {
            own.ward = now + blessing.lasts;
            spots.push(...shrinesOf(owner).map(getCombatCenter), ...priestsOf(owner));
        } else {
            const troops = gathered(owner, fighting);
            if (!troops.length) return say('No troops stand near a priest.');
            for (const unit of troops) unit.blessing = { kind: blessing.kind, until: now + blessing.lasts };
            spots.push(...priestsOf(owner));
        }
        own.points -= blessing.cost;
        own.rest[id] = now + (blessing.rests || FAITH.rest);
        const signs = gameState.miracles ||= [];
        for (const { x, y } of spots.slice(0, 12)) signs.push({ id: generateId(), blessing: id, x: Math.round(x), y: Math.round(y), time: now });
        if (typeof SFX !== 'undefined') SFX.signal(owner, 'blessing');
        if (owner === getLocalPlayerId()) showNotification(`${blessing.name}!`);
        return true;
    }

    const blessingOf = unit => {
        const own = unit.blessing;
        if (!own) return null;
        if (typeof own === 'string') return own;                    // as a guest sees it
        if (own.until > clock()) return own.kind;
        unit.blessing = null;
        return null;
    };
    const isWarded = owner => (gameState.faith?.[owner]?.ward || 0) > clock();
    const paceOf = (unit, config) => blessingOf(unit) === 'road' ? { ...config, speed: config.speed * 1.4 } : config;

    // Damage as blessings change it, on both sides of a blow
    function temper(target, damage, attacker) {
        if (attacker?.blessing && blessingOf(attacker) === 'fury') damage *= 1.4;
        if (target.width) return isWarded(target.player) ? damage * 0.25 : damage;
        if (blessingOf(target) === 'oath') damage *= 0.6;
        if (attacker?.blessing && attacker.health > 0 && blessingOf(attacker) === 'thirst') attacker.health = Math.min(mostHealth(attacker), attacker.health + damage * 0.4);
        return damage;
    }

    // ---- The gathering of Faith ----
    let since = 0, thought = 0;
    function update(deltaTime) {
        if ((since += deltaTime) < 500) return;
        const seconds = since / 1000, signs = gameState.miracles;
        since = 0;
        while (signs?.length && clock() - signs[0].time > 1500) signs.shift();
        const shrines = getAllBuildings().filter(isShrine);
        for (const owner of new Set([...shrines.map(shrine => shrine.player), ...Object.keys(gameState.faith || {})])) {
            const own = purse(owner), ours = shrines.filter(shrine => shrine.player === owner);
            const praying = ours.length ? priestsOf(owner).filter(unit => unit.state === 'praying').length : 0;
            // While a debt to the witch stands (js/witch.js), prayer pays it off instead.
            const owing = Witch.owes(owner);
            if (owing) Witch.atone(owner, praying, seconds);
            own.rate = Math.round((ours.length * FAITH.shrine + (owing ? 0 : praying * FAITH.prayer)) * 100) / 100;
            own.points = Math.min(FAITH.most, own.points + own.rate * seconds);
        }
        if ((thought += seconds) < 3) return;
        thought = 0;
        for (const owner of new Set(shrines.map(shrine => shrine.player))) if (isComputerFaction(owner)) decide(owner);
    }

    // When a computer kingdom prays: in a fight its priests stand in, or when its walls are struck.
    function decide(owner) {
        const own = getCivilizationId(owner), fresh = entity => clock() - (entity.lastHurt ?? -1e9) < 5000;
        if (BLESSINGS[own].ward ? getBuildingsForPlayer(owner).some(fresh) : gathered(owner, unit => fighting(unit) && fresh(unit)).length >= 3) { if (!hindrance(owner, own)) return speak(owner, own); }
        if (!hindrance(owner, 'mending') && gathered(owner, unit => isLiving(unit) && unit.health < mostHealth(unit) * 0.6).length >= 4) return speak(owner, 'mending');
        if (purse(owner).points > 170 && !hindrance(owner, 'harvest') && speak(owner, 'harvest')) return;
        const spot = hindrance(owner, 'storm') ? null : Storms.targetFor(owner);
        if (spot) return speak(owner, 'storm', spot);
        const fields = hindrance(owner, 'drought') ? null : Droughts.targetFor(owner);
        if (fields) speak(owner, 'drought', fields);
    }

    // A new priest kneels at the shrine that taught them, unless told where to gather.
    const ordained = (unit, building) => { if (isPriest(unit) && building?.type === 'shrine' && !building.rallyPoint) sendToPray(building, [unit]); };

    // ---- Orders and panel ----
    function orderPrayer(shrine, units) {
        const priests = units.filter(isPriest);
        if (Multiplayer.isClient) { Multiplayer.sendCommand({ action: 'PRAY', buildingId: shrine.id, unitIds: priests.map(unit => unit.id) }); return priests.length; }
        return sendToPray(shrine, priests);
    }
    function orderBlessing(id) {
        const why = hindrance(getLocalPlayerId(), id);
        if (why) return showNotification(why);
        if (AIMED[id]) Aiming.start(id);
        else if (Multiplayer.isClient) Multiplayer.sendCommand({ action: 'BLESS', blessing: id });
        else speak(getLocalPlayerId(), id);
    }

    const faithMark = '<i class="goods faith" role="img" aria-label="Faith"></i>';
    function showActions(building, list) {
        for (const id of known(building.player)) {
            const { name, cost, icon, desc } = BLESSINGS[id], tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'command-tile blessing-card';
            tile.dataset.blessing = id;
            tile.innerHTML = `<span class="tile-scene"><img src="assets/ui/faith/${icon}.webp" alt=""></span>
                <span class="command-name">${name}</span><span class="command-cost"></span><span class="progress-bar"><span class="progress-fill"></span></span>`;
            tile.addEventListener('click', () => orderBlessing(id));
            attachGameTooltip(tile, () => { const why = hindrance(getLocalPlayerId(), id); return `<strong>${name}</strong><div class="command-cost">${faithMark} ${cost}</div><p>${desc}</p>${why ? `<p>${why}</p>` : ''}`; });
            list.append(tile);
        }
        refreshPanel(list);
    }

    function refreshPanel(list) {
        const owner = getLocalPlayerId(), own = purse(owner);
        for (const tile of list.querySelectorAll('.blessing-card')) {
            const id = tile.dataset.blessing, { cost } = BLESSINGS[id], wait = Math.max(0, (own.rest[id] || 0) - clock()), ready = !wait && own.points >= cost;
            tile.classList.toggle('disabled', !ready);
            tile.setAttribute('aria-disabled', String(!ready));
            const key = wait ? `${Math.ceil(wait / 1000)} s` : `${cost}`;
            if (tile.dataset.shown !== key) { tile.dataset.shown = key; tile.querySelector('.command-cost').innerHTML = wait ? key : `${faithMark} ${cost}`; }
            tile.querySelector('.progress-fill').style.width = `${Math.round((wait ? 1 - wait / (BLESSINGS[id].rests || FAITH.rest) : Math.min(1, own.points / cost)) * 100)}%`;
        }
    }

    // The counter at the top appears with the first shrine.
    function refreshCounter() {
        const box = document.getElementById('faith-box');
        if (!box) return;
        const owner = getLocalPlayerId(), own = gameState.faith?.[owner], shown = !!own && (own.points > 0 || own.rate > 0);
        if (box.hidden === shown) box.hidden = !shown;
        if (!shown) return;
        const count = document.getElementById('faith-count'), rate = document.getElementById('faith-rate'), points = String(Math.floor(own.points)), gain = own.rate.toFixed(1);
        if (count.textContent !== points) count.textContent = points;
        if (rate.textContent !== gain) rate.textContent = gain;
        box.title = `Faith: ${FAITHS[getCivilizationId(owner)].name}. You can hold ${FAITH.most}.`;
    }

    const snapshot = owner => { const own = gameState.faith?.[owner]; return own ? { points: Math.floor(own.points), rate: own.rate, rest: { ...own.rest }, ward: own.ward } : null; };

    return { isPriest, isShrine, purse, known, places, worshippers, sendToPray, updatePriest, hindrance, speak, blessingOf, isWarded, paceOf, temper, update, ordained,
        orderPrayer, orderBlessing, showActions, refreshPanel, refreshCounter, snapshot };
})();
