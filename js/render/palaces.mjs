import { door, rack, stall, paving, banner, wallBanner, spill, torch, garden, tree, beast, campfire, emblem, tent, logPile, barrel, boatHull, pennant } from './props.mjs';
import { slopes, slates, rose, sash, lancet, corbels, crockets, gargoyle, raven, hipCourses, courses, knotwork } from './ornament.mjs';
import { DETAIL } from './surfaces.mjs';

import { stepped, steeple, ribbed, brickDome, slimMinaret } from './forms.mjs';

// The seat of each people. The ground each one covers belongs to the game rules: SEATS in
// js/utilities.js, and the 'town-center' plan there for Noctharn, who build round a square court.
// The plot is 1260 by 1020. The palaces of the desert and of the night are drawn on 1100 by 900 and widened.
// A palace can be seen from any side: the camera turns, so every wall needs doors, windows and ornament.
const { sin, cos, PI, abs, max, min, round, hypot, atan2 } = Math, SIDES = [-1, 1];

function stairs(f, w, high, hex, surface = 'ashlar', { z0 = -110, z1 = -46, n = 9, rail = hex } = {}) {
    for (let i = 0; i < n; i++) { const z = z1 + (z0 - z1) * (i + 0.5) / n; f.use(hex, surface).box(0, -4, (z + z0) / 2, w, 4 + high * (i + 1) / n, Math.abs(z - z0) + (z1 - z0) / n); }
    for (const s of SIDES) f.use(rail, surface).box(s * (w / 2 + 6), -4, (z0 + z1) / 2, 12, high * 0.62 + 8, z1 - z0 + 8).box(s * (w / 2 + 6), high * 0.62 + 4, (z0 + z1) / 2, 15, 4, z1 - z0 + 12);
}

// The border follows every tread and riser, including the turn onto the court.
function carpet(f, w, high, end) {
    const strip = (x, width, lift) => {
        const run = (y, z, up, back) => f.quad([x, y + lift, z], [x + width, y + lift, z],
            [x + width, up + lift, back], [x, up + lift, back]);
        run(4.8, end, 4.8, -45.4);
        for (let i = 0; i < 9; i++) {
            const z = -45.4 - i * 64 / 9, y = high * (i + 1) / 9 + 1.2;
            if (i || y > 4.8) run(i ? y - high / 9 : 4.8, z + lift, y, z + lift);
            run(y, z + lift, y, z - 64 / 9 + lift);
        }
    };
    f.use(0xfaf1d5, 'damask', { team: 1 });
    strip(-w / 2, w, 0);
    f.use(0xe3b750, 'cloth');
    for (const s of SIDES) strip(s * (w / 2 - 3) - 1.25, 2.5, 0.38);
}

function hedges(f, x, z, w, d, hex = 0x4a6432) {
    f.use(hex, 'turf', { jitter: 0.08 });
    for (const s of SIDES) f.box(x, -2, z + s * d / 2, w + 8, 13, 8).box(x + s * w / 2, -2, z, 8, 13, d - 8);
}

function fountain(f, stone, surface, water = 0x3f8fb0) {
    f.use(stone, surface).lathe(0, 0, 95, [[46, -4], [46, 8], [43, 14], [38, 14], [38, 6]], { seg: 20 });
    f.use(water, 'glaze', { detail: DETAIL.pool }).cyl(0, 4, 95, 38, 6, { seg: 20 });
    f.use(stone, surface).lathe(0, 9, 95, [[9, 0], [5, 8], [5, 20], [24, 27], [24, 30], [0, 30]], { seg: 16 });
    f.use(water, 'glaze', { detail: DETAIL.pool }).cyl(0, 38, 95, 22, 2, { seg: 16 });
    f.use(stone, surface).lathe(0, 38, 95, [[4, 0], [3, 14], [12, 19], [12, 21], [0, 21]], { seg: 12 });
    f.use(water, 'glaze', { detail: DETAIL.pool }).cyl(0, 58, 95, 10.5, 2, { seg: 12 });
    f.use(stone, surface).cyl(0, 58, 95, 8.4, 5, { seg: 12 });
    f.use(0xb19c79, 'bronze').cyl(0, 61, 95, 8.8, 1.5, { seg: 12, cap: false });
    for (let i = 0; i < 6; i++) f.at(0, 0, 95, () => {
        spill(f, 10, 60, 7, 20);
        spill(f, 22, 40, 10, 30);
    }, { ry: i * PI / 3 });
}

// ------------------------------------------------------------- Valmere: a town palace of Flanders and Burgundy inside a castle wall

