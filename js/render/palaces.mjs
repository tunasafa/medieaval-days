import { door, rack, stall, paving, banner, torch, garden, tree, beast, campfire, emblem, tent, logPile, barrel } from './props.mjs';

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

// A strip of cloth in the owner's colour laid over stairs and court
const carpet = (f, w, high, z1) => { f.use(0xffffff, 'cloth', { team: 1 }).box(0, 1.6, (z1 - 46) / 2 + 0.5, w, 2.6, z1 + 46); for (let i = 0; i < 9; i++) { const z = -46 - 64 * (i + 0.5) / 9; f.box(0, high * (i + 1) / 9 - 0.6, z, w, 1.6, 7.4); } f.use(0xe3b750, 'cloth'); for (const s of SIDES) f.box(s * (w / 2 - 2), 2.2, (z1 - 46) / 2 + 0.5, 2.6, 2.6, z1 + 46); };

function hedges(f, x, z, w, d, hex = 0x4a6432) {
    f.use(hex, 'turf', { jitter: 0.08 });
    for (const s of SIDES) f.box(x, -2, z + s * d / 2, w + 8, 13, 8).box(x + s * w / 2, -2, z, 8, 13, d - 8);
}

function fountain(f, stone, surface, water = 0x3f8fb0) {
    f.use(stone, surface).lathe(0, 0, 95, [[46, -4], [46, 8], [43, 14], [38, 14], [38, 6]], { seg: 20 }).use(water, 'metal').cyl(0, 4, 95, 38, 6, { seg: 20 });
    f.use(stone, surface).lathe(0, 9, 95, [[9, 0], [5, 8], [5, 20], [24, 27], [24, 30], [0, 30]], { seg: 16 }).use(water, 'metal').cyl(0, 38, 95, 20, 2, { seg: 16 }).use(stone, surface).lathe(0, 38, 95, [[4, 0], [3, 14], [12, 19], [12, 21], [0, 21]], { seg: 12 });
}

// ------------------------------------------------------------- Crown Kingdom: a royal chateau

