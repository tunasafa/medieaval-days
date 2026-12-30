// Ways: the land remembers where workers walk. Grass wears down to a path, and grows back when nobody comes.
// With Gravel Ways and Paved Ways (js/crafts.js) the same feet lay gravel and paving, which stays.
//   - Everyone goes faster on them, foes as well.
//   - Nobody plans them: they join the places people really go to and from.
// The world is a grid of small squares, each with a wear from 0 to 255: a third for each stage.
// js/battlefield-3d.mjs paints the ground from it.

const WAY = {
    cell: 40, stage: 85,
    tread: 13,                                      // wear a second under one worker
    heals: 0.2,                                     // and what the grass takes back
    paces: [[215, 1.3], [130, 1.2], [45, 1.1]],
    firm: 130                                       // from here on wheels roll as on a road
};

const Ways = (() => {
    const BLOCK = 16, DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
    let columns = 0, rows = 0, wear = new Float32Array(0), known = new Uint8Array(0);
    let worn = new Set();                           // squares with any wear
    let fresh = new Set();                          // squares the picture of the ground has yet to follow
    let untold = new Set(), blocks = {}, toldAt = -Infinity;        // what the guest has not been told yet
    let since = 0, healing = 0;

    function reset() {
        columns = Math.ceil(GAME_CONFIG.world.width / WAY.cell); rows = Math.ceil(GAME_CONFIG.world.height / WAY.cell);
        wear = new Float32Array(columns * rows); known = new Uint8Array(columns * rows);
        worn = new Set(); fresh = new Set(); untold = new Set(); blocks = {};
        toldAt = -Infinity; since = healing = 0;
    }

    const indexOf = (x, y) => { const i = Math.floor(x / WAY.cell), j = Math.floor(y / WAY.cell); return i >= 0 && j >= 0 && i < columns && j < rows ? j * columns + i : -1; };
    const at = (x, y) => { const k = indexOf(x, y); return k < 0 ? 0 : wear[k]; };

    function set(k, value) {
        wear[k] = value;
        if (value > 0) worn.add(k); else worn.delete(k);
        // Two whole steps of wear show; less than that is not worth a new picture.
        if (Math.abs(value - known[k]) >= 3 || (!value && known[k])) { known[k] = value; fresh.add(k); untold.add(k); }
    }

    // Wear is shared among the four squares nearest to the feet, so that slanting ways run smooth.
    function tread(x, y, amount, most) {
        const u = x / WAY.cell - 0.5, v = y / WAY.cell - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
        for (const [di, dj, share] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) {
            const c = i + di, r = j + dj;
            if (share < 0.02 || c < 0 || r < 0 || c >= columns || r >= rows) continue;
            const k = r * columns + c;
            if (wear[k] < most) set(k, Math.min(most, wear[k] + amount * share));
        }
    }

    const walks = unit => unit.type === 'villager' && unit.health > 0 && !unit.leg && !unit.way && isUnitOnBattlefield(unit) && (unit.state === 'returning' || unit.state === 'gathering' || unit.state === 'moving');
    function update(deltaTime) {
        if ((since += deltaTime) < 200) return;
        const seconds = since / 1000;
        since = 0;
        if (!columns) reset();
        for (const unit of getAllUnits()) {
            if (unit.type !== 'villager') continue;
            const moved = Math.hypot(unit.x - (unit.__trodX ?? unit.x), unit.y - (unit.__trodY ?? unit.y));
            unit.__trodX = unit.x; unit.__trodY = unit.y;
            if (moved < 5 || moved > 120 || !walks(unit) || isPointInWater(unit.x, unit.y)) continue;
            if (unit.farmId != null && Farms.at(unit.x, unit.y)) continue;            // nobody paves a field
            tread(unit.x, unit.y, WAY.tread * seconds, WAY.stage * (1 + Crafts.levelOf('way', { player: unit.player })));
        }
        if ((healing += seconds) < 5) return;
        for (const k of [...worn]) if (wear[k] <= WAY.stage) set(k, Math.max(0, wear[k] - WAY.heals * healing));
        healing = 0;
    }

    // A map's own paving counts too: the better of the two is what one walks on.
    function paceOf(unit, config) {
        const wearHere = at(unit.x, unit.y);
        if (wearHere < 45 || GAME_CONFIG.units[unit.type]?.vessel) return config;
        const pace = WAY.paces.find(([from]) => wearHere >= from)[1] / Math.max(1, Terrain.active() ? Terrain.pace(unit.x, unit.y) : 1);
        return pace > 1 ? { ...config, speed: config.speed * pace } : config;
    }

    // For the guest: blocks of squares, one letter each, told only while the guest can see them.
    function snapshot(visible) {
        const now = gameState.gameTime || 0;
        if (!columns || (now - toldAt < 1500 && now >= toldAt)) return blocks;
        toldAt = now;
        for (const k of untold) {
            const i = k % columns, j = Math.floor(k / columns);
            if (!visible({ x: (i + 0.5) * WAY.cell, y: (j + 0.5) * WAY.cell })) continue;
            untold.delete(k);
            const key = `way:${Math.floor(i / BLOCK)},${Math.floor(j / BLOCK)}`, n = (j % BLOCK) * BLOCK + i % BLOCK, letters = blocks[key] || '0'.repeat(BLOCK * BLOCK);
            blocks[key] = letters.slice(0, n) + DIGITS[Math.round(wear[k] / 255 * 35)] + letters.slice(n + 1);
        }
        return blocks;
    }
    function receive(key, letters) {
        if (!columns) reset();
        const [bi, bj] = key.slice(4).split(',').map(Number);
        if (typeof letters !== 'string' || letters.length !== BLOCK * BLOCK || !Number.isInteger(bi) || !Number.isInteger(bj)) return;
        for (let n = 0; n < letters.length; n++) {
            const i = bi * BLOCK + n % BLOCK, j = bj * BLOCK + Math.floor(n / BLOCK), digit = DIGITS.indexOf(letters[n]);
            if (i >= 0 && j >= 0 && i < columns && j < rows && digit >= 0) { const k = j * columns + i, value = digit / 35 * 255; if (Math.abs(value - wear[k]) > 1) set(k, value); }
        }
    }

    const field = () => ({ columns, rows, wear, fresh });
    return { reset, at, tread, update, paceOf, snapshot, receive, field };
})();
