// Finer work for the great buildings: patterned roofs, window tracery, carving, growth
// on the walls. Everything is laid over a plain shape, so the shape itself stays simple.

const { sin, cos, PI, abs, min, max, round, floor, hypot, atan2 } = Math, SIDES = [-1, 1];

// Run `draw(W, L, side)` on both slopes of a `gable` roof of the same size: x runs along
// the ridge, y from the eaves up the slope, +z points out of the roof.
export function slopes(f, x, y, z, w, h, d, { over = 8, thick = 5, turn = false } = {}, draw) {
    const [W, D] = turn ? [d, w] : [w, d], half = D / 2, rise = h / half, b = half + over, tilt = atan2(h, half) - PI / 2;
    f.at(x, y, z, () => { for (const s of [0, 1]) f.at(0, 0, 0, () => f.at(0, thick - over * rise, b, () => draw(W + over * 2, hypot(b, b * rise), s), { rx: tilt }), { ry: s * PI }); }, { ry: turn ? PI / 2 : 0 });
}

// Slates in two shades laid as lozenges, with bands of lead at the eaves and the ridge.
export function slates(f, W, L, { light = 0x777a92, dark = 0x1f212b, rows = [0.3, 0.62], size = 12, team = 0.3 } = {}) {
    for (const at of rows) {
        const n = max(3, round(W / (size * 2))), pitch = W / n, v = L * at, r = pitch / 2;
        f.use(dark, 'slate').quad([-W / 2, v - size, 0.4], [W / 2, v - size, 0.4], [W / 2, v + size, 0.4], [-W / 2, v + size, 0.4]);
        for (let i = 0; i < n; i++) { const u = -W / 2 + (i + 0.5) * pitch; f.use(light, 'slate', { jitter: 0.16, team }).quad([u - r * 0.94, v, 0.8], [u, v - size * 0.9, 0.8], [u + r * 0.94, v, 0.8], [u, v + size * 0.9, 0.8]).use(dark, 'slate', { jitter: 0.1 }).quad([u - r * 0.4, v, 1.1], [u, v - size * 0.38, 1.1], [u + r * 0.4, v, 1.1], [u, v + size * 0.38, 1.1]); }
        f.use(light, 'slate', { team }); for (const s of SIDES) f.quad([-W / 2, v + s * size * 1.25 - 1.2, 0.5], [W / 2, v + s * size * 1.25 - 1.2, 0.5], [W / 2, v + s * size * 1.25 + 1.2, 0.5], [-W / 2, v + s * size * 1.25 + 1.2, 0.5]);
    }
    f.use(0x2b2c35, 'metal').box(0, 0, 0, W, 3.4, 2.2).box(0, L - 4, 0, W, 4, 2);
}

// A tall pointed window: deep frame, leaded glass, a mullion that forks under the point, a hood above.
export function lancet(f, x, y, z, w, h, frame, pane, { point = 0.42, rim = 2.6, glow = 0.62, hood = true } = {}) {
    const outline = (a, t, low = 0) => [[-a, low], [a, low], [a, t * (1 - point)], [a * 0.8, t * (1 - point * 0.52)], [0, t], [-a * 0.8, t * (1 - point * 0.52)], [-a, t * (1 - point)]];
    f.at(x, y, z, () => {
        f.use(frame, 'ashlar').slab(outline(w / 2 + rim, h + rim, -2), 0, 4.4).use(pane, 'glass', { glow }).slab(outline(w / 2, h), 1.2, 3.8).use(frame, 'ashlar');
        const t = min(1.7, w * 0.11), spring = h * (1 - point); f.box(0, 0, 3.5, t, spring, 1.2);
        for (const s of SIDES) f.beam([0, spring - 1, 3.5], [s * w * 0.34, h * (1 - point * 0.5), 3.5], t * 0.5, t * 0.45, 4);
        if (h > 34) f.box(0, spring * 0.5, 3.4, w, t, 1.1);
        f.box(0, -4.4, 2.6, w + rim * 2 + 4, 3, 6.4);
        if (hood) for (const s of SIDES) f.beam([s * (w / 2 + rim + 1.4), spring, 3], [s * (w * 0.4 + rim), h * (1 - point * 0.5) + rim, 3], 1.2, 1.2, 4).beam([s * (w * 0.4 + rim), h * (1 - point * 0.5) + rim, 3], [0, h + rim + 3, 3], 1.2, 1.2, 4);
    });
}

// Small brackets in a row under a cornice, on one face of a wall
export const corbels = (f, length, y, hex, { pitch = 9, out = 3 } = {}) => { f.use(hex, 'ashlar'); const n = max(2, round(length / pitch)); for (let i = 0; i < n; i++) f.box(-length / 2 + (i + 0.5) * length / n, y, out / 2, 3.4, 5, out + 1.4, { taper: 1.15 }); };

