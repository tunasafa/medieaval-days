import { slopes } from './ornament.mjs';

// Shapes that belong to one people only: the diamond roofs and stepped gables of the Crown Kingdom,
// the ribbed domes, the brick dome and the slim minarets of the Sun Emirate, the plated shell of the Iron Host,
// the ship-shaped roof of the Warlike Clan.
const { sin, cos, PI, abs, max, min, round, hypot, atan2 } = Math, SIDES = [-1, 1];

// Courses of iron laid one over the other, each smaller than the last. Straight, tight eaves.
export function shell(f, x, y, z, w, h, d, { over = 16, team = 0.3, ridge = false, dark = 0x33373b, gold = 0xd9a440, light = 0x565d62, rows = h > 22 ? 3 : 2 } = {}) {
    const inset = (min(w, d) + over * 0.8) * (rows > 2 ? 0.105 : 0.13), step = h / (rows + 0.25);
    for (let i = 0; i < rows; i++) {
        const W = w + over * 0.8 - i * inset * 2, D = d + over * 0.8 - i * inset * 2, low = y + i * step, slope = inset * 0.72;
        // The lowest course ends in a deep rim, like the lid of a strongbox
        f.use(dark, 'metal').box(x, low - (i ? 3 : 6), z, W + 3, i ? 4.5 : 8, D + 3, { bottom: true });
        f.use(i % 2 ? light : 0x474d52, 'iron', { team: team * (i % 2 ? 0.75 : 1.1) }).box(x, low + 1.5, z, W, step * 1.2, D, { taper: max(0.1, 1 - slope * 2 / W), taperZ: max(0.1, 1 - slope * 2 / D) });
        // Heavy straps down the four hips
        const T = low + step * 1.2 + 2; f.use(dark, 'metal');
        for (const a of SIDES) for (const b of SIDES) f.bar([x + a * W / 2, low + 1, z + b * D / 2], [x + a * (W / 2 - slope), T, z + b * (D / 2 - slope)], 4.2, 3.4);
    }
    if (!ridge) return;
    // A boar's back: a crest of blades along the top
    const long = w >= d, L = max(12, abs(w - d) + min(w, d) * 0.28), n = max(3, round(L / 15) | 1), top = y + h * 0.98;
    f.use(dark, 'metal').box(x, top, z, long ? L : 7, 5, long ? 7 : L);
    for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * L / n, tall = 9 + 7 * (1 - abs(2 * (i + 0.5) / n - 1)); f.at(x + (long ? u : 0), top + 4, z + (long ? 0 : u), () => f.use(i % 2 ? dark : gold, 'metal').slab([[-5, 0], [5, 0], [2, tall * 0.7], [-3, tall]], 0, 3), { ry: long ? 0 : PI / 2 }); }
}

// Walls that follow a curve: `draw` fills one length, with x along the wall and +z away from the centre.
export function around(f, x, z, r, a0, a1, n, draw) {
    const step = (a1 - a0) / n, length = 2 * r * sin(abs(step) / 2);
    for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) * step; f.at(x + cos(a) * r * cos(step / 2), 0, z + sin(a) * r * cos(step / 2), () => draw(length, i), { ry: atan2(cos(a), sin(a)) }); }
}

// A bastion: a convex outline of [x, z] corners, leaning inwards as it rises.
export function bastion(f, outline, y0, y1, lean = 0.9) {
    const n = outline.length, cx = outline.reduce((s, p) => s + p[0], 0) / n, cz = outline.reduce((s, p) => s + p[1], 0) / n;
    const top = outline.map(([x, z]) => [cx + (x - cx) * lean, y1, cz + (z - cz) * lean]), low = outline.map(([x, z]) => [x, y0, z]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.face(low[i], low[j], top[j], top[i]); if (i > 1) f.tri(top[0], top[i - 1], top[i]); }
    return top;
}

