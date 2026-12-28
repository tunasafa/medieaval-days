import * as THREE from '../../vendor/three/three.module.min.js';
import { Form } from './shapes.mjs';
import { foliage, LEAVES } from './surfaces.mjs';

// Trees, bushes, deposits and ground cover. Crowns are built from cards that carry
// whole sprigs of scanned leaves (scripts/bake-foliage.mjs). Every card takes its
// light from the crown it belongs to, so a tree shades as one round body.
// Plants stand still: moving every leaf cost graphics power in every frame.

const { sin, cos, abs, min, max, hypot, sqrt, PI } = Math, TAU = PI * 2;
const mix = (a, b, t) => a + (b - a) * t, clamp01 = v => min(1, max(0, v));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const tone = new THREE.Color(), hash = (x, y, z = 0) => { const v = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
const cloud = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = v => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), w = s(z - k), h = (a, b, c) => hash(i + a, j + b, k + c); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w); };

// One picture on a small curved sheet. `at` is where its stem sits, `up` the way it
// grows, `out` the side it shows. `light(p)` gives the normal, `shade(t)` the depth.
function card(f, picture, hex, at, up, out, w, h, { rows = 1, bend = 0, droop = 0, fold = 0, light = null, shade = t => 1, flutter = 0, u0 = 0, u1 = 1 } = {}) {
    const side = unit(cross(up, out)), face = unit(cross(side, up)), rgb = tone.set(hex).toArray(), cols = fold ? 2 : 1, grid = [];
    for (let j = 0; j <= rows; j++) { const t = j / rows, row = []; for (let i = 0; i <= cols; i++) { const q = i / cols * 2 - 1; let p = add(add(add(at, up, h * t), face, bend * h * t * t - abs(q) * fold * w), side, q * w / 2); p = [p[0], p[1] - droop * h * t * t, p[2]]; row.push([p, light ? unit(light(p)) : face, [mix(u0, u1, i / cols), t], shade(t, abs(q))]); } grid.push(row); }
    const put = ([p, n, uv, k]) => { f.position.push(...p); f.normal.push(...n); f.uv.push(...uv); f.color.push(rgb[0] * k, rgb[1] * k, rgb[2] * k); f.make.push(LEAVES + foliage.layer[picture], 0, 0, flutter); f.rim.push(0, 0, 0, 0); };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i]; for (const v of [a, b, c, a, c, d]) put(v); }
    return f;
}

// A limb with bark along a bent line
const limb = (f, hex, points, r0, r1, seg = 7) => f.use(hex, 'bark', { jitter: 0.08 }).curve(points, r0, r1, seg);
const bent = (a, b, sag, n = 4) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [mix(a[0], b[0], t ** 0.85), mix(a[1], b[1], t) + sin(t * PI) * sag, mix(a[2], b[2], t ** 0.85)]; });

// A cloud of sprigs round a point: shingled over each other, tips turned outwards.
function clump(f, picture, hex, c, r, { crown, size, cards = 12, flat = 0.82, leaf = 1.5, dark = 0.5, bright = 1.12, core = true, low = -0.5 } = {}) {
    if (core) { tone.set(hex); f.use(tone.setRGB(tone.r * 0.22, tone.g * 0.34, tone.b * 0.1).getHex(), 'leaf', { jitter: 0 }).ball(c[0], c[1], c[2], r * 0.6, { sy: flat, seg: 6, rings: 4 }); }
    const start = f.random() * TAU;
    for (let i = 0; i < cards; i++) {
        const y = mix(1, low, (i + 0.5) / cards), s = sqrt(1 - y * y), a = start + i * 2.39996, d = [cos(a) * s, y, sin(a) * s];
        const roll = (f.random() - 0.5) * 1.5, rise = unit(abs(d[1]) > 0.93 ? [cos(a), 0, sin(a)] : sub([0, 1, 0], [d[0] * d[1], d[1] * d[1], d[2] * d[1]])), along = cross(d, rise), t = add([rise[0] * cos(roll), rise[1] * cos(roll), rise[2] * cos(roll)], along, sin(roll));
        const up = unit(add(t, d, 0.62 + f.random() * 0.35)), h = r * leaf * (0.85 + f.random() * 0.35), root = add([c[0] + d[0] * r * 0.62, c[1] + d[1] * r * 0.62 * flat, c[2] + d[2] * r * 0.62], up, -h * 0.46);
        const high = clamp01((c[1] + d[1] * r - crown[1]) / size[1] * 0.5 + 0.5), reach = clamp01(hypot(c[0] + d[0] * r - crown[0], c[2] + d[2] * r - crown[2]) / size[0]), k = mix(dark, bright, clamp01(high * 0.42 + reach * 0.16 + d[1] * 0.46 + 0.12)) * (0.88 + f.random() * 0.24);
        card(f, picture, hex, root, up, d, h * (0.95 + f.random() * 0.15), h, { light: p => { const own = unit([p[0] - c[0], (p[1] - c[1]) / flat, p[2] - c[2]]), all = unit([(p[0] - crown[0]) / size[0], (p[1] - crown[1]) / size[1], (p[2] - crown[2]) / size[0]]); return [own[0] * 0.85 + all[0] * 0.45, own[1] * 0.85 + all[1] * 0.45 + 0.12, own[2] * 0.85 + all[2] * 0.45]; }, shade: v => k * mix(0.62, 1.14, v), flutter: 10 });
    }
    return f;
}

// What is left of a resource at each stage of its use, from untouched to nearly gone.
export const LEFT = [1, 0.74, 0.48, 0.24];

// Bare wood where the axes bite, climbing as the tree is cut up.
const axeCut = (f, left, x, z, r, h) => { if (left < 1) f.use(0xd9b27c, 'logs', { jitter: 0.1 }).cyl(x, h * 0.75, z, r * 1.07, h * (0.5 + (1 - left) * 1.5), { r2: r * 0.98, seg: 9, cap: false }); };

// How trees are drawn. `natural` keeps life-sized sprigs, `storybook` has fuller, rounder crowns.
export const TREE_STYLE = { leaf: 1.16, puff: 1, cards: 18 };

function broadleaf(seed, picture, tints, { height = 124, spread = 1, bark = 0x7d6a55, fruit = null, far = false, tall = 1, left = 1 } = {}) {
    const f = new Form(seed), H = height, fork = H * 0.4 * tall, wide = H * 0.33 * spread, crown = [0, H * 0.66, 0], size = [wide * 1.35, H * 0.36], lean = (f.random() - 0.5) * H * 0.07, turn = f.random() * 6;
    limb(f, bark, [[0, -6, 0], [lean * 0.2, fork * 0.3, 0], [lean * 0.7, fork * 0.7, lean * 0.3], [lean, fork * 1.15, lean * 0.4]], H * 0.062, H * 0.036, far ? 5 : 9);
    if (!far) for (let i = 0; i < 5; i++) { const a = i * 1.26 + turn; limb(f, bark, [[cos(a) * H * 0.02, H * 0.085, sin(a) * H * 0.02], [cos(a) * H * 0.065, H * 0.022, sin(a) * H * 0.065], [cos(a) * H * 0.13, -4, sin(a) * H * 0.13]], H * 0.032, H * 0.01, 5); }
    const places = []; for (const [n, y, r, big] of [[5, 0.5, 0.95, 0.15], [4, 0.63, 0.72, 0.17], [4, 0.76, 0.5, 0.15], [2, 0.89, 0.22, 0.135], [1, 0.66, 0, 0.2]]) for (let i = 0; i < n; i++) { const a = turn + i / n * TAU + y * 7 + (f.random() - 0.5) * 0.5, q = wide * r * (0.78 + f.random() * 0.42); places.push([[cos(a) * q + lean, H * (y + (f.random() - 0.5) * 0.1), sin(a) * q + lean * 0.4], H * big * (0.82 + f.random() * 0.4) * sqrt(spread) * TREE_STYLE.puff]); }
    // The lowest boughs go first. A picked fruit tree loses its fruit long before its leaves.
    const gone = Math.round(places.length * (1 - left) * (fruit ? 0.5 : 0.92)), fruits = Math.round(4 * (left < 1 ? left - 0.14 : 1));
    if (!fruit) axeCut(f, left, 0, 0, H * 0.06, H * 0.07);
    places.forEach(([c, r], i) => f.keep(i >= gone, () => {
        if (i < 11 && !far) limb(f, bark, bent([lean, fork * (0.82 + i % 3 * 0.12), lean * 0.4], [c[0] * 0.86, c[1] - r * 0.3, c[2] * 0.86], -H * 0.012, 3), H * 0.024, H * 0.008, 5);
        clump(f, picture, tints[i % tints.length], c, r, { crown, size, cards: far ? 5 : TREE_STYLE.cards, leaf: TREE_STYLE.leaf * (far ? 1.36 : 1), core: !far });
        if (fruit && !far) { f.use(fruit, 'plain', { jitter: 0.16 }); for (let k = 0; k < 4; k++) { const a = k * 2.1 + i, e = -0.35 + f.random() * 0.9, s = sqrt(1 - e * e); f.keep(k < fruits, () => f.ball(c[0] + cos(a) * s * r * 1.02, c[1] + e * r * 0.9, c[2] + sin(a) * s * r * 1.02, H * 0.022, { seg: 5, rings: 3 })); } }
    }));
    return f.finish();
}