// Leaf-like hooks up the edges of an eight-sided spire, and a little gabled light on four sides
export function crockets(f, x, y, z, w, h, hex, pane) {
    f.use(hex, 'ashlar'); for (let i = 0; i < 8; i++) { const a = i * PI / 4; for (const [r, t] of [[0.48, 0.12], [0.4, 0.24], [0.333, 0.36], [0.267, 0.48], [0.2, 0.6], [0.133, 0.73], [0.066, 0.87]]) f.cone(x + cos(a) * r * w, y + t * h, z + sin(a) * r * w, w * 0.022 + 0.7, w * 0.05 + 2.6, { seg: 4 }); }
    if (w < 44) return;
    for (let i = 0; i < 4; i++) f.at(x, y + h * 0.22, z, () => { const s = w / 76, out = w * 0.3; f.use(hex, 'ashlar').box(0, 0, out, 10 * s, 15 * s, 10 * s).gableWall(0, 15 * s, out, 10 * s, 11 * s, 10 * s, { turn: true }).use(pane, 'glass', { glow: 0.6 }).box(0, 3 * s, out + 5 * s, 4.4 * s, 10 * s, 0.8).use(0x2a2b36, 'slate').gable(0, 15 * s, out, 10 * s, 11 * s, 10 * s, { turn: true, over: 2 * s, thick: 1.6 }); }, { ry: i * PI / 2 + PI / 4 });
}

// A crouching beast that leans out from a corner and spits the rain clear of the wall
export function gargoyle(f, x, y, z, ry, s = 1, hex = 0x5c5a66) {
    f.at(x, y, z, () => { f.use(hex, 'rock').ball(0, 0, 5, 4.6, { sz: 1.5, sy: 0.9, seg: 7 }).beam([0, 1, 8], [0, 5, 17], 2.8, 2.2, 6).ball(0, 6, 19, 3, { sz: 1.25, seg: 7 }).beam([0, 5, 20], [0, 3.4, 25], 1.8, 1, 5); for (const m of SIDES) f.beam([m * 1.6, 8, 18], [m * 3.6, 13, 15], 0.9, 0.1, 4).tri([m * 3, 3, 8], [m * 13, 13, 0], [m * 3, 2, -2]).tri([m * 3, 3, 8], [m * 3, 2, -2], [m * 13, 13, 0]).beam([m * 3, -2, 8], [m * 3.4, -5, 12], 1.5, 1, 5); }, { ry, s });
}

// A raven that has settled here
export const raven = (f, x, y, z, ry = 0, s = 1) => f.at(x, y, z, () => f.use(0x14131a, 'leather').ball(0, 3, 0, 2.4, { sz: 1.7, seg: 7 }).ball(0, 5.6, 3, 1.6, { seg: 6 }).cone(0, 2.2, -3, 1.1, 0.4, { seg: 4 }).beam([0, 3, -3], [0, 1.6, -8], 1.4, 0.5, 4).use(0x3a3540, 'plain').beam([0, 5.5, 4], [0, 5, 7], 0.6, 0.1, 4), { ry, s });

// Thatch laid in courses: each sheaf ends in a ragged fringe over the one below. `skin(u, v)`
// gives a point [x, y, z] of the roof, v from eaves (0) to ridge (1), and lifts it by `up`.
export function courses(f, length, skin, { rows = 6, tints = [0xad8c50, 0xa4844a, 0xb39355, 0x9c7e47], surface = 'thatch', moss = 0.06, drop = 0.5, step = 10, rise = 2.6 } = {}) {
    const n = max(4, round(length / step));
    for (let j = 0; j < rows; j++) {
        const v0 = j / rows, v1 = min(1, (j + 1.12) / rows), low = i => v0 + (i % 2 ? drop : drop * f.random() * 0.5) / rows * 0.6 + f.random() * 0.02; let last = low(0);
        for (let i = 0; i < n; i++) {
            const a = i / n - 0.5, b = (i + 1) / n - 0.5, next = low(i + 1), green = sin(i * step * 0.021 + j * 1.7) + sin(i * step * 0.05 - j) * 0.6 > 1.55 - moss * 8 && f.random() < 0.6; f.use(green ? 0x8a8448 : tints[(i + j * 3 + (f.random() * 2 | 0)) % tints.length], surface, { jitter: 0.05 });
            f.quad(skin(a * length, last, rise), skin(b * length, next, rise), skin(b * length, v1, 0.5), skin(a * length, v1, 0.5)); last = next;
        }
    }
}

// The same over the four sides of a square `hip` roof
export function hipCourses(f, x, y, z, w, h, { over = 8, ridge = 0.45, thick = 4, ...look } = {}) {
    const a = w / 2 + over, run = a;
    for (let i = 0; i < 4; i++) f.at(x, y + thick, z, () => { const L = hypot(run, h); courses(f, a * 2, (u, v, up) => [u * (1 - v * 0.985), v * h + up * run / L, (1 - v) * run + up * h / L], { rows: max(3, round(L / 20)), step: 11, ...look }); }, { ry: i * PI / 2 });
}

// Knotwork: two strands of bright paint winding round each other along a board, on its front face
export function knotwork(f, x0, y0, x1, y1, z, w, hex = 0xd9a440, r = 1) {
    const L = hypot(x1 - x0, y1 - y0), n = max(4, round(L / w / 0.55)), ux = (x1 - x0) / L, uy = (y1 - y0) / L; f.use(hex, 'metal');
    for (const s of SIDES) for (let i = 0; i < n; i++) {
        const at = (k, side) => { const t = k / n * L, q = sin(k * PI / 2 + PI / 4) * s * w * 0.36 + side * r * 1.25; return [x0 + ux * t - uy * q, y0 + uy * t + ux * q, z + ((k + (s > 0)) % 2) * r * 0.6]; };
        f.quad(at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1), true);
    }
}