// Glazed tiles laid as a net of diamonds over a plain `gable` roof of the same size, as on the
// great roofs of Burgundy and Flanders. `run` is the share of the slope the net covers.
export function diamonds(f, x, y, z, w, h, d, { over = 8, thick = 5, turn = false, light = 0xaaa88c, dark = 0x2b4d50, size = 26, team = 0.66 } = {}) {
    slopes(f, x, y, z, w, h, d, { over, thick, turn }, (W, L) => {
        const n = max(3, round(W / size)), pitch = W / n, m = max(2, round(L * 0.84 / (size * 0.72))), tall = L * 0.84 / m, low = L * 0.08;
        const lozenge = (u, v, k, lift) => f.quad([u - pitch * k, v, lift], [u, v - tall * k, lift], [u + pitch * k, v, lift], [u, v + tall * k, lift]);
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
            const u = -W / 2 + (i + 0.5) * pitch, v = low + (j + 0.5) * tall;
            f.use(light, 'scales', { jitter: 0.08 }); lozenge(u, v, 0.5, 0.5);
            f.use((i + j) % 2 ? 0x7fa8a2 : dark, 'scales', { team: (i + j) % 2 ? team : 0.12, jitter: 0.12 }); lozenge(u, v, 0.41, 0.9);
        }
        f.use(0x3b4a4a, 'metal').box(0, 0, 0, W, 3, 2).box(0, L - 5, 0, W, 5, 2.4);
    });
}

// A gable wall that climbs in steps past the roof behind it, facing +z.
export function stepped(f, x, y, z, w, h, { steps = 6, thick = 9, stone = 0xb7ae9c, cap = 0xd2c9b4, surface = 'masonry' } = {}) {
    f.at(x, y, z, () => {
        const rise = (h + 12) / steps;
        for (let i = 0; i < steps; i++) {
            const wide = w * (1 - i / steps) + 6;
            f.use(stone, surface).box(0, i * rise - 1, 0, wide, rise + 1, thick);
            const next = i + 1 < steps ? w * (1 - (i + 1) / steps) + 6 : 0, ledge = (wide - next) / 2;
            f.use(cap, 'ashlar'); if (next) for (const s of SIDES) f.box(s * (next / 2 + ledge / 2), (i + 1) * rise, 0, ledge + 2, 3.4, thick + 4); else f.box(0, h + 12, 0, wide + 3, 3.4, thick + 4).box(0, h + 15, 0, 6, 10, 6, { taper: 0.5 });
        }
    });
}

// Eight-sided or square roof drawn up to a point in a concave line, with leaded ribs on its edges.
export function steeple(f, x, y, z, r, h, { seg = 8, hex = 0x5fa79d, surface = 'scales', team = 0.42, rib = 0x3b4a4a, bell = 0.62, from = PI / 8 } = {}) {
    const line = [[1, 0], [bell, 0.2], [bell * 0.66, 0.46], [bell * 0.3, 0.76], [0.02, 1]].map(([a, b]) => [a * r, b * h]);
    f.at(x, y, z, () => {
        for (let k = 1; k < line.length; k++) f.use(hex, surface, { team }).cyl(0, line[k - 1][1], 0, line[k - 1][0], line[k][1] - line[k - 1][1], { r2: line[k][0], seg, smooth: false, cap: false, from });
        f.use(rib, 'metal'); for (let i = 0; i < seg; i++) { const a = from + i * 2 * PI / seg; for (let k = 1; k < line.length; k++) f.beam([cos(a) * line[k - 1][0], line[k - 1][1], sin(a) * line[k - 1][0]], [cos(a) * line[k][0], line[k][1], sin(a) * line[k][0]], 1.1, 1.1, 4); }
        f.cyl(0, -3, 0, r * 1.02, 3.4, { seg, smooth: false, from });
        f.use(0xe0b84e, 'metal').ball(0, h + 1, 0, max(2, r * 0.07), { seg: 7 }).cone(0, h + 1, 0, max(1, r * 0.035), max(9, r * 0.36), { seg: 5 });
    });
}