function conifer(seed, picture, hex, { height = 150, bark = 0x6b5442, far = false, slim = 1, left = 1 } = {}) {
    const f = new Form(seed), H = height, tiers = far ? 6 : 10; limb(f, bark, [[0, -6, 0], [0, H * 0.3, 0], [0.6, H * 0.94, 0]], H * 0.034, H * 0.006, far ? 5 : 8);
    axeCut(f, left, 0, 0, H * 0.035, H * 0.055);
    for (let i = 0; i < tiers; i++) f.keep(i >= Math.round(tiers * (1 - left) * 0.9), () => {
        const t = i / (tiers - 1), y = H * mix(0.13, 0.9, t ** 0.94), long = H * 0.3 * slim * (1 - t * 0.83) * (0.92 + f.random() * 0.16), n = far ? 5 : Math.round(mix(8, 4, t)), turn = f.random() * TAU;
        for (let k = 0; k < n; k++) {
            const a = turn + k / n * TAU + (f.random() - 0.5) * 0.3, rise = mix(-0.16, 0.75, t ** 1.5) + (f.random() - 0.5) * 0.16, away = [cos(a), 0, sin(a)], up = unit([cos(a), rise, sin(a)]), l = long * (0.84 + f.random() * 0.3), kk = mix(0.74, 1.12, t) * (0.9 + f.random() * 0.2), light = p => [p[0] / long * 0.8, 0.62, p[2] / long * 0.8], shade = v => kk * mix(0.34, 1.12, v ** 0.8);
            card(f, picture, hex, [cos(a) * H * 0.012, y, sin(a) * H * 0.012], up, [-away[0] * rise, 1, -away[2] * rise], l * (far ? 1.15 : 0.9), l, { rows: far ? 1 : 2, droop: mix(0.3, 0.06, t), light, shade, flutter: 8, fold: far ? 0 : 0.12 });
            if (!far && k % 2 === 0) { const b = a + 0.35, d = unit([cos(b), rise - 0.42, sin(b)]); card(f, picture, hex, [0, y - long * 0.05, 0], d, [-sin(b) * 0.8, 0.6, cos(b) * 0.8], l * 0.74, l * 0.84, { rows: 1, light, shade: v => shade(v) * 0.76, flutter: 8 }); }
        }
    });
    for (const a of [0, 1.05, 2.1]) card(f, picture, hex, [0.6, H * 0.8, 0], [0, 1, 0], [cos(a), 0, sin(a)], H * 0.11, H * 0.23, { light: p => [p[0], 8, p[2]], shade: v => mix(0.7, 1.15, v), flutter: 8 });
    return f.finish();
}

function palm(seed, { far = false, left = 1 } = {}) {
    const f = new Form(seed), points = [], lean = 12 + f.random() * 16, n = 9; for (let i = 0; i <= n; i++) { const t = i / n; points.push([lean * t * t, t * 112 - 4, sin(t * 2) * 3]); }
    f.use(0x9a8468, 'logs').curve(points, 7.2, 4, far ? 5 : 9); if (!far) for (let i = 1; i < 16; i++) { const t = i / 16, k = t * n, j = Math.floor(k), p = points[j].map((v, c) => mix(v, points[j + 1][c], k - j)); f.use(i % 2 ? 0x8a7458 : 0xa89272, 'logs').cyl(p[0], p[1], p[2], mix(7.9, 4.7, t), 2.2, { r2: mix(7.2, 4.2, t), seg: 9, cap: false }); }
    axeCut(f, left, 0.4, 0, 7.6, 9);
    const top = points[n], layers = far ? [[5, 0.5, 0.55, 1], [6, -0.1, 0.75, 0.92]] : [[5, 1.15, 0.5, 0.82], [7, 0.45, 0.72, 1], [7, -0.12, 0.85, 1], [4, -0.8, 0.5, 0.74]];
    layers.forEach(([count, rise, droop, long], j) => { for (let k = 0; k < count; k++) f.keep((k * 3 % count + 0.5) / count < left, () => { const a = k / count * TAU + j * 0.5 + f.random() * 0.4, up = unit([cos(a), rise + (f.random() - 0.5) * 0.2, sin(a)]), l = 62 * long * (0.9 + f.random() * 0.2), dry = j === 3; card(f, dry ? 'straw' : 'palm', dry ? 0xa58a5c : [0x75806a, 0x808a6a, 0x6b7662][k % 3], add(top, up, 2), up, [-cos(a) * rise, 1, -sin(a) * rise], l * (dry ? 0.5 : 0.56), l, { rows: far ? 3 : 5, droop, fold: 0.12, light: p => [(p[0] - top[0]) / 60, 0.75, (p[2] - top[2]) / 60], shade: v => mix(0.7, 1.12, v) * (j === 0 ? 1.1 : j === 1 ? 1 : 0.84), flutter: 14 }); }); });
    f.use(0x6e4526, 'plain'); for (let k = 0; k < 5; k++) f.ball(top[0] + cos(k * 1.3) * 5.4, top[1] - 4 - k % 2 * 3, top[2] + sin(k * 1.3) * 5.4, 4, { seg: 8 });
    return f.finish();
}

function acacia(seed, { far = false, left = 1 } = {}) {
    const f = new Form(seed), bark = 0x8a7054, crown = [0, 84, 0], size = [50, 24], turn = f.random() * 6; limb(f, bark, [[0, -5, 0], [3, 18, 2], [-2, 38, 0]], 6.6, 4.6, far ? 5 : 8);
    axeCut(f, left, 0.6, 0.4, 6.3, 8);
    for (let i = 0; i < 8; i++) f.keep(i >= Math.round(8 * (1 - left)), () => { const ring = i < 5, a = turn + i * (ring ? TAU / 5 : 2.1) + f.random() * 0.4, r = ring ? 30 + f.random() * 12 : 10 + f.random() * 6, y = ring ? 80 + f.random() * 9 : 91 + f.random() * 5, c = [cos(a) * r, y, sin(a) * r]; if (!far || i < 3) limb(f, bark, bent([-2, 34 + i % 3 * 3, 0], [c[0] * 0.88, y - 4, c[2] * 0.88], 5, 4), 3.4, 1, 5); clump(f, 'olive', [0x8a8870, 0x949274, 0x7d7f66][i % 3], c, ring ? 20 : 17, { crown, size, cards: far ? 5 : 10, flat: 0.42, leaf: far ? 1.9 : 1.45, core: !far, low: -0.35, dark: 0.55 }); });
    return f.finish();
}

// Olive: a short, thick, twisted trunk that splits low, under loose silver-green clouds of leaves.
function olive(seed, { far = false, left = 1, lean = 1 } = {}) {
    const f = new Form(seed), bark = 0x857a68, crown = [0, 58, 0], size = [44, 26], turn = f.random() * 6, s = lean * (seed % 3 ? 6 : 8);
    limb(f, bark, [[0, -5, 0], [s * 0.6, 8, 2], [-s * 0.3, 18, -2], [s * 0.5, 30, 1]], 9.4, 5.2, far ? 5 : 9);
    limb(f, bark, [[s * 0.2, 14, 0], [-s * 1.6, 26, 6], [-s * 2.6, 38, 9]], 4.6, 2.6, far ? 4 : 7);
    axeCut(f, left, 0.5, 0.4, 8.8, 8);
    const tints = [0x7a8270, 0x868e7c, 0x6e7664], places = [[0, 62, 0, 19], [-s * 2.4, 48, 8, 16], ...Array.from({ length: 5 }, (_, i) => { const a = turn + i * TAU / 5 + f.random() * 0.5; return [cos(a) * 27, 44 + f.random() * 12, sin(a) * 27, 15 + f.random() * 4]; })];
    places.forEach(([x, y, z, r], i) => f.keep(i >= Math.round(places.length * (1 - left) * 0.9), () => { if (!far && i > 1) limb(f, bark, bent([s * 0.4, 28, 0], [x * 0.85, y - 4, z * 0.85], 3, 3), 2.8, 0.9, 5); clump(f, 'olive', tints[i % 3], [x, y, z], r, { crown, size, cards: far ? 6 : 16, leaf: far ? 1.8 : 1.3, flat: 0.8, low: -0.5, dark: 0.6, core: !far }); }));
    return f.finish();
}

// Stone pine: a tall bare trunk, often leaning, under a broad flat umbrella of dark needles.
function stonePine(seed, { far = false, left = 1 } = {}) {
    const f = new Form(seed), bark = 0x7a5a44, crown = [0, 118, 0], size = [64, 22], turn = f.random() * 6, lean = seed % 2 ? 9 : -8;
    limb(f, bark, [[0, -5, 0], [lean * 0.3, 40, 2], [lean, 80, 3], [lean * 1.3, 102, 2]], 7.4, 4.6, far ? 5 : 8);
    axeCut(f, left, 0.6, 0.4, 7, 8);
    for (let i = 0; i < 9; i++) f.keep(i >= Math.round(9 * (1 - left)), () => {
        const ring = i < 6, a = turn + i * (ring ? TAU / 6 : 2.1) + f.random() * 0.4, r = ring ? 38 + f.random() * 12 : 12 + f.random() * 8, y = ring ? 112 + f.random() * 8 : 124 + f.random() * 5, c = [lean * 1.3 + cos(a) * r, y, sin(a) * r];
        if (!far || i < 3) limb(f, bark, bent([lean * 1.2, 98 + i % 3 * 3, 0], [c[0] * 0.9, y - 5, c[2] * 0.9], 5, 4), 3.4, 1, 5);
        clump(f, 'fir', [0x4c5c44, 0x566650, 0x44523e][i % 3], c, ring ? 23 : 20, { crown, size, cards: far ? 5 : 11, flat: 0.36, leaf: far ? 1.9 : 1.45, core: !far, low: -0.4, dark: 0.5 });
    });
    return f.finish();
}

