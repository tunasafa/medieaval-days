// The design tables are the inputs. Keep experimental rules out of the live game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const lan = require('../js/lan-rules');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const config = vm.runInNewContext(read('js/config.js') + '\nGAME_CONFIG');
const feudal = { gameState: {}, isRealm: () => false, getAgeForPlayer: () => 'Banner Days' };
vm.runInNewContext(read('js/upgrades.js'), feudal);
const design = read('docs/civilizations.md');
const fleets = read('docs/vehicles-and-fleets.md');
const roster = new Set([...Object.values(lan.civilizations), ...config.enemyFactions].map(c => c.name));

// Read only the simple numeric tables. The surrounding prose can change freely.
function rows(source, firstHeading) {
    const lines = source.split(/\r?\n/);
    const start = lines.findIndex(line => line.startsWith('| ' + firstHeading + ' |'));
    assert.ok(start >= 0, 'Missing table for ' + firstHeading);
    const result = [];
    for (let i = start + 2; lines[i]?.startsWith('|'); i++) {
        result.push(lines[i].split('|').slice(1, -1).map(cell => cell.trim()));
    }
    return result;
}

const sum = values => values.reduce((total, value) => total + value, 0);
const columnTotals = matrix => matrix[0].map((_, i) => sum(matrix.map(row => row[i])));
const round = value => Number(value.toFixed(1));

function scorecard(source, heading) {
    const profiles = rows(source, heading).map(([name, ...cells]) => {
        const points = cells.map(Number);
        const total = points.pop();
        assert.equal(total, 100, name);
        assert.equal(sum(points), total, name);
        assert.deepEqual([...points].sort((a, b) => a - b), [16, 18, 20, 22, 24], name);
        return { name, points };
    });
    assert.deepEqual(columnTotals(profiles.map(p => p.points)), [100, 100, 100, 100, 100]);
    for (const [i, a] of profiles.entries()) {
        for (const b of profiles.slice(i + 1)) {
            const wins = a.points.filter((value, j) => value > b.points[j]).length;
            const losses = a.points.filter((value, j) => value < b.points[j]).length;
            assert.deepEqual([wins, losses].sort(), [2, 3], a.name + ' vs ' + b.name);
        }
    }
    return profiles;
}

const profiles = scorecard(design, 'Civilization | Archery');
assert.deepEqual(profiles.map(p => p.name).sort(), [...roster].sort(), 'Cover each civilization once');
const pairs = profiles.length * (profiles.length - 1) / 2;
const prices = rows(design, 'Investment').map(([, ...cells]) => cells.map(Number));
const fullCost = prices.pop();
assert.deepEqual(columnTotals(prices), fullCost, 'Full branch investment');
const troops = rows(design, 'Exclusive troop');
assert.equal(troops.length, profiles.length);
const work = Object.fromEntries(rows(design, 'Purchase').map(([kind, seconds]) => [kind, parseFloat(seconds)]));
const race = rows(design, 'First combat order');
assert.equal(race.length, profiles.length);

function checkBannerRace(recruit, muster, costs) {
    // Both queues start empty. A queued research job cannot speed up an existing order.
    const seconds = (base, kind = 'unit') => feudal.getProductionTimeMs(base, kind, 'player') / 1000;
    const paired = recruit === 'Longwatch';
    const cost = paired ? columnTotals([costs.Troop, costs.Specialist]) : costs.Troop;
    const first = seconds(work.Troop / muster + (paired ? work.Specialist : 0));
    const facility = (paired ? 0 : seconds(work.Specialist)) + seconds(work.Tool, 'research');
    const complete = Math.max(first, facility);
    const row = race.find(([name]) => name.startsWith(recruit));
    assert.ok(row, 'Missing Banner benchmark for ' + recruit);
    const [food, wood, stone, gold] = cost;
    assert.equal(stone, 0, recruit);
    assert.deepEqual(row.slice(1).map(Number), [food, wood, gold, paired ? 2 : 1, round(first), round(complete)],
        recruit + ' Banner cost, population or timing changed');
}

