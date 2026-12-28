import { DETAIL, LAYER, layerScale } from './surfaces.mjs';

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

// The back of the reveal meets the glass. Its front projects beyond the glass so
// the edge catches light and the inner wall is visible from an oblique angle.
export function glazing(f, outline, w, h, frame, pane, { rim = 2.5, surface = 'limestone', glass = 'glass', glow = 0.55, depth = 3.8 } = {}) {
    const ring = (margin, z) => outline.map(([x, y]) => [x * (1 + margin * 2 / w), y * (1 + margin * 2 / h) - margin, z]);
    const join = (a, b) => {
        for (let i = 0; i < a.length; i++) {
            const j = (i + 1) % a.length;
            f.quad(a[i], a[j], b[j], b[i]);
        }
    };
    const lip = ring(rim * 0.82, depth), inside = ring(0, depth - 0.25);
    f.use(frame, surface);
    join(ring(rim, -1.6), lip);
    join(lip, inside);
    f.use(surface === 'planks' ? 0x321f18 : 0x343034, surface);
    join(inside, ring(0, 0.85));
    // A room keeps its own light, whatever the viewing direction. Some windows
    // give back mostly daylight, others have lamplight behind the glass.
    const room = f.random(), wheel = glass === 'rose' || glass === 'moon', paper = glass === 'cloth';
    const dim = glow > 0 && !wheel && room < (paper ? 0.21 : 0.33);
    const tint = dim ? (paper ? 0xbc9d74 : 0x6593a7) : pane;
    const strength = wheel ? glow : dim ? glow * 0.13 : glow * (0.54 + 0.54 * room);
    f.use(tint, glass, { glow: min(1, strength), detail: paper ? DETAIL.screen : 0 }).panel(outline, 0.85, w, h, wheel);
}

// A timber window, sometimes backed with paper instead of glass.
export function sash(f, x, y, z, w, h, frame, pane, { glow = 0.48, paper = false, bars = 1, cross = h > 13 } = {}) {
    f.at(x, y, z, () => {
        const a = w / 2;
        glazing(f, [[-a, 0], [a, 0], [a, h], [-a, h]], w, h, frame, pane,
            { rim: min(2, w * 0.16), surface: 'planks', glass: paper ? 'cloth' : 'glass', glow, depth: 2.5 });
        f.use(frame, 'planks');
        for (let i = 1; i <= bars; i++) f.box(-a + w * i / (bars + 1), 0, 1.8, 1.15, h, 1.3);
        if (cross) f.box(0, h * 0.52, 1.9, w, 1.2, 1.3);
        f.box(0, -2.2, 1.4, w + 5.2, 1.8, 4.2);
    });
}

// Radial tracery separates the twelve petals. The small gable lights can
// share the leadwork in the picture and need only the stone surround.
export function rose(f, x, y, z, r, frame, tint, { rim = r * 0.21, metal = 0xcaa961, glass = 'rose' } = {}) {
    const large = r >= 20, count = large ? 36 : r > 9 ? 24 : 12;
    const circle = Array.from({ length: count }, (_, i) => [r * cos(2 * PI * i / count), r * (1 + sin(2 * PI * i / count))]);
    f.at(x, y - r, z, () => {
        glazing(f, circle, r * 2, r * 2, frame, tint, { glass, glow: 0.75, depth: large ? 5 : 3, rim });
        if (!large) return;
        const stone = (radius, thick, out) => f.at(0, r, out, () =>
            f.lathe(0, 0, 0, [[radius + thick, 0], [radius + thick * 0.6, 1.2], [radius - thick * 0.6, 1.2], [radius - thick, 0]], { seg: 36 }), { rx: PI / 2 });
        f.use(metal, 'metal');
        stone(r * 0.9, 1.05, 1.2);
        const hub = glass === 'moon' ? 0.315 : 0.2;
        stone(r * hub, 1.35, 2.1);
        f.use(frame, 'limestone');
        for (let i = 0; i < 12; i++) f.at(0, r, 1.8, () =>
            f.box(0, r * hub, 0, r * 0.051, r * (0.89 - hub), 1.6), { rz: i * PI / 6 });
    });
}