// Canyon juniper: a twisted, half-stripped trunk under dense, dusty, dark sprays
function juniper(seed, { far = false, left = 1 } = {}) {
    const f = new Form(seed), bark = 0x9c7a5e, crown = [0, 54, 0], size = [40, 40], turn = f.random() * 6, lean = seed % 2 ? 7 : -6;
    limb(f, bark, [[0, -5, 0], [lean * 0.7, 10, 3], [lean * -0.3, 24, -2], [lean * 0.6, 44, 1]], 8.2, 4.4, far ? 5 : 9);
    axeCut(f, left, 0.8, 0.6, 7.6, 8);
    if (!far) for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; limb(f, bark, [[cos(a) * 3, 8, sin(a) * 3], [cos(a) * 9, 2, sin(a) * 9], [cos(a) * 17, -4, sin(a) * 17]], 3.8, 1, 5); }
    // One branch the sun has bleached bare
    limb(f, 0xbfae98, [[lean * 0.2, 22, 0], [-lean * 2.4, 38, 8], [-lean * 3, 52, 15], [-lean * 4.4, 66, 17]], 3, 0.6, 5);
    const tints = [0x8b8474, 0x979080, 0x7d7868], places = [[0, 78, 0, 17], ...Array.from({ length: 5 }, (_, i) => { const a = turn + i * TAU / 5 + f.random() * 0.5; return [cos(a) * 23, 42 + f.random() * 13, sin(a) * 23, 17 + f.random() * 4]; }), ...Array.from({ length: 4 }, (_, i) => { const a = turn + 0.6 + i * TAU / 4 + f.random() * 0.4; return [cos(a) * 14, 62 + f.random() * 8, sin(a) * 14, 16 + f.random() * 3]; })];
    places.forEach(([x, y, z, r], i) => f.keep(i >= Math.round(places.length * (1 - left) * 0.9), () => { if (!far) limb(f, bark, bent([lean * 0.4, 28 + i % 3 * 5, 0], [x * 0.85, y - 4, z * 0.85], 3, 3), 2.8, 0.9, 5); clump(f, 'olive', tints[i % 3], [x, y, z], r, { crown, size, cards: far ? 6 : 17, leaf: far ? 1.8 : 1.35, flat: 0.86, low: -0.65, dark: 0.5, core: !far }); }));
    return f.finish();
}

// Joshua tree: shaggy forked arms, each ending in a ball of stiff green daggers
function joshua(seed, { far = false, left = 1 } = {}) {
    const f = new Form(seed), bark = 0x8f7a60, tips = [], crown = [0, 78, 0];
    const arm = (a, way, length, r, depth) => {
        const mid = add(a, way, length * 0.5), end = add(mid, unit(add(way, [0, 1, 0], 0.5)), length * 0.5); limb(f, bark, [a, mid, end], r, r * 0.82, far ? 5 : 8);
        if (!far) for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5, p = a.map((v, c) => mix(v, end[c], t)), b = i * 2.4; card(f, 'straw', 0x9a8562, [p[0] + cos(b) * r * 0.7, p[1] + 3, p[2] + sin(b) * r * 0.7], unit([cos(b) * 0.5, -1, sin(b) * 0.5]), [cos(b), 0.3, sin(b)], r * 2.6, r * 2.5, { light: () => [cos(b), 0.5, sin(b)], shade: v => mix(0.9, 0.6, v) }); }
        if (!depth) { tips.push([end, unit(sub(end, mid))]); return; }
        const turn = f.random() * 6; for (let i = 0; i < 2 + (depth > 1 ? 1 : 0); i++) { const b = turn + i * TAU / (depth > 1 ? 3 : 2) + f.random() * 0.4; arm(end, unit([cos(b) * 0.8, 0.75 + f.random() * 0.4, sin(b) * 0.8]), length * (0.56 + f.random() * 0.2), r * 0.8, depth - 1); }
    };
    arm([0, -5, 0], [0.08, 1, 0.04], 46, 7.4, 2);
    axeCut(f, left, 0.3, 0.2, 7.2, 8);
    tips.forEach(([p, way], i) => f.keep((i * 4 % tips.length + 0.5) / tips.length < left, () => {
        const n = far ? 7 : 24; for (let k = 0; k < n; k++) { const e = 1 - 1.5 * (k + 0.5) / n, s = sqrt(max(0, 1 - e * e)), b = k * 2.39996 + i, d = unit(add([cos(b) * s, e, sin(b) * s], way, 0.5)), across = unit(cross(d, [0.3, 1, 0.2])); card(f, 'reed', [0x7d9468, 0x8ba072, 0x6f865c][k % 3], p, d, unit(cross(across, d)), far ? 15 : 9, 21 * (0.85 + f.random() * 0.3), { light: q => [(q[0] - p[0]) / 20, (q[1] - p[1]) / 20 + 0.4, (q[2] - p[2]) / 20], shade: v => mix(0.5, 1.14, v) }); }
        if (i % 3 === 0) f.use(0xe9e3cc, 'plain').cone(p[0] + way[0] * 10, p[1] + 8, p[2] + way[2] * 10, 3.6, 13, { seg: 7 });
    }));
    return f.finish();
}

function deadTree(seed, bark = 0x8c8478, { far = false, left = 1 } = {}) {
    const f = new Form(seed), least = (far ? 2 : 4) * (1 - left) * 1.2, grow = (a, length, r, way, depth) => {
        const n = 3, pts = [a]; let d = way; for (let i = 0; i < n; i++) { d = unit(add(d, [f.random() - 0.5, f.random() * 0.3 - 0.06, f.random() - 0.5], 0.42)); pts.push(add(pts[i], d, length / n)); }
        f.keep(depth >= Math.round(least), () => limb(f, bark, pts, r, r * 0.55, depth > 2 ? 8 : depth > 1 ? 6 : 4)); if (!depth) return;
        for (let i = 0; i < (depth > 2 ? 3 : 2); i++) { const at = pts[n - (i % 2)], side = unit(cross(d, [f.random() - 0.5, f.random() - 0.5, f.random() - 0.5])); grow(at, length * (0.58 + f.random() * 0.24), r * 0.52, unit(add(d, side, 0.75 + f.random() * 0.4)), depth - 1); }
    };
    axeCut(f, left, 0.3, 0, 6.8, 8);
    grow([0, -5, 0], 52, 7, [0.1, 1, 0.05], far ? 2 : 4); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.5; limb(f, bark, [[cos(a) * 2.6, 9, sin(a) * 2.6], [cos(a) * 8, 2, sin(a) * 8], [cos(a) * 15, -4, sin(a) * 15]], 3.6, 1, 5); }
    return f.finish();
}

function bush(seed, picture, tints, { berries = null, flowers = null, size = 1, far = false, left = 1 } = {}) {
    const f = new Form(seed), crown = [0, 9 * size, 0], reach = [26 * size, 20 * size];
    for (let i = 0; i < 7; i++) f.keep(i < Math.ceil(7 * (0.2 + left * 0.8)), () => { const a = i * 2.4, r = i ? 14 * size : 0, s = (i ? 11 : 15) * size * (0.85 + f.random() * 0.3), c = [cos(a) * r, s * 0.66, sin(a) * r]; clump(f, picture, tints[i % tints.length], c, s, { crown, size: reach, cards: far ? 4 : 8, leaf: far ? 2 : 1.6, low: -0.12, core: !far, dark: 0.5 });
        if (berries || flowers) { f.use(berries || flowers, 'plain', { jitter: 0.18 }); for (let k = 0; k < 6; k++) { const b = k * 2.4 + i, e = 0.15 + f.random() * 0.75, q = sqrt(1 - e * e); f.keep(k < Math.round(6 * left), () => f.ball(c[0] + cos(b) * q * s * 1.12, c[1] + e * s * 0.98, c[2] + sin(b) * q * s * 1.12, (berries ? 1.7 : 1.5) * size, far ? { seg: 3, rings: 2 } : { seg: 5, rings: 3 })); } } });
    return f.finish();
}

// ------------------------------------------------------------- rock and ore

// A broken boulder: a sphere cut by random planes, weathered, mossy or dusty on top.
const spheres = {};
export function crag(f, x, y, z, r, hex, { sy = 0.85, cuts = 11, rough = 0.06, detail = 2, surface = 'rock', top = null, glow = 0, seed = f.random() * 99, sink = 0 } = {}) {
    const ball = spheres[detail] ||= (detail < 0 ? new THREE.OctahedronGeometry(1, 0).toNonIndexed() : new THREE.IcosahedronGeometry(1, detail)).attributes.position, planes = Array.from({ length: cuts }, (_, i) => { const e = 1 - 2 * (i + 0.5) / cuts, s = sqrt(1 - e * e), a = i * 2.39996 + seed; return [...unit([cos(a) * s + (hash(i, seed) - 0.5) * 0.5, e + (hash(i, seed, 2) - 0.5) * 0.5, sin(a) * s + (hash(i, seed, 3) - 0.5) * 0.5]), 0.68 + hash(i, seed, 1) * 0.3]; });
    const spin = seed * 7, shape = k => { const d = [ball.getX(k), ball.getY(k), ball.getZ(k)]; let l = 1.12; for (const [a, b, c, at] of planes) { const q = d[0] * a + d[1] * b + d[2] * c; if (q > 0.05) l = min(l, at / q); } l *= 1 + (cloud(d[0] * 2.4 + seed, d[1] * 2.4, d[2] * 2.4) - 0.5) * rough * 4; const c = cos(spin), s = sin(spin); return [x + (d[0] * c - d[2] * s) * l * r, y + max(-0.7, d[1]) * l * r * sy - sink, z + (d[0] * s + d[2] * c) * l * r]; };
    const base = tone.set(hex).toArray(), cap = top ? new THREE.Color(top).toArray() : null;
    for (let k = 0; k < ball.count; k += 3) { const p = [shape(k), shape(k + 1), shape(k + 2)], n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))), m = (p[0][1] + p[1][1] + p[2][1]) / 3, soft = 0.82 + cloud(p[0][0] * 0.09, p[0][1] * 0.09, p[0][2] * 0.09) * 0.36, moss = cap ? clamp01((n[1] - 0.62) * 2.6) * clamp01(cloud(p[0][0] * 0.05 + 9, m * 0.05, p[0][2] * 0.05) * 2.4 - 0.7) : 0; f.use(hex, surface, { glow, jitter: 0 }); Object.assign(f.state, Object.fromEntries(['r', 'g', 'b'].map((c, i) => [c, mix(base[i], cap ? cap[i] : 0, moss) * soft]))); f.tri(p[0], p[1], p[2]); }
    return f;
}
// A cluster of metal crystals growing out of the rock
const crystals = (f, x, y, z, r, hex, n = 5) => { for (let i = 0; i < n; i++) { const a = i * 2.4, e = 0.5 + f.random() * 0.6; f.use(hex, 'metal', { glow: 0.07, jitter: 0.14 }).at(x + cos(a) * r * 0.5, y, z + sin(a) * r * 0.5, () => f.cyl(0, -r * 0.3, 0, r * 0.3, r * (0.9 + f.random() * 0.6), { r2: r * 0.26, seg: 6, smooth: false }).cyl(0, r * (0.6 + 0.3), 0, r * 0.27, r * 0.42, { r2: 0, seg: 6, smooth: false }), { ry: a, rx: 0.2 + e * 0.5 }); } };

