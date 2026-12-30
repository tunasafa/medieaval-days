import { DETAIL } from './surfaces.mjs';

// Yard furniture: everything that tells a player what a building is for.
// `p` is a civilization's palette from architecture.mjs. People stand 44 tall.

export function door(f, x, z, w, h, p, { arch = 0.3, ry = 0, y = 0, frame = 4, open = false } = {}) {
    h = Math.max(h, 36);                       // nobody stoops to come in
    return f.at(x, y, z, () => {
        const outline = (a, t) => [[-a, 0], [a, 0], [a, t * (1 - arch)], [a * 0.62, t * (1 - arch * 0.3)], [0, t], [-a * 0.62, t * (1 - arch * 0.3)], [-a, t * (1 - arch)]];
        f.use(p.trim, p.trimSurface || 'ashlar').slab(outline(w / 2 + frame, h + frame), 0, 5);
        f.use(open ? 0x1a1512 : p.door, 'planks').slab(outline(w / 2, h), 1.6, 5);
        if (open) return;
        if (w >= 40) {
            // Two leaves with separate iron straps, studded ends and ring pulls.
            const brass = p.emblem === 'moon' ? 0xbfc4de : 0xe7b657;
            f.use(0x251c19, 'metal').box(0, 0, 4.25, 1.4, h, 0.6);
            for (const side of [-1, 1]) {
                for (const rise of [0.2, 0.58]) {
                    f.use(0x413b32, 'metal').box(side * w * 0.26, h * rise - 1.8, 4.85, w * 0.44, 3.6, 1.6);
                    f.use(brass, 'metal');
                    for (const u of [0.08, 0.26, 0.43])
                        f.ball(side * w * u, h * rise, 5.75, 1.15, { seg: 5, rings: 3, sz: 0.65 });
                }
                f.at(side * w * 0.128, h * 0.38, 6.7, () => {
                    f.use(0x47372b, 'metal').cyl(0, -2.7, 0, 4.7, 1.3, { seg: 8 });
                    f.use(brass, 'metal').lathe(0, 0, 0, [[2.6, -0.5], [4, -0.5], [4.1, 0.5], [3.3, 1.2], [2.4, 0.5], [2.6, -0.5]], { seg: 10 });
                    f.ball(0, 0, -3.2, 1.85, { seg: 6, sy: 1.5 });
                }, { rx: Math.PI / 2 });
            }
        } else {
            f.use(0x33302c, 'metal').box(0, h * 0.2, 4.6, w * 0.9, 2.4, 1).box(0, h * 0.58, 4.6, w * 0.9, 2.4, 1).box(0, 1, 4.6, 1.2, h * 0.86, 0.8);
            f.use(0xd8b45a, 'metal').ball(w * 0.14, h * 0.42, 5.6, 1.5, { seg: 6 });
        }
        f.use(p.trim, 'ashlar').box(0, 0, 8, w + frame * 3, 3, 12);
    }, { ry });
}

export function crate(f, x, y, z, s, colour = 0x9c7443, ry = 0) {
    return f.at(x, y, z, () => {
        f.use(colour, 'planks').box(0, 0, 0, s, s * 0.85, s);
        f.use(0x5c4229, 'planks');
        for (const a of [-1, 1]) f.box(a * s * 0.46, 0, s * 0.47, s * 0.12, s * 0.88, s * 0.12).box(0, s * 0.74, a * s * 0.47, s * 1.04, s * 0.13, s * 0.1);
    }, { ry });
}

export function barrel(f, x, z, r = 7, h = 17, y = 0) {
    f.use(0x8c6338, 'planks').lathe(x, y, z, [[r * 0.82, 0], [r, h * 0.35], [r, h * 0.65], [r * 0.82, h], [0, h - 1]], { seg: 9 });
    f.use(0x3c3a38, 'metal').cyl(x, y + h * 0.2, z, r * 0.98, 1.8, { seg: 9, cap: false }).cyl(x, y + h * 0.72, z, r * 0.98, 1.8, { seg: 9, cap: false });
}

export function hay(f, x, z, s = 16, ry = 0.2, n = 3) {
    return f.at(x, 0, z, () => {
        f.use(0xd9b659, 'thatch', { jitter: 0.1 }).box(0, 0, 0, s * 1.5, s * 0.8, s);
        if (n > 1) f.use(0xceaa4e, 'thatch').box(s * 1.6, 0, 1, s * 1.5, s * 0.8, s);
        if (n > 2) f.use(0xe2c268, 'thatch').box(s * 0.8, s * 0.8, 0, s * 1.5, s * 0.8, s);
    }, { ry });
}