export function kingdomPalace(f, { k, KINGDOM, arch, GLOW }) {
    const cream = 0xddd3bc, gold = 0xe0b84e, trim = KINGDOM.trim;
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
    f.use(cream, 'ashlar').box(0, 26, -258, 560, 132, 268);
    storey(0, 30, -258, 560, 268, 70, { skip: 92 }); storey(0, 100, -258, 560, 268, 56, { skip: 92, win: 13 });
    f.use(trim, 'ashlar').battlement(0, 158, -258, 564, 272, { size: 7, h: 11, gap: 7, thick: 5 }); f.box(0, 168, -258 + 134, 564, 3, 6).box(0, 168, -258 - 134, 564, 3, 6).box(282, 168, -258, 6, 3, 272).box(-282, 168, -258, 6, 3, 272);
    f.use(cream, 'ashlar').box(0, 156, -262, 452, 62, 196); storey(0, 160, -262, 452, 196, 58, { bay: 44, win: 12, skip: 84 });
    k.roof(f, 0, 218, -262, 452, 196, 112, { dormers: 8, gable: KINGDOM.stone }); cresting(0, 336, -262, 450);

    // The state entrance: columns, balcony, rose window, royal arms in gold
    f.use(cream, 'ashlar').box(0, 26, -138, 168, 196, 62); k.roof(f, 0, 222, -150, 168, 88, 92, { turn: true, gable: KINGDOM.stone });
    door(f, 0, -107, 60, 92, KINGDOM, { arch: 0.4, frame: 9, y: 28 });
    for (const u of [-72, -47, 47, 72]) f.use(0xf0e8d6, 'plain').lathe(u, 28, -94, [[8, 0], [8, 5], [5.4, 8], [4.8, 92], [8, 99], [8, 103]], { seg: 12 });
    f.use(trim, 'ashlar').box(0, 131, -98, 176, 10, 30); f.battlement(0, 141, -98, 176, 30, { size: 5, h: 12, gap: 6, thick: 4 }); f.box(0, 152, -85, 176, 3, 5);
    f.at(0, 186, -106, () => { f.use(trim, 'ashlar').at(0, 0, 0, () => f.cyl(0, 0, 0, 31, 4, { seg: 24 }), { rx: PI / 2 }).use(0x7fb2e0, 'glass', { glow: 0.6 }).at(0, 0, 1.4, () => f.cyl(0, 0, 0, 25, 4, { seg: 24 }), { rx: PI / 2 }); f.use(trim, 'ashlar'); for (let i = 0; i < 4; i++) f.at(0, 0, 5.8, () => f.box(0, -25, 0, 2.4, 50, 1.6), { rz: i * PI / 4 }); });
    f.use(gold, 'metal'); emblem(f, KINGDOM, 0, 252, -103, 17);
    for (const s of SIDES) { k.tower(f, s * 96, -132, 25, 246); arch(f, s * 60, 148, -106, 13, 46, trim, GLOW); }

    // Skyline: the king's tower and its companions
    k.tower(f, 0, -300, 56, 388); for (let i = 0; i < 8; i++) f.at(0, 300, -300, () => arch(f, 0, 0, 54, 13, 42, trim, GLOW, { glow: 0.6 }), { ry: i * PI / 4 });
    for (const s of SIDES) {
        k.tower(f, s * 150, -344, 31, 306); k.tower(f, s * 284, -126, 31, 206, { flag: false }); k.tower(f, s * 388, -350, 64, 238); k.tower(f, s * 388, 250, 62, 168);
        // Wings with a covered walk along the court
        k.wall(f, s * 392, -58, 112, 440, 88); k.roof(f, s * 392, 88, -58, 112, 440, 66, { turn: true, gable: KINGDOM.stone, dormers: 7 }); cresting(s * 392, 160, -58, 430, true);
        f.at(s * 335, 0, -58, () => { for (let i = 0; i < 9; i++) arch(f, (i - 4) * 46, 2, 0, 27, 54, trim, 0x2c2622, { glow: 0, point: 0.4, rim: 5 }); for (let i = 0; i < 9; i++) arch(f, (i - 4) * 46, 63, 0, 11, 17, trim, GLOW, { glow: 0.4, rim: 2 }); }, { ry: -s * PI / 2 });
        f.at(s * 449, 0, -58, () => { for (let i = 0; i < 9; i++) arch(f, (i - 4) * 46, 34, 0, 12, 36, trim, GLOW, { glow: 0.4 }); }, { ry: s * PI / 2 });
        // Front wall and gate towers
        k.wall(f, s * 214, 250, 224, 34, 76); f.use(KINGDOM.stone, 'masonry').battlement(s * 214, 76, 250, 224, 38, { size: 12, h: 12, gap: 11, thick: 6 });
        k.tower(f, s * 116, 250, 25, 128, { flag: false }); f.use(0xffffff, 'cloth', { team: 1 }); for (const u of [178, 250]) { f.quad([s * u - 15, 12, 269], [s * u + 15, 12, 269], [s * u + 15, 66, 268.6], [s * u - 15, 66, 268.6], true); }
        f.use(gold, 'metal'); for (const u of [178, 250]) emblem(f, KINGDOM, s * u, 42, 270.2, 9); 
        // Gardens
        hedges(f, s * 200, 60, 178, 190); garden(f, s * 200, 4, 150, 52, [0xb03a4c, 0x5d8236]); garden(f, s * 200, 116, 150, 52, [0xe0c24a, 0x5d8236]); tree(f, s * 146, 60, 'cypress', 0.95); tree(f, s * 254, 60, 'cypress', 0.95); tree(f, s * 200, 60, 'round', 1.15); tree(f, s * 296, 196, 'cypress', 1.1);
        f.use(trim, 'ashlar').box(s * 86, -2, 14, 34, 16, 48).box(s * 86, 14, 14, 38, 4, 52).guest('statue:mount', s * 86, 18, 14, { s: 1.05 }); banner(f, s * 96, 0, 186, KINGDOM, { h: 92, w: 27, ry: s > 0 ? 0 : PI }); torch(f, s * 84, 0, 272, 44); f.vent(s * 84, 50, 272, 'torch', 2);
        f.use(KINGDOM.stone, 'masonry').box(s * 190, 300, -300, 18, 62, 18).box(s * 190, 360, -300, 24, 5, 24); f.vent(s * 190, 372, -300, 'smoke', 2);
    }
    f.use(KINGDOM.stone, 'masonry').box(0, 100, 250, 196, 24, 30, { bottom: true }).use(trim, 'ashlar').box(0, 122, 250, 200, 5, 36).use(KINGDOM.stone, 'masonry').battlement(0, 127, 250, 190, 34, { size: 12, h: 12, gap: 10, thick: 6 }); f.use(gold, 'metal'); emblem(f, KINGDOM, 0, 112, 266.5, 11);
    fountain(f, 0xe6decb, 'ashlar'); f.guest('statue:elite', 0, 58, 95, { s: 0.95 });
}