function boulders(seed, stone, { ore = null, crystal = null, size = 1, cut = false, top = null, left = 1, far = false } = {}) {
    // The heap is carried off from the outside in, and the great block in the middle is worn down.
    const f = new Form(seed), block = 0.34 + left * 0.66; for (let i = 0; i < 9; i++) f.keep(i < Math.round(1 + 8 * left), () => {
        const a = i * 2.2 + f.random() * 0.5, r = i ? (20 + f.random() * 18) * size : 0, s = (i ? 10 + f.random() * 10 : 27) * size * block, x = cos(a) * r * block, z = sin(a) * r * 0.9 * block; crag(f, x, s * 0.42, z, s, stone, { top, detail: (s > 14 ? 2 : 1) - far });
        if (ore) for (let k = 0; k < (i ? 5 : 13); k++) { const b = a + k * 2.4, e = 0.15 + f.random() * 0.75, q = sqrt(1 - e * e); crag(f, x + cos(b) * q * s * 0.82, s * 0.42 + e * s * 0.7, z + sin(b) * q * s * 0.82, s * (0.08 + f.random() * 0.13), ore, { surface: 'metal', detail: far ? -1 : 0, cuts: 9, glow: 0.05 }); }
        if (crystal && i % 2 === 0) crystals(f, x + cos(a) * s * 0.3, s * 0.9, z + sin(a) * s * 0.3, s * 0.36, crystal);
    });
    for (let i = 0; i < 12; i++) { const a = i * 2.4, r = (24 + i * 2.1) * size * (0.4 + left * 0.6); crag(f, cos(a) * r, 1, sin(a) * r, (2 + f.random() * 3) * size, ore && i % 3 === 0 ? ore : stone, { detail: -far, surface: ore && i % 3 === 0 ? 'metal' : 'rock' }); }
    if (cut) for (let i = 0; i < Math.round(7 * left); i++) f.use(stone, 'ashlar').at(-34 + i % 3 * 15, i > 5 ? 20 : i > 2 ? 10 : 0, 36 * block, () => f.box(0, 0, 0, 13, 9.6, 11), { ry: f.random() * 0.3 }); return f.finish();
}

// --------------------------------------------------------------- food on land

function grain(seed, { left = 1 } = {}) {
    // Reaped row by row; a short stubble stays behind.
    const f = new Form(seed), light = () => [0.1, 1, 0.2], reaped = Math.round(8 * (1 - left)); for (let row = 0; row < 8; row++) for (let k = 0; k < 5; k++) { const x = (k - 2) * 20 + (row % 2 - 0.5) * 10 + (f.random() - 0.5) * 4, z = (row - 3.5) * 10 + (f.random() - 0.5) * 3, a = (f.random() - 0.5) * 0.8 + (k % 2 ? 0.5 : -0.4), h = (34 + f.random() * 8) * (row < reaped ? 0.2 : 1); card(f, 'wheat', row % 2 ? 0xbdb298 : 0xaca188, [x, -1, z], unit([(f.random() - 0.5) * 0.2, 1, (f.random() - 0.5) * 0.2]), [sin(a), 0, cos(a)], 28, h, { light, shade: t => mix(0.42, 1.12, t), flutter: 4 }); }
    return f.finish();
}
function mushrooms(seed, { left = 1, far = false } = {}) {
    const f = new Form(seed); for (let i = 0; i < 19; i++) f.keep(i < Math.round(19 * left), () => { const a = i * 2.4, r = 5 + i * 2.4, h = 7 + f.random() * 12, w = 5 + f.random() * 7, x = cos(a) * r, z = sin(a) * r, hex = [0xa83a28, 0xb8713a, 0x8d5a3a][i % 3];
        f.use(0xe9dfc8, 'plain').lathe(x, -1, z, [[w * 0.4, 0], [w * 0.28, h * 0.4], [w * 0.24, h]], { seg: far ? 4 : 7 }).use(0xd9c8a6, 'plain').lathe(x, h - 1.6, z, [[w * 0.2, 0.6], [w * 0.92, 0.2]], { seg: far ? 6 : 10 }).use(hex, 'plain').lathe(x, h - 1.6, z, [[w * 0.92, 0], [w, w * 0.16], [w * 0.8, w * 0.46], [w * 0.42, w * 0.66], [0, w * 0.74]], { seg: far ? 7 : 12 }); if (i % 3 === 0 && !far) { f.use(0xf2e8d4, 'plain'); for (let k = 0; k < 6; k++) { const b = k * 2.4, q = w * (0.3 + k % 3 * 0.2); f.ball(x + cos(b) * q, h - 1.4 + w * 0.72 * sqrt(max(0.1, 1 - (q / w) ** 2)), z + sin(b) * q, w * 0.1, { seg: 4, rings: 2, sy: 0.5 }); } } });
    for (let i = 0; i < 8; i++) { const a = i * 0.8; card(f, 'grass', 0x6f7560, [cos(a) * 24, -1, sin(a) * 20], [0, 1, 0], [cos(a), 0, sin(a)], 15, 12, { light: () => [0, 1, 0], shade: t => mix(0.5, 1, t) }); } return f.finish();
}
function melons(seed, { left = 1, far = false } = {}) {
    const f = new Form(seed); for (let i = 0; i < 12; i++) f.keep(i < Math.round(12 * left), () => { const a = i * 2.4, r = 4 + i * 3.3, x = cos(a) * r, z = sin(a) * r, s = 6 + f.random() * 4, hex = [0xd9822b, 0xc9752a, 0x7d8f36][i % 3], ribs = 9, seg = far ? 9 : 18, rows = far ? 3 : 6;
        f.use(hex, 'plain', { jitter: 0.12 }); const base = { ...f.state }, p = (u, v) => { const e = (v - 0.5) * PI, q = u * TAU, c = 0.88 + abs(cos(u * PI * ribs)) * 0.14; return [x + cos(q) * cos(e) * s * c, s * 0.62 + sin(e) * s * 0.76 * (1 - 0.14 * max(0, abs(v - 0.5) * 2 - 0.8) * 5), z + sin(q) * cos(e) * s * c]; };
        for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) { const u0 = k / seg, u1 = (k + 1) / seg, v0 = j / rows, v1 = (j + 1) / rows, q = [p(u0, v0), p(u0, v1), p(u1, v1), p(u1, v0)], n = q.map(([a1, b1, c1]) => unit([a1 - x, (b1 - s * 0.62) * 1.2, c1 - z])); Object.assign(f.state, { r: base.r * (k % 2 ? 1 : 0.86), g: base.g * (k % 2 ? 1 : 0.86), b: base.b * (k % 2 ? 1 : 0.86) }); f.tri(q[0], q[1], q[2], [n[0], n[1], n[2]]).tri(q[0], q[2], q[3], [n[0], n[2], n[3]]); } f.use(0x5c6a34, 'plain').beam([x, s * 1.3, z], [x + 1.5, s * 1.6, z + 1], 0.9, 0.6, 5);
        for (const t of [0, 2.1]) card(f, 'beech', 0x6d7360, [x + cos(a + t) * s * 0.6, 1, z + sin(a + t) * s * 0.6], unit([cos(a + t), 0.35, sin(a + t)]), [0, 1, 0], 15, 15, { light: () => [0.1, 1, 0.1], droop: 0.2, rows: 2, shade: v => mix(0.6, 1.1, v) }); }); return f.finish();
}

const GREEN = { temperate: [0x777a64, 0x84866a, 0x676c58], coast: [0x6c735c, 0x7a8064, 0x5c654e], alpine: [0x5d6a64, 0x6b7870, 0x505d58], canyon: [0x8a7a5c, 0x968464, 0x786c52], desert: [0x8e8264, 0x9c8e6c, 0x7e745a], moor: [0x5f6656, 0x6c7060, 0x50584a],
    highland: [0x6a7a5c, 0x788668, 0x5e6e52], volcanic: [0x646a52, 0x6e7258, 0x585e4a], ruins: [0x5a7048, 0x667c50, 0x4e6440], autumn: [0x8a7a4c, 0x9a8650, 0x7a6c46], fjord: [0x5c6a56, 0x687660, 0x52604c], farmland: [0x748060, 0x828c66, 0x66724e], mediterranean: [0x7c8260, 0x888c68, 0x6e7654] };
const AUTUMN = [0xa8987e, 0xb8a486, 0x94866e], FIR = { temperate: 0x55605a, canyon: 0x6a7058, alpine: 0x4a5754, coast: 0x56645a, desert: 0x6a7058, moor: 0x444f4a, highland: 0x4c5a52, volcanic: 0x4e5650, ruins: 0x55645a, autumn: 0x4e5a50, fjord: 0x46524e, farmland: 0x55605a, mediterranean: 0x4c5a44 };
// Autumn colours: fire-red maples, golden oaks, birches gone yellow
const RED = [0xb04a2c, 0xc26232, 0x9a3a26], GOLD = [0xc49a3e, 0xb08432, 0xd0aa50], YELLOW = [0xd2b84e, 0xc4a844, 0xdcc460];