// Ground (SEATS in js/utilities.js): a curtain wall at x ±588, z -470 and 440, with a tower at each corner and
// halfway down each side and a gatehouse in front. Inside, the great hall across the back with a porch to the
// court and a state front that breaks through the wall behind; a chapel to the right, guest gallery and kitchen
// to the left, the guards' hall at the front right, an orchard at the front left, fountain at (0, 140).
export function kingdomPalace(f, { k, KINGDOM, arch, stack, GLOW }) {
    const cream = 0xd6cab0, gold = 0xe0b84e, trim = KINGDOM.trim, stone = KINGDOM.stone, base = 0x9c9482, slit = 0x2c2622;
    paving(f, 0, 0, 1150, 890, 0xa79c86, 'cobble', 2); f.use(0xd8ccb2, 'flagstone').box(0, -5, 170, 116, 8.6, 560).box(0, -5, 140, 620, 8.4, 58).box(0, -5, 140, 190, 8.8, 170);

    // ---- The castle wall. x runs along it, +z points out of the castle.
    const high = 84;
    const curtain = (x, z, length, ry) => f.at(x, 0, z, () => {
        const n = round(length / 21), pitch = length / n, m = max(2, round(length / 84)), bay = length / m;
        f.use(base, 'masonry').box(0, -8, 3, length, 24, 38, { taper: 1, taperZ: 0.88 }).use(stone, 'masonry').box(0, 10, 0, length, high - 10, 28);
        f.use(trim, 'ashlar').box(0, 36, 14.4, length, 3.4, 3).box(0, high, 2, length, 4, 38, { bottom: true });
        f.at(0, 0, 14, () => corbels(f, length, high - 1, trim, { pitch: 14, out: 7 }));
        f.use(stone, 'masonry').box(0, high + 3, 17, length, 9, 7).box(0, high + 3, -14.5, length, 7, 4); f.use(trim, 'ashlar').box(0, high + 10, -14.5, length, 2.4, 6);
        for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * pitch; f.use(stone, 'masonry').box(u, high + 11, 17, 12.5, 12, 7).use(trim, 'ashlar').box(u, high + 23, 17, 14.5, 3, 9); }
        for (let i = 0; i < m; i++) {
            const u = (i + 0.5 - m / 2) * bay;
            arch(f, u, 46, 14.4, 6, 26, trim, slit, { glow: 0, rim: 2, point: 0.4 });
            if (i) f.use(stone, 'masonry').box(u - bay / 2, -8, 17, 13, 78, 16, { taper: 1, taperZ: 0.5, dz: -4 });
            // Towards the court the walk stands on arches
            f.at(0, 0, -14, () => { for (const q of SIDES) arch(f, u + q * bay * 0.24, 4, 0.2, bay * 0.36, 60, trim, 0x5d5548, { glow: 0, rim: 3, point: 0.4 }); }, { ry: PI });
        }
    }, { ry });
    for (const s of SIDES) {
        curtain(s * 588, -248, 374, s * PI / 2); curtain(s * 588, 200, 392, s * PI / 2);
        curtain(s * 311, -470, 464, PI); curtain(s * 338, 440, 400, 0);
        for (const [x, z, r, h, roof] of [[582, -462, 47, 158, true], [582, 432, 47, 142, true], [590, -26, 38, 116, false]]) {
            k.tower(f, s * x, z, r, h, { roof, flag: roof });
            if (!roof) { banner(f, s * x, h + 2, z, KINGDOM, { h: 58, w: 22, ry: s > 0 ? 0 : PI }); f.at(s * (x - r * 0.92), 0, z, () => door(f, 0, 0.5, 20, 36, KINGDOM, { arch: 0.4, y: 0 }), { ry: -s * PI / 2 }); }
        }
    }
    // The gatehouse: two square towers and a guardroom over a vaulted passage
    f.at(0, 0, 440, () => {
        for (const s of SIDES) k.tower(f, s * 94, 0, 45, 148);
        f.use(stone, 'masonry').box(0, 96, 0, 112, 40, 58, { bottom: true });
        for (const s of SIDES) for (const q of SIDES) f.at(0, 0, q * 26, () => { f.use(trim, 'ashlar'); for (const o of [[[53, 60], [53, 98], [36, 98], [40, 84]], [[36, 98], [20, 98], [24, 93], [40, 84]]]) f.slab(o, 0, 9); }, { sx: s });
        f.use(trim, 'ashlar').box(0, 94, 0, 114, 4, 62, { bottom: true }).box(0, 134, 0, 114, 4, 62);
        for (const ry of [0, PI]) f.at(0, 0, 0, () => f.at(0, 0, 29, () => { for (const u of [-34, 34]) arch(f, u, 103, 0.5, 13, 26, trim, GLOW, { glow: 0.5 }); f.use(gold, 'metal'); emblem(f, KINGDOM, 0, 116, 2.4, 9); corbels(f, 112, 93, trim, { pitch: 14, out: 5 }); }), { ry });
        k.roof(f, 0, 136, 0, 112, 58, 48, { team: 0.4, size: 22 });
        // The raised portcullis shows its teeth under the vault
        f.use(0x3d3833, 'metal'); for (let i = -4; i <= 4; i++) f.box(i * 9, 86, 0, 2.6, 12, 2.6, { bottom: true }).cone(i * 9, 86, 0, 1.6, -7, { seg: 4 }); f.box(0, 90, 0, 80, 2.4, 2);
        for (const s of SIDES) { torch(f, s * 58, 30, 44, 24); f.vent(s * 58, 60, 44, 'torch', 2); wallBanner(f, s * 94, 86, 42.6, KINGDOM, 20, 52, 5); banner(f, s * 150, 0, 40, KINGDOM, { h: 92, w: 27, ry: s > 0 ? 0 : PI }); }
    });

    // ---- The great hall: a row of tall traceried windows over an arcade, under one steep roof
    const Z = -325, W = 560, D = 168, H = 134;
    k.wall(f, 0, Z, W, D, H);
    f.use(trim, 'ashlar').box(0, 64, Z, W + 6, 4, D + 6);
    f.faces(0, Z, W, D, (length, side) => {
        const n = 13, pitch = length / n, hidden = u => abs(u) > 232 || abs(u) < 76;
        for (let i = 0; i <= n; i++) {
            const u = -length / 2 + i * pitch; if (hidden(u)) continue;
            f.use(stone, 'masonry').box(u, -8, 9, 13, 90, 20, { taper: 1, taperZ: 0.72, dz: -2 }).box(u, 82, 6, 11, 38, 12, { taper: 1, taperZ: 0.4, dz: -3 }).use(trim, 'ashlar').box(u, 80, 8, 15, 4, 17);
        }
        for (let i = 0; i < n; i++) {
            const u = -length / 2 + (i + 0.5) * pitch; if (hidden(u)) continue;
            for (const q of SIDES) arch(f, u + q * 8.2, 73, 0.5, 12.5, 46, trim, GLOW, { glow: 0.55, point: 0.34, rim: 2.2 });
            if (side) arch(f, u, 20, 0.5, 13, 30, trim, GLOW, { glow: 0.4, point: 0.34, rim: 2.2 });
        }
        corbels(f, length, H - 10, trim, { pitch: 12, out: 5 });
    }, [0, 2]);
    k.roof(f, 0, H, Z, W, D, 124, { team: 0.4, size: 32 });
    // An open gallery along the court on either side of the porch, with a terrace on top
    for (const s of SIDES) {
        const x = s * 152, w = 158;
        f.use(cream, 'limestone').box(x, 50, -220, w, 12, 46, { bottom: true }).use(trim, 'ashlar').box(x, 62, -220, w + 5, 4, 50, { bottom: true });
        f.at(x, 0, -200, () => {
            for (let i = 0; i <= 4; i++) f.use(cream, 'limestone').lathe((i / 2 - 1) * (w / 2 - 6), -4, 0, [[7, 0], [7, 9], [4.4, 13], [4, 38], [7, 46], [7, 56]], { seg: 8 });
            for (let i = 0; i < 4; i++) for (const q of SIDES) f.at((i - 1.5) * (w - 12) / 4, 0, 0, () => { f.use(cream, 'limestone'); f.slab([[18, 34], [18, 52], [9, 52], [14, 43]], 0, 8); f.slab([[9, 52], [1, 52], [3, 49.6], [14, 43]], 0, 8); }, { sx: q });
            f.use(trim, 'limestone').box(0, 78, 0, w + 4, 3.4, 5); for (let i = 0; i < 16; i++) f.box((i - 7.5) * w / 16, 66, 0, 3, 12, 3);
        });
        f.use(slit, 'limestone').box(x, 0, -239, w, 50, 2);
    }
    // A great wing across each end of the hall: the same proud gable, with hanging turrets, to the court and to the back
    for (const s of SIDES) {
        k.wall(f, s * 294, -300, 116, 240, H); f.use(trim, 'ashlar').box(s * 294, 64, -300, 122, 4, 246);
        k.roof(f, s * 294, H, -300, 116, 240, 138, { turn: true, gable: stone, team: 0.4, size: 30 });
        for (const ry of [0, PI]) f.at(s * 294, 0, -300, () => f.at(0, 0, 120, () => {
            for (const q of SIDES) { arch(f, q * 21, 14, 0.5, 22, 40, trim, GLOW, { glow: 0.5, rim: 3 }); arch(f, q * 21, 74, 0.5, 22, 46, trim, GLOW, { glow: 0.6, rim: 3 }); arch(f, q * 17, H + 12, 0.8, 11, 28, trim, GLOW, { glow: 0.5 }); f.use(stone, 'masonry').box(q * 46, -8, 6, 14, 84, 16, { taper: 1, taperZ: 0.6, dz: -3 }); }
            rose(f, 0, H + 60, 1, 16, trim, 0xfff0d2); arch(f, 0, H + 86, 0.8, 9, 22, trim, GLOW, { glow: 0.5 }); wallBanner(f, 0, 118, 3, KINGDOM, 15, 60, 4);
            for (const q of SIDES) f.at(q * 58, 0, 0, () => { f.use(cream, 'limestone').lathe(0, 74, 0, [[1, 0], [7, 12], [14, 28], [14, 94], [16, 98]], { seg: 8, sharp: true }); steeple(f, 0, 171, 0, 18, 62); f.ringOf(8, 13.2, () => f.at(0, 122, 0, () => arch(f, 0, 0, 0, 5, 22, trim, GLOW, { rim: 1.4, glow: 0.5 }), { ry: PI / 2 }), PI / 8); });
        }), { ry });
        f.at(s * 352, 0, -300, () => { for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 54; for (const [y, h] of [[16, 36], [76, 40]]) arch(f, u, y, 0.5, 18, h, trim, GLOW, { glow: 0.5 }); } }, { ry: s * PI / 2 });
    }
    // Stone dormers with stepped gables of their own, on both slopes
    for (const u of [-192, -128, 128, 192]) for (const ry of [0, PI]) f.at(0, H, Z, () => {
        const z = D / 2 - 12;
        f.use(cream, 'limestone').box(u, -4, z, 34, 50, 34).use(KINGDOM.roof, 'scales', { team: 0.5 }).gable(u, 46, z - 14, 32, 30, 54, { turn: true, over: 1, thick: 3 });
        stepped(f, u, 46, z + 15, 34, 27, { steps: 4, thick: 6, stone: cream, surface: 'limestone' });
        for (const q of SIDES) sash(f, u + q * 7, 12, z + 17.2, 10, 26, KINGDOM.timber, GLOW, { glow: 0.55 });
    }, { ry });
    for (const [x, q] of [[-160, -1], [160, -1], [-160, 1], [160, 1]]) stack(f, x, Z + q * 26, 226, 44, 0xa9785a, 'brick', 17);

    // The porch to the court and the state front to the back: two storeys, a rose and a stepped gable each
    const front = (z, d, out, deep) => f.at(0, 0, z, () => {
        k.wall(f, 0, 0, 132, d, 104); f.use(trim, 'ashlar').box(0, 92, 0, 140, 5, d + 8);
        k.roof(f, 0, 104, 0, 132, d + deep, 88, { turn: true, gable: stone, team: 0.4 });
        f.at(0, 0, d / 2, () => {
            door(f, 0, 0, 46, 58, KINGDOM, { arch: 0.4, frame: 7, y: out });
            for (const q of SIDES) { arch(f, q * 44, out + 8, 0.6, 14, 44, trim, GLOW, { glow: 0.6 }); f.use(0xf0e8d6, 'limestone').lathe(q * 30, out, 5, [[5, 0], [3.4, 5], [3, 46], [5.6, 52]], { seg: 10 }); f.use(stone, 'masonry').box(q * 64, -8, 4, 13, 98, 18, { taper: 1, taperZ: 0.5, dz: -4 }).use(trim, 'limestone').cone(q * 64, 90, 3, 6, 26, { seg: 4 }); }
        });
        f.at(0, 0, (d + deep) / 2, () => { rose(f, 0, 126, 1, 17, trim, 0xfff0d2); arch(f, 0, 154, 1, 9, 20, trim, GLOW, { glow: 0.5 }); f.use(gold, 'metal'); emblem(f, KINGDOM, 0, 100, 2.5, 8); });
    });
    front(-208, 66, 26, 0); stairs(f, 78, 26, 0xd6ccb5, 'ashlar', { z0: -174, z1: -106, n: 8, rail: trim });
    f.at(0, 0, 0, () => { front(452, 82, 14, 0); stairs(f, 74, 14, 0xd6ccb5, 'ashlar', { z0: 494, z1: 514, n: 3, rail: trim }); }, { ry: PI });
    for (const s of SIDES) f.at(s * 78, 0, -484, () => { f.use(cream, 'limestone').cyl(0, -8, 0, 15, 146, { seg: 8, smooth: false, from: PI / 8 }).use(trim, 'ashlar').cyl(0, 60, 0, 17, 4, { seg: 8, smooth: false, from: PI / 8 }).cyl(0, 134, 0, 18, 6, { seg: 8, smooth: false, from: PI / 8 }); steeple(f, 0, 140, 0, 19, 64); f.ringOf(8, 13.8, () => { for (const y of [34, 96]) f.at(0, y, 0, () => arch(f, 0, 0, 0, 5, 20, trim, GLOW, { rim: 1.4, glow: 0.5 }), { ry: PI / 2 }); }, PI / 8); });

    // The belfry rises from the middle of the hall, as over the cloth halls of Flanders. Two square storeys, a gallery with four turrets, an open
    // eight-sided bell chamber and a leaded spire.
    f.at(0, 34, -300, () => {
        const w = 108, a = w / 2;
        f.use(base, 'masonry').box(0, -42, 0, w + 16, 68, w + 16, { taper: 0.95 }).use(stone, 'masonry').box(0, 20, 0, w, 232, w);
        for (const p of SIDES) for (const q of SIDES) { f.use(stone, 'ashlar').box(p * a, -8, q * a, 24, 110, 24, { taper: 0.9 }).box(p * (a - 1), 100, q * (a - 1), 19, 90, 19, { taper: 0.9 }).box(p * (a - 2), 188, q * (a - 2), 15, 60, 15).use(trim, 'ashlar').box(p * a, 101, q * a, 25, 4, 25).box(p * (a - 1), 189, q * (a - 1), 20, 4, 20); }
        f.use(trim, 'ashlar').box(0, 166, 0, w + 7, 5, w + 7);
        f.faces(0, 0, w, w, () => {
            for (const q of SIDES) { arch(f, q * 17, 100, 0.5, 18, 58, trim, GLOW, { glow: 0.55, rim: 3 }); arch(f, q * 27, 180, 0.5, 12, 48, trim, GLOW, { glow: 0.5 }); }
            // The town clock with its golden sun
            f.at(0, 208, 1, () => { f.use(0x25585f, 'glaze', { team: 0.6 }).cyl(0, 0, 0, 16, 2, { seg: 24 }).use(gold, 'metal').cyl(0, 0, 0, 17.4, 2.6, { seg: 24, cap: false }).cyl(0, 2, 0, 4, 1.4, { seg: 10 }); for (let i = 0; i < 12; i++) f.at(0, 2, 0, () => f.box(0, 0, 11, i % 3 ? 1.2 : 2, 0.8, 5), { ry: i * PI / 6 }); }, { rx: PI / 2 });
            corbels(f, w + 8, 236, trim, { pitch: 10, out: 9 });
        });
        f.use(trim, 'ashlar').box(0, 246, 0, w + 20, 7, w + 20, { bottom: true });
        f.faces(0, 0, w + 16, w + 16, length => { f.use(trim, 'limestone').box(0, 270, 0, length, 4, 5); for (let i = 0; i < 12; i++) f.box((i - 5.5) * length / 12, 253, 0, 3, 17, 3); });
        for (const p of SIDES) for (const q of SIDES) f.at(p * (a + 5), 0, q * (a + 5), () => {
            f.use(cream, 'limestone').lathe(0, 216, 0, [[1, 0], [6, 10], [13, 26], [13, 78], [15, 82]], { seg: 8, sharp: true }); steeple(f, 0, 298, 0, 17, 54);
            f.ringOf(4, 12.4, () => f.at(0, 268, 0, () => arch(f, 0, 0, 0, 5, 20, trim, GLOW, { rim: 1.4, glow: 0.5 }), { ry: PI / 2 }), PI / 8);
        });
        f.use(cream, 'limestone').cyl(0, 250, 0, 46, 26, { seg: 8, smooth: false, from: PI / 8 }).use(slit, 'limestone').cyl(0, 276, 0, 29, 82, { seg: 8, smooth: false, from: PI / 8 });
        f.ringOf(8, 40, () => { f.use(cream, 'limestone').box(0, 274, 0, 12, 86, 11).use(trim, 'ashlar').cone(5, 356, 0, 5, 26, { seg: 4 }); }, PI / 8);
        f.ringOf(8, 40, () => f.at(0, 338, 0, () => { f.use(cream, 'limestone'); for (const q of SIDES) f.at(0, 0, 0, () => f.slab([[17, 20], [0, 20], [0, 15], [7, 11], [12, 0], [17, 0]], 0, 8), { sx: q }); }, { ry: PI / 2 }));
        f.use(0x9a6c36, 'bronze'); for (const q of SIDES) f.lathe(0, 296, q * 33, [[9, 0], [6, 5], [4.6, 15], [0, 18]], { seg: 10 }).lathe(q * 33, 296, 0, [[9, 0], [6, 5], [4.6, 15], [0, 18]], { seg: 10 });
        f.use(trim, 'ashlar').cyl(0, 356, 0, 47, 6, { seg: 8, smooth: false, from: PI / 8, bottom: true });
        steeple(f, 0, 362, 0, 46, 148, { bell: 0.56, hex: 0x4a7f80, team: 0.3 }); pennant(f, 0, 520, 0, KINGDOM, 26, 1.3);
    });

    // ---- The chapel: a tall nave with an eight-sided choir towards the court, held up by flying buttresses
    f.at(0, 0, -60, () => {
        const cx = 450;
        k.wall(f, cx, -146, 92, 336, 98); k.roof(f, cx, 98, -146, 92, 336, 88, { turn: true, gable: stone, team: 0.4 });
        f.use(stone, 'masonry').cyl(cx, -8, 24, 52, 106, { seg: 8, smooth: false, from: PI / 8 }).use(trim, 'ashlar').cyl(cx, 94, 24, 55, 6, { seg: 8, smooth: false, from: PI / 8 }); steeple(f, cx, 99, 24, 60, 88, { bell: 0.72 });
        f.at(cx, 0, 24, () => f.ringOf(8, 48.4, i => { if (i > 4) return; f.at(0, 0, 0, () => arch(f, 0, 26, 0, 17, 58, trim, [0x9fd0e8, 0xf0b45c, 0xe8855a][i % 3], { glow: 0.65, rim: 3 }), { ry: PI / 2 }); }));
        f.at(cx, 0, 24, () => f.ringOf(8, 53, i => { if (i > 4) return; f.use(stone, 'masonry').box(3, -8, 0, 20, 78, 12, { taper: 0.6, taperZ: 1, dx: -4 }).use(trim, 'limestone').cone(3, 68, 0, 7, 28, { seg: 4 }); }, -PI / 8));
        f.faces(cx, -146, 92, 336, length => {
            const n = 6, pitch = (length - 30) / n;
            for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * pitch; arch(f, u, 28, 0.5, 22, 60, trim, [0x9fd0e8, 0xf0b45c, 0xe8855a][i % 3], { glow: 0.62, rim: 3 }); f.use(0x7d7466, 'limestone').box(u, 28, 2.4, 1.6, 44, 1.6); }
            for (let i = 0; i <= n; i++) {
                const u = (i - n / 2) * pitch;
                f.use(stone, 'masonry').box(u, -8, 38, 14, 84, 18, { taper: 0.9 }).use(trim, 'limestone').box(u, 75, 38, 17, 4, 21).box(u, 79, 38, 10, 12, 10).cone(u, 91, 38, 7, 26, { seg: 4 });
                const bend = [[u, 66, 31], [u, 79, 22], [u, 87, 11], [u, 91, 0]]; f.use(cream, 'limestone'); for (let j = 1; j < 4; j++) f.bar(bend[j - 1], bend[j], 7, 8);
                f.use(stone, 'masonry').box(u, -8, 3, 11, 100, 7);
            }
        }, [1, 3]);
        f.at(cx, 0, -314, () => { rose(f, 0, 118, 1, 18, trim, 0xf3edff); for (const q of SIDES) arch(f, q * 26, 60, 0.5, 13, 32, trim, 0x9fd0e8, { glow: 0.5 }); }, { ry: PI });
        f.use(KINGDOM.timber, 'planks').cyl(cx, 182, -70, 8, 20, { seg: 8, smooth: false }); steeple(f, cx, 200, -70, 12, 66);
        // The vestry fills the corner behind it
        k.wall(f, cx, -354, 176, 78, 52); k.roof(f, cx, 52, -354, 176, 78, 52, { gable: stone, team: 0.4 });
    });

    // ---- The gallery of guests: stone arches below, oak frame and plaster above, under red tile
    const lodge = (gx, z, length, face) => {
        const n = round(length / 41);
        k.wall(f, gx, z, 86, length, 44); k.timbered(f, gx, 44, z, 96, length + 8, 32); k.roof(f, gx, 76, z, 96, length + 8, 70, { turn: true, tile: KINGDOM.tile, surface: 'tile', team: 0.04, dormers: round(length / 66) });
        f.at(gx + face * 43, 0, z, () => { for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * 40; arch(f, u, 0, 1, 27, 36, trim, slit, { glow: 0, point: 0.36, rim: 4 }); f.use(trim, 'limestone').box(u + 20, -4, 4, 8, 38, 8, { taper: 0.8 }); } }, { ry: face * PI / 2 });
        f.at(gx - face * 43, 0, z, () => { for (let i = 0; i < n; i++) arch(f, (i + 0.5 - n / 2) * 40, 14, 0.5, 12, 21, trim, GLOW, { glow: 0.45 }); }, { ry: -face * PI / 2 });
        for (const q of SIDES) { const u = z + q * length * 0.32; f.use(0xa9785a, 'brick').box(gx - face * 14, 108, u, 18, 66, 18); stack(f, gx - face * 14, u, 174, 18, 0xa9785a, 'brick', 16); }
    };
    lodge(-506, -200, 330, 1); lodge(506, 238, 236, -1);

    // ---- The kitchen, all chimneys, like the one at the abbey of Fontevraud
    f.at(-490, 0, 54, () => {
        f.use(base, 'masonry').cyl(0, -8, 0, 53, 18, { seg: 16 }).use(stone, 'masonry').cyl(0, 0, 0, 46, 62, { seg: 16 }).use(trim, 'ashlar').cyl(0, 59, 0, 50, 5, { seg: 16 });
        const roof = (r, y, h, x = 0, z = 0) => { f.use(0xb3a88f, 'scales').lathe(x, y, z, [[r, 0], [r * 0.72, h * 0.34], [r * 0.4, h * 0.72], [r * 0.24, h]], { seg: 16, repeats: max(2, round(r / 9)) }); };
        f.ringOf(8, 46, i => { f.use(stone, 'masonry').cyl(0, -8, 0, 15, 48, { seg: 10 }).use(trim, 'ashlar').cyl(0, 38, 0, 17, 4, { seg: 10 }); roof(17, 41, 30); f.use(trim, 'limestone').cyl(0, 70, 0, 4, 14, { seg: 8 }).cone(0, 86, 0, 5.4, 9, { seg: 8 }); if (i % 2) f.at(14.6, 10, 0, () => arch(f, 0, 0, 0, 7, 18, trim, 0xff9a4a, { glow: 0.8, rim: 1.6 }), { ry: PI / 2 }); }, PI / 8);
        roof(50, 63, 84);
        f.use(trim, 'limestone').cyl(0, 144, 0, 13, 34, { seg: 8, smooth: false });
        f.assembly(() => { f.use(0x231f1d, 'brick').cyl(0, 178, 0, 11, 9, { seg: 8, smooth: false }).use(trim, 'limestone').cyl(0, 187, 0, 14, 4, { seg: 8, smooth: false, bottom: true }).cone(0, 191, 0, 12, 24, { seg: 8, smooth: false }); f.vent(0, 194, 0, 'smoke', 5); });
    });
    logPile(f, -410, 34, 44, 1.4, 3); barrel(f, -412, 72, 9, 20); barrel(f, -416, 92, 9, 20);

    // ---- The court: four flower beds round the fountain, and an orchard along the left wall
    for (const s of SIDES) for (const z of [46, 234]) {
        hedges(f, s * 212, z, 170, 108); garden(f, s * 212, z - 28, 146, 36, [0xb03a4c, 0x5d8236]); garden(f, s * 212, z + 28, 146, 36, [0xe0c24a, 0x5d8236]);
        tree(f, s * 212, z, 'round', 1.05); for (const p of SIDES) for (const q of SIDES) tree(f, s * 212 + p * 74, z + q * 43, 'round', 0.42);
    }
    f.use(0x6f8c42, 'turf').box(-486, -4, 268, 150, 8, 220); hedges(f, -486, 268, 156, 226); for (const x of [-526, -446]) for (const z of [196, 268, 340]) tree(f, x, z, z === 268 ? 'plum' : 'round', 1);
    for (const s of SIDES) { const x = s * 70; f.use(trim, 'limestone').box(x, -4, 330, 30, 20, 30).box(x, 16, 330, 34, 4, 34).guest('statue:mount', x, 20, 330, { ry: s * PI / 2, s: 1 }); }
    f.at(0, 0, 45, () => { fountain(f, 0xe6decb, 'limestone'); f.guest('statue:elite', 0, 63, 95, { s: 0.95 }); });
}

