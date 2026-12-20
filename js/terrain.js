// Heightfield terrain shared by the simulation, the WebGL battlefield, the
// minimap and the Canvas2D fallback. Water always lies at height zero.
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
    const center = GAME_CONFIG.world.width / 2;
    const radius = GAME_CONFIG.world.radius;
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

    // Each recipe shapes the raw land before water, roads and towns are cut in.
    // s is the distance to the shore: positive on land, negative in water.
    const recipes = {
        'river-valley': {
            seeds: [937621, 41207, 88123, 530021],
            water(water, w, h) {
                const river = [[0.43, -0.02, 210], [0.42, 0.18, 250], [0.46, 0.31, 280], [0.53, 0.395, 310], [0.49, 0.51, 290],
                    [0.44, 0.61, 330], [0.43, 0.72, 300], [0.49, 0.81, 330], [0.57, 0.94, 270], [0.60, 1.03, 270]];
                const fork = [[0.53, 0.395, 260], [0.63, 0.37, 230], [0.72, 0.30, 220], [0.80, 0.21, 230], [0.86, 0.10, 240], [0.93, -0.03, 250]];
                for (const branch of [river, fork]) {
                    water.addRiver(branch.map(([x, y, r]) => ({ x: x * w, y: y * h, r: r * 0.86 })));
                }
                water.addLake({ x: w * 0.315, y: h * 0.63, rx: w * 0.060, ry: h * 0.044, angle: -0.22 });
                water.addLake({ x: w * 0.70, y: h * 0.66, rx: w * 0.050, ry: h * 0.038, angle: 0.3 });
            },
            land(n, x, y) {
                const rolling = n.fbm(x / 2300, y / 2300, 4) * 92 + n.fbm(x / 620, y / 620, 3) * 22;
                const ridge = ease(0.16, 0.6, n.fbm(x / 3400 + 4.1, y / 3400 - 7.7, 3) + 0.2);
                const crag = ridge * n.ridged(x / 1900, y / 1900, 5) * 470;
                return plain + 18 + rolling + crag;
            }
        },
        'red-canyon': {
            seeds: [77103, 24019, 610433, 9021],
            water(water, w, h) {
                water.addRiver([[0.06, 0.66, 150], [0.20, 0.60, 165], [0.31, 0.47, 180], [0.43, 0.45, 190], [0.52, 0.54, 200],
                    [0.61, 0.62, 190], [0.70, 0.55, 185], [0.76, 0.38, 175], [0.72, 0.22, 170], [0.80, 0.06, 170]]
                    .map(([x, y, r]) => ({ x: x * w, y: y * h, r })));
                water.addRiver([[0.43, 0.45, 150], [0.40, 0.32, 135], [0.31, 0.22, 130], [0.28, 0.08, 120]]
                    .map(([x, y, r]) => ({ x: x * w, y: y * h, r })));
            },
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
            water(water, w, h) {
                water.addLake({ x: w * 0.50, y: h * 0.215, rx: w * 0.085, ry: h * 0.046, angle: 0.15 });
                water.addLake({ x: w * 0.735, y: h * 0.70, rx: w * 0.062, ry: h * 0.052, angle: -0.6 });
                water.addLake({ x: w * 0.245, y: h * 0.64, rx: w * 0.066, ry: h * 0.044, angle: 0.5 });
                water.addRiver([[0.245, 0.64, 120], [0.32, 0.75, 125], [0.44, 0.80, 130], [0.53, 0.88, 140], [0.55, 1.02, 150]]
                    .map(([x, y, r]) => ({ x: x * w, y: y * h, r })));
            },
            land(n, x, y) {
                const bend = n.fbm(x / 2600, y / 2600, 3) * 2600;
                const r = Math.hypot(x - center, y - center) + bend;
                const massif = 1 - ease(700, 4300, r);
                const spurs = ease(0.05, 0.5, n.fbm(x / 2500 + 9, y / 2500 + 2, 3) + 0.14);
                const peaks = n.ridged(x / 2100, y / 2100, 6);
                return plain + 24 + n.fbm(x / 1500, y / 1500, 4) * 74 + massif * (150 + peaks * 560) + spurs * peaks * 330;
            }
        },
        'emerald-isles': {
            seeds: [30187, 118, 660321, 81553],
            sea: true,
            water(water, w, h, towns, n) {
                water.addLake({ x: w / 2, y: h / 2, rx: w * 0.80, ry: h * 0.80 });
                const isle = (x, y, rx, ry, angle = 0) => water.addLandCut({ x, y, rx, ry, angle });
                isle(w / 2, h / 2, 2450, 2000, 0.4);
                towns.forEach(({ x, y }, i) => {
                    const inward = Math.atan2(h / 2 - y, w / 2 - x);
                    isle(x + Math.cos(inward) * 620, y + Math.sin(inward) * 620, towns.length > 3 ? 1900 : 2250, 1750, inward);
                    // One resource isle between each pair of homes, away from the rim.
                    const next = towns[(i + 1) % towns.length];
                    const turn = Math.atan2(y - h / 2, x - w / 2) + Math.PI / towns.length;
                    const reach = 5300 + n.at(i * 3.7, 1.3) * 400;
                    if (next) isle(w / 2 + Math.cos(turn) * reach, h / 2 + Math.sin(turn) * reach, towns.length > 3 ? 900 : 1500, towns.length > 3 ? 780 : 1150, turn + 0.7);
                });
                water.warpAmplitude = 130;
                water.detailAmplitude = 70;
                water.detailScale = 900;
            },
            land(n, x, y, s) {
                const inland = ease(120, 900, s);
                const hills = n.ridged(x / 1500, y / 1500, 5);
                const spine = ease(0.02, 0.42, n.fbm(x / 1900 + 6, y / 1900, 3) + 0.08);
                return plain + n.fbm(x / 800, y / 800, 4) * 34 + inland * (16 + spine * hills * 430);
            }
        },
        'dune-sea': {
            seeds: [4471, 902117, 35083, 7717],
            water(water, w, h) {
                water.addLake({ x: w * 0.50, y: h * 0.47, rx: w * 0.070, ry: h * 0.050, angle: 0.35 });
                water.addLake({ x: w * 0.27, y: h * 0.335, rx: w * 0.040, ry: h * 0.030, angle: -0.4 });
                water.addLake({ x: w * 0.70, y: h * 0.75, rx: w * 0.045, ry: h * 0.034, angle: 0.8 });
                water.addLake({ x: w * 0.335, y: h * 0.76, rx: w * 0.034, ry: h * 0.028, angle: 0.1 });
                water.warpAmplitude = 60;
            },
            land(n, x, y, s) {
                // Long slip faces across the wind, broken up by slow meanders.
                const wind = (x * 0.82 + y * 0.57) / 760 + n.fbm(x / 2400, y / 2400, 3) * 3.4;
                const phase = wind - Math.floor(wind);
                const crest = phase < 0.72 ? (phase / 0.72) ** 1.7 : 1 - ease(0.72, 1, phase);
                const sand = (0.55 + n.fbm(x / 2100 - 3, y / 2100 + 6, 3)) * crest * 92;
                const rock = ease(0.22, 0.31, n.fbm(x / 1900 + 8, y / 1900 + 1, 4));
                const outcrop = terrace(rock * (150 + n.ridged(x / 900, y / 900, 4) * 190), 62, 0.24);
                return plain + 12 + Math.max(0, sand) * ease(60, 620, s) + outcrop + n.fbm(x / 340, y / 340, 2) * 7;
            }
        },
        'blackwood-moor': {
            seeds: [66601, 1313, 402887, 95011],
            water(water, w, h) {
                water.addRiver([[0.22, -0.02, 120], [0.28, 0.17, 125], [0.40, 0.27, 130], [0.45, 0.40, 135], [0.38, 0.53, 145],
                    [0.42, 0.68, 150], [0.56, 0.75, 155], [0.63, 0.88, 165], [0.60, 1.02, 170]]
                    .map(([x, y, r]) => ({ x: x * w, y: y * h, r })));
                const tarns = [[0.645, 0.40, 0.048, 0.034, 0.5], [0.56, 0.17, 0.034, 0.030, 0], [0.235, 0.45, 0.032, 0.041, 0.2],
                    [0.76, 0.665, 0.040, 0.030, -0.5], [0.30, 0.80, 0.035, 0.026, 0.3], [0.53, 0.545, 0.028, 0.022, 1]];
                for (const [x, y, rx, ry, angle] of tarns) water.addLake({ x: x * w, y: y * h, rx: rx * w, ry: ry * h, angle });
                water.warpAmplitude = 46;
                water.detailAmplitude = 34;
            },
            land(n, x, y) {
                const tor = lumps([[8700, 5200, 1500, 1200, 360], [5200, 10100, 1300, 1000, 290], [10900, 10100, 1100, 1250, 270]])(x, y);
                const downs = ease(0.1, 0.55, n.fbm(x / 2700 + 1, y / 2700 + 5, 3) + 0.15);
                return plain + 12 + n.fbm(x / 1400, y / 1400, 4) * 72 + tor * (0.35 + n.ridged(x / 1100, y / 1100, 5)) +
                    downs * n.ridged(x / 2300, y / 2300, 4) * 170;
            }
        }
    };

    function townCenters(count) {
        const { width, height } = GAME_CONFIG.world;
        return Array.from({ length: Math.max(2, count) }, (_, i) => {
            const angle = i * 2 * Math.PI / Math.max(2, count);
            return { x: width / 2 + Math.cos(angle) * radius * 0.85, y: height / 2 + Math.sin(angle) * radius * 0.85 };
        });
    }

    // Replace the analytic shore distance with a bilinear grid. Gameplay samples
    // it about a million times while rasterizing the water mask.
    function cacheShore(water) {
        const exact = water.sdf.bind(water);
        const grid = new Float32Array(nodes * nodes);
        for (let j = 0; j < nodes; j++) for (let i = 0; i < nodes; i++) grid[j * nodes + i] = exact(i * cell, j * cell);
        water.sdf = (x, y) => sample(grid, x, y);
        water.shoreGrid = grid;
        return grid;
    }

    function sample(grid, x, y) {
        const gx = x / cell, gy = y / cell;
        const i = gx <= 0 ? 0 : gx >= cells ? cells - 1 : gx | 0;
        const j = gy <= 0 ? 0 : gy >= cells ? cells - 1 : gy | 0;
        const u = clamp01(gx - i), v = clamp01(gy - j), k = j * nodes + i;
        return (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + nodes] * (1 - u) + grid[k + nodes + 1] * u) * v;
    }

    // Coarse A* over the raw land. Roads avoid climbs and deep water and join
    // each other, so every seed ends up with a few natural passes.
    function planRoads(height, shore, towns, sea) {
        const step = 4, size = Math.floor(cells / step) + 1, span = step * cell;
        const at = (i, j) => Math.min(cells, j * step) * nodes + Math.min(cells, i * step);
        const used = new Uint8Array(size * size);
        const roads = [];
        const connect = (from, to) => {
            const start = Math.round(from.y / span) * size + Math.round(from.x / span);
            const goal = Math.round(to.y / span) * size + Math.round(to.x / span);
            const cost = new Float64Array(size * size).fill(Infinity), parent = new Int32Array(size * size).fill(-1);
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
                        if ((!dx && !dy) || x < 1 || y < 1 || x >= size - 1 || y >= size - 1) continue;
                        if (Math.hypot(x * span - center, y * span - center) > radius - 420) continue;
                        const next = y * size + x, length = dx && dy ? 1.414 : 1;
                        const climb = Math.abs(height[at(x, y)] - height[at(i, j)]) / (length * span);
                        const s = shore[at(x, y)];
                        let price = length * (1 + climb * climb * 46 + climb * 3) * (used[next] ? 0.5 : 1);
                        if (s < 40) price += length * (sea ? 2.2 : 9) * (used[next] ? 0.3 : 1);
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
        const middle = { x: center, y: center };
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

    function build({ map, seed, towns: townCount }) {
        const recipe = recipes[map];
        if (!recipe) return null;
        const key = [map, seed, townCount].join('|');
        if (field?.key === key) return field;
        const { width, height: depth } = GAME_CONFIG.world;
        const noise = new FieldNoise(seed);
        const towns = townCenters(townCount);
        const water = new WaterField({ seed, worldWidth: width, worldHeight: depth });
        water.layoutName = map;
        water.flowAngle = 0.28;
        water.warpAmplitude = 26;
        water.detailAmplitude = 16;
        water.detailScale = 260;
        recipe.water(water, width, depth, towns, noise);
        if (!recipe.sea) for (const town of towns) water.addLandCut({ x: town.x, y: town.y, rx: 1120, ry: 1040 });
        water.kindAt = (x, y) => {
            let best = Infinity, kind = 'lake';
            for (const body of water.bodies) {
                const d = water._bodySdf(body, x, y);
                if (d < best) { best = d; kind = body.kind === 'river' ? 'river' : 'lake'; }
            }
            return kind;
        };
        const shore = cacheShore(water);
        const firstCut = water.landCuts.length;

        const height = new Float32Array(nodes * nodes);
        for (let j = 0; j < nodes; j++) for (let i = 0; i < nodes; i++) {
            const x = i * cell, y = j * cell, k = j * nodes + i;
            let land = recipe.land(noise, x, y, shore[k]);
            // The land closes in around the battlefield instead of ending in a void.
            const edge = Math.hypot(x - center, y - center);
            if (!recipe.sea && edge > radius - 430) {
                const crags = noise.ridged(x / 1300 + 3, y / 1300 - 2, 4);
                land = Math.max(land, plain) + ease(radius - 430, radius + 500, edge) * (170 + crags * 460);
            }
            height[k] = land;
        }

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
            const reach = townReach + 520;
            for (let j = Math.max(0, Math.floor((town.y - reach) / cell)); j <= Math.min(cells, Math.ceil((town.y + reach) / cell)); j++) {
                for (let i = Math.max(0, Math.floor((town.x - reach) / cell)); i <= Math.min(cells, Math.ceil((town.x + reach) / cell)); i++) {
                    const d = Math.hypot(i * cell - town.x, j * cell - town.y);
                    const k = j * nodes + i;
                    const undulation = noise.fbm(i * cell / 420, j * cell / 420, 2) * 5;
                    height[k] = mix(levels[t] + undulation, height[k], ease(townReach, reach, d));
                }
            }
        });
        settleTowns();

        const roads = planRoads(height, shore, towns, recipe.sea).map(resample);

        // Decide every river crossing now, so both players derive the same fords.
        const crossings = [];
        for (const road of roads) {
            for (let a = 0; a < road.length; a++) {
                if (water.sdf(road[a].x, road[a].y) > 12) continue;
                let b = a;
                while (b + 1 < road.length && water.sdf(road[b + 1].x, road[b + 1].y) <= 12) b++;
                let deepest = a;
                for (let i = a; i <= b; i++) if (water.sdf(road[i].x, road[i].y) < water.sdf(road[deepest].x, road[deepest].y)) deepest = i;
                const middle = road[deepest];
                const axis = !recipe.sea && water.kindAt(middle.x, middle.y) === 'river' && bridgeAxis(water, middle.x, middle.y);
                if (axis) {
                    if (!crossings.some(c => Math.hypot(c.x - middle.x, c.y - middle.y) < 520)) crossings.push({ x: middle.x, y: middle.y, axis });
                } else {
                    // A shallow causeway follows the bend of the road.
                    for (let i = Math.max(0, a - 3); i <= Math.min(road.length - 1, b + 3); i += 3) {
                        water.addLandCut({ x: road[i].x, y: road[i].y, rx: 150, ry: 150 });
                    }
                }
                a = b;
            }
        }
        for (const cut of water.landCuts.slice(firstCut)) {
            const reach = Math.max(cut.rx, cut.ry) + 1200;
            for (let j = Math.max(0, Math.floor((cut.y - reach) / cell)); j <= Math.min(cells, (cut.y + reach) / cell); j++) {
                for (let i = Math.max(0, Math.floor((cut.x - reach) / cell)); i <= Math.min(cells, (cut.x + reach) / cell); i++) {
                    const k = j * nodes + i;
                    shore[k] = Math.max(shore[k], -water._ellipseSdf(cut, i * cell, j * cell));
                }
            }
        }

        // Carve roads with a bounded grade, then blend them into the hillside.
        const roadDistance = new Float32Array(nodes * nodes).fill(1e9);
        const roadHeight = new Float32Array(nodes * nodes);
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
                for (let j = Math.max(0, cj - near); j <= Math.min(cells, cj + near); j++) {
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
            if (s < 0) {
                height[k] = -3 - Math.min(recipe.sea ? 120 : 84, Math.abs(s) * 0.42);
            } else {
                const bank = s * 0.17 + Math.max(0, s - 110) * (map === 'red-canyon' ? 0.9 : 0.5);
                const floor = Math.min(plain - 8, s * 0.13);
                height[k] = Math.max(floor, Math.min(height[k], bank));
            }
        }

        const inTown = (x, y) => towns.some(town => Math.hypot(x - town.x, y - town.y) < townReach + 60);
        const trailDistance = new Float32Array(nodes * nodes).fill(1e9), trodden = trailDistance.slice();
        const slopes = new Float32Array(cells * cells);
        const findCliffs = () => {
            const steep = new Uint8Array(cells * cells);
            for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
                const k = j * nodes + i, a = height[k], b = height[k + 1], c = height[k + nodes], d = height[k + nodes + 1];
                const slope = slopes[j * cells + i] = Math.hypot((b + d - a - c) / 2, (c + d - a - b) / 2) / cell;
                if (slope <= steepest || shore[k] < 24 || roadDistance[k] < roadHalf + 46 || trailDistance[k] < trailHalf + 6 || inTown((i + 0.5) * cell, (j + 0.5) * cell)) continue;
                steep[j * cells + i] = 1;
            }
            // Close pinholes, so a cliff reads and behaves as one wall.
            const source = steep.slice();
            for (let j = 1; j < cells - 1; j++) for (let i = 1; i < cells - 1; i++) {
                const k = j * cells + i;
                const around = source[k - 1] + source[k + 1] + source[k - cells] + source[k + cells];
                if (!source[k] && around >= 3) steep[k] = 1;
                if (source[k] && around === 0) steep[k] = 0;
            }
            return steep;
        };
        let blocked = findCliffs(), reachable = floodFrom(towns[0], blocked, shore, crossings);
        const trails = [];
        // A trail can open one height and lead to the next, so look again after each round.
        for (let round = 0; round < 3; round++) {
            const added = planTrails(height, shore, blocked, reachable, inTown);
            if (!added.length) break;
            for (const trail of added) carveTrail(trail, height, shore, roadDistance, trailDistance, trodden, inTown);
            trails.push(...added);
            blocked = findCliffs();
            reachable = floodFrom(towns[0], blocked, shore, crossings);
        }
        // Feet leave a faint track where a trail runs, and woods keep off it.
        const footpath = new Uint8Array(trodden.length);
        for (let k = 0; k < trodden.length; k++) footpath[k] = Math.min(255, trodden[k]);

        field = { key, map, seed, townCount, towns, roads, crossings, height, shore, roadDistance, footpath, blocked, reachable, slopes, trails, sheer: findSheer(height, blocked), water, noise,
            sea: !!recipe.sea, settled: new Set(), climate: GAME_CONFIG.maps[map].climate };
        field.thorns = growThorns(field, seed);
        const inTheWay = shutters(field, field.thorns);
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
        const thorns = [], taken = new Map(), spot = 110, key = (x, y) => Math.floor(y / spot) * 1024 + Math.floor(x / spot);
        const fits = (x, y) => {
            const i = Math.floor(x / cell), j = Math.floor(y / cell), k = j * cells + i;
            if (i < 1 || j < 1 || i >= cells - 1 || j >= cells - 1 || !ground.reachable[k] || Math.hypot(x - center, y - center) > radius - 90) return false;
            if ([0, 1, -1, cells, -cells].some(d => ground.blocked[k + d]) || sample(ground.shore, x, y) < 90 || Math.min(sample(ground.roadDistance, x, y), sample(ground.footpath, x, y)) < 120) return false;
            if (ground.towns.some(town => Math.hypot(x - town.x, y - town.y) < townReach + 160)) return false;
            for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) for (const other of taken.get(key(x + u * spot, y + v * spot)) || []) if (Math.hypot(other.x - x, other.y - y) < spot) return false;
            return true;
        };
        for (let n = 0; n < (THORN_GROUPS[ground.climate] || 0); n++) {
            const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * radius, x0 = center + Math.cos(angle) * reach, y0 = center + Math.sin(angle) * reach, kind = Math.floor(random() * 3);
            for (let i = 0, count = 1 + Math.floor(random() * 4); i < count; i++) {
                const away = i ? 110 + random() * 130 : 0, turn = random() * 6.283, x = x0 + Math.cos(turn) * away, y = y0 + Math.sin(turn) * away;
                const [spriteName, girth] = THORNS[i && random() < 0.4 ? Math.floor(random() * 3) : kind], size = 0.85 + random() * 0.5, spin = random() * 6.283;
                if (!fits(x, y)) continue;
                const thorn = { type: 'decoration', spriteName, size, spin, radius: girth * size, width: 0, height: 0, x, y };
                thorns.push(thorn);
                if (taken.has(key(x, y))) taken.get(key(x, y)).push(thorn); else taken.set(key(x, y), [thorn]);
            }
        }
        return thorns;
    }

    // Which of these solid things ({ x, y, radius }, middle of each) shut off a piece of country?
    // Spread from the first town over open ground for nothing and over a solid at a price: where
    // a piece can only be entered at a price, whatever stands on the cheapest way in has to go.
    // `fixed` ones stay, and the way in goes round them.
    function shutters(ground, solids) {
        const total = cells * cells, open = new Uint8Array(total), standing = new Map(), gone = new Set();
        for (let k = cells; k < total - cells; k++) open[k] = ground.reachable[k] && ![1, -1, cells, -cells].some(d => ground.blocked[k + d]) ? 1 : 0;
        for (const solid of solids) {
            const reach = Math.hypot(solid.radius + 13, cell / 2) + 1;      // also when it stands between two free cells
            for (let j = Math.floor((solid.y - reach) / cell); j <= (solid.y + reach) / cell; j++) for (let i = Math.floor((solid.x - reach) / cell); i <= (solid.x + reach) / cell; i++) {
                const k = j * cells + i;
                if (i < 0 || j < 0 || i >= cells || j >= cells || !open[k] || Math.hypot((i + 0.5) * cell - solid.x, (j + 0.5) * cell - solid.y) > reach) continue;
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
    const thornNear = (x, y, reach) => thorns().some(thorn => Math.abs(thorn.x - x) < reach && Math.abs(thorn.y - y) < reach);

    // Builders dig up whatever grows on their plot.
    function uproot({ x, y, width, height }, margin = 30) {
        if (!active()) return;
        const kept = field.thorns.filter(thorn => thorn.x < x - margin || thorn.x > x + width + margin || thorn.y < y - margin || thorn.y > y + height + margin);
        if (kept.length === field.thorns.length) return;
        field.thorns = kept;
        if (typeof forgetSolids === 'function') forgetSolids();
        changes.push({ i0: Math.max(0, Math.floor((x - margin) / cell)), i1: Math.min(cells, Math.ceil((x + width + margin) / cell)),
            j0: Math.max(0, Math.floor((y - margin) / cell)), j1: Math.min(cells, Math.ceil((y + height + margin) / cell)) });
    }

    // ---- Ways up ---------------------------------------------------------------
    // High ground that is cut off gets a mountain trail. The search starts in the middle of
    // the height, pays for every bit of climb with the length of path that climb needs, and
    // so prefers natural shoulders and long traverses to a straight cut through the wall.
    const trailHalf = 60, trailGrade = 0.4, smallHeight = 90, largeHeight = 320;
    function planTrails(height, shore, blocked, reachable, inTown) {
        const total = cells * cells, dry = k => {
            const i = k % cells, j = k / cells | 0;
            return shore[j * nodes + i] >= 120 && Math.hypot((i + 0.5) * cell - center, (j + 0.5) * cell - center) < radius - 110;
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
            if (end < 0) continue;                     // an island, or the far side of the rim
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
            for (let j = Math.max(0, cj - near); j <= Math.min(cells, cj + near); j++) for (let i = Math.max(0, ci - near); i <= Math.min(cells, ci + near); i++) {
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
        const sheer = new Uint8Array(cells * cells);
        const edge = (x, y, sign) => {
            for (let n = 0; n < 60; n++) {
                const i = Math.floor(x / cell), j = Math.floor(y / cell);
                if (i < 0 || j < 0 || i >= cells || j >= cells) return null;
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

    function floodFrom(town, blocked, shore, crossings) {
        const open = new Uint8Array(cells * cells);
        const deck = new Uint8Array(cells * cells);
        for (const { x, y, axis } of crossings) {
            for (let d = -axis.reach[0] - 96; d <= axis.reach[1] + 96; d += 16) for (let w = -48; w <= 48; w += 16) {
                const i = Math.floor((x + axis.dx * d + axis.dy * w) / cell), j = Math.floor((y + axis.dy * d + axis.dx * w) / cell);
                if (i >= 0 && j >= 0 && i < cells && j < cells) deck[j * cells + i] = 1;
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
            return Math.hypot((i + 0.5) * cell - center, (j + 0.5) * cell - center) < radius - 24;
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
        return i >= 0 && j >= 0 && i < cells && j < cells && field.blocked[j * cells + i] === 1;
    }

    // Squared distance from every cell centre to the nearest cliff cell, up to two
    // cells away. The navigation grid reads it on every rebuild.
    function cliffDistances(kind = 'blocked') {
        const known = field.distances ||= {};
        if (known[kind]) return known[kind];
        const mask = field[kind], distances = known[kind] = new Float32Array(cells * cells).fill(Infinity);
        for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
            if (!mask[j * cells + i]) continue;
            for (let y = Math.max(0, j - 2); y <= Math.min(cells - 1, j + 2); y++) {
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
            if (i < 0 || j < 0 || i >= cells || j >= cells || !mask[j * cells + i]) continue;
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

    function isReachable(x, y) {
        if (!active()) return true;
        const i = Math.floor(x / cell), j = Math.floor(y / cell);
        return i >= 0 && j >= 0 && i < cells && j < cells && field.reachable[j * cells + i] === 1;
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
            const h = sample(field.height, rect.x + rect.width * u / 4, rect.y + rect.height * v / 4);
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
        const j0 = Math.max(0, Math.floor((y - outer) / cell)), j1 = Math.min(cells, Math.ceil((y + deep + outer) / cell));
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
        if (!active()) return 0;
        const n = field.noise;
        return clamp01(n.fbm(x / 1500 + 31, y / 1500 - 12, 3) * 1.7 + n.fbm(x / 430, y / 430, 2) * 0.5 + 0.34);
    }

    function decorationPosition(width, height) {
        let best = null, score = -1;
        for (let i = 0; i < 7; i++) {
            const angle = Math.random() * Math.PI * 2, reach = Math.sqrt(Math.random()) * (radius - 160);
            const x = center + Math.cos(angle) * reach, y = center + Math.sin(angle) * reach;
            const value = forest(x, y) + Math.random() * 0.35;
            if (value > score) { score = value; best = { x: x - width / 2, y: y - height / 2 }; }
        }
        return best;
    }

    // Shade a region into an RGBA buffer. Used by the minimap, the map picker
    // and the Canvas2D battlefield.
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
                const light = 1 + Math.max(-0.42, Math.min(0.36, (dx * 0.55 - dy * 0.8) / cell * -0.42));
                color = color.map(value => value * light);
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
    function preview(map, towns, pixels) {
        const live = field, version = revision, pending = changes.slice();
        const ground = build({ map, seed: recipes[map].seeds[0], towns });
        const canvas = paint(pixels, pixels, undefined, ground);
        field = live;
        revision = version;
        changes.splice(0, changes.length, ...pending);
        return canvas;
    }

    return { cell, nodes, cells, steepest, climbHeight, recipes, build, active, elevation, cliffWithin, sheerWithin, isCliffCell, cliffDistances, grade, intersectsCliff, isReachable, roadDistance,
        flatGround, settle, settleBuildings, forest, thorns, thornNear, shutters, uproot, decorationPosition, paint, drawFlat, chooseSeed, preview, townCenters, sample,
        get data() { return field; }, get revision() { return revision; }, get changes() { return changes; } };
})();

if (typeof module !== 'undefined') module.exports = { Terrain, FieldNoise };