// Which plant stands for each resource sprite in each climate.
const PLANTS = {
    temperate: { wood1: 'oak', wood2: 'pine', wood3: 'autumn', wood4: 'oak2', tree1: 'oak2', tree2: 'pine', tree3: 'oak' },
    coast: { wood1: 'palm', wood2: 'oak', wood3: 'palm2', wood4: 'oak2', tree1: 'palm', tree2: 'palm2', tree3: 'oak2' },
    alpine: { wood1: 'snowpine', wood2: 'pine', wood3: 'snowpine2', wood4: 'pine', tree1: 'snowpine', tree2: 'snowpine2', tree3: 'pine' },
    canyon: { wood1: 'juniper', wood2: 'joshua', wood3: 'cottonwood', wood4: 'juniper2', tree1: 'juniper2', tree2: 'joshua', tree3: 'mesquite' },
    desert: { wood1: 'palm', wood2: 'palm2', wood3: 'acacia', wood4: 'palm', tree1: 'acacia2', tree2: 'dead', tree3: 'palm2' },
    moor: { wood1: 'pine', wood2: 'oak', wood3: 'dead', wood4: 'oak2', tree1: 'dead', tree2: 'pine', tree3: 'oak2' },
    highland: { wood1: 'spruce', wood2: 'birch', wood3: 'pine', wood4: 'birch2', tree1: 'spruce', tree2: 'birch', tree3: 'spruce2' },
    volcanic: { wood1: 'charred', wood2: 'pine', wood3: 'charred2', wood4: 'pine', tree1: 'charred2', tree2: 'charred', tree3: 'pine' },
    ruins: { wood1: 'fig', wood2: 'palm', wood3: 'fig2', wood4: 'palm2', tree1: 'fig2', tree2: 'cypress', tree3: 'palm' },
    autumn: { wood1: 'redmaple', wood2: 'goldoak', wood3: 'goldbirch', wood4: 'redmaple2', tree1: 'redmaple', tree2: 'goldoak', tree3: 'pine' },
    fjord: { wood1: 'spruce', wood2: 'spruce2', wood3: 'birch', wood4: 'pine', tree1: 'spruce2', tree2: 'birch', tree3: 'spruce' },
    mediterranean: { wood1: 'olive', wood2: 'stonepine', wood3: 'cypress', wood4: 'olive2', tree1: 'olive', tree2: 'cypress', tree3: 'stonepine' },
    farmland: { wood1: 'oak', wood2: 'poplar', wood3: 'willow', wood4: 'oak2', tree1: 'oak2', tree2: 'poplar', tree3: 'willow' }
};

const STONE = { temperate: 0xa39f94, coast: 0xada594, alpine: 0x989fa8, canyon: 0xb06e4a, desert: 0xbf966a, moor: 0x8c9092, highland: 0x9a9890, volcanic: 0x4a4644, ruins: 0xb4a888, autumn: 0x9c968a, fjord: 0x8a9098, farmland: 0xa8a090, mediterranean: 0xd2cab4 };
const MOSS = { temperate: 0x6b7a3c, coast: 0x6b8040, alpine: 0xe6edf4, canyon: 0xd08a5c, desert: 0xdcb888, moor: 0x56663a, highland: 0x6a7a40, volcanic: 0x6c6a66, ruins: 0x4e6a30, autumn: 0x9a6a34, fjord: 0x5a6a3c, farmland: 0x6b7a3c, mediterranean: 0x8c8a5c };

export function plantFor(sprite, climate) {
    if (PLANTS[climate][sprite]) return PLANTS[climate][sprite];
    return sprite.startsWith('bush') ? 'bush' + (Number(sprite.slice(4)) % 2) : sprite;
}

// `far` asks for the light version that stands in when the whole map is in view.
// A slim column of dark sprays, as in old gardens
function cypress(seed, { far = false } = {}) {
    const f = new Form(seed), H = 100; limb(f, 0x6b5442, [[0, -4, 0], [0, 14, 0], [0, 40, 0]], 3.6, 2, 6);
    for (let i = 0; i < (far ? 5 : 9); i++) { const t = i / (far ? 4 : 8), r = 15 * sin(PI * mix(0.2, 0.97, t) ** 0.8) + 1.5; clump(f, 'olive', [0x55684a, 0x4c6044, 0x5e7050][i % 3], [0, mix(12, 91, t), 0], r, { crown: [0, 48, 0], size: [15, 50], cards: far ? 5 : 14, leaf: far ? 1.8 : 1.5, flat: 1.25, low: -0.7, dark: 0.62, core: !far }); }
    return f.finish();
}

// Ivy on a wall that faces +z: thick at the foot, feeling its way up in a few long arms
function ivy(seed) {
    const f = new Form(seed); for (let i = 0; i < 64; i++) { const arm = i % 4, t = (i >> 2) / 15, x = (arm - 1.5) * 15 + sin(t * 5 + arm * 2) * 8 * t + (f.random() - 0.5) * 20 * (1 - t * 0.7), y = 2 + t * (46 + arm % 3 * 17), a = f.random() * TAU, s = mix(19, 10, t);
        card(f, i % 3 ? 'beech' : 'maple', [0x35543f, 0x2c4a3a, 0x40583c, 0x5c3436][i % 9 === 4 ? 3 : i % 3], [x, y, 1.2 + f.random() * 2.4], unit([cos(a) * 0.7, -0.55, 0.28]), [0, 0.35, 1], s, s * 0.95, { light: p => [(p[0] - x) / 14, 0.5, 1], shade: v => mix(0.55, 1.1, v) * mix(0.72, 1.05, t), bend: 0.1 }); }
    return f.finish();
}

// Blossom: clouds of small flowers on crooked dark branches
function cherry(seed, { far = false } = {}) {
    const f = new Form(seed), bark = 0x5a463c, crown = [0, 66, 0], size = [44, 30], turn = f.random() * 6; limb(f, bark, [[0, -5, 0], [5, 14, 2], [1, 28, 4], [6, 42, 1]], 5.6, 3.6, far ? 5 : 8);
    for (let i = 0; i < 9; i++) { const ring = i < 6, a = turn + i * (ring ? TAU / 6 : 2.1), r = ring ? 27 + f.random() * 9 : 9, y = ring ? 56 + f.random() * 13 : 76 + f.random() * 8, c = [cos(a) * r + 3, y, sin(a) * r]; if (!far) limb(f, bark, bent([4, 32 + i % 3 * 4, 2], [c[0] * 0.9, c[1] - 3, c[2] * 0.9], 4, 4), 2.3, 0.7, 5);
        clump(f, 'flower', [0xf0a2ba, 0xf7bccb, 0xe88fab][i % 3], c, 17 + f.random() * 4, { crown, size, cards: far ? 7 : 26, leaf: far ? 1.7 : 1.02, flat: 0.72, dark: 0.72, bright: 1.18, low: -0.6, core: false }); clump(f, 'beech', 0x8a5a55, c, 12, { crown, size, cards: far ? 2 : 5, leaf: 1.1, core: false, low: -0.4 }); }
    return f.finish();
}

// A tile of a field (js/render/farms.mjs), two rows of 40: shoots, green growth, then the ripe crop.
export function farmCrop(kind, stage, far = false) {
    const f = new Form(kind.length * 7 + stage + 3), light = () => [0.1, 1, 0.2], n = far ? 4 : 7, up = () => unit([(f.random() - 0.5) * 0.24, 1, (f.random() - 0.5) * 0.24]);
    const sheet = (picture, hex, x, z, w, h, low = 0.45) => { const a = f.random() * TAU; card(f, picture, hex, [x, -1, z], up(), [sin(a) * 0.6, 0, cos(a) + 0.7], w, h, { light, shade: t => mix(low, 1.12, t) }); };
    const { deep } = { deep: { wheat: 0x858c70, rice: 0x8a9478, melon: 0x747c62, mushroom: 0x77757c, cabbage: 0x7f8a74 }[kind] };
    for (const row of [-7.5, 7.5]) for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 40 / n + (f.random() - 0.5) * 3, z = row + (f.random() - 0.5) * 3, wide = far ? 1.6 : 1;
        if (kind === 'mushroom' && stage) {
            const s = (stage === 2 ? 1 : 0.7) * wide, h = (7 + f.random() * 7) * s, w = (4.4 + f.random() * 3) * s, seg = far ? 5 : 9;
            f.use(0xe4dcd0, 'plain').lathe(x, 1, z, [[w * 0.36, 0], [w * 0.24, h]], { seg: far ? 4 : 6 }).use(stage === 2 ? [0x6a5f84, 0x7d7196, 0x584e72][i % 3] : 0x847d8c, 'plain', { glow: stage === 2 ? 0.08 : 0 }).lathe(x, h, z, [[w, 0], [w * 0.86, w * 0.42], [w * 0.4, w * 0.74], [0, w * 0.82]], { seg });
        } else if (stage === 0) sheet('grass', deep, x, z, 9 * wide, 11);
        else if (kind === 'wheat' || kind === 'rice') {
            const ripe = kind === 'wheat' ? [0xbdb298, 0xaca188] : [0xa9ab86, 0x999e7a], h = (kind === 'wheat' ? 33 : 26) + f.random() * 6;
            for (let k = 0; k < (far ? 1 : 2); k++) sheet(stage === 2 ? 'wheat' : 'grass', stage === 2 ? ripe[(i + k) % 2] : deep, x + k * 2.4, z + (k - 0.5) * 5, (stage === 2 ? 19 : 14) * wide, h);
        } else if (i % 2 === 0 || far) {
            const s = (stage === 2 ? 1 : 0.8) * wide;
            for (let k = 0; k < (far ? 3 : 6); k++) { const a = k * TAU / (far ? 3 : 6) + i, out = kind === 'cabbage' ? 0.75 : 1.5; card(f, 'beech', kind === 'cabbage' ? [0x7c8a72, 0x8f9a86][k % 2] : deep, [x + cos(a) * 1.5, 1.5, z + sin(a) * 1.5], unit([cos(a) * out, 1, sin(a) * out]), [-cos(a), 0.8, -sin(a)], 12 * s, 13 * s, { light: () => [cos(a) * 0.4, 1, sin(a) * 0.4], shade: t => mix(0.55, 1.14, t) }); }
            if (stage === 2) f.use(kind === 'cabbage' ? 0xa6b592 : [0xb07c3c, 0x7f8848, 0xb88f48][i % 3], 'plain', { jitter: 0.1 }).ball(x + (kind === 'melon' ? 4 : 0), kind === 'cabbage' ? 6 : 4.6, z, (kind === 'cabbage' ? 5 : 5.6) * s ** 0.4, { sy: 0.82, seg: far ? 6 : 10 });
        }
    }
    return f.finish();
}