// A pointed dome cut into round ribs, like the carved stone domes of Cairo and Kairouan.
export function ribbed(f, x, y, z, r, { colour, surface = 'glaze', team = 0.5, gold = 0xe9b949, high = r * 1.22, great = r > 40 } = {}) {
    const gores = great ? 20 : r > 18 ? 14 : 10, cut = great ? 4 : 2, line = [[0.98, 0], [1.05, 0.16], [1, 0.36], [0.83, 0.58], [0.55, 0.79], [0.24, 0.93], [0.02, 1]];
    f.at(x, y, z, () => {
        const spot = (k, i) => { const [a, b] = line[k], t = i / cut, q = 1 - 0.1 * Math.pow(abs(cos(t * PI)), 1.4) * min(1, a * 1.5), w = i * 2 * PI / (gores * cut); return [cos(w) * a * r * q, b * high, sin(w) * a * r * q]; };
        const face = (k, i) => { const t = (i / cut) % 1, w = i * 2 * PI / (gores * cut), lean = [0.05, 0.02, 0.25, 0.55, 0.85, 1.2, 1.6][k], swing = w - Math.sin(t * 2 * PI) * 0.5; return [cos(swing), lean, sin(swing)]; };
        f.use(colour, surface, { team });
        for (let k = 1; k < line.length; k++) for (let i = 0; i < gores * cut; i++) {
            const a = spot(k - 1, i), b = spot(k - 1, i + 1), c = spot(k, i + 1), d = spot(k, i), run = b => [-i * 2 * PI * r / (gores * cut) - b * 2 * PI * r / (gores * cut)];
            f.tri(a, d, c, [face(k - 1, i), face(k, i), face(k, i + 1)], [[run(0)[0], a[1]], [run(0)[0], d[1]], [run(1)[0], c[1]]]);
            f.tri(a, c, b, [face(k - 1, i), face(k, i + 1), face(k - 1, i + 1)], [[run(0)[0], a[1]], [run(1)[0], c[1]], [run(1)[0], b[1]]]);
        }
        f.use(gold, 'metal').lathe(0, high - 2, 0, [[r * 0.05 + 1, 0], [r * 0.09 + 1, 4], [r * 0.02 + 0.6, 7], [r * 0.05 + 0.6, 10], [0, 12 + r * 0.24]], { seg: 8 });
    });
}

// A great dome of bare brick, drawn to a soft point, with a net of glazed lozenges round its foot and
// its shoulder, like the one over the Agha Bozorg in Kashan.
const swell = [[0.97, 0], [1.02, 0.1], [1.03, 0.22], [0.99, 0.38], [0.88, 0.56], [0.69, 0.74], [0.44, 0.88], [0.2, 0.965], [0.02, 1.01]];
export function brickDome(f, x, y, z, r, { brick = 0xd9a468, tile = 0x2f8f57, second = 0x2a8f9e, gold = 0xe9b949, high = r * 1.2, team = 0.55 } = {}) {
    f.at(x, y, z, () => {
        const wide = t => { let k = 1; while (k < swell.length - 1 && swell[k][1] < t) k++; const [a, s] = swell[k - 1], [b, e] = swell[k]; return r * (a + (b - a) * (t - s) / (e - s)); };
        f.use(brick, 'brick').lathe(0, 0, 0, swell.map(([a, b]) => [a * r, b * high]), { seg: 44, repeats: 20 });
        const spot = (a, t) => { const R = wide(t) + 1.2; return [cos(a) * R, t * high, sin(a) * R]; };
        for (const [t, n, tall, share] of [[0.07, 36, 0.05, 0.48], [0.17, 36, 0.045, 0.3], [0.44, 24, 0.075, 0.3], [0.56, 24, 0.05, 0.2], [0.8, 16, 0.05, 0.34]]) for (let i = 0; i < n; i++) {
            const a = i * 2 * PI / n, q = 2 * PI / n * share;
            f.use(i % 2 ? second : tile, 'glaze', { team: i % 2 ? 0.1 : team }).quad(spot(a + q, t), spot(a, t - tall), spot(a - q, t), spot(a, t + tall));
        }
        f.use(gold, 'metal').lathe(0, high * 0.99, 0, [[r * 0.07, 0], [r * 0.1, 5], [r * 0.03, 10], [r * 0.065, 16], [r * 0.02, 21], [r * 0.04, 26], [0, 44]], { seg: 10 });
    });
}