const names = new Set();
const sections = design.split(/^## /m);
for (const { name, points } of profiles) {
    const section = sections.find(s => s.split(/\r?\n/, 1)[0] === name);
    assert.ok(section, 'Missing design for ' + name);
    const orders = rows(section, 'Banner order');
    assert.deepEqual(orders.map(row => row[0]), ['Hall', 'Facility', 'Troop', 'Specialist', 'Tool'], name);
    const costs = {};
    for (const [kind, item, ...cells] of orders) {
        assert.ok(item && !names.has(item), 'Duplicate or missing exclusive order ' + item);
        names.add(item);
        const cost = cells.slice(0, 4).map(Number);
        assert.ok(cost.every(n => Number.isInteger(n) && n >= 0), item);
        if (kind === 'Troop') assert.equal(sum(cost), 120, item);
        costs[kind] = cost;
    }
    assert.deepEqual(columnTotals(Object.values(costs)), prices[0], name + ' Banner investment');

    // At peak, one stat beats the comparable Banner recruit by 20%.
    // The same civilization modifier applies to both units, so it cancels.
    const recruit = orders.find(([kind]) => kind === 'Troop')[1];
    checkBannerRace(recruit, points[4] / 20, costs);
    const profile = troops.find(([item]) => item === recruit);
    assert.ok(profile, 'Missing troop profile for ' + recruit);
    const [, hp, attack, speed, range, stat, peak] = profile;
    const base = { HP: +hp, Attack: +attack, Speed: +speed, Range: +range };
    const common = config.units[recruit === 'Longwatch' ? 'crossbowman' : 'axeman'];
    const reference = { HP: common.maxHealth, Attack: common.attack, Speed: common.speed, Range: common.attackRange };
    assert.ok(+peak >= base[stat] && Math.abs(+peak / reference[stat] - 1.2) < 1e-9, recruit + ' specialty');
    assert.ok(Object.keys(base).every(key => base[key] > 0 && (key === stat || base[key] <= reference[key])),
        recruit + ' can exceed its counterpart only in its specialty');
    assert.ok(Object.keys(base).some(key => base[key] < reference[key]), recruit + ' needs a tradeoff');
}

const { archer, warrior, warship } = config.units;
const wall = config.buildings.cityWall.maxHealth;
console.table(profiles.map(({ name, points }) => {
    const [archery, endurance, march, breach, muster] = points.map(n => n / 20);
    // Idealized 60 Hz walk to melee range. The first hit lands on arrival.
    const hits = Math.ceil(wall / (warrior.attack * breach));
    const breachTime = distance => distance / (60 * warrior.speed * march) + hits - 1;
    return {
        civilization: name,
        'Archer hit': round(archer.attack * archery),
        'Warrior HP': warrior.maxHealth * endurance,
        'Warrior train (s)': round(warrior.buildTime / muster),
        'Warrior 600 + wall (s)': round(breachTime(600)),
        'Warrior 3600 + wall (s)': round(breachTime(3600))
    };
}));
console.log(profiles.length + ' equal budgets, ' + pairs + ' pairings split 3–2. Core cost (food, wood, stone, gold)', fullCost);
console.log('Banner specialty, cost, population and queue timing checks passed for all ' + troops.length + ' recruits.');

// Each slot replaces a menu entry. One support vehicle was already counted above.
const slots = rows(fleets, 'Slot | Age');
const slotNames = ['Cart', 'Support', 'Field', 'Engine', 'Fisher', 'Ferry', 'Escort', 'Flagship'];
assert.deepEqual(slots.map(row => row[0]), slotNames);
const vehiclePrices = slots.map(([, , , wood, gold]) => [0, +wood, 0, +gold]);
const combined = rows(fleets, 'Combined investment').map(([, ...cost]) => cost.map(Number));
const combinedTotal = combined.pop();
assert.deepEqual(vehiclePrices[1], prices[1], 'Support cost matches the core sheet');
assert.deepEqual(combined, [
    fullCost, columnTotals(vehiclePrices.slice(0, 4)), columnTotals(vehiclePrices.slice(4)),
    vehiclePrices[1].map(n => n ? -n : 0), [0, 60, 0, 40], [0, 60, 0, 40]
]);
assert.deepEqual(columnTotals(combined), combinedTotal, 'Combined investment');

const engineStats = rows(fleets, 'Engine | Reach');
const wallTrials = rows(fleets, 'Wall trial');
const ferries = rows(fleets, 'Ferry | Seats');
const escorts = scorecard(fleets, 'Escort | Reach');
for (const table of [engineStats, wallTrials, ferries, escorts]) assert.equal(table.length, profiles.length);
const fleetSections = fleets.split(/^## /m);
const fleetTrials = profiles.map(({ name, points }) => {
    const section = fleetSections.find(s => s.split(/\r?\n/, 1)[0] === name);
    assert.ok(section, 'Missing fleet for ' + name);
    const units = rows(section, 'Slot | Unit');
    const tools = rows(section, 'Tool slot');
    assert.deepEqual(units.map(row => row[0]), slotNames, name);
    assert.deepEqual(tools.map(row => row[0]), ['Specialist', 'Craft', 'Craft', 'Travel', 'Travel'], name);
    const coreSection = sections.find(s => s.split(/\r?\n/, 1)[0] === name);
    assert.equal(tools[0][1], rows(coreSection, 'Banner order').find(([kind]) => kind === 'Tool')[1]);
    assert.ok(coreSection.includes('Castle vehicle — ' + units[1][1]), name + ' support vehicle');
    for (const [, item] of [...units, ...tools.slice(1)]) {
        assert.ok(item && !names.has(item), 'Duplicate or missing exclusive item ' + item);
        names.add(item);
    }
    const vehicles = {};
    for (const [slot, unit, hp, speed] of units) {
        assert.ok(+hp > 0 && +speed > 0, unit);
        vehicles[slot] = { unit, hp: +hp, speed: +speed };
    }
    const { Engine, Ferry, Escort } = vehicles;
    const scores = escorts.find(row => row.name === Escort.unit)?.points;
    assert.ok(scores, 'Missing escort scores for ' + Escort.unit);
    assert.equal(Escort.hp, warship.maxHealth * scores[1] / 20);
    assert.ok(Math.abs(Escort.speed - warship.speed * scores[2] / 20) < 1e-9, Escort.unit);

    const stats = engineStats.find(([unit]) => unit === Engine.unit);
    const trial = wallTrials.find(([unit]) => unit === Engine.unit);
    assert.ok(stats && trial, 'Missing wall trial for ' + Engine.unit);
    const [reach, setup, cycle, hit] = stats.slice(1, 5).map(Number);
    // Compare the unassisted trial with the same engine using one ration or reserve.
    const hits = bonus => Math.ceil(wall / ((hit + bonus) * points[3] / 20));
    function finish(distance, supported = false) {
        const walk = Math.max(0, distance - reach);
        const sprint = supported && Engine.unit === 'Sunwheel' ? Math.min(walk, 6 * 60 * 2.2) : 0;
        const travel = sprint / (60 * 2.2) + (walk - sprint) / (60 * Engine.speed);
        const echo = supported && Engine.unit === 'Midnight Bell' ? 60 : 0;
        return travel + setup + (hits(echo) - 1) * cycle;
    }
    assert.deepEqual(trial.slice(1).map(Number), [hits(0), ...[0, 960, 2400].map(d => round(finish(d)))], Engine.unit);

    const ferry = ferries.find(([unit]) => unit === Ferry.unit);
    assert.ok(ferry, 'Missing crossing trial for ' + Ferry.unit);
    const [, seats, speed, ...times] = ferry.map(Number);
    assert.equal(speed, Ferry.speed, Ferry.unit);
    assert.ok(Number.isInteger(seats) && seats >= 6, 'Must carry one engine ' + Ferry.unit);
    const crossing = passengers => (2 * Math.ceil(passengers / seats) - 1) * 900 / (60 * speed);
    assert.deepEqual(times, [4, 8, 12].map(n => round(crossing(n))), Ferry.unit);
    return { engine: Engine.unit, hp: Engine.hp, hits: hits(0), finish, ferry: Ferry.unit, seats, crossing };
});

const engineWinners = new Set();
for (const [distance, loss, expected, seconds] of rows(fleets, 'Start distance')) {
    const survivors = fleetTrials.map(({ engine, hp, finish }) => ({ engine, hp, duration: finish(+distance, true) }))
        .filter(row => row.hp > row.duration * loss)
        .sort((a, b) => a.duration - b.duration);
    const [winner, runnerUp] = survivors;
    assert.equal(winner?.engine, expected, 'Engine trial at distance ' + distance);
    assert.equal(round(winner.duration), +seconds, expected);
    if (+loss > 0) assert.equal(survivors.length, 1, 'Only one engine should survive sustained pressure');
    if (runnerUp) assert.ok(winner.duration < runnerUp.duration, 'Tied engine trial at ' + distance);
    engineWinners.add(winner.engine);
}
assert.equal(engineWinners.size, profiles.length, 'Every engine needs a winning scenario');

// Each ferry should be the unique fastest for at least one group size.
const groups = [6, 7, 8, 10, 12];
const winners = groups.map(n => {
    const [first, second] = [...fleetTrials].sort((a, b) => a.crossing(n) - b.crossing(n));
    assert.ok(first.crossing(n) < second.crossing(n), 'Tied crossing for ' + n);
    return first.ferry;
});
assert.equal(new Set(winners).size, profiles.length, 'Every ferry needs a winning crossing');
console.table(fleetTrials.map(({ engine, hits, finish, ferry, seats }) => ({
    engine, hits, '960 away (s)': round(finish(960)), ferry, seats, 'Fastest for': groups[winners.indexOf(ferry)]
})));
console.log('40 vehicles, 25 tools and 5 escort budgets checked. Combined cost (food, wood, stone, gold)', combinedTotal);