// One plant of a garden bed, leafy or in flower, in the given colour
function crop(hex) {
    const f = new Form(hex % 9973 + 3), c = tone.set(hex), green = c.g > c.r * 0.96 && c.g > c.b, crown = [0, 3, 0], size = [7, 7];
    clump(f, 'beech', green ? tone.set(hex).lerp(new THREE.Color(0x4a4a40), 0.62).getHex() : 0x525a44, [0, 2.2, 0], 4.6, { crown, size, cards: 9, leaf: 1.5, low: 0.05, core: false, dark: 0.7 });
    if (!green) { const bright = new THREE.Color(hex).lerp(new THREE.Color(0xffffff), 0.25).getHex(); for (let i = 0; i < 3; i++) { const a = i * 2.1; card(f, 'flower', bright, [cos(a) * 1.6, 0.5, sin(a) * 1.6], [cos(a) * 0.3, 1, sin(a) * 0.3], [cos(a + 1.5), 0.2, sin(a + 1.5)], 9, 9.5, { light: () => [0, 1, 0.2] }); } }
    return f.finish();
}

export function natureModel(name, climate, far = false, stage = 0) {
    if (name.startsWith('crop-')) return crop(parseInt(name.slice(5), 16));
    const green = GREEN[climate], stone = STONE[climate], top = MOSS[climate];
    const left = LEFT[stage];
    const make = {
        oak: () => broadleaf(7, 'oak', green, { far, left }), oak2: () => broadleaf(23, 'beech', [green[1], green[0], green[2]], { spread: 1.14, far, left, bark: 0x8f8578 }),
        autumn: () => broadleaf(41, 'maple', AUTUMN, { far, left, bark: 0x75614e }), pine: () => conifer(5, 'fir', FIR[climate], { far, left }),
        snowpine: () => conifer(9, 'snowfir', 0xc2ccd4, { far, left }), snowpine2: () => conifer(17, 'snowfir', 0xb4c0ca, { far, left, height: 128, slim: 1.1 }),
        palm: () => palm(3, { far, left }), palm2: () => palm(19, { far, left }), acacia: () => acacia(5, { far, left }), acacia2: () => acacia(29, { far, left }), juniper: () => juniper(5, { far, left }), juniper2: () => juniper(23, { far, left }), joshua: () => joshua(9, { far, left }), mesquite: () => acacia(13, { far, left }),
        birch: () => broadleaf(43, 'beech', climate === 'highland' ? [0x7c8a52, 0x8a9658, 0x6e7c4c] : [0x6e7c58, 0x7a865e, 0x627050], { height: 118, spread: 0.72, tall: 1.25, far, left, bark: 0xe2ddd2 }),
        birch2: () => broadleaf(57, 'beech', [0x8a9658, 0x7c8a52, 0x96a060], { height: 104, spread: 0.66, tall: 1.3, far, left, bark: 0xd8d2c6 }),
        goldbirch: () => broadleaf(43, 'beech', YELLOW, { height: 118, spread: 0.72, tall: 1.25, far, left, bark: 0xe2ddd2 }),
        spruce: () => conifer(13, 'fir', FIR[climate], { height: 166, slim: 0.82, far, left, bark: 0x5a4636 }), spruce2: () => conifer(27, 'fir', FIR[climate], { height: 142, slim: 0.9, far, left, bark: 0x5a4636 }),
        redmaple: () => broadleaf(47, 'maple', RED, { far, left, spread: 1.08, bark: 0x5e4a3e }), redmaple2: () => broadleaf(71, 'maple', [RED[1], GOLD[0], RED[0]], { height: 112, far, left, bark: 0x5e4a3e }),
        goldoak: () => broadleaf(53, 'oak', GOLD, { spread: 1.16, far, left, bark: 0x7a6650 }),
        charred: () => deadTree(19, 0x2e2a28, { far, left }), charred2: () => deadTree(37, 0x3a3430, { far, left }),
        fig: () => broadleaf(61, 'beech', [0x4e6a3c, 0x587444, 0x445e36], { height: 116, spread: 1.4, far, left, bark: 0x8a8478 }), fig2: () => broadleaf(79, 'olive', [0x55703e, 0x4a6436, 0x5e7a46], { height: 104, spread: 1.3, far, left, bark: 0x928a7c }),
        olive: () => olive(29, { far, left }), olive2: () => olive(47, { far, left, lean: -1 }), stonepine: () => stonePine(13, { far, left }),
        poplar: () => broadleaf(67, 'beech', [0x6e7c50, 0x7a8658, 0x64724a], { height: 158, spread: 0.46, tall: 0.62, far, left, bark: 0x8a8070 }),
        willow: () => broadleaf(83, 'willow', [0x7a8a5a, 0x869464, 0x6e7e52], { height: 110, spread: 1.34, far, left, bark: 0x6e604e }),
        cottonwood: () => broadleaf(31, 'beech', [0x9a8c4c, 0xa8954a, 0x8a8450], { spread: 1.05, far, left, bark: 0x9a8a74 }), dead: () => deadTree(11, undefined, { far, left }), cypress: () => cypress(3, { far }), cherry: () => cherry(11, { far }),
        ivy: () => ivy(7), tuft: () => coverModel('tuft', climate), fern: () => coverModel('fern', climate),
        bush0: () => bush(5, 'beech', green, { far, left }), bush1: () => bush(9, 'olive', [green[1], green[2]], { far, flowers: climate === 'moor' ? 0x9a6bb0 : climate === 'desert' ? 0xd8a13e : 0xe9d9a0 }),
        food1: () => bush(13, 'olive', green, { berries: 0xb3263a, size: 1.25, far, left }), food2: () => melons(7, { left, far }), food3: () => broadleaf(61, 'beech', green, { height: 92, spread: 1.15, fruit: 0xc23a2a, far, left }),
        food4: () => grain(5, { left }), food5: () => mushrooms(7, { left, far }),
        stone1: () => boulders(5, stone, { left, far, size: 1.2, top }), stone2: () => boulders(9, stone, { left, far, size: 1.3, cut: true, top }),
        gold1: () => boulders(13, 0x857c6a, { left, far, ore: 0xf2b02e, size: 1.1 }), gold2: () => boulders(21, 0x7a7262, { left, far, crystal: 0xf4bc3a, ore: 0xe0a526, size: 1.25 })
    }[name];
    return make ? make() : boulders(3, stone, { top });
}

// A plant whose shadow is cast by its light version: from the sun nobody can tell, and the
// shadow map then costs a fraction of the leaves. Both lie in one geometry, one after the other.
export function castingLightly(near, far) {
    const made = new THREE.BufferGeometry(), count = near.attributes.position.count, more = far.attributes.position.count;
    for (const name in near.attributes) {
        const { array, itemSize, normalized } = near.attributes[name], both = new array.constructor(array.length + more * itemSize);
        both.set(array); both.set(far.attributes[name].array, array.length);
        made.setAttribute(name, new THREE.BufferAttribute(both, itemSize, normalized));
    }
    made.boundingBox = near.boundingBox; made.boundingSphere = near.boundingSphere;
    made.setDrawRange(0, count); made.userData.shadow = [count, more];
    return made;
}

// Have a mesh cast its shadow with the part of its geometry made for that.
export function shadeLightly(mesh) {
    const { drawRange, userData: { shadow } } = mesh.geometry;
    if (!shadow) return mesh;
    const { start, count } = drawRange;
    mesh.onBeforeShadow = (renderer, object, camera, light, geometry) => geometry.setDrawRange(...shadow);
    mesh.onAfterShadow = (renderer, object, camera, light, geometry) => geometry.setDrawRange(start, count);
    return mesh;
}

export const plantHeight = { olive: 84, olive2: 84, stonepine: 132, birch: 118, birch2: 104, goldbirch: 118, spruce: 166, spruce2: 142, redmaple: 124, redmaple2: 112, goldoak: 124, charred: 130, charred2: 130, fig: 116, fig2: 104, poplar: 158, willow: 110, cypress: 100, oak: 124, oak2: 124, autumn: 124, pine: 150, snowpine: 150, snowpine2: 130, palm: 138, palm2: 138, acacia: 100, acacia2: 100, mesquite: 100, juniper: 96, juniper2: 96, joshua: 118, cottonwood: 124,
    dead: 130, food3: 98, bush0: 30, bush1: 30 };

// How tall each tree stands on the field, by its kind: firs and poplars over oaks, oaks over olives.
// For scale: someone on foot is 47 tall, a house about 150, a watchtower 200 to 260.
export const grownHeight = { olive: 104, olive2: 98, stonepine: 172, birch: 166, birch2: 148, goldbirch: 162, spruce: 214, spruce2: 188, redmaple: 154, redmaple2: 142, goldoak: 162, charred: 158, charred2: 146, fig: 144, fig2: 128, poplar: 204, willow: 144, cypress: 166,
    oak: 160, oak2: 152, autumn: 152, pine: 194, snowpine: 194, snowpine2: 168, palm: 166, palm2: 152, acacia: 122, acacia2: 114, mesquite: 98, juniper: 94, juniper2: 88, joshua: 116, cottonwood: 162, dead: 132, food3: 112 };