// A slim round tower wound with bands of tile, ending in a gallery under a little timber roof.
export function slimMinaret(f, x, y, z, r, h, { brick = 0xdcb37e, tile = 0x2f8f57, second = 0x2a8f9e, trim = 0xf4dfb4, wood = 0x7a5232, gold = 0xe9b949, team = 0.55 } = {}) {
    f.at(x, y, z, () => {
        f.use(trim, 'limestone').cyl(0, 0, 0, r * 1.25, 8, { seg: 8, smooth: false }).use(brick, 'brick').cyl(0, 8, 0, r, h - 8, { r2: r * 0.86, seg: 16, cap: false });
        // The bands climb round the shaft
        const turns = 2.5, n = 48, at = (t, up) => { const a = -t * turns * 2 * PI, R = r * (1 - 0.14 * t) + 0.9; return [cos(a) * R, 14 + t * (h - 34) + up, sin(a) * R]; };
        for (const [shift, hex] of [[0, tile], [(h - 34) / turns / 2, second]]) { f.use(hex, 'glaze', { team: hex === tile ? team : 0.1 }); for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n; if (q * (h - 34) + shift > h - 30) break; f.quad(at(p, shift), at(q, shift), at(q, shift + 7), at(p, shift + 7)); } }
        f.use(trim, 'limestone').lathe(0, h - 14, 0, [[r * 0.86, 0], [r * 1.2, 5], [r * 1.3, 8], [r * 1.75, 13], [r * 1.75, 16], [0, 16]], { seg: 16 });
        f.use(tile, 'glaze', { team }).lathe(0, h + 2, 0, [[r * 1.7, 0], [r * 1.7, 8], [r * 1.5, 8]], { seg: 16 });
        f.use(brick, 'brick').cyl(0, h, 0, r * 0.6, 30, { seg: 10 }); f.use(wood, 'planks'); f.ringOf(8, r * 1.5, () => f.cyl(0, h + 8, 0, 1.3, 24, { seg: 5 }));
        f.lathe(0, h + 31, 0, [[0, 0], [r * 2.1, 0], [r * 2.1, 3]], { seg: 16 }).use(tile, 'glaze', { team }).lathe(0, h + 34, 0, [[r * 2.1, 0], [r * 1.2, 6], [r * 0.95, 10], [r * 0.9, 17], [r * 0.6, 24], [0, 30]], { seg: 16 });
        f.use(gold, 'metal').lathe(0, h + 63, 0, [[1.6, 0], [3.4, 4], [1.2, 8], [0, 20]], { seg: 8 });
    });
}

// Courses of pale and dark stone by turns, on all four sides of a box.
export function striped(f, x, y, z, w, h, d, { pale = 0xf0e2c2, dark = 0xb98a5c, course = 9 } = {}) {
    const n = max(2, round(h / course));
    for (let i = 0; i < n; i++) f.use(i % 2 ? dark : pale, i % 2 ? 'sandstone' : 'limestone').box(x, y + i * h / n, z, w - i % 2 * 0.8, h / n + 0.2, d - i % 2 * 0.8);
}

// A bow-sided hall roof: the plan narrows and the ridge drops towards both ends, so the whole roof
// is shaped like an upturned ship. The ridge runs along x.
export const bow = (W, D, h, high) => {
    const q = u => min(1, (2 * u / W) ** 2);
    return {
        half: u => D / 2 * (1 - 0.24 * q(u)), ridge: u => h + high * (1.06 - 0.2 * q(u)),
        skin(u, v, over = 13) { const b = this.half(u), top = this.ridge(u), out = b + over, low = h - over * (top - h) / b; return [u, low + (top - low) * v + sin(v * PI) * high * 0.035, out * (1 - v)]; }
    };
};