// A tall pointed window: deep frame, leaded glass, a mullion that forks under the point, a hood above.
export function lancet(f, x, y, z, w, h, frame, pane, { point = 0.42, rim = 2.6, glow = 0.62, hood = true } = {}) {
    const a = w / 2, spring = h * (1 - point), bend = h * (1 - point * 0.52);
    f.at(x, y, z, () => {
        glazing(f, [[-a, 0], [a, 0], [a, spring], [a * 0.8, bend], [0, h], [-a * 0.8, bend], [-a, spring]], w, h, frame, pane, { rim, glow });
        f.use(frame, 'limestone');
        const t = min(1.7, w * 0.11); f.box(0, 0, 3.5, t, spring, 1.2);
        for (const s of SIDES) f.beam([0, spring - 1, 3.5], [s * w * 0.34, h * (1 - point * 0.5), 3.5], t * 0.5, t * 0.45, 4);
        if (h > 34) f.box(0, spring * 0.5, 3.4, w, t, 1.1);
        f.box(0, -4.4, 2.6, w + rim * 2 + 4, 3, 6.4);
        if (hood) for (const s of SIDES) f.beam([s * (w / 2 + rim + 1.4), spring, 3], [s * (w * 0.4 + rim), h * (1 - point * 0.5) + rim, 3], 1.2, 1.2, 4).beam([s * (w * 0.4 + rim), h * (1 - point * 0.5) + rim, 3], [0, h + rim + 3, 3], 1.2, 1.2, 4);
    });
}

// The brass rings move inside the fixed meridian, clear of the stone drum.
export function armillary(f, x, y, z) {
    f.use(0x946d49, 'bronze').lathe(x, y, z, [[14, 0], [13, 3], [5, 6], [3, 14]], { seg: 12 });
    f.at(x, y + 31, z, () => {
        const ring = (radius, tilt, roll) => f.at(0, 0, 0, () => {
            f.lathe(0, 0, 0, [[radius - 1, -1.1], [radius + 1, -1.1], [radius + 1, 1.1],
                [radius - 1, 1.1], [radius - 1, -1.1]], { seg: 24 });
        }, { rx: tilt, rz: roll });
        f.use(0xad8251, 'bronze').cyl(0, -21, 0, 1.3, 43, { seg: 8 });
        ring(21, Math.PI / 2, 0);
        f.use(0xe4b858, 'metal').ball(0, 22, 0, 2.7, { seg: 7 });
        f.turntable(0.52, 0, () => {
            ring(17.5, 0.9, 0.4);
            ring(14, -0.5, -0.35);
            f.use(0x304879, 'glaze').ball(0, 0, 0, 8, { seg: 14 });
            f.use(0xe4b858, 'metal').cyl(0, -0.9, 0, 8.4, 1.8, { seg: 14, cap: false });
            f.at(0, 0, 0, () => f.ball(14, 0, 0, 3, { seg: 8 }), { rx: -0.5, rz: -0.35 });
        });
    });
}