// ------------------------------------------------------------- Shamsar: brick dome of Kashan, stone terraces of Midyat

// Ground: one wide front along the back with the great arch in its middle, a terraced stone mansion down
// each side, a stepped garden court in front of the arch, and a low arcaded wall with a domed gatehouse at each corner.
export function emiratePalace(f, { e, EMIRATE, arch }) {
    const pale = 0xf3e6c8, gold = EMIRATE.gold, water = 0x2f97a8, green = EMIRATE.dome, brick = 0xdcb37e, honey = 0xe9c890, carved = 0xf4dfb4, shade = 0x6b5138;
    f.use(0xe0c795, 'sandstone').box(0, -5, 30, 716, 8.4, 450); f.use(pale, 'flagstone').box(0, -5, 222, 190, 9.2, 130);
    // A tall blind arch with a lit window in it
    const bay = (u, y, w, h, i = 0, rim = 3) => { arch(f, u, y, 0.4, w, h, carved, shade, { glow: 0, rim, point: 0.42, surface: 'sandstone' }); arch(f, u, y + 3, 5.6, w * 0.46, h * 0.62, carved, i % 3 === 1 ? 0xffc777 : 0x9fd6a0, { glow: 0.5, rim: 1.6, point: 0.42, surface: 'sandstone' }); };

    // The wide front: two rows of arches under one roof
    f.use(brick, 'brick').box(0, -8, -288, 700, 108, 192); f.use(EMIRATE.stone, 'sandstone').box(0, -8, -288, 708, 18, 200);
    f.use(carved, 'limestone').box(0, 51, -288, 705, 4, 197).box(0, 97, -288, 706, 5, 198); f.use(0xe6cf9f, 'flagstone').box(0, 100, -288, 690, 3, 182);
    f.use(brick, 'brick'); for (const z of [-383, -194]) f.box(0, 100, z, 702, 11, 6); f.use(carved, 'limestone'); for (const z of [-383, -194]) f.box(0, 111, z, 705, 3, 9);
    f.at(0, 0, -192, () => {
        for (const s of SIDES) for (let i = 0; i < 5; i++) { const u = s * (120 + i * 50); bay(u, 10, 36, 38, i); bay(u, 58, 36, 35, i + 1); f.use(green, 'glaze', { team: 0.55 }).box(u, 53, 1.5, 34, 2.4, 3); f.use(brick, 'brick').box(u + s * 25, 4, 1.5, 6, 94, 5); }
        for (const s of SIDES) for (let i = 0; i < 9; i++) f.use(i % 2 ? green : 0x2f97a8, 'glaze', { team: i % 2 ? 0.55 : 0 }).box(s * (112 + i * 26), 102.6, 3.2, 15, 5, 1.2);
    });
    // The back is a front of its own: the same two rows of arches, a tiled frieze, and in the middle the
    // eight-sided bay of the prayer room under a small green dome, with a garden door on either side
    f.at(0, 0, -384, () => {
        for (const s of SIDES) for (let i = 0; i < 6; i++) {
            const u = s * (92 + i * 48); if (i) bay(u, 10, 34, 38, i); else door(f, u, 1, 30, 44, EMIRATE, { arch: 0.42, frame: 6 });
            bay(u, 58, 34, 35, i + 1); f.use(green, 'glaze', { team: 0.55 }).box(u, 53, 1.5, 32, 2.4, 3); f.use(brick, 'brick').box(u + s * 24, 4, 1.5, 6, 94, 5);
        }
        for (const s of SIDES) for (let i = 0; i < 11; i++) f.use(i % 2 ? green : 0x2f97a8, 'glaze', { team: i % 2 ? 0.55 : 0 }).box(s * (76 + i * 25), 102.6, 3.2, 15, 5, 1.2);
        f.use(EMIRATE.stone, 'sandstone').cyl(0, -8, 0, 62, 18, { seg: 8, smooth: false, from: PI / 8 }).use(brick, 'brick').cyl(0, 6, 0, 57, 108, { seg: 8, smooth: false, from: PI / 8 }).use(carved, 'limestone').cyl(0, 52, 0, 59, 4, { seg: 8, smooth: false, from: PI / 8 }).cyl(0, 112, 0, 61, 6, { seg: 8, smooth: false, from: PI / 8, bottom: true });
        f.ringOf(8, 52.9, () => f.at(0, 0, 0, () => { arch(f, 0, 12, 0, 24, 36, carved, 0x9fd6a0, { glow: 0.5, rim: 3, point: 0.42, surface: 'sandstone' }); arch(f, 0, 62, 0, 28, 42, green, 0xffc777, { glow: 0.55, rim: 3, point: 0.42, surface: 'glaze' }); }, { ry: PI / 2 }));
        ribbed(f, 0, 118, 0, 48, { colour: green, team: 0.55 });
    }, { ry: PI });
    // The narrow ends of the front, where they show above the mansions, and the back of the great arch
    f.at(0, 0, -191, () => { for (const u of [-66, 0, 66]) arch(f, u, 116, 0.4, 38, 46, carved, 0xb08a58, { glow: 0, rim: 3, point: 0.42, surface: 'sandstone' }); e.inlay(f, 0, 170, 0.9, 180, 10); }, { ry: PI });

    // Over the prayer room an eight-sided drum of open arches and one huge plain brick dome
    f.use(brick, 'brick').cyl(0, 98, -290, 98, 14, { seg: 8, smooth: false, from: PI / 8 }).cyl(0, 110, -290, 92, 48, { seg: 8, smooth: false, from: PI / 8 }).use(carved, 'limestone').cyl(0, 156, -290, 95, 5, { seg: 8, smooth: false, from: PI / 8, bottom: true });
    f.at(0, 0, -290, () => { f.ringOf(8, 85.4, i => f.at(0, 0, 0, () => { arch(f, 0, 115, 0, 38, 36, carved, 0x33281f, { glow: 0, rim: 3, point: 0.42, surface: 'sandstone' }); for (const q of SIDES) arch(f, q * 27, 117, 0, 8, 28, green, i % 2 ? 0xffc777 : 0x9fd6a0, { glow: 0.5, rim: 1.6, surface: 'glaze' }); }, { ry: PI / 2 })); });
    brickDome(f, 0, 161, -290, 84, { brick: 0xd9a468, tile: green, second: 0x2a8f9e, gold });
    // Wind towers and small carved domes on the roof to either side
    for (const s of SIDES) { e.minaret(f, s * 176, -306, 21, 128, 100); e.dome(f, s * 262, 100, -290, 34, { drum: 0.42, colour: honey, surface: 'sandstone', team: 0.03 }); }

    // The great arch: a deep pointed vault in a tall brick frame, with a slim tiled minaret on each shoulder
    const F = -146, a = 50, top = 160, high = 184;
    for (const s of SIDES) { f.use(brick, 'brick').box(s * 74, -8, -168, 46, high + 8, 44); for (const [y, h] of [[16, 40], [66, 40], [116, 40]]) f.at(s * 74, 0, F, () => { arch(f, 0, y, 0.4, 20, h, carved, 0xb08a58, { glow: 0, rim: 2.4, point: 0.42, surface: 'sandstone' }); e.inlay(f, 0, y + 6, 6, 11, 22); }); }
    f.use(brick, 'brick').box(0, top, -168, 104, high - top, 44);
    f.at(0, 0, F - 5, () => {
        const curve = [[a, 94], [a * 0.97, 108], [a * 0.84, 124], [a * 0.6, 138], [a * 0.3, 149], [0, 157]].reverse(), corner = [a + 2, top + 1], fan = [[0, top + 1], ...curve];
        for (const s of SIDES) f.at(0, 0, 0, () => { f.use(0x3a9aa4, 'mosaic'); for (let i = 0; i < fan.length - 1; i++) f.slab([corner, fan[i], fan[i + 1]], 0, 5); f.use(green, 'glaze', { team: 0.55 }); for (let i = 1; i < curve.length; i++) f.bar([...curve[i - 1], 5.6], [...curve[i], 5.6], 3.6, 2.6); f.bar([a, 14, 5.6], [a, 94, 5.6], 3.6, 2.6); }, { sx: s });
    });
    // Inside the vault: steps of small cells closing towards the top, a gallery and the door
    f.use(0xdcd6c8, 'mosaic').box(0, 10, -187, 102, 150, 4);
    for (let j = 0; j < 5; j++) { const y = 94 + j * 13, w = 100 - j * 16; for (let i = 0, n = 7 - j; i < n; i++) { const u = (i - (n - 1) / 2) * w / n; f.use(j % 2 ? pale : 0xe9d3a4, 'limestone').ball(u, y, -181 + j * 5, w / n * 0.52, { sy: 1.3, seg: 7, rings: 3, half: true }).box(u, y - 5, -181 + j * 5, w / n * 0.9, 6, 7); } }
    door(f, 0, -184, 46, 62, EMIRATE, { arch: 0.42, frame: 7, y: 15 });
    for (const s of SIDES) f.at(s * a, 0, -168, () => arch(f, 0, 30, 0.4, 16, 40, green, 0xffc873, { glow: 0.65, surface: 'glaze', point: 0.45 }), { ry: -s * PI / 2 });
    e.inlay(f, 0, 165, F + 0.9, 188, 13); f.use(carved, 'limestone').box(0, high, -168, 200, 5, 50).use(brick, 'brick').box(0, high + 5, -168, 194, 7, 44).use(carved, 'limestone').box(0, high + 12, -168, 198, 3, 48);
    for (const s of SIDES) slimMinaret(f, s * 80, high + 14, -168, 11, 118, { brick, tile: green, second: 0x2a8f9e, trim: carved, wood: EMIRATE.timber, gold });
    f.use(pale, 'sandstone').box(0, -4, -160, 100, 19, 60); stairs(f, 98, 15, pale, 'sandstone', { z0: -134, z1: -100, n: 5, rail: EMIRATE.trim });
    f.use(gold, 'metal'); emblem(f, EMIRATE, 0, 208, -146, 11);

    // One floor of a stone mansion: carved bands, pairs of arched windows, a plain parapet round the terrace
    const floor = (x, y, z, w, d, h, wide = 40) => {
        f.use(honey, 'ashlar').box(x, y - (y ? 0 : 8), z, w, h + (y ? 0 : 8), d); if (!y) f.use(EMIRATE.stone, 'sandstone').box(x, -8, z, w + 8, 16, d + 8);
        f.use(carved, 'limestone').box(x, y + h - 5, z, w + 7, 5, d + 7); f.use(0xe6cf9f, 'flagstone').box(x, y + h, z, w, 2, d);
        for (const q of SIDES) { f.use(honey, 'ashlar').box(x + q * (w / 2 - 1), y + h, z, 5, 11, d + 3).box(x, y + h, z + q * (d / 2 - 1), w + 3, 11, 5).use(carved, 'limestone').box(x + q * (w / 2 - 1), y + h + 11, z, 7, 2.6, d + 6).box(x, y + h + 11, z + q * (d / 2 - 1), w + 6, 2.6, 7); }
        f.faces(x, z, w, d, (length, side) => {
                        corbels(f, length, y + h - 9, carved, { pitch: 9, out: 3.5 });
            const n = max(1, round((length - 10) / wide)), pitch = (length - 10) / n;
            for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * pitch; bay(u, y + 7, pitch * 0.62, h * 0.62, i, 2.6); f.use(carved, 'limestone').box(u, y + 4, 2, pitch * 0.8, 2.6, 6); }
        });
    };
    // An outside stair against a wall, climbing along x
    const flight = (x0, x1, y0, y1, z, d = 20) => { const n = round((y1 - y0) / 6); for (let i = 0; i < n; i++) { const u = x0 + (x1 - x0) * (i + 0.5) / n; f.use(carved, 'sandstone').box(u, y0 - 3, z, abs(x1 - x0) / n + 0.4, (y1 - y0) * (i + 1) / n + 3, d); } f.use(honey, 'ashlar').bar([x0, y0 + 8, z + d / 2], [x1, y1 + 8, z + d / 2], 4, 5); };
    for (const s of SIDES) {
        // Three floors, each set back from the one below, so every roof is the terrace of the next
        floor(s * 438, 0, -127, 172, 514, 52, 46); floor(s * 450, 52, -184, 144, 396, 46); floor(s * 460, 98, -262, 120, 236, 42);
        flight(s * 362, s * 432, 0, 52, 142); flight(s * 392, s * 442, 54, 98, 26, 18);
        e.dome(f, s * 460, 140, -290, 44, { drum: 0.5, colour: honey, surface: 'sandstone', team: 0.03 }); e.dome(f, s * 460, 140, -188, 24, { drum: 0.45, team: 0.55 });
        // A stone balcony on carved brackets, over the court
        for (const z of [-150, 0]) f.at(s * 352, 0, z, () => { f.use(carved, 'limestone'); for (const u of [-18, 0, 18]) f.box(u, 40, 5, 5, 14, 14, { taper: 1, taperZ: 0.5 }); f.box(0, 54, 7, 52, 4, 22, { bottom: true }).box(0, 58, 16, 52, 11, 3); for (const q of SIDES) f.box(q * 25, 58, 8, 3, 11, 18); }, { ry: -s * PI / 2 });
        // Life on the terraces: pots, rugs, a sunshade
        for (const [x, y, z] of [[372, 54, 112], [384, 54, 104], [398, 100, -8], [410, 100, -2]]) e.jar(f, s * x, y, z, 0.9);
        f.use(0xb5432e, 'damask').box(s * 466, 54, 72, 60, 1.6, 62).use(gold, 'damask').box(s * 466, 54.8, 72, 46, 1.6, 48); f.use(0x8a3a2c, 'damask').box(s * 474, 100, -100, 58, 1.6, 38).use(green, 'damask', { team: 0.5 }).box(s * 474, 100.8, -100, 46, 1.6, 27);
        f.at(s * 466, 54, 72, () => { f.use(EMIRATE.timber, 'planks'); for (const p of SIDES) for (const q of SIDES) f.cyl(p * 32, 0, q * 30, 1.8, 36, { seg: 5 }); f.use(0xd9d0b4, 'cloth', { team: 0.75 }).quad([-34, 36, 32], [34, 36, 32], [34, 40, 0], [-34, 40, 0], true).quad([-34, 40, 0], [34, 40, 0], [34, 36, -32], [-34, 36, -32], true); });
        // Domed gatehouse at the front corner
        floor(s * 466, 0, 212, 100, 92, 58, 44); e.dome(f, s * 466, 58, 212, 36, { drum: 0.55, team: 0.6 });
        // Low arcaded wall to the way in, ending in a carved pier under a small dome
        f.use(honey, 'ashlar').box(s * 270, -8, 250, 292, 40, 16).use(carved, 'limestone').box(s * 270, 32, 250, 296, 4, 21); for (const ry of [0, PI]) f.at(s * 270, 0, 250, () => f.at(0, 0, 8, () => { for (let i = 0; i < 8; i++) arch(f, (i - 3.5) * 36, 3, 0.4, 20, 22, carved, shade, { glow: 0, rim: 2, point: 0.42, surface: 'sandstone' }); }), { ry });
        f.use(honey, 'ashlar').box(s * 114, -8, 250, 32, 84, 32).use(carved, 'limestone').box(s * 114, 40, 250, 35, 4, 35).box(s * 114, 74, 250, 38, 5, 38); f.faces(s * 114, 250, 32, 32, () => arch(f, 0, 12, 0.4, 14, 24, green, 0xffc777, { glow: 0.6, rim: 2, surface: 'glaze' })); f.at(s * 114, 79, 250, () => ribbed(f, 0, 0, 0, 15, { colour: green, team: 0.65 }));
        // Palms and flowers in a raised bed
        f.use(carved, 'sandstone').box(s * 327, -4, 40, 46, 14, 172).use(0x6b8a3c, 'turf').box(s * 327, 0, 40, 36, 11.4, 162); f.at(0, 10, 0, () => garden(f, s * 327, 40, 28, 148, [0xd2527a, 0x5d8236, 0xe8a63a])); for (const z of [-26, 104]) tree(f, s * 322, z, 'palm', 1.25); tree(f, s * 327, 40, 'cypress', 0.9);
        banner(f, s * 78, 0, 288, EMIRATE, { h: 92, w: 27, ry: s > 0 ? 0 : PI }); torch(f, s * 118, 0, -100, 42); f.vent(s * 118, 48, -100, 'torch', 2);
        for (const [i, x] of [300, 318, 308].entries()) e.jar(f, s * x, 0, 206 + i * 12, 1.25 - i * 0.2);
    }

    // The garden court: a rim of steps, arches on its inner side, and below them trees round a pool
    f.at(0, 0, 40, () => {
        for (const [w, d, y] of [[312, 212, 8], [292, 192, 16]]) for (const q of SIDES) f.use(carved, 'sandstone').box(0, -4, q * (d / 2 - 10), w, y + 4, 20).box(q * (w / 2 - 10), -4, 0, 20, y + 4, d - 40);
        for (const q of SIDES) f.use(honey, 'ashlar').box(0, -4, q * 80, 272, 31, 8).box(q * 132, -4, 0, 8, 31, 152).use(green, 'glaze', { team: 0.55 }).box(0, 27, q * 80, 275, 2.4, 11).box(q * 132, 27, 0, 11, 2.4, 152);
        f.use(0x6b8a3c, 'turf').box(0, -4, 0, 256, 9, 152); f.use(pale, 'flagstone').box(0, -4, 0, 256, 10, 16).box(0, -4, 0, 16, 10, 152);
        for (const [x, z, length, ry] of [[0, -76, 256, 0], [0, 76, 256, PI], [-128, 0, 152, PI / 2], [128, 0, 152, -PI / 2]]) f.at(x, 0, z, () => { const n = round(length / 21); for (let i = 0; i < n; i++) arch(f, (i + 0.5 - n / 2) * length / n, 5, 0.3, 12, 17, carved, shade, { glow: 0, rim: 1.6, point: 0.42, surface: 'sandstone' }); }, { ry });
        f.use(carved, 'limestone').box(0, -4, 0, 112, 14, 72).use(water, 'glaze', { detail: DETAIL.pool }).box(0, 0, 0, 100, 11.4, 60);
        for (const p of SIDES) for (const q of SIDES) { f.at(0, 4, 0, () => garden(f, p * 92, q * 48, 54, 40, q > 0 ? [0xe8d9a0, 0x5d8236, 0xc9502e] : [0xd2527a, 0x5d8236, 0xe8a63a])); tree(f, p * 100, q * 50, 'round', 0.72); }
        f.at(0, 6, 0, () => f.at(0, 0, -57, () => { fountain(f, pale, 'sandstone', water); f.use(gold, 'metal').lathe(0, 63, 95, [[5, 0], [3, 5], [6.8, 10], [4, 15], [0, 24]], { seg: 12 }); }), { s: 0.6 });
    });
    beast(f, -258, 316, 'camel', 0.7, 1.1); beast(f, 262, 314, 'camel', 2.4, 1.1);
}

