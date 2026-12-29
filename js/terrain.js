// Heightfield terrain shared by the simulation, the WebGL battlefield and the
// minimap. Water always lies at height zero.
//
// Every client builds the same ground from three small values: the map id, the
// seed and the number of starting towns. Nothing here is sent over the network.

class FieldNoise {
    constructor(seed) {
        let state = seed >>> 0;
        const random = () => {
            state = (state + 0x6D2B79F5) | 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        this.random = random;
        const order = Array.from({ length: 256 }, (_, i) => i);
        for (let i = 255; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
        }
        this.perm = Uint8Array.from({ length: 512 }, (_, i) => order[i & 255]);
    }

    // Gradient noise in roughly [-1, 1].
    at(x, y) {
        const xi = Math.floor(x), yi = Math.floor(y);
        const fx = x - xi, fy = y - yi;
        const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
        const p = this.perm;
        const a = p[xi & 255], b = p[(xi + 1) & 255];
        const grad = (hash, dx, dy) => {
            const h = hash & 7;
            const gx = h < 4 ? dx : dy, gy = h < 4 ? dy : dx;
            return ((h & 1) ? -gx : gx) + ((h & 2) ? -1.2 * gy : 1.2 * gy);
        };
        const top = grad(p[a + (yi & 255)], fx, fy) * (1 - u) + grad(p[b + (yi & 255)], fx - 1, fy) * u;
        const low = grad(p[a + ((yi + 1) & 255)], fx, fy - 1) * (1 - u) + grad(p[b + ((yi + 1) & 255)], fx - 1, fy - 1) * u;
        return (top * (1 - v) + low * v) * 0.92;
    }

    fbm(x, y, octaves = 4) {
        let sum = 0, amplitude = 0.5;
        for (let i = 0; i < octaves; i++) {
            sum += this.at(x, y) * amplitude;
            const nx = x * 1.62 + y * 1.18 + 17.3;
            y = y * 1.62 - x * 1.18 + 9.1;
            x = nx;
            amplitude *= 0.5;
        }
        return sum;
    }

    // Sharp crests with detail concentrated on the high ground.
    ridged(x, y, octaves = 5) {
        let sum = 0, amplitude = 0.55, weight = 1;
        for (let i = 0; i < octaves; i++) {
            const crest = 1 - Math.abs(this.at(x, y) * 1.25);
            const value = Math.max(0, crest) ** 2 * weight;
            sum += value * amplitude;
            weight = Math.min(1, value * 1.9);
            const nx = x * 1.61 + y * 1.2 + 5.7;
            y = y * 1.61 - x * 1.2 + 13.9;
            x = nx;
            amplitude *= 0.48;
        }
        return sum;
    }
}

const Terrain = (() => {
    const cell = 32;
    const nodes = Math.round(GAME_CONFIG.world.width / cell) + 1;
    const cells = nodes - 1;
    const cellRows = Math.round(GAME_CONFIG.world.height / cell), nodeRows = cellRows + 1;
    const middle = { x: GAME_CONFIG.world.width / 2, y: GAME_CONFIG.world.height / 2 };
    const plain = 26;
    const steepest = 0.66;          // rise over run a unit can still climb
    const townReach = 820;          // level ground around every starting town
    const roadHalf = 104;

    const clamp01 = value => value < 0 ? 0 : value > 1 ? 1 : value;
    const mix = (a, b, t) => a + (b - a) * t;
    const ease = (a, b, value) => {
        const t = clamp01((value - a) / (b - a));
        return t * t * (3 - 2 * t);
    };
    // Level steps joined by steep risers, for mesas and layered canyons.
    const terrace = (height, step, sharp) => {
        const level = Math.floor(height / step), t = height / step - level;
        return (level + ease(0.5 - sharp, 0.5 + sharp, t)) * step;
    };

    let field = null;               // the finished ground, or null before a match
    let revision = 0;
    const changes = [];

    const lumps = list => (x, y) => {
        let most = 0;
        for (const [px, py, rx, ry, height] of list) {
            const d = Math.hypot((x - px) / rx, (y - py) / ry);
            if (d < 1) most = Math.max(most, height * (1 - d * d) ** 1.35);
        }
        return most;
    };

    // ---- Geography -------------------------------------------------------------
    // Tools to draw rivers, lakes and isles the way they lie in nature. Places are shares of
    // the map, widths are world units. The seed also mirrors the whole drawing, so one map has
    // four different faces.
    function geographer(water, w, h, towns, n, seed) {
        const flipX = seed & 1, flipY = seed >> 1 & 1;
        const at = (x, y) => [(flipX ? 1 - x : x) * w, (flipY ? 1 - y : y) * h];
        const placed = list => list.map(([x, y, r]) => { const [px, py] = at(x, y); return { x: px, y: py, r }; });
        // Water goes round a town instead of ending at its gate.
        const clear = line => line.map(p => {
            let { x, y } = p;
            for (const town of towns) {
                const d = Math.hypot(x - town.x, y - town.y), keep = 1480 + p.r;
                if (d < keep && d > 1) { x = town.x + (x - town.x) * keep / d; y = town.y + (y - town.y) * keep / d; }
            }
            return { x, y, r: p.r };
        });
        const even = (line, step) => {
            const points = [line[0]];
            let rest = 0;
            for (let i = 1; i < line.length; i++) {
                const a = line[i - 1], b = line[i], length = Math.hypot(b.x - a.x, b.y - a.y);
                let d = step - rest;
                for (; d <= length; d += step) points.push({ x: mix(a.x, b.x, d / length), y: mix(a.y, b.y, d / length), r: mix(a.r, b.r, d / length) });
                rest = length - (d - step);
            }
            points.push(line[line.length - 1]);
            return points;
        };
        // A river swings from side to side. `loop` near 1 gives goosenecks that almost close, and
        // the bed is wide in the bends and narrow between them.
        const river = (list, { wave = 2600, swing = 420, loop = 0.5, isles = [], kind = 'river' } = {}) => {
            const line = even(splinePolyline(placed(list), 14), 80), total = line.length * 80;
            let turn = n.at(list.length * 3.1, 7.7) * 3;
            const poly = line.map((p, i) => {
                const before = line[Math.max(0, i - 3)], after = line[Math.min(line.length - 1, i + 3)];
                const long = Math.hypot(after.x - before.x, after.y - before.y) || 1, tx = (after.x - before.x) / long, ty = (after.y - before.y) / long;
                const s = i * 80, length = wave * (1 + 0.5 * n.at(s / 4100 + 3, list[0][0] * 31));
                turn += 6.2832 * 80 / length;
                const strong = (0.75 + 0.75 * n.at(s / 3300 + 40, list[0][1] * 17)) * ease(0, 1300, Math.min(s, total - s));
                const side = Math.sin(turn) * swing * strong, back = -Math.sin(turn * 2) * loop * length / 12.566 * Math.min(1, strong);
                return { x: p.x - ty * side + tx * back, y: p.y + tx * side + ty * back, r: p.r * (1 + 0.32 * n.at(s / 950, list[0][0] * 53 + 9) + 0.16 * Math.abs(Math.sin(turn))) };
            });
            // Long islands split the stream where it has room.
            for (const [where, size] of isles) {
                const mid = Math.round(where * (poly.length - 1)), reach = Math.round(size / 80);
                const isle = [];
                for (let i = Math.max(0, mid - reach * 2); i <= Math.min(poly.length - 1, mid + reach * 2); i++) {
                    const off = (i - mid) / reach;
                    if (Math.abs(off) < 1) isle.push({ ...poly[i], r: poly[i].r * 0.75 * (1 - off * off) ** 0.7 + 12 });
                    poly[i].r *= 1 + 0.95 * Math.exp(-off * off * 1.2);
                }
                if (isle.length > 1) water.addStroke('isle', isle);
            }
            water.addStroke(kind, clear(poly));
        };
        const stroke = (kind, list) => water.addStroke(kind, even(splinePolyline(placed(list), 10), 110));
        const lake = (...arms) => arms.forEach(arm => { const line = even(splinePolyline(placed(arm), 10), 110); water.addStroke('lake', clear(line)); });
        const isle = (...arms) => arms.forEach(arm => stroke('isle', arm));
        const bay = (...arms) => arms.forEach(arm => stroke('bay', arm));
        // Strokes given in steps from a point, with the first axis along `turn`.
        const local = (kind, { x, y }, turn, size, ...arms) => arms.forEach(arm => {
            const c = Math.cos(turn) * size, v = Math.sin(turn) * size;
            water.addStroke(kind, even(splinePolyline(arm.map(([a, b, r]) => ({ x: x + a * c - b * v, y: y + a * v + b * c, r: r * size })), 10), 110));
        });
        return { at, river, lake, isle, bay, local, flip: [!!flipX, !!flipY] };
    }

    // Lava, run as a thick, sticky fluid on a coarse grid (after the MAGFLOW cellular automaton).
    // Lava only moves where it lies thicker than its yield: on a steep flank a thin flow is enough
    // and it runs off in narrow channels; on the flat it has to pile up deep, so it spreads out
    // into wide lobes. It loses heat all the time, faster where it is thin, stiffens as it cools
    // and at last sets hard where it stands. Each eruption in the list runs in turn, and all but
    // the last have long gone cold: those are fields of basalt one can walk over.
    //   eruptions: [{ steps, sources: [{ x, y, rate }], lake: { x, y, r, level } }]
    //   guard(x, y): how much faster lava chills there (near the towns, by the edge of the map)
    function eruption(kit, eruptions, guard) {
        const G = 96, W = Math.ceil(GAME_CONFIG.world.width / G), H = Math.ceil(GAME_CONFIG.world.height / G), total = W * H;
        const { height } = kit, ground = new Float32Array(total), chill = new Float32Array(total);
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
            const x = (i + 0.5) * G, y = (j + 0.5) * G, c = j * W + i;
            ground[c] = sample(height, x, y);
            chill[c] = i < 1 || j < 1 || i >= W - 1 || j >= H - 1 ? 1e3 : 1 + guard(x, y);
        }
        const start = ground.slice(), depth = new Float32Array(total), heat = new Float32Array(total), dh = new Float32Array(total), dq = new Float32Array(total);
        const arrive = new Float32Array(total), age = new Float32Array(total).fill(-1);
        const listed = new Uint8Array(total), live = [];
        const add = c => { if (!listed[c]) { listed[c] = 1; live.push(c); } };
        const around = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]];
        const offset = Int32Array.from(around, ([u, v]) => v * W + u), inverse = Float32Array.from(around, ([, , d]) => 1 / d), drops = new Float32Array(8);
        const border = new Uint8Array(total);
        for (let c = 0; c < total; c++) { const i = c % W, j = (c - i) / W; border[c] = i < 1 || j < 1 || i >= W - 1 || j >= H - 1 ? 1 : 0; }
        const at = (x, y) => Math.min(H - 1, Math.max(0, Math.floor(y / G))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / G)));
        const freeze = c => { ground[c] += depth[c]; depth[c] = 0; heat[c] = 0; };
        eruptions.forEach((burst, number) => {
            const last = number === eruptions.length - 1, lake = [];
            if (burst.lake) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (Math.hypot((i + 0.5) * G - burst.lake.x, (j + 0.5) * G - burst.lake.y) < burst.lake.r) lake.push(j * W + i);
            for (let step = 0; step < burst.steps; step++) {
                for (const c of lake) { if (ground[c] + depth[c] < burst.lake.level) depth[c] = burst.lake.level - ground[c]; heat[c] = 1; add(c); }
                for (const { x, y, rate } of burst.sources) { const c = at(x, y); heat[c] = (heat[c] * depth[c] + rate) / (depth[c] + rate); depth[c] += rate; add(c); }
                for (let n = 0; n < live.length; n++) {
                    const c = live[n], h = depth[c];
                    if (h <= 0 || border[c]) continue;
                    const surface = ground[c] + h, T = heat[c];
                    const gx = (ground[c + 1] - ground[c - 1]) / (2 * G), gy = (ground[c + W] - ground[c - W]) / (2 * G);
                    // The yield: thin on a steep slope, deep on the flat, and deeper still as it cools.
                    const yieldDepth = Math.min(14, Math.max(1.2, 0.3 / Math.max(0.02, Math.sqrt(gx * gx + gy * gy)))) * (1 + 2.5 * (1 - T) * (1 - T));
                    const spare = h - yieldDepth;
                    if (spare <= 0) continue;
                    let weight = 0, steepest = 0;
                    for (let e = 0; e < 8; e++) {
                        const o = c + offset[e], drop = drops[e] = surface - ground[o] - depth[o];
                        if (drop > 0) { weight += drop * inverse[e]; if (drop > steepest) steepest = drop; }
                    }
                    if (!weight) continue;
                    const move = Math.min(spare * 0.5, steepest * 0.45, spare * weight * 0.08) / weight;
                    for (let e = 0; e < 8; e++) {
                        const drop = drops[e];
                        if (drop <= 0) continue;
                        const o = c + offset[e], m = move * drop * inverse[e];
                        dh[c] -= m; dh[o] += m; dq[c] -= m * T; dq[o] += m * T;
                        if (!listed[o]) { listed[o] = 1; live.push(o); }
                    }
                }
                let keep = 0;
                for (let n = 0; n < live.length; n++) {
                    const c = live[n];
                    const before = depth[c], h = before + dh[c];
                    if (dh[c] || dq[c]) { heat[c] = h > 1e-4 ? Math.max(0, (heat[c] * before + dq[c]) / h) : 0; depth[c] = Math.max(0, h); }
                    dh[c] = dq[c] = 0;
                    if (depth[c] > 0) {
                        if (age[c] < 0) { age[c] = number; arrive[c] = step / burst.steps; }
                        heat[c] -= 0.0026 * chill[c] * 4 / (depth[c] + 3);
                        if (heat[c] <= 0.03) freeze(c);
                    }
                    if (depth[c] > 0) live[keep++] = c; else listed[c] = 0;
                }
                live.length = keep;
            }
            if (!last) {
                for (const c of live) freeze(c);
                live.length = 0; listed.fill(0);
                // The crater falls in again once its lava drains, ready for the next.
                for (const c of lake) { ground[c] = start[c]; age[c] = -1; }
            }
        });
        // Onto the finer grid of the land, with ragged edges.
        const { noise: n, lava } = kit, basalt = kit.basalt = new Uint8Array(nodes * nodeRows), flow = kit.lavaArrival = new Uint8Array(nodes * nodeRows);
        const coarse = (grid, x, y) => {
            const u = Math.min(W - 1.001, Math.max(0, x / G - 0.5)), v = Math.min(H - 1.001, Math.max(0, y / G - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, c = j * W + i;
            return (grid[c] * (1 - a) + grid[c + 1] * a) * (1 - b) + (grid[c + W] * (1 - a) + grid[c + W + 1] * a) * b;
        };
        const raised = new Float32Array(total), cover = new Float32Array(total), hot = new Float32Array(total);
        // How far inside a live flow each cell lies: the middle runs hottest, the margins crust over.
        const inside = new Float32Array(total).fill(0), queue = [];
        for (let c = 0; c < total; c++) if (depth[c] > 0.4 && heat[c] > 0.1) inside[c] = 99;
        for (let c = W; c < total - W; c++) if (inside[c] && [1, -1, W, -W].some(d => !inside[c + d])) { inside[c] = 1; queue.push(c); }
        for (let q = 0; q < queue.length; q++) { const c = queue[q]; for (const d of [1, -1, W, -W]) { const o = c + d; if (o > 0 && o < total && inside[o] > inside[c] + 1) { inside[o] = inside[c] + 1; queue.push(o); } } }
        for (let c = 0; c < total; c++) {
            raised[c] = ground[c] - start[c] + depth[c];
            cover[c] = age[c] >= 0 ? 1 : 0;
            hot[c] = inside[c] ? Math.min(1, heat[c] * 1.15) * (0.5 + 0.5 * ease(0.5, 4, inside[c])) : 0;
        }
        for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodes; i++) {
            const x = i * cell, y = j * cell, k = j * nodes + i;
            const wx = x + n.fbm(x / 230 + 3, y / 230, 3) * 70, wy = y + n.fbm(x / 230, y / 230 - 6, 3) * 70;
            const covered = coarse(cover, wx, wy);
            if (covered < 0.02) continue;
            const edge = ease(0.3, 0.6, covered);
            height[k] += coarse(raised, wx, wy) * edge + (n.fbm(x / 60, y / 60, 2) * 3 + n.ridged(x / 140, y / 140, 2) * 4) * edge;
            const glow = coarse(hot, wx, wy);
            lava[k] = Math.max(lava[k], Math.round(255 * ease(0.15, 1, glow) * edge));
            basalt[k] = Math.round(255 * edge);
            // When the lava got here: it grows down every flow, so colours cycled through it run downstream.
            flow[k] = Math.round(255 * coarse(arrive, x, y));
        }
    }

    // Where the Great Waterfall's brink stands, and its frame: u runs downstream towards the
    // viewer (the camera looks from the south-east), v across. The top left corner if no town
    // holds it, else the top or the left edge, whichever is farther from the towns.
    function fallAnchor(w, h, towns, [flipX, flipY]) {
        const spots = [[2600, 2600, 1], [w * 0.3, 2500, 0], [w * 0.42, 2500, 0], [w * 0.55, 2500, 0], [2500, h * 0.4, 0], [2500, h * 0.55, 0]];
        const room = ([x, y, corner]) => { const clear = Math.min(...towns.map(t => Math.hypot(t.x - x, t.y - y))); return clear + (corner && clear > 3800 ? 2500 : 0); };
        const [fx, fy] = spots.map(spot => [spot[0], spot[1], room(spot)]).sort((a, b) => b[2] - a[2])[0];
        const d = Math.SQRT1_2;
        const world = (u, v) => [fx + (u + v) * d, fy + (u - v) * d];
        const toShare = (x, y) => { const a = x / w, b = y / h; return [flipX ? 1 - a : a, flipY ? 1 - b : b]; };
        return {
            world, share: (u, v) => toShare(...world(u, v)),
            frame: (x, y) => ({ u: ((x - fx) + (y - fy)) * d, v: ((x - fx) - (y - fy)) * d }),
            // A place in shares of the map, turned so that it keeps away from the fall.
            far: (a, b) => toShare(fx < w / 3 && fy < h / 3 ? a * w : (1 - a) * w, b * h)
        };
    }

    // ---- Features ---------------------------------------------------------------
    // Lava, mountain streams, paving and fields are masks over the height nodes, 0 to 255.
    // Every machine derives them from the map, the seed and the towns, like the ground itself.
    const fract = value => value - Math.floor(value);

    // Points every `step` along a line of { x, y, r }, the width following along.
    function along(line, step = 24) {
        const points = [line[0]];
        for (let i = 1; i < line.length; i++) {
            const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
            for (let s = 1; s <= n; s++) points.push({ x: mix(a.x, b.x, s / n), y: mix(a.y, b.y, s / n), r: mix(a.r || 0, b.r || 0, s / n) });
        }
        return points;
    }

    // Everything within each point's width at full strength, fading out over `soft`.
    function band(mask, line, soft = 40, strength = 255) {
        for (const p of along(line, 20)) {
            const reach = p.r + soft;
            for (let j = Math.max(0, Math.floor((p.y - reach) / cell)); j <= Math.min(cellRows, Math.ceil((p.y + reach) / cell)); j++) {
                for (let i = Math.max(0, Math.floor((p.x - reach) / cell)); i <= Math.min(cells, Math.ceil((p.x + reach) / cell)); i++) {
                    const k = j * nodes + i, value = strength * (1 - ease(p.r, reach, Math.hypot(i * cell - p.x, j * cell - p.y)));
                    if (value > mask[k]) mask[k] = value;
                }
            }
        }
    }

    // A bed along a line that never runs uphill, `depth` under the ground it follows.
    function channel(height, line, depth, soft = 90) {
        const points = along(line, 20), closest = new Map();
        let level = Infinity;
        const bed = points.map(p => (level = Math.min(level, sample(height, p.x, p.y))));
        points.forEach((p, n) => {
            const reach = p.r + soft;
            for (let j = Math.max(0, Math.floor((p.y - reach) / cell)); j <= Math.min(cellRows, Math.ceil((p.y + reach) / cell)); j++) {
                for (let i = Math.max(0, Math.floor((p.x - reach) / cell)); i <= Math.min(cells, Math.ceil((p.x + reach) / cell)); i++) {
                    const k = j * nodes + i, d = Math.hypot(i * cell - p.x, j * cell - p.y);
                    if (d < reach && !(closest.get(k)?.d <= d)) closest.set(k, { d, level: bed[n], r: p.r });
                }
            }
        });
        for (const [k, { d, level: low, r }] of closest) height[k] = Math.min(height[k], mix(low - depth, height[k], ease(r * 0.6, r + soft, d)));
    }

    // Sunken Ruins: the old city is laid out on a grid, turned a little off north.
    let city = null, heads = [], corner = null;
    function cityFrame(at) {
        const { width: w, height: h } = GAME_CONFIG.world, S = 1250, turn = 0.2, u = [Math.cos(turn), Math.sin(turn)], v = [-Math.sin(turn), Math.cos(turn)];
        const [cx, cy] = at(0.5, 0.5), [ux, uy] = at(0.5 + u[0] * 1000 / w, 0.5 + u[1] * 1000 / h), [vx, vy] = at(0.5 + v[0] * 1000 / w, 0.5 + v[1] * 1000 / h);
        return { S, u, v, cx, cy, wu: [(ux - cx) / 1000, (uy - cy) / 1000], wv: [(vx - cx) / 1000, (vy - cy) / 1000], wet: new Set() };
    }
    const cityAt = (x, y, frame = city) => ({ a: (x - frame.cx) * frame.wu[0] + (y - frame.cy) * frame.wu[1], b: (x - frame.cx) * frame.wv[0] + (y - frame.cy) * frame.wv[1] });
    const cityPoint = (a, b, r = 0, frame = city) => ({ x: frame.cx + a * frame.wu[0] + b * frame.wv[0], y: frame.cy + a * frame.wu[1] + b * frame.wv[1], r });
    // Each piece of a grid line, between two crossings: [kind, line, step] and its two ends.
    function cityStreets(frame) {
        const { S } = frame, list = [];
        for (let line = -3; line <= 3; line++) for (let step = -4; step < 4; step++) list.push({ key: ['a', line, step].join(), from: [step * S, line * S], to: [(step + 1) * S, line * S], across: 'b' });
        for (let line = -4; line <= 4; line++) for (let step = -3; step < 3; step++) list.push({ key: ['b', line, step].join(), from: [line * S, step * S], to: [line * S, (step + 1) * S], across: 'a' });
        for (const piece of list) piece.middle = [(piece.from[0] + piece.to[0]) / 2, (piece.from[1] + piece.to[1]) / 2];
        return list;
    }

    // King's Road: fields lie in a staggered grid of strips, turned a little off the axes. The
    // ground shader works out the same parcels from the same numbers.
    const PARCEL = { angle: 0.13, width: 760, depth: 540, kinds: 6 };
    function parcel(x, y) {
        const { angle, width, depth, kinds } = PARCEL, c = Math.cos(angle), s = Math.sin(angle), u = x * c + y * s, v = -x * s + y * c;
        const row = Math.floor(v / depth), shifted = u + (row & 1) * width * 0.5 + row * 137, col = Math.floor(shifted / width);
        const hash = fract(col * 0.6180339 + row * 0.7548777 + fract(col * row * 0.1234567));       // small numbers: the GPU gets the same answer
        return { col, row, kind: Math.floor(hash * kinds), along: fract(hash * 7.13) > 0.5, fu: shifted - col * width, fv: v - row * depth };
    }

    function forestAt(ground, x, y) {
        const own = recipes[ground.map].forest, n = ground.noise;
        return own ? own(n, x, y) : clamp01(n.fbm(x / 1500 + 31, y / 1500 - 12, 3) * 1.7 + n.fbm(x / 430, y / 430, 2) * 0.5 + 0.34);
    }

    function plantFields(ground) {
        const farm = ground.farm = new Uint8Array(nodes * nodeRows);
        for (let j = 0; j <= cellRows; j++) for (let i = 0; i <= cells; i++) {
            const k = j * nodes + i, x = i * cell, y = j * cell, c = Math.min(cellRows - 1, j) * cells + Math.min(cells - 1, i);
            if (ground.shore[k] < 70 || ground.roadDistance[k] < roadHalf + 26 || edgeDistance(x, y) < 300 || ground.slopes[c] > 0.24 || ground.blocked[c]) continue;
            if (ground.towns.some(t => Math.hypot(x - t.x, y - t.y) < townReach + 220)) continue;
            const p = parcel(x, y), wood = forestAt(ground, x, y);
            if (p.kind === 5 || wood > 0.56) continue;          // rough meadow and copses
            const edge = Math.min(p.fu, PARCEL.width - p.fu, p.fv, PARCEL.depth - p.fv);       // a grass headland round every field
            farm[k] = 255 * ease(8, 38, edge) * (1 - ease(0.38, 0.56, wood)) * ease(roadHalf + 26, roadHalf + 80, ground.roadDistance[k]);
        }
    }

    // Hedges and dry-stone walls along the field edges, each with a gap for the carts, and
    // windmills on the rises.
    function farmFixtures({ ground, random, fits, put }) {
        const { angle, width, depth, kinds } = PARCEL, c = Math.cos(angle), s = Math.sin(angle), world = (u, v) => ({ x: u * c - v * s, y: u * s + v * c });
        const field = (x, y) => sample(ground.farm, x, y);
        for (let row = -6; row < 32; row++) for (let col = -8; col < 42; col++) {
            const u0 = col * width - (row & 1) * width * 0.5 - row * 137, v0 = row * depth;
            for (const [a, b, nx, ny] of [[[u0, v0], [u0 + width, v0], -s, c], [[u0, v0], [u0, v0 + depth], c, s]]) {
                const p = world(...a), q = world(...b), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, pick = random();
                if (mx < 0 || my < 0 || mx > GAME_CONFIG.world.width || my > GAME_CONFIG.world.height) continue;
                if (Math.max(field(mx + nx * 80, my + ny * 80), field(mx - nx * 80, my - ny * 80)) < 170) continue;
                const kind = pick < 0.22 ? 'hedge' : pick < 0.32 ? 'drywall' : null;
                if (!kind) continue;
                const length = Math.hypot(q.x - p.x, q.y - p.y), steps = Math.floor(length / 40), gate = Math.floor(random() * steps), spin = Math.atan2(q.y - p.y, q.x - p.x);
                for (let t = 0; t < steps; t++) {
                    if (Math.abs(t - gate) < 2) continue;
                    const f = (t + 0.5) / steps, x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
                    if (fits(x, y, { room: 30, road: 140 })) put(kind, x, y, 0.92 + random() * 0.16, spin + (random() - 0.5) * 0.08, kind === 'hedge' ? 17 : 15);
                }
            }
        }
        const rises = [];
        for (let i = 0; i < 900; i++) {
            const x = 600 + random() * (GAME_CONFIG.world.width - 1200), y = 600 + random() * (GAME_CONFIG.world.height - 1200), h = sample(ground.height, x, y);
            let around = 0;
            for (let a = 0; a < 8; a++) around += sample(ground.height, x + Math.cos(a * 0.785) * 420, y + Math.sin(a * 0.785) * 420) / 8;
            if (field(x + 140, y) + field(x - 140, y) > 200) rises.push({ x, y, rise: h - around });
        }
        rises.sort((a, b) => b.rise - a.rise);
        let mills = 0;
        for (const { x, y } of rises) {
            if (mills >= 9) break;
            if (ground.fixtures.some(f => f.spriteName === 'windmill' && Math.hypot(f.x - x, f.y - y) < 2600) || !fits(x, y, { room: 110, road: 160 })) continue;
            put('windmill', x, y, 1.45, random() * 6.283, 52);
            mills++;
        }
        for (let i = 0, made = 0; i < 2000 && made < 90; i++) {
            const x = random() * GAME_CONFIG.world.width, y = random() * GAME_CONFIG.world.height, p = parcel(x, y);
            if (p.kind !== 0 || field(x, y) < 220 || !fits(x, y, { room: 70, road: 140 })) continue;
            put('haystack', x, y, 0.85 + random() * 0.35, random() * 6.283, 14);
            made++;
        }
    }

    // Colonnades along the dry streets, the walls of houses inside the blocks, arches, a ring
    // of columns round the temple on its island, and fallen drums in the squares.
    function ruinsFixtures({ ground, random, fits, put }) {
        const frame = ground.city, { S, wet } = frame, at = (a, b) => cityPoint(a, b, 0, frame);
        const spin = { a: Math.atan2(frame.wu[1], frame.wu[0]), b: Math.atan2(frame.wv[1], frame.wv[0]) };
        const place = (kind, a, b, size, turn, radius, options = {}) => { const p = at(a, b); if (fits(p.x, p.y, { room: 60, road: 70, shore: 40, ...options })) { put(kind, p.x, p.y, size, turn, radius); return true; } return false; };
        const lagoon = (a, b) => Math.hypot(a, b) < S * 1.55;
        for (const street of cityStreets(frame)) {
            if (wet.has(street.key) || lagoon(...street.middle)) continue;
            const alongA = street.across === 'b';
            if (random() < 0.3) {
                const [a, b] = street.middle, o = 104;
                const [pa, pb] = alongA ? [[a, b - o], [a, b + o]] : [[a - o, b], [a + o, b]];
                if (place('none', ...pa, 1, 0, 16) && place('none', ...pb, 1, 0, 16)) { const p = at(a, b); put('arch', p.x, p.y, 1, alongA ? spin.b : spin.a, 0); }
            }
        }
        for (const street of cityStreets(frame)) {
            if (wet.has(street.key) || lagoon(...street.middle)) continue;
            const alongA = street.across === 'b', length = S, turn = alongA ? spin.a : spin.b;
            for (let t = 170; t < length - 170; t += 112) for (const side of [-1, 1]) {
                if (random() > 0.72) continue;
                const a = alongA ? street.from[0] + t : street.from[0] + side * 112, b = alongA ? street.from[1] + side * 112 : street.from[1] + t;
                place(random() < 0.32 ? 'stump' : 'column', a, b, 0.9 + random() * 0.25, random() * 6.283, 11);
            }
        }
        for (let j = -4; j < 4; j++) for (let i = -3; i < 3; i++) {
            const a0 = (j + 0.5) * S, b0 = (i + 0.5) * S;
            if (lagoon(a0, b0) || random() > 0.75) continue;
            const w = 360 + random() * 220, d = 280 + random() * 170, ca = a0 + (random() - 0.5) * 300, cb = b0 + (random() - 0.5) * 300, door = Math.floor(random() * 4);
            [[[ca - w / 2, cb - d / 2], [ca + w / 2, cb - d / 2]], [[ca + w / 2, cb - d / 2], [ca + w / 2, cb + d / 2]], [[ca + w / 2, cb + d / 2], [ca - w / 2, cb + d / 2]], [[ca - w / 2, cb + d / 2], [ca - w / 2, cb - d / 2]]].forEach(([p, q], side) => {
                const length = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.floor(length / 46), turn = side % 2 ? spin.b : spin.a;
                for (let t = 0; t < steps; t++) {
                    if ((side === door && Math.abs(t - steps / 2) < 1.5) || random() > 0.68) continue;
                    const f = (t + 0.5) / steps;
                    place('wallruin', mix(p[0], q[0], f), mix(p[1], q[1], f), 0.85 + random() * 0.3, turn + (random() < 0.5 ? Math.PI : 0), 16, { room: 34 });
                }
            });
            if (random() < 0.4) place('drums', ca + (random() - 0.5) * w * 0.5, cb + (random() - 0.5) * d * 0.5, 0.9 + random() * 0.3, random() * 6.283, 26);
        }
        for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; place(i % 5 === 2 ? 'stump' : 'column', Math.cos(a) * 250, Math.sin(a) * 190, 1.15, a, 12, { room: 40, anywhere: true, road: 0 }); }
        for (const [a, b, turn] of [[-120, 0, 0], [120, 0, 0], [0, -80, 1], [0, 80, 1]]) place('wallruin', a, b, 1.1, turn ? spin.b : spin.a, 16, { room: 34, anywhere: true, road: 0 });
    }

    // The theatre, the country ruins and the aqueduct of the Sunken Ruins.
    function outskirts({ ground, random, fits, put }) {
        const { theatre: t, outposts, aqueduct } = ground.city, TAU = Math.PI * 2;
        const back = Math.atan2(-t.dy, -t.dx), facing = Math.atan2(t.dy, t.dx);
        const place = (kind, x, y, size, spin, radius, options = {}) => fits(x, y, { room: 40, road: 0, shore: 40, ...options }) ? put(kind, x, y, size, spin, radius) : null;
        // The cavea: rings of benches with stairs between the wedges; two wedges have slid down the hill.
        const fallen = [Math.floor(random() * 8), Math.floor(random() * 8)];
        for (let ring = 0, r = 300; r < 800; ring++, r += 44) {
            const half = 1.55 + ring * 0.012;
            for (let a = -half; a < half; a += 66 / r) {
                const wedge = Math.floor((a + half) / (2 * half) * 8);
                if (Math.abs(((a + half) / (2 * half) * 8) % 1 - 0.5) > 0.44) continue;           // the stairs
                const angle = back + a, x = t.x + Math.cos(angle) * r, y = t.y + Math.sin(angle) * r;
                if (fallen.includes(wedge) && ring > 2) { if (random() < 0.18) place(random() < 0.5 ? 'drums' : 'seats', x + (random() - 0.5) * 80, y + (random() - 0.5) * 80, 0.8 + random() * 0.3, random() * TAU, 18); continue; }
                if (random() < 0.06) continue;
                place('seats', x, y, 1, angle - Math.PI / 2, 15, { room: 30 });
            }
        }
        // The stage: a long back wall with a gate in the middle, a row of columns before it.
        const along = facing + Math.PI / 2, sx = Math.cos(along), sy = Math.sin(along);
        for (let d = -440; d <= 440; d += 46) {
            if (Math.abs(d) < 120 || random() < 0.22) continue;
            place('wallruin', t.x + t.dx * 300 + sx * d, t.y + t.dy * 300 + sy * d, 0.95 + random() * 0.3, along + (random() < 0.5 ? Math.PI : 0), 16, { room: 34 });
        }
        if (place('none', t.x + t.dx * 300 - sx * 104, t.y + t.dy * 300 - sy * 104, 1, 0, 16) && place('none', t.x + t.dx * 300 + sx * 104, t.y + t.dy * 300 + sy * 104, 1, 0, 16))
            put('arch', t.x + t.dx * 300, t.y + t.dy * 300, 1, along, 0);
        for (let d = -400; d <= 400; d += 100) place(random() < 0.3 ? 'stump' : 'column', t.x + t.dx * 225 + sx * d, t.y + t.dy * 225 + sy * d, 0.95, random() * TAU, 11);
        for (let i = 0; i < 5; i++) place('drums', t.x + t.dx * (150 + random() * 150) + sx * (random() - 0.5) * 700, t.y + t.dy * (150 + random() * 150) + sy * (random() - 0.5) * 700, 0.9, random() * TAU, 26);
        // Out in the country.
        for (const { x, y, kind, turn } of outposts) {
            const ux = Math.cos(turn), uy = Math.sin(turn), vx = -uy, vy = ux, at = (a, b) => [x + ux * a + vx * b, y + uy * a + vy * b];
            if (kind === 'temple') {
                for (let a = -180; a <= 180; a += 72) for (const b of [-110, 110]) { const r = random(); if (r < 0.55) place('column', ...at(a, b), 1, random() * TAU, 11); else if (r < 0.8) place('stump', ...at(a, b), 1, random() * TAU, 11); }
                for (const b of [-36, 36]) if (random() < 0.6) place('column', ...at(-180, b), 1, random() * TAU, 11);
                if (random() < 0.7) place('drums', ...at(60 + random() * 120, 200), 1, turn, 26);
            } else if (kind === 'colonnade') {
                for (let a = -380; a <= 380; a += 95) random() < 0.62 ? place('column', ...at(a, 0), 1, random() * TAU, 11) : place('drums', ...at(a, 40), 1, turn + (random() - 0.5) * 0.6, 26);
            } else if (kind === 'villa') {
                const w = 210, d = 160, door = Math.floor(random() * 4);
                [[[-w, -d], [w, -d]], [[w, -d], [w, d]], [[w, d], [-w, d]], [[-w, d], [-w, -d]]].forEach(([p, q], side) => {
                    const steps = Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / 46);
                    for (let i = 0; i < steps; i++) if (!(side === door && Math.abs(i - steps / 2) < 1.5) && random() < 0.7)
                        place('wallruin', ...at(p[0] + (q[0] - p[0]) * (i + 0.5) / steps, p[1] + (q[1] - p[1]) * (i + 0.5) / steps), 0.85 + random() * 0.3, turn + (side % 2 ? Math.PI / 2 : 0), 16, { room: 34 });
                });
            } else if (kind === 'arch') {
                if (place('none', ...at(-104, 0), 1, 0, 16) && place('none', ...at(104, 0), 1, 0, 16)) put('arch', x, y, 1, turn, 0);
                for (let i = 0; i < 3; i++) place('drums', ...at((random() - 0.5) * 300, 90 + random() * 120), 1, random() * TAU, 26);
            } else {
                for (let i = 0; i < 5; i++) place(random() < 0.6 ? 'drums' : 'stump', ...at((random() - 0.5) * 260, (random() - 0.5) * 260), 0.9 + random() * 0.3, random() * TAU, 22);
            }
        }
        // The aqueduct: a march of arches, broken here and there, stones lying in the gaps.
        const [a, b] = aqueduct, length = Math.hypot(b.x - a.x, b.y - a.y), dx = (b.x - a.x) / length, dy = (b.y - a.y) / length, spin = Math.atan2(dy, dx);
        // Each pier carries the arch on either side of it, so the arches stand end to end.
        let pier = false, standing = 0;
        for (let d = 120; d < length - 120; d += 208) {
            const x = a.x + dx * d, y = a.y + dy * d, broken = standing > 3 && random() < 0.3;
            const next = !broken && !!place('none', x, y, 1, 0, 16, { road: 60, room: 20 });
            if (pier && next) { put('arch', x - dx * 104, y - dy * 104, 1, spin, 0); standing++; }
            else if (broken) { standing = 0; if (random() < 0.7) place('drums', x + (random() - 0.5) * 120, y + (random() - 0.5) * 120, 1, random() * TAU, 26); }
            pier = next;
        }
    }

    // Resources that each map puts where its story needs them; null leaves it to chance.
    function highGround(ground, random, above, share) {
        if (random() > share) return null;
        for (let i = 0; i < 60; i++) {
            const x = random() * GAME_CONFIG.world.width, y = random() * GAME_CONFIG.world.height;
            if (sample(ground.height, x, y) > above && isReachable(x, y)) return { x, y };
        }
        return null;
    }
    function nearLava(ground, random, share) {
        if (random() > share || !ground.lavaEdge?.length) return null;
        const [x, y] = ground.lavaEdge[Math.floor(random() * ground.lavaEdge.length)], a = random() * 6.283, d = 90 + random() * 260;
        return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
    }
    function inCity(ground, random, share) {
        if (random() > share) return null;
        return cityPoint((random() * 2 - 1) * 5000, (random() * 2 - 1) * 3700, 0, ground.city);
    }

    // Each recipe shapes the raw land before water, roads and towns are cut in.
    // s is the distance to the shore: positive on land, negative in water.
    const tors = [[0.545, 0.315, 1700, 1150, 380], [0.29, 0.645, 1450, 980, 300], [0.685, 0.60, 1250, 1120, 280], [0.82, 0.24, 1350, 900, 260]];
    const recipes = {
        'river-valley': {
            seeds: [937621, 41207, 88123, 530021],
            // A broad river in slow bends, a fork that joins it round an island, an old arm cut
            // off from the stream, a lake with bays and a mill stream.
            water({ river, lake, isle }) {
                river([[0.42, -0.03, 170], [0.41, 0.16, 190], [0.46, 0.33, 215], [0.50, 0.46, 235], [0.45, 0.62, 225], [0.47, 0.78, 250], [0.58, 0.92, 240], [0.60, 1.04, 250]],
                    { wave: 3300, swing: 560, loop: 0.75, isles: [[0.43, 620], [0.8, 480]] });
                river([[0.50, 0.46, 150], [0.60, 0.39, 160], [0.70, 0.31, 150], [0.79, 0.20, 160], [0.84, 0.08, 165], [0.90, -0.04, 170]], { wave: 2500, swing: 460, loop: 0.9 });
                river([[0.45, 0.62, 90], [0.385, 0.60, 80], [0.335, 0.595, 70]], { wave: 1300, swing: 130, loop: 0.6 });
                lake([[0.345, 0.60, 190], [0.30, 0.625, 470], [0.25, 0.605, 400], [0.205, 0.625, 170]], [[0.295, 0.64, 420], [0.285, 0.69, 250], [0.265, 0.715, 110]], [[0.245, 0.60, 300], [0.235, 0.555, 150]]);
                isle([[0.272, 0.618, 90], [0.292, 0.606, 130]], [[0.287, 0.662, 60], [0.291, 0.668, 70]]);
                lake([[0.675, 0.585, 80], [0.715, 0.595, 135], [0.738, 0.64, 165], [0.722, 0.69, 150], [0.68, 0.705, 80]]);
                lake([[0.60, 0.16, 120], [0.625, 0.14, 230], [0.655, 0.155, 150]]);
            },
            warps: [[1500, 130], [520, 46]], coast: [[460, 30], [190, 22], [95, 11]],
            land(n, x, y) {
                const rolling = n.fbm(x / 2300, y / 2300, 4) * 92 + n.fbm(x / 620, y / 620, 3) * 22;
                const ridge = ease(0.16, 0.6, n.fbm(x / 3400 + 4.1, y / 3400 - 7.7, 3) + 0.2);
                const crag = ridge * n.ridged(x / 1900, y / 1900, 5) * 470;
                return plain + 18 + rolling + crag;
            }
        },
        'red-canyon': {
            seeds: [77103, 24019, 610433, 9021],
            // Goosenecks between the walls, a gravel reach with bars, and a drowned side canyon
            // that fingers out into the rock.
            water({ river, lake, isle }) {
                river([[0.05, 0.68, 128], [0.18, 0.63, 151], [0.30, 0.50, 162], [0.43, 0.47, 174], [0.53, 0.56, 186], [0.63, 0.63, 180], [0.71, 0.54, 174], [0.755, 0.38, 168], [0.73, 0.22, 162], [0.80, 0.07, 162], [0.82, -0.04, 162]],
                    { wave: 2300, swing: 520, loop: 1.0, isles: [[0.36, 520], [0.62, 420]] });
                river([[0.43, 0.47, 110], [0.395, 0.34, 100], [0.31, 0.24, 90], [0.27, 0.09, 60]], { wave: 1700, swing: 300, loop: 0.8 });
                lake([[0.60, 0.62, 140], [0.59, 0.69, 260], [0.555, 0.755, 400], [0.55, 0.83, 190], [0.525, 0.885, 70]], [[0.555, 0.755, 260], [0.505, 0.785, 180], [0.48, 0.765, 60]],
                    [[0.585, 0.71, 260], [0.625, 0.755, 190], [0.632, 0.80, 80]]);
                isle([[0.558, 0.765, 70], [0.566, 0.748, 100]]);
            },
            warps: [[1100, 110], [420, 40]], coast: [[380, 22], [170, 18], [90, 10]],
            land(n, x, y, s) {
                const wander = s + n.fbm(x / 900, y / 900, 4) * 420;
                const side = Math.abs(n.fbm(x / 2900 + 2.2, y / 2900 + 8.4, 3)) * 2600;     // dry side gorges
                const open = Math.min(wander - 250, side - 120);
                const wall = 190 * ease(0, 560, open) + 60 * ease(820, 1250, open);
                const mesa = ease(0.20, 0.30, n.fbm(x / 1500 - 5, y / 1500 + 3, 3)) * ease(900, 1500, open) * 170;
                return plain + terrace(wall + mesa, 84, 0.17) + n.fbm(x / 420, y / 420, 3) * 13;
            }
        },
        'frost-peaks': {
            seeds: [512907, 6411, 73301, 290017],
            // Long lakes that glaciers have dug, forked like Como, and a braided river below them.
            water({ river, lake, isle }) {
                lake([[0.385, 0.245, 110], [0.43, 0.21, 300], [0.485, 0.20, 400], [0.545, 0.165, 330], [0.60, 0.165, 240], [0.645, 0.13, 90]], [[0.485, 0.205, 330], [0.515, 0.245, 230], [0.545, 0.26, 90]]);
                isle([[0.452, 0.205, 80], [0.47, 0.197, 110]]);
                lake([[0.785, 0.565, 80], [0.76, 0.62, 250], [0.755, 0.69, 420], [0.725, 0.755, 330], [0.712, 0.81, 110]], [[0.765, 0.68, 300], [0.805, 0.70, 170], [0.825, 0.69, 70]]);
                isle([[0.748, 0.70, 80], [0.74, 0.725, 110]]);
                lake([[0.185, 0.51, 80], [0.205, 0.565, 260], [0.24, 0.625, 390], [0.285, 0.67, 250], [0.31, 0.72, 120]], [[0.235, 0.63, 300], [0.212, 0.675, 180], [0.212, 0.71, 70]]);
                river([[0.305, 0.71, 105], [0.36, 0.78, 115], [0.45, 0.81, 130], [0.53, 0.88, 150], [0.55, 1.04, 170]], { wave: 1900, swing: 240, loop: 0.6, isles: [[0.36, 460], [0.6, 520], [0.82, 420]] });
                lake([[0.355, 0.40, 110], [0.372, 0.425, 190], [0.362, 0.455, 100]]);
            },
            warps: [[1300, 110], [480, 44]], coast: [[420, 34], [180, 24], [95, 12]],
            land(n, x, y) {
                const bend = n.fbm(x / 2600, y / 2600, 3) * 2600;
                const r = Math.hypot(x - middle.x, (y - middle.y) * 1.2) + bend;
                const massif = 1 - ease(800, 5300, r);
                const spurs = ease(0.05, 0.5, n.fbm(x / 2500 + 9, y / 2500 + 2, 3) + 0.14);
                const peaks = n.ridged(x / 2100, y / 2100, 6);
                return plain + 24 + n.fbm(x / 1500, y / 1500, 4) * 74 + massif * (150 + peaks * 560) + spurs * peaks * 330;
            }
        },
        'emerald-isles': {
            seeds: [30187, 118, 660321, 81553],
            sea: true,
            // One ragged main island, a home island with a hooked bay for every town, wooded isles
            // between them and strings of skerries in the straits.
            water({ isle, bay, local }, w, h, towns, n) {
                isle([[0.36, 0.47, 560], [0.425, 0.51, 1150], [0.505, 0.485, 1450], [0.58, 0.53, 1180], [0.65, 0.49, 560]], [[0.515, 0.48, 900], [0.54, 0.37, 640], [0.505, 0.29, 340]],
                    [[0.45, 0.53, 800], [0.44, 0.65, 560], [0.475, 0.72, 270]], [[0.58, 0.54, 760], [0.618, 0.64, 430], [0.60, 0.70, 200]]);
                bay([[0.445, 0.32, 380], [0.458, 0.38, 230], [0.468, 0.42, 90]], [[0.53, 0.73, 340], [0.527, 0.645, 230], [0.538, 0.595, 90]], [[0.64, 0.39, 300], [0.60, 0.435, 130]]);
                const many = towns.length > 3, size = many ? 1.12 : 1.22, wild = many ? 0.78 : 1.25;
                towns.forEach((town, i) => {
                    const inward = Math.atan2(h / 2 - town.y, w / 2 - town.x), hand = n.at(i * 5.3 + 2, 8.1) > 0 ? 1 : -1, bend = n.at(i * 2.9, 4.4);
                    local('isle', town, inward + bend * 0.25, size, [[-60, 0, 1230], [600, hand * 120, 1240], [1350, hand * 260, 760], [2150, hand * 60, 380], [2500, -hand * 60, 190]],
                        [[300, hand * 700, 640], [760, hand * 1650, 470], [1500, hand * 2250, 300], [2050, hand * 2300, 140]], [[60, -hand * 700, 600], [-320, -hand * 1500, 400], [-80, -hand * 2150, 200]]);
                    local('bay', town, inward + bend * 0.25, size, [[2100, hand * 1350, 420], [1500, hand * 1250, 230]], [[1250, -hand * 1500, 430], [900, -hand * 1050, 160]]);
                    local('isle', town, inward, size, [[2000, -hand * 1250, 110], [2180, -hand * 1330, 150]], [[2700, hand * 1500, 170], [2850, hand * 1750, 120]], [[780, -hand * 2450, 150], [980, -hand * 2500, 90]]);
                });
                // Keys strung out towards the middle, so that the causeway hops from isle to isle.
                towns.forEach((town, i) => {
                    const inward = Math.atan2(h / 2 - town.y, w / 2 - town.x), far = Math.hypot(h / 2 - town.y, w / 2 - town.x);
                    for (let a = 2700 * size, k = 0; a < far - 2500; a += 1080 + 260 * n.at(k * 1.7, i + 0.4), k++) {
                        const side = (k % 2 ? 1 : -1) * 300 + 260 * n.at(i * 4.1 + k * 2.3, 6.6), r = 290 + 170 * n.at(k * 3.3 + i, 2.9);
                        local('isle', town, inward, 1, [[a - r * 1.15, side + r * 0.5, r * 0.5], [a, side, r], [a + r * 1.3, side - r * 0.35, r * 0.55]], [[a, side, r * 0.7], [a + r * 0.2, side * 2.1, r * 0.4]]);
                    }
                });
                // Wooded isles between each pair of homes, each with a spine, spurs and a cove.
                towns.forEach((town, i) => {
                    const next = towns[(i + 1) % towns.length], between = { x: town.x + next.x - w, y: town.y + next.y - h };
                    const turn = towns.length > 2 ? Math.atan2(between.y / h, between.x / w) : Math.atan2(town.y - h / 2, town.x - w / 2) + Math.PI / 2;
                    const spot = { x: w / 2 + Math.cos(turn) * w * 0.335, y: h / 2 + Math.sin(turn) * h * (many ? 0.36 : 0.345) }, lie = turn + 1.2 + n.at(i * 3.7, 1.3), hand = i % 2 ? 1 : -1;
                    local('isle', spot, lie, wild, [[-1750, hand * 420, 170], [-1150, hand * 130, 420], [-250, 0, 680], [650, hand * 240, 560], [1500, -hand * 60, 300], [1950, -hand * 420, 120]],
                        [[150, 0, 480], [330, -hand * 800, 330], [20, -hand * 1350, 150]], [[-700, 0, 380], [-980, hand * 800, 210], [-700, hand * 1150, 90]]);
                    local('bay', spot, lie, wild, [[-520, -hand * 950, 300], [-420, -hand * 560, 150]]);
                    local('isle', spot, lie, wild, [[2350, -hand * 650, 120], [2560, -hand * 700, 170]], [[2950, -hand * 1000, 90], [3060, -hand * 1080, 110]], [[-1500, hand * 1250, 130], [-1620, hand * 1420, 170]]);
                });
                for (let i = 0; i < 26; i++) {
                    const x = (0.06 + 0.88 * n.random()) * w, y = (0.06 + 0.88 * n.random()) * h, r = 55 + n.random() ** 2 * 190, turn = n.random() * 6.283;
                    local('isle', { x, y }, turn, 1, [[-r * 1.6, r * 0.5, r * 0.5], [0, 0, r], [r * 1.7, r * 0.4, r * 0.45]]);
                }
            },
            warps: [[2600, 300], [900, 150], [380, 48]], coast: [[620, 70], [250, 44], [110, 18]],
            land(n, x, y, s) {
                const inland = ease(120, 900, s);
                const hills = n.ridged(x / 1500, y / 1500, 5);
                const spine = ease(0.02, 0.42, n.fbm(x / 1900 + 6, y / 1900, 3) + 0.08) * ease(500, 1500, Math.hypot(x - middle.x, y - middle.y));        // the roads meet in the middle
                return plain + n.fbm(x / 800, y / 800, 4) * 34 + inland * (16 + spine * hills * 430);
            }
        },
        'dune-sea': {
            seeds: [4471, 902117, 35083, 7717],
            // What an old river left behind: a salt lake with arms, a crescent under the dunes and
            // pools along the dry bed.
            water({ river, lake, isle }) {
                lake([[0.425, 0.455, 120], [0.46, 0.475, 420], [0.515, 0.455, 540], [0.57, 0.48, 340], [0.605, 0.47, 110]], [[0.52, 0.45, 400], [0.53, 0.395, 260], [0.515, 0.36, 100]], [[0.47, 0.48, 380], [0.475, 0.535, 230], [0.49, 0.565, 80]]);
                isle([[0.485, 0.465, 110], [0.503, 0.478, 170], [0.52, 0.472, 80]], [[0.548, 0.47, 60], [0.555, 0.478, 80]]);
                lake([[0.235, 0.295, 50], [0.245, 0.345, 170], [0.28, 0.375, 240], [0.315, 0.365, 180], [0.34, 0.32, 60]]);
                river([[0.645, 0.665, 85], [0.69, 0.71, 120], [0.72, 0.765, 130], [0.775, 0.785, 100], [0.81, 0.84, 45]], { wave: 1900, swing: 250, loop: 0.9, kind: 'lake' });
                lake([[0.695, 0.70, 170], [0.728, 0.752, 235], [0.765, 0.765, 120]]);
                lake([[0.305, 0.725, 90], [0.33, 0.755, 310], [0.362, 0.77, 220], [0.385, 0.80, 80]], [[0.33, 0.755, 220], [0.32, 0.80, 120]]);
                lake([[0.752, 0.245, 70], [0.772, 0.265, 200], [0.80, 0.26, 150], [0.82, 0.237, 60]]);
                lake([[0.575, 0.635, 80], [0.592, 0.652, 150], [0.60, 0.678, 90]]);
            },
            warps: [[1200, 120], [430, 60]], coast: [[360, 40], [165, 26], [90, 12]],
            land(n, x, y, s) {
                // Long slip faces across the wind, broken up by slow meanders.
                const wind = (x * 0.82 + y * 0.57) / 760 + n.fbm(x / 2400, y / 2400, 3) * 3.4;
                const phase = wind - Math.floor(wind);
                const crest = phase < 0.72 ? (phase / 0.72) ** 1.7 : 1 - ease(0.72, 1, phase);
                const sand = (0.55 + n.fbm(x / 2100 - 3, y / 2100 + 6, 3)) * crest * 92;
                const rock = ease(0.22, 0.31, n.fbm(x / 1900 + 8, y / 1900 + 1, 4));
                const outcrop = terrace(rock * (150 + n.ridged(x / 900, y / 900, 4) * 190), 62, 0.24);
                return plain + 12 + Math.max(0, sand) * ease(40, 520, s) + outcrop + n.fbm(x / 340, y / 340, 2) * 7;
            }
        },
        'blackwood-moor': {
            seeds: [66601, 1313, 402887, 95011],
            // A slow brown river that swells into a loch, and tarns torn into the peat.
            water({ river, lake, isle }) {
                river([[0.22, -0.04, 110], [0.27, 0.14, 115], [0.385, 0.25, 125], [0.445, 0.36, 130], [0.40, 0.50, 140], [0.415, 0.66, 140], [0.53, 0.74, 150], [0.61, 0.87, 155], [0.60, 1.04, 160]],
                    { wave: 2100, swing: 470, loop: 0.95, isles: [[0.7, 420]] });
                lake([[0.44, 0.335, 130], [0.445, 0.39, 360], [0.415, 0.455, 450], [0.385, 0.515, 190]], [[0.435, 0.42, 320], [0.475, 0.445, 190], [0.50, 0.44, 80]], [[0.40, 0.46, 300], [0.36, 0.45, 150]]);
                isle([[0.425, 0.405, 70], [0.43, 0.435, 130]], [[0.402, 0.47, 60], [0.398, 0.48, 70]]);
                lake([[0.625, 0.37, 110], [0.65, 0.395, 290], [0.69, 0.415, 230], [0.71, 0.45, 90]]);
                lake([[0.545, 0.155, 110], [0.575, 0.17, 250], [0.605, 0.15, 130]]);
                lake([[0.635, 0.20, 110], [0.65, 0.212, 130]]);
                lake([[0.22, 0.425, 90], [0.23, 0.465, 240], [0.215, 0.515, 190], [0.23, 0.55, 80]]);
                lake([[0.74, 0.65, 110], [0.765, 0.675, 290], [0.80, 0.665, 170], [0.82, 0.685, 70]], [[0.765, 0.675, 200], [0.757, 0.72, 90]]);
                lake([[0.285, 0.79, 100], [0.305, 0.805, 210], [0.325, 0.838, 110]]);
                lake([[0.548, 0.563, 80], [0.56, 0.575, 150], [0.583, 0.57, 80]]);
            },
            warps: [[1100, 150], [420, 62]], coast: [[340, 44], [160, 30], [88, 14]],
            land(n, x, y, s, at) {
                const tor = lumps(tors.map(([u, v, ...size]) => [...at(u, v), ...size]))(x + n.fbm(x / 1300, y / 1300 + 7, 3) * 1100, y + n.fbm(x / 1300 - 9, y / 1300, 3) * 1100);
                const downs = ease(0.1, 0.55, n.fbm(x / 2700 + 1, y / 2700 + 5, 3) + 0.15);
                return plain + 12 + n.fbm(x / 1400, y / 1400, 4) * 72 + tor * (0.35 + n.ridged(x / 1100, y / 1100, 5)) +
                    downs * n.ridged(x / 2300, y / 2300, 4) * 170;
            }
        },
        'great-waterfall': {
            seeds: [218003, 7741, 90481, 330517],
            // A high table of rock at the top of the map, in a corner if the towns leave one free.
            // A broad river comes in over its edge from beyond the map and soon pours over the
            // brink in one great fall, straight towards the viewer, into a lake; from the lake it
            // winds on across the low country. Nobody has bridged it yet.
            // Everything is laid out from the brink of the fall: u runs downstream, towards the
            // viewer (the camera looks from the south-east), v across.
            water({ river, lake, flip }, w, h, towns) {
                corner = fallAnchor(w, h, towns, flip);
                const C = list => list.map(([u, v, r]) => [...corner.share(u, v), r]);
                lake(C([[180, 0, 240], [450, 0, 520], [750, -60, 580], [1000, -150, 440], [1180, -200, 200]]), C([[750, -60, 420], [850, 250, 280], [950, 380, 150]]));
                river(C([[1250, -250, 175], [2600, -520, 180], [4300, -200, 186], [6000, 300, 190], [7700, 650, 194], [9400, 300, 198], [11200, -300, 202], [13200, 0, 206], [15500, 200, 208], [19500, 0, 210]]), { wave: 2600, swing: 380, loop: 0.75, isles: [[0.45, 360]] });
                lake([[0.6, 0.16, 110], [0.625, 0.185, 280], [0.655, 0.2, 210], [0.675, 0.23, 90]].map(([a, b, r]) => [...corner.far(a, b), r]));
                lake([[0.12, 0.74, 90], [0.145, 0.77, 230], [0.175, 0.78, 140]].map(([a, b, r]) => [...corner.far(a, b), r]));
            },
            warps: [[1300, 120], [480, 44]], coast: [[420, 30], [180, 22], [95, 11]],
            // Round the lake below the fall the rock breaks off sheer into the water.
            lip(x, y) {
                const [fx, fy] = corner.world(0, 0), [lx, ly] = corner.world(750, -60);
                return mix(3.6, 0.7, ease(900, 1700, Math.min(Math.hypot(x - fx, y - fy), Math.hypot(x - lx, y - ly) + 300)));
            },
            // The table is a long oval behind the fall, so its rim runs straight across the view
            // where the river goes over, and nothing stands between the fall and the viewer.
            land(n, x, y, s) {
                const [fx, fy] = corner.world(0, 0), { u, v } = corner.frame(x, y), Ru = 2600, Rv = 4600;
                const ramp = Math.max(...[[-440, 2600], [-440, -2600]].map(([a, b]) => { const [px, py] = corner.world(a, b); return 1 - ease(250, 1150, Math.hypot(x - px, y - py)); }));
                const calm = ease(700, 2000, Math.hypot(x - fx, y - fy));
                const e = Math.hypot((u + Ru) / Ru, v / Rv) + (n.fbm(x / 1900 + 3, y / 1900 - 1, 3) * 0.1 + n.fbm(x / 520, y / 520, 2) * 0.025) * calm;
                // Beside the fall the table runs right out to the lake, so the water drops straight into it.
                const near = 1 - ease(700, 1400, Math.hypot(x - fx, y - fy)), wide = mix(0.03, 0.22, ramp);
                const table = Math.max(ease(1 + wide * 0.25, 1 - wide, e), near * ease(60, 200, s) * ease(1.22, 1.08, e));
                const low = plain + 22 + n.fbm(x / 2300, y / 2300, 4) * 80 + n.fbm(x / 640, y / 640, 3) * 18 + ease(0.2, 0.6, n.fbm(x / 3000 + 7, y / 3000, 3) + 0.1) * n.ridged(x / 1800, y / 1800, 5) * 230;
                const top = plain + 380 + n.fbm(x / 2600 - 4, y / 2600, 3) * 24 + n.ridged(x / 1300, y / 1300, 4) * 26;
                return mix(low, top, table);
            },
            // A narrow inlet between two ridges opens into a headwater pool. The river
            // gathers again at the shoals, then fans out before it reaches the cliff.
            headwaters() {
                const course = [[-4200, 0, 135], [-3210, -78, 162], [-2500, 64, 455], [-2190, 58, 406],
                    [-1610, -92, 250], [-1020, -62, 340], [-500, 0, 424], [300, 0, 424]];
                const section = u => {
                    let i = 1;
                    while (i < course.length - 1 && u > course[i][0]) i++;
                    const [a, av, ar] = course[i - 1], [b, bv, br] = course[i], t = ease(a, b, u);
                    return { v: mix(av, bv, t), r: mix(ar, br, t) };
                };
                const line = [];
                for (let u = -4200; u <= 300; u += 36) {
                    const { v, r } = section(u), [x, y] = corner.world(u, v);
                    line.push({ x, y, r });
                }
                return { line, section };
            },
            finish(kit) {
                const { height, noise, headwaters: { line, section } } = kit;
                const [px, py] = corner.world(-2000, 0), level = sample(height, px, py);
                // Shape the valley on both sides of the inlet. Leave the low ground,
                // roads and the actual cliff alone. The stream finds the edge below.
                const [cx, cy] = corner.world(-2500, 0);
                for (let j = Math.max(0, Math.floor((cy - 2300) / cell)); j <= Math.min(cellRows, (cy + 2300) / cell); j++)
                    for (let i = Math.max(0, Math.floor((cx - 2300) / cell)); i <= Math.min(cells, (cx + 2300) / cell); i++) {
                        const x = i * cell, y = j * cell, k = j * nodes + i, { u, v } = corner.frame(x, y);
                        if (u > -940 || u < -4400) continue;
                        const p = section(u), bank = Math.abs(v - p.v) - p.r;
                        if (bank > 660) continue;
                        const ridge = ease(-1660, -3140, u) * ease(660, 240, bank) * ease(-55, 190, bank);
                        const cleft = level + 52 * ease(-2700, -3340, u) + 10 * ease(-1350, -1800, u);
                        const rock = height[k] + ridge * (80 + 115 * noise.ridged(x / 570, y / 570, 3));
                        height[k] = mix(rock, cleft, ease(265, -40, bank) * ease(-940, -1600, u));
                    }
                kit.stream(line);
            },
            place: { gold: (ground, random) => highGround(ground, random, 300, 0.5), stone: (ground, random) => highGround(ground, random, 300, 0.3) }
        },
        volcano: {
            seeds: [661207, 30449, 17713, 909091],
            // Warm lakes in old craters, far from the mountain.
            water({ lake }) {
                lake([[0.18, 0.22, 90], [0.2, 0.25, 300], [0.24, 0.27, 350], [0.27, 0.255, 190]], [[0.22, 0.26, 240], [0.21, 0.31, 120]]);
                lake([[0.76, 0.73, 100], [0.79, 0.76, 320], [0.83, 0.77, 270], [0.85, 0.8, 110]]);
                lake([[0.8, 0.2, 80], [0.82, 0.22, 200], [0.84, 0.21, 90]]);
                lake([[0.2, 0.78, 70], [0.22, 0.8, 190], [0.24, 0.79, 80]]);
            },
            warps: [[1200, 120], [440, 48]], coast: [[380, 34], [170, 22], [90, 10]],
            lip: () => 0.8,
            // A tall cone in the middle of the map, steepening towards the top, with a pit of lava
            // in its summit crater. Gullies run down every side of it.
            land(n, x, y, s, at) {
                const [cx, cy] = at(0.5, 0.5), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), ca = dx / (d || 1), sa = dy / (d || 1);
                const r = d * (1 + n.fbm(ca * 1.6 + 3, sa * 1.6 - 5, 3) * 0.14 * ease(700, 2200, d)), R = 4700;
                const cone = 1000 * Math.max(0, 1 - r / R) ** 1.75, crest = 1000 * (1 - 430 / R) ** 1.75;
                // The crater: a pit with sheer walls, its floor far below the rim.
                const top = Math.min(cone, crest + 30 * ease(430, 300, r)), pit = ease(470, 330, d) * 190;
                const gully = n.ridged(ca * 5 + 11, sa * 5 + r / 2600, 3) * 70 * ease(550, 1300, r) * ease(R + 300, R * 0.55, r);
                const cinder = lumps([[0.27, 0.62, 700, 640, 150], [0.7, 0.3, 640, 600, 130], [0.64, 0.8, 560, 520, 110], [0.33, 0.24, 520, 480, 100]].map(([u, v, ...size]) => [...at(u, v), ...size]))(x, y);
                const fields = n.ridged(x / 2400 + 9, y / 2400, 4) * 90 * ease(5400, 8000, r);
                return plain + 16 + n.fbm(x / 1600, y / 1600, 4) * 46 + top - pit - gully + cinder + fields;
            },
            // Lava wells up in the crater and spills over low saddles all round the rim, running
            // down the gullies on every side as real lava does. Older spills, and flows from
            // vents low on the flanks, have long gone cold.
            shape(kit) {
                const { height, noise: n, at, towns } = kit, [cx, cy] = at(0.5, 0.5), TAU = Math.PI * 2;
                const crestOf = a => { let top = 0; for (let d = 250; d < 800; d += 16) top = Math.max(top, sample(height, cx + Math.cos(a) * d, cy + Math.sin(a) * d)); return top; };
                let rim = Infinity;
                for (let a = 0; a < TAU; a += 0.04) rim = Math.min(rim, crestOf(a));
                const level = rim - 80, count = 7, spin = n.at(3.3, 7.1) * TAU;
                const ways = Array.from({ length: count }, (_, i) => spin + (i + 0.5 + n.at(i * 2.3, 5.7) * 0.35) * TAU / count);
                // The saddles: a level sill through the rim, a little below the lava, then down the flank.
                for (const angle of ways) {
                    const dx = Math.cos(angle), dy = Math.sin(angle), sillAt = d => level - 14 - (d - 300) * 0.04;
                    let end = 420;
                    while (end < 1600 && sample(height, cx + dx * end, cy + dy * end) > sillAt(end) - 10) end += 16;
                    const reach = end + 300;
                    for (let j = Math.floor((cy - reach) / cell); j <= (cy + reach) / cell; j++) for (let i = Math.floor((cx - reach) / cell); i <= (cx + reach) / cell; i++) {
                        if (i < 0 || j < 0 || i >= nodes || j >= nodeRows) continue;
                        const ox = i * cell - cx, oy = j * cell - cy, along = ox * dx + oy * dy, side = Math.abs(ox * dy - oy * dx);
                        if (along < 250 || along > reach) continue;
                        const k = j * nodes + i, w = (1 - ease(50, 150, side)) * (1 - ease(end, reach, along));
                        if (w > 0) height[k] = mix(height[k], Math.min(height[k], sillAt(along)), w);
                    }
                }
                // Between each two saddles a low ridge runs down the mountain, which the lava parts
                // round, so there is always a dry way up; on the ridges, flat shelves to build on.
                const ridges = ways.map((w, i) => (w + ways[(i + 1) % count] + (i + 1 === count ? TAU : 0)) / 2), R = 4700;
                const shelves = ridges.flatMap((a, i) => (i % 2 ? [1750, 3000] : [2300, 3500]).map(d => ({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d })));
                const shelfLevel = shelves.map(p => sample(height, p.x, p.y) + 14);
                const toRidge = (x, y) => {
                    const ox = x - cx, oy = y - cy, d = Math.hypot(ox, oy);
                    let side = Infinity;
                    for (const a of ridges) { const along = ox * Math.cos(a) + oy * Math.sin(a); if (along > 0) side = Math.min(side, Math.abs(ox * Math.sin(a) - oy * Math.cos(a))); }
                    return { d, side };
                };
                for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodes; i++) {
                    const x = i * cell, y = j * cell, k = j * nodes + i, { d, side } = toRidge(x, y);
                    if (d < 600 || d > R + 600) continue;
                    height[k] += 40 * (1 - ease(100, 360, side)) * ease(600, 900, d) * (1 - ease(R - 400, R + 600, d));
                    shelves.forEach((p, s) => {
                        const w = 1 - ease(260, 680, Math.hypot(x - p.x, y - p.y));
                        if (w > 0) height[k] = mix(height[k], shelfLevel[s], w);
                    });
                }
                const flank = count => Array.from({ length: count }, (_, i) => {
                    const a = n.at(i * 3.7 + count, 4.1) * Math.PI + i * TAU / count, d = 1700 + 900 * Math.abs(n.at(i * 1.3, count * 2.9));
                    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, rate: 1.6 };
                });
                const guard = (x, y) => 60 * (1 - ease(2300, 3100, Math.min(...towns.map(t => Math.hypot(x - t.x, y - t.y))))) + 60 * (1 - ease(1300, 2000, edgeDistance(x, y)))
                    + 80 * (1 - ease(300, 480, Math.min(...shelves.map(p => Math.hypot(x - p.x, y - p.y)))));
                eruption(kit, [
                    { steps: 400, sources: flank(4) },
                    { steps: 750, sources: [], lake: { x: cx, y: cy, r: 400, level } }
                ], guard);
                kit.vents.push({ x: cx, y: cy, size: 1.6 });
            },
            fixtures({ ground, random, fits, put }) {
                for (let g = 0; g < 70; g++) {
                    const x0 = random() * GAME_CONFIG.world.width, y0 = random() * GAME_CONFIG.world.height;
                    for (let i = 0, count = 1 + Math.floor(random() * 3); i < count; i++) {
                        const a = random() * 6.283, d = i ? 70 + random() * 80 : 0, x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d, size = 0.8 + random() * 0.6;
                        if (fits(x, y, { room: 100 })) put('spire', x, y, size, random() * 6.283, 20 * size);
                    }
                }
            },
            place: { gold: (ground, random) => nearLava(ground, random, 0.6), stone: (ground, random) => nearLava(ground, random, 0.25) }
        },
        'sunken-ruins': {
            seeds: [140701, 5503, 77291, 260009],
            // An old city sinking into a lagoon: straight canals between the blocks, a drowned
            // forum round a temple island, and the river that flooded it all.
            water({ river, lake, isle, at }, w, h, towns, n) {
                const frame = cityFrame(at), { S } = frame;
                // An old theatre on a hillside out of town, in whichever corner or side the towns leave free.
                const sites = [[2900, 2900], [w - 2900, 2900], [2900, h - 2900], [w - 2900, h - 2900], [2500, h / 2], [w - 2500, h / 2]]
                    .map(([x, y], order) => ({ x, y, order, room: Math.min(...towns.map(t => Math.hypot(t.x - x, t.y - y))) }))
                    .sort((p, q) => q.room - p.room || p.order - q.order);
                const site = sites[0], toward = Math.hypot(w / 2 - site.x, h / 2 - site.y);
                frame.theatre = { x: site.x, y: site.y, dx: (w / 2 - site.x) / toward, dy: (h / 2 - site.y) / toward };
                const clear = (u, v) => { const [x, y] = at(u, v); return Math.hypot(x - site.x, y - site.y) > 2300; };
                const share = (a, b) => [0.5 + (a * frame.u[0] + b * frame.v[0]) / w, 0.5 + (a * frame.u[1] + b * frame.v[1]) / h];
                for (const piece of cityStreets(frame)) {
                    const [kind, line] = piece.key.split(','), spine = kind === 'b' && +line === 0, centre = Math.hypot(...piece.middle) < S * 1.6;
                    if (spine || (!centre && n.random() < 0.34)) frame.wet.add(piece.key);
                }
                // Neighbouring wet pieces of one grid line become one canal.
                for (const [kind, lines, steps] of [['a', [-3, 3], [-4, 3]], ['b', [-4, 4], [-3, 2]]]) for (let line = lines[0]; line <= lines[1]; line++) {
                    let start = null;
                    for (let t = steps[0]; t <= steps[1] + 1; t++) {
                        const on = t <= steps[1] && frame.wet.has([kind, line, t].join());
                        if (on && start === null) start = t;
                        if (on || start === null) continue;
                        const points = [];
                        for (let q = start; q <= t; q++) points.push([...(kind === 'a' ? share(q * S, line * S) : share(line * S, q * S)), 72 + 26 * n.at(line * 3.1 + q, kind === 'a' ? 1.3 : 5.7)]);
                        river(points, { wave: 99999, swing: 0, loop: 0 });
                        start = null;
                    }
                }
                city = frame;
                const [mx, my] = share(0, 0);
                lake([[mx - 0.03, my, 760], [mx + 0.03, my, 760]], [[mx, my - 0.035, 640], [mx, my + 0.035, 640]]);
                isle([[mx - 0.008, my, 330], [mx + 0.008, my, 330]]);
                const [tx, ty] = share(0, -3 * S), [bx, by] = share(0, 3 * S);
                river([[tx + 0.03, -0.04, 140], [tx + 0.01, (ty - 0.04) / 2, 150], [tx, ty, 150]], { wave: 2300, swing: 380, loop: 0.7 });
                river([[bx, by, 150], [bx - 0.01, (by + 1.04) / 2, 155], [bx - 0.03, 1.04, 160]], { wave: 2300, swing: 380, loop: 0.7 });
                if (clear(0.14, 0.25)) lake([[0.12, 0.22, 80], [0.14, 0.25, 230], [0.17, 0.26, 120]]);
                if (clear(0.88, 0.79)) lake([[0.86, 0.76, 80], [0.88, 0.79, 230], [0.9, 0.8, 110]]);
            },
            warps: [[1800, 50], [600, 16]], coast: [[260, 10], [120, 6], [60, 3]],
            lip: () => 0.9,
            land(n, x, y) {
                const { a, b } = cityAt(x, y), inside = ease(5800, 4900, Math.abs(a)) * ease(4500, 3700, Math.abs(b));
                let wild = plain + 26 + n.fbm(x / 2000, y / 2000, 4) * 86 + ease(0.12, 0.5, n.fbm(x / 3000 + 5, y / 3000, 3) + 0.2) * n.ridged(x / 1600, y / 1600, 5) * 230;
                // The theatre's seats climb the inside of a hill, round an even floor.
                const t = city.theatre, ox = x - t.x, oy = y - t.y, r = Math.hypot(ox, oy);
                if (r < 2000) {
                    const back = -(ox * t.dx + oy * t.dy) / (r || 1), fan = ease(-0.45, -0.05, back);
                    const hill = r < 860 ? ease(230, 860, r) : 1 - ease(860, 1500, r);
                    wild = mix(plain + 34 + 120 * fan * hill + n.fbm(x / 300, y / 300, 2) * 4 * ease(900, 1200, r), wild, ease(1300, 2000, r));
                }
                return mix(wild, plain + 10 + n.fbm(x / 1400, y / 1400, 3) * 14, inside);
            },
            finish(kit) {
                const { S, wet } = city;
                for (const piece of cityStreets(city)) if (!wet.has(piece.key) && Math.hypot(...piece.middle) > S * 1.5) kit.pave([cityPoint(...piece.from, 62), cityPoint(...piece.to, 62)]);
                for (let line = -3; line <= 3; line++) for (let step = -4; step <= 4; step++) {
                    if (((line * 7 + step * 3) % 4 + 4) % 4 === 0 && Math.hypot(step, line) > 1.5) kit.pave([cityPoint(step * S, line * S, 230), cityPoint(step * S + 1, line * S, 230)]);
                }
                kit.pave([cityPoint(-40, 0, 300), cityPoint(40, 0, 300)]);
                // The theatre's floor and stage.
                const t = city.theatre, sx = -t.dy, sy = t.dx;
                kit.pave([{ x: t.x, y: t.y, r: 215 }, { x: t.x + 1, y: t.y, r: 215 }]);
                kit.pave([{ x: t.x + t.dx * 255 - sx * 430, y: t.y + t.dy * 255 - sy * 430, r: 62 }, { x: t.x + t.dx * 255 + sx * 430, y: t.y + t.dy * 255 + sy * 430, r: 62 }]);
                // Ruins out in the country as well: shrines, villas, colonnades, and the stubs of
                // old roads between them.
                const { height, towns, noise: n } = kit, out = city.outposts = [], { width: w, height: h } = GAME_CONFIG.world;
                const inCity = (x, y) => { const { a, b } = cityAt(x, y); return Math.abs(a) < 5400 && Math.abs(b) < 4100; };
                for (let tries = 0; out.length < 26 && tries < 900; tries++) {
                    const x = 600 + n.random() * (w - 1200), y = 600 + n.random() * (h - 1200);
                    if (inCity(x, y) || Math.hypot(x - t.x, y - t.y) < 1700 || towns.some(o => Math.hypot(o.x - x, o.y - y) < 2500) || sample(kit.shore, x, y) < 180) continue;
                    if (out.some(o => Math.hypot(o.x - x, o.y - y) < 1100)) continue;
                    const kind = ['temple', 'colonnade', 'villa', 'arch', 'heap', 'temple', 'villa'][Math.floor(n.random() * 7)], turn = n.random() * Math.PI;
                    out.push({ x, y, kind, turn });
                    const ux = Math.cos(turn), uy = Math.sin(turn);
                    if (kind === 'temple') kit.pave([{ x: x - ux * 170, y: y - uy * 170, r: 120 }, { x: x + ux * 170, y: y + uy * 170, r: 120 }], 20);
                    if (kind === 'villa') kit.pave([{ x: x - ux * 90, y: y - uy * 90, r: 95 }, { x: x + ux * 90, y: y + uy * 90, r: 95 }], 40);
                    // What is left of the road that led there from the city.
                    if (n.random() < 0.55) {
                        const toward = Math.hypot(city.cx - x, city.cy - y), dx = (city.cx - x) / toward, dy = (city.cy - y) / toward;
                        for (let d = 250; d < Math.min(2600, toward - 5200); d += 520) if (n.random() < 0.7) kit.pave([{ x: x + dx * d, y: y + dy * d, r: 52 }, { x: x + dx * (d + 260 + n.random() * 160), y: y + dy * (d + 260 + n.random() * 160), r: 52 }], 30);
                    }
                }
                // An aqueduct came in from the hills on the side away from the theatre.
                const from = t.x < w / 2 ? [w - 300, h * (0.3 + 0.4 * n.random())] : [300, h * (0.3 + 0.4 * n.random())];
                const to = cityPoint(t.x < w / 2 ? 5000 : -5000, (n.random() - 0.5) * 2500);
                city.aqueduct = [{ x: from[0], y: from[1] }, { x: to.x, y: to.y }];
            },
            fixtures(kit) { ruinsFixtures(kit); outskirts(kit); },
            place: { stone: (ground, random) => inCity(ground, random, 0.45), gold: (ground, random) => inCity(ground, random, 0.2) }
        },
        'autumn-forest': {
            seeds: [83117, 411, 52009, 700001],
            // A brown river through the woods and still ponds in the clearings.
            water({ river, lake }) {
                river([[-0.04, 0.36, 110], [0.12, 0.4, 118], [0.27, 0.33, 124], [0.42, 0.42, 130], [0.55, 0.56, 138], [0.7, 0.6, 140], [0.84, 0.72, 145], [1.04, 0.74, 150]],
                    { wave: 2400, swing: 460, loop: 0.9, isles: [[0.45, 380]] });
                lake([[0.3, 0.68, 90], [0.32, 0.7, 230], [0.35, 0.71, 140]]);
                lake([[0.66, 0.26, 100], [0.69, 0.28, 250], [0.72, 0.27, 120]]);
                lake([[0.5, 0.83, 70], [0.52, 0.85, 170], [0.54, 0.845, 80]]);
            },
            warps: [[1200, 130], [460, 50]], coast: [[380, 32], [170, 24], [90, 12]],
            land(n, x, y, s, at) {
                const tor = lumps([[0.4, 0.2, 900, 760, 220], [0.62, 0.78, 820, 700, 200], [0.2, 0.62, 700, 600, 160], [0.8, 0.4, 760, 640, 180]].map(([u, v, ...size]) => [...at(u, v), ...size]))(x, y);
                return plain + 22 + n.fbm(x / 2100, y / 2100, 4) * 100 + n.fbm(x / 620, y / 620, 3) * 20 + ease(0.12, 0.5, n.fbm(x / 2800 + 2, y / 2800, 3) + 0.15) * n.ridged(x / 1700, y / 1700, 5) * 240 + tor * (0.5 + n.ridged(x / 900, y / 900, 4));
            },
            // Thick woods everywhere but in the glades.
            forest(n, x, y) {
                const glade = ease(-0.18, -0.4, n.fbm(x / 1700 + 90, y / 1700, 3));
                return clamp01(n.fbm(x / 1300 + 31, y / 1300 - 12, 3) * 1.4 + n.fbm(x / 380, y / 380, 2) * 0.45 + 0.7) * (1 - glade);
            },
            counts: { wood: 860, decorations: 1120 }
        },
        fjords: {
            seeds: [990119, 3301, 61403, 1207],
            sea: true,
            // High country cut by long narrow arms of the sea, one between every two towns,
            // with skerries at their mouths.
            water({ isle, bay, local }, w, h, towns, n) {
                isle([[0.1, 0.5, 3000], [0.3, 0.5, 4400], [0.5, 0.5, 4800], [0.7, 0.5, 4400], [0.9, 0.5, 3000]], [[0.5, 0.08, 2600], [0.5, 0.3, 4200], [0.5, 0.7, 4200], [0.5, 0.92, 2600]]);
                for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) isle([[mix(0.08, 0.92, u), mix(0.1, 0.9, v), 1700], [mix(0.2, 0.8, u), mix(0.22, 0.78, v), 2600]]);
                const cx = w / 2, cy = h / 2, angles = towns.map(t => Math.atan2(t.y - cy, t.x - cx)).sort((a, b) => a - b), ways = [];
                angles.forEach((a, i) => {
                    let b = angles[(i + 1) % angles.length]; if (b <= a) b += Math.PI * 2;
                    const gap = b - a, mid = (a + b) / 2;
                    if (gap > 2.4) ways.push(mid - gap * 0.2, mid + gap * 0.2); else ways.push(mid);
                });
                heads = [];
                ways.forEach((angle, i) => {
                    const dx = Math.cos(angle), dy = Math.sin(angle), out = Math.min(dx ? (dx > 0 ? w - cx : cx) / Math.abs(dx) : Infinity, dy ? (dy > 0 ? h - cy : cy) / Math.abs(dy) : Infinity);
                    // Long and winding, as a glacier left it: two bends of different length laid over each other.
                    const mouth = { x: cx + dx * (out + 200), y: cy + dy * (out + 200) }, length = out + 200 - Math.max(2300, out * 0.26), phase = n.at(i * 4.7, 2.3) * 3, sway = 700 + 300 * Math.abs(n.at(i * 2.2, 9.1));
                    const arm = [];
                    for (let a = 0; a <= length; a += 300) arm.push([a, (Math.sin(a / 1500 + phase) * 0.75 + Math.sin(a / 640 + phase * 2.3) * 0.25) * sway * ease(0, 1600, a), mix(400, 150, a / length) * (1 + 0.18 * n.at(i * 3 + a / 900, 5.5))]);
                    local('bay', mouth, angle + Math.PI, 1, arm);
                    // Side arms off the bends, one each way.
                    [[0.38, 1], [0.66, -1]].forEach(([share, flip]) => {
                        const at = arm[Math.round((arm.length - 1) * share)], side = flip * (n.at(i * 6.1, 3.3) > 0 ? 1 : -1), reach = 1300 + 700 * Math.abs(n.at(i * 1.7, share * 9));
                        local('bay', mouth, angle + Math.PI, 1, [[at[0], at[1], 210], [at[0] + reach * 0.35, at[1] + side * reach * 0.5, 180], [at[0] + reach * 0.5, at[1] + side * reach, 140], [at[0] + reach * 0.45, at[1] + side * reach * 1.3, 90]]);
                    });
                    const turn = angle + Math.PI, end = arm[arm.length - 1];
                    heads.push({ x: mouth.x + end[0] * Math.cos(turn) - end[1] * Math.sin(turn), y: mouth.y + end[0] * Math.sin(turn) + end[1] * Math.cos(turn) });
                });
                for (let i = 0; i < 22; i++) {
                    const edge = Math.floor(n.random() * 4), t = 0.08 + 0.84 * n.random(), along = 380 + n.random() * 520;
                    const x = edge < 2 ? t * w : edge === 2 ? along : w - along, y = edge >= 2 ? t * h : edge === 0 ? along : h - along, r = 70 + n.random() ** 2 * 160;
                    local('isle', { x, y }, n.random() * 6.283, 1, [[-r * 1.4, 0, r * 0.5], [0, 0, r], [r * 1.5, r * 0.3, r * 0.45]]);
                }
            },
            warps: [[2400, 260], [900, 130], [360, 46]], coast: [[560, 60], [240, 40], [110, 16]],
            // Cliffs straight out of the water, except at the heads of the fjords and below the towns.
            lip(x, y, s, at, n, towns) {
                const low = Math.min(...heads.map(p => Math.hypot(x - p.x, y - p.y) - 900), ...towns.map(t => Math.hypot(x - t.x, y - t.y) - 2600));
                return mix(0.55, mix(2.2, 3.6, ease(-0.2, 0.3, n.fbm(x / 2400 + 7, y / 2400, 3))), ease(0, 900, low));
            },
            // Walls of rock straight up out of the water onto a high fell, and above it a range of
            // sharp peaks. Valleys run from every town to the middle of the map, so the armies can meet.
            land(n, x, y, s, at, towns) {
                const [cx, cy] = at(0.5, 0.5);
                let valley = Math.hypot(x - cx, y - cy) - 800;
                const wobble = n.fbm(x / 1400 + 9, y / 1400, 2) * 300;
                for (const t of towns) {
                    const vx = cx - t.x, vy = cy - t.y, l = vx * vx + vy * vy, f = Math.max(0, Math.min(1, ((x - t.x) * vx + (y - t.y) * vy) / l));
                    valley = Math.min(valley, Math.hypot(x - t.x - vx * f, y - t.y - vy * f) + wobble);
                }
                for (const p of heads) valley = Math.min(valley, Math.hypot(x - p.x, y - p.y) - 400);
                const wall = ease(10, 190, s), open = ease(300, 1250, valley);
                const fell = 250 + n.fbm(x / 1800, y / 1800, 4) * 80;
                const peaks = ease(-0.1, 0.35, n.fbm(x / 2400 + 3, y / 2400 - 2, 3) + 0.15) * ease(400, 1600, s) * n.ridged(x / 1250, y / 1250, 6) ** 1.4 * 600;
                const floor = 120 + n.fbm(x / 1300 - 5, y / 1300, 3) * 40 + ease(0, 600, s) * 20;
                const high = plain + 20 + wall * (fell + peaks * open);
                return mix(Math.min(high, plain + 20 + wall * floor), high, open) + n.fbm(x / 520, y / 520, 3) * 16;
            },
            // Streams fall off the highest cliffs into the fjords.
            finish(kit) {
                const { height, shore, towns, ground } = kit, found = [];
                for (let j = 8; j < cellRows - 8; j += 3) for (let i = 8; i < cells - 8; i += 3) {
                    const k = j * nodes + i, s = shore[k];
                    if (s < 0 || s > 40) continue;
                    const x = i * cell, y = j * cell, gx = sample(shore, x + 40, y) - sample(shore, x - 40, y), gy = sample(shore, x, y + 40) - sample(shore, x, y - 40), g = Math.hypot(gx, gy) || 1;
                    const ux = gx / g, uy = gy / g, top = sample(height, x + ux * 260, y + uy * 260);
                    if (top < 230 || sample(height, x + ux * 700, y + uy * 700) < top - 40) continue;
                    if (towns.some(t => Math.hypot(t.x - x, t.y - y) < 3200) || heads.some(p => Math.hypot(p.x - x, p.y - y) < 1500)) continue;
                    found.push({ x, y, ux, uy, top });
                }
                found.sort((a, b) => b.top - a.top);
                const chosen = [];
                for (const spot of found) if (chosen.length < 7 && chosen.every(o => Math.hypot(o.x - spot.x, o.y - spot.y) > 2600)) chosen.push(spot);
                for (const { x, y, ux, uy } of chosen) {
                    const r = 40 + 30 * Math.abs(kit.noise.at(x / 900, y / 900)), line = [];
                    for (let d = 900; d >= -160; d -= 60) line.push({ x: x + ux * d + uy * Math.sin(d / 260) * 50, y: y + uy * d - ux * Math.sin(d / 260) * 50, r });
                    kit.stream(line);
                }
            }
        },
        mediterranean: {
            seeds: [271828, 31415, 57721, 14142],
            // Sea water, swell and depth, but drawn as water over land: the lands run off the map.
            sea: true, inland: true, apart: true, frame: 0.35,
            // A warm inland sea in the shape of a rough cross, wide in the middle, parts four lands
            // that lie in the corners. Gulfs and coves bite into every land and leave headlands
            // between them, and a few small isles lie out in the open water.
            water({ local }, w, h, towns, n) {
                const put = (kind, points) => local(kind, { x: 0, y: 0 }, 0, 1, points);
                const wave = (k, s) => n.at(k * 1.37 + s, s * 2.11 + 4.4), { cos, sin, PI, hypot, max, min } = Math;
                const room = (x, y, r) => min(...towns.map(t => hypot(x - t.x, y - t.y) - r));
                const cx = w * (0.5 + 0.03 * wave(1, 3)), cy = h * (0.5 + 0.035 * wave(2, 5));
                // The open sea in the middle: basins of no regular shape laid over each other.
                for (let i = 0; i < 3; i++) {
                    const a = wave(i, 1.9) * PI, ox = cx + 700 * wave(i, 2.8), oy = cy + 600 * wave(i, 3.7), l = 1500 + 700 * Math.abs(wave(i, 4.6));
                    put('lake', [[ox - cos(a) * l, oy - sin(a) * l, 1300 + 300 * wave(i, 5.5)], [ox, oy, 2300 + 500 * wave(i, 6.4)], [ox + cos(a) * l, oy + sin(a) * l, 1200 + 300 * wave(i, 7.3)]]);
                }
                // Four straits out past the edge of the map. Each one swings from side to side in
                // long bends with short ones on top, narrows and opens out again.
                const arms = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy], a) => {
                    const length = (dx ? max(cx, w - cx) : max(cy, h - cy)) + 1600, arm = [];
                    const p1 = 6200 + 1800 * wave(a, 1.1), p2 = 2300 + 600 * wave(a, 2.2), f1 = wave(a, 3.3) * PI, f2 = wave(a, 4.4) * PI, slant = 0.1 * wave(a, 5.5);
                    for (let d = 0; d <= length; d += 260) {
                        const grow = ease(0, 2600, d), side = (1250 * sin(2 * PI * d / p1 + f1) + 420 * sin(2 * PI * d / p2 + f2)) * grow + slant * d;
                        const r = max(720, (1180 + 620 * wave(a * 3 + d / 2600, 2.7) + 260 * wave(a * 5 + d / 800, 6.1)) * mix(1.5, 1, ease(0, 3000, d)));
                        arm.push([cx + dx * d - dy * side, cy + dy * d + dx * side, r]);
                    }
                    put('lake', arm);
                    return arm;
                });
                // The way across an arm at one of its points, towards one side.
                const across = (arm, i, side) => {
                    const [x0, y0] = arm[max(0, i - 1)], [x1, y1] = arm[min(arm.length - 1, i + 1)], l = hypot(x1 - x0, y1 - y0) || 1;
                    return [-(y1 - y0) / l * side, (x1 - x0) / l * side];
                };
                // Broad bays opening off the straits, two to each.
                arms.forEach((arm, a) => [0, 1].forEach(b => {
                    const k = a * 4 + b, i = Math.round(arm.length * (0.32 + 0.22 * b + 0.1 * wave(k, 8.2))), p = arm[i], side = wave(k, 9.1) > 0 ? 1 : -1, [ux, uy] = across(arm, i, side);
                    const R = 900 + 600 * Math.abs(wave(k, 1.3)), off = p[2] + R * 0.55, x = p[0] + ux * off, y = p[1] + uy * off, turn = wave(k, 2.4) * PI;
                    if (room(x, y, R) < 1500) return;
                    put('lake', [[x - cos(turn) * R * 0.8, y - sin(turn) * R * 0.8, R * 0.6], [x, y, R], [x + cos(turn) * R * 0.7, y + sin(turn) * R * 0.7, R * 0.55]]);
                }));
                // Long gulfs into each land, on the far sides of its town, leaning away from each
                // other so that they never cut the land in two, and short coves near the headland.
                const gulf = (arm, share, sx, sy, lean, length, wide, k) => {
                    const i = Math.round(share * (arm.length - 1)), from = arm[i];
                    let [ux, uy] = across(arm, i, 1);
                    if (ux * sx + uy * sy < 0) { ux = -ux; uy = -uy; }
                    const c = cos(lean), s = sin(lean), hx = ux * c - uy * s, hy = ux * s + uy * c, phase = wave(k, 3.9) * 3, points = [[from[0], from[1], min(from[2], wide * 1.2)]];
                    for (let d = 300; d <= length; d += 300) {
                        const bend = sin(d / 900 + phase) * 460 * ease(0, 900, d), x = from[0] + hx * d - hy * bend, y = from[1] + hy * d + hx * bend, r = mix(wide, 170, d / length) * (1 + 0.22 * wave(k + d / 700, 5.3));
                        if (room(x, y, r) < 1700) break;
                        points.push([x, y, r]);
                    }
                    if (points.length > 2) put('lake', points);
                };
                for (const [sx, sy, q] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
                    const level = arms[sx > 0 ? 1 : 3], upright = arms[sy > 0 ? 2 : 0], j = q * 7;
                    gulf(level, 0.7 + 0.12 * wave(j, 1.1), sx, sy, -sx * sy * (0.35 + 0.25 * wave(j, 2.2)), 2800 + 1600 * Math.abs(wave(j, 3.3)), 780, j);
                    gulf(upright, 0.66 + 0.12 * wave(j, 4.4), sx, sy, sx * sy * (0.35 + 0.25 * wave(j, 5.5)), 2600 + 1500 * Math.abs(wave(j, 6.6)), 720, j + 1);
                    gulf(level, 0.3 + 0.06 * wave(j, 7.7), sx, sy, sx * sy * 0.45, 1300 + 800 * Math.abs(wave(j, 8.8)), 540, j + 2);
                    gulf(upright, 0.3 + 0.06 * wave(j, 9.9), sx, sy, -sx * sy * 0.45, 1200 + 800 * Math.abs(wave(j, 1.7)), 500, j + 3);
                }
                // Small isles out in the open water, clear of every shore.
                const isles = [[cx + 900 * wave(3, 1), cy + 700 * wave(4, 1), 380], ...arms.map((arm, a) => {
                    let best = null;
                    for (let i = Math.round(arm.length * 0.3); i < arm.length * 0.75; i++) if (!best || arm[i][2] > best[2]) best = arm[i];
                    return [best[0], best[1], min(340, best[2] * 0.24)];
                })];
                isles.forEach(([x, y, r], i) => {
                    const turn = wave(i, 6.4) * 3;
                    put('isle', [[x - cos(turn) * r * 1.5, y - sin(turn) * r * 1.5, r * 0.45], [x, y, r], [x + cos(turn) * r * 1.4, y + sin(turn) * r * 1.4, r * 0.5]]);
                });
            },
            warps: [[3400, 360], [1400, 170], [440, 56]], coast: [[640, 80], [260, 48], [110, 18]],
            // Where every land is, so that each one has its game, its wood and its stone.
            anchors: (w, h) => [[0.75, 0.75], [0.25, 0.75], [0.25, 0.25], [0.75, 0.25]].map(([u, v]) => ({ x: u * w, y: v * h })),
            // Sandy beaches in the bays, white cliffs on the headlands, low shores below the towns.
            lip(x, y, s, at, n, towns) {
                const cliffs = mix(0.5, 2.3, ease(0.04, 0.32, n.fbm(x / 1900 + 11, y / 1900 - 6, 3)));
                return mix(0.45, cliffs, ease(1900, 3000, Math.min(...towns.map(t => Math.hypot(x - t.x, y - t.y)))));
            },
            // Low and warm: rolling ground, limestone hills in steps where old fields were walled,
            // and a few flat-topped headlands standing over the sea.
            land(n, x, y, s, at, towns) {
                const rolling = n.fbm(x / 2200, y / 2200, 4) * 44 + n.fbm(x / 640, y / 640, 3) * 13;
                const town = Math.min(...towns.map(t => Math.hypot(x - t.x, y - t.y)));
                const hilly = ease(0.04, 0.42, n.fbm(x / 2700 + 4, y / 2700 - 3, 3) + 0.1) * ease(300, 1700, s) * ease(1800, 3200, town);
                const hills = terrace(hilly * (50 + n.ridged(x / 1500, y / 1500, 5) * 140), 34, 0.32);
                const cape = ease(0.16, 0.36, n.fbm(x / 1700 - 9, y / 1700 + 2, 3)) * ease(0, 160, s) * ease(1600, 2600, town) * (58 + n.fbm(x / 500, y / 500, 2) * 14);
                return plain + 12 + Math.max(-10, rolling) + Math.max(hills, cape);
            }
        }

    };

    // Replace the analytic shore distance with a bilinear grid. Gameplay samples
    // it about a million times while rasterizing the water mask.
    function cacheShore(water) {
        const exact = water.sdf.bind(water);
        const grid = new Float32Array(nodes * nodeRows);
        // Look at every fourth node first. Only the blocks near a shore need the others.
        const step = 4, wide = Math.ceil(cells / step) + 1, rough = [];
        for (let y = 0; y * step <= cellRows + step - 1; y++) for (let x = 0; x < wide; x++) rough.push(exact(x * step * cell, y * step * cell));
        for (let y = 0; y * step <= cellRows; y++) for (let x = 0; x * step <= cells; x++) {
            const k = y * wide + x, corners = [rough[k], rough[k + 1] ?? rough[k], rough[k + wide] ?? rough[k], rough[k + wide + 1] ?? rough[k]];
            const open = corners.every(d => d > 380) || corners.every(d => d < -380);
            for (let j = y * step; j < Math.min(nodeRows, (y + 1) * step); j++) for (let i = x * step; i < Math.min(nodes, (x + 1) * step); i++) grid[j * nodes + i] = open ? corners[0] : exact(i * cell, j * cell);
        }
        dropSpecks(grid);
        measureShore(grid);
        water.sdf = (x, y) => sample(grid, x, y);
        water.shoreGrid = grid;
        return grid;
    }

    // Puddles and crumbs of land too small to mean anything go over to their surroundings.
    function dropSpecks(grid) {
        const seen = new Uint8Array(grid.length);
        for (let first = 0; first < grid.length; first++) {
            if (seen[first]) continue;
            const wet = grid[first] < 0, list = [first];
            seen[first] = 1;
            for (let q = 0; q < list.length; q++) {
                const k = list[q], i = k % nodes;
                for (const next of [i > 0 ? k - 1 : -1, i < nodes - 1 ? k + 1 : -1, k - nodes, k + nodes]) {
                    if (next < 0 || next >= grid.length || seen[next] || grid[next] < 0 !== wet) continue;
                    seen[next] = 1;
                    list.push(next);
                }
            }
            if (list.length < (wet ? 20 : 12)) for (const k of list) grid[k] = wet ? 1 : -1;
        }
    }

    // The noise that breaks up a coast also bends the distances around it. Keep the line where
    // it is and measure the true distance to it again (fast sweeping over the grid).
    function measureShore(grid) {
        const d = new Float32Array(grid.length).fill(1e5), fixed = new Uint8Array(grid.length);
        for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodes; i++) {
            const k = j * nodes + i, a = grid[k];
            const along = (one, other) => {
                let least = Infinity;
                for (const k2 of [one, other]) if (k2 >= 0 && grid[k2] < 0 !== a < 0) least = Math.min(least, cell * Math.abs(a) / Math.max(1e-6, Math.abs(a) + Math.abs(grid[k2])));
                return least;
            };
            const u = along(i > 0 ? k - 1 : -1, i < nodes - 1 ? k + 1 : -1), v = along(j > 0 ? k - nodes : -1, j < cellRows ? k + nodes : -1);
            if (u === Infinity && v === Infinity) continue;
            d[k] = Math.max(0.01, u === Infinity ? v : v === Infinity ? u : u * v / Math.hypot(u, v));
            fixed[k] = 1;
        }
        for (let pass = 0; pass < 8; pass++) {
            const right = pass & 1, down = pass >> 1 & 1;
            for (let b = 0; b < nodeRows; b++) for (let a = 0; a < nodes; a++) {
                const i = right ? a : nodes - 1 - a, j = down ? b : nodeRows - 1 - b, k = j * nodes + i;
                if (fixed[k]) continue;
                const u = Math.min(i > 0 ? d[k - 1] : 1e5, i < nodes - 1 ? d[k + 1] : 1e5), v = Math.min(j > 0 ? d[k - nodes] : 1e5, j < cellRows ? d[k + nodes] : 1e5);
                const far = Math.abs(u - v) >= cell ? Math.min(u, v) + cell : (u + v + Math.sqrt(2 * cell * cell - (u - v) * (u - v))) / 2;
                if (far < d[k]) d[k] = far;
            }
        }
        for (let k = 0; k < grid.length; k++) grid[k] = grid[k] < 0 ? -d[k] : d[k];
    }

    function sample(grid, x, y) {
        const gx = x / cell, gy = y / cell;
        const i = gx <= 0 ? 0 : gx >= cells ? cells - 1 : gx | 0;
        const j = gy <= 0 ? 0 : gy >= cellRows ? cellRows - 1 : gy | 0;
        const u = clamp01(gx - i), v = clamp01(gy - j), k = j * nodes + i;
        return (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + nodes] * (1 - u) + grid[k + nodes + 1] * u) * v;
    }

    // Coarse A* over the raw land. Roads avoid climbs and deep water and join
    // each other, so every seed ends up with a few natural passes.
    function planRoads(height, shore, towns, sea, { avoid, highway, crossing } = {}) {
        const step = 4, size = Math.floor(cells / step) + 1, rows = Math.floor(cellRows / step) + 1, span = step * cell;
        const at = (i, j) => Math.min(cellRows, j * step) * nodes + Math.min(cells, i * step);
        const used = new Uint8Array(size * rows);
        const roads = [];
        const connect = (from, to) => {
            const start = Math.round(from.y / span) * size + Math.round(from.x / span);
            const goal = Math.round(to.y / span) * size + Math.round(to.x / span);
            const cost = new Float64Array(size * rows).fill(Infinity), parent = new Int32Array(size * rows).fill(-1);
            const buckets = [[start]];
            cost[start] = 0;
            const gx = goal % size, gy = goal / size | 0;
            for (let b = 0; b < buckets.length; b++) {
                const bucket = buckets[b];
                for (let q = 0; bucket && q < bucket.length; q++) {
                    const k = bucket[q];
                    if (k === goal) { b = buckets.length; break; }
                    const i = k % size, j = k / size | 0;
                    const guess = Math.hypot(i - gx, j - gy) * 0.5;
                    if (Math.floor((cost[k] + guess) * 4) < b) continue;
                    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                        const x = i + dx, y = j + dy;
                        if ((!dx && !dy) || x < 1 || y < 1 || x >= size - 1 || y >= rows - 1) continue;
                        if (edgeDistance(x * span, y * span) < 420) continue;
                        if (avoid && avoid[at(x, y)] > 40) continue;
                        const next = y * size + x, length = dx && dy ? 1.414 : 1;
                        const climb = Math.abs(height[at(x, y)] - height[at(i, j)]) / (length * span);
                        const s = shore[at(x, y)];
                        if (crossing && s < span) {
                            // Keep the road on the bridge axis through the water and both banks.
                            const { axis } = crossing, px = x * span - crossing.x, py = y * span - crossing.y;
                            const along = px * axis.dx + py * axis.dy;
                            if (Math.abs(px * axis.dy - py * axis.dx) > span / 2 ||
                                along < -axis.reach[0] - span * 2 || along > axis.reach[1] + span * 2) continue;
                        }
                        let price = length * (1 + climb * climb * 46 + climb * 3) * (used[next] ? 0.5 : 1);
                        if (s < 40) price += length * (sea ? 4 : 18) * (used[next] ? 0.3 : 1);
                        else if (s < 260) price += length * 0.7;
                        const total = cost[k] + price;
                        if (total >= cost[next] - 1e-6) continue;
                        cost[next] = total;
                        parent[next] = k;
                        const slot = Math.floor((total + Math.hypot(x - gx, y - gy) * 0.5) * 4);
                        (buckets[slot] ||= []).push(next);
                    }
                }
            }
            const route = [];
            for (let k = goal; k >= 0; k = parent[k]) {
                route.unshift({ x: k % size * span, y: (k / size | 0) * span });
                used[k] = 1;
                if (k === start) break;
            }
            route[0] = { ...from };
            route[route.length - 1] = { ...to };
            let line = route;
            for (let pass = 0; pass < 3; pass++) {
                const smooth = [line[0]];
                for (let i = 0; i < line.length - 1; i++) {
                    const a = line[i], b = line[i + 1];
                    smooth.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
                        { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
                }
                smooth.push(line[line.length - 1]);
                line = smooth;
            }
            roads.push(line);
        };
        // A great road laid down first: the others join it where they can.
        if (highway) {
            roads.push(highway);
            for (const p of highway) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const i = Math.round(p.x / span) + dx, j = Math.round(p.y / span) + dy;
                if (i >= 0 && j >= 0 && i < size && j < rows) used[j * size + i] = 1;
            }
        }
        if (sea) for (const town of towns) connect(town, middle);
        else towns.forEach((town, i) => { if (i || towns.length > 2) connect(town, towns[(i + 1) % towns.length]); else connect(town, towns[1]); });
        return roads;
    }

    function resample(line) {
        const points = [line[0]];
        let rest = 0;
        for (let i = 1; i < line.length; i++) {
            const a = line[i - 1], b = line[i], length = Math.hypot(b.x - a.x, b.y - a.y);
            for (let d = cell - rest; d <= length; d += cell) points.push({ x: mix(a.x, b.x, d / length), y: mix(a.y, b.y, d / length) });
            rest = (rest + length) % cell;
        }
        return points;
    }

    // A bridge needs dry land on both sides of a river along one grid axis.
    function bridgeAxis(water, x, y) {
        let best = null;
        for (const [name, dx, dy] of [['horizontal', 1, 0], ['vertical', 0, 1]]) {
            const reach = [-1, 1].map(sign => {
                for (let d = 0; d <= 640; d += 16) {
                    const px = x + dx * sign * d, py = y + dy * sign * d;
                    if (water.sdf(px, py) > 10) return d;
                    if (water.kindAt?.(px, py) === 'lake') return Infinity;
                }
                return Infinity;
            });
            const span = reach[0] + reach[1];
            if (span <= 780 && (!best || span < best.span)) best = { name, span, dx, dy, reach };
        }
        return best;
    }

    // On the Great Waterfall a road cannot make a ford. Follow the lower
    // river to a narrow span near a road, with room for both approaches.
    function waterfallCrossing(water, roads) {
        const river = water.bodies.find(body => body.kind === 'river');
        const centre = v => (Math.floor(v / cell) + 0.5) * cell;
        let best = null, score = Infinity;
        for (const point of river.poly) {
            const x = centre(point.x), y = centre(point.y);
            if (edgeDistance(x, y) < 1000 || water.sdf(x, y) > -2 * cell || water.kindAt(x, y) !== 'river') continue;
            const axis = bridgeAxis(water, x, y);
            if (!axis) continue;
            // A bridge to an island or across the inside of a bend can
            // leave both towns cut off. Seek a single channel on this line.
            const { dx, dy, reach, span } = axis;
            const clear = (sign, bank) => {
                for (let d = bank + cell; ; d += cell) {
                    const px = x + sign * d * dx, py = y + sign * d * dy;
                    if (edgeDistance(px, py) <= 0) return true;
                    if (water.sdf(px, py) < Math.min(140, (d - bank) * 0.6)) return false;
                }
            };
            if (!clear(-1, reach[0]) || !clear(1, reach[1])) continue;
            let distance = Infinity;
            for (const road of roads) for (const p of road) distance = Math.min(distance, Math.hypot(x - p.x, y - p.y));
            if (distance + span < score) { score = distance + span; best = { x, y, axis }; }
        }
        return best;
    }

    function build({ map, seed, towns: townCount }) {
        const recipe = recipes[map];
        if (!recipe) return null;
        const key = [map, seed, townCount].join('|');
        if (field?.key === key) return field;
        const { width, height: depth } = GAME_CONFIG.world;
        const noise = new FieldNoise(seed);
        const towns = townSites(townCount, map);
        const water = new WaterField({ seed, worldWidth: width, worldHeight: depth });
        city = null;
        heads = [];
        water.layoutName = map;
        water.flowAngle = 0.28;
        water.warps = recipe.warps;
        water.coast = recipe.coast;
        water.sea = !!recipe.sea && !recipe.inland;
        water.rim = water.sea ? 330 : 0;
        const draw = geographer(water, width, depth, towns, noise, recipe.seeds.includes(seed) ? recipe.seeds.indexOf(seed) : seed);
        recipe.water(draw, width, depth, towns, noise);
        for (const town of towns) water.addLandCut({ x: town.x, y: town.y, rx: 1150, ry: 1080 });
        const shore = cacheShore(water);
        const firstCut = water.landCuts.length;

        const height = new Float32Array(nodes * nodeRows);
        for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodes; i++) {
            const x = i * cell, y = j * cell, k = j * nodes + i;
            let land = recipe.land(noise, x, y, shore[k], draw.at, towns);
            // The land closes in around the battlefield instead of ending in a void.
            const edge = edgeDistance(x, y);
            if ((!recipe.sea || recipe.inland) && edge < 430) {
                const crags = noise.ridged(x / 1300 + 3, y / 1300 - 2, 4);
                land = Math.max(land, plain) + ease(430, -500, edge) * (170 + crags * 460) * (recipe.frame ?? 1);
            }
            height[k] = land;
        }

        const lava = recipe.shape ? new Uint8Array(nodes * nodeRows) : null;
        const kit = { map, height, shore, noise, at: draw.at, towns, lava, vents: [], falls: [], streams: [], band, along, channel: (line, sink, soft) => channel(height, line, sink, soft) };
        recipe.shape?.(kit);

        // Level the starting towns at their own average height.
        const levels = towns.map(town => {
            let sum = 0, count = 0;
            for (let dy = -576; dy <= 576; dy += 96) for (let dx = -576; dx <= 576; dx += 96) {
                sum += sample(height, town.x + dx, town.y + dy);
                count++;
            }
            return Math.max(plain + 6, Math.min(sum / count, 330));
        });
        const settleTowns = () => towns.forEach((town, t) => {
            const reach = townReach + 760;
            for (let j = Math.max(0, Math.floor((town.y - reach) / cell)); j <= Math.min(cellRows, Math.ceil((town.y + reach) / cell)); j++) {
                for (let i = Math.max(0, Math.floor((town.x - reach) / cell)); i <= Math.min(cells, Math.ceil((town.x + reach) / cell)); i++) {
                    const d = Math.hypot(i * cell - town.x, j * cell - town.y);
                    const k = j * nodes + i;
                    const undulation = noise.fbm(i * cell / 420, j * cell / 420, 2) * 5;
                    height[k] = mix(levels[t] + undulation, height[k], ease(townReach, townReach + 460 + 480 * noise.fbm(i * cell / 700 + 13, j * cell / 700, 2), d));
                }
            }
        });
        settleTowns();

        const highway = recipe.highway ? splinePolyline(recipe.highway.map(([u, v]) => { const [x, y] = draw.at(u, v); return { x, y, r: 0 }; }), 12) : null;
        // The high river is carved after roads, but its course must already
        // bar the road planner from going around the lake over the plateau.
        const headwaters = recipe.headwaters?.();
        kit.headwaters = headwaters;
        const avoid = headwaters ? new Uint8Array(nodes * nodeRows) : lava;
        if (headwaters) band(avoid, headwaters.line, roadHalf + cell);
        let roads = planRoads(height, shore, towns, recipe.sea, { avoid, highway }).map(resample);
        // Where the lands lie apart, a road ends at its own shore: no causeway joins them.
        if (recipe.apart) roads = roads.map(road => road.slice(0, Math.max(0, road.findIndex(p => water.sdf(p.x, p.y) < 180)) || road.length)).filter(road => road.length > 3);
        kit.highwayLine = highway ? roads[0] : null;

        // Decide every river crossing now, so both players derive the same fords.
        const crossings = [];
        // A shallow causeway follows the bend of the road.
        const causeway = (road, a, b) => {
            for (let i = Math.max(0, a - 3); i <= Math.min(road.length - 1, b + 3); i += 3) {
                water.addLandCut({ x: road[i].x, y: road[i].y, rx: 150 + 46 * noise.at(i / 9, 3.3), ry: 150 + 46 * noise.at(i / 7, 9.1) });
            }
        };
        const narrow = recipe.sea ? 96 : 12;                   // a neck between two bays gets shoulders as well
        const site = headwaters && waterfallCrossing(water, roads);
        if (site) {
            crossings.push(site);
            // Route the roads through the chosen span so the graded approaches
            // meet the future deck, even when the first route crossed a lake.
            roads = planRoads(height, shore, towns, false, { avoid, crossing: site }).map(resample);
        } else for (const road of roads) {
            for (let a = 0; a < road.length; a++) {
                if (water.sdf(road[a].x, road[a].y) > narrow) continue;
                let b = a;
                while (b + 1 < road.length && water.sdf(road[b + 1].x, road[b + 1].y) <= narrow) b++;
                let deepest = a;
                for (let i = a; i <= b; i++) if (water.sdf(road[i].x, road[i].y) < water.sdf(road[deepest].x, road[deepest].y)) deepest = i;
                const middle = road[deepest];
                const axis = !recipe.sea && water.kindAt(middle.x, middle.y) === 'river' && bridgeAxis(water, middle.x, middle.y);
                if (axis) {
                    // Two bridge sites never lie side by side.
                    if (!crossings.some(c => Math.hypot(c.x - middle.x, c.y - middle.y) < 520)) crossings.push({ x: middle.x, y: middle.y, axis });
                } else if (!headwaters) {
                    causeway(road, a, b);
                }
                a = b;
            }
        }
        for (const cut of water.landCuts.slice(firstCut)) {
            const reach = Math.max(cut.rx, cut.ry) + 1200;
            for (let j = Math.max(0, Math.floor((cut.y - reach) / cell)); j <= Math.min(cellRows, (cut.y + reach) / cell); j++) {
                for (let i = Math.max(0, Math.floor((cut.x - reach) / cell)); i <= Math.min(cells, (cut.x + reach) / cell); i++) {
                    const k = j * nodes + i;
                    shore[k] = Math.max(shore[k], -water._ellipseSdf(cut, i * cell, j * cell));
                }
            }
        }

        // Carve roads with a bounded grade, then blend them into the hillside.
        const roadDistance = new Float32Array(nodes * nodeRows).fill(1e9);
        const roadHeight = new Float32Array(nodes * nodeRows);
        for (const road of roads) {
            let grade = road.map(p => Math.max(sample(height, p.x, p.y), water.sdf(p.x, p.y) < 70 ? 17 : plain - 4));
            for (let pass = 0; pass < 3; pass++) {
                grade = grade.map((_, i) => {
                    let sum = 0, count = 0;
                    for (let d = -9; d <= 9; d++) {
                        const value = grade[i + d];
                        if (value !== undefined) { sum += value; count++; }
                    }
                    return sum / count;
                });
            }
            const rise = cell * 0.3;
            for (let i = 1; i < grade.length; i++) grade[i] = Math.min(grade[i], grade[i - 1] + rise);
            for (let i = grade.length - 2; i >= 0; i--) grade[i] = Math.min(grade[i], grade[i + 1] + rise);
            const reach = 460;
            road.forEach((p, n) => {
                const near = Math.ceil(reach / cell), ci = Math.round(p.x / cell), cj = Math.round(p.y / cell);
                for (let j = Math.max(0, cj - near); j <= Math.min(cellRows, cj + near); j++) {
                    for (let i = Math.max(0, ci - near); i <= Math.min(cells, ci + near); i++) {
                        const d = Math.hypot(i * cell - p.x, j * cell - p.y), k = j * nodes + i;
                        if (d < roadDistance[k]) { roadDistance[k] = d; roadHeight[k] = grade[n]; }
                    }
                }
            });
        }
        for (let k = 0; k < height.length; k++) {
            if (roadDistance[k] < 460) height[k] = mix(roadHeight[k], height[k], ease(roadHalf + 20, 440, roadDistance[k]));
        }
        settleTowns();

        // Join the land to the water. The visible shoreline falls exactly where
        // the shore distance crosses zero, which is also what the mask rasterizes.
        for (let k = 0; k < height.length; k++) {
            const s = shore[k];
            const x = k % nodes * cell, y = (k / nodes | 0) * cell;
            // Low beaches here, a cut bank there: on the outside of a bend the edge breaks off.
            const broken = ease(-0.12, 0.3, noise.fbm(x / 620 + 51, y / 620 - 8, 3)) * ease(150, 330, roadDistance[k]);
            if (s < 0) {
                // The bed falls away at once under a cut bank and slowly over the shoals.
                const shoal = ease(-0.05, 0.34, noise.fbm(x / 980 - 21, y / 980 + 63, 3)), out = -s;
                const fall = out * mix(0.5, 0.11, shoal) + Math.max(0, out - mix(90, 260, shoal)) * 0.4;
                // Reefs and banks lie under the open sea.
                const reef = recipe.sea ? ease(0.17, 0.36, noise.fbm(x / 1500 + 77, y / 1500 - 41, 4)) * 104 : 0;
                height[k] = -2.5 - Math.min(fall, (recipe.sea ? 130 : 92) - reef);
            } else {
                const lip = recipe.lip ? recipe.lip(x, y, s, draw.at, noise, towns) : map === 'red-canyon' ? 1 : 0.6, bank = mix(s * 0.15, Math.min(s * 0.63, 40 + s * 0.16), broken) + Math.max(0, s - mix(110, 64, broken)) * lip;
                const floor = Math.min(plain - 6, mix(s * 0.12, s * 0.5, broken));
                height[k] = Math.max(floor, Math.min(height[k], bank));
            }
        }

        // Streams over the high ground, their falls, and paving, read off the finished land.
        const brook = new Uint8Array(nodes * nodeRows), paved = new Uint8Array(nodes * nodeRows);
        Object.assign(kit, { brook, paved, pave: (line, soft = 30) => band(paved, line, soft), stream: line => stream(kit, line) });
        recipe.finish?.(kit);

        // The high river sits far above the sea-level water mask. Its bed
        // bars walkers, climbers and trail carving all the way to the pool.
        // The smaller streams in the fjords remain shallow enough to wade.
        const barrier = headwaters ? brook : lava;
        const inTown = (x, y) => towns.some(town => Math.hypot(x - town.x, y - town.y) < townReach + 60);
        const trailDistance = new Float32Array(nodes * nodeRows).fill(1e9), trodden = trailDistance.slice();
        const slopes = new Float32Array(cells * cellRows);
        const findCliffs = () => {
            const steep = new Uint8Array(cells * cellRows);
            for (let j = 0; j < cellRows; j++) for (let i = 0; i < cells; i++) {
                const k = j * nodes + i, a = height[k], b = height[k + 1], c = height[k + nodes], d = height[k + nodes + 1];
                const slope = slopes[j * cells + i] = Math.hypot((b + d - a - c) / 2, (c + d - a - b) / 2) / cell;
                if (barrier && barrier[k] > 100) { steep[j * cells + i] = 1; continue; }
                if (slope <= steepest || shore[k] < 24 || roadDistance[k] < roadHalf + 46 || trailDistance[k] < trailHalf + 6 || inTown((i + 0.5) * cell, (j + 0.5) * cell)) continue;
                steep[j * cells + i] = 1;
            }
            // Close pinholes, so a cliff reads and behaves as one wall.
            const source = steep.slice();
            for (let j = 1; j < cellRows - 1; j++) for (let i = 1; i < cells - 1; i++) {
                const k = j * cells + i;
                const around = source[k - 1] + source[k + 1] + source[k - cells] + source[k + cells];
                if (!source[k] && around >= 3) steep[k] = 1;
                if (source[k] && around === 0) steep[k] = 0;
            }
            return steep;
        };
        // Lands that lie apart are each flooded from their own towns, or from the middle of the land.
        const starts = recipe.anchors ? [...towns, ...recipe.anchors(width, depth).map(p => landNear(shore, p))] : [towns[0]];
        const flood = blocked => starts.reduce((all, start) => { const one = floodFrom(start, blocked, shore, crossings); if (all) for (let k = 0; k < all.length; k++) all[k] |= one[k]; return all || one; }, null);
        let blocked = findCliffs(), reachable = flood(blocked);
        const trails = [];
        // A trail can open one height and lead to the next, so look again after each round.
        for (let round = 0; round < 3; round++) {
            const added = planTrails(height, shore, blocked, reachable, inTown, barrier);
            if (!added.length) break;
            for (const trail of added) carveTrail(trail, height, shore, roadDistance, trailDistance, trodden, inTown);
            trails.push(...added);
            blocked = findCliffs();
            reachable = flood(blocked);
        }
        // Feet leave a faint track where a trail runs, and woods keep off it.
        const footpath = new Uint8Array(trodden.length);
        for (let k = 0; k < trodden.length; k++) footpath[k] = Math.min(255, trodden[k]);

        const sheer = findSheer(height, blocked), some = mask => mask && mask.some(value => value) ? mask : null;
        if (barrier) for (let j = 0; j < cellRows; j++) for (let i = 0; i < cells; i++) if (barrier[j * nodes + i] > 100) sheer[j * cells + i] = 1;
        // No map comes with bridges: where a road meets a river, players (and the computer's
        // peoples, js/ai.js) build their own. The crossings stay places one may build on.
        field = { key, map, seed, townCount, towns, roads, sites: crossings, height, shore, roadDistance, footpath, blocked, reachable, slopes, trails, sheer, water, noise,
            sea: !!recipe.sea, apart: !!recipe.apart, settled: new Set(), climate: GAME_CONFIG.maps[map].climate,
            lava, basalt: kit.basalt || null, lavaArrival: kit.lavaArrival || null, brook: some(brook), paved: some(paved), farm: null, falls: kit.falls, streams: kit.streams, vents: kit.vents, city, counts: recipe.counts || null };
        recipe.dress?.(field);
        // Paving speeds people up, wading through a stream slows them down.
        if (field.brook || field.paved) {
            const pace = field.pace = new Float32Array(cells * cellRows);
            for (let j = 0; j < cellRows; j++) for (let i = 0; i < cells; i++) {
                const k = j * nodes + i;
                pace[j * cells + i] = 1 + 0.3 * (field.paved ? field.paved[k] / 255 : 0) - 0.4 * (field.brook ? field.brook[k] / 255 : 0);
            }
        }
        if (lava) {
            field.lavaEdge = [];
            for (let j = 4; j < cellRows - 4; j += 2) for (let i = 4; i < cells - 4; i += 2) {
                if (lava[j * nodes + i] || !reachable[j * cells + i]) continue;
                if ([[4, 0], [-4, 0], [0, 4], [0, -4]].some(([u, v]) => lava[(j + v) * nodes + i + u] > 100)) field.lavaEdge.push([i * cell, j * cell]);
            }
        }
        field.thorns = growThorns(field, seed);
        const inTheWay = shutters(field, field.thorns.filter(thorn => thorn.radius > 0));
        if (inTheWay.size) field.thorns = field.thorns.filter(thorn => !inTheWay.has(thorn));
        revision++;
        changes.length = 0;
        return field;
    }

    // Cacti stand in loose groups on dry ground. They grow from the seed alone, so every
    // machine in a match has the same ones without sending them. Units walk around them.
    const THORNS = [['cactus', 12], ['pear', 13], ['barrel', 12]], THORN_GROUPS = { canyon: 620, desert: 560 };
    function growThorns(ground, seed) {
        let state = (seed * 2654435761 ^ 0x9e3779b9) >>> 0;
        const random = () => { state = Math.imul(state ^ state >>> 15, 2246822519) + 0x9e3779b9 >>> 0; return ((state ^ state >>> 13) >>> 0) / 4294967296; };
        const thorns = ground.fixtures = [], taken = new Map(), spot = 110, key = (x, y) => Math.floor(y / spot) * 1024 + Math.floor(x / spot);
        // `room` is the least distance to the next one, at most `spot`.
        const fits = (x, y, { room = spot, road = 120, shore = 90, town = townReach + 160, anywhere = false } = {}) => {
            const i = Math.floor(x / cell), j = Math.floor(y / cell), k = j * cells + i;
            if (i < 1 || j < 1 || i >= cells - 1 || j >= cellRows - 1 || (!anywhere && !ground.reachable[k]) || edgeDistance(x, y) < 90) return false;
            if ([0, 1, -1, cells, -cells].some(d => ground.blocked[k + d]) || sample(ground.shore, x, y) < shore || (road && Math.min(sample(ground.roadDistance, x, y), sample(ground.footpath, x, y)) < road)) return false;
            if ((ground.lava && sample(ground.lava, x, y) > 8) || (ground.brook && sample(ground.brook, x, y) > 8)) return false;
            if (ground.towns.some(t => Math.hypot(x - t.x, y - t.y) < town)) return false;
            for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) for (const other of taken.get(key(x + u * spot, y + v * spot)) || []) if (Math.hypot(other.x - x, other.y - y) < room) return false;
            return true;
        };
        const put = (spriteName, x, y, size, spin, radius) => {
            const thorn = { type: 'decoration', spriteName, size, spin, radius, width: 0, height: 0, x, y };
            thorns.push(thorn);
            if (taken.has(key(x, y))) taken.get(key(x, y)).push(thorn); else taken.set(key(x, y), [thorn]);
            return thorn;
        };
        const own = recipes[ground.map].fixtures;
        if (own) { own({ ground, random, fits, put }); return thorns; }
        for (let n = 0; n < (THORN_GROUPS[ground.climate] || 0); n++) {
            const x0 = random() * GAME_CONFIG.world.width, y0 = random() * GAME_CONFIG.world.height, kind = Math.floor(random() * 3);
            for (let i = 0, count = 1 + Math.floor(random() * 4); i < count; i++) {
                const away = i ? 110 + random() * 130 : 0, turn = random() * 6.283, x = x0 + Math.cos(turn) * away, y = y0 + Math.sin(turn) * away;
                const [spriteName, girth] = THORNS[i && random() < 0.4 ? Math.floor(random() * 3) : kind], size = 0.85 + random() * 0.5, spin = random() * 6.283;
                if (fits(x, y)) put(spriteName, x, y, size, spin, girth * size);
            }
        }
        return thorns;
    }

    // A mountain stream: band and bed over the high ground, then a fall wherever the ground
    // drops away under it, down to the water below.
    function stream(kit, line) {
        const { height, shore } = kit, points = along(line, 24), great = kit.map === 'great-waterfall';
        let lip = -1;
        for (let i = 0; i < points.length - 1; i++) {
            // Sampling off the map clamps to the border mountains. A steep
            // bit of that rim is not the brink above the plunge pool.
            if (great && corner.frame(points[i].x, points[i].y).u < -800) continue;
            const here = sample(height, points[i].x, points[i].y), ahead = sample(height, points[i + 1].x, points[i + 1].y);
            if (ahead < here - 22 || sample(shore, points[i + 1].x, points[i + 1].y) < 0) { lip = i; break; }
        }
        if (lip < 2) return;
        const upper = points.slice(0, lip + 1), p = points[lip], q = points[Math.max(0, lip - 5)], l = Math.hypot(p.x - q.x, p.y - q.y) || 1, dx = (p.x - q.x) / l, dy = (p.y - q.y) / l;
        let foot = null;
        for (let d = 16; d < 900 && !foot; d += 16) if (sample(shore, p.x + dx * d, p.y + dy * d) < -14) foot = { x: p.x + dx * d, y: p.y + dy * d };
        if (!foot || sample(height, p.x, p.y) < 60) return;
        band(kit.brook, upper, 26);
        channel(height, upper, great ? 16 : 10, 50);
        // The river cuts a shelf across the cliff. Read the level far enough
        // upstream that a partially submerged shore cell cannot lower the lip.
        const inset = great ? 80 : 0, bed = sample(height, p.x - dx * inset, p.y - dy * inset), half = p.r;
        const reach = Math.hypot(foot.x - p.x, foot.y - p.y) + (great ? 330 : 64), floor = Math.min(-12, sample(height, foot.x, foot.y));
        const box = (great ? Math.hypot(reach, half * 1.15) : Math.max(reach, half)) + 96;
        for (let j = Math.max(0, Math.floor((p.y - box) / cell)); j <= Math.min(nodeRows - 1, Math.ceil((p.y + box) / cell)); j++)
            for (let i = Math.max(0, Math.floor((p.x - box) / cell)); i <= Math.min(nodes - 1, Math.ceil((p.x + box) / cell)); i++) {
                const ox = i * cell - p.x, oy = j * cell - p.y, d = ox * dx + oy * dy, v = ox * -dy + oy * dx, side = Math.abs(v);
                if (d < -half * 0.8 || d > reach) continue;
                if (great) {
                    const lip = 12 + 19 * Math.sin(v / 91) + 8 * Math.sin(v / 33 + 1);
                    const below = d > lip, spread = half * (1 + 0.085 * ease(0, 280, d));
                    const k = j * nodes + i, cut = ease(-half * 0.8, -90, d) * ease(spread + 26, spread - 45, side);
                    if (below) {
                        const depth = Math.min(d - lip, spread - side, reach - d);
                        if (depth > 0) shore[k] = Math.min(shore[k], -depth);
                        height[k] = mix(height[k], Math.min(height[k], floor), cut * ease(reach, reach - 120, d));
                    } else height[k] = mix(height[k], bed, cut);
                    continue;
                }
                const spread = half * (1 + 0.12 * Math.max(0, d) / reach), keep = ease(spread * 0.92, spread * 1.12, side);
                if (keep >= 1) continue;
                const k = j * nodes + i, want = d <= 16 ? bed : floor;
                if (height[k] > want) height[k] = mix(want, height[k], keep);
                if (d > 16 && keep < 0.5) shore[k] = Math.min(shore[k], -16);       // the notch fills with the pool
            }
        kit.streams.push({ points: along(upper, 48).map(q => ({ x: q.x, y: q.y, r: q.r })), fall: kit.falls.length });
        kit.falls.push({ x: p.x, y: p.y, dx, dy, width: p.r * 2, top: bed + (great ? 9 : 2), foot });
    }

    // Which of these solid things ({ x, y, radius }, middle of each) shut off a piece of country?
    // Spread from the first town over open ground for nothing and over a solid at a price: where
    // a piece can only be entered at a price, whatever stands on the cheapest way in has to go.
    // `fixed` ones stay, and the way in goes round them.
    function shutters(ground, solids) {
        const total = cells * cellRows, open = new Uint8Array(total), standing = new Map(), gone = new Set();
        for (let k = cells; k < total - cells; k++) open[k] = ground.reachable[k] && ![1, -1, cells, -cells].some(d => ground.blocked[k + d]) ? 1 : 0;
        for (const solid of solids) {
            const reach = Math.hypot(solid.radius + 13, cell / 2) + 1;      // also when it stands between two free cells
            for (let j = Math.floor((solid.y - reach) / cell); j <= (solid.y + reach) / cell; j++) for (let i = Math.floor((solid.x - reach) / cell); i <= (solid.x + reach) / cell; i++) {
                const k = j * cells + i;
                if (i < 0 || j < 0 || i >= cells || j >= cellRows || !open[k] || Math.hypot((i + 0.5) * cell - solid.x, (j + 0.5) * cell - solid.y) > reach) continue;
                if (solid.fixed) { open[k] = 0; standing.delete(k); continue; }
                if (standing.has(k)) standing.get(k).push(solid); else standing.set(k, [solid]);
            }
        }
        const price = new Uint16Array(total).fill(65535), from = new Int32Array(total).fill(-1), sides = [1, -1, cells, -cells];
        const start = Math.floor(ground.towns[0].y / cell) * cells + Math.floor(ground.towns[0].x / cell);
        price[start] = 0;
        for (let level = [start], paid = 0; level.length; paid++) {
            const dearer = [];
            for (let n = 0; n < level.length; n++) {
                const k = level[n];
                if (price[k] !== paid) continue;
                for (const d of sides) {
                    const next = k + d, cost = paid + (standing.has(next) ? 1 : 0);
                    if (next < 0 || next >= total || !open[next] || price[next] <= cost) continue;
                    price[next] = cost;
                    from[next] = k;
                    (cost === paid ? level : dearer).push(next);
                }
            }
            level = dearer;
        }
        const seen = new Uint8Array(total);
        for (let k = 0; k < total; k++) {
            if (seen[k] || !price[k] || price[k] === 65535 || standing.has(k)) continue;
            const piece = [k];
            let door = k;
            seen[k] = 1;
            for (let n = 0; n < piece.length; n++) for (const d of sides) {
                const next = piece[n] + d;
                if (price[piece[n]] < price[door]) door = piece[n];
                if (next < 0 || next >= total || seen[next] || !open[next] || standing.has(next)) continue;
                seen[next] = 1;
                piece.push(next);
            }
            if (piece.length < 24) continue;                                 // a nook, not a country
            for (let step = door; step >= 0; step = from[step]) for (const solid of standing.get(step) || []) gone.add(solid);
        }
        return gone;
    }

    const thorns = () => active() ? field.thorns : [];
    // Thousands of hedge and wall stones on some maps: look only in the buckets nearby.
    let thornBuckets = null, bucketedFor = null;
    const BUCKET = 256;
    function thornNear(x, y, reach) {
        const list = thorns();
        if (list.length < 400) return list.some(thorn => Math.abs(thorn.x - x) < reach && Math.abs(thorn.y - y) < reach);
        if (bucketedFor !== list) {
            thornBuckets = new Map(); bucketedFor = list;
            for (const thorn of list) { const key = Math.floor(thorn.y / BUCKET) * 4096 + Math.floor(thorn.x / BUCKET); if (thornBuckets.has(key)) thornBuckets.get(key).push(thorn); else thornBuckets.set(key, [thorn]); }
        }
        for (let j = Math.floor((y - reach) / BUCKET); j <= Math.floor((y + reach) / BUCKET); j++) for (let i = Math.floor((x - reach) / BUCKET); i <= Math.floor((x + reach) / BUCKET); i++) {
            for (const thorn of thornBuckets.get(j * 4096 + i) || []) if (Math.abs(thorn.x - x) < reach && Math.abs(thorn.y - y) < reach) return true;
        }
        return false;
    }

    // Builders dig up whatever grows on their plot.
    function uproot({ x, y, width, height }, margin = 30) {
        if (!active()) return;
        const kept = field.thorns.filter(thorn => thorn.x < x - margin || thorn.x > x + width + margin || thorn.y < y - margin || thorn.y > y + height + margin);
        if (kept.length === field.thorns.length) return;
        field.thorns = kept;
        if (typeof forgetSolids === 'function') forgetSolids();
        changes.push({ i0: Math.max(0, Math.floor((x - margin) / cell)), i1: Math.min(cells, Math.ceil((x + width + margin) / cell)),
            j0: Math.max(0, Math.floor((y - margin) / cell)), j1: Math.min(cellRows, Math.ceil((y + height + margin) / cell)) });
    }

    // ---- Ways up ---------------------------------------------------------------
    // High ground that is cut off gets a mountain trail. The search starts in the middle of
    // the height, pays for every bit of climb with the length of path that climb needs, and
    // so prefers natural shoulders and long traverses to a straight cut through the wall.
    const trailHalf = 60, trailGrade = 0.4, smallHeight = 90, largeHeight = 320;
    function planTrails(height, shore, blocked, reachable, inTown, barrier = null) {
        const total = cells * cellRows, dry = k => {
            const i = k % cells, j = k / cells | 0;
            return shore[j * nodes + i] >= 120 && edgeDistance((i + 0.5) * cell, (j + 0.5) * cell) > 110 && !(barrier && barrier[j * nodes + i] > 30);
        };
        const level = k => { const n = (k / cells | 0) * nodes + k % cells; return (height[n] + height[n + 1] + height[n + nodes] + height[n + nodes + 1]) / 4; };
        // How many cells of open ground lie between here and the nearest cliff.
        const room = new Uint8Array(total).fill(255), queue = [];
        for (let k = 0; k < total; k++) if (blocked[k] || k % cells === 0 || k % cells === cells - 1 || k < cells || k >= total - cells) { room[k] = 0; queue.push(k); }
        for (let q = 0; q < queue.length; q++) {
            const k = queue[q];
            if (room[k] > 8) break;
            for (const next of [k - 1, k + 1, k - cells, k + cells]) if (next >= 0 && next < total && room[next] === 255) { room[next] = room[k] + 1; queue.push(next); }
        }
        const seen = new Uint8Array(total), heights = [], sheer = findSheer(height, blocked);
        for (let first = 0; first < total; first++) {
            if (seen[first] || blocked[first] || reachable[first] || !dry(first)) continue;
            const list = [first];
            seen[first] = 1;
            let widest = room[first], climbable = false;
            for (let q = 0; q < list.length; q++) {
                const k = list[q];
                for (const next of [k - 1, k + 1, k - cells, k + cells]) {
                    if (blocked[next] && !sheer[next]) climbable = true;
                    if (seen[next] || blocked[next] || reachable[next] || !dry(next)) continue;
                    seen[next] = 1;
                    widest = Math.max(widest, room[next]);
                    list.push(next);
                }
            }
            // A small table that people can climb stays a place for people on foot.
            if (list.length >= (climbable ? largeHeight : smallHeight) && widest >= 3) heights.push({ list, widest });
        }
        heights.sort((a, b) => b.list.length - a.list.length || a.list[0] - b.list[0]);
        const cost = new Float64Array(total), parent = new Int32Array(total), trails = [];
        for (const { list, widest } of heights.slice(0, 24)) {
            cost.fill(Infinity);
            const buckets = [], put = (k, value) => (buckets[Math.floor(value)] ||= []).push(k);
            for (const k of list) if (room[k] >= Math.min(widest, 6)) { cost[k] = 0; parent[k] = -1; put(k, 0); }
            let end = -1;
            for (let b = 0; b < buckets.length && b < 420 && end < 0; b++) for (let q = 0; buckets[b] && q < buckets[b].length; q++) {
                const k = buckets[b][q];
                if (Math.floor(cost[k]) < b) continue;
                if (reachable[k] && room[k] >= 4) { end = k; break; }
                const here = level(k), x = k % cells;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy || x + dx < 1 || x + dx >= cells - 1) continue;
                    const next = k + dy * cells + dx;
                    if (next < cells || next >= total - cells || !dry(next) || inTown((x + dx + 0.5) * cell, ((next / cells | 0) + 0.5) * cell)) continue;
                    const length = dx && dy ? 1.414 : 1, climb = Math.abs(level(next) - here) / cell / trailGrade;
                    const value = cost[k] + length + Math.max(0, climb - length) * 1.6 + (room[next] < 2 ? 0.4 : 0);
                    if (value >= cost[next] - 1e-6) continue;
                    cost[next] = value;
                    parent[next] = k;
                    put(next, value);
                }
            }
            if (end < 0) continue;                     // an island, or the far side of the border hills
            let line = [];
            for (let k = end; k >= 0; k = parent[k]) line.push({ x: (k % cells + 0.5) * cell, y: ((k / cells | 0) + 0.5) * cell });
            if (line.length < 3) continue;
            line = line.filter((_, i) => i % 3 === 0 || i === line.length - 1);
            for (let pass = 0; pass < 2; pass++) {
                const smooth = [line[0]];
                for (let i = 0; i < line.length - 1; i++) {
                    const a = line[i], b = line[i + 1];
                    smooth.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
                }
                smooth.push(line[line.length - 1]);
                line = smooth;
            }
            trails.push(resample(line));
        }
        return trails;
    }

    // Half cut into the rock, half built up from its foot, never steeper than a person walks.
    function carveTrail(line, height, shore, roadDistance, trailDistance, trodden, inTown) {
        const ground = line.map(p => sample(height, p.x, p.y)), low = ground.slice(), high = ground.slice(), rise = cell * trailGrade, n = line.length;
        for (let i = 1; i < n; i++) { low[i] = Math.min(low[i], low[i - 1] + rise); high[i] = Math.max(high[i], high[i - 1] - rise); }
        for (let i = n - 2; i >= 0; i--) { low[i] = Math.min(low[i], low[i + 1] + rise); high[i] = Math.max(high[i], high[i + 1] - rise); }
        const grade = low.map((value, i) => (value + high[i]) / 2), reach = 190, near = Math.ceil(reach / cell);
        const closest = new Map();
        line.forEach((p, at) => {
            const ci = Math.round(p.x / cell), cj = Math.round(p.y / cell);
            for (let j = Math.max(0, cj - near); j <= Math.min(cellRows, cj + near); j++) for (let i = Math.max(0, ci - near); i <= Math.min(cells, ci + near); i++) {
                const d = Math.hypot(i * cell - p.x, j * cell - p.y), k = j * nodes + i;
                if (d < reach && !(closest.get(k)?.d <= d)) closest.set(k, { d, at, level: grade[at] });
            }
        });
        for (const [k, { d, level }] of closest) {
            if (shore[k] < 60 || inTown(k % nodes * cell, (k / nodes | 0) * cell)) continue;
            // Roads and earlier trails keep their own level.
            const spare = ease(roadHalf, roadHalf + 120, roadDistance[k]) * ease(trailHalf, trailHalf + 60, trailDistance[k]);
            height[k] = mix(height[k], mix(level, height[k], ease(trailHalf + 14, reach, d)), spare);
        }
        for (const [k, { d, at }] of closest) {
            trailDistance[k] = Math.min(trailDistance[k], d);
            trodden[k] = Math.min(trodden[k], d + 16 * Math.max(0, 5 - Math.min(at, n - 1 - at)));        // it peters out at both ends
        }
    }

    // Cliffs too high to climb. A face is measured from the last cell one can stand on below
    // it to the first one above, following the slope, so one mask serves hills of any height.
    const climbHeight = 100;                           // about twice the height of a person
    function findSheer(height, blocked) {
        const sheer = new Uint8Array(cells * cellRows);
        const edge = (x, y, sign) => {
            for (let n = 0; n < 60; n++) {
                const i = Math.floor(x / cell), j = Math.floor(y / cell);
                if (i < 0 || j < 0 || i >= cells || j >= cellRows) return null;
                if (!blocked[j * cells + i]) return sample(height, x, y);
                const gx = sample(height, x + 12, y) - sample(height, x - 12, y), gy = sample(height, x, y + 12) - sample(height, x, y - 12), g = Math.hypot(gx, gy);
                if (g < 1e-6) return null;
                x += gx / g * 12 * sign;
                y += gy / g * 12 * sign;
            }
            return null;
        };
        for (let k = 0; k < blocked.length; k++) {
            if (!blocked[k]) continue;
            const x = (k % cells + 0.5) * cell, y = ((k / cells | 0) + 0.5) * cell, top = edge(x, y, 1), foot = top === null ? null : edge(x, y, -1);
            if (foot === null || top - foot > climbHeight) sheer[k] = 1;
        }
        return sheer;
    }

    // The nearest point well inland, for a flood to start from (its start lies 420 above it).
    function landNear(shore, { x, y }) {
        for (let r = 0; r < 4000; r += 160) for (let a = 0; a < 6.28; a += r ? 480 / r : 7) {
            const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
            if (sample(shore, px, py + 420) > 500) return { x: px, y: py };
        }
        return { x, y };
    }

    function floodFrom(town, blocked, shore, crossings) {
        const open = new Uint8Array(cells * cellRows);
        const deck = new Uint8Array(cells * cellRows);
        for (const { x, y, axis } of crossings) {
            for (let d = -axis.reach[0] - 96; d <= axis.reach[1] + 96; d += 16) for (let w = -48; w <= 48; w += 16) {
                const i = Math.floor((x + axis.dx * d + axis.dy * w) / cell), j = Math.floor((y + axis.dy * d + axis.dx * w) / cell);
                if (i >= 0 && j >= 0 && i < cells && j < cellRows) deck[j * cells + i] = 1;
            }
        }
        const start = Math.floor((town.y + 420) / cell) * cells + Math.floor(town.x / cell);
        const queue = [start];
        open[start] = 1;
        const passable = k => {
            const i = k % cells, j = k / cells | 0;
            if (deck[k]) return true;
            // Shoulder room on all four sides, exactly what the route finder asks for.
            if (blocked[k] || blocked[k - 1] || blocked[k + 1] || blocked[k - cells] || blocked[k + cells] || shore[j * nodes + i] < 48) return false;
            return edgeDistance((i + 0.5) * cell, (j + 0.5) * cell) > 24;
        };
        for (let q = 0; q < queue.length; q++) {
            const k = queue[q], i = k % cells;
            for (const next of [i > 0 ? k - 1 : -1, i < cells - 1 ? k + 1 : -1, k - cells, k + cells]) {
                if (next < 0 || next >= open.length || open[next] || !passable(next)) continue;
                open[next] = 1;
                queue.push(next);
            }
        }
        return open;
    }

    function active() {
        return !!field && field.map === gameState.waterLayout;
    }

    const bridgeHeight = bridge => {
        if (bridge.deck === undefined || bridge.deckKey !== field.key) {
            const { x, y, width, height } = bridge;
            const ends = bridge.orientation === 'vertical'
                ? [[x + width / 2, y + 12], [x + width / 2, y + height - 12]] : [[x + 12, y + height / 2], [x + width - 12, y + height / 2]];
            Object.defineProperty(bridge, 'deck', { value: Math.max(15, ...ends.map(p => sample(field.height, p[0], p[1]) + 3)),
                configurable: true, writable: true, enumerable: false });
            Object.defineProperty(bridge, 'deckKey', { value: field.key, configurable: true, writable: true, enumerable: false });
        }
        return bridge.deck;
    };

    function elevation(x, y) {
        if (!active()) return 0;
        const ground = sample(field.height, x, y);
        if (ground < 40 && typeof getBridgeWorldObjects === 'function') {
            for (const bridge of getBridgeWorldObjects()) {
                if (x >= bridge.x && x <= bridge.x + bridge.width && y >= bridge.y && y <= bridge.y + bridge.height) {
                    const along = bridge.orientation === 'vertical' ? (y - bridge.y) / bridge.height : (x - bridge.x) / bridge.width;
                    // A low arch. Both ends meet the bank.
                    return Math.max(ground, bridgeHeight(bridge) + 13 * Math.sin(Math.PI * clamp01(along)));
                }
            }
        }
        return Math.max(0, ground);
    }

    function isCliffCell(i, j) {
        return i >= 0 && j >= 0 && i < cells && j < cellRows && field.blocked[j * cells + i] === 1;
    }

    // Squared distance from every cell centre to the nearest cliff cell, up to two
    // cells away. The navigation grid reads it on every rebuild.
    function cliffDistances(kind = 'blocked') {
        const known = field.distances ||= {};
        if (known[kind]) return known[kind];
        const mask = field[kind], distances = known[kind] = new Float32Array(cells * cellRows).fill(Infinity);
        for (let j = 0; j < cellRows; j++) for (let i = 0; i < cells; i++) {
            if (!mask[j * cells + i]) continue;
            for (let y = Math.max(0, j - 2); y <= Math.min(cellRows - 1, j + 2); y++) {
                for (let x = Math.max(0, i - 2); x <= Math.min(cells - 1, i + 2); x++) {
                    const dx = Math.max(0, Math.abs(x - i) - 0.5) * cell, dy = Math.max(0, Math.abs(y - j) - 0.5) * cell;
                    const k = y * cells + x;
                    distances[k] = Math.min(distances[k], x === i && y === j ? 0 : dx * dx + dy * dy);
                }
            }
        }
        return distances;
    }

    // True if a circle touches a cell that is too steep to stand on.
    const cliffWithin = (x, y, reach) => touches('blocked', x, y, reach);
    const sheerWithin = (x, y, reach) => touches('sheer', x, y, reach);
    function touches(kind, x, y, reach) {
        if (!active()) return false;
        const mask = field[kind];
        const i0 = Math.floor((x - reach) / cell), i1 = Math.floor((x + reach) / cell);
        const j0 = Math.floor((y - reach) / cell), j1 = Math.floor((y + reach) / cell);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            if (i < 0 || j < 0 || i >= cells || j >= cellRows || !mask[j * cells + i]) continue;
            const dx = Math.max(i * cell - x, 0, x - (i + 1) * cell), dy = Math.max(j * cell - y, 0, y - (j + 1) * cell);
            if (dx * dx + dy * dy <= reach * reach) return true;
        }
        return false;
    }

    function intersectsCliff(x, y, width, height) {
        if (!active()) return false;
        for (let j = Math.floor(y / cell); j <= Math.floor((y + height) / cell); j++) {
            for (let i = Math.floor(x / cell); i <= Math.floor((x + width) / cell); i++) if (isCliffCell(i, j)) return true;
        }
        return false;
    }

    // Pieces of dry land, joined only by the bridges that stand now. Water bars an army, and so does
    // rock too sheer to climb; lower cliffs can be climbed. Worked out again whenever a bridge goes up or comes down.
    let pieces = null;
    function sameLand(x0, y0, x1, y1) {
        if (!active()) return true;
        const bridges = typeof getBridgeWorldObjects === 'function' ? getBridgeWorldObjects() : [];
        const key = field.key + ':' + bridges.map(b => b.id).join(',');
        if (!pieces || pieces.key !== key) {
            const total = cells * cellRows, open = new Uint8Array(total), label = new Int32Array(total).fill(-1);
            for (let j = 0; j < cellRows; j++) for (let i = 0; i < cells; i++) open[j * cells + i] = field.shore[j * nodes + i] >= 0 && !field.sheer[j * cells + i] ? 1 : 0;
            for (const b of bridges) for (let j = Math.max(0, Math.floor(b.y / cell)); j < Math.min(cellRows, Math.ceil((b.y + b.height) / cell)); j++)
                for (let i = Math.max(0, Math.floor(b.x / cell)); i < Math.min(cells, Math.ceil((b.x + b.width) / cell)); i++) open[j * cells + i] = 1;
            const queue = new Int32Array(total);
            let next = 0;
            for (let start = 0; start < total; start++) {
                if (!open[start] || label[start] >= 0) continue;
                let head = 0, tail = 0;
                queue[tail++] = start; label[start] = next;
                while (head < tail) {
                    const k = queue[head++], i = k % cells;
                    for (const n of [i > 0 ? k - 1 : -1, i < cells - 1 ? k + 1 : -1, k - cells, k + cells]) {
                        if (n < 0 || n >= total || !open[n] || label[n] >= 0) continue;
                        label[n] = next; queue[tail++] = n;
                    }
                }
                next++;
            }
            pieces = { key, label };
        }
        const at = (x, y) => pieces.label[Math.min(cellRows - 1, Math.max(0, Math.floor(y / cell))) * cells + Math.min(cells - 1, Math.max(0, Math.floor(x / cell)))];
        const a = at(x0, y0), b = at(x1, y1);
        return a >= 0 && a === b;
    }

    function isReachable(x, y) {
        if (!active()) return true;
        const i = Math.floor(x / cell), j = Math.floor(y / cell);
        return i >= 0 && j >= 0 && i < cells && j < cellRows && field.reachable[j * cells + i] === 1;
    }

    // Rise over run between two nearby points, seen by someone going from the first to the second.
    function grade(x0, y0, x1, y1) {
        const run = Math.hypot(x1 - x0, y1 - y0);
        return run && active() ? (sample(field.height, x1, y1) - sample(field.height, x0, y0)) / run : 0;
    }

    function roadDistance(x, y) {
        if (!active()) return Infinity;
        const trail = sample(field.footpath, x, y), road = sample(field.roadDistance, x, y);
        return trail < 250 ? Math.min(trail + 26, road) : road;
    }

    function flatGround(rect) {
        if (!active()) return true;
        if (intersectsCliff(rect.x, rect.y, rect.width, rect.height)) return false;
        let low = Infinity, high = -Infinity;
        for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) {
            const px = rect.x + rect.width * u / 4, py = rect.y + rect.height * v / 4, h = sample(field.height, px, py);
            if ((field.brook && sample(field.brook, px, py) > 20) || (field.lava && sample(field.lava, px, py) > 20)) return false;
            low = Math.min(low, h);
            high = Math.max(high, h);
        }
        return high - low <= 46;
    }

    // Builders level their plot. The earth blends back into the slope outside it.
    function settle(building) {
        if (!active() || building.wallFootprint || field.settled.has(building.id)) return;
        field.settled.add(building.id);
        uproot(building);
        const { x, y, width, height: deep } = building;
        let sum = 0, count = 0;
        for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) {
            const h = sample(field.height, x + width * u / 4, y + deep * v / 4);
            if (h > 4) { sum += h; count++; }
        }
        const level = Math.max(13, count ? sum / count : 13);
        const inner = 26, outer = building.type === 'navy' ? 70 : 120;
        const i0 = Math.max(0, Math.floor((x - outer) / cell)), i1 = Math.min(cells, Math.ceil((x + width + outer) / cell));
        const j0 = Math.max(0, Math.floor((y - outer) / cell)), j1 = Math.min(cellRows, Math.ceil((y + deep + outer) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * nodes + i;
            if (field.shore[k] < 14) continue;
            const dx = Math.max(x - i * cell, 0, i * cell - x - width), dy = Math.max(y - j * cell, 0, j * cell - y - deep);
            field.height[k] = mix(level, field.height[k], ease(inner, outer, Math.hypot(dx, dy)));
        }
        changes.push({ i0, i1, j0, j1 });
    }

    function settleBuildings() {
        if (!active()) return;
        for (const building of getAllBuildings()) settle(building);
    }

    // Woodland gathers in belts instead of a uniform scatter.
    function forest(x, y) {
        return active() ? forestAt(field, x, y) : 0;
    }

    // Where a map wants a resource of its own choosing, or null.
    function resourceSpot(type) {
        const own = active() && recipes[field.map].place?.[type];
        return own ? own(field, Math.random) : null;
    }
    const counts = () => active() && field.counts || {};

    // How much faster than usual one walks here: paving helps, a stream holds one back.
    function pace(x, y) {
        if (!active() || !field.pace) return 1;
        const i = Math.floor(x / cell), j = Math.floor(y / cell);
        return i >= 0 && j >= 0 && i < cells && j < cellRows ? field.pace[j * cells + i] : 1;
    }
    const hot = (x, y) => active() && field.lava ? sample(field.lava, x, y) / 255 : 0;
    // Free of lava, streams, paving and sown fields: somewhere a tree or a rock may lie.
    const unworked = (x, y) => !active() || ![field.lava, field.brook, field.paved, field.farm].some(mask => mask && sample(mask, x, y) > 60);

    function decorationPosition(width, height) {
        let best = null, score = -1;
        for (let i = 0; i < 7; i++) {
            const x = 160 + Math.random() * (GAME_CONFIG.world.width - 320), y = 160 + Math.random() * (GAME_CONFIG.world.height - 320);
            const value = forest(x, y) + Math.random() * 0.35;
            if (value > score) { score = value; best = { x: x - width / 2, y: y - height / 2 }; }
        }
        return best;
    }

    // Shade a region into an RGBA buffer. Used by the minimap and the map picker.
    function paint(width, height, region = { x: 0, y: 0, width: GAME_CONFIG.world.width, height: GAME_CONFIG.world.height }, ground = field) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const image = ctx.createImageData(width, height);
        const palette = GAME_CONFIG.climates[ground.climate].map;
        const mixColor = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
        for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
            const x = region.x + (i + 0.5) / width * region.width, y = region.y + (j + 0.5) / height * region.height;
            const h = sample(ground.height, x, y), s = sample(ground.shore, x, y);
            const dx = sample(ground.height, x + cell, y) - sample(ground.height, x - cell, y);
            const dy = sample(ground.height, x, y + cell) - sample(ground.height, x, y - cell);
            const slope = Math.hypot(dx, dy) / (2 * cell);
            let color;
            if (s < 0) color = mixColor(palette.shallow, palette.deep, clamp01(-s / 260));
            else {
                color = mixColor(palette.low, palette.high, ease(40, 300, h));
                color = mixColor(palette.shore, color, ease(20, 120, s));
                color = mixColor(color, palette.road, (1 - ease(20, 76, sample(ground.roadDistance, x, y))) * 0.8);
                color = mixColor(color, palette.rock, ease(0.42, 0.85, slope));
                if (palette.peak) color = mixColor(color, palette.peak, ease(300, 420, h));
                if (ground.farm) { const crop = sample(ground.farm, x, y) / 255; if (crop > 0.04) color = mixColor(color, CROPS[parcel(x, y).kind], ease(0.1, 0.8, crop) * 0.85); }
                if (ground.paved) { const stone = sample(ground.paved, x, y) / 255; if (stone > 0.04) color = mixColor(color, palette.paving || palette.road, ease(0.1, 0.7, stone) * 0.85); }
                let light = 1 + Math.max(-0.42, Math.min(0.36, (dx * 0.55 - dy * 0.8) / cell * -0.42));
                if (ground.brook) {
                    const wet = sample(ground.brook, x, y) / 255;
                    if (wet > 0.04) {
                        // White water marks the drop on the minimap. Shading the
                        // cliff through the river would draw a dark line across it.
                        const foam = ground.map === 'great-waterfall' ? ease(0.6, 3, slope) : 0;
                        light = mix(light, 1, foam * wet);
                        color = mixColor(color, mixColor(palette.shallow, [214, 235, 239], foam), ease(0.1, 0.7, wet));
                    }
                }
                color = color.map(value => value * light);
                if (ground.basalt) { const rock = sample(ground.basalt, x, y) / 255; if (rock > 0.02) color = mixColor(color, [44, 40, 40], ease(0.1, 0.7, rock) * 0.85); }
                if (ground.lava) { const heat = sample(ground.lava, x, y) / 255; if (heat > 0.02) color = mixColor(mixColor(color, [34, 28, 26], ease(0.02, 0.3, heat)), [238, 106, 34], ease(0.5, 0.9, heat)); }
            }
            const o = (j * width + i) * 4;
            image.data[o] = color[0];
            image.data[o + 1] = color[1];
            image.data[o + 2] = color[2];
            image.data[o + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        return canvas;
    }

    // Wheat, barley, pasture, ploughland and rapeseed on the map; the battlefield has its own.
    const CROPS = [[206, 176, 92], [176, 168, 100], [118, 146, 70], [128, 100, 70], [214, 192, 72], [130, 140, 80]];

    const sheets = new Map();
    let sheetKey = '';
    function drawFlat(ctx, camera, view) {
        const size = 1000, key = field.key + '|' + changes.length;
        if (sheetKey !== key) { sheets.clear(); sheetKey = key; }
        for (let y = Math.floor(camera.y / size) * size; y < camera.y + view.height; y += size) {
            for (let x = Math.floor(camera.x / size) * size; x < camera.x + view.width; x += size) {
                const id = x + ',' + y;
                if (!sheets.has(id)) sheets.set(id, paint(96, 96, { x, y, width: size, height: size }));
                ctx.imageSmoothingEnabled = true;
                ctx.drawImage(sheets.get(id), x - camera.x, y - camera.y, size + 1, size + 1);
            }
        }
    }

    function chooseSeed(map) {
        const { seeds } = recipes[map];
        return seeds[Math.floor(Math.random() * seeds.length)];
    }

    // Build without replacing the live ground, for the map picker.
    function preview(map, towns, width, height) {
        const live = field, version = revision, pending = changes.slice();
        const ground = build({ map, seed: recipes[map].seeds[0], towns });
        const canvas = paint(width, height, undefined, ground);
        field = live;
        revision = version;
        changes.splice(0, changes.length, ...pending);
        return canvas;
    }

    return { cell, nodes, nodeRows, cells, cellRows, steepest, climbHeight, recipes, build, active, elevation, sameLand, cliffWithin, sheerWithin, isCliffCell, cliffDistances, grade, intersectsCliff, isReachable, roadDistance,
        flatGround, settle, settleBuildings, forest, resourceSpot, counts, pace, hot, unworked, parcel, PARCEL, thorns, thornNear, shutters, uproot, decorationPosition, paint, drawFlat, chooseSeed, preview, sample,
        get data() { return field; }, get revision() { return revision; }, get changes() { return changes; } };
})();

if (typeof module !== 'undefined') module.exports = { Terrain, FieldNoise };
