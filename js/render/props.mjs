// Yard furniture: everything that tells a player what a building is for.
// `p` is a civilization's palette from architecture.mjs. People stand 44 tall.

export function door(f, x, z, w, h, p, { arch = 0.3, ry = 0, y = 0, frame = 4, open = false } = {}) {
    return f.at(x, y, z, () => {
        const outline = (a, t) => [[-a, 0], [a, 0], [a, t * (1 - arch)], [a * 0.62, t * (1 - arch * 0.3)], [0, t], [-a * 0.62, t * (1 - arch * 0.3)], [-a, t * (1 - arch)]];
        f.use(p.trim, p.trimSurface || 'ashlar').slab(outline(w / 2 + frame, h + frame), 0, 5);
        f.use(open ? 0x1a1512 : p.door, 'planks').slab(outline(w / 2, h), 1.6, 5);
        if (open) return;
        f.use(0x33302c, 'metal').box(0, h * 0.2, 4.6, w * 0.9, 2.4, 1).box(0, h * 0.58, 4.6, w * 0.9, 2.4, 1).box(0, 1, 4.6, 1.2, h * 0.86, 0.8);
        f.use(0xd8b45a, 'metal').ball(w * 0.14, h * 0.42, 5.6, 1.5, { seg: 6 });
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

export function banner(f, x, y, z, p, { h = 54, w = 17, ry = 0, pole = true } = {}) {
    return f.at(x, y, z, () => {
        if (pole) { f.use(p.timber, 'planks').cyl(0, 0, 0, 1.8, h, { seg: 6 }).use(0xe0b84e, 'metal').ball(0, h + 1, 0, 2.8, { seg: 6 }); f.use(p.timber, 'planks').box(w / 2, h - 7, 0, w, 2, 2); }
        const t = h - 7, b = t - w * 1.9;
        f.use(p.cloth, 'cloth', { team: 1 }).quad([1, b, 1], [w, b, 2.4], [w, t, 1], [1, t, 1], true).tri([1, b, 1], [w / 2, b - 8, 2], [w, b, 2.4]).tri([1, b, 1], [w, b, 2.4], [w / 2, b - 8, 2]);
        f.use(0xe8c763, 'cloth').quad([w * 0.3, t - w * 1.1, 2.6], [w * 0.74, t - w * 1.1, 2.8], [w * 0.74, t - w * 0.6, 2.4], [w * 0.3, t - w * 0.6, 2.2], true);
    }, { ry });
}

export function pennant(f, x, y, z, p, h = 28, s = 1) {
    f.use(p.timber, 'planks').cyl(x, y, z, 1.3 * s, h, { seg: 5 });
    f.use(p.cloth, 'cloth', { team: 1 });
    const t = y + h - 1, w = 24 * s, b = 11 * s;
    f.quad([x, t - b, z], [x + w * 0.5, t - b * 0.86, z + 2.4], [x + w * 0.5, t - b * 0.2, z + 2.4], [x, t, z], true);
    f.tri([x + w * 0.5, t - b * 0.86, z + 2.4], [x + w, t - b * 0.6, z], [x + w * 0.5, t - b * 0.2, z + 2.4]).tri([x + w * 0.5, t - b * 0.86, z + 2.4], [x + w * 0.5, t - b * 0.2, z + 2.4], [x + w, t - b * 0.6, z]);
}

export function torch(f, x, y, z, h = 34) {
    f.use(0x4a3626, 'planks').cyl(x, y, z, 1.8, h, { seg: 5 }).use(0x2c2a2a, 'metal').cyl(x, y + h, z, 3, 5, { r2: 4.4, seg: 6 }).use(0xff8a2c, 'plain', { glow: 1 }).ball(x, y + h + 6, z, 3, { seg: 6 });
}

export function dummy(f, x, z, p, ry = 0) {                        // a straw training dummy
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').cyl(0, -3, 0, 2.2, 44, { seg: 6 }).box(0, 27, 0, 30, 3, 3);
        f.use(0xcaa456, 'thatch').ball(0, 24, 0, 8, { sy: 1.3, seg: 8 }).ball(0, 41, 0, 5.4, { seg: 7 });
        f.use(p.cloth, 'cloth', { team: 0.8 }).cyl(0, 15, 0, 8.6, 11, { r2: 8, seg: 8, cap: false });
        f.use(0x8a5a30, 'planks').at(13, 25, 4, () => f.cyl(0, 0, 0, 7, 2, { seg: 10 }), { rx: Math.PI / 2 });
    }, { ry });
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
        f.use(p.cloth, 'cloth', { team: 1 }).at(27, 12, 3, () => f.cyl(0, 0, 0, 10, 2.4, { seg: 12 }), { rx: 1.35 }).use(0xd8b45a, 'metal').ball(27, 13, 6, 2.6, { seg: 6 });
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
        for (let i = 0; i < 12; i++) f.use(i % 3 ? 0xff6a1c : 0xffb23c, 'rock', { glow: 0.9 }).ball((f.random() - 0.5) * 29 * s, 25 * s, (f.random() - 0.5) * 17 * s, 3.6 * s, { seg: 5, rings: 3, flat: true });
        f.use(p.stone, p.stoneSurface || 'masonry').box(0, 48 * s, -5 * s, 42 * s, 30 * s, 24 * s, { taper: 0.4 });
        for (const a of [-1, 1]) f.use(p.timber, 'planks').box(a * 20 * s, 22 * s, 13 * s, 4, 27 * s, 4);
        f.use(0x6d3f26, 'cloth').at(-33 * s, 17 * s, 0, () => f.ball(0, 0, 0, 10 * s, { sx: 1.2, sy: 0.6, seg: 8 }));
    }, { ry });
}