// ------------------------------------------------------------- Ferrgard: a fortress palace built square round its great tower

// Ground: a rectangle of halls with a tower at every corner and a middle hall in each long side, a gatehouse in
// front, and on a podium across the back the throne hall with a tower of four storeys, the same on all four sides.
export function ironPalace(f, { r, IRON, arch }) {
    const stone = IRON.stone, pale = 0xa7a49c, gold = IRON.gold, dark = 0x33373b, ember = 0xff8a34;
    paving(f, 0, 0, 1090, 880, 0x837d73, 'cobble', 2); f.use(0xb3ada0, 'flagstone').box(0, -5, 170, 128, 8.6, 540).box(0, -5, 110, 720, 8.4, 60);
    for (const s of SIDES) f.use(0x6c675f, 'flagstone').box(s * 230, -5, 226, 250, 8.2, 130);

    // A leaning stone storey: iron corner straps, a band, and ember slits all round
    const block = (x, y, z, w, d, h, { taper = 0.9, slits = 44, sides = [0, 1, 2, 3], band = true } = {}) => {
        const W = w * taper, D = d * taper, T = 1 - (1 - taper) * 0.5;
        f.use(stone, 'masonry').box(x, y, z, w, h, d, { taper, taperZ: taper });
        f.use(dark, 'metal'); for (const a of SIDES) for (const b of SIDES) f.bar([x + a * w / 2, y, z + b * d / 2], [x + a * W / 2, y + h, z + b * D / 2], 9);
        if (band) f.box(x, y + h * 0.5 - 2, z, w * T + 3, 5, d * T + 3);
        f.use(pale, 'ashlar').box(x, y + h - 2, z, W + 8, 6, D + 8, { bottom: true });
        if (slits) f.faces(x, z, w, d, (length, side) => {
            const n = max(1, round(length / slits)), lean = ((side % 2 ? w : d) * (1 - taper)) / 2, tall = min(26, h * 0.34), low = h * 0.56, tilt = -atan2(lean, h);
            for (let i = 0; i < n; i++) f.at((i + 0.5 - n / 2) * length * T / n, y + low, -lean * low / h, () => arch(f, 0, 0, 1.4, 8, tall, dark, ember, { glow: 0.72, point: 0.12, rim: 2, surface: 'metal' }), { rx: tilt });
        }, sides);
    };
    // A parapet of iron plates between stone posts
    const crest = (x, y, z, w, d, sides = [0, 1, 2, 3]) => f.faces(x, z, w, d, length => { const n = max(2, round(length / 26)), p = length / n; f.use(IRON.roof, 'iron', { team: 0.6 }); for (let i = 0; i < n; i++) f.box((i + 0.5 - n / 2) * p, y, -2, p * 0.7, 17, 7, { taper: 0.68, taperZ: 0.8 }); f.use(gold, 'metal'); for (let i = 0; i < n; i++) f.ball((i + 0.5 - n / 2) * p, y + 8, 1.6, 2.6, { seg: 6 }); }, sides);

    // ---- The square of halls
    for (const s of SIDES) {
        for (const [z, d, team] of [[-228, 256, 0.14], [206, 276, 0.14]]) { block(s * 552, -8, z, 112, d, 58, { taper: 0.93, slits: 64, sides: [1, 3] }); r.pavilion(f, s * 552, 52, z, 92, d - 8, 44, 34, { over: 18, team, ridge: true }); }
        block(s * 552, -8, -12, 128, 150, 92, { taper: 0.9 }); r.pavilion(f, s * 552, 86, -12, 106, 126, 46, 36, { over: 20, team: 0.5, royal: true });
        for (const z of [-430, 430]) {
            block(s * 552, -8, z, 138, 138, 128, { taper: 0.86, slits: 60 }); f.use(dark, 'metal').box(s * 552, 88, z, 128, 5, 128);
            r.pavilion(f, s * 552, 122, z, 100, 100, 44, 36, { over: 22, team: 0.55, ridge: false, royal: true }); f.use(gold, 'metal').lathe(s * 552, 200, z, [[7, 0], [3, 5], [6, 11], [2, 16], [0, 30]], { seg: 8 });
            wallBanner(f, s * 552, 108, z + 70, IRON, 22, 60, 4); f.at(s * 552, 0, z, () => f.at(0, 0, 70, () => wallBanner(f, 0, 108, 0, IRON, 22, 60, 4), {}), { ry: PI });
        }
        // Back range and front wall
        block(s * 404, -8, -430, 170, 96, 58, { taper: 0.93, sides: [0, 2] }); r.pavilion(f, s * 404, 52, -430, 162, 76, 42, 32, { over: 16, team: 0.14 });
        block(s * 318, -8, 436, 340, 44, 74, { taper: 0.96, slits: 42, sides: [0, 2] }); crest(s * 318, 70, 436, 326, 42, [0, 2]);
        // Doors from the long halls to the court
        for (const z of [-12]) f.at(s * 484, 0, z, () => { door(f, 0, 4, 34, 50, IRON, { arch: 0.1, frame: 6 }); for (const q of SIDES) r.hung(f, q * 34, 66, 14, 14); }, { ry: -s * PI / 2 });
        for (const z of [-228, 206]) f.at(s * 495, 0, z, () => door(f, 0, 4, 28, 42, IRON, { arch: 0.1, frame: 5 }), { ry: -s * PI / 2 });
    }
    // The gatehouse: two stone piers, one long hall across them and a smaller one on its roof
    f.at(0, 0, 436, () => {
        for (const s of SIDES) block(s * 104, -8, 0, 92, 104, 116, { taper: 0.9, slits: 60 });
        f.use(dark, 'metal').box(0, 96, 0, 132, 14, 82, { bottom: true }).use(gold, 'metal'); for (const q of SIDES) f.box(0, 99, q * 41.6, 126, 2.6, 1).box(0, 105, q * 41.6, 126, 2.6, 1);
        r.pavilion(f, 0, 110, 0, 290, 88, 40, 32, { over: 22, team: 0.55, royal: true, bays: 9, ridge: false }); r.pavilion(f, 0, 160, 0, 132, 50, 30, 28, { over: 16, team: 0.5, bays: 5 });
        for (const ry of [0, PI]) f.at(0, 0, 0, () => f.at(0, 0, 50, () => { emblem(f, { ...IRON, sign: gold }, 0, 112, 4, 9); for (const s of SIDES) { r.hung(f, s * 38, 92, -4, 20); wallBanner(f, s * 104, 90, 3, IRON, 22, 56, 4); } }), { ry });
        for (const s of SIDES) banner(f, s * 176, 0, 38, IRON, { h: 104, w: 28, ry: s > 0 ? 0 : PI });
    });

    // ---- The podium, its stair and the throne hall
    block(0, -8, -300, 652, 312, 58, { taper: 0.95, slits: 60 }); f.use(0xb3ada0, 'flagstone').box(0, 53, -300, 606, 2, 284); crest(0, 54, -300, 618, 296, [1]); crest(0, 54, -300, 618, 296, [3]);
    f.at(0, 0, 0, () => { for (const [ry, z] of [[0, -152], [PI, 448]]) f.at(0, 0, 0, () => { for (const s of SIDES) f.at(s * 205, 0, z, () => crest(0, 54, 0, 200, 0.1, [0])); }, { ry }); });
    stairs(f, 168, 54, pale, 'ashlar', { z0: -152, z1: -66, n: 11 }); f.use(0xffffff, 'cloth', { team: 0.9 }).box(0, 54, -178, 46, 2.4, 52);
    f.at(0, 0, 0, () => stairs(f, 96, 54, pale, 'ashlar', { z0: 448, z1: 498, n: 9 }), { ry: PI });
    // Two mouths of the forge glow beside the stair
    for (const s of SIDES) f.at(s * 170, 0, -148, () => { f.use(stone, 'ashlar').box(0, -6, 4, 96, 58, 20, { taper: 0.92 }).use(dark, 'metal').box(0, 50, 6, 92, 7, 22); arch(f, 0, 4, 13, 56, 42, dark, ember, { hearth: true, glow: 1, point: 0.2, surface: 'metal', rim: 6 }); for (let i = -2; i <= 2; i++) f.use(dark, 'metal').box(i * 11, 4, 17, 3, 38, 3); f.box(0, 24, 17, 56, 3.4, 3.4); f.vent(0, 60, 18, 'brazier', 7); });
    r.pavilion(f, 0, 54, -302, 540, 176, 74, 46, { over: 26, team: 0.5, royal: true, bays: 15, ridge: false, entry: 34 });
    for (const [z, ry] of [[-214, 0], [-390, PI]]) f.at(0, 0, z, () => { door(f, 0, 2, 52, 62, IRON, { arch: 0.12, frame: 8, y: 54 }); for (const s of SIDES) { f.use(IRON.timber, 'cedar').cyl(s * 46, 54, 16, 6, 70, { seg: 10 }).use(gold, 'metal').cyl(s * 46, 60, 16, 7, 4, { seg: 10 }).cyl(s * 46, 112, 16, 7, 4, { seg: 10 }); } r.pavilion(f, 0, 120, 6, 116, 34, 14, 26, { over: 12, team: 0.6, ridge: false, bays: 4 }); emblem(f, { ...IRON, sign: gold }, 0, 129, 26, 8); }, { ry });

    // ---- The great tower: each storey steps in, each under its own iron roof
    block(0, 136, -302, 290, 156, 62, { taper: 0.94, slits: 0, band: false }); r.pavilion(f, 0, 200, -302, 256, 130, 40, 40, { over: 24, team: 0.55, royal: true, bays: 9, ridge: false });
    block(0, 252, -302, 168, 100, 44, { taper: 0.94, slits: 0, band: false }); r.pavilion(f, 0, 298, -302, 146, 86, 34, 36, { over: 22, team: 0.55, royal: true, bays: 5, ridge: false });
    r.pavilion(f, 0, 352, -302, 78, 56, 32, 34, { over: 18, team: 0.6, royal: true, bays: 3, ridge: false });
    f.use(0x596168, 'plates').box(0, 410, -302, 40, 9, 30, { taper: 0.8 }).use(gold, 'metal').lathe(0, 418, -302, [[13, 0], [5, 6], [11, 18], [12, 24], [4, 34], [6, 40], [1.4, 46], [0, 74]], { seg: 12 });
    for (const a of SIDES) for (const b of SIDES) f.use(gold, 'metal').curve([[a * 140, 240, -302 + b * 76], [a * 152, 246, -302 + b * 86], [a * 157, 258, -302 + b * 91]], 3, 1, 5).curve([[a * 82, 332, -302 + b * 52], [a * 92, 338, -302 + b * 61], [a * 96, 348, -302 + b * 65]], 2.6, 1, 5);
    for (const s of SIDES) f.assembly(() => { f.use(stone, 'masonry').box(s * 212, 150, -302, 34, 104, 34, { taper: 0.74 }).use(dark, 'metal').box(s * 212, 214, -302, 32, 5, 32).box(s * 212, 250, -302, 31, 6, 31).use(0x2a1a14, 'brick').box(s * 212, 256, -302, 18, 1.5, 18).vent(s * 212, 260, -302, 'smoke', 3); });

    // ---- The court
    for (const s of SIDES) {
        for (const z of [-20, 58, 196, 296]) r.lantern(f, s * 88, z, 1.6);
        f.use(pale, 'ashlar').box(s * 150, -2, 26, 40, 24, 54).box(s * 150, 22, 26, 44, 4, 58).guest('statue:mount', s * 150, 26, 26, { s: 1.1 });
        f.use(pale, 'ashlar').box(s * 400, -4, -300, 60, 12, 160).use(0x6b8a3c, 'turf').box(s * 400, 0, -300, 50, 9.4, 150); for (const z of [-350, -300, -250]) tree(f, s * 400, z, 'cypress', 1);
        for (const [x, z] of [[300, 30], [370, 30], [440, 90]]) tree(f, s * x, z, 'cypress', 1.1);
        for (const x of [160, 220, 280, 340]) rack(f, s * x, 378, IRON, { kind: x % 120 ? 'spear' : 'axe' }); banner(f, s * 128, 0, 300, IRON, { h: 104, w: 28, ry: s > 0 ? 0 : PI });
    }
    // A bronze cauldron on a stone drum
    f.at(0, 0, 25, () => {
        f.use(pale, 'ashlar').lathe(0, 0, 95, [[46, -4], [46, 7], [38, 8], [38, 16], [0, 16]], { seg: 6, sharp: true });
        f.use(0x857968, 'bronze').lathe(0, 16, 95, [[14, 0], [20, 4], [32, 20], [34, 34], [29, 40], [33, 45], [27, 45], [24, 38]], { seg: 18, repeats: 7 });
        for (const s of SIDES) f.curve([[s * 30, 54, 95], [s * 44, 64, 95], [s * 36, 76, 95], [s * 26, 64, 95]], 3, 3, 6);
        f.use(gold, 'metal').cyl(0, 40, 95, 33.6, 2, { seg: 18, cap: false }).cyl(0, 59, 95, 33, 2, { seg: 18, cap: false });
        f.use(0xeb6016, 'rock', { glow: 0.88, detail: DETAIL.hearth }).cyl(0, 53, 95, 26, 3, { seg: 18 });
        f.vent(0, 57, 95, 'brazier', 22).vent(0, 66, 95, 'smoke', 2);
    });
}