// The telescope, shutter and roof turn on one bearing above the fixed drum.
export function observatory(f, x, y, z) {
    const brass = 0xe7be70, radius = 45;
    f.use(0x876c52, 'bronze').cyl(x, y, z, 46, 4, { seg: 32, cap: false });
    f.use(brass, 'metal').cyl(x, y + 3, z, 46.5, 1.6, { seg: 32, cap: false });
    f.at(x, y + 4, z, () => f.turntable(0.26, 0.94, () => {
        f.use(0x5b547e, 'scales', { team: 0.24 }).ball(0, 0, 0, radius, { seg: 32, rings: 12, half: true });
        // The rails and the dark shutter between them follow the curvature
        // of the slate. Carry the slot just over the summit of the dome.
        const meridian = u => {
            const r = Math.sqrt((radius + 0.65) ** 2 - u * u);
            return Array.from({ length: 12 }, (_, i) => [u, r * sin(0.09 + i * 0.146), r * cos(0.09 + i * 0.146)]);
        };
        const left = meridian(-10), centre = meridian(0), right = meridian(10);
        f.use(0x191724, 'iron');
        for (const [a, b] of [[left, centre], [centre, right]])
            for (let i = 1; i < a.length; i++) f.quad(a[i - 1], b[i - 1], b[i], a[i]);
        f.use(brass, 'metal').curve(left, 1.25, 1.25, 5).curve(right, 1.25, 1.25, 5);
        for (const i of [0, left.length - 1]) f.curve([left[i], centre[i], right[i]], 1.4, 1.4, 5);
        f.at(0, 0, 0, () => {
            f.use(0x92724d, 'bronze').lathe(0, 0, 0,
                [[6, 39], [6, 57], [7, 58], [7, 68], [8, 69], [8, 77]], { seg: 16, repeats: 2 });
            f.use(brass, 'metal');
            for (const [r, h] of [[7.4, 48], [7.6, 56], [8.6, 67]])
                f.cyl(0, h, 0, r, 2.4, { seg: 16, cap: false });
            f.lathe(0, 0, 0, [[8, 73], [9.6, 74], [9.6, 78], [8.5, 79], [7.1, 79], [7.1, 76]], { seg: 16 });
            // A convex objective. Sample the centre of one diamond pane so
            // the lead strips of an ordinary window stay outside the lens.
            const tile = 1 / layerScale[LAYER.glass], pole = [0, 79.4, 0], up = [0, 1, 0];
            const lens = Array.from({ length: 16 }, (_, i) => {
                const u = cos(i * PI / 8), v = sin(i * PI / 8);
                return { p: [7.2 * u, 77.8, 7.2 * v], n: [u * 0.45, 1, v * 0.45], uv: [tile * (0.125 + 0.06 * u), tile * 0.06 * v] };
            });
            f.use(0x48a6dc, 'glass');
            for (let i = 0; i < lens.length; i++) {
                const a = lens[i], b = lens[(i + 1) % lens.length];
                f.tri(pole, b.p, a.p, [up, b.n, a.n], [[tile * 0.125, 0], b.uv, a.uv]);
            }
        }, { rx: 1.13 });
    }));
}

// Small brackets in a row under a cornice, on one face of a wall
export const corbels = (f, length, y, hex, { pitch = 9, out = 3 } = {}) => { f.use(hex, 'ashlar'); const n = max(2, round(length / pitch)); for (let i = 0; i < n; i++) f.box(-length / 2 + (i + 0.5) * length / n, y, out / 2, 3.4, 5, out + 1.4, { taper: 1.15 }); };

// Leaf-like hooks up the edges of an eight-sided spire, and a little gabled light on four sides
export function crockets(f, x, y, z, w, h, hex, pane) {
    f.use(hex, 'ashlar'); for (let i = 0; i < 8; i++) { const a = i * PI / 4; for (const [r, t] of [[0.48, 0.12], [0.4, 0.24], [0.333, 0.36], [0.267, 0.48], [0.2, 0.6], [0.133, 0.73], [0.066, 0.87]]) f.cone(x + cos(a) * r * w, y + t * h, z + sin(a) * r * w, w * 0.022 + 0.7, w * 0.05 + 2.6, { seg: 4 }); }
    if (w < 44) return;
    for (let i = 0; i < 4; i++) f.at(x, y + h * 0.22, z, () => {
        f.use(hex, 'ashlar').box(0, -2, 24, 11, 17, 18).gableWall(0, 15, 24, 11, 11, 18, { turn: true });
        f.use(0x2a2b36, 'slate').gable(0, 15, 24, 11, 11, 18, { turn: true, over: 2, thick: 1.6 });
        f.at(0, 2, 33.25, () => glazing(f, [[-2.8, 0], [2.8, 0], [2.8, 9], [0, 13], [-2.8, 9]],
            5.6, 13, hex, pane, { rim: 1.8, depth: 2.2, glow: 0.8 }));
    }, { ry: i * PI / 2 + PI / 4, s: w / 76 });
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