export function logPile(f, x, z, length = 46, ry = 0, rows = 3, colour = 0x7d5a38) {
    return f.at(x, 0, z, () => {
        for (let j = 0; j < rows; j++) for (let i = 0; i < rows + 1 - j; i++) {
            f.use(colour, 'logs', { jitter: 0.12 });
            const y = 5 + j * 8.2, u = (i - (rows - j) / 2) * 9.6;
            f.beam([-length / 2, y, u], [length / 2, y, u], 4.8, 4.8, 7);
            f.use(0xd2ab74, 'plain').at(length / 2 + 0.3, y, u, () => f.cyl(0, 0, 0, 4.2, 0.4, { seg: 7 }), { rz: -Math.PI / 2 });
        }
    }, { ry });
}

export function rail(f, ax, az, bx, bz, p, kind = p.fence) {
    const length = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(length / (kind === 'wall' ? 60 : kind === 'iron' ? 34 : 26)));
    f.at((ax + bx) / 2, 0, (az + bz) / 2, () => {
        const h = length / 2, at = i => -h + length * i / n;
        if (kind === 'post') {
            f.use(p.timber, 'planks');
            for (let i = 0; i <= n; i++) f.box(at(i), -4, 0, 4, 25, 4);
            f.box(0, 8, 0, length, 3.4, 2.4).box(0, 16, 0, length, 3.4, 2.4);
        } else if (kind === 'wattle') {
            f.use(p.timber, 'logs');
            for (let i = 0; i <= n; i++) f.cyl(at(i), -4, 0, 2.3, 25, { r2: 1.7, seg: 5 });
            f.use(0x8d6e44, 'thatch').box(0, 0, 0, length, 15, 2.4);
        } else if (kind === 'stakes') {
            for (let i = 0; i <= n * 3; i++) { f.use(p.timber, 'logs', { jitter: 0.14 }); const t = -h + length * i / (n * 3), s = 25 + (i * 7 % 5) * 2; f.cyl(t, -4, 0, 4, s, { seg: 6, cap: false }).cone(t, s - 4, 0, 4, 9, { seg: 6 }); }
            f.use(0x6a4c30, 'logs').box(0, 13, 3, length, 3, 2);
        } else if (kind === 'iron') {
            f.use(p.stone, 'ashlar').box(0, -3, 0, length, 8, 6);
            f.use(0x23242b, 'metal');
            for (let i = 0; i <= n * 4; i++) { const t = -h + length * i / (n * 4); f.box(t, 4, 0, 1.3, 25, 1.3).cone(t, 29, 0, 1.7, 6, { seg: 4 }); }
            f.box(0, 11, 0, length, 1.6, 1.6).box(0, 25, 0, length, 1.6, 1.6);
            f.use(p.stone, 'ashlar');
            for (const s of [-h, h]) f.box(s, -3, 0, 8, 35, 8).cone(s, 32, 0, 6.5, 11, { seg: 4, smooth: false });
        } else if (kind === 'wall') {
            f.use(p.yardWall || p.plaster, p.yardSurface || 'plaster').box(0, -5, 0, length, 27, 8);
            if (p.cap) f.use(p.cap, 'tile').gable(0, 22, 0, length, 6, 10, { over: 2, thick: 2 });
            else f.use(p.trim, 'plaster').box(0, 22, 0, length + 2, 3, 11);
        }
    }, { ry: -Math.atan2(bz - az, bx - ax) });
}

// A yard fenced on the sides and front with a way in.
export function yard(f, x0, z0, x1, z1, p, { gap = 60, at = 0.5, kind = p.fence, sides = 3 } = {}) {
    const mid = x0 + (x1 - x0) * at;
    if (sides & 1) rail(f, x0, z0, x0, z1, p, kind);
    if (sides & 2) rail(f, x1, z0, x1, z1, p, kind);
    if (mid - gap / 2 - x0 > 14) rail(f, x0, z1, mid - gap / 2, z1, p, kind);
    if (x1 - mid - gap / 2 > 14) rail(f, mid + gap / 2, z1, x1, z1, p, kind);
}

// A worn floor slab that lifts the plot off the grass.
export function paving(f, x, z, w, d, colour, surface = 'gravel', h = 3) { f.use(colour, surface).box(x, -6, z, w, 6 + h, d); }