// ------------------------------------------------------------- Sun Emirate: domes over a long pool

export function emiratePalace(f, { e, EMIRATE, arch }) {
    const pale = 0xf3e6c8, gold = EMIRATE.gold, water = 0x2f97a8;
    f.use(0xe0c795, 'sandstone').box(0, -5, 70, 650, 8.4, 350); f.use(pale, 'flagstone').box(0, -5, 150, 150, 9.2, 330);
    f.use(EMIRATE.stone, 'sandstone').box(0, -8, -255, 596, 36, 306, { taper: 0.985 }); stairs(f, 176, 28, 0xe9d7ad, 'sandstone'); carpet(f, 40, 28, 40);
    // Terraces of domes climbing to the great one
    e.block(f, 0, -258, 568, 276, 104, { y: 28, windows: 38, colour: pale }); e.block(f, 0, -266, 400, 212, 58, { y: 132, windows: 34, colour: pale });
    f.use(pale, 'adobe').cyl(0, 190, -266, 112, 34, { seg: 28 }); f.at(0, 190, -266, () => f.ringOf(18, 112, () => { f.use(EMIRATE.dome, 'glaze', { team: 0.5 }).box(0, 4, 0, 2.4, 26, 22); }));
    e.dome(f, 0, 222, -266, 104, { drum: 0.16 }); f.use(gold, 'metal').cyl(0, 236, -266, 107, 5, { seg: 28 });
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
        for (let i = 0; i < 4; i++) f.at(s * (150 + i * 46), 0, 266.4, () => { arch(f, 0, 4, 0, 24, 40, EMIRATE.dome, 0xe9d7ad, { glow: 0, point: 0.45, surface: 'glaze' }); });
        e.arcade(f, s * 196, -98, 186, 64, 5, 30);
        // Shaded court: palms, flower beds, carpets and cushions
        for (const [x, z, t] of [[186, 8, 1.4], [184, 206, 1.5], [128, 212, 1.1], [292, 204, 1.2], [300, -40, 1.1]]) tree(f, s * x, z, 'palm', t);
        garden(f, s * 216, 150, 70, 92, [0xd2527a, 0x5d8236, 0xe8a63a]); f.use(pale, 'sandstone').box(s * 142, -4, 100, 58, 10, 190).use(water, 'metal').box(s * 142, 0, 100, 48, 6.8, 180); e.awning(f, s * 236, 52, 20, 92, 50); f.use(0xb5432e, 'cloth').box(s * 236, 3, 48, 80, 1.8, 46).use(gold, 'cloth').box(s * 236, 3.8, 48, 62, 1.8, 30);
        [0xc9502e, 0xe0a83a, 0x3f8f7a, 0x8a4a8c].forEach((c, i) => f.use(c, 'cloth').ball(s * 236 - 30 + i * 20, 8, 36, 8, { sy: 0.7, seg: 8 })); banner(f, s * 90, 0, 226, EMIRATE, { h: 92, w: 27, ry: s > 0 ? 0 : PI });
    }
    // The portal: a tall glazed arch, wide enough for elephants
    f.use(pale, 'adobe').box(0, 26, -126, 186, 186, 52).use(EMIRATE.trim, 'adobe').box(0, 208, -126, 194, 8, 58); e.block(f, 0, -126, 186, 52, 3, { y: 212 });
    f.use(EMIRATE.dome, 'glaze', { team: 0.5 }).box(0, 188, -100, 168, 14, 2).box(-82, 30, -100, 9, 158, 2).box(82, 30, -100, 9, 158, 2);
    arch(f, 0, 28, -100, 112, 152, EMIRATE.dome, 0x2b211c, { glow: 0, point: 0.42, surface: 'glaze', rim: 9 }); arch(f, 0, 28, -98, 66, 100, gold, 0x1c5f68, { glow: 0, point: 0.42, surface: 'metal', rim: 4 }); door(f, 0, -94, 46, 66, EMIRATE, { arch: 0.42, frame: 5, y: 28 });
    f.use(gold, 'metal'); emblem(f, EMIRATE, 0, 158, -95, 15);
    f.use(pale, 'adobe').box(0, 98, 250, 196, 20, 28, { bottom: true }).use(EMIRATE.dome, 'glaze', { team: 0.6 }).box(0, 101, 250, 190, 11, 30, { bottom: true }); e.dome(f, 0, 118, 250, 24);
    fountain(f, pale, 'sandstone', water); beast(f, -292, 150, 'camel', 0.7, 1.1); beast(f, 292, 130, 'camel', 2.4, 1.1);
}