// ------------------------------------------------------------- ground cover

// A ribbed cactus stem along a line, pale spines on every rib. It never sways.
function stem(f, points, r, hex, { ribs = 9, rise = 0.17, dome = true } = {}) {
    const seg = ribs * 2, centre = points.map(p => [...p]); if (dome) { const d = unit(sub(centre.at(-1), centre.at(-2))); centre.push(add(points.at(-1), d, r * 0.55), add(points.at(-1), d, r * 0.86)); } const n = centre.length, width = i => !dome || i < n - 2 ? r * (i === 0 ? 0.9 : 1) : i === n - 2 ? r * 0.74 : r * 0.12;
    let side = [1, 0, 0]; const rings = centre.map((c, i) => { const t = unit(sub(centre[min(n - 1, i + 1)], centre[max(0, i - 1)])); side = unit(sub(side, t.map(v => v * dot(side, t)))); const up = cross(t, side); return Array.from({ length: seg + 1 }, (_, k) => { const a = k / seg * TAU, q = width(i) * (k % 2 ? 1 - rise : 1 + rise * 0.5), d = add(side.map(v => v * cos(a)), up, sin(a)); return [add(c, d, q), d]; }); });
    f.use(hex, 'plain'); const base = { ...f.state }; for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const [a, na] = rings[i][k], [b, nb] = rings[i][k + 1], [c, nc] = rings[i + 1][k + 1], [d, nd] = rings[i + 1][k], l = k % 2 ? 0.8 : 1.06; Object.assign(f.state, { r: base.r * l, g: base.g * l, b: base.b * l }); f.tri(a, c, b, [na, nc, nb]).tri(a, d, c, [na, nd, nc]); }
    f.use(0xe9dfb8, 'plain'); for (let i = 0; i < n - 2; i++) for (let k = 0; k < seg; k += 2) { const [p, d] = rings[i][k], [q] = rings[i + 1][k]; for (const t of [0.3, 0.75]) { const s = p.map((v, c) => mix(v, q[c], t)), o = cross(d, [0, 1, 0]); f.tri(add(s, o, 0.22), add(s, d, r * 0.34), add(s, o, -0.22)).tri(add(s, o, -0.22), add(s, d, r * 0.34), add(s, o, 0.22)); } }
    return f;
}

export function coverModel(name, climate) {
    const f = new Form(name.length * 7 + 3), dry = climate === 'desert' || climate === 'canyon', up = () => [0.05, 1, 0.1];
    const tufts = (picture, hex, n, w, h, { dark = 0.62, bright = 1.06, high = null } = {}) => { for (let i = 0; i < n; i++) { const a = i / n * PI + 0.3, at = [cos(i * 2.4) * w * 0.14, -1, sin(i * 2.4) * w * 0.14]; card(f, picture, hex, at, unit([cos(i * 2.4) * 0.16, 1, sin(i * 2.4) * 0.16]), [sin(a), 0, cos(a)], w * (0.9 + f.random() * 0.2), h * (0.85 + f.random() * 0.3), { light: up, shade: t => mix(dark, bright, t) }); if (high) { tone.set(high); const m = f.color.length; for (let k = m - 18; k < m; k += 3) if (f.uv[(k / 3) * 2 + 1] > 0.5) { f.color[k] = tone.r; f.color[k + 1] = tone.g; f.color[k + 2] = tone.b; } } } };
    const tint = { temperate: 0x6f6f50, coast: 0x68704c, alpine: 0x8f8a78, canyon: 0xa8916a, desert: 0xb8a27a, moor: 0x5c5c44, highland: 0x6c7050, volcanic: 0x6a6a52, ruins: 0x5e6c44, autumn: 0x8a7a4a, fjord: 0x646a4e, farmland: 0x70744e, mediterranean: 0x8e8a5a }[climate] || 0x6f6f50,
        petals = { temperate: 0xf2ead0, coast: 0xf0a08a, alpine: 0xb9c4ea, canyon: 0xe8a05a, desert: 0xeabf5a, moor: 0xb58ac8, highland: 0xe8dcf0, volcanic: 0xd8c86a, ruins: 0xe07a8a, autumn: 0xe8b04a, fjord: 0xb8c4ea, farmland: 0xe8402e, mediterranean: 0xb87ad0 }[climate] || 0xf2ead0;
    if (FIXTURES[name]) { FIXTURES[name](f, climate); return f.finish(); }
    if (name === 'tuft') { tufts(dry || climate === 'alpine' ? 'straw' : 'grass', tint, 3, 20, 15); return f.finish(); }
    if (name === 'straw') { tufts('straw', { temperate: 0x7c7c66, coast: 0x86846a, alpine: 0x8e8a70, moor: 0x776a4c, autumn: 0x9a7a4a, farmland: 0x8e866a, mediterranean: 0xb09e6a }[climate] || tint, 3, 22, 21); return f.finish(); }
    if (name === 'reed') { tufts('reed', { alpine: 0x8b8f7c }[climate] || 0x86886a, 3, 26, 40); return f.finish(); }
    if (name === 'flower') { tufts('flower', tint, 3, 14, 14, { high: petals }); return f.finish(); }
    if (name === 'fern') { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; card(f, 'palm', 0x68705a, [0, 0, 0], unit([cos(a), 0.95, sin(a)]), [-cos(a), 1, -sin(a)], 7, 19, { rows: 3, droop: 0.5, light: up, shade: t => mix(0.5, 1.05, t) }); } return f.finish(); }
    if (name === 'pebble') for (let i = 0; i < 5; i++) crag(f, cos(i * 2.4) * i * 3.6, 0.6, sin(i * 2.4) * i * 3.6, 1.8 + f.random() * 2.8, STONE[climate], { detail: -1, cuts: 8, sy: 0.6 });
    if (name === 'rock') for (let i = 0; i < 4; i++) crag(f, cos(i * 2.2) * i * 12, 4, sin(i * 2.2) * i * 12, 19 - i * 4.4, STONE[climate], { top: MOSS[climate], detail: i < 2 ? 2 : 1, sy: 0.75 });
    if (name === 'cactus') { const g = 0x64824c; stem(f, [[0, -3, 0], [0, 18, 0], [0.4, 38, 0], [0, 54, 0]], 6, g); for (const [s, y, h, a] of [[1, 20, 24, 0.3], [-1, 28, 17, 0.1], [1, 33, 9, 2]]) { const c = cos(a) * s, d = sin(a) * s; stem(f, [[c * 4, y, d * 4], [c * 11, y + 1.5, d * 11], [c * 14, y + 6, d * 14], [c * 14.4, y + h, d * 14.4]], 3.9, g, { ribs: 7 }); } f.use(0xe8d9a8, 'plain'); for (let i = 0; i < 4; i++) f.cone(cos(i * 1.7) * 2.4, 58, sin(i * 1.7) * 2.4, 1.6, 3, { seg: 6 }); }
    if (name === 'barrel') { for (const [x, z, r] of [[0, 0, 8], [12, 5, 5.6], [-7, 11, 4.4]]) { stem(f, [[x, -2, z], [x, r * 0.5, z], [x, r * 1.1, z]], r, 0x6d8a4e, { ribs: 11, rise: 0.2 }); f.use(0xd9563a, 'plain'); for (let i = 0; i < 5; i++) f.cone(x + cos(i * 1.26) * r * 0.36, r * 1.72, z + sin(i * 1.26) * r * 0.36, r * 0.16, r * 0.34, { seg: 5 }); } }
    if (name === 'pear') { const pad = (x, y, z, ry, rz, s, depth) => f.at(x, y, z, () => { f.use(0x7a9455, 'plain', { jitter: 0.12 }).ball(0, 7 * s, 0, 6 * s, { sy: 1.28, sz: 0.3, seg: 10, rings: 7 }); f.use(0xe9dfb8, 'plain'); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 1.4 + i * 0.6; f.cone(cos(a) * r * s, (7 + sin(a) * r * 1.2) * s, 1.4 * s, 0.35 * s, 2 * s, { seg: 3 }); } if (depth) for (const m of [-1, 1]) pad(m * 3.4 * s, 12 * s, 0, m * 0.7, -m * 0.55, s * 0.78, depth - 1); else f.use(0xc2385a, 'plain').ball(0, 15.4 * s, 0, 1.5 * s, { seg: 6 }); }, { ry, rz }); pad(0, -1, 0, 0.3, 0, 1, 2); pad(9, -1, 6, 1.9, -0.2, 0.85, 1); }
    return f.finish();
}