// Each people's sign in gold, about two units across at s = 1.
export function emblem(f, p, x, y, z, s = 1) {
    return f.at(x, y, z, () => {
        f.use(p.sign || 0xe8c053, 'metal');
        const poly = points => { for (let i = 1; i < points.length - 1; i++) f.tri([...points[0], 0], [...points[i], 0], [...points[i + 1], 0]); }, ray = (n, r0, r1, w, from = 0) => { for (let i = 0; i < n; i++) { const a = from + i / n * Math.PI * 2, c = Math.cos(a), k = Math.sin(a); poly([[c * r0 + k * w, k * r0 - c * w], [c * r1, k * r1], [c * r0 - k * w, k * r0 + c * w]]); } };
        const disc = (cx, cy, r, n = 14) => poly(Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r]));
        if (p.emblem === 'sun') { disc(0, 0, 0.46); ray(12, 0.56, 1, 0.12); }
        else if (p.emblem === 'tiger') { for (const m of [0, 1, 2]) poly([[-0.7 + m * 0.5, 0.95], [-0.5 + m * 0.5, -0.2], [-0.2 + m * 0.5, -0.9], [-0.42 + m * 0.5, 0.8]]); }
        else if (p.emblem === 'moon') { const n = 12; for (let i = 0; i < n; i++) { const at = (t, r, dx) => [Math.cos(t) * r + dx, Math.sin(t) * r], t = k => 0.75 + k / n * 4.78, q = k => 1.12 + k / n * 4.04; poly([at(t(i), 0.95, 0), at(t(i + 1), 0.95, 0), at(q(i + 1), 0.74, 0.3), at(q(i), 0.74, 0.3)]); } ray(4, 0.1, 0.42, 0.1); }
        else if (p.emblem === 'paw') { poly([[-0.6, -0.5], [0, -0.9], [0.6, -0.5], [0.5, 0], [0, 0.2], [-0.5, 0]]); for (const [cx, cy] of [[-0.74, 0.28], [-0.27, 0.62], [0.27, 0.62], [0.74, 0.28]]) { disc(cx, cy, 0.2, 8); poly([[cx - 0.1, cy + 0.2], [cx + 0.1, cy + 0.2], [cx * 1.1, cy + 0.56]]); } }
        else { poly([[-0.8, -0.75], [0.8, -0.75], [0.8, -0.45], [-0.8, -0.45]]); for (const [cx, w, h] of [[-0.62, 0.26, 0.6], [0, 0.34, 0.95], [0.62, 0.26, 0.6]]) { poly([[cx - w, -0.38], [cx + w, -0.38], [cx * 1.3, h]]); disc(cx * 1.3, h, 0.13, 8); } }
    }, { s });
}

// A banner's rod stays still. Its pleats, embroidered sign and hem all use
// the same displacement, including the sign on the reverse of a free banner.
function hanging(f, p, w, h, point, wall) {
    const n = w > 20 ? 8 : 6, hem = Math.min(2.6, w * 0.1);
    const spot = (i, t, lift) => {
        const u = i / n, drop = h - point * Math.abs(2 * u - 1);
        return [(u - 0.5) * w, -t * drop + lift, Math.sin(u * 9.4 + 0.6) * (0.32 + t * 1.08)];
    };
    f.drape(wall ? DETAIL.hanging : DETAIL.banner, -w / 2, 0, w, h, () => {
        let last = Array.from({ length: n + 1 }, (_, i) => spot(i, 0, 0));
        const strip = (t, lift = 0) => {
            const row = last.map((_, i) => spot(i, t, lift));
            for (let i = 0; i < n; i++) f.quad(row[i], row[i + 1], last[i + 1], last[i], !wall);
            last = row;
        };
        f.use(p.cloth, 'damask', { team: 1 });
        strip(0.33); strip(0.66); strip(1, hem);
        f.use(p.sign || 0xe3b750, 'cloth');
        strip(1);
        const size = Math.min(w * 0.33, h * 0.24), centre = -(h - point) * 0.49;
        emblem(f, p, 0, centre, 1.42, size);
        if (!wall) f.at(0, centre, -1.42, () => emblem(f, p, 0, 0, 0, size), { ry: Math.PI });
    });
}

export function wallBanner(f, x, top, z, p, w, h, point = 0) {
    return f.at(x, top, z, () => {
        f.use(p.sign || 0xe3b750, 'metal').bar([-w / 2 - 2, 0, 0], [w / 2 + 2, 0, 0], 2.2);
        hanging(f, p, w, h, point, true);
    });
}

export function banner(f, x, y, z, p, { h = 54, w = 17, ry = 0, pole = true } = {}) {
    return f.at(x, y, z, () => {
        if (pole) {
            f.use(p.timber, 'planks').cyl(0, 0, 0, 1.8, h, { seg: 8 });
            f.use(0xe0b84e, 'metal').lathe(0, h - 1, 0, [[1.9, 0], [2.9, 2], [2.2, 4.4], [0.6, 7], [0, 10]], { seg: 8 });
            f.use(p.timber, 'planks').at(w / 2 - 2, h - 5.6, 0, () => f.cyl(0, -w / 2 - 3, 0, 1.2, w + 6, { seg: 7, bottom: true }), { rz: Math.PI / 2 });
        }
        f.at((w + 1) / 2, h - 7, 0, () => hanging(f, p, w - 1, w * 2.38, w * 0.48, false));
    }, { ry });
}