// ------------------------------------------------------------- Iron Host: a mountain of tiled roofs

export function ironPalace(f, { r, IRON, GLOW }) {
    const stone = IRON.stone, pale = 0xa7a49c, gold = IRON.gold;
    const base = (x, z, w, d, h, t = 0.86) => f.use(stone, 'masonry').box(x, -8, z, w, h + 8, d, { taper: t }).use(pale, 'ashlar').box(x, h - 2, z, w * t + 4, 5, d * t + 4);
    f.use(0x8f8a80, 'ashlar').box(0, -5, 70, 650, 8.2, 350); f.use(0xb3ada0, 'flagstone').box(0, -5, 150, 120, 9, 330);
    // Two stone terraces, then five roofs one above the other
    base(0, -255, 596, 306, 46, 0.94); base(0, -262, 500, 244, 84, 0.93); f.use(pale, 'ashlar').battlement(0, 46, -255, 558, 284, { size: 4, h: 13, gap: 15, thick: 4 }); for (const s of SIDES) f.use(IRON.timber, 'planks').box(0, 58, -255 + s * 140, 558, 3, 4);
    // Painted walls stand clear under every roof; green-black tiles alternate with the owner's colour.
    const tiers = [[412, 186, 66, 30, 0.5], [326, 146, 52, 28, 0.06], [246, 112, 46, 26, 0.5], [174, 84, 42, 24, 0.06], [112, 62, 40, 60, 0.6]];
    let y = 86;
    for (const [w, d, h, high, team] of tiers) {
        r.pavilion(f, 0, y, -266, w, d, h, high, { over: 19, lift: 15, ridge: false, bays: Math.round(w / 36) | 1, team, glow: 0.6 });
        f.use(gold, 'metal'); for (const a of SIDES) { f.box(0, y + h + 1, -266 + a * (d / 2 + 17), w + 30, 3.4, 2.4); f.box(a * (w / 2 + 17), y + h + 1, -266, 2.4, 3.4, d + 30); for (const b of SIDES) f.curve([[a * (w / 2 + 17), y + h + 16, -266 + b * (d / 2 + 17)], [a * (w / 2 + 25), y + h + 22, -266 + b * (d / 2 + 25)], [a * (w / 2 + 25), y + h + 33, -266 + b * (d / 2 + 25)]], 3, 1, 5); }
        y += h + high * 0.78;
    }
    f.use(gold, 'metal').lathe(0, y + 8, -266, [[5, 0], [8, 6], [3, 12], [6, 18], [2, 26], [0, 40]], { seg: 8 });
    // The throne porch: red columns, a broad gable and the tiger in gold
    for (const u of [-66, -40, 40, 66]) f.use(IRON.timber, 'planks').cyl(u, 84, -134, 6, 72, { seg: 10 }).use(gold, 'metal').cyl(u, 84, -134, 7.4, 5, { seg: 10 }).cyl(u, 148, -134, 7.4, 5, { seg: 10 });
    f.use(IRON.timber, 'planks').box(0, 154, -150, 152, 9, 44, { bottom: true }).use(IRON.plaster, 'plaster').gableWall(0, 162, -160, 152, 62, 60, { turn: true }).use(IRON.roof, 'tile', { team: 0.7 }).gable(0, 162, -160, 152, 62, 60, { turn: true, over: 14, thick: 6 }).use(gold, 'metal').ball(0, 226, -124, 6, { seg: 8 }); emblem(f, IRON, 0, 184, -128, 17);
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
        banner(f, s * 134, 0, 206, IRON, { h: 104, w: 28, ry: s > 0 ? 0 : PI }); for (let i = 0; i < 5; i++) r.hung(f, s * (34 + i * 36), 128, -150); r.hung(f, s * 60, 92, 262); r.hung(f, s * 30, 92, 262);
    }
    // Gate of three roofs over the avenue
    for (const s of SIDES) for (const z of [238, 262]) f.use(stone, 'ashlar').box(s * 108, -4, z, 18, 14, 18).use(IRON.timber, 'planks').cyl(s * 108, 10, z, 6.5, 94, { seg: 10 });
    f.use(IRON.timber, 'planks').box(0, 94, 250, 236, 10, 34, { bottom: true }).use(gold, 'metal').box(0, 97, 267.4, 220, 3, 1).use(0xffffff, 'cloth', { team: 1 }).box(0, 100, 268, 64, 22, 2); r.pavilion(f, 0, 104, 250, 226, 34, 18, 22, { over: 20, lift: 16, bays: 7, team: 0.5 });
    f.use(gold, 'metal'); emblem(f, IRON, 0, 111, 270.4, 9);
    // A bronze cauldron on a stone drum
    f.use(pale, 'ashlar').lathe(0, 0, 95, [[46, -4], [46, 7], [38, 8], [38, 16], [0, 16]], { seg: 12, sharp: true }).use(0x6a5640, 'metal').lathe(0, 16, 95, [[14, 0], [20, 4], [32, 20], [34, 34], [29, 40], [33, 45], [27, 45], [24, 38]], { seg: 18 }).use(GLOW, 'plain', { glow: 0.7 }).cyl(0, 50, 95, 22, 3, { seg: 12 }); for (const s of SIDES) f.use(0x6a5640, 'metal').curve([[s * 30, 54, 95], [s * 44, 64, 95], [s * 36, 76, 95], [s * 26, 64, 95]], 3, 3, 6); f.vent(0, 66, 95, 'smoke', 2);
}

