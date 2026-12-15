// The design tables are the inputs. Keep experimental rules out of the live game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const lan = require('../js/lan-rules');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const config = vm.runInNewContext(read('js/config.js') + '\nGAME_CONFIG');
const design = read('docs/civilizations.md');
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
const profiles = rows(design, 'Civilization | Archery').map(([name, ...cells]) => {
    const points = cells.map(Number);
    const total = points.pop();
    assert.equal(total, 100, name);
    assert.equal(sum(points), total, name);
    assert.deepEqual([...points].sort((a, b) => a - b), [16, 18, 20, 22, 24], name);
    return { name, points };
});

assert.deepEqual(profiles.map(p => p.name).sort(), [...roster].sort(), 'Cover each civilization once');
assert.deepEqual(columnTotals(profiles.map(p => p.points)), [100, 100, 100, 100, 100]);
let pairs = 0;
for (const [i, a] of profiles.entries()) {
    for (const b of profiles.slice(i + 1)) {
        const wins = a.points.filter((value, j) => value > b.points[j]).length;
        const losses = a.points.filter((value, j) => value < b.points[j]).length;
        assert.deepEqual([wins, losses].sort(), [2, 3], a.name + ' vs ' + b.name);
        pairs++;
    }
}

const prices = rows(design, 'Investment').map(([, ...cells]) => cells.map(Number));
const fullCost = prices.pop();
assert.deepEqual(columnTotals(prices), fullCost, 'Full branch investment');
const troops = rows(design, 'Exclusive troop');
assert.equal(troops.length, profiles.length);
const names = new Set();
const sections = design.split(/^## /m);
for (const { name } of profiles) {
    const section = sections.find(s => s.split(/\r?\n/, 1)[0] === name);
    assert.ok(section, 'Missing design for ' + name);
    const orders = rows(section, 'Feudal order');
    assert.deepEqual(orders.map(row => row[0]), ['Hall', 'Facility', 'Troop', 'Specialist', 'Tool'], name);
    const costs = orders.map(([kind, item, ...cells]) => {
        assert.ok(item && !names.has(item), 'Duplicate or missing exclusive order ' + item);
        names.add(item);
        const cost = cells.slice(0, 4).map(Number);
        assert.ok(cost.every(n => Number.isInteger(n) && n >= 0), item);
        if (kind === 'Troop') assert.equal(sum(cost), 120, item);
        return cost;
    });
    assert.deepEqual(columnTotals(costs), prices[0], name + ' Feudal investment');

    // At peak, one stat beats the comparable Feudal recruit by 20%.
    // The same civilization modifier applies to both units, so it cancels.
    const recruit = orders.find(([kind]) => kind === 'Troop')[1];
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

const { archer, warrior, catapult } = config.units;
const wall = config.buildings.cityWall.maxHealth;
const round = value => Number(value.toFixed(1));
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
        'Catapult hits on wall': Math.ceil(wall / (catapult.attack * breach)),
        'Warrior 600 + wall (s)': round(breachTime(600)),
        'Warrior 3600 + wall (s)': round(breachTime(3600))
    };
}));
console.log(profiles.length + ' equal budgets, ' + pairs + ' pairings split 3–2. Full cost (food, wood, stone, gold):', fullCost);