export function pennant(f, x, y, z, p, h = 28, s = 1) {
    f.use(p.timber, 'planks').cyl(x, y, z, 1.3 * s, h, { seg: 5 });
    const t = y + h - 1, w = 28 * s, b = 13 * s;
    const spot = (u, v) => [x + w * u, t - b * (u * 0.62 + v * (1 - u)), z + sinFold(u) * s];
    const sinFold = u => Math.sin(2 * Math.PI * u) * 1.6;
    f.drape(DETAIL.pennant, x, t, w, b, () => {
        f.use(p.cloth, 'damask', { team: 1 });
        for (let i = 0; i < 7; i++) {
            const u = i / 7, v = (i + 1) / 7;
            f.quad(spot(u, 1), spot(v, 1), spot(v, 0), spot(u, 0), true);
        }
    });
}

export function torch(f, x, y, z, h = 34) {
    f.use(0x4a3626, 'planks').cyl(x, y, z, 1.8, h, { seg: 5 }).use(0x2c2a2a, 'metal').cyl(x, y + h, z, 3, 5, { r2: 4.4, seg: 6 }).use(0xff8a2c, 'plain', { glow: 1, detail: DETAIL.lantern }).ball(x, y + h + 6, z, 3, { seg: 6 });
}

// A weatherproof signal lamp. Each face has its own leaded pane and
// reflection, with the same flame colour and brightness on all four sides.
export function signalLamp(f, x, y, z, { s = 1, light = 0xffb145, cap = 0xb58a52, paper = false } = {}) {
    f.at(x, y, z, () => {
        f.use(0x44332a, 'iron').box(0, -3, 0, 16, 3, 16, { bottom: true });
        f.faces(0, 0, 12, 12, () => {
            f.use(light, paper ? 'cloth' : 'glass', { glow: 1, jitter: 0, detail: paper ? DETAIL.screen : 0 })
                .panel([[-6, 0], [6, 0], [6, 15], [-6, 15]], 0, 12, 15);
            f.use(0x543d2b, 'iron').box(-6, 0, 0, 1.8, 15, 1.8);
        });
        f.use(cap, 'bronze').box(0, 15, 0, 17, 7, 17, { taper: 0.26, bottom: true })
            .ball(0, 22, 0, 2.4, { seg: 6 });
    }, { s });
}

// Straw training dummies are sculpted with the figures: scripts/figures/yard.mjs.
export const dummy = (f, x, z, p, ry = 0) => f.guest('figure:dummy', x, 0, z, { ry });

// A round shield leaning where it was left: domed, rimmed, painted.
export function roundel(f, x, y, z, p, r = 10, rx = 1.35) {
    return f.at(x, y, z, () => {
        f.use(p.cloth, 'planks', { team: 1 }).lathe(0, 0, 0, [[r * 0.93, 0.2], [r * 0.62, 1.7], [r * 0.26, 2.5]], { seg: 20 }).use(0x8c9299, 'metal').lathe(0, 0, 0, [[r * 0.9, -0.8], [r, -0.5], [r, 0.9], [r * 0.9, 1]], { seg: 20 }).lathe(0, 2.2, 0, [[r * 0.3, 0], [r * 0.24, 1.6], [r * 0.1, 2.4], [0, 2.6]], { seg: 12 });
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; f.ball(Math.cos(a) * r * 0.8, 1.1, Math.sin(a) * r * 0.8, r * 0.055, { seg: 5 }); }
    }, { rx });
}

export function rack(f, x, z, p, { ry = 0, kind = 'spear' } = {}) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').box(-19, -2, 0, 3.4, 31, 3.4).box(19, -2, 0, 3.4, 31, 3.4).box(0, 24, 0, 42, 3, 3).box(0, 7, 2, 42, 3, 5);
        for (let i = 0; i < 5; i++) {
            const u = -15 + i * 7.5;
            if (kind === 'bow') { f.use(0x9a6b3a, 'planks').curve([[u, 6, 4], [u + 5, 17, 4], [u + 5, 29, 4], [u, 40, 4]], 1, 1, 5).use(0xe8e0cc, 'plain').beam([u, 6, 4], [u, 40, 4], 0.4, 0.4, 4); continue; }
            f.use(0x8a6339, 'planks').beam([u, 6, 5], [u, kind === 'axe' ? 36 : 47, -1], 0.9, 0.9, 5);
            f.use(0xc9d0d6, 'metal');
            if (kind === 'axe') f.box(u + 3, 29, 0.5, 7, 8, 1.4, { taper: 0.7 }); else f.beam([u, 47, -1], [u, 56, -2.5], 2, 0.1, 4);
        }
        roundel(f, 27, 12, 3, p, 10);
    }, { ry });
}