// ------------------------------------------------------------- Noctharn: a cathedral with a throne

export function nightPalace(f, { n, NIGHT, arch, GLOW }) {
    const stone = NIGHT.stone, trim = NIGHT.trim, dark = 0x55535f, silver = 0xc9cbd8, lead = 0x23242b;
    const spire = (x, z, w, h, high, o = {}) => { n.spire(f, x, z, w, h, high, { team: 0.16, ...o }); const y = (o.y || 0) + h; crockets(f, x, y + 5, z, w, high, trim, GLOW); f.faces(x, z, w, w, length => corbels(f, length, y - 6, trim, { pitch: 8 })); };
    const roofed = (x, y, z, w, h, d, o, rows) => slopes(f, x, y, z, w, h, d, o, (W, L) => slates(f, W, L, { rows }));
    // A pierced parapet: posts, a rail, and crosses between them
    const parapet = (x, y, z, length) => { const m = Math.round(length / 15); f.use(trim, 'ashlar').box(x, y, z, length, 2.6, 5).box(x, y + 12, z, length, 2.8, 5.6); for (let i = 0; i <= m; i++) f.box(x + (i / m - 0.5) * length, y + 2, z, 3, 10.4, 4); for (let i = 0; i < m; i++) { const u = x + ((i + 0.5) / m - 0.5) * length; for (const q of SIDES) f.beam([u - 5.4, y + 7.4 - q * 4, z], [u + 5.4, y + 7.4 + q * 4, z], 1.1, 1.1, 4); } };

    // The court is laid in two stones, with a paler walk from the gate to the stairs
    f.use(0x4c4b58, 'ashlar').box(0, -5, 70, 650, 8.2, 350); f.use(0x8a8796, 'flagstone').box(0, -5, 150, 130, 9.2, 330);
    for (let j = 0; j < 11; j++) for (let i = 0; i < 20; i++) { const x = -308 + i * 32.4, z = -82 + j * 31; if (Math.abs(x) < 78 || z < -44 && Math.abs(x) < 110) continue; f.use((i + j) % 2 ? 0x77748a : 0x3c3b48, 'flagstone', { jitter: 0.14 }).quad([x - 15.4, 3.7, z + 14.7], [x + 15.4, 3.7, z + 14.7], [x + 15.4, 3.7, z - 14.7], [x - 15.4, 3.7, z - 14.7]); }
    for (const s of SIDES) f.use(trim, 'ashlar').box(s * 69, -4, 120, 6, 10, 250);
    f.use(dark, 'rubble').box(0, -8, -255, 594, 32, 304).use(trim, 'ashlar').box(0, 21, -255, 600, 4, 310); stairs(f, 168, 24, trim); carpet(f, 44, 24, 300);
    // Long nave, transept to the court and a low aisle all round
    n.nave(f, 0, -262, 540, 112, 154, 118, { fly: true, bays: 12, team: 0.1, y: 22 }); roofed(0, 176, -262, 540, 118, 112, { over: 6, thick: 4 }, [0.22, 0.48, 0.74]);
    n.nave(f, 0, -230, 128, 220, 168, 128, { turn: true, front: false, bays: 5, team: 0.14, y: 22 }); roofed(0, 190, -230, 128, 128, 220, { over: 6, thick: 4, turn: true }, [0.3, 0.6]);
    // Fit the rear windows between the buttresses of the crossing nave.
    f.at(0, 0, -341, () => {
        rose(f, 0, 211, 0, 22, trim, 0xe7d9ff, { glass: 'moon', metal: silver });
        for (const s of SIDES) lancet(f, s * 22.5, 57, 0, 18, 102, trim, NIGHT.glow);
    }, { ry: PI });
    for (const s of SIDES) for (const z of [-366, -158]) {
        const out = z < -300 ? PI : 0, front = z + (out ? -31 : 31);
        f.use(stone, 'ashlar').box(s * 176, 20, z, 214, 58, 62).use(NIGHT.roof, 'slate', { team: 0.12 }).hip(s * 176, 78, z, 214, 34, 62, { over: 6 });
        f.at(s * 176, 0, front, () => { corbels(f, 214, 71, trim, { pitch: 10 }); f.use(trim, 'ashlar').box(0, 30, 0, 216, 2.6, 4); for (let i = 0; i < 5; i++) { const u = (i - 2) * 41; lancet(f, u, 35, 0, 14, 33, trim, i % 2 ? NIGHT.glow : GLOW); f.use(stone, 'ashlar').box(u + 20, 20, 3, 7, 48, 9).use(trim, 'ashlar').box(u + 20, 50, 3.4, 8.4, 2.4, 10.4); } }, { ry: out });
        for (let i = 0; i < 5; i++) n.pinnacle(f, s * 176 + (i - 2) * 41 + 20, 76, z + (out ? -30 : 30), 0.9);
    }
    // Behind the high window a ring of chapels, and a low sacristy against each corner tower
    f.at(0, 0, -345, () => {
        f.use(stone, 'ashlar').cyl(0, 20, 0, 58, 66, { seg: 8, smooth: false, from: PI / 8 }).use(trim, 'ashlar').cyl(0, 82, 0, 61, 5, { seg: 8, smooth: false, from: PI / 8, bottom: true }).use(NIGHT.roof, 'slate', { team: 0.3 }).cyl(0, 87, 0, 62, 34, { r2: 16, seg: 8, smooth: false, from: PI / 8 });
        f.ringOf(8, 53.6, i => { if (i < 4) return; f.at(0, 0, 0, () => lancet(f, 0, 30, 0, 19, 44, trim, i % 2 ? GLOW : NIGHT.glow), { ry: PI / 2 }); });
        f.ringOf(8, 60, i => { if (i < 4) return; f.use(stone, 'ashlar').box(2, -8, 0, 14, 84, 11, { taper: 0.7, taperZ: 1, dx: -2 }); n.pinnacle(f, 0, 78, 0, 1); }, PI / 8);
    });
    for (const s of SIDES) {
        f.use(stone, 'ashlar').box(s * 316, -8, -330, 60, 78, 96).use(trim, 'ashlar').box(s * 316, 66, -330, 64, 4, 100).use(NIGHT.roof, 'slate', { team: 0.2 }).hip(s * 316, 70, -330, 60, 30, 96, { over: 5 });
        f.at(s * 316, 0, -378, () => { lancet(f, 0, 20, 0, 18, 42, trim, GLOW); corbels(f, 60, 62, trim, { pitch: 10 }); }, { ry: PI });
        for (let i = 0; i < 4; i++) { const u = s * (92 + i * 56); f.at(u, 0, -407, () => { arch(f, 0, -2, 0.4, 24, 19, trim, 0x1c1a24, { glow: 0, point: 0.5, rim: 2.6 }); }, { ry: PI }); }
    }
    // The great spire stands on an open lantern of arches
    spire(0, -262, 84, 330, 188, { flag: true, y: 20 }); f.faces(0, -262, 84, 84, () => { for (const u of [-27, 27]) lancet(f, u, 262, 0, 13, 66, trim, NIGHT.glow, { glow: 0.8 }); parapet(0, 356, 4, 92); });
    for (const i of [0, 1, 2, 3]) { const q = i * PI / 2 + PI / 4; gargoyle(f, sin(q) * 60, 344, -262 + cos(q) * 60, q, 1.5); }
    for (const s of SIDES) { spire(s * 90, -136, 48, 250, 138, { flag: true, y: 20 }); spire(s * 262, -262, 54, 214, 120, { y: 20 }); gargoyle(f, s * 112, 262, -114, s * PI / 4, 1.1); gargoyle(f, s * 68, 262, -113, -s * PI / 5, 1.1); }
    // West front: three portals in stepped frames under a great rose, and the crescent of the house
    for (let i = 0; i < 3; i++) arch(f, 0, 24, -121 + i * 1.6, 72 - i * 8, 118 - i * 8, i % 2 ? trim : dark, 0x1a1722, { glow: 0, point: 0.5, rim: 5 });
    door(f, 0, -115, 50, 88, NIGHT, { arch: 0.5, frame: 7, y: 24 }); f.use(silver, 'metal'); for (const s of SIDES) for (const y of [46, 74]) f.curve([[s * 4, y, -109], [s * 12, y + 5, -109], [s * 18, y, -109], [s * 14, y - 5, -109]], 0.9, 0.6, 4);
    for (const s of SIDES) { arch(f, s * 49, 24, -117, 18, 58, trim, 0x1a1722, { glow: 0, point: 0.5, rim: 5 }); f.use(trim, 'ashlar').box(s * 49, 26, -110, 14, 6, 9).guest('statue:archer', s * 49, 32, -109, { s: 0.72 }); }
    rose(f, 0, 182, -118, 31, trim, 0xe7d9ff, { glass: 'moon', rim: 5, metal: silver });
    emblem(f, { ...NIGHT, sign: silver }, 0, 241, -116.5, 15);
    f.at(0, 0, -119, () => corbels(f, 124, 218, trim, { pitch: 11 }));
    for (const s of SIDES) {
        f.use(trim, 'ashlar').box(s * 46, 124, -117, 32, 3, 6);
        lancet(f, s * 48, 146, -119, 10, 52, trim, NIGHT.glow, { rim: 2, glow: 0.77 });
    }

    for (const s of SIDES) {
        spire(s * 388, -350, 104, 216, 150, { flag: true }); spire(s * 388, 250, 98, 132, 124, { flag: true });
        for (const [z, w, h] of [[-350, 104, 216], [250, 98, 132]]) { f.faces(s * 388, z, w, w, () => { for (const u of [-0.27, 0.27]) lancet(f, u * w, h * 0.06, 0, 9, h * 0.15, trim, 0x1c1a24, { glow: 0, hood: false }); f.use(trim, 'ashlar').box(0, h * 0.48, 1, w + 5, 3, 6); corbels(f, w, h * 0.43, trim, { pitch: 10 }); }); for (const i of [0, 1, 2, 3]) { const q = i * PI / 2 + PI / 4; gargoyle(f, s * 388 + sin(q) * w * 0.7, h - 4, z + cos(q) * w * 0.7, q, 1.25); } }
        // Cloister wings: lancets outside, dark arches on the court, a forest of pinnacles
        f.use(stone, 'ashlar').box(s * 394, -8, -58, 104, 92, 440).use(trim, 'ashlar').box(s * 394, 78, -58, 110, 5, 444).use(NIGHT.roof, 'slate', { team: 0.1 }).gable(s * 394, 84, -58, 104, 76, 440, { turn: true, over: 7, thick: 4 }); roofed(s * 394, 84, -58, 104, 76, 440, { over: 7, thick: 4, turn: true }, [0.3, 0.66]); f.use(stone, 'ashlar').gableWall(s * 394, 84, -58, 104, 76, 438, { turn: true }).use(lead, 'metal').box(s * 394, 162, -58, 3, 4, 440); for (let z = -270; z < 160; z += 18) f.cone(s * 394, 165, z, 1.8, 10, { seg: 4 });
        // Dormers with lit lancets, every one under its own little gable
        for (const q of SIDES) for (let i = 0; i < 6; i++) f.at(s * 394 + q * 33, 101, -232 + i * 70, () => { f.use(stone, 'ashlar').box(0, -4, 0, 17, 26, 17).gableWall(0, 22, 0, 17, 17, 17, { turn: true }).use(NIGHT.roof, 'slate', { team: 0.5 }).gable(0, 22, -4, 17, 17, 26, { turn: true, over: 3, thick: 2 }); lancet(f, 0, 1, 8.6, 7, 23, trim, GLOW, { hood: false }); f.use(trim, 'ashlar').cone(0, 41, 8, 1.6, 8, { seg: 4 }); }, { ry: q * PI / 2 });
        for (let i = 0; i < 10; i++) { const z = -264 + i * 45.6; f.at(s * 341, 0, z + 22, () => { if (i < 9) { arch(f, 0, 3, 0, 30, 62, trim, 0x211f2a, { glow: 0, point: 0.5, rim: 5 }); f.use(trim, 'ashlar').cyl(0, 3, 3, 1.7, 36, { seg: 6 }).box(0, 38, 3, 5, 3, 5).beam([0, 41, 3], [-11, 53, 3], 1.4, 1.2, 4).beam([0, 41, 3], [11, 53, 3], 1.4, 1.2, 4).ball(0, 53, 3, 3, { sz: 0.5, seg: 8 }); } }, { ry: -s * PI / 2 }); f.at(s * 447, 0, z + 22, () => { if (i < 9) lancet(f, 0, 22, 0, 14, 48, trim, i % 3 === 1 ? NIGHT.glow : GLOW); }, { ry: s * PI / 2 }); f.use(stone, 'ashlar').box(s * 449, -8, z, 16, 68, 9).use(trim, 'ashlar').box(s * 450, 30, z, 17, 2.6, 10.6).box(s * 450, 57, z, 17, 2.6, 10.6); n.pinnacle(f, s * 450, 58, z, 1); n.pinnacle(f, s * 344, 80, z, 0.85); }
        for (const q of SIDES) f.at(s * 394 + q * 52, 0, -58, () => corbels(f, 436, 72, trim, { pitch: 11 }), { ry: q * PI / 2 });
        // Front wall: blind arches, colours of the house between them, a pierced parapet
        f.use(stone, 'ashlar').box(s * 214, -8, 250, 226, 66, 28).use(dark, 'rubble').box(s * 214, -8, 250, 228, 17, 33).use(trim, 'ashlar').box(s * 214, 54, 250, 230, 5, 33); for (const z of [236, 264]) parapet(s * 214, 59, z, 214); for (let i = 0; i < 6; i++) n.pinnacle(f, s * (124 + i * 38), 58, 250, 1.1);
        for (let i = 0; i < 5; i++) {
            const u = s * (144 + i * 38);
            arch(f, u, 10, 264.6, 18, 38, trim, 0x2a2834, { glow: 0, point: 0.45 });
            if (i % 2) wallBanner(f, u, 43, 268, { ...NIGHT, sign: silver }, 14, 35, 6);
        }
        f.at(s * 214, 0, 264, () => corbels(f, 224, 48, trim, { pitch: 10 }));
        spire(s * 116, 250, 38, 122, 74); raven(f, s * 162, 74, 264, 0.6 * s, 1.5); raven(f, s * 208, 74, 236, 2 * s, 1.4); raven(f, s * 98, 64, 92, -s, 1.4);
        for (const z of [0, 92, 178]) n.statue(f, s * 92, z, 1.4); n.lamp(f, s * 72, 46, 58); n.lamp(f, s * 72, 214, 58); for (const [x, z, t] of [[196, -14, 1.7], [296, 138, 1.5], [176, 206, 1.4]]) tree(f, s * x, z, 'dead', t);
        // A rose garden behind clipped hedges and an iron fence, with an obelisk in the middle
        hedges(f, s * 226, 66, 136, 98, 0x343a3a); garden(f, s * 190, 66, 46, 74, [0x8e1f3c, 0x3f5233, 0x6a2a8c]); garden(f, s * 262, 66, 46, 74, [0x6a2a8c, 0x3f5233, 0x8e1f3c]); f.use(0x6d6a78, 'gravel').box(s * 226, -4, 66, 24, 8.4, 82);
        f.use(trim, 'ashlar').box(s * 226, 0, 66, 20, 9, 20).box(s * 226, 9, 66, 15, 4, 15).use(dark, 'ashlar').box(s * 226, 13, 66, 11, 54, 11, { taper: 0.62 }).use(silver, 'metal').cone(s * 226, 67, 66, 4.6, 10, { seg: 4 }); f.use(lead, 'metal'); for (const q of SIDES) { for (let u = -70; u <= 70; u += 7) f.box(s * 226 + u, 8, 66 + q * 57, 1, 13, 1).cone(s * 226 + u, 21, 66 + q * 57, 1.2, 4, { seg: 4 }); f.box(s * 226, 17, 66 + q * 57, 142, 1.3, 1.3); }
        banner(f, s * 128, 0, 212, NIGHT, { h: 104, w: 28, ry: s > 0 ? 0 : PI }); for (const [x, z, t] of [[286, -40, 0.1], [306, -24, -0.12], [270, -20, 0.05], [294, 0, -0.06]]) n.grave(f, s * x, z, t);
        // Iron candle stands by the stairs, ivy on the old walls
        for (const z of [-30, 20]) {
            f.use(lead, 'metal').cyl(s * 52, 3, z, 4.6, 2, { seg: 8 }).cyl(s * 52, 4, z, 1.1, 32, { seg: 6 }).beam([s * 52 - 9, 35, z], [s * 52 + 9, 35, z], 0.9, 0.9, 5);
            for (const u of [-9, 0, 9]) {
                const y = 44 - Math.abs(u) * 0.3;
                f.use(0xe6dfcc, 'plain').cyl(s * 52 + u, 36, z, 1.4, y - 36, { seg: 6 });
                f.use(0xffb04a, 'plain', { glow: 1, detail: DETAIL.lantern }).cone(s * 52 + u, y, z, 1.2, 4, { seg: 5 });
                f.vent(s * 52 + u, y + 1, z, 'lantern', 16);
            }
        }
        for (const [x, z, r, t] of [[s * 284, 266, 0, 0.62], [s * 170, 266, 0, 0.5], [s * 446, -196, s * PI / 2, 0.95], [s * 446, 72, s * PI / 2, 1.1], [s * 437, -318, s * PI / 2, 1.35], [s * 366, 301, 0, 1.1], [s * 422, 301, 0, 0.8], [s * 120, -124, 0, 1], [s * 278, -124, 0, 0.72], [s * 341, -86, -s * PI / 2, 0.8], [s * 341, 96, -s * PI / 2, 0.9]]) f.guest('plant:ivy', x, z === -124 ? 22 : 0, z + (z === 266 ? 1 : 0), { ry: r, s: t });
    }
    // Pointed arch over the gate
    f.use(stone, 'ashlar').box(0, 100, 250, 200, 16, 22, { bottom: true }).gableWall(0, 116, 250, 196, 52, 20, { turn: true }).use(NIGHT.roof, 'slate', { team: 0.3 }).gable(0, 116, 250, 196, 52, 20, { turn: true, over: 7, thick: 4 });
    rose(f, 0, 134, 260.5, 13, trim, 0xe7d9ff, { glass: 'moon' }); n.pinnacle(f, 0, 168, 250, 1.2);
    for (const s of SIDES) { for (let i = 1; i < 6; i++) f.cone(s * (98 - i * 17) , 120 + i * 9.2 + 6, 258, 2, 8, { seg: 4 }); f.use(silver, 'metal'); emblem(f, { ...NIGHT, sign: silver }, s * 52, 122, 261.6, 7); f.use(trim, 'ashlar'); }
    fountain(f, trim, 'ashlar', 0x4a3f78); f.guest('statue:elite', 0, 63, 95, { s: 1.05 }); for (let i = 0; i < 4; i++) f.at(0, 0, 95, () => gargoyle(f, 0, 12, 33, 0, 0.62, trim), { ry: i * PI / 2 + PI / 4 });
}