// ------------------------------------------------------------- Night Court: a cathedral with a throne

export function nightPalace(f, { n, NIGHT, arch, GLOW }) {
    const stone = NIGHT.stone, trim = NIGHT.trim;
    f.use(0x585866, 'ashlar').box(0, -5, 70, 650, 8.4, 350); f.use(0x8a8796, 'flagstone').box(0, -5, 150, 130, 9.2, 330);
    f.use(0x4d4d5c, 'rubble').box(0, -8, -255, 594, 32, 304).use(trim, 'ashlar').box(0, 21, -255, 600, 4, 310); stairs(f, 168, 24, trim); carpet(f, 44, 24, 300);
    // Long nave, transept to the court and a low aisle all round
    n.nave(f, 0, -262, 540, 112, 154, 118, { fly: true, bays: 12, team: 0.3, y: 22 }); n.nave(f, 0, -230, 128, 220, 168, 128, { turn: true, bays: 5, team: 0.4, y: 22 });
    for (const s of SIDES) for (const z of [-366, -158]) { f.use(stone, 'ashlar').box(s * 176, 20, z, 214, 58, 62).use(NIGHT.roof, 'slate', { team: 0.3 }).hip(s * 176, 78, z, 214, 34, 62, { over: 6 }); for (let i = 0; i < 5; i++) { f.at(s * 176 + (i - 2) * 41, 22, z + (z < -300 ? -31 : 31), () => arch(f, 0, 12, 0, 14, 36, trim, i % 2 ? NIGHT.glow : GLOW, { glow: 0.8, point: 0.42 }), { ry: z < -300 ? PI : 0 }); n.pinnacle(f, s * 176 + (i - 2) * 41 + 20, 76, z + (z < -300 ? -30 : 30), 0.9); } }
    n.spire(f, 0, -262, 84, 330, 188, { flag: true, y: 20 });                                  // the great spire
    for (const s of SIDES) { n.spire(f, s * 90, -136, 48, 250, 138, { flag: true, y: 20 }); n.spire(f, s * 262, -262, 54, 214, 120, { y: 20 }); }
    // West front: three portals under a great rose
    door(f, 0, -117, 54, 92, NIGHT, { arch: 0.5, frame: 11, y: 24 }); for (const s of SIDES) arch(f, s * 45, 24, -117, 18, 58, trim, 0x1a1722, { glow: 0, point: 0.5, rim: 5 });
    f.at(0, 168, -118, () => { f.use(trim, 'ashlar').at(0, 0, 0, () => f.cyl(0, 0, 0, 39, 5, { seg: 28 }), { rx: PI / 2 }).use(NIGHT.glow, 'glass', { glow: 0.9 }).at(0, 0, 2, () => f.cyl(0, 0, 0, 33, 5, { seg: 28 }), { rx: PI / 2 }); f.use(trim, 'ashlar'); for (let i = 0; i < 6; i++) f.at(0, 0, 7.4, () => f.box(0, -33, 0, 2.6, 66, 1.6), { rz: i * PI / 6 }); f.at(0, 0, 4, () => f.cyl(0, 0, 0, 10, 5, { seg: 12 }), { rx: PI / 2 }); });
    for (const s of SIDES) {
        n.spire(f, s * 388, -350, 104, 216, 150, { flag: true }); n.spire(f, s * 388, 250, 98, 132, 124, { flag: true });
        // Cloister wings: lancets outside, dark arches on the court, a forest of pinnacles
        f.use(stone, 'ashlar').box(s * 394, -8, -58, 104, 92, 440).use(trim, 'ashlar').box(s * 394, 78, -58, 110, 5, 444).use(NIGHT.roof, 'slate', { team: 0.3 }).gable(s * 394, 84, -58, 104, 76, 440, { turn: true, over: 7, thick: 4 }); f.use(stone, 'ashlar').gableWall(s * 394, 84, -58, 104, 76, 438, { turn: true }).use(0x23242b, 'metal').box(s * 394, 162, -58, 3, 4, 440); for (let z = -270; z < 160; z += 18) f.cone(s * 394, 165, z, 1.8, 10, { seg: 4 });
        for (let i = 0; i < 10; i++) { const z = -264 + i * 45.6; f.at(s * 341, 0, z + 22, () => { if (i < 9) arch(f, 0, 3, 0, 30, 62, trim, 0x211f2a, { glow: 0, point: 0.5, rim: 5 }); }, { ry: -s * PI / 2 }); f.at(s * 447, 0, z + 22, () => { if (i < 9) arch(f, 0, 22, 0, 14, 48, trim, i % 3 === 1 ? NIGHT.glow : GLOW, { glow: 0.8, point: 0.42 }); }, { ry: s * PI / 2 }); f.use(stone, 'ashlar').box(s * 449, -8, z, 16, 68, 9); n.pinnacle(f, s * 450, 58, z, 1); n.pinnacle(f, s * 344, 80, z, 0.85); }
        f.use(stone, 'ashlar').box(s * 214, -8, 250, 226, 66, 28).use(trim, 'ashlar').box(s * 214, 54, 250, 230, 5, 33); for (let i = 0; i < 6; i++) n.pinnacle(f, s * (124 + i * 38), 58, 250, 1); for (let i = 0; i < 5; i++) arch(f, s * (144 + i * 38), 8, 264.6, 18, 40, trim, 0x2a2834, { glow: 0, point: 0.45 });
        n.spire(f, s * 116, 250, 38, 122, 74);
        for (const z of [0, 92, 178]) n.statue(f, s * 92, z, 1.4); n.lamp(f, s * 72, 46, 58); n.lamp(f, s * 72, 214, 58); for (const [x, z, t] of [[196, 8, 1.8], [282, 120, 1.6], [176, 196, 1.5]]) tree(f, s * x, z, 'dead', t);
        hedges(f, s * 226, 66, 130, 92, 0x343a3a); garden(f, s * 226, 66, 108, 70, [0x7a3a8c, 0x3f5233, 0x5a2a4a]); banner(f, s * 128, 0, 212, NIGHT, { h: 104, w: 28, ry: s > 0 ? 0 : PI }); for (const [x, z, t] of [[286, -40, 0.1], [306, -24, -0.12], [270, -20, 0.05]]) n.grave(f, s * x, z, t);
    }
    // Pointed arch over the gate
    f.use(stone, 'ashlar').box(0, 100, 250, 200, 16, 22, { bottom: true }).gableWall(0, 116, 250, 196, 52, 20, { turn: true }).use(NIGHT.roof, 'slate', { team: 0.4 }).gable(0, 116, 250, 196, 52, 20, { turn: true, over: 7, thick: 4 }).use(NIGHT.glow, 'glass', { glow: 0.8 }).at(0, 134, 260.6, () => f.cyl(0, 0, 0, 13, 2, { seg: 14 }), { rx: PI / 2 }); n.pinnacle(f, 0, 168, 250, 1.2);
    fountain(f, trim, 'ashlar', 0x4a3f78); f.guest('statue:elite', 0, 58, 95, { s: 1.05 });
}