export function targetButt(f, x, z, p, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').bar([-13, -2, 3], [-6, 44, -6], 3).bar([13, -2, 3], [6, 44, -6], 3).bar([0, -2, -20], [0, 42, -6], 3);
        f.at(0, 25, 1, () => {
            f.use(0xd2ac58, 'thatch').cyl(0, -3, 0, 17, 6, { seg: 14 });
            [[15, 0xf0ead8], [10.5, p.target || 0xb8382c], [6, 0xf0ead8], [2.6, 0xe0b23c]].forEach(([r, c], i) => f.use(c, 'cloth').cyl(0, 3 + i * 0.25, 0, r, 0.5, { seg: 14 }));
            f.use(0x8a6339, 'planks').beam([3, 3, 2], [7, 17, 4], 0.6, 0.6, 4).beam([-5, 3, 6], [-8, 17, 7], 0.6, 0.6, 4).use(0xf2ead6, 'plain').ball(7, 16, 4, 1.5, { seg: 5 }).ball(-8, 16, 7, 1.5, { seg: 5 });
        }, { rx: Math.PI / 2 - 0.2 });
    }, { ry });
}

export function anvil(f, x, z, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(0x6b4a2e, 'logs').cyl(0, -2, 0, 8, 16, { seg: 9 });
        f.use(0x52565c, 'metal').box(0, 14, 0, 8, 5, 6, { taper: 0.8 }).box(0, 19, 0, 17, 5, 8).at(-8, 21.5, 0, () => f.cone(0, 0, 0, 3.4, 11, { seg: 7 }), { rz: Math.PI / 2 });
        f.use(0xff7a2a, 'plain', { glow: 0.9 }).box(3, 24, 0, 11, 1.6, 2.2);
    }, { ry });
}

export function forge(f, x, z, p, s = 1, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.stone, p.stoneSurface || 'masonry').box(0, -3, 0, 46 * s, 25 * s, 32 * s);
        f.use(0x2a2422, 'rock').box(0, 22 * s, 0, 36 * s, 3, 23 * s);
        for (let i = 0; i < 12; i++) f.use(i % 3 ? 0xff6a1c : 0xffb23c, 'rock', { glow: 0.9, detail: DETAIL.hearth }).ball((f.random() - 0.5) * 29 * s, 25 * s, (f.random() - 0.5) * 17 * s, 3.6 * s, { seg: 5, rings: 3, flat: true });
        f.use(p.stone, p.stoneSurface || 'masonry').box(0, 48 * s, -5 * s, 42 * s, 30 * s, 24 * s, { taper: 0.4 });
        for (const a of [-1, 1]) f.use(p.timber, 'planks').box(a * 20 * s, 22 * s, 13 * s, 4, 27 * s, 4);
        f.use(0x6d3f26, 'cloth').at(-33 * s, 17 * s, 0, () => f.ball(0, 0, 0, 10 * s, { sx: 1.2, sy: 0.6, seg: 8 }));
    }, { ry });
}

export function trough(f, x, z, p, w = 34, ry = 0, water = true) {
    return f.at(x, 0, z, () => {
        f.use(p.trough || p.timber, p.trough ? 'ashlar' : 'planks').box(0, 0, 6, w, 12, 2.6).box(0, 0, -6, w, 12, 2.6).box(-w / 2, 0, 0, 2.6, 12, 13).box(w / 2, 0, 0, 2.6, 12, 13);
        f.use(water ? 0x4d8a94 : 0xd0aa55, water ? 'glaze' : 'thatch', { detail: water ? DETAIL.pool : 0 }).box(0, 1, 0, w - 2, 8, 10);
    }, { ry });
}

// A narrowing jet. Consecutive sections share their rings and the texture runs
// in flight time, so highlights accelerate as the water drops into the basin.
export function spill(f, r, y, reach, fall) {
    const { sin, cos, PI } = Math;
    const ring = t => Array.from({ length: 6 }, (_, j) => {
        const slope = 5 - 2 * t * (fall + 6), speed = Math.hypot(reach, slope);
        const a = j * 2 * PI / 5, n = [-slope / speed * cos(a), reach / speed * cos(a), sin(a)];
        const width = 1.14 * Math.sqrt(reach / speed) + 0.13;
        const p = [r + t * reach + width * n[0], y + t * (5 - t * (fall + 6)) + width * n[1], width * n[2]];
        return { p, n, uv: [j, t * 24] };
    });
    const face = (a, b, c) => f.tri(a.p, b.p, c.p, [a.n, b.n, c.n], [a.uv, b.uv, c.uv]);
    f.use(0x719bae, 'plain', { detail: DETAIL.stream });
    let prev = ring(0);
    for (let i = 1; i <= 8; i++) {
        const next = ring(i / 8);
        for (let j = 0; j < 5; j++) {
            face(prev[j], prev[j + 1], next[j + 1]);
            face(prev[j], next[j + 1], next[j]);
        }
        prev = next;
    }
    f.vent(r + reach, y - fall, 0, 'spray', 3.5);
}