export function trough(f, x, z, p, w = 34, ry = 0, water = true) {
    return f.at(x, 0, z, () => {
        f.use(p.trough || p.timber, p.trough ? 'ashlar' : 'planks').box(0, 0, 6, w, 12, 2.6).box(0, 0, -6, w, 12, 2.6).box(-w / 2, 0, 0, 2.6, 12, 13).box(w / 2, 0, 0, 2.6, 12, 13);
        f.use(water ? 0x4d8a94 : 0xd0aa55, water ? 'metal' : 'thatch').box(0, 1, 0, w - 2, 8, 10);
    }, { ry });
}

export function well(f, x, z, p) {
    f.at(x, 0, z, () => {
        f.use(p.stone, 'masonry').lathe(0, 0, 0, [[14, -3], [14, 15], [10, 15], [10, 2]], { seg: 12 }).use(0x2d5058, 'metal').cyl(0, 2, 0, 10, 5, { seg: 12 });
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

export function laundry(f, x, z, p, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').cyl(-22, -2, 0, 1.6, 34, { seg: 5 }).cyl(22, -2, 0, 1.6, 34, { seg: 5 }).beam([-22, 31, 0], [22, 31, 0], 0.5, 0.5, 4);
        [[-14, 0xe9e2d0, 11], [-2, p.cloth, 13], [11, 0xc8b48c, 12]].forEach(([u, c, w], i) => f.use(c, 'cloth', { team: i === 1 ? 0.8 : 0 }).quad([u - w / 2, 14, 1], [u + w / 2, 13, 2], [u + w / 2, 31, 0], [u - w / 2, 31, 0], true));
    }, { ry });
}

export function garden(f, x, z, w, d, crops = [0x5d8236, 0x7a9a3e, 0x8d5a7a]) {
    f.use(0x5a4230, 'dirt').box(x, -3, z, w, 5, d);
    const rows = Math.max(2, Math.round(d / 13));
    for (let j = 0; j < rows; j++) for (let i = 0; i < Math.round(w / 11); i++) f.use(crops[j % crops.length], 'leaf', { jitter: 0.16 }).ball(x - w / 2 + 6 + i * 11, 4, z - d / 2 + 7 + j * 13, 4.6, { seg: 6, rings: 3, lump: 0.15 });
}

export function tree(f, x, z, kind = 'round', s = 1, colour = 0x55793a) {
    return f.at(x, 0, z, () => {
        if (kind === 'palm') {
            f.use(0x8f7350, 'logs').curve([[0, -3, 0], [3, 30, 0], [9, 62, 0]], 4.4, 2.8, 6);
            for (let k = 0; k < 8; k++) { const a = k * 0.785; f.use(k % 2 ? 0x55803a : 0x6f9444, 'leaf'); const c = Math.cos(a), n = Math.sin(a), m = [9 + c * 17, 70, n * 17], e = [9 + c * 33, 56, n * 33];
                f.quad([9, 62, 0], [m[0] - n * 5, 68, m[2] + c * 5], e, [m[0] + n * 5, 68, m[2] - c * 5], true); }
            f.use(0xa8622a, 'plain').ball(6, 58, 3, 3.4, { seg: 6 }).ball(12, 58, -3, 3.4, { seg: 6 });
        } else if (kind === 'cypress') {
            f.use(0x4c3a2b, 'logs').cyl(0, -3, 0, 2.4, 12, { seg: 6 }).use(colour, 'leaf').lathe(0, 6, 0, [[3, 0], [9, 12], [7.5, 34], [3.4, 54], [0, 66]], { seg: 8 });
        } else if (kind === 'dead') {
            f.use(0x3d3632, 'logs').curve([[0, -3, 0], [2, 20, 1], [-2, 40, 0]], 4, 2.4, 6);
            for (let k = 0; k < 6; k++) { const a = k * 1.1, y = 24 + k * 4; f.curve([[0, y, 0], [Math.cos(a) * 12, y + 12, Math.sin(a) * 12], [Math.cos(a + 0.3) * 20, y + 17, Math.sin(a + 0.3) * 20]], 1.8, 0.5, 4); }
        } else if (kind === 'plum') {
            f.use(0x4a372c, 'logs').curve([[0, -3, 0], [5, 17, 2], [0, 32, 0]], 3.6, 2, 6);
            for (let k = 0; k < 7; k++) f.use([0xe8a5b4, 0xf0c2c8, 0xd98aa0][k % 3], 'leaf').ball(Math.cos(k * 2.4) * 13, 36 + k * 3, Math.sin(k * 2.4) * 13, 9, { sy: 0.7, seg: 6, rings: 4, lump: 0.15 });
        } else {
            f.use(0x5d4632, 'logs').cyl(0, -3, 0, 3.4, 26, { r2: 2.4, seg: 6 });
            for (let k = 0; k < 5; k++) f.use(colour, 'leaf', { jitter: 0.14 }).ball(Math.cos(k * 2.4) * (k ? 10 : 0), 32 + k * 4, Math.sin(k * 2.4) * (k ? 10 : 0), 13 - k, { seg: 7, rings: 5, lump: 0.14 });
        }
    }, { s });
}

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
        for (let i = 0; i < n; i++) { const a = -w / 2 + w * i / n, b = a + w / n; f.use(i % 2 ? 0xeee4cc : p.cloth, 'cloth', { team: i % 2 ? 0 : 1 }).quad([a, 32, 17], [b, 32, 17], [b, 43, -13], [a, 43, -13], true).quad([a, 28, 17.4], [b, 28, 17.4], [b, 32, 17], [a, 32, 17], true); }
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
export function beast(f, x, z, kind, ry = 0, s = 1) {
    return f.at(x, 0, z, () => {
        const legs = (h, l, w, r, c) => { for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(c, 'fur').beam([a * l, h, b * w], [a * l * 1.04, 0, b * w], r, r * 0.7, 5); };
        if (kind === 'horse') { legs(19, 12, 4, 2.6, 0x4f3424); f.use(0x7a4e31, 'fur').ball(0, 25, 0, 9, { sx: 1.9, sy: 0.95, seg: 9 }).beam([13, 28, 0], [22, 43, 0], 5, 3.4, 7).beam([20, 44, 0], [31, 38, 0], 3.6, 2.3, 6); f.use(0x2d211a, 'fur').beam([12, 33, 0], [20, 47, 0], 2.2, 1.6, 4).beam([-17, 27, 0], [-22, 8, 0], 2.4, 1, 5); }
        if (kind === 'camel') { legs(25, 13, 4.5, 2.6, 0xa07a4c); f.use(0xc39a62, 'fur').ball(0, 31, 0, 10, { sx: 1.8, sy: 0.9, seg: 9 }).ball(0, 41, 0, 7.5, { sy: 1.2, seg: 7 }).curve([[15, 31, 0], [24, 30, 0], [28, 47, 0]], 4.4, 3, 7).beam([26, 49, 0], [38, 46, 0], 3.7, 2.3, 6); }
        if (kind === 'boar') { legs(10, 9, 4, 2.5, 0x2e2520); f.use(0x4e3d33, 'fur').ball(0, 16, 0, 10, { sx: 1.55, sy: 0.95, seg: 9 }).beam([9, 16, 0], [25, 11, 0], 7.5, 3.6, 7).use(0xeee4cc, 'plain').beam([21, 10, 3], [24, 16, 5], 1, 0.3, 4).beam([21, 10, -3], [24, 16, -5], 1, 0.3, 4); }
        if (kind === 'wolf') { legs(17, 11, 3.6, 2.1, 0x2b2d34); f.use(0x4b4f5a, 'fur').ball(0, 21, 0, 7.6, { sx: 1.9, seg: 9 }).ball(10, 23, 0, 8, { seg: 8 }).beam([14, 27, 0], [28, 27, 0], 5.6, 2, 7).beam([-13, 22, 0], [-27, 15, 0], 3.2, 1, 5).cone(17, 31, 2.8, 1.8, 6, { seg: 4 }).cone(17, 31, -2.8, 1.8, 6, { seg: 4 }); }
        if (kind === 'bear') { legs(14, 11, 6, 4, 0x3a281c); f.use(0x5a3d28, 'fur').ball(0, 21, 0, 12.5, { sx: 1.45, sy: 0.95, seg: 9 }).ball(16, 24, 0, 8, { seg: 8 }).beam([18, 23, 0], [29, 20, 0], 4.6, 2.8, 6).ball(16, 31, 5, 2.4, { seg: 5 }).ball(16, 31, -5, 2.4, { seg: 5 }); }
        if (kind === 'sheep') { legs(8, 5, 2.6, 1.2, 0x3a322c); f.use(0xe8e0d0, 'fur').ball(0, 12, 0, 7, { sx: 1.35, seg: 8, lump: 0.08 }).use(0x3f362f, 'fur').ball(10, 14, 0, 3.2, { sx: 1.3, seg: 6 }); }
        if (kind === 'hen') f.use(0xe9dcc0, 'plain').ball(0, 4.6, 0, 3, { sx: 1.3, seg: 6 }).beam([2, 5, 0], [4.6, 9, 0], 1.5, 1.1, 5).use(0xc43a2c, 'plain').box(5, 9.4, 0, 2, 2, 0.8).use(0xd98c2c, 'plain').beam([5.6, 8.6, 0], [7.6, 8.2, 0], 0.7, 0.1, 4);
    }, { ry, s });
}

export function campfire(f, x, z, r = 12, pot = false) {
    f.at(x, 0, z, () => {
        f.ringOf(8, r, () => f.use(0x7d786e, 'rock').ball(0, 2, 0, 4, { seg: 5, rings: 4, flat: true, lump: 0.1 }));
        for (let i = 0; i < 4; i++) f.use(0x3a2a1e, 'logs').beam([Math.cos(i * 1.57) * r * 0.7, 2, Math.sin(i * 1.57) * r * 0.7], [0, 10, 0], 2, 1.6, 5);
        f.use(0xff7a22, 'plain', { glow: 1 }).ball(0, 4, 0, r * 0.4, { sy: 0.6, seg: 6 });
        if (pot) { f.use(0x5c4229, 'planks').bar([-16, 0, 0], [0, 36, 0], 2).bar([16, 0, 0], [0, 36, 0], 2).use(0x2b2a2a, 'metal').ball(0, 16, 0, 6.5, { seg: 8, sy: 0.8 }).beam([0, 20, 0], [0, 35, 0], 0.5, 0.5, 4); }
    });
}

// Half-built engine on trestles: the heart of every workshop.
export function engineFrame(f, x, z, p, ry = 0) {
    return f.at(x, 0, z, () => {
        f.use(p.timber, 'planks').box(0, 8, 13, 74, 6, 6).box(0, 8, -13, 74, 6, 6).box(-30, 8, 0, 6, 6, 32).box(30, 8, 0, 6, 6, 32);
        for (const s of [-1, 1]) f.bar([-18, 12, s * 13], [2, 56, s * 13], 5).bar([22, 12, s * 13], [2, 56, s * 13], 5);
        f.box(2, 52, 0, 6, 6, 34).use(0x9c7443, 'planks').bar([-34, 18, 0], [42, 78, 0], 5.4);
        wheel(f, -30, 11, 19, 12); wheel(f, 30, 11, 19, 12);
        f.use(0xb99a66, 'cloth').cyl(2, 50, -8, 5, 16, { seg: 7 });
    }, { ry });
}

export function boatHull(f, x, y, z, L, B, H, colour, { ry = 0, ribs = false, prow = 0.4, stern = 0.2, bone = 0 } = {}) {
    return f.at(x, y, z, () => {
        const n = 10, at = i => {
            const t = i / n, u = t * 2 - 1, w = B / 2 * Math.pow(Math.max(0.02, 1 - Math.pow(Math.abs(u), 2.6)), 0.7), top = H * (1 + (u > 0 ? prow : stern) * Math.pow(Math.abs(u), 3));
            return { x: u * L / 2, w, top, keel: H * 0.35 * Math.pow(Math.abs(u), 3) };
        };
        for (let i = 0; i < n; i++) {
            const a = at(i), b = at(i + 1);
            for (const s of [1, -1]) {
                if (ribs && i % 2) { f.use(colour, 'planks').bar([a.x, a.keel, 0], [a.x, a.top * 0.5, s * a.w * 0.8], 3).bar([a.x, a.top * 0.5, s * a.w * 0.8], [a.x, a.top, s * a.w], 3); }
                if (ribs && i > 5) continue;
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