// ------------------------------------------------------------- Warlike Clan: the hall of the high chief

export function clanPalace(f, { c, CLAN }) {
    const { timber, trim, roof } = CLAN;
    const stakes = (x0, z0, x1, z1, h) => { const L = Math.hypot(x1 - x0, z1 - z0), m = Math.round(L / 10.4); for (let i = 0; i <= m; i++) { const t = i / m, top = h + i * 7 % 13; f.use(timber, 'logs', { jitter: 0.15 }).cyl(x0 + (x1 - x0) * t, -8, z0 + (z1 - z0) * t, 6, top + 8, { seg: 6, cap: false }).cone(x0 + (x1 - x0) * t, top, z0 + (z1 - z0) * t, 6, 15, { seg: 6 }); } };
    f.use(0x8a7350, 'dirt').box(0, -5, 70, 660, 7.6, 360); f.use(0x9a8f7c, 'cobble').box(0, -5, 150, 110, 9, 320);
    // An earthwork faced with boulders, steps of split stone
    f.use(0x525a34, 'turf').box(0, -8, -255, 600, 46, 306, { taper: 0.93 }); for (let i = 0; i < 22; i++) { const u = -286 + i * 27.2; if (Math.abs(u) > 96) f.use(CLAN.stone, 'rock', { jitter: 0.12 }).ball(u, 6, -106 - i % 3 * 4, 14 + i * 5 % 7, { seg: 7, flat: true, lump: 0.1 }); }
    stairs(f, 160, 36, 0x9a8f7c, 'rock', { rail: timber });
    // The great hall, and over its heart a tower of roofs like scales
    c.longhouse(f, 0, -262, 500, 178, 66, 112, { y: 34, smoke: false }); c.longhouse(f, 0, -190, 150, 150, 84, 96, { turn: true, y: 34, smoke: false });
    const tier = (y, w, h, high, team) => { f.use(timber, 'logs').box(0, y, -272, w, h, w); f.faces(0, -272, w, w, length => { for (let u = -length / 2; u <= length / 2 + 1; u += length / 4) f.use(0x53391f, 'logs').cyl(u, y, 1, 4.4, h, { seg: 7 }); for (let i = 0; i < 4; i++) f.use([0xffffff, 0xc9a24c][i % 2], 'planks', { team: i % 2 ? 0 : 1 }).at(-length / 2 + (i + 0.5) * length / 4, y + h * 0.5, 2, () => f.cyl(0, 0, 0, Math.min(10, length / 10), 3, { seg: 12 }), { rx: PI / 2 }); }); f.use(roof, 'thatch', { team }).hip(0, y + h, -272, w, high, w, { over: 24, ridge: 0.3, thick: 9 }); for (const a of SIDES) for (const b of SIDES) c.dragon(f, a * (w / 2 + 14), y + h - 4, -272 + b * (w / 2 + 14), 1.15, -Math.atan2(b, a)); };
    tier(176, 168, 54, 62, 0.45); tier(262, 116, 50, 54, 0.08); tier(340, 72, 42, 74, 0.55);
    f.use(CLAN.bone, 'plain'); for (const s of SIDES) f.curve([[0, 446, -272], [s * 18, 460, -272], [s * 30, 484, -272], [s * 24, 506, -272]], 5, 1, 7); f.use(timber, 'logs').cyl(0, 440, -272, 5, 30, { seg: 7 });
    door(f, 0, -113, 58, 78, CLAN, { arch: 0.2, frame: 10, y: 36 }); c.skull(f, 0, 152, -108, 4.2); for (const s of SIDES) { f.use(CLAN.bone, 'plain').curve([[s * 52, 34, -100], [s * 66, 78, -92], [s * 52, 118, -88], [s * 22, 138, -90]], 7, 2, 8); }
    for (const s of SIDES) {
        c.palisade(f, s * 388, -350, 66, 78); c.watch(f, s * 388, -350, 88, 186); f.use(CLAN.stone, 'rubble').box(s * 388, -8, 250, 136, 36, 136, { taper: 0.9 }); c.watch(f, s * 388, 250, 92, 146);
        // Feasting halls down both sides, backed by the outer palisade
        c.longhouse(f, s * 388, -58, 88, 400, 40, 78, { turn: true, smoke: false, team: 0.2 }); stakes(s * 452, -280, s * 452, 180, 70);
        stakes(s * 106, 250, s * 322, 250, 68); f.use(0x53391f, 'logs').at(s * 214, 46, 242, () => f.cyl(0, -108, 0, 4, 216, { seg: 6 }), { rz: PI / 2 }); for (let i = 0; i < 4; i++) c.skull(f, s * (140 + i * 48), 84, 252, 1.1);
        // Gate posts carved as totems; war trophies and cooking fires inside
        c.totem(f, s * 108, 250, 150); c.totem(f, s * 112, -40, 132); c.totem(f, s * 100, 178, 104); banner(f, s * 132, 0, 208, CLAN, { h: 100, w: 28, ry: s > 0 ? 0 : PI }); torch(f, s * 84, 0, 272, 46); f.vent(s * 84, 52, 272, 'torch', 2); torch(f, s * 78, 0, -30, 46); f.vent(s * 78, 52, -30, 'torch', 2);
        tent(f, s * 196, -24, CLAN, 1.5, -s * 0.4); tent(f, s * 262, 64, CLAN, 1.35, -s * 0.8); c.hides(f, s * 170, 92, s * 0.5); c.hides(f, s * 300, 170, s * 1.2); rack(f, s * 190, 160, CLAN, { kind: 'axe' }); rack(f, s * 246, 190, CLAN); logPile(f, s * 300, 12, 60, 1.4, 4); barrel(f, s * 152, 44, 10, 22); barrel(f, s * 168, 34, 10, 22); beast(f, s * 226, 128, 'bear', s * 0.8, 1.2);
    }
    f.use(timber, 'logs').at(0, 112, 250, () => f.cyl(0, -124, 0, 8, 248, { seg: 8, bottom: true }), { rz: PI / 2 }); f.at(0, 126, 250, () => f.cyl(0, -112, 0, 6, 224, { seg: 8, bottom: true }), { rz: PI / 2 }); c.skull(f, 0, 134, 258, 3); for (const s of SIDES) f.use(0xffffff, 'cloth', { team: 1 }).quad([s * 62 - 17, 92, 258], [s * 62 + 17, 92, 258], [s * 62 + 17, 118, 258], [s * 62 - 17, 118, 258], true);
    // The moot fire in a ring of standing stones
    f.at(0, 0, 95, () => f.ringOf(12, 44, i => f.use(CLAN.stone, 'rock', { jitter: 0.12 }).box(0, -6, 0, 9, 24 + i % 3 * 8, 15, { taper: 0.76 }))); campfire(f, 0, 95, 28, true); f.vent(0, 10, 95, 'fire', 9); f.vent(0, 40, 95, 'smoke', 3);
}