export function well(f, x, z, p) {
    f.at(x, 0, z, () => {
        f.use(p.stone, 'masonry').lathe(0, 0, 0, [[14, -3], [14, 15], [10, 15], [10, 2]], { seg: 12 }).use(0x2d5058, 'glaze', { detail: DETAIL.pool }).cyl(0, 2, 0, 10, 5, { seg: 12 });
        f.use(p.timber, 'planks').box(-13, 12, 0, 3.4, 33, 3.4).box(13, 12, 0, 3.4, 33, 3.4).box(0, 34, 0, 28, 3.5, 3.5);
        f.use(0xb99a66, 'cloth').cyl(0, 20, 0, 0.7, 15, { seg: 4 }).use(0x8c6338, 'planks').cyl(0, 15, 0, 3.4, 6, { seg: 7 });
        f.use(p.roof, p.roofSurface).gable(0, 44, 0, 32, 13, 24, { over: 4, thick: 3 });
    });
}

export function cart(f, x, z, p, ry = 0, load = 'hay') {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').box(0, 13, 0, 42, 3, 24).box(0, 16, 12, 42, 9, 2).box(0, 16, -12, 42, 9, 2).bar([20, 14, 8], [44, 6, 8], 2.6).bar([20, 14, -8], [44, 6, -8], 2.6);
        for (const s of [-1, 1]) wheel(f, -4, 12, s * 15, 12, 0x6b4a2e);
        if (load === 'hay') f.use(0xd9b659, 'thatch').ball(-2, 18, 0, 17, { sy: 0.72, sz: 0.7, seg: 9, half: true, lump: 0.08 });
        if (load === 'stone') for (let i = 0; i < 6; i++) f.use(0x9b978c, 'rock').ball(-13 + i % 3 * 12, 21 + (i > 2 ? 8 : 0), i % 2 ? 4 : -4, 7, { seg: 6, rings: 4, flat: true, lump: 0.15 });
    }, { ry });
}

export function wheel(f, x, y, z, r, colour = 0x6b4a2e, width = 3.4, spokes = 6) {
    return f.at(x, y, z, () => {
        f.use(colour, 'planks').lathe(0, -width / 2, 0, [[r * 0.8, 0], [r, 0], [r, width], [r * 0.8, width], [r * 0.8, 0]], { seg: 12, sharp: true });
        for (let i = 0; i < spokes; i++) f.at(0, 0, 0, () => f.box(0, -r * 0.84, 0, width * 0.6, r * 1.68, width * 0.5), { ry: 0, rx: Math.PI / 2, rz: Math.PI * i / spokes });
        f.use(0x3a3633, 'metal').cyl(0, -width * 0.8, 0, r * 0.2, width * 1.6, { seg: 7, bottom: true });
    }, { rx: Math.PI / 2 });
}

// Working wheels on carts and ploughs. Local y points out along the axle.
export function wagonWheel(f, offset, radius, width, spokes, p) {
    for (const side of [-1, 1]) f.at(offset * side, 0, 0, () => {
        const r = radius, t = width / 2;
        // The iron tyre shares its inside edge with the wooden felloe.
        f.use(p.deck, 'boards').lathe(0, -t, 0, [[r - 0.7, width], [r * 0.78, width], [r * 0.78, 0], [r - 0.7, 0]], { seg: 16, sharp: true });
        f.use(0x5b6369, 'iron').lathe(0, -t, 0, [[r - 0.7, 0], [r, 0], [r, width], [r - 0.7, width]], { seg: 16, sharp: true });
        for (let i = 0; i < spokes / 2; i++) {
            const a = i * Math.PI * 2 / spokes, x = Math.cos(a) * r * 0.83, z = Math.sin(a) * r * 0.83;
            f.use(0xbf8951, 'planks').bar([-x, 0, -z], [x, 0, z], t, t);
        }
        f.use(p.timber, 'logs').cyl(0, -width, 0, r * 0.26, width * 2, { seg: 8 });
        f.use(0xc08d45, 'bronze').cyl(0, t, 0, r * 0.265, t, { seg: 8, r2: r * 0.23 });
        f.use(0x89949a, 'metal').cyl(0, width, 0, r * 0.14, 0.85, { seg: 6 });
    }, { rz: -side * Math.PI / 2 });
}

// Small cloths hanging from a line. Each upper edge follows the rope.
export function drying(f, x, top, z, w, h, colour, team = 0) {
    f.use(colour, team ? 'damask' : 'cloth', { team });
    f.drape(DETAIL.banner, x - w / 2, top, w, h, () => {
        const at = (u, t) => [x + w * (u - 0.5), top - t * h, z + t * (1.1 + Math.cos(5 * u))];
        for (const t of [0, 0.5]) for (const u of [0, 0.5])
            f.quad(at(u, t + 0.5), at(u + 0.5, t + 0.5), at(u + 0.5, t), at(u, t), true);
    });
}

export function laundry(f, x, z, p, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').cyl(-22, -2, 0, 1.6, 34, { seg: 5 }).cyl(22, -2, 0, 1.6, 34, { seg: 5 }).beam([-22, 31, 0], [22, 31, 0], 0.5, 0.5, 4);
        drying(f, -14, 31, 0, 11, 17, 0xe9e2d0);
        drying(f, -2, 31, 0, 12, 19, p.cloth, 0.8);
        drying(f, 11, 31, 0, 12, 15, 0xc8b48c);
    }, { ry });
}