// ------------------------------------------------------------- Skarnvik: the royal seat of a high king of the north

// Ground: a ring wall of stone and timber with six towers and a gate in front and behind. The king's hall
// lies across the back on a stone terrace, with two cross halls and a stave tower over the high seat; it has the
// same porch to the court and to the back. Covered walks lead to a hall on each side of the court.
export function clanPalace(f, { c, CLAN }) {
    const { timber, trim } = CLAN, dark = 0x53391f, gold = 0xd9a440, rope = 0xc2ac7c, woods = [timber, 0x5c4028, 0x7a583a, 0x634a30], RX = 590, RZ = 460, ZC = 6;
    const tiles = [0x7a5638, 0x68482f, 0x865f40, 0x5c4230], flag = 0x9a917f, oak = 0x6b4a30;
    const on = (a, k = 1) => [cos(a) * RX * k, ZC + sin(a) * RZ * k];
    f.at(0, 0, 0, () => f.use(0x7a6444, 'dirt').cyl(0, -6, ZC, 462, 8.4, { seg: 40 }), { sx: 1.275 });
    // Paved streets cross in the middle, as in every ring fort, and run round inside the wall
    f.use(flag, 'cobble').box(0, -5, 210, 96, 8.4, 520).box(0, -5, 95, 700, 8.3, 60).lathe(0, -5, 95, [[96, 0], [96, 8.8], [0, 8.8]], { seg: 24 });
    for (const s of SIDES) f.use(0x8d6a42, 'planks').box(s * 53, -4, 250, 7, 10, 330);

    // The ring: a stone wall with a timber breastwork on top, under a coping of shingles
    const n = 44, open = a => abs(a - PI / 2) < 0.17 || abs(a - PI * 1.5) < 0.17;
    for (let i = 0; i < n; i++) {
        const a = (i + 0.5) * 2 * PI / n; if (open(a)) continue;
        const [x, z] = on(a), [p, q] = on(a - PI / n), [u, v] = on(a + PI / n), L = hypot(u - p, v - q) + 3, out = atan2(cos(a) / RX, sin(a) / RZ);
        f.at(x, 0, z, () => {
            f.use(CLAN.stone, 'rubble').box(0, -8, 4, L + 4, 58, 38, { taper: 1, taperZ: 0.8 }).use(0x9a9484, 'ashlar').box(0, 48, 4, L + 3, 4, 34).use(0x8d6a42, 'planks').box(0, 51, -8, L + 3, 3.4, 30);
            f.use(0x875d37, 'logwall').box(0, 52, 14, L + 2, 36, 9); f.use(dark, 'logs'); for (const e of [-0.5, 0]) f.cyl(e * L, 0, 19, 5, 98, { seg: 7 });
            f.use(gold, 'metal').cyl(-L / 2, 84, 19, 5.8, 3, { seg: 7 });
            f.use(oak, 'shingle').quad([-L / 2 - 2, 84, 27], [L / 2 + 2, 84, 27], [L / 2 + 2, 97, 13], [-L / 2 - 2, 97, 13], true).quad([-L / 2 - 2, 97, 13], [L / 2 + 2, 97, 13], [L / 2 + 2, 86, 1], [-L / 2 - 2, 86, 1], true);
            c.shield(f, L * 0.25, 68, 19.5, 12, i, 0); if (i % 2) c.shield(f, L * -0.25, 68, 19.5, 12, i + 1, 0);
            // Towards the court the walk rests on posts
            f.use(dark, 'logs'); for (const e of [-0.33, 0.33]) f.beam([e * L, -4, -24], [e * L, 50, -20], 3, 3, 6); f.beam([-L / 2, 46, -20], [L / 2, 46, -20], 2.6, 2.6, 5);
        }, { ry: out });
    }
    // Watch towers on stone feet, evenly round the ring
    for (const s of SIDES) for (const a of [-0.86, 0, 0.86]) { const [x, z] = [s * cos(a) * RX, ZC + sin(a) * RZ], w = 74; f.use(CLAN.stone, 'rubble').box(x, -8, z, 104, 66, 104, { taper: 0.84 }).use(0x9a9484, 'ashlar').box(x, 56, z, 92, 5, 92); f.use(0x875d37, 'logwall').box(x, 60, z, 66, 60, 66); f.faces(x, z, 66, 66, () => { sash(f, 0, 76, 0.8, 14, 24, 0x39251a, 0xffb452, { glow: 0.75 }); }); c.watch(f, x, z, w, 122); }

    // Two gates, before and behind: a timber passage through the ring under a shingled roof
    const roofed = (x, y, z, w, h, d, o, rows) => { f.use(oak, 'shingle').gable(x, y, z, w, h, d, o); slopes(f, x, y, z, w, h, d, o, (W, L) => courses(f, W, (u, v, up) => [u, v * L, up * 0.8 + 0.4], { rows, tints: tiles, surface: 'shingle', moss: 0 })); };
    for (const [z, ry] of [[464, 0], [-452, PI]]) f.at(0, 0, z, () => {
        for (const s of SIDES) {
            f.use(CLAN.stone, 'rubble').box(s * 84, -8, 0, 66, 50, 78).use(0x9a9484, 'ashlar').box(s * 84, 40, 0, 70, 4, 82).use(0x875d37, 'logwall').box(s * 84, 42, 0, 56, 72, 70); f.use(dark, 'logs'); for (const p of SIDES) for (const q of SIDES) f.cyl(s * 84 + p * 28, -8, q * 35, 5.6, 126, { seg: 6 });
            for (const q of SIDES) { f.at(s * 84, 0, 0, () => f.at(0, 0, 35.6, () => { sash(f, 0, 82, 0, 14, 22, 0x39251a, 0xffb452, { glow: 0.75 }); c.shield(f, 0, 62, 1, 13, s > 0 ? 0 : 2); }), { ry: q > 0 ? 0 : PI }); f.use(gold, 'metal').cyl(s * 56, 24, q * 35, 6.8, 3, { seg: 8 }).cyl(s * 56, 84, q * 35, 6.8, 3, { seg: 8 }); }
            torch(f, s * 54, 34, 42, 20); f.vent(s * 54, 60, 42, 'torch', 2);
        }
        f.use(0x875d37, 'logwall').box(0, 96, 0, 114, 20, 70, { bottom: true }).gableWall(0, 116, 0, 224, 56, 78);
        roofed(0, 116, 0, 224, 56, 78, { over: 14, thick: 7 }, 5);
        for (const q of SIDES) { f.use(0x958363, 'cedar', { team: 0.9 }).box(0, 104, q * 36, 112, 9, 4); knotwork(f, -54, 108.5, 54, 108.5, q * 38.6, 8, gold, 1); }
        f.use(dark, 'logs').beam([-128, 176, 0], [128, 176, 0], 4.6, 4.6, 7);
        for (const s of SIDES) { f.use(trim, 'cedar', { team: 0.35 }); for (const q of SIDES) f.bar([s * 127, 96, q * 54], [s * 127, 192, q * -9], 6, 5); c.dragon(f, s * 124, 178, 0, 1.6, s > 0 ? 0 : PI); if (!ry) banner(f, s * 134, 0, 50, CLAN, { h: 104, w: 28, ry: s > 0 ? 0 : PI }); }
    }, { ry });

    // The king's hall on its terrace, long as a fleet: bowed sides, a roof of oak shingles, dragons at both ends
    const T = 20, HZ = -210;
    f.use(CLAN.stone, 'rubble').box(0, -8, HZ, 792, T + 5, 262, { taper: 0.985 }).use(0x9a9484, 'ashlar').box(0, T - 5, HZ, 790, 5, 262);
    c.longhouse(f, 0, HZ, 720, 186, 62, 138, { y: T, roof: oak, surface: 'shingle', fine: true, team: 0.05, smoke: false, frontGap: 180 });
    for (const x of [-150, 150]) f.assembly(() => { const y = T + 62 + 138 * (1.06 - 0.2 * (x / 360) ** 2); f.use(dark, 'planks').box(x, y - 4, HZ, 34, 20, 20).use(oak, 'shingle').gable(x, y + 16, HZ, 34, 12, 24, { over: 7, thick: 3 }); f.vent(x, y + 32, HZ, 'smoke', 2); });
    // Two cross halls make a front of it, their gables to the court and to the back
    for (const s of SIDES) c.longhouse(f, s * 252, HZ, 112, 246, 56, 118, { y: T, turn: true, smoke: false, frontGap: 0, roof: oak, surface: 'shingle', team: 0.1 });
    // Over the high seat a tower of staves: roof upon roof, dragons on every gable, as on the great wooden churches of Norway
    f.at(0, T + 4, HZ, () => {
        for (const [y, w, h, rise, rows] of [[116, 156, 96, 84, 6], [250, 88, 60, 58, 5], [342, 46, 38, 0, 0]]) {
            f.use(0xa87a46, 'planks').box(0, y, 0, w, h, w); f.use(dark, 'logs'); for (const p of SIDES) for (const q of SIDES) f.cyl(p * w / 2, y, q * w / 2, w * 0.05 + 1.5, h + 3, { seg: 8 });
            f.faces(0, 0, w, w, length => { f.use(dark, 'planks').box(0, y + h - 7, 0.6, length + 4, 7, 4).box(0, y + h * 0.52, 0.6, length, 3.4, 3); const n = max(2, round(length / 26)); for (let i = 0; i < n; i++) sash(f, (i + 0.5 - n / 2) * length / n, y + h * 0.6, 1.2, length / n * 0.44, h * 0.24, 0x39251a, 0xffb452, { glow: 0.75 }); if (w > 100) for (let i = 0; i < 5; i++) c.shield(f, (i - 2) * 29, y + h * 0.42, 1.5, 10, i, 0); });
            // A skirt roof goes round the foot of each storey, so the tower looks the same from every side
            f.use(oak, 'shingle', { team: 0.08 }).cyl(0, y + h - 10, 0, (w / 2 + 17) * 1.4142, 20, { r2: w / 2 * 1.4142, seg: 4, smooth: false, cap: false, from: PI / 4 }).use(dark, 'planks').box(0, y + h - 12, 0, w + 34, 3, w + 34, { bottom: true });
            if (!rise) { f.use(oak, 'shingle').cyl(0, y + h + 6, 0, w * 0.76, 62, { r2: 1, seg: 4, smooth: false, cap: false, from: PI / 4 }); f.use(gold, 'metal').ball(0, y + h + 68, 0, 4.6, { seg: 8 }).cone(0, y + h + 68, 0, 2.2, 26, { seg: 6 }); continue; }
            for (const turn of [true, false]) {
                f.use(0xa87a46, 'planks').gableWall(0, y + h + 6, 0, w * (turn ? 0.8 : 1), rise * 0.94, w * (turn ? 1 : 0.8), { turn }); roofed(0, y + h + 6, 0, w * (turn ? 0.8 : 1), rise * 0.94, w * (turn ? 1 : 0.8), { turn, over: 10, thick: 6 }, rows);
            }
            f.faces(0, 0, w, w, () => f.at(0, y + h + 6, 10, () => { f.use(trim, 'cedar', { team: 0.5 }); for (const q of SIDES) f.bar([q * (w * 0.4 + 11), -rise * 0.2, 0], [-q * 6, rise * 0.94 + 10, 0], 6, 4); if (w > 100) c.dragon(f, 0, rise * 0.94 + 6, 0, 1.1, -PI / 2); else f.use(gold, 'metal').ball(0, rise * 0.94 + 13, 0, 3.4, { seg: 6 }); c.shield(f, 0, rise * 0.34, -8.5, w * 0.1, 1, 0); }));
        }
    });
    // The porch stands between two carved stems, like the prows of two ships drawn up side by side. There is one on
    // the court and one behind.
    for (const [z, ry] of [[-92, 0], [-328, PI]]) f.at(0, 0, z, () => {
        f.use(CLAN.stone, 'rubble').box(0, -8, 0, 124, T + 8, 68).use(0x875d37, 'logwall').box(0, T, 0, 104, 70, 58).gableWall(0, T + 70, 0, 104, 76, 58, { turn: true });
        roofed(0, T + 70, -10, 104, 76, 82, { turn: true, over: 11, thick: 6 }, 6);
        f.at(0, T - 6, 0, () => {
            for (const s of SIDES) { f.use(0x958363, 'cedar', { team: 0.85 }).bar([s * 64, 64, 43], [-s * 9, 168, 43], 8, 5); knotwork(f, s * 60, 70, s * 8, 144, 46, 7, gold, 1); f.use(dark, 'logs').cyl(s * 52, -6, 30, 6, 84, { seg: 8 }).use(gold, 'metal').cyl(s * 52, 18, 30, 7, 3, { seg: 8 }).cyl(s * 52, 60, 30, 7, 3, { seg: 8 }); sash(f, s * 39, 32, 29.6, 11, 24, 0x39251a, 0xffb452, { glow: 0.8 }); }
            sash(f, 0, 104, 29.6, 16, 18, 0x39251a, 0xffb452, { glow: 0.8, cross: true }); c.shield(f, -25, 94, 30.6, 9, 1); c.shield(f, 25, 94, 30.6, 9, 0);
            door(f, 0, 29.5, 46, 60, CLAN, { arch: 0.2, frame: 8, y: 7 });
        });
        for (let i = 0; i < 3; i++) f.use(0x9a9484, 'ashlar').box(0, -6, 40 + i * 9, 92 + i * 6, T + 4 - i * 6, 12);
        for (const s of SIDES) {
            const stem = [[84, -8], [92, 30], [95, 74], [90, 118], [78, 154], [60, 178], [42, 184], [30, 174], [32, 160], [43, 158]].map(([x, y]) => [s * x, y + 8, 41]);
            f.use(0x7d5230, 'cedar'); for (let i = 1; i < stem.length; i++) f.beam(stem[i - 1], stem[i], 10 - i * 0.8, 9.2 - i * 0.8, 9);
            f.use(gold, 'metal'); for (const i of [1, 2, 3, 4, 5]) f.ball(stem[i][0], stem[i][1], 41, 10.6 - i * 0.8, { sy: 0.34, seg: 9 }); f.ball(s * 43, 166, 41, 4.4, { seg: 8 });
            knotwork(f, s * 92, 42, s * 95, 80, 50.6, 9, gold, 0.9);
        }
    }, { ry });

    // A hall for the guard and one for guests on either side of the court, and a covered walk to each
    for (const s of SIDES) {
        f.use(CLAN.stone, 'rubble').box(s * 404, -8, 96, 118, 16, 250);
        c.longhouse(f, s * 404, 96, 98, 226, 46, 84, { y: 6, turn: true, frontGap: 0, team: 0.16 });
        for (const z of [50, 142]) f.at(s * 352, 0, z, () => c.porch(f, 0, -8, 26, 40), { ry: -s * PI / 2 });
        f.at(s * 404, 0, -66, () => { f.use(CLAN.stone, 'rubble').box(0, -8, 0, 58, 14, 96); f.use(dark, 'logs'); for (const q of SIDES) for (const u of [-40, 0, 40]) f.cyl(q * 23, 0, u, 3.8, 56, { seg: 7 }); for (const q of SIDES) f.beam([q * 23, 54, -48], [q * 23, 54, 48], 3.4, 3.4, 6); roofed(0, 54, 0, 48, 30, 100, { turn: true, over: 7, thick: 5 }, 4); });
    }

    // A longship on the slip with its sail set to dry
    f.at(-196, 0, 300, () => {
        for (const u of [-62, -20, 20, 62]) f.use(dark, 'logs').beam([u, 3, -34], [u, 3, 34], 4, 4, 7).beam([u, 2, -27], [u, 20, -17], 2.4, 2.4, 6).beam([u, 2, 27], [u, 20, 17], 2.4, 2.4, 6);
        boatHull(f, 0, 7, 0, 176, 42, 26, 0x7a5638, { prow: 1.7, stern: 1.6 });
        f.use(dark, 'logs').cyl(0, 10, 0, 3.4, 146, { r2: 2.4, seg: 8 }).beam([0, 138, -52], [0, 138, 52], 2.4, 2.4, 6);
        const spot = (i, j) => { const u = i / 8, v = j / 5; return [8 + sin(v * PI) * 15 * (0.6 + 0.4 * sin(u * PI)), 137 - v * 78, -50 + u * 100]; };
        for (let i = 0; i < 8; i++) { f.use(i % 2 ? 0xe9dcc0 : 0xffffff, 'cloth', { team: i % 2 ? 0 : 0.95 }); for (let j = 0; j < 5; j++) f.quad(spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1), true); }
        f.use(rope, 'cloth'); for (const u of [-74, 78]) f.beam([0, 152, 0], [u, 38, 0], 0.7, 0.7, 4); for (const q of SIDES) { f.beam([0, 140, 0], [-14, 30, q * 20], 0.7, 0.7, 4); for (let i = 0; i < 7; i++) c.shield(f, -54 + i * 18, 29, q * 22, 7.6, i, q > 0 ? 0 : PI); }
        c.dragon(f, 92, 58, 0, 1.15);
    }, { ry: 0.5 });
    // The feast outside, fish and hides drying, spears ready
    const feast = (x, z, ry, length) => f.at(x, 0, z, () => { f.use(0x8d6a42, 'planks').box(0, 14, 0, length, 3, 17, { bottom: true }).use(dark, 'logs'); for (const s of SIDES) { f.beam([s * length * 0.38, -1, -7], [s * length * 0.38, 14, 6], 1.8, 1.8, 6).beam([s * length * 0.38, -1, 7], [s * length * 0.38, 14, -6], 1.8, 1.8, 6).use(0x7a583a, 'planks').box(0, 7, s * 17, length * 0.94, 2.4, 7, { bottom: true }).use(dark, 'logs'); for (const q of SIDES) f.cyl(s * length * 0.36, -1, q * 17, 1.7, 8, { seg: 6 }); }
        for (let i = 0; i < 8; i++) { const u = (i / 7 - 0.5) * length * 0.84, v = i % 2 ? 4.6 : -4.6; if (i % 3 === 0) f.use(0x9c5a32, 'leather').ball(u, 19, v * 0.4, 3.6, { sx: 1.5, sy: 0.8, seg: 8 }); else f.use(0x6a4526, 'planks').cyl(u, 17, v, 1.8, 4.4, { seg: 7 }).use(0x9a8360, 'planks').cyl(u + 4, 17, -v, 3, 0.8, { seg: 9 }); } }, { ry });
    feast(150, 258, 0, 100); feast(150, 322, 0, 100); feast(270, 258, 0, 100); feast(270, 322, 0, 100); barrel(f, 208, 366, 10, 22); barrel(f, 230, 366, 10, 22); barrel(f, 219, 366, 8, 15, 22);
    for (const s of SIDES) { rack(f, s * 312, 20, CLAN, { kind: 'axe', ry: -s * PI / 2 }); rack(f, s * 312, 120, CLAN, { ry: -s * PI / 2 }); logPile(f, s * 482, -140, 56, PI / 2, 4); c.hides(f, s * 330, -96, s * 0.4); } beast(f, 80, 236, 'bear', 0.8, 1.15);
    c.totem(f, -108, 0, 92); c.totem(f, 108, 0, 92); c.totem(f, -84, 380, 84); c.totem(f, 84, 380, 84);
    for (const s of SIDES) { banner(f, s * 128, 0, -34, CLAN, { h: 100, w: 28, ry: s > 0 ? 0 : PI }); torch(f, s * 70, 0, 22, 46); f.vent(s * 70, 52, 22, 'torch', 2); for (const [x, z] of [[430, 262], [404, -110], [330, 372], [246, 396]]) f.guest('plant:tuft', s * x, 2, z, { ry: x, s: 1.4 }); }
    // The moot fire in the middle, stones set round it in the shape of a ship, a boar on the spit
    f.at(0, 0, 95, () => {
        for (let i = 0; i < 18; i++) { const t = i / 18 * 2 * PI, x = Math.sign(cos(t)) * 40 * Math.pow(abs(cos(t)), 0.8), z = 46 * sin(t), end = abs(sin(t)) > 0.97; f.use([CLAN.stone, 0x8f897c, 0x6c675e][i % 3], 'rock', { jitter: 0.14 }).box(x * (1 - (z / 60) ** 2 * 0.5), -6, z, 10, end ? 44 : 20 + i * 5 % 9, 9, { taper: 0.62 }); }
        f.use(dark, 'logs'); for (const s of SIDES) f.beam([s * 27, -2, -7], [s * 24, 42, 1], 1.7, 1.5, 6).beam([s * 27, -2, 7], [s * 24, 42, -1], 1.7, 1.5, 6); f.use(0x3a3632, 'metal').beam([-31, 39, 0], [31, 39, 0], 1.1, 1.1, 6).use(0x8a4a26, 'leather').ball(0, 38, 0, 7.6, { sx: 1.8, seg: 12 }).ball(14, 38, 0, 4.8, { sx: 1.3, seg: 9 }); for (const [x, z] of [[-9, 4], [-9, -4], [9, 4], [9, -4]]) f.beam([x, 35, z], [x * 1.3, 27, z * 1.2], 2, 1.1, 6);
    });
    campfire(f, 0, 95, 24, true); f.vent(0, 52, 95, 'smoke', 3);
}