// Things that stand in the way on some maps: basalt spires, the stones of a drowned city,
// hedges and walls between fields. Walls run along x. Nothing in them moves.
const FIXTURES = {
    spire(f, climate) {
        for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? 9 + i * 2.2 : 0, h = (i ? 62 - i * 6 : 88) * (0.85 + f.random() * 0.3), w = 6.5 + f.random() * 3;
            f.use([0x3a3634, 0x2f2c2b, 0x45403c][i % 3], 'rock', { jitter: 0.08 }).cyl(cos(a) * r, -4, sin(a) * r, w, h, { r2: w * 0.9, seg: 6, smooth: false });
            f.use(0x5a524c, 'rock').cyl(cos(a) * r, h - 4, sin(a) * r, w * 0.9, 2.4, { r2: w * 0.4, seg: 6, smooth: false }); }
        for (let i = 0; i < 6; i++) crag(f, cos(i * 2.1) * 26, 2, sin(i * 2.1) * 26, 4 + f.random() * 4, 0x3c3836, { detail: 0, cuts: 8 });
    },
    column(f) {
        const stone = 0xd4c8aa;
        f.use(stone, 'ashlar').box(0, -2, 0, 22, 6, 22).box(0, 4, 0, 18, 4, 18);
        f.use(stone, 'sandstone', { jitter: 0.06 }).cyl(0, 8, 0, 7.6, 66, { r2: 6.6, seg: 14 });
        f.use(stone, 'ashlar').cyl(0, 74, 0, 7, 4, { r2: 10.5, seg: 14 }).box(0, 78, 0, 23, 5, 23);
        f.use(0x5a7238, 'leaf', { jitter: 0.2 }); for (let i = 0; i < 5; i++) { const a = i * 1.3; f.ball(cos(a) * 7.2, 12 + i * 5, sin(a) * 7.2, 3.2, { seg: 6, rings: 4, sy: 1.4 }); }
    },
    stump(f) {
        const stone = 0xcfc2a2;
        f.use(stone, 'ashlar').box(0, -2, 0, 22, 6, 22).box(0, 4, 0, 18, 4, 18);
        f.use(stone, 'sandstone').cyl(0, 8, 0, 7.6, 20, { r2: 7.3, seg: 14, cap: false });
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, b = (i + 1) / 14 * TAU, h = 28 + hash(i, 3) * 12; f.tri([cos(a) * 7.3, 28, sin(a) * 7.3], [0, 30, 0], [cos(b) * 7.3, 28, sin(b) * 7.3]).quad([cos(a) * 7.3, 28, sin(a) * 7.3], [cos(b) * 7.3, 28, sin(b) * 7.3], [cos(b) * 7.1, h, sin(b) * 7.1], [cos(a) * 7.1, h, sin(a) * 7.1]); }
        f.use(stone, 'sandstone').at(16, 4, 6, () => f.cyl(0, -6, 0, 7, 26, { seg: 12 }), { rz: PI / 2, ry: 0.6 });
    },
    wallruin(f) {
        const stone = [0xc8b896, 0xbcae8e, 0xd2c4a4];
        for (let row = 0; row < 5; row++) for (let k = 0; k < 4; k++) {
            const h = [44, 38, 26, 30][k] - row * 9; if (h < 8) continue;
            f.use(stone[(row + k) % 3], 'ashlar', { jitter: 0.07 }).box(-17 + k * 11.5 + (row % 2) * 3, row * 8.6 - 2, (hash(row, k) - 0.5) * 1.4, 11.2, 8.4, 13);
        }
        f.use(0x56703a, 'leaf', { jitter: 0.2 }).ball(-12, 34, 4, 6, { seg: 6, rings: 4, sy: 0.6 }).ball(10, 14, -6, 5, { seg: 6, rings: 4, sy: 0.7 });
        for (let i = 0; i < 4; i++) f.use(stone[i % 3], 'ashlar').at(-20 + i * 13, 1.5, 12 + hash(i, 1) * 6, () => f.box(0, 0, 0, 10, 7, 9), { ry: hash(i, 2) * 1.2 });
    },
    // Three tiers of a theatre's stone benches, rising to the back (+z). Some blocks have
    // tumbled out, and grass grows in the joints.
    seats(f) {
        const stone = [0xd0c2a2, 0xc2b494, 0xd8ccae];
        for (let tier = 0; tier < 3; tier++) for (let k = 0; k < 4; k++) {
            if (hash(tier, k) < 0.12) continue;
            f.use(stone[(tier + k) % 3], 'ashlar', { jitter: 0.06 }).box(-24 + k * 16 + (hash(k, tier) - 0.5) * 1.2, -4 + tier * 7, -13 + tier * 13, 15.4, 9 + tier * 7, 13);
        }
        f.use(0x5e7038, 'leaf', { jitter: 0.25 }).ball(-8, 6, -6, 3.4, { seg: 5, rings: 3, sy: 0.4 }).ball(14, 13, 7, 3, { seg: 5, rings: 3, sy: 0.4 });
        for (let i = 0; i < 2; i++) f.use(stone[i], 'ashlar').at(-18 + i * 30, 0, -22 - hash(i, 9) * 6, () => f.box(0, 0, 0, 12, 6, 9), { ry: hash(i, 8) * 1.4 - 0.7 });
    },
    drums(f) {
        const stone = 0xcdc0a0;
        for (let i = 0; i < 4; i++) f.use(stone, 'sandstone', { jitter: 0.05 }).at(-30 + i * 17, 6.6, sin(i * 1.4) * 4, () => f.cyl(0, -7.5, 0, 7.4, 15, { seg: 14 }), { rz: PI / 2, ry: 0.12 * i });
        f.use(stone, 'ashlar').at(40, 0, 8, () => f.cyl(0, 0, 0, 7, 4, { r2: 10.5, seg: 14 }).box(0, 4, 0, 23, 5, 23), { rx: 0.25, ry: 0.4 });
    },
    arch(f) {
        const stone = [0xccbe9e, 0xbfb090];
        for (const x of [-104, 104]) { f.use(stone[0], 'ashlar').box(x, -2, 0, 30, 104, 30).box(x, 102, 0, 36, 7, 34); }
        for (let i = 0; i < 13; i++) { const a = PI * (i + 0.5) / 13, x = -cos(a) * 92, y = 109 + sin(a) * 62;
            f.use(stone[i % 2], 'ashlar').at(x, y, 0, () => f.box(0, -9, 0, 22, 18, 26), { rz: a - PI / 2 }); }
        f.use(stone[1], 'ashlar').box(0, 168, 0, 230, 14, 28, { taper: 0.94 });
        for (let i = 0; i < 6; i++) crag(f, -40 + i * 19, 1, 24 + hash(i, 4) * 10, 4 + hash(i, 5) * 4, stone[i % 2], { detail: 0, cuts: 7 });
    },
    hedge(f) {
        const green = [0x4e6a34, 0x58743a, 0x46602e];
        for (let i = 0; i < 4; i++) clump(f, 'beech', green[i % 3], [-16 + i * 10.7, 13 + hash(i, 7) * 3, 0], 12, { crown: [0, 14, 0], size: [24, 14], cards: 7, leaf: 1.5, flat: 1.1, low: -0.3, dark: 0.5 });
    },
    drywall(f) {
        const stone = [0x9a9486, 0x8c8678, 0xa69e8e];
        f.use(0x7e786c, 'rubble').box(0, -1, 0, 44, 13, 9, { taper: 0.8 });
        for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) crag(f, -20 + k * 8 + (row % 2) * 4 + (hash(row, k) - 0.5) * 2, 2.6 + row * 4.4, (hash(k, row) - 0.5) * 2, 5.4 - row * 0.7, stone[(row + k) % 3], { detail: 0, cuts: 8, sy: 0.7, rough: 0.03 });
        f.use(0x6b7a3c, 'leaf').ball(-6, 16, 0, 3, { seg: 5, rings: 3, sy: 0.5 });
    },
    haystack(f) {
        f.use(0xc4a456, 'thatch', { jitter: 0.08 }).lathe(0, -2, 0, [[17, 0], [17.5, 8], [15, 17], [9, 25], [2.5, 29], [0, 30]], { seg: 14 });
        f.use(0x6e5434, 'logs').cyl(0, 28, 0, 0.9, 7, { seg: 5 });
    },
    windmill(f) {
        // A post-and-tower mill: whitewashed tower, a thatched cap, four sails that stand still.
        f.use(0x7e7466, 'rubble').cyl(0, -4, 0, 33, 10, { r2: 32, seg: 16 });
        f.use(0xe4ddcc, 'plaster', { jitter: 0.04 }).cyl(0, 6, 0, 30, 82, { r2: 22, seg: 16 });
        f.use(0x5a4232, 'planks').box(0, 6, 27.5, 13, 22, 6).box(0, 50, 23, 7, 9, 4);
        f.use(0x8a6e44, 'thatch').lathe(0, 87, 0, [[25, 0], [24, 8], [16, 20], [6, 28], [0, 31]], { seg: 16 });
        f.use(0x5a4430, 'logs').beam([0, 102, 10], [0, 98, 32], 2.6, 2.2, 7);
        // The sails lean back into the wind, so that from above they still read as sails.
        f.at(0, 98, 34, () => { for (let i = 0; i < 4; i++) {
            const a = i * PI / 2 + 0.35, dx = cos(a), dy = sin(a);
            f.use(0x5a4430, 'boards').beam([0, 0, 0], [dx * 84, dy * 84, 0], 1.8, 1.4, 5);
            f.use(0xd8ccb0, 'cloth', { jitter: 0.06 }).at(dx * 50, dy * 50, 1.2, () => f.quad([-33, -11, 0], [33, -11, 0], [33, 11, 0], [-33, 11, 0], true), { rz: a });
            f.use(0x5a4430, 'boards').at(dx * 50, dy * 50, 2.2, () => { for (let k = 0; k < 5; k++) f.box(-28 + k * 14, -11.5, 0, 1.3, 23, 1.4); f.box(0, 10.6, 0, 66, 1.3, 1.4); f.box(0, -11.9, 0, 66, 1.3, 1.4); }, { rz: a });
        } }, { rx: 0.85 });
    }
};

// A leg of game, as it is carried home. The bone points forwards.
export function haunchModel() {
    const f = new Form(5); f.use(0x9c3a2e, 'leather', { jitter: 0.14 }).ball(0, 0, -3, 5, { sy: 0.8, sz: 1.35, seg: 10, rings: 7 }).ball(0, 0.2, 3, 3.1, { sy: 0.9, sz: 1.5, seg: 9, rings: 6 });
    f.use(0xe6c9ae, 'leather').ball(1.4, 1.6, -4.4, 3.4, { sy: 0.7, sz: 1.4, seg: 8, rings: 5 }).use(0xe6dcc2, 'plain').beam([0, 0, 5], [0, 0.4, 11], 1, 0.8, 6).ball(0.8, 0.4, 11.4, 1.2, { seg: 6 }).ball(-0.8, 0.4, 11.4, 1.2, { seg: 6 }).ball(0, 0, -9.4, 1.5, { seg: 6 });
    return f.finish();
}