export function garden(f, x, z, w, d, crops = [0x5d8236, 0x7a9a3e, 0x8d5a7a]) {
    f.use(0x5a4230, 'dirt').box(x, -3, z, w, 5, d);
    const rows = Math.max(2, Math.round(d / 13)), n = Math.round(w / 12);
    for (let j = 0; j < rows; j++) { const v = z - d / 2 + (j + 0.5) * d / rows; f.use(0x6b4f39, 'dirt').at(x, 1.6, v, () => f.cyl(0, -w / 2 + 2, 0, 3, w - 4, { seg: 6, bottom: true }), { rz: Math.PI / 2 }); for (let i = 0; i < n; i++) f.guest('plant:crop-' + crops[j % crops.length].toString(16).padStart(6, '0'), x - w / 2 + (i + 0.5) * w / n, 3, v, { ry: i * 1.7 + j, s: 0.85 + f.random() * 0.35 }); }
}

// Garden trees are the same plants that grow outside: nature.mjs.
const GARDEN = { palm: ['palm', 0.85], cypress: ['cypress', 1], plum: ['cherry', 0.7], round: ['oak', 0.66], dead: ['dead', 0.55] };
export const tree = (f, x, z, kind = 'round', s = 1) => f.guest('plant:' + GARDEN[kind][0], x, 0, z, { ry: x * 0.7 + z, s: GARDEN[kind][1] * s });

export function crane(f, x, z, p, ry = 0, h = 92) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').box(0, -3, 0, 30, 6, 30).box(0, 0, 0, 7, h, 7).bar([0, h - 8, 0], [46, h + 14, 0], 5).bar([0, h * 0.5, 0], [26, h + 2, 0], 4).bar([-13, 2, 0], [0, h * 0.5, 0], 4).bar([0, 2, 13], [0, h * 0.45, 0], 4);
        wheel(f, 0, 18, 9, 13, 0x7d5a38);
        f.use(0xb99a66, 'cloth').beam([46, h + 12, 0], [46, 34, 0], 0.8, 0.8, 4).beam([46, h + 13, 0], [0, 18, 9], 0.6, 0.6, 4);
        f.use(0x7d5a38, 'logs').beam([30, 30, -5], [62, 30, 5], 5, 5, 7);
    }, { ry });
}

export function stall(f, x, z, p, w = 46, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks');
        for (const a of [-1, 1]) f.box(a * w * 0.46, -2, 12, 2.6, 36, 2.6).box(a * w * 0.46, -2, -12, 2.6, 44, 2.6);
        f.box(0, 13, 6, w * 0.92, 3, 16);
        const n = Math.max(3, Math.round(w / 9));
        for (let i = 0; i < n; i++) {
            const a = -w / 2 + w * i / n, b = a + w / n;
            f.use(i % 2 ? 0xeee4cc : p.cloth, i % 2 ? 'cloth' : 'damask', { team: i % 2 ? 0 : 1 })
                .quad([a, 32, 17], [b, 32, 17], [b, 43, -13], [a, 43, -13], true);
            f.drape(DETAIL.banner, a, 32, b - a, 6, () => {
                f.quad([a, 26, 17.4], [b, 26, 17.4], [b, 32, 17], [a, 32, 17], true);
            });
        }
        [0xc9502e, 0xe0a83a, 0x7d9a3c, 0xd87c4a].forEach((c, i) => f.use(c, 'plain').ball(-w * 0.32 + i * w * 0.21, 17, 7, 4.4, { sy: 0.7, seg: 7, half: true }));
    }, { ry });
}

export function tent(f, x, z, p, s = 1, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.cloth, 'cloth', { team: 0.9 }).quad([-22, 0, 20], [-22, 0, -20], [0, 34, -20], [0, 34, 20], true).quad([22, 0, -20], [22, 0, 20], [0, 34, 20], [0, 34, -20], true);
        f.use(0xe4d8bc, 'cloth').tri([-22, 0, -20], [22, 0, -20], [0, 34, -20]).tri([22, 0, -20], [-22, 0, -20], [0, 34, -20]);
        f.use(p.timber, 'planks').beam([0, 0, 21], [0, 39, 21], 1.3, 1.3, 5).beam([0, 0, -21], [0, 39, -21], 1.3, 1.3, 5);
    }, { ry, s });
}

// Grazing animals for pens, a few dozen triangles each.
// Animals that live in the yard, drawn with the figures. They face +x at ry = 0.
export const beast = (f, x, z, kind, ry = 0, s = 1) => f.guest(`figure:${['sheep', 'hen'].includes(kind) ? kind : 'mount'}`, x, 0, z, { ry: ry + Math.PI / 2, s: kind === 'horse' ? s : s * 0.74 });

