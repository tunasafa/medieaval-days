import { door, rack, stall, paving, banner, torch, garden, tree, beast, campfire, emblem, tent, logPile, barrel } from './props.mjs';
import { slopes, slates, rose, sash, lancet, corbels, crockets, gargoyle, raven, hipCourses, courses, knotwork } from './ornament.mjs';
import { DETAIL } from './surfaces.mjs';

// The seat of each people: five palaces on one ground plan, because that belongs to the game
// rules (BUILDING_GROUND_PLANS in js/utilities.js). Main palace at the back, two long wings,
// four corner towers, a front wall with a wide gate, and a court with a solid centrepiece.
//   palace x ±290, z -400..-110    stairs x ±95, z -110..-44    wings x ±335..±450, z -290..175
//   gardens x ±110..±335 on both sides of the court    towers round (±388, -350) and (±388, 250)    front wall x ±100..±320, z 250    centre (0, 95)
const { sin, cos, PI } = Math, SIDES = [-1, 1];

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

// A narrowing jet. Consecutive sections share their rings and the texture runs
// in flight time, so highlights accelerate as the water drops into the basin.
function spill(f, r, y, reach, fall) {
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

// ------------------------------------------------------------- Crown Kingdom: a royal chateau

export function kingdomPalace(f, { k, KINGDOM, arch, GLOW }) {
    const cream = 0xcbbfa6, gold = 0xe0b84e, trim = KINGDOM.trim;
    // One storey of tall windows between pilasters
    const storey = (x, y, z, w, d, h, { bay = 46, win = 15, tall = h * 0.62, skip = 0, sides } = {}) => f.faces(x, z, w, d, (length, side) => {
        const n = Math.max(1, Math.round(length / bay)), pitch = length / n;
        f.use(trim, 'ashlar'); for (let i = 0; i <= n; i++) { const u = -length / 2 + i * pitch; if (side || Math.abs(u) >= skip) f.box(u, y, 1, 7, h - 4, 5); }
        for (let i = 0; i < n; i++) { const u = -length / 2 + (i + 0.5) * pitch; if (side || Math.abs(u) > skip) arch(f, u, y + h * 0.17, 0.6, win, tall, trim, GLOW, { glow: 0.5, point: 0.22 }); }
        f.use(trim, 'ashlar').box(0, y + h - 5, 1.4, length + 8, 6, 8);
    }, sides);
    const cresting = (x, y, z, length, turn = false) => { f.use(gold, 'metal'); for (let u = -length / 2; u <= length / 2; u += 15) f.cone(x + (turn ? 0 : u), y, z + (turn ? u : 0), 1.8, 9, { seg: 4 }); };

    paving(f, 0, 70, 650, 350, 0xa79c86, 'cobble'); paving(f, 0, 150, 130, 330, 0xcfc4ab, 'flagstone', 3.5);
    f.use(KINGDOM.stone, 'masonry').box(0, -8, -255, 596, 34, 306).use(trim, 'ashlar').box(0, 24, -255, 602, 5, 312);
    stairs(f, 168, 28, 0xd6ccb5); carpet(f, 46, 28, 300);

    // The great range: two floors, a roof storey behind a balustrade, a steep roof full of dormers
    f.use(cream, 'limestone').box(0, 26, -258, 560, 132, 268);
    storey(0, 30, -258, 560, 268, 70, { skip: 92 }); storey(0, 100, -258, 560, 268, 56, { skip: 92, win: 13 });
    f.use(trim, 'ashlar').battlement(0, 158, -258, 564, 272, { size: 7, h: 11, gap: 7, thick: 5 }); f.box(0, 168, -258 + 134, 564, 3, 6).box(0, 168, -258 - 134, 564, 3, 6).box(282, 168, -258, 6, 3, 272).box(-282, 168, -258, 6, 3, 272);
    f.use(cream, 'limestone').box(0, 156, -262, 452, 62, 196); storey(0, 160, -262, 452, 196, 51, { bay: 44, win: 12, skip: 84 });
    const palaceRoof = (x, y, z, w, d, h, dormers, turn = false) => {
        k.roof(f, x, y, z, w, d, h, { dormers, turn, gable: cream, wall: 'limestone' });
        slopes(f, x, y, z, w, h, d, { over: 10, turn }, (width, length) =>
            slates(f, width, length, { light: 0x99acbe, dark: 0x304056, team: 0.18, rows: [0.74], size: 8.5 }));
    };
    palaceRoof(0, 218, -262, 452, 196, 112, 8);
    for (const s of SIDES) cresting(s * 148, 336, -262, 150);

    // The state entrance: columns, balcony, rose window, royal arms in gold
    f.use(cream, 'limestone').box(0, 26, -138, 168, 196, 62); palaceRoof(0, 222, -150, 168, 88, 92, 0, true);
    door(f, 0, -107, 60, 92, KINGDOM, { arch: 0.4, frame: 9, y: 28 });
    for (const u of [-72, -47, 47, 72]) {
        f.use(0xf0e8d6, 'limestone').lathe(u, 28, -94, [[8, 0], [8, 5], [5.4, 8], [4.8, 92], [8, 99], [8, 103]], { seg: 12 });
        f.use(gold, 'metal').cyl(u, 36, -94, 6, 3, { seg: 12 }).cyl(u, 118, -94, 5.6, 3, { seg: 12 });
    }
    f.use(trim, 'ashlar').box(0, 131, -98, 176, 10, 30); f.battlement(0, 141, -98, 176, 30, { size: 5, h: 12, gap: 6, thick: 4 }); f.box(0, 152, -85, 176, 3, 5);
    rose(f, 0, 186, -106, 25, trim, 0xf3edff);
    f.use(0x714825, 'metal').slab([[-21, 239], [0, 224], [21, 239], [23, 269], [-23, 269]], -104.8, 3);
    f.use(0x3c465c, 'damask', { team: 0.48 }).slab([[-18, 240], [0, 228], [18, 240], [20, 266], [-20, 266]], -103, 1.4);
    emblem(f, KINGDOM, 0, 251, -101, 15);
    for (const s of SIDES) { k.tower(f, s * 96, -132, 25, 246); arch(f, s * 60, 148, -106, 13, 46, trim, GLOW); }

    // Skyline: the king's tower and its companions
    // The king's tower rides the middle of the ridge on a square base of its own. The base is wide enough
    // to take in the back end of the entrance roof, and the windows stand clear above the tiles.
    f.use(KINGDOM.stone, 'masonry').box(0, 214, -262, 128, 128, 128).use(trim, 'ashlar').box(0, 342, -262, 136, 6, 136);
    k.tower(f, 0, -262, 51, 76, { y: 346 }); for (let i = 0; i < 6; i++) f.at(0, 369, -262, () => arch(f, 0, 0, 51.2, 13, 25, trim, GLOW, { glow: 0.6 }), { ry: i * PI / 3 });      // between the arrow slits
    for (const s of SIDES) {
        k.tower(f, s * 150, -344, 31, 306); k.tower(f, s * 284, -126, 31, 206, { flag: false }); k.tower(f, s * 388, -350, 64, 238); k.tower(f, s * 388, 250, 62, 168);
        // Wings with a covered walk along the court
        k.wall(f, s * 392, -58, 112, 440, 88); palaceRoof(s * 392, 88, -58, 112, 440, 66, 7, true); cresting(s * 392, 160, -58, 430, true);
        f.at(s * 335, 0, -58, () => { for (let i = 0; i < 9; i++) arch(f, (i - 4) * 46, 2, 0, 27, 54, trim, 0x2c2622, { glow: 0, point: 0.4, rim: 5 }); for (let i = 0; i < 9; i++) arch(f, (i - 4) * 46, 63, 0, 11, 17, trim, GLOW, { glow: 0.4, rim: 2 }); }, { ry: -s * PI / 2 });
        f.at(s * 449, 0, -58, () => { for (let i = 0; i < 9; i++) arch(f, (i - 4) * 46, 34, 0, 12, 36, trim, GLOW, { glow: 0.4 }); }, { ry: s * PI / 2 });
        // Front wall and gate towers
        k.wall(f, s * 214, 250, 224, 34, 76); f.use(KINGDOM.stone, 'masonry').battlement(s * 214, 76, 250, 224, 38, { size: 12, h: 12, gap: 11, thick: 6 });
        k.tower(f, s * 116, 250, 25, 128, { flag: false }); f.use(0xffffff, 'damask', { team: 1 }); for (const u of [178, 250]) { f.quad([s * u - 15, 12, 269], [s * u + 15, 12, 269], [s * u + 15, 66, 268.6], [s * u - 15, 66, 268.6], true); }
        f.use(gold, 'metal'); for (const u of [178, 250]) emblem(f, KINGDOM, s * u, 42, 270.2, 9); 
        // Gardens
        hedges(f, s * 200, 60, 178, 190); garden(f, s * 200, 4, 150, 52, [0xb03a4c, 0x5d8236]); garden(f, s * 200, 116, 150, 52, [0xe0c24a, 0x5d8236]); tree(f, s * 146, 60, 'cypress', 0.95); tree(f, s * 254, 60, 'cypress', 0.95); tree(f, s * 200, 60, 'round', 1.15); tree(f, s * 296, 196, 'cypress', 1.1);
        f.use(trim, 'ashlar').box(s * 86, -2, 14, 34, 16, 48).box(s * 86, 14, 14, 38, 4, 52).guest('statue:mount', s * 86, 18, 14, { s: 1.05 }); banner(f, s * 96, 0, 186, KINGDOM, { h: 92, w: 27, ry: s > 0 ? 0 : PI }); torch(f, s * 84, 0, 272, 44); f.vent(s * 84, 50, 272, 'torch', 2);
        f.use(KINGDOM.stone, 'masonry').box(s * 190, 300, -300, 18, 62, 18).box(s * 190, 360, -300, 24, 5, 24); f.vent(s * 190, 372, -300, 'smoke', 2);
    }
    f.use(KINGDOM.stone, 'masonry').box(0, 100, 250, 196, 24, 30, { bottom: true }).use(trim, 'ashlar').box(0, 122, 250, 200, 5, 36).use(KINGDOM.stone, 'masonry').battlement(0, 127, 250, 190, 34, { size: 12, h: 12, gap: 10, thick: 6 }); f.use(gold, 'metal'); emblem(f, KINGDOM, 0, 112, 266.5, 11);
    fountain(f, 0xe6decb, 'limestone'); f.guest('statue:elite', 0, 63, 95, { s: 0.95 });
}

// ------------------------------------------------------------- Sun Emirate: domes over a long pool

export function emiratePalace(f, { e, EMIRATE, arch }) {
    const pale = 0xf3e6c8, gold = EMIRATE.gold, water = 0x2f97a8;
    f.use(0xe0c795, 'sandstone').box(0, -5, 70, 650, 8.4, 350); f.use(pale, 'flagstone').box(0, -5, 150, 150, 9.2, 330);
    f.use(EMIRATE.stone, 'sandstone').box(0, -8, -255, 596, 36, 306, { taper: 0.985 }); stairs(f, 176, 28, 0xe9d7ad, 'sandstone'); carpet(f, 40, 28, 40);
    // Terraces of domes climbing to the great one
    e.block(f, 0, -258, 568, 276, 104, { y: 28, windows: 38, colour: pale }); e.block(f, 0, -266, 400, 212, 58, { y: 132, windows: 34, colour: pale });
    e.dome(f, 0, 190, -266, 104, { drum: 0.46, team: 0.65 });
    for (const s of SIDES) {
        for (const z of [-350, -182]) e.dome(f, s * 164, 190, z, 30); e.dome(f, s * 240, 132, -258, 36); e.dome(f, s * 240, 132, -172, 22); e.dome(f, s * 240, 132, -346, 22);
        // Minarets as tall as the great dome, and a slimmer pair beside the portal
        e.block(f, s * 388, -350, 128, 128, 84, { windows: 32 }); e.minaret(f, s * 388, -350, 29, 330, 60); for (const a of SIDES) for (const b of SIDES) e.dome(f, s * 388 + a * 48, 84, -350 + b * 48, 11);
        e.minaret(f, s * 112, -126, 13, 272, 26);
        // Wings: an arcade below, a row of little domes above
        e.block(f, s * 394, -58, 110, 440, 72, { windows: 36 }); for (let i = 0; i < 6; i++) e.dome(f, s * 394, 72, -238 + i * 72, 25, i % 2 ? { colour: pale, team: 0.06, surface: 'adobe' } : {});
        f.at(s * 338, 0, -58, () => e.arcade(f, 0, 10, 400, 52, 11, 18), { ry: -s * PI / 2 });
        e.block(f, s * 388, 250, 126, 126, 106, { windows: 31 }); e.dome(f, s * 388, 106, 250, 47); for (const a of SIDES) for (const b of SIDES) e.dome(f, s * 388 + a * 50, 106, 250 + b * 50, 9);
        e.block(f, s * 214, 250, 224, 32, 58); e.block(f, s * 116, 250, 42, 42, 116); e.dome(f, s * 116, 116, 250, 16);
        for (let i = 0; i < 4; i++) arch(f, s * (150 + i * 46), 16, 266.6, 18, 22, EMIRATE.dome, i % 2 ? 0x7ccbcc : 0xffc66b,
            { glow: 0.47, point: 0.45, surface: 'glaze' });
        e.arcade(f, s * 196, -98, 186, 64, 5, 30);
        // Shaded court: palms, flower beds, carpets and cushions
        for (const [x, z, t] of [[186, 8, 1.4], [184, 206, 1.5], [128, 212, 1.1], [292, 204, 1.2], [300, -40, 1.1]]) tree(f, s * x, z, 'palm', t);
        garden(f, s * 216, 150, 70, 92, [0xd2527a, 0x5d8236, 0xe8a63a]); f.use(pale, 'sandstone').box(s * 142, -4, 100, 58, 10, 190).use(water, 'glaze', { detail: DETAIL.pool }).box(s * 142, 0, 100, 48, 6.8, 180); e.awning(f, s * 236, 52, 20, 92, 50); f.use(0xb5432e, 'damask').box(s * 236, 3, 48, 80, 1.8, 46).use(gold, 'damask').box(s * 236, 3.8, 48, 62, 1.8, 30);
        [0xc9502e, 0xe0a83a, 0x3f8f7a, 0x8a4a8c].forEach((c, i) => f.use(c, 'cloth').ball(s * 236 - 30 + i * 20, 8, 36, 8, { sy: 0.7, seg: 8 })); banner(f, s * 90, 0, 226, EMIRATE, { h: 92, w: 27, ry: s > 0 ? 0 : PI });
    }
    // The portal: a tall glazed arch, wide enough for elephants
    f.use(pale, 'limestone').box(0, 26, -126, 186, 186, 52).use(EMIRATE.trim, 'sandstone').box(0, 208, -126, 194, 8, 58);
    e.block(f, 0, -126, 186, 52, 3, { y: 212 });
    e.inlay(f, 0, 190, -99, 174, 16);
    for (const s of SIDES) {
        e.inlay(f, s * 79, 28, -99, 16, 162);
        arch(f, s * 58, 158, -99, 11, 23, EMIRATE.trim, 0x58cbc4, { point: 0.48, glow: 0.66 });
    }
    arch(f, 0, 28, -99.5, 112, 152, 0x25888d, 0x12414c, { recess: 11, point: 0.42, surface: 'glaze', rim: 10 });
    arch(f, 0, 28, -97.5, 66, 100, gold, 0x1b696b, { recess: 6, point: 0.42, surface: 'metal', rim: 4 });
    door(f, 0, -94, 46, 66, EMIRATE, { arch: 0.42, frame: 5, y: 28 });
    for (const s of SIDES) {
        const x = s * 46;
        f.use(gold, 'bronze').lathe(x, 28, -92, [[5.6, 0], [5.6, 7], [3, 10], [3, 76], [5.6, 80], [5.6, 84], [0, 84]], { seg: 10 });
        f.use(0xffbf50, 'glass', { glow: 0.72, detail: DETAIL.lantern }).lathe(x, 112, -92, [[3, 0], [5, 5], [5, 11], [3, 15]], { seg: 8 });
        f.use(gold, 'metal').cone(x, 127, -92, 5, 8, { seg: 8 }).vent(x, 120, -87, 'lantern', 35);
    }
    f.use(gold, 'metal'); emblem(f, EMIRATE, 0, 155, -95, 15);
    f.use(pale, 'limestone').box(0, 98, 250, 196, 20, 28, { bottom: true });
    f.faces(0, 250, 196, 28, () => e.inlay(f, 0, 101, 0.8, 192, 13), [0, 2]);
    e.dome(f, 0, 118, 250, 24);
    fountain(f, pale, 'sandstone', water);
    f.use(gold, 'metal').lathe(0, 63, 95, [[5, 0], [3, 5], [6.8, 10], [4, 15], [0, 24]], { seg: 12 });
    beast(f, -292, 150, 'camel', 0.7, 1.1); beast(f, 292, 130, 'camel', 2.4, 1.1);
}

// ------------------------------------------------------------- Iron Host: a mountain of tiled roofs

export function ironPalace(f, { r, IRON }) {
    const stone = IRON.stone, pale = 0xa7a49c, gold = IRON.gold;
    const base = (x, z, w, d, h, t = 0.86) => f.use(stone, 'masonry').box(x, -8, z, w, h + 8, d, { taper: t }).use(pale, 'ashlar').box(x, h - 2, z, w * t + 4, 5, d * t + 4);
    f.use(0x8f8a80, 'ashlar').box(0, -5, 70, 650, 8.2, 350); f.use(0xb3ada0, 'flagstone').box(0, -5, 150, 120, 9, 330);
    // Two stone terraces, then five roofs one above the other
    base(0, -255, 596, 306, 46, 0.94); base(0, -262, 500, 244, 84, 0.93);
    f.use(pale, 'ashlar').battlement(0, 46, -255, 558, 284, { size: 4, h: 13, gap: 15, thick: 4, opening: 120 });
    f.use(IRON.timber, 'cedar').box(0, 58, -395, 558, 3, 4);
    for (const s of SIDES) f.box(s * 169.5, 58, -115, 219, 3, 4);
    // Painted walls stand clear under every roof; green-black tiles alternate with the owner's colour.
    const tiers = [[412, 186, 66, 30, 0.5], [326, 146, 52, 28, 0.06], [246, 112, 46, 26, 0.5], [174, 84, 42, 24, 0.06], [112, 62, 40, 60, 0.6]];
    let y = 86;
    for (const [w, d, h, high, team] of tiers) {
        r.pavilion(f, 0, y, -266, w, d, h, high, { over: 19, lift: 15, ridge: false, bays: Math.round(w / 36) | 1,
            team, glow: 0.6, royal: true, entry: y === 86 ? 46 : 0 });
        y += h + high * 0.78;
    }
    f.use(gold, 'metal').lathe(0, y + 8, -266, [[5, 0], [8, 6], [3, 12], [6, 18], [2, 26], [0, 40]], { seg: 8 });
    // The throne porch: red columns, a broad gable and the tiger in gold
    for (const u of [-66, -40, 40, 66]) f.use(IRON.timber, 'cedar').cyl(u, 84, -134, 6, 72, { seg: 10 }).use(gold, 'metal').cyl(u, 84, -134, 7.4, 5, { seg: 10 }).cyl(u, 148, -134, 7.4, 5, { seg: 10 });
    f.use(IRON.timber, 'cedar').box(0, 154, -150, 152, 9, 44, { bottom: true }).use(0x49271e, 'boards').gableWall(0, 162, -160, 152, 62, 60, { turn: true });
    f.use(IRON.roof, 'pantile', { team: 0.4 }).gable(0, 162, -160, 152, 62, 60, { turn: true, over: 14, thick: 6 });
    for (const s of SIDES) {
        f.use(0x3f1e18, 'cedar').bar([s * 90, 153, -116], [0, 227, -116], 7);
        f.use(gold, 'metal').bar([s * 90, 154, -112], [0, 228, -112], 2.4).bar([s * 65, 164, -128], [s * 20, 200, -128], 2);
    }
    f.use(gold, 'metal').box(0, 161, -127, 144, 2, 1.5).ball(0, 230, -115, 5, { seg: 8 });
    f.at(0, 185, -127, () => {
        f.cyl(0, 0, 0, 20, 2, { seg: 24 }).use(0x71261e, 'damask').cyl(0, 2, 0, 17.7, 1, { seg: 24 });
    }, { rx: PI / 2 });
    emblem(f, { ...IRON, sign: gold }, 0, 185, -123.5, 13);
    stairs(f, 168, 46, pale, 'ashlar'); for (let i = 0; i < 6; i++) f.use(pale, 'ashlar').box(0, 40, -112 - i * 5, 110, 6 + (i + 1) * 6.6, 8); carpet(f, 40, 46, 40);
    door(f, 0, -171, 60, 60, IRON, { arch: 0.05, y: 86 });
    for (const s of SIDES) {
        // Corner keeps of three roofs at the back and two at the front
        base(s * 388, -350, 136, 136, 78, 0.84); r.pavilion(f, s * 388, 80, -350, 94, 94, 48, 24, { over: 16, lift: 12, ridge: false, team: 0.5 }); r.pavilion(f, s * 388, 146, -350, 70, 70, 42, 22, { over: 16, lift: 12, ridge: false, team: 0.06 }); r.pavilion(f, s * 388, 206, -350, 48, 48, 38, 42, { over: 15, lift: 13, team: 0.6 });
        base(s * 388, 250, 130, 130, 62, 0.84); r.pavilion(f, s * 388, 64, 250, 90, 90, 46, 24, { over: 16, lift: 12, ridge: false, team: 0.06 }); r.pavilion(f, s * 388, 128, 250, 62, 62, 40, 42, { over: 15, lift: 13, team: 0.6 });
        // Long halls with a red gallery on the court
        f.use(stone, 'masonry').box(s * 394, -8, -58, 116, 26, 452).use(pale, 'ashlar').box(s * 394, 15, -58, 118, 4, 454); r.pavilion(f, s * 394, 18, -58, 84, 420, 60, 42, { over: 18, lift: 14, team: 0.06, glow: 0.6 });
        f.use(stone, 'masonry').box(s * 214, -8, 250, 226, 56, 36, { taperZ: 0.8, taper: 1 }).use(IRON.plaster, 'plaster').box(s * 214, 48, 250, 226, 20, 18).use(IRON.roof, 'tile', { team: 0.35 }).gable(s * 214, 68, 250, 228, 14, 24, { over: 8, thick: 4 });
        for (let i = 0; i < 4; i++) f.use(gold, 'metal').ball(s * (150 + i * 44), 58, 259.6, 5, { sz: 0.3, seg: 8 });
        // Lantern avenue, guardian beasts, blossom
        for (const z of [-14, 60, 136, 206]) r.lantern(f, s * 80, z, 1.6); f.use(pale, 'ashlar').box(s * 108, -2, -60, 36, 24, 50).box(s * 108, 22, -60, 40, 4, 54).guest('statue:mount', s * 108, 26, -60, { s: 1.15 });
        tree(f, s * 168, 24, 'plum', 1.5); tree(f, s * 262, 110, 'plum', 1.7); tree(f, s * 180, 190, 'plum', 1.35); garden(f, s * 232, 22, 80, 60, [0xc9566e, 0x5d8236]); rack(f, s * 290, 190, IRON); rack(f, s * 252, 196, IRON, { kind: 'axe' });
        f.use(0xd9d0ba, 'gravel').box(s * 212, -5, 108, 160, 9, 74); for (const [x, z, q] of [[180, 98, 12], [206, 122, 8], [236, 96, 10]]) f.use(0x7d786e, 'rock').ball(s * x, 3, z, q, { seg: 7, flat: true });
        banner(f, s * 134, 0, 206, IRON, { h: 104, w: 28, ry: s > 0 ? 0 : PI });
        for (const u of [92, 130, 168]) r.hung(f, s * u, 132, -157, 26);
        r.hung(f, s * 52, 136, -130, 20); r.hung(f, s * 60, 80, 262, 15); r.hung(f, s * 30, 80, 262, 15);
    }
    // Gate of three roofs over the avenue
    for (const s of SIDES) for (const z of [238, 262]) f.use(stone, 'ashlar').box(s * 108, -4, z, 18, 14, 18).use(IRON.timber, 'planks').cyl(s * 108, 10, z, 6.5, 94, { seg: 10 });
    f.use(IRON.timber, 'planks').box(0, 94, 250, 236, 10, 34, { bottom: true }).use(gold, 'metal').box(0, 97, 267.4, 220, 3, 1).use(0xffffff, 'damask', { team: 1 }).box(0, 100, 268, 64, 22, 2); r.pavilion(f, 0, 104, 250, 226, 34, 18, 22, { over: 20, lift: 16, bays: 7, team: 0.5 });
    emblem(f, { ...IRON, sign: gold }, 0, 111, 270.4, 9);
    // A bronze cauldron on a stone drum
    f.use(pale, 'ashlar').lathe(0, 0, 95, [[46, -4], [46, 7], [38, 8], [38, 16], [0, 16]], { seg: 12, sharp: true });
    f.use(0x857968, 'bronze').lathe(0, 16, 95, [[14, 0], [20, 4], [32, 20], [34, 34], [29, 40], [33, 45], [27, 45], [24, 38]], { seg: 18, repeats: 7 });
    for (const s of SIDES) f.curve([[s * 30, 54, 95], [s * 44, 64, 95], [s * 36, 76, 95], [s * 26, 64, 95]], 3, 3, 6);
    f.use(gold, 'metal').cyl(0, 40, 95, 33.6, 2, { seg: 18, cap: false }).cyl(0, 59, 95, 33, 2, { seg: 18, cap: false });
    f.use(0xeb6016, 'rock', { glow: 0.88, detail: DETAIL.hearth }).cyl(0, 53, 95, 26, 3, { seg: 18 });
    f.vent(0, 57, 95, 'brazier', 22).vent(0, 66, 95, 'smoke', 2);
}

// ------------------------------------------------------------- Night Court: a cathedral with a throne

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
    for (const s of SIDES) for (const z of [-366, -158]) {
        const out = z < -300 ? PI : 0, front = z + (out ? -31 : 31);
        f.use(stone, 'ashlar').box(s * 176, 20, z, 214, 58, 62).use(NIGHT.roof, 'slate', { team: 0.12 }).hip(s * 176, 78, z, 214, 34, 62, { over: 6 });
        f.at(s * 176, 0, front, () => { corbels(f, 214, 71, trim, { pitch: 10 }); f.use(trim, 'ashlar').box(0, 30, 0, 216, 2.6, 4); for (let i = 0; i < 5; i++) { const u = (i - 2) * 41; lancet(f, u, 35, 0, 14, 33, trim, i % 2 ? NIGHT.glow : GLOW); f.use(stone, 'ashlar').box(u + 20, 20, 3, 7, 48, 9).use(trim, 'ashlar').box(u + 20, 50, 3.4, 8.4, 2.4, 10.4); } }, { ry: out });
        for (let i = 0; i < 5; i++) n.pinnacle(f, s * 176 + (i - 2) * 41 + 20, 76, z + (out ? -30 : 30), 0.9);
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
        for (let i = 0; i < 5; i++) { const u = s * (144 + i * 38); arch(f, u, 10, 264.6, 18, 38, trim, 0x2a2834, { glow: 0, point: 0.45 }); if (i % 2) { f.use(0xffffff, 'damask', { team: 1 }).quad([u - 7, 14, 267.6], [u + 7, 14, 267.6], [u + 7, 43, 267.2], [u - 7, 43, 267.2], true).tri([u - 7, 14, 267.6], [u, 8, 267.8], [u + 7, 14, 267.6]); f.use(silver, 'metal'); emblem(f, { ...NIGHT, sign: silver }, u, 31, 268.4, 4.6); } } f.at(s * 214, 0, 264, () => corbels(f, 224, 48, trim, { pitch: 10 }));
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

// ------------------------------------------------------------- Warlike Clan: the hall of the high chief

export function clanPalace(f, { c, CLAN }) {
    const { timber, trim } = CLAN, dusky = 0x53391f, gold = 0xd9a440, rope = 0xc2ac7c, woods = [timber, 0x5c4028, 0x7a583a, 0x634a30];
    const shield = (x, y, z, r, i) => f.at(x, y, z, () => { f.use([0xaa997c, 0xc9a24c, 0x7a3a2a][i % 3], 'planks', { team: i % 3 ? 0 : 1 }).cyl(0, 0, 0, r, 2.4, { seg: 11 }).use([0x3a2c22, 0x7a3a2a, 0xe0cfa4][i % 3], 'planks'); for (const q of [0, PI / 2]) f.at(0, 2.8, 0, () => f.quad([-r * 0.86, 0, r * 0.17], [r * 0.86, 0, r * 0.17], [r * 0.86, 0, -r * 0.17], [-r * 0.86, 0, -r * 0.17]), { ry: q + i }); f.use(0x8a8d90, 'metal').cone(0, 2.4, 0, r * 0.3, r * 0.2, { seg: 6 }); f.use(0x8a7a5c, 'metal').cyl(0, 0.3, 0, r * 1.06, 1.6, { seg: 11, cap: false }); }, { rx: PI / 2 });
    // Stakes of every age, tied with two ropes
    const stakes = (x0, z0, x1, z1, h) => { const L = Math.hypot(x1 - x0, z1 - z0), m = Math.round(L / 10.4), at = (t, y, out) => [x0 + (x1 - x0) * t + (z1 - z0) / L * out, y, z0 + (z1 - z0) * t - (x1 - x0) / L * out]; for (let i = 0; i <= m; i++) { const t = i / m, top = h + i * 7 % 13, r = 5.6 + i * 3 % 4 * 0.35; f.use(woods[i * 7 % 4], 'logs', { jitter: 0.16 }).cyl(...at(t, -8, 0), r, top + 8, { seg: 6, cap: false }).use(0xa98658, 'planks', { jitter: 0.12 }).cone(...at(t, top, 0), r, 15, { seg: 6 }); } for (const y of [0.3, 0.74]) for (const q of SIDES) f.use(rope, 'cloth').curve(Array.from({ length: Math.round(m / 3) + 1 }, (_, i) => at(Math.min(1, i * 3 / m), h * y + (i % 2) * 2, q * 6.4)), 1.3, 1.3, 4); };
    // A lodge of sewn hides over a bent ridge, its poles crossing at either end
    const lodge = (x, z, s, ry, k) => f.at(x, 0, z, () => {
        const hides = [0xa07a4e, 0x8a6238, 0xb99a6a, 0x74502e], spot = (u, v, q) => [q * (24 * (1 - v) ** 1.25 + 0.4), 36 * v - sin(u * PI) * 3.4 * v, (u - 0.5) * 50 + (v < 0.01 ? (u * 10 % 2 - 1) * 1.6 : 0)];
        for (const q of SIDES) for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const own = i === 2, p = (a, b) => spot((i + a) / 5, (j + b) / 4, q); f.use(own ? 0xffffff : hides[(i * 3 + j + k) % 4], own ? 'cloth' : 'leather', { team: own ? 0.9 : 0, jitter: 0.1 }).quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), true); }
        f.use(0xe0d2ac, 'cloth'); for (const q of SIDES) { for (let i = 1; i < 5; i++) f.curve([0, 0.34, 0.67, 1].map(v => { const p = spot(i / 5, v, q); return [p[0] + q * 0.6, p[1] + 0.4, p[2]]; }), 0.55, 0.55, 4); f.use(dusky, 'logs'); for (const e of [0, 1]) f.beam([q * 25, -2, (e - 0.5) * 51], [q * -9, 48, (e - 0.5) * 51], 1.7, 1.2, 6); f.use(0xe0d2ac, 'cloth'); for (const u of [0.1, 0.5, 0.9]) f.beam(spot(u, 0.05, q), [q * 37, 0, (u - 0.5) * 60], 0.4, 0.4, 4); }
        f.use(hides[k % 4], 'fur'); for (const q of SIDES) f.quad([q * 23, 0, 25], [q * 7, 0, 25.6], [q * 1, 33, 25.4], [q * 1, 33, 25], true); f.use(0x1d1510, 'plain').tri([-9, 0, 24.6], [9, 0, 24.6], [0, 30, 24.6]); f.use(0xb99a6a, 'fur').quad([-23, 0, -25], [23, 0, -25], [0, 35, -25], [0, 35, -25], true); c.skull(f, 0, 40, 27, 0.75);
    }, { s, ry });
    // Benches and a long table after a feast
    const feast = (x, z, ry, length) => f.at(x, 0, z, () => { f.use(0x8d6a42, 'planks').box(0, 14, 0, length, 3, 17, { bottom: true }).use(dusky, 'logs'); for (const s of SIDES) f.beam([s * length * 0.38, -1, -7], [s * length * 0.38, 14, 6], 1.8, 1.8, 6).beam([s * length * 0.38, -1, 7], [s * length * 0.38, 14, -6], 1.8, 1.8, 6).use(0x7a583a, 'planks').box(0, 7, s * 17, length * 0.94, 2.4, 7, { bottom: true }).use(dusky, 'logs'); for (const s of SIDES) for (const q of SIDES) f.cyl(s * length * 0.36, -1, q * 17, 1.7, 8, { seg: 6 });
        for (let i = 0; i < 7; i++) { const u = (i / 6 - 0.5) * length * 0.84, v = i % 2 ? 4.6 : -4.6; if (i % 3 === 0) f.use(0x9c5a32, 'leather').ball(u, 19, v * 0.4, 3.6, { sx: 1.5, sy: 0.8, seg: 8 }).use(CLAN.bone, 'ivory').beam([u + 4, 19, v * 0.4], [u + 9, 20, v * 0.4], 0.8, 0.8, 5); else f.use(0x6a4526, 'planks').cyl(u, 17, v, 1.8, 4.4, { seg: 7 }).use(0xe8e0cc, 'plain').cyl(u, 21, v, 1.6, 0.8, { seg: 7 }).use(0x9a8360, 'planks').cyl(u + 4, 17, -v, 3, 0.8, { seg: 9 }); } }, { ry });

    f.use(0x7a6444, 'dirt').box(0, -5, 70, 660, 7.6, 360); f.use(0x9a8f7c, 'cobble').box(0, -5, 150, 110, 9, 320);
    // Trodden straw, and split logs laid over the mud to every door
    for (let i = 0; i < 26; i++) { const s = SIDES[i % 2], q = f.random() * PI; f.use(0xb99a58, 'thatch', { jitter: 0.14 }).at(s * (90 + f.random() * 220), 2.9 + i * 0.02, -70 + f.random() * 290, () => f.quad([-13, 0, 6], [12, 0, 9], [15, 0, -5], [-9, 0, -8]), { ry: q }); }
    for (const s of SIDES) for (let i = 0; i < 17; i++) f.use(woods[i % 4], 'planks', { jitter: 0.14 }).box(s * (72 + i * 15), -1, 120 + i % 3 * 1.6, 13, 5.4, 34 + i * 5 % 6);
    // An earthwork held by a wall of boulders, grown over, with steps of split stone
    f.use(0x5f6a3a, 'turf').box(0, -8, -255, 600, 46, 306, { taper: 0.93 });
    const bank = (length, gap, draw) => { for (let j = 0; j < 2; j++) for (let i = 0, m = Math.round(length / 25); i < m; i++) { const u = (i + 0.5 + j * 0.5) / m * length - length / 2; if (Math.abs(u) < gap || Math.abs(u) > length / 2 - 8) continue; draw(u, 5 + j * 15, j, 15 - j * 3 + i * 5 % 6); } };
    f.faces(0, -255, 600, 306, (length, side) => bank(length, side ? 0 : 100, (u, y, j, r) => f.use([CLAN.stone, 0x8f897c, 0x6c675e][(u + 999 | 0) % 3], 'rock', { jitter: 0.14 }).ball(u, y, -4 - j * 7, r, { seg: 6, sy: 0.78, flat: true, lump: 0.14 })));
    for (let i = 0; i < 46; i++) { const side = i % 4, u = (i * 0.618 % 1 - 0.5), at = side % 2 ? [(side === 1 ? 1 : -1) * 287, u * 280 - 255] : [u * 560, side ? -401 : -110]; if (side === 0 && Math.abs(at[0]) < 104) continue; f.guest(i % 5 ? 'plant:tuft' : 'plant:fern', at[0], 36, at[1], { ry: i, s: 1.2 + i % 3 * 0.3 }); }
    stairs(f, 160, 36, 0x9a8f7c, 'rock', { rail: timber }); for (const s of SIDES) { f.use(dusky, 'logs').cyl(s * 86, -4, -42, 6.5, 44, { seg: 8 }).use(gold, 'metal').cyl(s * 86, 30, -42, 7.4, 3, { seg: 8 }); c.skull(f, s * 86, 48, -40, 1.5); }

    // The great hall, and over its heart a tower of shingled roofs like scales, as on a stave church
    c.longhouse(f, 0, -262, 500, 178, 66, 112, { y: 34, frontGap: 234, smoke: false, fine: true, team: 0, dormers: [-205, -154, 154, 205] });
    c.longhouse(f, 0, -190, 150, 150, 84, 96, { turn: true, y: 34, smoke: false, fine: true, team: 0 });
    const tier = (y, w, h, high, team) => {
        f.use(timber, 'planks').box(0, y, -272, w, h, w); f.faces(0, -272, w, w, length => {
            for (let u = -length / 2; u <= length / 2 + 1; u += length / 4) f.use(dusky, 'logs').cyl(u, y, 1, 4.4, h, { seg: 8 }).use(gold, 'metal').cyl(u, y + h * 0.16, 1, 5, 2, { seg: 8 }).cyl(u, y + h * 0.8, 1, 5, 2, { seg: 8 });
            for (let i = 0; i < 4; i++) {
                const u = (i - 1.5) * length / 4;
                if (i === 0 || i === 3) sash(f, u, y + h * 0.2, 0.55, Math.min(16, length * 0.11), h * 0.4, dusky, 0xffb459, { glow: 0.82 });
                else shield(u, y + h * 0.42, 2, Math.min(10, length / 10), i + w % 3);
            }
            f.use(0x3a271a, 'planks').box(0, y + h - 9, 2.6, length + 6, 9, 4); knotwork(f, -length / 2, y + h - 4.5, length / 2, y + h - 4.5, 5, 7, gold, 0.8);
        });
        f.use(0x4a3524, 'shingle').hip(0, y + h, -272, w, high, w, { over: 16, ridge: 0, thick: 7 });
        hipCourses(f, 0, y + h, -272, w, high, { over: 16, thick: 7, surface: 'shingle', tints: [0x6a4c34, 0x5a3f2b, 0x775840, 0x51402f], moss: 0.05, drop: 0.5, step: 10, rise: 3 });
        // The owner's colour runs along every eave and up every hip
        f.faces(0, -272, w + 32, w + 32, length => { f.use(0x958363, 'cedar', { team: 0.9 }).box(0, y + h - 1, 0, length, 7, 3.4).use(gold, 'metal').box(0, y + h + 6, 0, length, 1.6, 4); for (let u = -length / 2 + 8; u < length / 2; u += 13) f.use(0x958363, 'cedar', { team: 0.9 }).tri([u - 5, y + h, 0.6], [u, y + h - 9, 0.6], [u + 5, y + h, 0.6]).tri([u + 5, y + h, 0.4], [u, y + h - 9, 0.4], [u - 5, y + h, 0.4]); });
        for (const a of SIDES) for (const b of SIDES) { f.use(0x958363, 'cedar', { team }).beam([a * (w / 2 + 16), y + h + 8, -272 + b * (w / 2 + 16)], [a * 2, y + h + high + 8, -272 + b * 2], 3.2, 2.2, 6); c.dragon(f, a * (w / 2 + 7), y + h - 4, -272 + b * (w / 2 + 7), 1.15, -Math.atan2(b, a), gold); }
    };
    tier(176, 168, 54, 62, 0.9); tier(262, 116, 50, 54, 0.9); tier(340, 72, 42, 74, 0.9);
    f.use(CLAN.bone, 'ivory'); for (const s of SIDES) f.curve([[0, 446, -272], [s * 12, 452, -272], [s * 22, 464, -272], [s * 29, 482, -272], [s * 26, 504, -272]], 5, 0.8, 9); f.use(timber, 'logs').cyl(0, 440, -272, 5, 30, { seg: 7 }).use(gold, 'metal').ball(0, 472, -272, 5, { seg: 8 });

    // The chief's door: carved posts wound with gold, mammoth tusks, a bull's skull above
    door(f, 0, -113, 58, 78, CLAN, { arch: 0.2, frame: 10, y: 36 }); knotwork(f, -34, 40, -34, 112, -108, 8, gold, 1); knotwork(f, 34, 40, 34, 112, -108, 8, gold, 1); c.skull(f, 0, 150, -105, 3.4);
    for (const s of SIDES) {
        for (let i = 0, tusk = [[52, 34, -98], [63, 58, -93], [66, 84, -89], [58, 108, -86], [42, 126, -85], [24, 134, -87]]; i < 5; i++) { const [p, q] = [tusk[i], tusk[i + 1]], r = i => 7 * (1 - i / 5.6); f.use([0xd9c9a0, 0xe2d5b2, 0xe8dec4, 0xeee6d2, 0xf2ecdc][i], 'ivory').beam([s * p[0], p[1], p[2]], [s * q[0], q[1], q[2]], r(i), r(i + 1), 10); } f.use(gold, 'metal').cyl(s * 52, 34, -98, 8.6, 5, { seg: 10 });
        f.use(dusky, 'logs').cyl(s * 60, 34, -114, 6, 92, { seg: 8 }); shield(s * 46, 160, -107, 8, 0); for (const u of [104, 226]) { f.use(0x8a6238, 'fur').quad([s * u - 12, 54, -166], [s * u + 12, 54, -166], [s * u + 9, 92, -168], [s * u - 9, 92, -168], true); }

        c.palisade(f, s * 388, -350, 66, 78); c.watch(f, s * 388, -350, 88, 186); f.use(CLAN.stone, 'rubble').box(s * 388, -8, 250, 136, 36, 136, { taper: 0.9 }); c.watch(f, s * 388, 250, 92, 146);
        for (const [z, w, h] of [[-350, 88, 186], [250, 92, 146]]) {
            hipCourses(f, s * 388, h + 42, z, w, w * 0.6, { over: 11, thick: 5, ridge: 0 }); f.faces(s * 388, z, w * 1.16, w * 1.16, length => { for (let i = 0; i < 4; i++) shield((i - 1.5) * length / 4.4, h + 12, 4, 9.4, i + (z > 0)); f.use(rope, 'cloth').curve([0, 1, 2, 3, 4, 5, 6].map(i => [(i / 6 - 0.5) * length, h - 6 - (i % 2) * 7, 2]), 1, 1, 5); });
            f.use(dusky, 'logs').cyl(s * 388, h + 42 + w * 0.6, z, 2.4, 22, { seg: 6 }); c.skull(f, s * 388, h + 66 + w * 0.6, z + 1, 1.3); f.use(0xffffff, 'damask', { team: 1 }).quad([s * 388 - 13, h - 44, z + w * 0.6], [s * 388 + 13, h - 44, z + w * 0.6], [s * 388 + 13, h - 2, z + w * 0.585], [s * 388 - 13, h - 2, z + w * 0.585], true); f.at(0, h - 22, z + w * 0.6 + 1.4, () => emblem(f, { ...CLAN, sign: gold }, s * 388, 0, 0, 8));
        }
        for (let i = 0; i < 12; i++) { const q = i / 12 * PI * 2; f.use([CLAN.stone, 0x8f897c][i % 2], 'rock', { jitter: 0.14 }).ball(s * 388 + cos(q) * 76, 2, 250 + sin(q) * 76, 8 + i * 5 % 6, { seg: 7, sy: 0.8, flat: true, lump: 0.14 }); }
        // Feasting halls down both sides, backed by the outer palisade
        c.longhouse(f, s * 388, -58, 88, 400, 40, 78, { turn: true, smoke: false, team: 0, fine: true }); for (const z of [-170, 40]) { f.use(dusky, 'planks').box(s * 388, 112, z, 20, 20, 22).use(CLAN.roof, 'thatch').gable(s * 388, 132, z, 22, 12, 24, { turn: true, over: 6, thick: 4 }); f.vent(s * 388, 142, z, 'smoke', 1.4); } stakes(s * 452, -280, s * 452, 180, 70);
        stakes(s * 106, 250, s * 322, 250, 68); for (let i = 0; i < 4; i++) c.skull(f, s * (140 + i * 48), 88, 253, 1.2); for (let i = 0; i < 3; i++) shield(s * (164 + i * 48), 42, 258, 13, i);
        // Gate posts carved as totems; war trophies and cooking fires inside
        c.totem(f, s * 108, 250, 150); c.totem(f, s * 112, -40, 132); c.totem(f, s * 100, 178, 104); banner(f, s * 132, 0, 208, CLAN, { h: 100, w: 28, ry: s > 0 ? 0 : PI }); torch(f, s * 84, 0, 272, 46); f.vent(s * 84, 52, 272, 'torch', 2); torch(f, s * 78, 0, -30, 46); f.vent(s * 78, 52, -30, 'torch', 2);
        lodge(s * 196, -28, 1.35, -s * 0.4, 0); lodge(s * 278, 52, 1.2, -s * 0.9, 2); feast(s * 196, 62, s * 0.15, 78); c.hides(f, s * 306, 170, s * 1.2); c.hides(f, s * 318, 118, s * 1.4); rack(f, s * 156, 222, CLAN, { kind: 'axe' }); rack(f, s * 262, 222, CLAN); logPile(f, s * 300, -62, 60, 1.4, 4); barrel(f, s * 142, 34, 10, 22); barrel(f, s * 156, 24, 10, 22); barrel(f, s * 148, 28, 8, 15, 22); beast(f, s * 246, 160, 'bear', s * 0.8, 1.2);
        // A war drum, and the block where arguments end
        f.use(0x6a4526, 'planks').lathe(s * 178, 0, 168, [[15, 0], [18, 10], [15, 21]], { seg: 14 }).use(0xe0cfa4, 'leather').cyl(s * 178, 21, 168, 15.4, 1.2, { seg: 14 }).use(0xffffff, 'damask', { team: 1 }).cyl(s * 178, 8, 168, 18.4, 4.6, { seg: 14, cap: false }); f.use(0x7a583a, 'logs').cyl(s * 308, -1, 10, 10, 15, { seg: 9 }).use(0x8a6339, 'planks').beam([s * 308, 16, 10], [s * 308 + 15, 34, 16], 1.1, 1, 5).use(0xc9d0d6, 'metal').box(s * 308 - 1, 14, 10, 8, 7, 1.6, { taper: 0.6 });
        for (const [x, z] of [[330, 206], [322, -90], [126, -72], [330, 74], [214, 238]]) f.guest('plant:tuft', s * x, 2, z, { ry: x, s: 1.4 });
    }
    f.use(timber, 'logs').at(0, 112, 250, () => f.cyl(0, -124, 0, 8, 248, { seg: 10, bottom: true }), { rz: PI / 2 }); f.at(0, 126, 250, () => f.cyl(0, -112, 0, 6, 224, { seg: 10, bottom: true }), { rz: PI / 2 }); f.use(rope, 'cloth'); for (let u = -100; u <= 100; u += 25) f.at(u, 119, 250, () => f.cyl(0, -1.5, 0, 15, 3, { seg: 9, cap: false }), { rz: PI / 2, sz: 0.62 }); knotwork(f, -86, 112, -24, 112, 258.4, 8, gold, 1); knotwork(f, 24, 112, 86, 112, 258.4, 8, gold, 1); c.skull(f, 0, 134, 260, 2.5);
    for (const s of SIDES) { f.use(0xffffff, 'damask', { team: 1 }).quad([s * 62 - 17, 78, 258], [s * 62 + 17, 78, 258], [s * 62 + 17, 108, 257.4], [s * 62 - 17, 108, 257.4], true).tri([s * 62 - 17, 78, 258], [s * 62, 68, 258.4], [s * 62 + 17, 78, 258]); emblem(f, { ...CLAN, sign: gold }, s * 62, 92, 259.4, 8); }
    // The moot fire in a ring of standing stones, a boar on the spit
    f.at(0, 0, 95, () => { f.ringOf(12, 46, i => { f.use([CLAN.stone, 0x8f897c, 0x6c675e][i % 3], 'rock', { jitter: 0.14 }).box(0, -6, 0, 9, 24 + i % 3 * 8, 15, { taper: 0.72, dx: i % 2 * 2 - 1 }).use(0xb5402c, 'plain').box(-4.2, 9, 0, 0.8, 8, 1.6).box(-4.2, 12, 0, 0.8, 1.6, 6); }); f.use(dusky, 'logs'); for (const s of SIDES) f.beam([s * 27, -2, -7], [s * 24, 42, 1], 1.7, 1.5, 6).beam([s * 27, -2, 7], [s * 24, 42, -1], 1.7, 1.5, 6); f.use(0x3a3632, 'metal').beam([-31, 39, 0], [31, 39, 0], 1.1, 1.1, 6).use(0x8a4a26, 'leather').ball(0, 38, 0, 7.6, { sx: 1.8, seg: 12 }).ball(14, 38, 0, 4.8, { sx: 1.3, seg: 9 }); for (const [x, z] of [[-9, 4], [-9, -4], [9, 4], [9, -4]]) f.beam([x, 35, z], [x * 1.3, 27, z * 1.2], 2, 1.1, 6); });
    campfire(f, 0, 95, 24, true); f.vent(0, 52, 95, 'smoke', 3);
}