export function campfire(f, x, z, r = 12, pot = false) {
    f.at(x, 0, z, () => {
        f.ringOf(8, r, () => f.use(0x7d786e, 'rock').ball(0, 2, 0, 4, { seg: 5, rings: 4, flat: true, lump: 0.1 }));
        for (let i = 0; i < 4; i++) f.use(0x3a2a1e, 'logs').beam([Math.cos(i * 1.57) * r * 0.7, 2, Math.sin(i * 1.57) * r * 0.7], [0, 10, 0], 2, 1.6, 5);
        f.vent(0, 6, 0, 'brazier', r * 0.68);
        f.use(0xff7a22, 'rock', { glow: 1, detail: DETAIL.hearth }).ball(0, 4, 0, r * 0.4, { sy: 0.6, seg: 6 });
        if (pot) { f.use(0x5c4229, 'planks').bar([-16, 0, 0], [0, 36, 0], 2).bar([16, 0, 0], [0, 36, 0], 2).use(0x2b2a2a, 'metal').ball(0, 16, 0, 6.5, { seg: 8, sy: 0.8 }).beam([0, 20, 0], [0, 35, 0], 0.5, 0.5, 4); }
    });
}

export function boatHull(f, x, y, z, L, B, H, colour, { ry = 0, ribs = false, prow = 0.4, stern = 0.2, bone = 0 } = {}) {
    return f.at(x, y, z, () => {
        const n = 10, at = i => {
            const t = i / n, u = t * 2 - 1, w = B / 2 * Math.pow(Math.max(0.02, 1 - Math.pow(Math.abs(u), 2.6)), 0.7), top = H * (1 + (u > 0 ? prow : stern) * Math.pow(Math.abs(u), 3));
            return { x: u * L / 2, w, top, keel: H * 0.35 * Math.pow(Math.abs(u), 3) };
        };
        for (let i = 0; i < n; i++) {
            const a = at(i), b = at(i + 1);
            if (ribs) {
                // Support the unfinished ribs on a continuous keel and two
                // timber cradles on the slipway, which stands 12 above water.
                f.use(0x51341f, 'cedar').bar([a.x, a.keel, 0], [b.x, b.keel, 0], 4);
                if (i === 3 || i === 7) {
                    f.box(a.x, 12 - y, 0, 7, 4, B + 6).box(a.x, 16 - y, 0, 6, y + a.keel - 16, 5);
                    for (const s of [-1, 1]) f.bar([a.x, 15 - y, s * B * 0.47], [a.x, a.top * 0.49, s * a.w * 0.81], 4);
                }
            }
            for (const s of [1, -1]) {
                if (ribs && i % 2) { f.use(colour, 'planks').bar([a.x, a.keel, 0], [a.x, a.top * 0.5, s * a.w * 0.8], 3).bar([a.x, a.top * 0.5, s * a.w * 0.8], [a.x, a.top, s * a.w], 3); }
                if (ribs && i > 5) {
                    f.use(0x825833, 'cedar').bar([a.x, a.top, s * a.w], [b.x, b.top, s * b.w], 2.4);
                    if (i === n - 1) f.bar([b.x, b.keel, 0], [b.x, b.top, s * b.w], 2.6);
                    continue;
                }
                const p0 = [a.x, a.keel, 0], p1 = [b.x, b.keel, 0], q0 = [a.x, a.top * 0.5, s * a.w * 0.82], q1 = [b.x, b.top * 0.5, s * b.w * 0.82], r0 = [a.x, a.top, s * a.w], r1 = [b.x, b.top, s * b.w];
                f.use(colour, 'planks', { jitter: 0.03 });
                if (s > 0) f.quad(p0, p1, q1, q0, true).quad(q0, q1, r1, r0, true); else f.quad(p1, p0, q0, q1, true).quad(q1, q0, r0, r1, true);
                f.use(0x4f3826, 'planks').bar(r0, r1, 2.6, 3);
            }
            if (!ribs) f.use(0xa98253, 'planks').quad([a.x, a.top * 0.62, a.w * 0.88], [b.x, b.top * 0.62, b.w * 0.88], [b.x, b.top * 0.62, -b.w * 0.88], [a.x, a.top * 0.62, -a.w * 0.88]);
        }
    }, { ry });
}

// Timber landing stage standing in the water.
export function jetty(f, x, z, w, d, p, y = 12) {
    f.use(p.deck || 0x8d6a42, 'planks').box(x, y - 4, z, w, 4, d, { bottom: true });
    f.use(p.timber, 'logs');
    for (let i = 0; i <= Math.round(w / 44); i++) for (const s of [-1, 1]) f.cyl(x - w / 2 + 5 + i * (w - 10) / Math.round(w / 44), -42, z + s * (d / 2 - 5), 4, 42 + y + 9, { seg: 7 });
}
