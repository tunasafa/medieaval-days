import { crag } from './nature.mjs';
import { Form } from './shapes.mjs';
import { door, crate, barrel, hay, logPile, rail, yard, paving, banner, pennant, torch, dummy, rack, targetButt, anvil, forge, trough, well, cart, wheel, laundry,
    garden, tree, crane, stall, tent, beast, campfire, boatHull, jetty } from './props.mjs';

export const WALL_HEIGHT = 109;
export const GATE_CLEARANCE = 88;

// Five ways of building. Each people has its own walls, roofs, openings and
// yards; only the footprints match, because those belong to the game rules.
const GLOW = 0xffc46a;

const KINGDOM = { emblem: 'crown', stone: 0xb7ae9c, trim: 0xd2c9b4, plaster: 0xeadfc6, timber: 0x54382a, door: 0x6d4627, roof: 0x5f7284, roofSurface: 'slate', tile: 0xa65a3c, cloth: 0xffffff, fence: 'post', deck: 0x8f6d47 };
const EMIRATE = { emblem: 'sun', stone: 0xd8b888, stoneSurface: 'sandstone', trim: 0xf0dcb4, trimSurface: 'adobe', plaster: 0xe9d0a2, timber: 0x7a5232, door: 0x2f6f74, roof: 0xd9c090, roofSurface: 'adobe', dome: 0x2f8f94, gold: 0xe9b949, cloth: 0xffffff, fence: 'wall', target: 0x2f7f86, trough: 0xd8b888, deck: 0xa8835a };
const IRON = { emblem: 'tiger', sign: 0x3a2320, stone: 0x85837e, trim: 0x9d3b2c, trimSurface: 'planks', plaster: 0xe4ddcc, timber: 0x8d2f25, door: 0x7c2a22, roof: 0x4a5a58, roofSurface: 'tile', dark: 0x2e2a29, gold: 0xd9a440, cloth: 0xffffff, fence: 'wall', cap: 0x4a5a58, deck: 0x6f5238 };
const NIGHT = { emblem: 'moon', stone: 0x74727c, trim: 0x96939f, plaster: 0x55556a, timber: 0x2c2430, door: 0x3d2240, roof: 0x353746, roofSurface: 'slate', cloth: 0xffffff, fence: 'iron', glow: 0xc79bff, target: 0x7a3fa8, deck: 0x453b45 };
const CLAN = { emblem: 'paw', stone: 0x7f7a70, trim: 0x8a6540, trimSurface: 'planks', plaster: 0xa08058, timber: 0x6a4a30, door: 0x4f3220, roof: 0xa98a50, roofSurface: 'thatch', turf: 0x6f8040, bone: 0xe8dec4, cloth: 0xffffff, fence: 'stakes', deck: 0x7a5a3a };

// ---------------------------------------------------------------- shared bits

function archOutline(w, h, point = 0.34) {
    const a = w / 2, spring = h * (1 - point);
    return [[-a, 0], [a, 0], [a, spring], [a * 0.82, spring + (h - spring) * 0.45], [a * 0.46, spring + (h - spring) * 0.8], [0, h], [-a * 0.46, spring + (h - spring) * 0.8], [-a * 0.82, spring + (h - spring) * 0.45], [-a, spring]];
}

function arch(f, x, y, z, w, h, frame, pane, { rim = 3, point = 0.34, glow = 0.55, surface = 'ashlar' } = {}) {
    f.at(x, y, z, () => {
        f.use(frame, surface).slab(archOutline(w + rim * 2, h + rim, point), 0, 4);
        f.use(pane, glow ? 'glass' : 'plain', { glow }).slab(archOutline(w, h, point), 1, 4);
    });
}

function lattice(f, x, y, z, w, h, frame, pane, glow = 0.3) {
    f.use(frame, 'planks').box(x, y - 2, z, w + 5, h + 4, 3).use(pane, 'cloth', { glow }).box(x, y, z + 1, w, h, 2.4).use(frame, 'planks');
    for (let i = 1; i < 4; i++) f.box(x - w / 2 + w * i / 4, y, z + 2.4, 1.3, h, 1.4);
    f.box(x, y + h * 0.48, z + 2.4, w, 1.4, 1.4);
}

function stack(f, x, z, base, h, colour, surface = 'masonry', s = 13) {
    f.use(colour, surface).box(x, base, z, s, h, s).box(x, base + h, z, s + 5, 4, s + 5).use(0x231f1d, 'plain').box(x, base + h + 3, z, s - 4, 2, s - 4);
    f.vent(x, base + h + 8, z, 'smoke', 2.2);
}

// -------------------------------------------------------------- Crown Kingdom

const k = {
    wall(f, x, z, w, d, h, y = 0) {
        f.use(KINGDOM.stone, 'masonry').box(x, y - (y ? 0 : 8), z, w, h + (y ? 0 : 8), d);
        if (!y) f.use(0x9c9482, 'masonry').box(x, -8, z, w + 8, 17, d + 8);
        f.use(KINGDOM.trim, 'ashlar').box(x, y + h - 5, z, w + 5, 5, d + 5);
        for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < h / 13 - 1; i++) f.box(x + a * (w / 2 - 4), y + i * 13, z + b * (d / 2 - 4), i % 2 ? 13 : 10, 7, i % 2 ? 10 : 13);
    },
    // Plaster between oak beams, jettied out over the floor below.
    timbered(f, x, y, z, w, d, h) {
        f.use(KINGDOM.plaster, 'plaster').box(x, y, z, w, h, d, { bottom: true });
        f.faces(x, z, w, d, length => {
            const bays = Math.max(2, Math.round(length / 27)), pitch = length / bays;
            f.use(KINGDOM.timber, 'planks').box(0, y - 2, 0, length + 5, 5.5, 5).box(0, y + h - 4, 0, length + 5, 5, 5).box(0, y + h * 0.5, 0, length, 3.4, 3);
            for (let i = 0; i <= bays; i++) f.box(-length / 2 + i * pitch, y, 0, 4.4, h, 4);
            for (let i = 0; i < bays; i++) {
                const u = -length / 2 + i * pitch;
                if (i % 2) f.bar([u + 2, y + 3, 0.6], [u + pitch - 2, y + h * 0.5, 0.6], 3, 2.6);
                else { f.use(KINGDOM.timber, 'planks').box(u + pitch / 2, y + h * 0.5, 1, pitch * 0.55, h * 0.36, 3).use(GLOW, 'glass', { glow: 0.6 }).box(u + pitch / 2, y + h * 0.55, 2.2, pitch * 0.4, h * 0.27, 2); f.use(KINGDOM.timber, 'planks').box(u + pitch / 2, y + h * 0.55, 3, 1.2, h * 0.27, 1.6); }
            }
        });
    },
    roof(f, x, y, z, w, d, h, { tile = KINGDOM.roof, surface = 'slate', turn = false, gable = KINGDOM.plaster, wall = gable === KINGDOM.plaster ? 'plaster' : 'masonry', team = 0.28, dormers = 0 } = {}) {
        f.use(gable, wall).gableWall(x, y, z, w, h, d, { turn });
        f.use(tile, surface, { team }).gable(x, y, z, w, h, d, { turn, over: 10, thick: 5, sag: turn ? 0 : 0 });
        f.at(x, y, z, () => {
            const [W, D] = turn ? [d, w] : [w, d];
            f.use(KINGDOM.timber, 'planks').box(0, h + 3, 0, W + 20, 4.5, 6);
            for (const s of [-1, 1]) { f.bar([s * (W / 2 + 9), -7, D / 2 + 9], [s * (W / 2 + 9), h + 4, 0], 4).bar([s * (W / 2 + 9), -7, -D / 2 - 9], [s * (W / 2 + 9), h + 4, 0], 4); }
            for (let i = 0; i < dormers; i++) {
                const u = (i - (dormers - 1) / 2) * W / dormers, s = D * 0.3;
                f.use(KINGDOM.plaster, 'plaster').box(u, h * 0.2, s, 19, h * 0.34, 22).use(GLOW, 'glass', { glow: 0.7 }).box(u, h * 0.28, s + 10.6, 9, h * 0.2, 2);
                f.gableWall(u, h * 0.54, s, 19, 11, 22, { turn: true }).use(tile, surface, { team }).gable(u, h * 0.54, s, 19, 11, 22, { turn: true, over: 3, thick: 3 });
            }
        }, { ry: turn ? Math.PI / 2 : 0 });
    },
    // A lean-to roof: slates in front, boards beneath, the eave beam and rafter ends showing.
    lean(f, x0, x1, low, front, high, back, team = 0.3) {
        f.use(KINGDOM.roof, 'slate', { team }).quad([x0, low, front], [x1, low, front], [x1, high, back], [x0, high, back]).use(KINGDOM.timber, 'planks').quad([x0, low - 4, front], [x0, high - 4, back], [x1, high - 4, back], [x1, low - 4, front]).quad([x0, low - 4, front], [x1, low - 4, front], [x1, low, front], [x0, low, front]);
        for (const [x, s] of [[x0, -1], [x1, 1]]) f.bar([x, low - 1, front], [x, high - 1, back], 3.4, 5);
        for (let u = x0 + 9; u < x1 - 4; u += 13) f.box(u, low - 6.5, front - 1, 2.6, 3, 6);
    },
    tower(f, x, z, r, h, { roof = true, flag = true, y = 0 } = {}) {
        f.use(KINGDOM.stone, 'masonry').lathe(x, y, z, [[r * 1.16, -8], [r * 1.14, 10], [r, 24], [r * 0.96, h - 22], [r * 1.18, h - 8], [r * 1.18, h + 2], [0, h + 2]], { seg: 18 });
        f.use(KINGDOM.trim, 'ashlar').cyl(x, y + h * 0.55, z, r * 1.03, 4, { seg: 18 });
        f.at(x, y, z, () => {
            f.ringOf(10, r * 1.08, () => f.box(0, h + 2, 0, r * 0.22, 12, r * 0.38));
            f.ringOf(6, r * 0.965, i => { f.use(0x241f1c, 'plain').box(0, h * (i % 2 ? 0.36 : 0.66), 0, 2.4, 19, 4.2).use(KINGDOM.trim, 'ashlar').box(0, h * (i % 2 ? 0.36 : 0.66) - 2, 0, 2.6, 3, 9); });
            if (roof) {
                f.use(KINGDOM.stone, 'masonry').cyl(0, h, 0, r * 0.82, 19, { seg: 14 });
                f.use(KINGDOM.roof, 'slate', { team: 0.45 }).lathe(0, h + 14, 0, [[r * 1.12, 0], [r * 0.7, r * 0.85], [r * 0.28, r * 1.75], [0, r * 2.5]], { seg: 14 });
                f.use(0xe0b84e, 'metal').cone(0, h + 12 + r * 2.5, 0, 1.8, 9, { seg: 6 });
                if (flag) pennant(f, 0, h + 14 + r * 2.5, 0, KINGDOM, 25);
            } else if (flag) pennant(f, 0, h + 2, 0, KINGDOM, 44, 1.2);
        });
    }
};

const kingdom = {
    palette: KINGDOM,
    townCenter(f) {
        paving(f, 0, 20, 440, 250, 0xa79c86, 'cobble');
        // The keep: a great hall between two stair towers, chapel window on the yard side.
        k.wall(f, 0, -134, 380, 170, 120);
        f.use(KINGDOM.stone, 'masonry').battlement(0, 120, -134, 388, 178, { size: 15, h: 15, gap: 13, thick: 8 });
        k.wall(f, 0, -142, 250, 130, 60, 120);
        k.roof(f, 0, 180, -142, 250, 130, 88, { dormers: 4, gable: KINGDOM.stone });
        f.faces(0, -134, 380, 170, (length, side) => { for (let i = 0; i < (side % 2 ? 3 : 8); i++) { const u = (i + 0.5 - (side % 2 ? 1.5 : 4)) * length / (side % 2 ? 3 : 8); if (side || Math.abs(u) > 60) arch(f, u, 52, 0.5, 15, 40, KINGDOM.trim, GLOW); } });
        // Gatehouse porch
        k.wall(f, 0, -34, 108, 42, 112);
        k.roof(f, 0, 112, -42, 72, 60, 48, { turn: true, gable: KINGDOM.stone });
        door(f, 0, -12, 46, 66, KINGDOM, { arch: 0.4, frame: 7 });
        f.at(0, 92, -11, () => { f.use(KINGDOM.trim, 'ashlar').at(0, 0, 0, () => f.cyl(0, 0, 0, 17, 3, { seg: 18 }), { rx: Math.PI / 2 }); f.ringOf(8, 0, () => {}); f.use(0x7fb2e0, 'glass', { glow: 0.7 }).at(0, 0, 1.4, () => f.cyl(0, 0, 0, 13, 3, { seg: 16 }), { rx: Math.PI / 2 }); });
        for (const s of [-1, 1]) { k.tower(f, s * 226, -195, 50, 196); k.tower(f, s * 215, 150, 54, 138, { roof: false }); k.tower(f, s * 67, -32, 17, 150, { flag: false }); banner(f, s * 78, 0, 18, KINGDOM, { h: 78, w: 25, ry: s > 0 ? 0 : Math.PI }); }
        for (const s of [-1, 1]) {
            k.wall(f, s * 239, -20, 36, 250, 78); f.use(KINGDOM.stone, 'masonry').battlement(s * 239, 78, -20, 40, 250, { size: 12, h: 12, gap: 12, thick: 6 });
            k.wall(f, s * 133, 146, 74, 32, 66); f.use(KINGDOM.stone, 'masonry').battlement(s * 133, 66, 146, 74, 36, { size: 11, h: 11, gap: 10, thick: 6 });
            torch(f, s * 88, 0, 168, 40); f.vent(s * 88, 46, 168, 'torch', 3);
            f.use(KINGDOM.timber, 'planks').box(s * 210, 40, -20, 20, 4, 210);
        }
        well(f, -128, 62, KINGDOM); stall(f, 128, 12, KINGDOM, 58, -0.3); stall(f, 150, 76, KINGDOM, 50, -1.2); cart(f, -150, -6, KINGDOM, 0.5);
        tree(f, 166, 34, 'round', 0.9); crate(f, 92, 3, 46, 15); barrel(f, 110, 52); barrel(f, 76, 56); hay(f, -186, 78, 14);
        stack(f, 84, -160, 190, 78, KINGDOM.stone); stack(f, -84, -160, 190, 78, KINGDOM.stone);
    },
    house(f) {
        f.at(-5, 0, -2, () => {
            k.wall(f, 0, 0, 104, 80, 33);
            k.timbered(f, 0, 33, 0, 112, 88, 31);
            k.roof(f, 0, 64, 0, 112, 88, 47, { tile: KINGDOM.tile, surface: 'tile', team: 0.04, dormers: 1 });
            door(f, -19, 41, 19, 30, KINGDOM);
            arch(f, 21, 9, 40.5, 14, 17, KINGDOM.trim, GLOW);
            f.use(KINGDOM.stone, 'masonry').box(60, -5, -12, 18, 62, 26); stack(f, 60, -12, 57, 64, KINGDOM.stone);
        });
        garden(f, 50, 54, 52, 26); laundry(f, -52, 58, KINGDOM, 0.2); barrel(f, -72, 34); logPile(f, 66, 12, 26, Math.PI / 2, 2);
        yard(f, -84, 10, 84, 72, KINGDOM, { gap: 34, at: 0.46 }); beast(f, 4, 62, 'hen', 0.6); beast(f, 15, 55, 'hen', 2.4); beast(f, -24, 64, 'hen', 4);
    },
    barracks(f) {
        paving(f, 0, 84, 250, 72, 0xb59a6e, 'dirt', 1.6);
        k.wall(f, -14, -16, 184, 122, 62);
        f.use(KINGDOM.stone, 'masonry').battlement(-14, 62, -16, 190, 128, { size: 11, h: 11, gap: 10, thick: 6 });
        k.wall(f, -26, -18, 132, 92, 22, 62);
        k.roof(f, -26, 84, -18, 132, 92, 48, { team: 0.4 });
        k.tower(f, 88, -62, 30, 132);
        f.use(KINGDOM.stone, 'masonry').box(84, -6, 4, 44, 66, 62); f.battlement(84, 60, 4, 48, 66, { size: 9, h: 10, gap: 9, thick: 5 });
        door(f, -14, 46, 34, 46, KINGDOM, { arch: 0.4, frame: 6 });
        for (const u of [-80, -52, 24, 52]) arch(f, u, 24, 45.5, 8, 23, KINGDOM.trim, GLOW, { glow: 0.4 });
        banner(f, -50, 0, 58, KINGDOM, { h: 62, w: 20 }); banner(f, 20, 0, 58, KINGDOM, { h: 62, w: 20 });
        dummy(f, -96, 92, KINGDOM, 0.3); dummy(f, -62, 100, KINGDOM, -0.1); dummy(f, 100, 88, KINGDOM, -0.5);
        rack(f, 64, 62, KINGDOM); rack(f, -104, 58, KINGDOM, { ry: 0.5, kind: 'axe' });
        yard(f, -130, 52, 130, 116, KINGDOM, { gap: 74, at: 0.47 }); stack(f, -70, -44, 92, 50, KINGDOM.stone);
    },
    archeryRange(f) {
        f.use(KINGDOM.timber, 'planks').box(-11, -6, -45, 222, 12, 96);
        f.at(-70, 0, -46, () => { k.wall(f, 0, 0, 98, 88, 40); k.timbered(f, 0, 40, 0, 106, 94, 30); k.roof(f, 0, 70, 0, 106, 94, 52, { turn: true, team: 0.35 }); door(f, 0, 45, 24, 34, KINGDOM); arch(f, 0, 82, 48, 13, 22, KINGDOM.trim, GLOW); });
        // Open shooting gallery facing the targets.
        for (let i = 0; i < 5; i++) f.use(KINGDOM.timber, 'planks').box(2 + i * 26, 0, 0, 5, 50, 5).bar([2 + i * 26, 36, 0], [10 + i * 26, 48, 0], 3).box(2 + i * 26, 0, -86, 5, 70, 5);
        f.use(KINGDOM.plaster, 'plaster').box(52, 0, -88, 116, 62, 4); k.lean(f, -4, 115, 50, 12, 82, -94, 0.35);
        f.use(KINGDOM.timber, 'planks').box(56, 44, 9, 118, 5, 4).box(56, 17, 2, 108, 3, 3);
        rack(f, 22, -70, KINGDOM, { kind: 'bow' }); rack(f, 78, -70, KINGDOM, { kind: 'bow' });
        for (let i = 0; i < 4; i++) targetButt(f, -78 + i * 48, 66, KINGDOM, Math.PI);
        f.use(0xd8c79a, 'dirt').box(-8, -5, 18, 200, 7, 84);
        hay(f, -134, 84, 14); hay(f, 122, 78, 13, 1.2, 2); barrel(f, 122, 16, 6, 14); pennant(f, -126, 0, 14, KINGDOM, 58, 1.3); pennant(f, 126, 0, 106, KINGDOM, 58, 1.3);
        rail(f, -146, 14, -146, 118, KINGDOM); rail(f, 146, 14, 146, 118, KINGDOM); rail(f, -146, 118, 146, 118, KINGDOM);
    },
    stable(f) {
        f.use(0xb0946a, 'dirt').box(28, -5, 58, 240, 6.6, 140);
        k.wall(f, 0, -62, 268, 84, 36); k.timbered(f, 0, 36, -62, 272, 88, 18); k.roof(f, 0, 54, -62, 272, 88, 52, { tile: KINGDOM.tile, surface: 'tile', team: 0.04, dormers: 3 });
        for (let i = 0; i < 6; i++) { const x = -110 + i * 44; door(f, x, -19.5, 26, 36, KINGDOM, { arch: 0.25, open: i !== 0 }); if (i % 2) { f.guest('figure:mount', x, 0, -40); f.use(KINGDOM.door, 'planks').box(x, 0, -16, 26, 17, 3).use(0x3a3430, 'metal').box(x, 4, -14.2, 26, 1.6, 1).box(x, 12, -14.2, 26, 1.6, 1); } }
        f.use(KINGDOM.timber, 'planks'); for (const [x, z] of [[-134, 60], [-70, 60], [-134, -14], [-70, -14]]) f.box(x, 0, z, 5, 42, 5);
        f.use(KINGDOM.tile, 'tile', { team: 0.04 }).gable(-102, 42, 24, 66, 22, 78, { over: 6, thick: 4, turn: true }); hay(f, -120, 12, 18); hay(f, -116, 42, 17, -0.1, 2);
        beast(f, 30, 34, 'horse', 0.5); beast(f, 92, 62, 'horse', 2.7); beast(f, 18, 88, 'horse', 3.6, 0.9);
        trough(f, -30, 18, KINGDOM, 40, 1.4); trough(f, 118, 20, KINGDOM, 40, 0, false); cart(f, -108, 96, KINGDOM, 0.2);
        yard(f, -56, -6, 152, 128, KINGDOM, { gap: 46, at: 0.5 }); banner(f, -62, 0, 126, KINGDOM, { h: 60, w: 19, ry: Math.PI });
    },
    craftery(f) {
        f.use(0xa78d68, 'dirt').box(0, -5, 60, 262, 6.6, 108);
        // A great barn of oak cruck frames, open towards the yard.
        f.use(KINGDOM.stone, 'masonry').box(0, -7, -78, 204, 34, 9).box(-98, -7, -28, 9, 34, 108).box(98, -7, -28, 9, 34, 108);
        f.use(0x9a7a52, 'planks').box(0, 27, -78, 200, 44, 5).box(-98, 27, -28, 5, 44, 104).box(98, 27, -28, 5, 44, 104);
        for (let i = 0; i < 5; i++) { const x = -98 + i * 49; f.use(KINGDOM.timber, 'planks').box(x, 0, 26, 8, 70, 8); if (i < 4) f.bar([x, 46, 26], [x + 20, 70, 26], 5).bar([x + 49, 46, 26], [x + 29, 70, 26], 5); }
        f.use(KINGDOM.timber, 'planks').box(0, 68, 26, 208, 8, 8);
        k.roof(f, 0, 74, -27, 204, 112, 56, { tile: KINGDOM.tile, surface: 'tile', team: 0.04, gable: 0x9a7a52, wall: 'planks' });
        f.guest('figure:engine', -16, 1, 54, { ry: 1.2, s: 0.86 }); crane(f, 92, 58, KINGDOM, 2.8);
        logPile(f, -104, 92, 60, 0.1); logPile(f, 70, 102, 48, -0.1, 2); crate(f, 60, 0, -50, 20); crate(f, 34, 0, -56, 17, 0x8a6339, 0.3); for (const u of [-70, -44, -18]) wheel(f, u, 14, -66, 14);
        for (let i = 0; i < 5; i++) f.use(0x9b978c, 'rock').ball(112 + i % 2 * 12, 6, 8 - i * 9, 7, { seg: 7, flat: true, lump: 0.1 });
        pennant(f, 0, 130, -27, KINGDOM, 34, 1.2);
    },
    blacksmith(f) {
        f.use(0x8f8474, 'cobble').box(0, -5, 60, 240, 6.6, 92);
        k.wall(f, 22, -26, 140, 108, 64); k.roof(f, 22, 64, -26, 140, 108, 54, { gable: KINGDOM.stone, team: 0.3 });
        f.use(KINGDOM.stone, 'masonry').box(-70, -7, -30, 44, 130, 52, { taper: 0.7 }); stack(f, -70, -30, 123, 40, KINGDOM.stone, 'masonry', 24); f.vent(-70, 168, -30, 'smoke', 5);
        for (const x of [-76, -32, 10]) f.use(KINGDOM.timber, 'planks').box(x, 0, 84, 6, 43, 6).bar([x, 30, 84], [x, 44, 68], 3.4); f.use(KINGDOM.timber, 'planks').box(-74, 0, 42, 6, 50, 6);
        k.lean(f, -84, 18, 44, 92, 53, 38);
        forge(f, -46, 50, KINGDOM, 0.9); f.vent(-46, 26, 52, 'fire', 4); anvil(f, 0, 62, 0.4); trough(f, 34, 56, KINGDOM, 30); rack(f, 84, 44, KINGDOM); rack(f, 88, 72, KINGDOM, { kind: 'axe', ry: -0.5 });
        door(f, 34, 28.5, 24, 36, KINGDOM); arch(f, 74, 16, 28, 13, 20, KINGDOM.trim, 0xff9a4a, { glow: 0.9 });
        f.use(0x211f1e, 'dirt').ball(-104, 0, 74, 19, { sy: 0.6, seg: 8, half: true, lump: 0.12 }); barrel(f, 58, 70); crate(f, -104, 0, 34, 18);
    },
    university(f) {
        f.use(0xc0b394, 'ashlar').box(0, -5, 84, 250, 7.6, 96);
        // Cloister college with a chapel nave and a scholar's tower.
        k.wall(f, 0, -44, 238, 104, 66); k.roof(f, 0, 66, -44, 238, 104, 60, { dormers: 5, gable: KINGDOM.stone, team: 0.35 });
        f.faces(0, -44, 238, 104, (length, side) => { const n = side % 2 ? 3 : 8; for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * length / n; if (side || Math.abs(u) > 50) { arch(f, u, 20, 0.5, 13, 34, KINGDOM.trim, 0x9fc4e8, { glow: 0.45 }); } f.use(KINGDOM.stone, 'masonry').box(-length / 2 + i * length / n, 0, 4, 7, 54, 12, { taperZ: 0.4 }); } });
        k.wall(f, 0, 22, 84, 64, 78); k.roof(f, 0, 78, 22, 84, 64, 56, { turn: true, gable: KINGDOM.stone, team: 0.35 });
        arch(f, 0, 40, 55, 30, 46, KINGDOM.trim, 0x88b8ec, { glow: 0.65, rim: 5 }); door(f, 0, 55, 22, 32, KINGDOM, { arch: 0.4 });
        k.tower(f, -98, -62, 27, 148); f.use(0xe0b84e, 'metal').at(96, 132, -60, () => { f.ringOf(16, 17, () => f.box(0, -1.5, 0, 2, 3, 7)); }, { rx: 1.1 });
        f.use(KINGDOM.stone, 'masonry').cyl(96, 60, -60, 17, 56, { seg: 12 }).use(0xe0b84e, 'metal').ball(96, 130, -60, 7, { seg: 10 });
        for (const s of [-1, 1]) { garden(f, s * 86, 88, 56, 42, [0x5d8236, 0x8f7fc0, 0xd9b23c]); tree(f, s * 124, 44, 'cypress', 1.1); }
        f.use(KINGDOM.trim, 'ashlar').lathe(0, 0, 94, [[20, -3], [20, 9], [16, 9], [16, 3]], { seg: 14 }).use(0x4d8a94, 'metal').cyl(0, 2, 94, 16, 4, { seg: 14 }).use(KINGDOM.trim, 'ashlar').cyl(0, 4, 94, 4, 22, { r2: 2.6, seg: 8 }).ball(0, 28, 94, 5, { seg: 8 });
        yard(f, -150, 40, 150, 134, KINGDOM, { gap: 70 });
    },
    navy(f) {
        k.wall(f, -45, -26, 126, 106, 44); k.timbered(f, -45, 44, -26, 134, 112, 30); k.roof(f, -45, 74, -26, 134, 112, 54, { team: 0.35, dormers: 2 });
        door(f, -45, 28, 32, 36, KINGDOM, { arch: 0.4 }); stack(f, -92, -48, 84, 54, KINGDOM.stone);
        jetty(f, 60, 42, 112, 96, KINGDOM); jetty(f, -45, 66, 128, 46, KINGDOM, 8);
        boatHull(f, 62, 24, 46, 108, 34, 26, 0x9c7443, { ribs: true, ry: 0.06 }); crane(f, 108, -24, KINGDOM, 2.2, 96);
        barrel(f, -84, 58, 7, 17, 8); barrel(f, -70, 64, 7, 17, 8); crate(f, -14, 8, 62, 17); crate(f, 4, 8, 74, 14, 0x8a6339, 0.5); f.use(KINGDOM.stone, 'masonry').cyl(112, -30, 82, 13, 102, { r2: 10, seg: 12 }).use(0xffb04a, 'plain', { glow: 1 }).cyl(112, 72, 82, 8, 13, { seg: 8 }).use(KINGDOM.roof, 'slate', { team: 0.5 }).cone(112, 85, 82, 15, 19, { seg: 10 });
        pennant(f, -45, 130, -26, KINGDOM, 34, 1.3);
    },
    defenseTower(f) { f.use(0x9c9482, 'masonry').box(0, -9, 0, 92, 18, 92); k.tower(f, 0, 0, 36, 158); torch(f, 30, 0, 44, 30); f.vent(30, 36, 44, 'torch', 2); door(f, 0, 38, 18, 30, KINGDOM, { arch: 0.4 }); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(KINGDOM.stone, 'masonry').box(x, -30, 0, w, 24 + 30, depth - 2).box(x, 24, 0, w, 62, depth - 9); f.use(KINGDOM.trim, 'ashlar').box(x, 84, 0, w, 5, depth); f.use(KINGDOM.stone, 'masonry');
            const n = Math.max(1, Math.round(w / 23)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) f.box(x - w / 2 + (i + 0.5) * w / n, 89, s * (depth / 2 - 4), w / n * 0.58, 17, 7);
            f.use(0xa09784, 'ashlar').box(x, 86, 0, w, 4, depth - 14); };
        if (!opening) { run(0, length + 1); for (const s of [-1, 1]) f.use(KINGDOM.stone, 'masonry').box(s * length * 0.25, -30, 0, 15, 106, depth + 5, { taperZ: 0.8 }); return; }
        const pier = (length - opening) / 2;
        for (const s of [-1, 1]) { f.use(KINGDOM.stone, 'masonry').box(s * (opening + pier) / 2, -30, 0, pier, 156, depth + 8); f.battlement(s * (opening + pier) / 2, 126, 0, pier + 4, depth + 12, { size: 10, h: 12, gap: 8, thick: 6 }); torch(f, s * (opening / 2 + 7), 50, depth / 2 + 8, 14); }
        f.use(KINGDOM.stone, 'masonry').box(0, GATE_CLEARANCE, 0, opening + 2, 24, depth + 2, { bottom: true }).battlement(0, 112, 0, opening, depth + 4, { size: 11, h: 12, gap: 9, thick: 6 });
        f.use(KINGDOM.cloth, 'cloth', { team: 1 }).quad([-13, 72, depth / 2 + 3], [13, 72, depth / 2 + 3], [13, 109, depth / 2 + 2], [-13, 109, depth / 2 + 2], true);
    },
    gate(f, opening) { const a = opening / 2; f.use(0x4a4038, 'metal'); for (let x = -a + 6; x < a; x += 12) f.box(x, 0, 0, 3.4, GATE_CLEARANCE - 4, 3.4).cone(x, -1, 0, 2.4, 1, { seg: 4 }); for (let y = 12; y < GATE_CLEARANCE - 6; y += 14) f.box(0, y, 0, opening - 3, 3, 4); }
};

// ---------------------------------------------------------------- Sun Emirate

const e = {
    block(f, x, z, w, d, h, { y = 0, parapet = true, colour = EMIRATE.plaster, windows = 0 } = {}) {
        f.use(colour, 'adobe').box(x, y - (y ? 0 : 8), z, w, h + (y ? 0 : 8), d);
        if (!y) f.use(EMIRATE.stone, 'sandstone').box(x, -8, z, w + 9, 20, d + 9, { taper: 0.97 });
        f.use(EMIRATE.trim, 'adobe').box(x, y + h - 9, z, w + 4, 4, d + 4);
        if (parapet) {
            f.use(colour, 'adobe').box(x, y + h, z, w + 2, 3, d + 2);
            for (const [length, deep, along] of [[w, d, 1], [d, w, 0]]) { const n = Math.max(3, Math.round(length / 14)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = -length / 2 + (i + 0.5) * length / n, v = s * (deep / 2 - 2.5), px = along ? x + u : x + v, pz = along ? z + v : z + u; f.box(px, y + h + 3, pz, along ? 9 : 5, 5, along ? 5 : 9).box(px, y + h + 8, pz, along ? 4 : 5, 4, along ? 5 : 4); } }
        }
        f.faces(x, z, w, d, length => { f.use(EMIRATE.timber, 'logs'); for (let u = -length / 2 + 12; u < length / 2 - 6; u += 22) f.at(u, y + h - 19, 0, () => f.cyl(0, 0, 0, 1.9, 8, { seg: 5 }), { rx: Math.PI / 2 }); if (windows) for (let i = 0; i < Math.round(length / windows); i++) arch(f, -length / 2 + (i + 0.5) * length / Math.round(length / windows), y + h * 0.42, 0.4, 9, 19, EMIRATE.trim, 0x3b2c22, { glow: 0, surface: 'adobe', point: 0.45 }); });
    },
    dome(f, x, y, z, r, { colour = EMIRATE.dome, surface = 'glaze', team = 0.78, drum = 0.45, onion = 1 } = {}) {
        f.use(EMIRATE.trim, 'adobe').cyl(x, y, z, r * 1.04, r * drum, { seg: 18 });
        f.at(x, y, z, () => f.ringOf(10, r * 1.03, () => f.use(0x3a5560, 'plain').box(0, r * drum * 0.2, 0, 2.6, r * drum * 0.6, r * 0.2)));
        f.use(colour, surface, { team }).lathe(x, y + r * drum, z, [[r, 0], [r * 1.07 * onion, r * 0.26], [r * 0.98, r * 0.56], [r * 0.7, r * 0.92], [r * 0.34, r * 1.2], [r * 0.1, r * 1.42], [0, r * 1.6]], { seg: 28 }); f.use(EMIRATE.trim, 'adobe').cyl(x, y + r * drum - 1.5, z, r * 1.09, 3, { seg: 24 });
        f.use(EMIRATE.gold, 'metal').cyl(x, y + r * (drum + 1.5), z, r * 0.04 + 0.8, r * 0.42 + 4, { seg: 6 }).ball(x, y + r * (drum + 1.66), z, r * 0.07 + 1.4, { seg: 8 }).ball(x, y + r * (drum + 1.92) + 3, z, r * 0.045 + 1, { seg: 7 });
    },
    minaret(f, x, z, r, h, y = 0) {
        f.use(EMIRATE.plaster, 'adobe').box(x, y - 8, z, r * 2.5, h * 0.3 + 8, r * 2.5).use(EMIRATE.trim, 'adobe').box(x, y + h * 0.3, z, r * 2.8, 4, r * 2.8);
        f.use(EMIRATE.plaster, 'brick').cyl(x, y + h * 0.3, z, r, h * 0.42, { r2: r * 0.86, seg: 10, smooth: false });
        f.use(EMIRATE.dome, 'glaze', { team: 0.5 }).cyl(x, y + h * 0.5, z, r * 1.02, 7, { seg: 10, cap: false });
        f.use(EMIRATE.trim, 'adobe').lathe(x, y + h * 0.7, z, [[r * 0.86, 0], [r * 1.5, 9], [r * 1.5, 14], [0, 14]], { seg: 12 });
        f.at(x, y + h * 0.7 + 14, z, () => { f.ringOf(8, r * 0.74, () => f.use(EMIRATE.trim, 'adobe').cyl(0, 0, 0, 1.7, h * 0.14, { seg: 5 })); f.use(0x2e2620, 'plain').cyl(0, 0, 0, r * 0.4, h * 0.14, { seg: 8 }); });
        e.dome(f, x, y + h * 0.84 + 14, z, r * 0.84, { drum: 0.15 });
    },
    arcade(f, x, z, w, h, n, depth = 26) {
        const pitch = w / n;
        for (let i = 0; i <= n; i++) { const u = x - w / 2 + i * pitch; f.use(EMIRATE.trim, 'sandstone').lathe(u, 0, z, [[4.6, -3], [4.6, 4], [3.1, 6], [2.8, h * 0.5], [4.8, h * 0.56]], { seg: 8 }); }
        for (let i = 0; i < n; i++) { const u = x - w / 2 + (i + 0.5) * pitch, s = pitch / 2; f.use(EMIRATE.plaster, 'adobe'); for (const a of [-1, 1]) { f.at(u, h * 0.54, z, () => { const o = [[s, 0], [s, h * 0.46], [0, h * 0.46], [0, h * 0.36], [s * 0.46, h * 0.26], [s * 0.8, h * 0.1]]; for (let j = 1; j < o.length - 1; j++) f.slab([o[0], o[j], o[j + 1]], 0, 8); }, { sx: a }); } }
        f.use(EMIRATE.plaster, 'adobe').box(x, h, z - depth / 2 + 5, w + 10, 7, depth + 4, { bottom: true });
        const zf = z + 5 + 2, zb = z - depth + 3; f.use(EMIRATE.trim, 'adobe').box(x, h + 7, zf - 2, w + 10, 4, 4).box(x - w / 2 - 3, h + 7, (zf + zb) / 2, 4, 4, depth + 2).box(x + w / 2 + 3, h + 7, (zf + zb) / 2, 4, 4, depth + 2); for (let u = -w / 2 + 6; u < w / 2; u += 14) f.use(EMIRATE.timber, 'logs').at(x + u, h + 2, zf, () => f.cyl(0, 0, 0, 1.6, 6, { seg: 5 }), { rx: Math.PI / 2 });
    },
    awning(f, x, y, z, w, d, drop = 13) { const n = Math.round(w / 10); for (let i = 0; i < n; i++) { const a = x - w / 2 + i * w / n, b = a + w / n; f.use(i % 2 ? 0xf2e6cc : 0xffffff, 'cloth', { team: i % 2 ? 0 : 1 }).quad([a, y - drop, z + d], [b, y - drop, z + d], [b, y, z], [a, y, z], true); } f.use(EMIRATE.timber, 'planks'); for (const s of [-1, 1]) f.cyl(x + s * (w / 2 - 2), 0, z + d - 1, 1.5, y - drop, { seg: 5 }); },
    portal(f, x, z, w, h, d = 14) { f.use(EMIRATE.trim, 'adobe').box(x, -6, z, w, h + 6, d).use(EMIRATE.dome, 'glaze', { team: 0.5 }).box(x, h - 9, z + d / 2, w * 0.84, 6, 1.4); arch(f, x, 0, z + d / 2, w * 0.62, h * 0.8, EMIRATE.dome, 0x2b211c, { glow: 0, point: 0.45, surface: 'tile' }); f.at(x, 0, z + d / 2 + 2, () => f.use(EMIRATE.door, 'planks').slab(archOutline(w * 0.44, h * 0.58, 0.45), 0, 3)); },
    pool(f, x, z, w, d) { f.use(EMIRATE.trim, 'sandstone').box(x, -4, z, w, 10, d).use(0x3a9aa4, 'metal').box(x, 0, z, w - 8, 7, d - 8); }
};

const emirate = {
    palette: EMIRATE,
    townCenter(f) {
        f.use(0xe0c795, 'sandstone').box(0, -5, 30, 440, 8, 280);
        e.block(f, 0, -134, 420, 196, 78, { windows: 34 });
        e.block(f, 0, -146, 250, 150, 44, { y: 78, windows: 30 });
        e.dome(f, 0, 122, -146, 66, { drum: 0.35 });
        for (const s of [-1, 1]) { e.dome(f, s * 158, 78, -134, 32); e.dome(f, s * 96, 122, -96, 15); e.dome(f, s * 96, 122, -196, 15); e.minaret(f, s * 226, -195, 22, 214); }
        e.portal(f, 0, -26, 112, 112, 30); e.arcade(f, -134, -16, 130, 54, 4); e.arcade(f, 134, -16, 130, 54, 4);
        for (const s of [-1, 1]) {
            e.block(f, s * 239, -6, 36, 280, 48); e.block(f, s * 215, 150, 96, 100, 84, { windows: 32 }); e.dome(f, s * 215, 84, 150, 33);
            e.block(f, s * 133, 146, 74, 28, 46); banner(f, s * 84, 0, 160, EMIRATE, { h: 74, w: 24, ry: s > 0 ? 0 : Math.PI });
            tree(f, s * 76, 92, 'palm', 1.35); tree(f, s * 176, 74, 'palm', 1.2); e.awning(f, s * 158, 44, 18, 64, 34);
            f.use(EMIRATE.trim, 'adobe'); [0xc9502e, 0xe0a83a, 0x3f8f7a].forEach((c, i) => f.use(c, 'cloth').ball(s * 158 - 17 + i * 17, 4, 34, 7, { sy: 0.7, seg: 8 }));
        }
        e.pool(f, 0, 62, 62, 116); f.use(EMIRATE.trim, 'sandstone').lathe(0, 6, 62, [[9, 0], [3, 6], [3, 14], [13, 19], [0, 17]], { seg: 10 });
        beast(f, -120, 72, 'camel', 0.7, 1.1); barrel(f, 112, 70); barrel(f, 124, 62); f.use(0xb56a3c, 'plain').lathe(104, 0, 84, [[5, 0], [9, 9], [4, 18], [6, 21], [0, 20]], { seg: 9 });
    },
    house(f) {
        e.block(f, -18, -4, 78, 86, 46); e.block(f, 34, 8, 44, 62, 34); e.block(f, -24, -16, 50, 50, 26, { y: 46 });
        e.dome(f, 34, 34, 2, 17, { colour: 0xeadfc6, team: 0.04, surface: 'adobe' });
        door(f, -22, 39.5, 18, 31, EMIRATE, { arch: 0.4 }); arch(f, 34, 11, 39.5, 10, 16, EMIRATE.trim, 0x3b2c22, { glow: 0, surface: 'adobe' }); lattice(f, 4, 22, 39, 13, 16, EMIRATE.timber, GLOW, 0.5);
        e.awning(f, 34, 33, 40, 42, 19, 8);
        f.use(0xb5432e, 'cloth').box(-42, 46.4, 24, 22, 1.4, 28).use(0xd9a440, 'cloth').box(-42, 47, 24, 13, 1.4, 19);                          // carpets airing on the roof
        tree(f, -66, 52, 'palm', 0.9); e.pool(f, 10, 58, 30, 20); for (const [x, z, s] of [[60, 60, 1], [70, 52, 0.8], [52, 66, 0.7]]) f.use(0xb56a3c, 'plain').lathe(x, 0, z, [[4 * s, 0], [8 * s, 8 * s], [4 * s, 16 * s], [5 * s, 19 * s], [0, 18 * s]], { seg: 9 });
        yard(f, -84, 8, 84, 74, EMIRATE, { gap: 42, at: 0.36 });
    },
    barracks(f) {
        f.use(0xdcc08c, 'dirt').box(0, -5, 84, 250, 6.6, 72);
        // Four-square courtyard fort with corner bastions.
        e.block(f, -14, -62, 190, 38, 62, { windows: 28 }); e.block(f, -94, -12, 34, 100, 54); e.block(f, 60, -2, 36, 90, 54); e.block(f, -14, 30, 190, 36, 54);
        f.use(0xd2b07c, 'sandstone').box(-14, 0, -16, 130, 12, 60); e.portal(f, -14, 50, 62, 74, 18);
        for (const [x, z] of [[-104, -74], [-104, 42], [72, 42]]) f.use(EMIRATE.plaster, 'brick').cyl(x, -8, z, 19, 84, { r2: 15, seg: 12 }).use(EMIRATE.trim, 'adobe').cyl(x, 70, z, 18, 5, { seg: 12 }).at(x, 75, z, () => { f.use(EMIRATE.plaster, 'adobe').cyl(0, 0, 0, 17, 2, { seg: 12 }); f.ringOf(9, 15.4, () => f.use(EMIRATE.plaster, 'adobe').box(0, 2, 0, 4, 8, 6.4, { taperZ: 0.6 })); });
        e.block(f, 85, -66, 46, 54, 108, { windows: 24 }); e.dome(f, 85, 108, -66, 20); e.dome(f, -14, 62, -62, 15);
        rack(f, -84, 66, EMIRATE); rack(f, 64, 70, EMIRATE, { ry: -0.3 }); dummy(f, -104, 100, EMIRATE, 0.4); dummy(f, 102, 92, EMIRATE, -0.4); dummy(f, 76, 106, EMIRATE, -0.2);
        banner(f, 24, 0, 66, EMIRATE, { h: 60, w: 19 }); banner(f, -52, 0, 66, EMIRATE, { h: 60, w: 19, ry: Math.PI }); e.awning(f, -78, 40, 49, 40, 20, 8);
    },
    archeryRange(f) {
        f.use(0xdcc08c, 'dirt').box(0, -5, 34, 306, 6.6, 190);
        e.block(f, -82, -46, 84, 92, 58, { windows: 28 }); e.dome(f, -82, 58, -46, 26); e.arcade(f, 34, 2, 136, 46, 5, 92); e.block(f, 34, -84, 136, 18, 46, { parapet: false });
        e.awning(f, 34, 52, 6, 136, 26, 12); rack(f, 4, -62, EMIRATE, { kind: 'bow' }); rack(f, 62, -62, EMIRATE, { kind: 'spear' });
        door(f, -82, 1, 22, 35, EMIRATE, { arch: 0.4 });
        for (let i = 0; i < 4; i++) targetButt(f, -78 + i * 48, 66, EMIRATE, Math.PI);
        tree(f, -138, 10, 'palm'); tree(f, 126, 60, 'palm', 1.1); for (let i = 0; i < 3; i++) f.use(EMIRATE.plaster, 'brick').box(-128 + i * 4, 0, 60 + i * 18, 14, 16 + i * 7, 14);
        rail(f, -150, 16, -150, 122, EMIRATE); rail(f, 150, 16, 150, 122, EMIRATE); rail(f, -150, 122, 150, 122, EMIRATE); pennant(f, -126, 0, 108, EMIRATE, 60, 1.3); pennant(f, 126, 0, 108, EMIRATE, 60, 1.3);
    },
    stable(f) {
        f.use(0xd9bb86, 'dirt').box(28, -5, 58, 250, 6.6, 144);
        // Caravanserai: a vaulted arcade around the camels' court.
        e.block(f, 0, -78, 274, 56, 56, { windows: 36 }); e.arcade(f, 0, -20, 268, 46, 8, 34); for (let i = 0; i < 4; i++) e.dome(f, -102 + i * 68, 56, -78, 17, { ...(i % 2 ? {} : { colour: 0xeadfc6, surface: 'adobe', team: 0.04 }), drum: 0.2 });
        e.block(f, -102, 26, 70, 76, 44); door(f, -102, 64.5, 24, 34, EMIRATE, { arch: 0.4 });
        beast(f, 10, 34, 'camel', 0.4); beast(f, 74, 62, 'camel', 2.5); beast(f, 8, 92, 'camel', -0.6, 0.85); beast(f, 112, 22, 'camel', 3.5);
        e.pool(f, 44, 8, 72, 18); trough(f, 118, 92, EMIRATE, 40, 1.5, false); tree(f, 134, 60, 'palm', 1.1); tree(f, -40, 108, 'palm');
        f.use(0xb5432e, 'cloth', { team: 0.6 }).box(-30, 0, 46, 22, 10, 14).use(0xd9a440, 'cloth').box(-30, 10, 46, 18, 7, 12); hay(f, -112, 86, 13);
        yard(f, -60, -6, 152, 130, EMIRATE, { gap: 60, at: 0.45 });
    },
    craftery(f) {
        f.use(0xd2b280, 'dirt').box(0, -5, 60, 268, 6.6, 108);
        e.block(f, -60, -30, 84, 108, 66, { windows: 30 }); e.block(f, 78, -30, 46, 108, 66); e.block(f, 18, -72, 76, 22, 84);
        f.use(EMIRATE.plaster, 'adobe').box(18, 66, -20, 76, 18, 92, { bottom: true }); e.dome(f, 18, 84, -26, 30);                      // tall elephant gate
        arch(f, 18, 0, 25, 58, 70, EMIRATE.dome, 0x33261e, { glow: 0, surface: 'glaze' });
        // War elephant in its harness stall
        f.guest('figure:tusker', 6, 0, 56, { ry: Math.PI / 2 - 0.5, s: 0.92 });
        e.block(f, -96, 70, 34, 30, 20, { parapet: false }); logPile(f, -104, 108, 50, 0.1, 2); crane(f, 104, 62, EMIRATE, 2.7, 88); cart(f, -52, 66, EMIRATE, -0.4, 'stone'); wheel(f, 74, 15, 36, 15, 0x7a5232); wheel(f, 92, 15, 36, 15, 0x7a5232); hay(f, 62, 100, 13);
        tree(f, -128, 36, 'palm', 1.1); pennant(f, -60, 66, -30, EMIRATE, 40, 1.2);
    },
    blacksmith(f) {
        f.use(0xcfae7c, 'dirt').box(0, -5, 60, 244, 6.6, 92);
        e.block(f, 26, -24, 130, 112, 50, { windows: 34 }); f.use(EMIRATE.plaster, 'brick').lathe(-66, 0, -26, [[34, -8], [34, 20], [27, 62], [15, 98], [12, 118], [8, 118], [8, 108]], { seg: 14 }); f.vent(-66, 122, -26, 'smoke', 6); arch(f, -66, 4, 8, 22, 26, EMIRATE.trim, 0xff8a3a, { glow: 1, surface: 'adobe' });
        e.awning(f, -30, 54, 36, 100, 48, 12); forge(f, -48, 52, EMIRATE, 0.85); f.vent(-48, 24, 54, 'fire', 4); anvil(f, 0, 64, 0.4); trough(f, 36, 56, EMIRATE, 30);
        rack(f, 78, 46, EMIRATE); door(f, 40, 32.5, 22, 34, EMIRATE, { arch: 0.4 }); for (let i = 0; i < 4; i++) f.use([0xc07a3c, 0xd9a440, 0xb5643a][i % 3], 'metal').lathe(74 + i * 13, 0, 78, [[4, 0], [7, 7], [3, 14], [5, 16]], { seg: 9 });
        f.use(0x211f1e, 'dirt').ball(-108, 0, 72, 17, { sy: 0.6, seg: 8, half: true, lump: 0.12 }); e.dome(f, 60, 50, -30, 20, { colour: 0xb87a44, team: 0.06, surface: 'shingle' });
    },
    university(f) {
        f.use(0xe6d2a6, 'sandstone').box(0, -5, 80, 290, 8, 110);
        e.block(f, 0, -42, 244, 110, 60, { windows: 30 }); e.block(f, 0, 14, 100, 88, 74, { parapet: false });
        e.dome(f, 0, 74, 16, 47, { drum: 0.5 }); e.portal(f, 0, 60, 64, 70, 12); e.arcade(f, -86, 18, 74, 46, 3); e.arcade(f, 86, 18, 74, 46, 3);
        e.minaret(f, -104, -66, 13, 152); e.minaret(f, 104, -66, 13, 152); e.dome(f, -62, 60, -52, 20); e.dome(f, 62, 60, -52, 20);
        e.pool(f, 0, 104, 120, 26); for (const s of [-1, 1]) { tree(f, s * 82, 104, 'cypress'); tree(f, s * 112, 84, 'cypress', 1.15); garden(f, s * 120, 116, 38, 26, [0xd87c8a, 0x5d8236, 0xe6b24a]); }
        f.use(EMIRATE.gold, 'metal').at(-60, 14, 74, () => { for (const r of [0, 1.05, 2.1]) f.at(0, 12, 0, () => f.ringOf(14, 13, () => f.box(0, -1, 0, 1.6, 2, 6.2)), { rx: 1.2, ry: r }); }); f.use(EMIRATE.trim, 'sandstone').cyl(-60, 0, 74, 6, 12, { r2: 4, seg: 8 });
    },
    navy(f) {
        e.block(f, -45, -26, 128, 108, 54, { windows: 30 }); e.dome(f, -74, 54, -40, 22); e.portal(f, -45, 30, 50, 58, 12); e.minaret(f, 6, -64, 12, 148);
        jetty(f, 60, 42, 112, 96, EMIRATE); jetty(f, -45, 66, 128, 46, EMIRATE, 8); boatHull(f, 62, 24, 46, 112, 30, 24, 0xa87a48, { ribs: true, ry: 0.06, prow: 1.1 }); crane(f, 108, -24, EMIRATE, 2.2, 90);
        e.awning(f, -92, 42, 42, 34, 34, 8); f.use(0xb56a3c, 'plain'); for (let i = 0; i < 5; i++) f.lathe(-18 + i * 12, 8, 70 + i % 2 * 8, [[4, 0], [8, 8], [4, 17], [5, 20], [0, 19]], { seg: 9 }); crate(f, -70, 8, 72, 16);
    },
    defenseTower(f) { f.use(EMIRATE.stone, 'sandstone').box(0, -9, 0, 88, 30, 88, { taper: 0.9 }); f.use(EMIRATE.plaster, 'adobe').box(0, 14, 0, 72, 116, 72, { taper: 0.84 }); e.block(f, 0, 0, 76, 76, 24, { y: 130 }); e.dome(f, 0, 154, 0, 25); f.faces(0, 0, 66, 66, () => { arch(f, 0, 66, 1, 11, 26, EMIRATE.trim, 0x2b211c, { glow: 0, surface: 'adobe' }); for (const s of [-1, 1]) f.use(EMIRATE.timber, 'planks').box(s * 22, 122, 6, 5, 10, 10); }); door(f, 0, 39, 20, 32, EMIRATE, { arch: 0.4 }); pennant(f, 26, 154, 26, EMIRATE, 40); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(EMIRATE.stone, 'sandstone').box(x, -30, 0, w, 50, depth).use(EMIRATE.plaster, 'adobe').box(x, 20, 0, w, 70, depth - 5, { taperZ: 0.86 }).use(EMIRATE.dome, 'glaze', { team: 0.6 }).box(x, 72, 0, w, 6, depth - 7).use(EMIRATE.trim, 'adobe').box(x, 88, 0, w, 4, depth - 4);
            const n = Math.max(1, Math.round(w / 17)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = x - w / 2 + (i + 0.5) * w / n; f.use(EMIRATE.plaster, 'adobe').box(u, 92, s * (depth / 2 - 5), 11, 8, 6).cone(u, 100, s * (depth / 2 - 5), 5.4, 9, { seg: 8 }); } };
        if (!opening) { run(0, length + 1); f.use(EMIRATE.plaster, 'brick').cyl(0, -30, 0, depth * 0.56, 138, { r2: depth * 0.46, seg: 14 }); f.use(EMIRATE.trim, 'adobe').cyl(0, 102, 0, depth * 0.52, 6, { seg: 14 }); return; }
        const pier = (length - opening) / 2; f.use(EMIRATE.plaster, 'adobe');
        for (const s of [-1, 1]) { const x = s * (opening + pier) / 2; f.use(EMIRATE.plaster, 'adobe').box(x, -30, 0, pier, 148, depth + 8); e.dome(f, x, 118, 0, Math.min(pier, depth) * 0.46); }
        f.use(EMIRATE.plaster, 'adobe').box(0, GATE_CLEARANCE, 0, opening + 2, 32, depth + 4, { bottom: true }).use(EMIRATE.dome, 'glaze', { team: 0.7 }).box(0, 98, 0, opening + 2, 12, depth + 6); e.block(f, 0, 0, opening, depth, 6, { y: 120 });
    },
    gate(f, opening) { const a = opening / 2; f.use(EMIRATE.door, 'planks', { team: 0.35 }).box(0, 0, 0, opening - 2, GATE_CLEARANCE - 2, 6).use(EMIRATE.gold, 'metal'); for (let x = -a + 9; x < a - 4; x += 13) for (let y = 10; y < GATE_CLEARANCE - 8; y += 15) f.ball(x, y, 3.4, 2, { seg: 6 }).ball(x, y, -3.4, 2, { seg: 6 }); f.box(0, 0, 0, 2, GATE_CLEARANCE - 2, 7); }
};

// ------------------------------------------------------------------ Iron Host

const r = {
    plinth(f, x, z, w, d, h = 16) { f.use(IRON.stone, 'masonry').box(x, -8, z, w, h + 8, d, { taper: 0.95 }).use(0xa7a49c, 'ashlar').box(x, h - 3, z, w * 0.96, 4, d * 0.96); },
    stairs(f, x, z, w, h) { for (let i = 0; i < 4; i++) f.use(0xa7a49c, 'ashlar').box(x, -4, z - i * 6, w, 4 + h * (i + 1) / 4, 7); for (const s of [-1, 1]) f.use(IRON.stone, 'ashlar').box(x + s * (w / 2 + 3), -4, z - 8, 6, h + 8, 24); },
    // Red columns, pale infill and a tiled roof with lifted corners.
    pavilion(f, x, y, z, w, d, h, roofH, { over = 22, lift = 13, open = false, team = 0.3, bays = Math.max(3, Math.round(w / 34)), ridge = true, glow = 0.32 } = {}) {
        if (!open) f.use(IRON.plaster, 'plaster').box(x, y, z, w - 8, h, d - 8);
        f.faces(x, z, w - 4, d - 4, (length, side) => {
            const n = side % 2 ? Math.max(2, Math.round(d / 34)) : bays;
            f.use(IRON.timber, 'planks').box(0, y + h - 7, 0, length + 6, 7, 5).box(0, y, 0, length, 4, 4);
            for (let i = 0; i <= n; i++) f.cyl(-length / 2 + i * length / n, y, 0, 3.6, h, { seg: 8 });
            if (!open) for (let i = 0; i < n; i++) { const u = -length / 2 + (i + 0.5) * length / n; if (side === 0 && n % 2 && i === (n - 1) / 2) continue; lattice(f, u, y + h * 0.3, -3, length / n * 0.62, h * 0.4, IRON.timber, 0xf2d59a, glow); }
            f.use(IRON.gold, 'metal'); for (let i = 0; i <= n; i++) f.box(-length / 2 + i * length / n, y + h - 9, 2.4, 7, 4, 4);
        });
        f.use(IRON.dark, 'planks').box(x, y + h - 2, z, w + over * 0.9, 4, d + over * 0.9, { bottom: true });
        f.use(IRON.roof, 'tile', { team }).swept(x, y + h + 4, z, w, roofH, d, { over, lift });
        if (ridge) { const a = w >= d, L = Math.max(10, Math.abs(w - d) * 0.9 + 16); f.use(IRON.dark, 'planks').box(x, y + h + roofH + 2, z, a ? L : 7, 6, a ? 7 : L); f.use(IRON.gold, 'metal'); for (const s of [-1, 1]) { const px = x + (a ? s * L / 2 : 0), pz = z + (a ? 0 : s * L / 2); f.curve([[px, y + h + roofH + 5, pz], [px + (a ? s * 5 : 0), y + h + roofH + 13, pz + (a ? 0 : s * 5)], [px, y + h + roofH + 19, pz]], 2.6, 1, 5); } }
    },
    lantern(f, x, z, s = 1) { f.at(x, 0, z, () => { f.use(IRON.stone, 'ashlar').box(0, -2, 0, 11, 5, 11).cyl(0, 3, 0, 3, 13, { seg: 7 }).box(0, 16, 0, 11, 3, 11).use(GLOW, 'plain', { glow: 0.9 }).box(0, 19, 0, 7, 7, 7).use(IRON.stone, 'ashlar').swept(0, 27, 0, 8, 6, 8, { over: 3, lift: 2, rows: 2, columns: 2, thick: 1 }); }, { s }); },
    hung(f, x, y, z) { f.use(0xd8402c, 'cloth', { glow: 0.5, team: 0.5 }).ball(x, y, z, 5, { sy: 1.1, seg: 8 }).use(IRON.gold, 'metal').cyl(x, y + 4.6, z, 1.6, 2.6, { seg: 6 }).cyl(x, y - 8, z, 0.8, 3.4, { seg: 5 }); },
    archway(f, x, z, w, h) { for (const s of [-1, 1]) f.use(IRON.stone, 'ashlar').box(x + s * w / 2, -4, z, 13, 12, 15).use(IRON.timber, 'planks').cyl(x + s * w / 2, 8, z, 4.4, h - 8, { seg: 9 }); f.box(x, h - 14, z, w + 16, 7, 6).box(x, h - 2, z, w + 26, 6, 9).use(IRON.cloth, 'cloth', { team: 1 }).box(x, h - 11, z + 3, w * 0.4, 12, 2); f.use(IRON.roof, 'tile', { team: 0.3 }).swept(x, h + 7, z, w + 18, 13, 14, { over: 8, lift: 7, rows: 3 }); }
};

const iron = {
    palette: IRON,
    townCenter(f) {
        f.use(0x8f8a80, 'ashlar').box(0, -5, 30, 430, 8, 270);
        // Three-tier fortress on a battered base.
        f.use(IRON.stone, 'masonry').box(0, -8, -134, 424, 74, 204, { taper: 0.9 });
        r.pavilion(f, 0, 64, -134, 288, 150, 48, 34, { over: 20, lift: 15, ridge: false }); r.pavilion(f, 0, 128, -134, 206, 106, 42, 30, { over: 26, lift: 16, ridge: false }); r.pavilion(f, 0, 188, -134, 128, 78, 36, 48, { over: 26, lift: 18, team: 0.5 });
        r.stairs(f, 0, -20, 84, 64); for (let i = 0; i < 6; i++) f.use(0xa7a49c, 'ashlar').box(0, -4, -24 - i * 3, 84, 22 + i * 9, 10);
        door(f, 0, -60, 50, 44, IRON, { arch: 0.05, y: 64 });
        for (const s of [-1, 1]) {
            f.use(IRON.stone, 'masonry').box(s * 226, -8, -195, 106, 76, 104, { taper: 0.82 }); r.pavilion(f, s * 228, 68, -195, 62, 62, 36, 34, { team: 0.45, over: 16 });
            f.use(IRON.stone, 'masonry').box(s * 215, -8, 150, 112, 64, 116, { taper: 0.84 }); r.pavilion(f, s * 215, 56, 150, 78, 78, 38, 38, { team: 0.45 });
            f.use(IRON.stone, 'masonry').box(s * 239, -8, -6, 38, 64, 280, { taperZ: 1, taper: 0.8 }).use(IRON.plaster, 'plaster').box(s * 239, 56, -6, 18, 18, 280).use(IRON.roof, 'tile', { team: 0.3 }).gable(s * 239, 74, -6, 20, 11, 284, { turn: true, over: 7, thick: 3 });
            f.use(IRON.stone, 'masonry').box(s * 133, -8, 146, 76, 52, 34, { taperZ: 0.8, taper: 1 }).use(IRON.plaster, 'plaster').box(s * 133, 44, 146, 76, 16, 16).use(IRON.roof, 'tile', { team: 0.3 }).gable(s * 133, 60, 146, 78, 10, 20, { over: 6, thick: 3 });
            r.lantern(f, s * 66, 60, 1.5); r.lantern(f, s * 66, 112, 1.5); banner(f, s * 104, 0, 88, IRON, { h: 92, w: 26, ry: s > 0 ? 0 : Math.PI }); tree(f, s * 160, 20, 'plum', 1.3); for (let i = 0; i < 4; i++) r.hung(f, s * (40 + i * 34), 104, -54);
            f.use(IRON.stone, 'ashlar').box(s * 56, -2, 14, 26, 12, 40).guest('statue:mount', s * 56, 9, 14, { ry: 0, s: 0.92 });
        }
        r.archway(f, 0, 152, 150, 88); rack(f, -130, 52, IRON); rack(f, 130, 52, IRON); f.use(0x5c5048, 'metal').lathe(0, 0, 62, [[10, 0], [17, 10], [19, 20], [14, 21], [13, 13]], { seg: 14 }); f.vent(0, 26, 62, 'smoke', 1);
    },
    house(f) {
        r.plinth(f, -2, -6, 116, 84, 9); r.pavilion(f, -2, 9, -8, 102, 66, 34, 34, { over: 18, lift: 10 }); door(f, -2, 26, 22, 28, IRON, { arch: 0.05, y: 9 }); r.stairs(f, -2, 44, 26, 9); r.hung(f, -24, 34, 34); r.hung(f, 20, 34, 34);
        f.use(IRON.plaster, 'plaster').box(-58, 0, -18, 22, 22, 46); f.use(IRON.roof, 'tile', { team: 0.3 }).gable(-58, 22, -18, 22, 10, 46, { turn: true, over: 5, thick: 3 });
        r.lantern(f, 40, 54); tree(f, 62, 44, 'plum', 0.9); f.use(0x7d786e, 'rock').ball(44, 1, 68, 7, { seg: 6, flat: true }).ball(58, 0, 66, 5, { seg: 6, flat: true }); f.use(0xd9d0ba, 'gravel').box(50, -5, 58, 56, 6.4, 28); garden(f, -56, 52, 46, 30, [0x7a9a3e, 0x5d8236]);
        stack(f, -44, -30, 42, 34, IRON.stone, 'masonry', 9); yard(f, -86, -62, 86, 74, IRON, { gap: 42, at: 0.49 });
    },
    barracks(f) {
        f.use(0x9d9484, 'cobble').box(0, -5, 84, 260, 6.6, 72);
        r.plinth(f, -33, -16, 184, 132, 20); r.pavilion(f, -33, 20, -22, 158, 92, 42, 30, { over: 18, lift: 14, ridge: false }); r.pavilion(f, -33, 74, -22, 100, 60, 22, 34, { over: 20, lift: 13, team: 0.5 });
        f.use(IRON.stone, 'masonry').box(102, -8, -58, 58, 84, 64, { taper: 0.82 }); r.pavilion(f, 102, 76, -58, 46, 48, 28, 28, { over: 16, lift: 10, open: true }); f.use(0xb08a4a, 'metal').lathe(102, 80, -58, [[8, 0], [7, 9], [3, 13], [0, 14]], { seg: 10 });        // alarm bell
        r.stairs(f, -33, 64, 44, 20); door(f, -33, 25, 32, 36, IRON, { arch: 0.05, y: 20 });
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (i !== 1) dummy(f, -106 + i * 104, 80 + j * 24, IRON, 0); rack(f, 70, 40, IRON); rack(f, -92, 62, IRON, { kind: 'axe' });
        f.use(0xb5302a, 'cloth', { team: 0.6 }).at(40, 18, 96, () => f.cyl(0, -9, 0, 14, 18, { seg: 14, bottom: true }), { rx: Math.PI / 2 }); f.use(0xe8dcc0, 'plain').at(40, 18, 105.6, () => f.cyl(0, 0, 0, 12.6, 0.6, { seg: 14 }), { rx: Math.PI / 2 }); f.use(IRON.timber, 'planks').bar([28, -2, 96], [30, 18, 96], 3).bar([52, -2, 96], [50, 18, 96], 3); // war drum
        for (const s of [-1, 1]) banner(f, -33 + s * 44, 0, 60, IRON, { h: 74, w: 18, ry: s > 0 ? 0 : Math.PI }); yard(f, -136, -40, 136, 116, IRON, { gap: 78, at: 0.38 });
    },
    archeryRange(f) {
        f.use(0xcabd9c, 'gravel').box(-6, -5, 24, 220, 6.6, 92);
        r.plinth(f, -6, -46, 236, 96, 14); r.pavilion(f, -84, 14, -48, 72, 80, 44, 36, { over: 18, lift: 12, team: 0.5 }); r.pavilion(f, 53, 14, -46, 112, 74, 36, 30, { open: true, over: 15, lift: 12, bays: 4 });
        f.at(0, 14, 0, () => { rack(f, 26, -66, IRON, { kind: 'bow' }); rack(f, 78, -66, IRON, { kind: 'bow' }); }); door(f, -84, -8, 22, 34, IRON, { arch: 0.05, y: 14 }); r.stairs(f, -84, 16, 26, 14);
        for (let i = 0; i < 4; i++) targetButt(f, -78 + i * 48, 66, IRON, Math.PI); for (let i = 0; i < 4; i++) r.hung(f, 11 + i * 28, 40, -6);
        r.lantern(f, -128, 92, 1.2); r.lantern(f, 128, 92, 1.2); for (const s of [-1, 1]) banner(f, s * 126, 0, 20, IRON, { h: 72, w: 17, ry: s > 0 ? Math.PI : 0 }); rail(f, -148, 6, -148, 120, IRON); rail(f, 148, 6, 148, 120, IRON); rail(f, -148, 120, 148, 120, IRON);
    },
    stable(f) {
        f.use(0x5e4a36, 'dirt').box(32, -5, 58, 236, 6.6, 140);
        f.use(IRON.stone, 'masonry').box(0, -8, -62, 278, 38, 90, { taper: 0.96 }); r.pavilion(f, 0, 30, -62, 254, 70, 28, 38, { over: 24, lift: 15, bays: 9 });
        for (let i = 0; i < 6; i++) { const x = -110 + i * 44; arch(f, x, 0, -17.6, 24, 26, 0x9a968c, 0x1d1815, { glow: 0, point: 0.2 }); f.use(0x3a3836, 'metal'); for (let j = 0; j < 4; j++) f.box(x - 9 + j * 6, 0, -14, 1.6, i % 2 ? 24 : 13, 1.6); }
        f.use(IRON.stone, 'masonry').box(-102, -6, 42, 70, 30, 64, { taper: 0.94 }); r.pavilion(f, -102, 24, 42, 56, 50, 20, 24, { over: 11, lift: 8 });
        beast(f, 16, 36, 'boar', 0.5, 1.4); beast(f, 84, 58, 'boar', 2.7, 1.5); beast(f, 24, 92, 'boar', 4, 1.3); beast(f, 114, 96, 'boar', 1.2, 1.2);
        trough(f, -26, 16, IRON, 42, 1.5, false); trough(f, 118, 22, IRON, 42); crate(f, -118, 0, 84, 17); barrel(f, -92, 92);
        const p = { ...IRON, timber: 0x4a3526 }; rail(f, -56, -8, -56, 126, p, 'stakes'); rail(f, 150, -8, 150, 126, p, 'stakes'); rail(f, -56, 126, 20, 126, p, 'stakes'); rail(f, 78, 126, 150, 126, p, 'stakes');
    },
    craftery(f) {
        f.use(0x7d7466, 'cobble').box(0, -5, 60, 268, 6.6, 108);
        f.use(IRON.stone, 'masonry').box(0, -8, -78, 208, 60, 16).box(-96, -8, -28, 18, 50, 114).box(96, -8, -28, 18, 50, 114); r.pavilion(f, 0, 0, -28, 200, 110, 72, 34, { open: true, over: 24, lift: 15, ridge: false, bays: 4 }); r.pavilion(f, 0, 108, -28, 112, 56, 18, 34, { over: 18, lift: 12, team: 0.5 });
        // The Walking Keep waiting for its wheels
        f.guest('figure:engine', -8, 1, 58, { ry: Math.PI / 2, s: 0.82 });
        forge(f, 78, -44, IRON, 0.8); f.vent(78, 22, -42, 'fire', 3); logPile(f, -98, 92, 56, 0); crane(f, 102, 64, IRON, 2.8, 88); for (let i = 0; i < 6; i++) f.use(0x8a8d90, 'metal').box(58 + i % 3 * 10, (i / 3 | 0) * 4, 98, 8, 4, 22);
        rail(f, -138, 20, -138, 112, IRON); r.lantern(f, -122, 34, 1.2); stack(f, 78, -60, 60, 74, IRON.stone, 'masonry', 14);
    },
    blacksmith(f) {
        f.use(0x6f675c, 'cobble').box(0, -5, 60, 250, 6.6, 92);
        r.plinth(f, 18, -24, 154, 122, 12); r.pavilion(f, 26, 12, -28, 126, 96, 44, 36, { over: 16, lift: 13 }); f.use(IRON.stone, 'masonry').box(-72, -8, -26, 50, 140, 56, { taper: 0.56 }); stack(f, -72, -26, 132, 30, IRON.stone, 'masonry', 20); f.vent(-72, 168, -26, 'smoke', 6); arch(f, -72, 6, 3, 24, 28, 0x9a968c, 0xff7a2a, { glow: 1, point: 0.2 });
        r.pavilion(f, -34, 0, 74, 88, 42, 42, 18, { open: true, over: 9, lift: 8, ridge: false, bays: 2 }); forge(f, -52, 70, IRON, 0.8); f.vent(-52, 24, 72, 'fire', 5); anvil(f, -10, 78, 0.3); trough(f, 36, 62, IRON, 32); rack(f, 78, 52, IRON, { kind: 'axe' }); rack(f, 82, 80, IRON);
        f.use(0x4a4e54, 'metal').at(112, 0, 48, () => f.use(0x5c4229, 'planks').box(0, 0, 0, 3, 34, 3).box(0, 26, 0, 22, 3, 3).use(0x6c7278, 'plates', { team: 0.3 }).cyl(0, 10, 0, 9, 20, { r2: 11, seg: 9 }).use(0x6c7278, 'metal').ball(0, 37, 0, 6, { seg: 8 })); door(f, 22, 25, 24, 34, IRON, { arch: 0.05, y: 12 }); f.use(0x211f1e, 'dirt').ball(-110, 0, 74, 20, { sy: 0.6, seg: 8, half: true, lump: 0.12 });
    },
    university(f) {
        f.use(0xa49e90, 'ashlar').box(0, -5, 84, 270, 8, 100);
        r.plinth(f, 0, -32, 280, 138, 16); for (const s of [-1, 1]) r.pavilion(f, s * 106, 16, -40, 58, 86, 36, 30, { over: 13, lift: 11 });
        // Star pagoda: five shrinking storeys.
        f.use(IRON.stone, 'masonry').box(0, -8, 4, 96, 34, 100, { taper: 0.92 }); let y = 26; for (let i = 0; i < 5; i++) { const w = 74 - i * 10, h = 28 - i * 2; r.pavilion(f, 0, y, 0, w, w, h, 13, { over: 15, lift: 9, ridge: false, bays: 3, team: i % 2 ? 0.3 : 0.5 }); y += h + 14; }
        f.use(IRON.gold, 'metal').lathe(0, y + 2, 0, [[7, 0], [3, 6], [5, 10], [2, 16], [4, 20], [1, 26], [0, 44]], { seg: 9 });
        door(f, 0, 38, 20, 28, IRON, { arch: 0.05, y: 26 }); r.stairs(f, 0, 72, 32, 26); r.lantern(f, -48, 92, 1.3); r.lantern(f, 48, 92, 1.3); tree(f, -104, 78, 'plum', 1.2); tree(f, 112, 84, 'plum', 1.1);
        f.use(0xe0d8c4, 'gravel').box(-92, -5, 108, 74, 8.6, 38); f.use(0x7d786e, 'rock').ball(-104, 4, 106, 9, { seg: 6, flat: true }).ball(-80, 3, 112, 6, { seg: 6, flat: true }); f.use(0x3a9aa4, 'metal').cyl(96, -2, 112, 24, 6, { seg: 14 }); yard(f, -154, -94, 154, 134, IRON, { gap: 76 });
    },
    navy(f) {
        r.plinth(f, -45, -26, 134, 116, 14); r.pavilion(f, -45, 14, -28, 112, 88, 38, 24, { over: 20, lift: 13, ridge: false }); r.pavilion(f, -45, 70, -28, 66, 54, 22, 30, { over: 16, lift: 11, team: 0.5 }); door(f, -45, 17, 26, 34, IRON, { arch: 0.05, y: 14 });
        jetty(f, 60, 42, 112, 96, IRON); jetty(f, -45, 66, 128, 46, IRON, 8); boatHull(f, 62, 24, 46, 106, 40, 28, 0x7a5638, { ribs: true, ry: 0.06, prow: 0.6, stern: 0.8 }); crane(f, 108, -24, IRON, 2.2, 92); for (let i = 0; i < 3; i++) r.hung(f, -86 + i * 40, 46, 34); crate(f, -78, 8, 64, 17); barrel(f, -58, 72, 7, 17, 8); r.archway(f, -14, 88, 46, 62); for (let i = 0; i < 4; i++) f.use(0xb5302a, 'cloth', { team: 0.8 }).box(104, 24, 74 - i * 8, 30, 2, 6);
    },
    defenseTower(f) { f.use(IRON.stone, 'masonry').box(0, -9, 0, 96, 88, 96, { taper: 0.76 }); r.pavilion(f, 0, 79, 0, 66, 66, 34, 15, { over: 20, lift: 12, ridge: false }); r.pavilion(f, 0, 128, 0, 50, 50, 26, 30, { over: 18, lift: 12, open: true, team: 0.55, ridge: false }); f.use(0xb08a4a, 'metal').lathe(0, 134, 0, [[8, 0], [7, 10], [3, 14], [0, 15]], { seg: 10 }); f.use(IRON.gold, 'metal').cone(0, 186, 0, 3, 15, { seg: 7 }); door(f, 0, 46, 20, 32, IRON, { arch: 0.05 }); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(IRON.stone, 'masonry').box(x, -30, 0, w, 98, depth + 5, { taper: 1, taperZ: 0.7 }).use(IRON.plaster, 'plaster').box(x, 68, 0, w, 25, depth * 0.52).use(IRON.timber, 'planks').box(x, 90, 0, w, 4, depth * 0.62); const n = Math.max(1, Math.round(w / 32)); for (let i = 0; i < n; i++) { const u = x - w / 2 + (i + 0.5) * w / n; for (const s of [-1, 1]) f.use(IRON.dark, 'plain').box(u, 76, s * depth * 0.26, 4, 9, 1.4).use(IRON.timber, 'planks').box(u + w / n / 2 - 2, 68, s * depth * 0.265, 4, 24, 2); } f.use(IRON.roof, 'tile', { team: 0.32 }).gable(x, 94, 0, w - 12, 13, depth * 0.64, { over: 6, thick: 3 }); };
        if (!opening) { run(0, length + 1); return; }
        const pier = (length - opening) / 2; for (const s of [-1, 1]) f.use(IRON.stone, 'masonry').box(s * (opening + pier) / 2, -30, 0, pier, 118, depth + 9, { taperZ: 0.86, taper: 1 });
        f.use(IRON.timber, 'planks').box(0, GATE_CLEARANCE, 0, length - 4, 8, depth + 2, { bottom: true }); r.pavilion(f, 0, 96, 0, length - 22, depth - 4, 24, 26, { over: 17, lift: 13, team: 0.5, bays: 5 }); for (const s of [-1, 1]) r.hung(f, s * opening * 0.36, 80, depth / 2 + 7);
    },
    gate(f, opening) { f.use(IRON.door, 'planks', { team: 0.25 }).box(0, 0, 0, opening - 2, GATE_CLEARANCE - 2, 7).use(0x3a3836, 'metal').box(0, 12, 0, opening - 2, 5, 8.4).box(0, 60, 0, opening - 2, 5, 8.4).box(0, 0, 0, 2, GATE_CLEARANCE - 2, 8); f.use(IRON.gold, 'metal'); for (const a of [-1, 1]) for (const s of [-1, 1]) f.ball(a * 12, 38, s * 4, 4.4, { seg: 8 }); for (let x = -opening / 2 + 10; x < opening / 2; x += 14) for (const y of [26, 48, 74]) f.ball(x, y, 4, 1.7, { seg: 5 }).ball(x, y, -4, 1.7, { seg: 5 }); }
};

// ---------------------------------------------------------------- Night Court

const n = {
    pinnacle(f, x, y, z, s = 1) { f.use(NIGHT.trim, 'ashlar').box(x, y, z, 7 * s, 13 * s, 7 * s).use(NIGHT.roof, 'slate').cyl(x, y + 13 * s, z, 5.6 * s, 22 * s, { r2: 0, seg: 4, from: Math.PI / 4, smooth: false }).use(NIGHT.trim, 'ashlar').ball(x, y + 36 * s, z, 1.8 * s, { seg: 5 }); },
    // Tall nave: buttresses, lancets and a roof steeper than it is wide.
    nave(f, x, z, w, d, h, roofH, { turn = false, bays = Math.max(2, Math.round((turn ? d : w) / 34)), fly = false, team = 0.25, front = true, y = 0 } = {}) {
        f.use(NIGHT.stone, 'ashlar').box(x, y - 8, z, w, h + 8, d).gableWall(x, y + h, z, w, roofH, d, { turn }).use(0x4d4d5c, 'rubble').box(x, y - 8, z, w + 9, 19, d + 9);
        f.use(NIGHT.trim, 'ashlar').box(x, y + h - 10, z, w + 4, 4, d + 4);
        f.at(x, y, z, () => {
            const [W, D] = turn ? [d, w] : [w, d];
            for (const s of [0, 1]) f.at(0, 0, 0, () => {
                for (let i = 0; i <= bays; i++) {
                    const u = -W / 2 + i * W / bays;
                    if (fly) f.use(NIGHT.stone, 'ashlar').box(u, -8, D / 2 + 4, 8, h * 0.62 + 8, 13).box(u, h * 0.62, D / 2 + 3, 7, h * 0.24, 9, { taperZ: 0.4, dz: -3 });
                    else f.use(NIGHT.stone, 'ashlar').box(u, -8, D / 2 + 7, 9, h * 0.5 + 8, 19).box(u, h * 0.5, D / 2 + 6.4, 7.6, h * 0.16, 17.4).use(NIGHT.trim, 'ashlar').box(u, h * 0.5 - 1, D / 2 + 7, 10, 2, 20.4).box(u, h * 0.66, D / 2 + 6.6, 8.4, 2, 18.6);
                    n.pinnacle(f, u, fly ? h * 0.72 : h * 0.66 + 2, D / 2 + (fly ? 22 : 12.4), fly ? 0.8 : 0.72);
                    if (fly) { f.use(NIGHT.stone, 'ashlar').box(u, -8, D / 2 + 22, 9, h * 0.72 + 8, 12, { taperZ: 0.7 }).curve([[u, h * 0.66, D / 2 + 22], [u, h * 0.84, D / 2 + 12], [u, h * 0.94, D / 2]], 3.2, 3.2, 5); }
                    if (i < bays) arch(f, u + W / bays / 2, h * 0.26, D / 2, Math.min(12, W / bays * 0.4), h * 0.56, NIGHT.trim, i % 3 === 1 ? NIGHT.glow : GLOW, { glow: 0.95, point: 0.4, rim: 2.4 });
                }
            }, { ry: s * Math.PI });
            f.use(NIGHT.roof, 'slate', { team }).gable(0, h, 0, W, roofH, D, { over: 6, thick: 4 }); f.use(0x23242b, 'metal').box(0, h + roofH + 3, 0, W + 10, 3, 3); for (let u = -W / 2; u <= W / 2; u += 13) f.cone(u, h + roofH + 6, 0, 1.4, 7, { seg: 4 });
            if (front) for (const s of [-1, 1]) f.at(s * W / 2, 0, 0, () => { f.use(NIGHT.trim, 'ashlar').at(0, h + roofH * 0.34, 0.4, () => f.cyl(0, 0, 0, D * 0.15, 2.4, { seg: 16 }), { rx: Math.PI / 2 }); f.use(NIGHT.glow, 'glass', { glow: 1 }).at(0, h + roofH * 0.34, 1.6, () => f.cyl(0, 0, 0, D * 0.12, 2, { seg: 16 }), { rx: Math.PI / 2 }); f.use(NIGHT.trim, 'ashlar'); for (let i = 0; i < 4; i++) f.at(0, h + roofH * 0.34, 4, () => f.box(0, -D * 0.12, 0, 1.4, D * 0.24, 1), { rz: i * Math.PI / 4 }); }, { ry: s * Math.PI / 2 });
        }, { ry: turn ? Math.PI / 2 : 0 });
    },
    spire(f, x, z, w, h, roofH, { team = 0.4, y = 0, flag = false, eight = false } = {}) {
        f.use(NIGHT.stone, 'ashlar').box(x, y - 8, z, w, h + 8, w); f.faces(x, z, w, w, () => { f.use(NIGHT.stone, 'ashlar').box(-w / 2, y - 8, 1, 7, h * 0.88 + 8, 7).box(w / 2, y - 8, 1, 7, h * 0.88 + 8, 7); arch(f, 0, y + h * 0.56, 0, w * 0.3, h * 0.32, NIGHT.trim, GLOW, { glow: 0.9, point: 0.42, rim: 2 }); arch(f, 0, y + h * 0.18, 0, w * 0.2, h * 0.22, NIGHT.trim, NIGHT.glow, { glow: 0.7, point: 0.42, rim: 2 }); f.use(NIGHT.trim, 'ashlar').box(0, y + h * 0.48, 0, w + 4, 3, 5); });
        f.use(NIGHT.trim, 'ashlar').box(x, y + h, z, w + 7, 5, w + 7); for (const a of [-1, 1]) for (const b of [-1, 1]) n.pinnacle(f, x + a * w / 2, y + h + 4, z + b * w / 2, w / 52 + 0.28);
        f.use(NIGHT.roof, 'slate', { team }).lathe(x, y + h + 5, z, [[w * 0.56, 0], [w * 0.4, roofH * 0.24], [w * 0.2, roofH * 0.6], [0, roofH]], { seg: 8, sharp: true }); f.use(0xb9a8d8, 'metal').cyl(x, y + h + roofH, z, 1, 16, { seg: 5 }).box(x, y + h + roofH + 9, z, 8, 1.6, 1.6);
        if (flag) pennant(f, x, y + h + roofH + 8, z, NIGHT, 22);
    },
    lamp(f, x, z, h = 40) { f.use(0x23242b, 'metal').cyl(x, -2, z, 3.6, 5, { seg: 6 }).cyl(x, 0, z, 1.3, h, { seg: 5 }).curve([[x, h, z], [x + 4, h + 6, z], [x + 9, h + 3, z]], 1.1, 1, 5).use(NIGHT.glow, 'plain', { glow: 1 }).cyl(x + 9, h - 8, z, 3, 8, { r2: 3.6, seg: 6, bottom: true }).use(0x23242b, 'metal').cone(x + 9, h, z, 4.6, 5, { seg: 6 }); },
    statue(f, x, z, s = 1) { f.use(NIGHT.trim, 'ashlar').box(x, -3, z, 22 * s, 7, 22 * s).box(x, 4, z, 18 * s, 13 * s, 18 * s, { taper: 0.92 }).box(x, 4 + 13 * s, z, 21 * s, 3 * s, 21 * s); f.guest('statue:elite', x, 4 + 16 * s, z, { s: s * 0.92 }); },
    grave(f, x, z, t = 0) { f.use(NIGHT.trim, 'ashlar', { jitter: 0.14 }).at(x, 0, z, () => f.slab(archOutline(10, 18, 0.3), 0, 3.4), { rz: t, ry: t * 2 }); }
};

const night = {
    palette: NIGHT,
    townCenter(f) {
        f.use(0x585866, 'ashlar').box(0, -5, 30, 440, 8, 280);
        // Cathedral-palace with flying buttresses and a central spire.
        n.nave(f, 0, -138, 400, 96, 112, 92, { fly: true, bays: 10, team: 0.22 }); n.nave(f, 0, -92, 92, 156, 128, 98, { turn: true, bays: 4, team: 0.35 });
        n.spire(f, 0, -138, 58, 226, 150, { flag: true }); for (const s of [-1, 1]) n.spire(f, s * 58, -20, 34, 158, 98);
        door(f, 0, -12, 40, 72, NIGHT, { arch: 0.5, frame: 8 }); f.use(NIGHT.trim, 'ashlar').at(0, 108, -13, () => f.cyl(0, 0, 0, 23, 4, { seg: 20 }), { rx: Math.PI / 2 }); f.use(NIGHT.glow, 'glass', { glow: 1 }).at(0, 108, -11, () => f.cyl(0, 0, 0, 18.5, 4, { seg: 20 }), { rx: Math.PI / 2 }); for (let i = 0; i < 6; i++) f.use(NIGHT.trim, 'ashlar').at(0, 108, -6, () => f.box(0, -18, 0, 2, 36, 1.4), { rz: i * Math.PI / 6 });
        for (const s of [-1, 1]) {
            n.spire(f, s * 226, -195, 60, 152, 112, { flag: true }); n.spire(f, s * 215, 150, 66, 96, 92, { flag: true });
            f.use(NIGHT.stone, 'ashlar').box(s * 239, -8, -6, 28, 72, 280); for (let i = 0; i < 6; i++) n.pinnacle(f, s * 239, 64, -120 + i * 46, 0.9); for (let i = 0; i < 5; i++) f.at(s * 225, 0, -97 + i * 46, () => arch(f, 0, 12, 0, 18, 40, NIGHT.trim, 0x2a2834, { glow: 0, point: 0.45 }), { ry: -s * Math.PI / 2 });
            f.use(NIGHT.stone, 'ashlar').box(s * 133, -8, 146, 74, 54, 26); for (let i = 0; i < 3; i++) n.pinnacle(f, s * (106 + i * 27), 46, 146, 0.8); n.statue(f, s * 66, 62, 1.25); n.lamp(f, s * 92, 120, 52); n.lamp(f, s * 120, 18, 52); tree(f, s * 168, 64, 'dead', 1.35); banner(f, s * 96, 0, 170, NIGHT, { h: 88, w: 24, ry: s > 0 ? 0 : Math.PI });
        }
        f.use(NIGHT.trim, 'ashlar').lathe(0, 0, 76, [[34, -3], [34, 11], [29, 11], [29, 4]], { seg: 16 }).use(0x3b3560, 'metal', { glow: 0.12 }).cyl(0, 3, 76, 29, 4, { seg: 16 }).use(NIGHT.trim, 'ashlar').lathe(0, 4, 76, [[6, 0], [4, 12], [13, 17], [0, 16]], { seg: 10 }); n.grave(f, 142, 86, 0.1); n.grave(f, 160, 94, -0.12); n.grave(f, 180, 82, 0.06);
    },
    house(f) {
        n.nave(f, -14, -8, 62, 84, 52, 60, { turn: true, bays: 2, front: true }); n.spire(f, 36, 2, 36, 70, 58); f.use(NIGHT.stone, 'ashlar').box(22, -6, -24, 44, 50, 44); f.use(NIGHT.roof, 'slate', { team: 0.25 }).hip(22, 44, -24, 44, 36, 44, { over: 5 });
        door(f, -14, 35, 18, 34, NIGHT, { arch: 0.5 }); n.lamp(f, -52, 50, 34); tree(f, 64, 52, 'dead', 0.8); for (const [x, z, t] of [[26, 60, 0.1], [42, 64, -0.1], [34, 48, 0.05]]) n.grave(f, x, z, t); stack(f, 24, -44, 44, 58, NIGHT.stone, 'ashlar', 10); garden(f, -60, 20, 24, 44, [0x5a3a6a, 0x3f5233]); yard(f, -84, -8, 84, 74, NIGHT, { gap: 40, at: 0.42 });
    },
    barracks(f) {
        f.use(0x73717c, 'flagstone').box(0, -5, 84, 256, 6.6, 72);
        n.nave(f, -18, -20, 176, 88, 68, 62, { fly: true, bays: 5, team: 0.35 }); n.spire(f, 86, -62, 46, 128, 88, { flag: true }); n.spire(f, -14, 30, 46, 78, 60); door(f, -14, 54, 26, 46, NIGHT, { arch: 0.5, frame: 5 });
        // The masks that give the hall its name
        for (const u of [-88, 52]) f.at(u, 54, 44, () => { f.use(0xe6dfd4, 'plain').ball(0, 0, 0, 12, { sz: 0.35, sy: 1.3, seg: 10 }).use(0x1c1822, 'plain').ball(-4.4, 3, 3.6, 2.6, { sy: 0.5, seg: 6 }).ball(4.4, 3, 3.6, 2.6, { sy: 0.5, seg: 6 }).use(0xffffff, 'cloth', { team: 1 }).ball(0, 12, 0, 8, { sz: 0.4, sy: 0.4, seg: 8 }); });
        dummy(f, -96, 92, NIGHT, 0.3); dummy(f, 92, 90, NIGHT, -0.4); dummy(f, 62, 102, NIGHT); rack(f, -60, 72, NIGHT, { ry: 0.2 }); rack(f, 44, 70, NIGHT, { kind: 'axe' }); n.lamp(f, -118, 60, 44); n.lamp(f, 106, 62, 44); yard(f, -134, 42, 134, 116, NIGHT, { gap: 72, at: 0.45 });
    },
    archeryRange(f) {
        f.use(0x7a7880, 'flagstone').box(-4, -5, 22, 220, 6.6, 92);
        n.nave(f, -84, -46, 66, 92, 60, 64, { turn: true, bays: 3, team: 0.35 }); door(f, -84, 2, 20, 36, NIGHT, { arch: 0.5 });
        f.use(NIGHT.stone, 'ashlar').box(42, -8, -88, 132, 70, 10); for (let i = 0; i < 5; i++) { const x = -22 + i * 32; f.use(NIGHT.trim, 'ashlar').box(x, -4, 14, 7, 54, 9); n.pinnacle(f, x, 50, 15, 0.72); if (i < 4) { for (const a of [-1, 1]) f.use(NIGHT.stone, 'ashlar').at(x + 16, 28, 12, () => f.slab([[13, 0], [13, 22], [0, 22], [3, 17], [9, 9]], 0, 5), { sx: a }); } }
        f.use(NIGHT.roof, 'slate', { team: 0.3 }).quad([-26, 55, 10], [110, 55, 10], [110, 88, -94], [-26, 88, -94]).quad([-26, 51, 10], [-26, 84, -94], [110, 84, -94], [110, 51, 10]).use(NIGHT.trim, 'ashlar').quad([-26, 50, 10.2], [110, 50, 10.2], [110, 55, 10.2], [-26, 55, 10.2]); for (const x of [-26, 110]) f.bar([x, 53, 10], [x, 86, -94], 3, 6); rack(f, 6, -68, NIGHT, { kind: 'bow' }); rack(f, 62, -68, NIGHT, { kind: 'bow' });
        for (let i = 0; i < 4; i++) targetButt(f, -78 + i * 48, 66, NIGHT, Math.PI); n.lamp(f, -130, 40, 46); n.lamp(f, 122, 40, 46); tree(f, 136, 92, 'dead', 0.9); rail(f, -148, 10, -148, 120, NIGHT); rail(f, 148, 10, 148, 120, NIGHT); rail(f, -148, 120, 148, 120, NIGHT); pennant(f, -84, 122, -4, NIGHT, 30, 1.2);
    },
    stable(f) {
        f.use(0x706c74, 'flagstone').box(32, -5, 58, 236, 6.6, 140);
        n.nave(f, 0, -62, 264, 80, 46, 56, { bays: 6, team: 0.25 }); n.spire(f, 106, -62, 40, 92, 70, { flag: true });
        for (let i = 0; i < 6; i++) { const x = -110 + i * 44; arch(f, x, 0, -19, 25, 33, NIGHT.trim, 0x15141c, { glow: 0, point: 0.45 }); f.use(0x23242b, 'metal'); for (let j = 0; j < 5; j++) f.box(x - 10 + j * 5, 0, -15.4, 1.3, 26, 1.3); if (i % 2) f.use(0x8fe0ff, 'plain', { glow: 1 }).ball(x - 3, 17, -14.6, 1.2, { seg: 5 }).ball(x + 3, 17, -14.6, 1.2, { seg: 5 }); }
        f.use(NIGHT.stone, 'ashlar').box(-102, -6, 24, 66, 40, 74); f.use(NIGHT.roof, 'slate', { team: 0.3 }).hip(-102, 34, 24, 66, 40, 74, { over: 6 }); door(f, -102, 62, 20, 28, NIGHT, { arch: 0.5 });
        beast(f, 18, 34, 'wolf', 0.5, 1.25); beast(f, 82, 56, 'wolf', 2.8, 1.35); beast(f, 24, 92, 'wolf', 3.8, 1.2); beast(f, 112, 92, 'wolf', 1, 1.15); f.use(0x7d786e, 'rock').ball(62, 4, 96, 22, { sy: 0.6, seg: 8, flat: true, lump: 0.16 }); for (let i = 0; i < 7; i++) f.use(0xe6dfcc, 'plain').beam([-20 + i * 9, 2, 20 + i % 3 * 5], [-13 + i * 9, 2, 25 + i % 2 * 6], 1, 1, 4); trough(f, 122, 20, NIGHT, 40);
        n.lamp(f, -60, 120, 46); n.lamp(f, 144, -8, 46); yard(f, -56, -8, 152, 128, NIGHT, { gap: 50 });
    },
    craftery(f) {
        f.use(0x74707a, 'flagstone').box(0, -5, 60, 264, 6.6, 108);
        f.use(NIGHT.stone, 'ashlar').box(0, -8, -80, 206, 78, 14).box(-96, -8, -28, 16, 70, 110).box(96, -8, -28, 16, 70, 110); for (const x of [-96, -32, 32, 96]) { f.use(NIGHT.trim, 'ashlar').box(x, -6, 26, 13, 76, 13); f.use(NIGHT.stone, 'ashlar').box(x, -8, 42, 11, 58, 13).use(NIGHT.trim, 'ashlar').box(x, 50, 42, 13, 3, 15).box(x, 40, 34, 8, 7, 8); n.pinnacle(f, x, 53, 42, 0.95); }
        for (const x of [-64, 0, 64]) for (const a of [-1, 1]) f.use(NIGHT.stone, 'ashlar').at(x, 36, 26, () => f.slab([[30, 0], [30, 34], [0, 34], [6, 26], [20, 13]], 0, 8), { sx: a }); f.gableWall(0, 70, -27, 204, 76, 112).use(NIGHT.roof, 'slate', { team: 0.28 }).gable(0, 70, -27, 204, 76, 112, { over: 6, thick: 4 });
        // Great bell hung for tuning
        f.at(-6, 0, 62, () => { f.use(NIGHT.timber, 'planks'); for (const s of [-1, 1]) f.bar([s * 40, -2, 15], [s * 28, 72, 0], 6).bar([s * 40, -2, -15], [s * 28, 72, 0], 6); f.box(0, 70, 0, 72, 8, 9).use(0xa88a4a, 'metal').lathe(0, 24, 0, [[25, 0], [22, 5], [16, 18], [13, 32], [8, 40], [0, 42]], { seg: 16 }).use(0x2b2a2a, 'metal').cyl(0, 16, 0, 2, 14, { seg: 6 }).ball(0, 16, 0, 4, { seg: 7 }); });
        forge(f, 72, -44, NIGHT, 0.85); f.vent(72, 22, -42, 'fire', 3); crane(f, 102, 64, NIGHT, 2.8, 92); logPile(f, -98, 98, 52, 0, 2, 0x4a3a38); barrel(f, 60, 98); barrel(f, 76, 102); for (let i = 0; i < 4; i++) f.use(0x4a3428, 'plain').ball(-104 + i * 13, 6, 66, 6, { seg: 8 }); n.lamp(f, -122, 40, 46); stack(f, -70, -68, 100, 66, NIGHT.stone, 'ashlar', 14);
    },
    blacksmith(f) {
        f.use(0x6c6870, 'flagstone').box(0, -5, 60, 246, 6.6, 92);
        n.nave(f, 28, -28, 122, 88, 66, 58, { bays: 3, team: 0.3 }); f.use(NIGHT.stone, 'ashlar').box(-68, -8, -28, 48, 150, 50, { taper: 0.62 }); for (const a of [-1, 1]) n.pinnacle(f, -68 + a * 15, 142, -28, 0.9); f.vent(-68, 156, -28, 'smoke', 6); arch(f, -68, 6, -2, 24, 40, NIGHT.trim, 0xff6a3a, { glow: 1, point: 0.45 });
        f.use(NIGHT.timber, 'planks'); for (const x of [-78, -34, 10]) f.box(x, 0, 86, 6, 42, 6).bar([x, 28, 86], [x, 43, 70], 3.4); for (const x of [-78, 10]) f.box(x, 0, 48, 6, 50, 6); f.use(NIGHT.roof, 'slate', { team: 0.3 }).quad([-88, 44, 94], [20, 44, 94], [20, 57, 40], [-88, 57, 40]).quad([-88, 40, 94], [-88, 53, 40], [20, 53, 40], [20, 40, 94]).use(NIGHT.timber, 'planks').quad([-88, 39, 94.2], [20, 39, 94.2], [20, 44, 94.2], [-88, 44, 94.2]); for (const x of [-88, 20]) f.bar([x, 42, 94], [x, 55, 40], 3.4, 5.4);
        forge(f, -50, 64, NIGHT, 0.82); f.vent(-50, 26, 66, 'fire', 4); anvil(f, -8, 72, 0.4); trough(f, 42, 62, NIGHT, 30); rack(f, 84, 48, NIGHT); rack(f, 86, 76, NIGHT, { kind: 'axe' }); n.lamp(f, 114, 44, 42); door(f, 28, 18, 20, 38, NIGHT, { arch: 0.5 }); f.use(0x211f1e, 'dirt').ball(-108, 0, 72, 18, { sy: 0.6, seg: 8, half: true, lump: 0.12 });
    },
    university(f) {
        f.use(0x64626f, 'ashlar').box(0, -5, 84, 274, 8, 100);
        n.nave(f, 0, -50, 244, 86, 66, 64, { fly: true, bays: 7, team: 0.25 }); f.use(NIGHT.stone, 'ashlar').cyl(0, -8, 16, 50, 92, { seg: 8, smooth: false }).use(NIGHT.trim, 'ashlar').cyl(0, 84, 16, 54, 6, { seg: 8 });
        // Observatory dome with its slot and telescope
        f.use(0x6b5f8a, 'slate', { team: 0.4 }).ball(0, 90, 16, 45, { seg: 18, rings: 14, half: true }); f.use(0x17151e, 'plain').at(0, 90, 16, () => f.at(0, 0, 0, () => f.slab([[-7, 18], [7, 18], [7, 43], [-7, 43]], 30, 26), { rx: -0.5 })); f.use(0xc8a24c, 'metal').beam([0, 112, 30], [0, 146, 66], 6, 8, 10).beam([0, 146, 66], [0, 150, 70], 9, 9, 10); f.at(0, 0, 16, () => f.ringOf(8, 47, i => { if (i !== 2) f.at(0, 0, 0, () => arch(f, 0, 24, 1, 12, 40, NIGHT.trim, i % 2 ? GLOW : NIGHT.glow, { glow: 0.8, point: 0.42 }), { ry: Math.PI / 2 }); }, Math.PI / 8 * 0));
        n.spire(f, -106, -58, 42, 112, 88, { flag: true }); n.spire(f, 106, -58, 42, 112, 88); door(f, 0, 63, 22, 38, NIGHT, { arch: 0.5 }); n.statue(f, -62, 94); n.statue(f, 62, 94); n.lamp(f, -120, 70, 46); n.lamp(f, 112, 70, 46); tree(f, -128, 112, 'dead'); garden(f, 112, 112, 52, 30, [0x6a4a86, 0x3f5233]); yard(f, -152, 30, 152, 134, NIGHT, { gap: 72 });
    },
    navy(f) {
        n.nave(f, -45, -28, 122, 92, 54, 62, { bays: 3, team: 0.35 }); n.spire(f, -92, -56, 34, 110, 74, { flag: true }); door(f, -45, 19, 30, 44, NIGHT, { arch: 0.5, frame: 5 }); jetty(f, 60, 42, 112, 96, NIGHT); jetty(f, -45, 66, 128, 46, NIGHT, 8); boatHull(f, 62, 24, 46, 112, 30, 28, 0x3c3440, { ribs: true, ry: 0.06, prow: 0.9, stern: 0.6 }); crane(f, 108, -24, NIGHT, 2.2, 96);
        n.lamp(f, -100, 78, 48); n.lamp(f, 104, 84, 50); n.statue(f, -6, 72, 0.9); crate(f, -80, 8, 62, 18, 0x4a3a40); crate(f, -62, 8, 72, 14, 0x4a3a40, 0.4); f.use(0x23242b, 'metal').curve([[8, 12, 84], [18, -6, 92], [30, -14, 96]], 1.6, 1.6, 5);
    },
    defenseTower(f) { f.use(0x4d4d5c, 'rubble').box(0, -9, 0, 88, 24, 88, { taper: 0.92 }); n.spire(f, 0, 0, 62, 150, 98, { team: 0.5, flag: true }); for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(NIGHT.stone, 'ashlar').box(a * 34, -8, b * 34, 15, 92, 15, { taper: 0.6 }); door(f, 0, 32, 18, 34, NIGHT, { arch: 0.5 }); f.faces(0, 0, 66, 66, () => { f.use(0x55556a, 'rock').curve([[-31, 138, 0], [-38, 142, 9], [-44, 140, 17]], 3.6, 1.8, 6); }); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(0x4d4d5c, 'rubble').box(x, -30, 0, w, 48, depth).use(NIGHT.stone, 'ashlar').box(x, 18, 0, w, 72, depth - 14).use(NIGHT.trim, 'ashlar').box(x, 88, 0, w, 5, depth - 7).use(0x23242b, 'metal'); for (let u = x - w / 2 + 5; u < x + w / 2; u += 9) f.box(u, 93, 0, 1.7, 16, 1.7).cone(u, 109, 0, 2.2, 8, { seg: 4 }); f.box(x, 102, 0, w, 1.8, 1.8); };
        if (!opening) { run(0, length + 1); const m = Math.round(length / 80); for (let i = 0; i < m; i++) { const u = (i + 0.5 - m / 2) * length / m; for (const s of [-1, 1]) { f.use(NIGHT.stone, 'ashlar').box(u, -30, s * (depth / 2 - 3), 11, 104, 13, { taperZ: 0.5 }); f.at(u + length / m / 2, 0, s * (depth / 2 - 7), () => arch(f, 0, 30, 0, 16, 44, NIGHT.trim, 0x2a2834, { glow: 0, point: 0.45 }), { ry: s > 0 ? 0 : Math.PI }); } n.pinnacle(f, u, 88, 0, 1); } return; }
        const pier = (length - opening) / 2; for (const s of [-1, 1]) n.spire(f, s * (opening + pier) / 2, 0, Math.max(pier, 22), 128, 52, { team: 0.55 });
        f.use(NIGHT.stone, 'ashlar').box(0, GATE_CLEARANCE, 0, opening + 2, 26, depth - 6, { bottom: true }).gableWall(0, 114, 0, opening, 30, depth - 8, { turn: true }).use(NIGHT.roof, 'slate', { team: 0.4 }).gable(0, 114, 0, opening * 0.62, 30, depth - 6, { turn: true, over: 3, thick: 3 }); for (const s of [0, Math.PI]) f.at(0, 0, 0, () => { f.use(NIGHT.glow, 'plain', { glow: 1 }).at(0, 124, depth / 2, () => f.cyl(0, 0, 0, 8, 2, { seg: 14 }), { rx: Math.PI / 2 }); }, { ry: s });
    },
    gate(f, opening) { const a = opening / 2; f.use(0x1f2028, 'metal'); for (let x = -a + 5; x < a; x += 9) f.box(x, 0, 0, 2.4, GATE_CLEARANCE - 8, 2.4).cone(x, GATE_CLEARANCE - 8, 0, 2.6, 7, { seg: 4 }); for (const y of [8, 40, 68]) f.box(0, y, 0, opening - 2, 3.6, 3.6); f.use(0xffffff, 'cloth', { team: 1 }); for (const s of [-1, 1]) f.at(s * opening * 0.25, 54, 0, () => f.cyl(0, -2, 0, 9, 4, { seg: 12, bottom: true }), { rx: Math.PI / 2 }); }
};

// --------------------------------------------------------------- Warlike Clan

const c = {
    dragon(f, x, y, z, s = 1, ry = 0, colour = CLAN.trim) { f.at(x, y, z, () => { f.use(colour, 'planks').curve([[0, 0, 0], [10, 10, 0], [13, 21, 0], [21, 27, 0]], 4, 3, 6).beam([19, 27, 0], [33, 23, 0], 4, 1.8, 6).beam([20, 24, 0], [30, 17, 0], 2.4, 1, 5); f.use(CLAN.bone, 'plain').cone(17, 29, 2.4, 1.2, 8, { seg: 4 }).cone(17, 29, -2.4, 1.2, 8, { seg: 4 }); f.use(0xb5302a, 'plain').ball(25, 28, 2.8, 1.2, { seg: 5 }).ball(25, 28, -2.8, 1.2, { seg: 5 }); }, { s, ry }); },
    // Log walls under one great roof with a bowed ridge, its eaves near the ground.
    longhouse(f, x, z, w, d, h, roofH, { turn = false, roof = CLAN.roof, surface = 'thatch', team = 0.12, shields = true, smoke = true, y = 0, heads = true } = {}) {
        f.at(x, y, z, () => {
            const [W, D] = turn ? [d, w] : [w, d];
            // Height of the thatch above a place, following the bowed ridge
            const skin = (u, z) => { const t = Math.min(4.999, Math.max(0, (u + W / 2 + 15) / (W + 30) * 5)), i = Math.floor(t), dip = k => roofH * 0.4 * (k / 5) * (1 - k / 5), top = h + roofH + dip(i) + (dip(i + 1) - dip(i)) * (t - i), low = h - 15 * roofH / (D / 2); return low + (top - low) * (1 - z / (D / 2 + 15)) + 9; };
            f.use(CLAN.stone, 'rubble').box(0, -8, 0, W + 6, 15, D + 6).use(CLAN.timber, 'logs').box(0, 6, 0, W, h - 6, D).gableWall(0, h, 0, W, roofH, D);
            for (const a of [-1, 1]) for (const b of [-1, 1]) { f.use(0x53391f, 'logs').cyl(a * W / 2, -6, b * D / 2, 5.4, h + 8, { seg: 8 }); for (let i = 1; i < h / 12; i++) f.at(a * W / 2, i * 12, b * D / 2, () => f.cyl(0, -10, 0, 4, 20, { seg: 6 }), { rz: Math.PI / 2 }); }
            f.use(roof, surface, { team }).gable(0, h, 0, W, roofH, D, { over: 15, thick: 9, sag: -roofH * 0.1 });
            f.use(0x53391f, 'logs'); for (let i = 0; i <= 4; i++) { const u = -W / 2 + i * W / 4; for (const s of [-1, 1]) f.beam([u, -4, s * (D / 2 + 20)], [u, h * 0.82, s * (D / 2 + 3)], 3, 2.4, 6).beam([u, skin(u, D / 2 + 13) + 1.7, s * (D / 2 + 13)], [u, skin(u, 1) + 1.7, s], 2.3, 2, 7); }
            // Long poles tied across them hold the thatch against the wind.
            for (const s of [-1, 1]) for (const z of [D * 0.14, D * 0.4]) f.curve(Array.from({ length: 11 }, (_, i) => { const u = (i / 10 - 0.5) * (W + 22); return [u, skin(u, z) + 4.6, s * z]; }), 1.7, 1.7, 6);
            f.use(0xc2ac7c, 'cloth'); for (let i = 0; i <= 4; i++) { const u = -W / 2 + i * W / 4; for (const s of [-1, 1]) for (const z of [D * 0.14, D * 0.4]) f.ball(u, skin(u, z) + 3.6, s * z, 3, { seg: 6, rings: 4 }); }
            for (const s of [-1, 1]) {
                const e0 = s * (W / 2 + 15); f.use(CLAN.trim, 'planks').bar([e0, h - 10, D / 2 + 14], [e0, h + roofH + 21, -9], 5, 4).bar([e0, h - 10, -D / 2 - 14], [e0, h + roofH + 21, 9], 5, 4);
                if (heads) { c.dragon(f, e0, h + roofH + 17, -8, 0.75, Math.PI / 2 * 1); c.dragon(f, e0, h + roofH + 17, 8, 0.75, -Math.PI / 2); }
            }
            if (shields) for (const s of [-1, 1]) for (let i = 0; i < Math.floor(W / 26); i++) f.at(-W / 2 + 18 + i * 26, h * 0.6, s * (D / 2 + 1.5), () => { f.use([0xffffff, 0xc9a24c, 0x7a3a2a][i % 3], 'planks', { team: i % 3 ? 0 : 1 }).cyl(0, 0, 0, 8.6, 2.2, { seg: 12 }).use(0x8a8d90, 'metal').ball(0, 2, 0, 2.6, { seg: 6 }); }, { rx: s * Math.PI / 2 });
            if (smoke) { f.use(0x53391f, 'planks').box(0, h + roofH - 2, 0, 24, 13, 18).use(roof, surface).gable(0, h + roofH + 12, 0, 24, 8, 18, { over: 5, thick: 4 }); f.vent(0, h + roofH + 22, 0, 'smoke', 2.6); }
        }, { ry: turn ? Math.PI / 2 : 0 });
    },
    // Hides laced into one awning, sagging between its poles.
    hide(f, x0, x1, low, front, high, back) {
        const nx = 10, nz = 5, spot = (i, j) => { const u = i / nx, v = j / nz, edge = (j === 0 || j === nz ? (i % 2) * 2.4 : 0) * (j ? -1 : 1); return [x0 + (x1 - x0) * u, low + (high - low) * v - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 4 - Math.abs(Math.sin(u * Math.PI * 2)) * 1.4, front + (back - front) * v - edge]; };
        for (let i = 0; i < nx; i++) { f.use([0x8f6238, 0x7a5230, 0xa3764a][(i >> 1) % 3], 'fur', { jitter: 0.08 }); for (let j = 0; j < nz; j++) f.quad(spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1), true); }
        f.use(0xd8c69a, 'cloth'); for (let i = 2; i < nx; i += 2) f.curve(Array.from({ length: nz + 1 }, (_, j) => { const p = spot(i, j); return [p[0], p[1] + 0.5, p[2]]; }), 0.55, 0.55, 4);
    },
    totem(f, x, z, h = 74) { f.use(CLAN.timber, 'logs').cyl(x, -4, z, 7, h, { r2: 6, seg: 8 }); for (let i = 0; i < 3; i++) { const y = h * (0.28 + i * 0.26); f.use([0xb5402c, 0xd9a440, 0x3f6a6a][i], 'planks', { team: i === 1 ? 0.8 : 0 }).cyl(x, y, z, 9.4, 13, { r2: 8, seg: 8 }).use(CLAN.bone, 'plain').ball(x - 3.4, y + 8, z + 8, 1.9, { seg: 5 }).ball(x + 3.4, y + 8, z + 8, 1.9, { seg: 5 }).use(0x2a1d15, 'plain').box(x, y + 2, z + 8.4, 8, 2.2, 2); } for (const s of [-1, 1]) f.use(CLAN.trim, 'planks').quad([x + s * 5, h - 12, z], [x + s * 27, h + 2, z], [x + s * 24, h + 9, z], [x + s * 4, h - 2, z], true); f.use(CLAN.bone, 'plain').ball(x, h, z, 6, { seg: 7 }); for (const s of [-1, 1]) f.curve([[x + s * 4, h + 2, z], [x + s * 13, h + 6, z], [x + s * 15, h + 16, z]], 1.9, 0.5, 5); },
    palisade(f, x, z, r0, h) { f.at(x, 0, z, () => f.ringOf(Math.round(r0 / 1.35), r0, i => { f.use(CLAN.timber, 'logs', { jitter: 0.15 }); const t = h + i * 5 % 7; f.cyl(0, -8, 0, 4.4, t + 8, { seg: 6, cap: false }).cone(0, t, 0, 4.4, 11, { seg: 6 }); })); },
    skull(f, x, y, z, s = 1) { f.at(x, y, z, () => { f.use(CLAN.bone, 'plain').ball(0, 0, 0, 6, { sz: 0.8, seg: 8 }).box(0, -9, 2, 6, 6, 5).use(0x1f1612, 'plain').ball(-2.5, 0, 4, 1.7, { seg: 5 }).ball(2.5, 0, 4, 1.7, { seg: 5 }).use(CLAN.bone, 'plain'); for (const a of [-1, 1]) f.curve([[a * 5, 2, 0], [a * 14, 4, 0], [a * 17, 14, 0]], 2, 0.5, 5); }, { s }); },
    hides(f, x, z, ry = 0) { f.at(x, 0, z, () => { f.use(CLAN.timber, 'logs').cyl(-14, -2, 0, 1.8, 38, { seg: 5 }).cyl(14, -2, 0, 1.8, 38, { seg: 5 }).beam([-16, 35, 0], [16, 35, 0], 1.5, 1.5, 5).use(0x8f6238, 'fur').slab([[-10, 7], [0, 4], [10, 8], [12, 30], [0, 34], [-12, 30]], 0, 1.2); }, { ry }); },
    watch(f, x, z, w, h) { f.use(CLAN.timber, 'logs'); for (const a of [-1, 1]) for (const b of [-1, 1]) f.beam([x + a * w * 0.56, -6, z + b * w * 0.56], [x + a * w * 0.42, h, z + b * w * 0.42], 4.6, 3.8, 7); for (const y of [0.1, 0.5]) for (const s of [-1, 1]) f.beam([x - w * 0.52, h * y, z + s * w * 0.5], [x + w * 0.46, h * (y + 0.38), z + s * w * 0.45], 2, 2, 5).beam([x + s * w * 0.5, h * y, z - w * 0.5], [x + s * w * 0.45, h * (y + 0.38), z + w * 0.45], 2, 2, 5); f.use(CLAN.trim, 'planks').box(x, h - 4, z, w * 1.16, 5, w * 1.16, { bottom: true }); f.faces(x, z, w * 1.12, w * 1.12, length => { for (let u = -length / 2 + 3; u < length / 2; u += 8) f.use(CLAN.timber, 'logs', { jitter: 0.14 }).cyl(u, h, 0, 3.8, 22, { seg: 6, cap: false }).cone(u, h + 22, 0, 3.8, 7, { seg: 6 }); }); for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(CLAN.timber, 'logs').cyl(x + a * w * 0.46, h, z + b * w * 0.46, 2.4, 44, { seg: 6 }); f.use(CLAN.roof, 'thatch', { team: 0.15 }).hip(x, h + 42, z, w, w * 0.6, w, { over: 11, thick: 5 }); }
};

const clan = {
    palette: CLAN,
    townCenter(f) {
        f.use(0x8a7350, 'dirt').box(0, -5, 30, 450, 7.4, 290);
        // High hall on an earthwork, ringed by a palisade.
        f.use(CLAN.turf, 'turf').box(0, -8, -134, 436, 30, 214, { taper: 0.9 }); c.longhouse(f, 0, -134, 350, 130, 56, 104, { y: 20 }); c.longhouse(f, 0, -78, 100, 106, 60, 84, { turn: true, y: 20, smoke: false });
        for (let i = 0; i < 4; i++) f.use(0x9a8f7c, 'rock').box(0, -4, 6 - i * 7, 66 - i * 3, 9 + i * 5, 10); door(f, 0, -23, 38, 54, CLAN, { arch: 0.2, frame: 6, y: 20 }); c.skull(f, 0, 98, -17, 2.1);
        for (const s of [-1, 1]) {
            c.palisade(f, s * 226, -195, 44, 70); c.watch(f, s * 226, -195, 54, 128); c.watch(f, s * 215, 150, 66, 104); f.use(CLAN.stone, 'rubble').box(s * 215, -8, 150, 104, 24, 108, { taper: 0.9 });
            for (let i = 0; i < 31; i++) { f.use(CLAN.timber, 'logs', { jitter: 0.15 }); const t = 64 + i * 7 % 11; f.cyl(s * 239, -8, -144 + i * 9.1, 5.6, t + 8, { seg: 7, cap: false }).cone(s * 239, t, -144 + i * 9.1, 5.6, 14, { seg: 7 }); } f.use(0x53391f, 'logs').box(s * 231, 40, -6, 6, 6, 280);
            for (let i = 0; i < 8; i++) { f.use(CLAN.timber, 'logs', { jitter: 0.15 }); const t = 54 + i * 5 % 9; f.cyl(s * (100 + i * 10), -8, 146, 5.6, t + 8, { seg: 7, cap: false }).cone(s * (100 + i * 10), t, 146, 5.6, 13, { seg: 7 }); }
            c.totem(f, s * 78, 30, 96); banner(f, s * 92, 0, 162, CLAN, { h: 82, w: 26, ry: s > 0 ? 0 : Math.PI }); torch(f, s * 50, 0, 18, 40); f.vent(s * 50, 46, 18, 'torch', 3); c.hides(f, s * 160, 66, s * 0.6);
        }
        campfire(f, 0, 88, 27, true); f.vent(0, 10, 88, 'fire', 9); f.vent(0, 40, 88, 'smoke', 3); for (let i = 0; i < 6; i++) f.at(0, 0, 88, () => f.use(0x7d5a38, 'logs').beam([52, 5, -14], [52, 5, 14], 5, 5, 7), { ry: i * 1.047 }); tent(f, -150, 12, CLAN, 1.2, 0.4); tent(f, 160, 8, CLAN, 1.2, -0.4); logPile(f, 130, 84, 46, 0.4); barrel(f, -112, 96); barrel(f, -126, 88);
    },
    house(f) {
        c.longhouse(f, -8, -10, 100, 68, 28, 60, { roof: CLAN.turf, surface: 'turf', team: 0.1, heads: true, shields: false }); door(f, -8, 25, 19, 25, CLAN, { arch: 0.15 });
        campfire(f, -46, 56, 10, true); f.vent(-46, 8, 56, 'fire', 4); c.hides(f, 44, 54, -0.3); logPile(f, 66, 14, 30, Math.PI / 2, 3); c.skull(f, -8, 56, 29, 0.8); beast(f, 14, 60, 'sheep', 0.6); beast(f, 66, 58, 'sheep', 2.6, 0.9); barrel(f, -70, 24);
        yard(f, -84, -4, 84, 74, CLAN, { gap: 46, at: 0.45, kind: 'wattle' });
    },
    barracks(f) {
        f.use(0x8a7350, 'dirt').box(0, -5, 84, 256, 6.6, 72);
        c.longhouse(f, -12, -22, 186, 92, 44, 82); c.watch(f, 94, -62, 42, 112); door(f, -12, 25, 34, 40, CLAN, { arch: 0.15, frame: 6 }); for (const s of [-1, 1]) c.skull(f, -12 + s * 34, 42, 30, 1);
        // Fighting ring
        f.at(58, 0, 88, () => f.ringOf(11, 30, i => { if (i !== 3) f.use(0x7d786e, 'rock', { jitter: 0.14 }).ball(0, 3, 0, 5, { seg: 6, flat: true, lump: 0.12 }); })); dummy(f, 58, 88, CLAN, -0.3); dummy(f, -100, 94, CLAN, 0.3); dummy(f, -66, 102, CLAN); rack(f, -62, 58, CLAN, { kind: 'axe' }); rack(f, -110, 62, CLAN, { ry: 0.5 });
        campfire(f, 0, 92, 12); f.vent(0, 8, 92, 'fire', 5); barrel(f, 28, 52, 9, 20); barrel(f, 46, 48, 9, 20); c.totem(f, -128, 40, 78); yard(f, -134, 60, 134, 116, CLAN, { gap: 70, at: 0.5 });
    },
    archeryRange(f) {
        f.use(0x8f7a54, 'dirt').box(-4, -5, 26, 230, 6.6, 92);
        c.longhouse(f, -78, -46, 88, 82, 32, 68, { turn: true, shields: false }); door(f, -78, -3, 22, 29, CLAN, { arch: 0.15 });
        for (let i = 0; i < 5; i++) f.use(CLAN.timber, 'logs').cyl(-14 + i * 29, -4, 0, 4, 52, { seg: 7 }).cyl(-14 + i * 29, -4, -86, 4, 66, { seg: 7 }); f.use(CLAN.roof, 'thatch', { team: 0.12 }).quad([-24, 48, 13], [114, 48, 13], [114, 76, -96], [-24, 76, -96]).quad([-24, 39, 13], [-24, 67, -96], [114, 67, -96], [114, 39, 13]).quad([-24, 39, 13], [114, 39, 13], [114, 48, 13], [-24, 48, 13]);
        f.use(0x8d6e44, 'thatch').box(44, 0, -86, 122, 40, 3); rack(f, 14, -70, CLAN, { kind: 'bow' }); rack(f, 74, -70, CLAN, { kind: 'bow' });
        for (let i = 0; i < 3; i++) targetButt(f, -78 + i * 48, 66, CLAN, Math.PI); f.at(66, 0, 66, () => { f.use(0x5a3d28, 'fur').ball(0, 24, 0, 13, { sx: 1.4, seg: 9 }).ball(18, 30, 0, 8, { seg: 7 }).use(CLAN.timber, 'planks').box(0, -2, 0, 4, 24, 4).use(0x8a6339, 'planks').beam([-4, 28, -10], [-9, 42, -24], 0.7, 0.7, 4).beam([6, 26, -10], [4, 38, -26], 0.7, 0.7, 4); });  // stuffed bear target
        c.totem(f, 134, 22, 72); hay(f, -134, 84, 14); rail(f, -148, 20, -148, 120, CLAN, 'wattle'); rail(f, 148, 40, 148, 120, CLAN, 'wattle'); rail(f, -148, 120, 148, 120, CLAN, 'wattle');
    },
    stable(f) {
        f.use(0x77603f, 'dirt').box(32, -5, 58, 240, 6.6, 144);
        // Bear dens cut into a turfed mound
        f.use(CLAN.turf, 'turf').ball(0, -14, -70, 64, { sx: 2.16, sy: 1.18, sz: 0.82, seg: 20, rings: 14, half: true, lump: 0.03 }); for (let i = 0; i < 5; i++) { const x = -96 + i * 48; f.use(CLAN.stone, 'rock').box(x - 17, -6, -27, 11, 37, 26).box(x + 17, -6, -27, 11, 37, 26).box(x, 29, -27, 48, 12, 28).use(0x17120e, 'plain').box(x, 0, -24, 24, 30, 18); if (i % 2) f.use(0x53391f, 'logs').beam([x - 13, 13, -11], [x + 13, 13, -11], 3, 3, 6).beam([x - 13, 22, -11], [x + 13, 22, -11], 3, 3, 6); }
        c.longhouse(f, -102, 24, 62, 76, 22, 40, { turn: true, shields: false, smoke: false }); for (const [x, z] of [[-40, -72], [0, -66], [46, -74]]) f.use(0x9b978c, 'rock').ball(x, 54, z, 9, { seg: 6, flat: true, lump: 0.2 });
        beast(f, 18, 36, 'bear', 0.4, 1.35); beast(f, 88, 52, 'bear', 2.8, 1.45); beast(f, 30, 96, 'bear', 3.9, 1.25); f.use(0x7d5a38, 'logs').beam([112, 5, 70], [128, 24, 104], 7, 6, 8); trough(f, 124, 22, CLAN, 40); f.use(0xe6dfcc, 'plain'); for (let i = 0; i < 6; i++) f.beam([-28 + i * 7, 2.2, 38 + i % 3 * 5], [-22 + i * 7, 2.2, 43 + i % 2 * 6], 1, 1, 4);
        c.totem(f, -62, 116, 66); yard(f, -56, -4, 152, 130, CLAN, { gap: 52 });
    },
    craftery(f) {
        f.use(0x7d6848, 'dirt').box(0, -5, 60, 268, 6.6, 108);
        for (let i = 0; i < 6; i++) { const x = -100 + i * 40; f.use(CLAN.timber, 'logs').curve([[x, -6, 32], [x, 44, 18], [x, 112, -28]], 5.6, 4, 7).curve([[x, -6, -88], [x, 44, -74], [x, 112, -28]], 5.6, 4, 7); } f.beam([-112, 113, -28], [112, 113, -28], 5, 5, 7);
        f.use(0x9a7f4c, 'thatch', { team: 0.12 }).quad([-112, 48, 24], [112, 48, 24], [112, 120, -28], [-112, 120, -28], true).quad([112, -2, -94], [-112, -2, -94], [-112, 50, -80], [112, 50, -80], true).quad([112, 50, -80], [-112, 50, -80], [-112, 120, -28], [112, 120, -28], true);
        for (const s of [-1, 1]) { c.dragon(f, s * 112, 114, -28, 1.5, s > 0 ? 0 : Math.PI); } f.guest('figure:engine', -8, 1, 56, { ry: 1.3, s: 0.92 }); f.use(0x1c1917, 'metal').lathe(84, 0, 62, [[13, 0], [19, 10], [17, 24], [13, 25]], { seg: 12 }).use(0x0d0b0a, 'metal').cyl(84, 16, 62, 15, 4, { seg: 12 }); campfire(f, 84, 62, 17); f.vent(84, 30, 62, 'smoke', 5); f.vent(84, 4, 62, 'fire', 4);   // pitch cauldron
        logPile(f, -98, 96, 62, 0.1, 4); logPile(f, 62, 106, 54, -0.1, 2); f.use(0x8d8778, 'rock'); for (let i = 0; i < 9; i++) f.ball(112 + i % 3 * 12 - 6, 6 + (i > 5 ? 9 : 0), 4 - (i / 3 | 0) % 2 * 14, 7.5, { seg: 6, flat: true, lump: 0.14 }); crate(f, -50, 0, -54, 20); wheel(f, 26, 15, -62, 15); c.totem(f, -126, 34, 70);
    },
    blacksmith(f) {
        f.use(0x6f5c44, 'dirt').box(0, -5, 60, 250, 6.6, 92);
        c.longhouse(f, 26, -24, 124, 92, 32, 68, { smoke: false }); f.use(CLAN.stone, 'rock').lathe(-68, 0, -24, [[38, -8], [35, 22], [26, 58], [19, 92], [13, 94], [12, 80]], { seg: 11, sharp: true }); f.vent(-68, 100, -24, 'smoke', 7); f.vent(-68, 92, -24, 'fire', 4); arch(f, -68, 2, 12, 26, 27, CLAN.stone, 0xff6a1c, { glow: 1, point: 0.2, surface: 'rock' });
        for (const [x, z, t] of [[-80, 94, 46], [10, 94, 46], [-80, 46, 57], [10, 46, 57]]) f.use(CLAN.timber, 'logs').cyl(x, -4, z, 4, t, { seg: 8 }).cone(x, t - 4, z, 4, 9, { seg: 8 }); c.hide(f, -86, 16, 43, 98, 54, 43); forge(f, -52, 68, { ...CLAN, stoneSurface: 'rock' }, 0.8); f.vent(-52, 24, 70, 'fire', 5); anvil(f, -8, 78, 0.4); trough(f, 40, 62, CLAN, 32); rack(f, 78, 50, CLAN, { kind: 'axe' }); rack(f, 84, 80, CLAN, { kind: 'axe', ry: -0.4 });
        f.at(114, 0, 50, () => { f.use(CLAN.timber, 'planks').cyl(0, -2, 0, 3, 44, { seg: 6 }).use(0x6d7176, 'metal').box(0, 38, 0, 34, 15, 15); }); door(f, 36, 22, 20, 27, CLAN, { arch: 0.15 }); f.use(0x211f1e, 'dirt').ball(-112, 0, 74, 20, { sy: 0.6, seg: 8, half: true, lump: 0.12 }); barrel(f, 62, 60);
    },
    university(f) {
        f.use(0x74804a, 'turf').box(0, -5, 64, 290, 7, 150);
        // Hall of the rune-singer behind a ring of standing stones
        c.longhouse(f, 0, -56, 226, 76, 36, 76, { roof: CLAN.turf, surface: 'turf', shields: false }); for (const s of [-1, 1]) c.totem(f, s * 122, -10, 92);
        f.use(CLAN.stone, 'rock').cyl(0, -6, 24, 52, 13, { seg: 16 }).use(0x9d978a, 'ashlar').cyl(0, 6, 24, 46, 3, { seg: 16 });
        f.at(0, 6, 24, () => f.ringOf(9, 43, i => { f.use(CLAN.stone, 'rock', { jitter: 0.12 }).box(0, -8, 0, 8, 52 + i % 3 * 9, 17, { taper: 0.72 }); f.use(0x6fe0c8, 'plain', { glow: 1 }); for (let j = 0; j < 3; j++) { f.box(-4.3, 11 + j * 11, 0, 1.2, 7, 1.6).bar([-4.3, 16 + j * 11, 0], [-4.3, 18 + j * 11, 4], 1.3).bar([-4.3, 13 + j * 11, 0], [-4.3, 15 + j * 11, -4], 1.3); } if (i % 3 === 0) f.use(CLAN.stone, 'rock').at(0, 43, 0, () => {}); }));
        f.use(CLAN.stone, 'rock').box(0, 8, 24, 26, 14, 18, { taper: 0.9 }).use(0x6fe0c8, 'plain', { glow: 0.9 }).box(0, 22, 24, 13, 1, 2).box(0, 22, 24, 2, 1, 11); campfire(f, -86, 92, 13); f.vent(-86, 8, 92, 'fire', 5); campfire(f, 86, 92, 13); f.vent(86, 8, 92, 'fire', 5); tree(f, 128, 70, 'round', 1.5, 0x5d7038); tree(f, -130, 66, 'round', 1.4, 0x66783e); c.hides(f, 40, 112, 0.2); door(f, 0, -17, 24, 32, CLAN, { arch: 0.15 }); yard(f, -152, 40, 152, 134, CLAN, { gap: 90, kind: 'wattle' });
    },
    navy(f) {
        // Boathouse shaped like an upturned hull
        f.use(CLAN.stone, 'rubble').box(-45, -8, -26, 132, 16, 110); for (let i = 0; i < 9; i++) { const a = -62 + i * 15.5, b = a + 15.5, g = t => { const u = t / 62, k = Math.sqrt(Math.max(0.1, 1 - u * u * 0.72)); return [k * 54, 46 + k * 50]; }, [wa, ha] = g(a), [wb, hb] = g(b); if (i > 7) continue; for (const s of [-1, 1]) { const q = [[-45 + a, 6, -26 + s * wa], [-45 + b, 6, -26 + s * wb], [-45 + b, hb * 0.66, -26 + s * wb * 0.76], [-45 + a, ha * 0.66, -26 + s * wa * 0.76], [-45 + b, hb, -26], [-45 + a, ha, -26]]; f.use(0x6d4c32, 'planks', { team: 0.1 }).quad(q[0], q[1], q[2], q[3], true).quad(q[3], q[2], q[4], q[5], true); } }
        f.use(0x53391f, 'logs').curve([[-112, 60, -26], [-45, 104, -26], [22, 60, -26]], 6, 6, 7); c.dragon(f, 20, 60, -26, 1.7); c.dragon(f, -110, 60, -26, 1.7, Math.PI); door(f, -45, 28, 34, 38, CLAN, { arch: 0.2 }); jetty(f, 60, 42, 112, 96, CLAN); jetty(f, -45, 66, 128, 46, CLAN, 8);
        boatHull(f, 62, 24, 46, 122, 26, 20, 0x7a5638, { ribs: true, ry: 0.06, prow: 1.6, stern: 1.4 }); c.dragon(f, 120, 60, 42, 0.9); c.totem(f, 112, -24, 92); for (let i = 0; i < 4; i++) f.use(0xb9a06a, 'cloth').at(-90 + i * 14, 32, 84, () => f.box(0, -20, 0, 10, 20, 1)); f.use(CLAN.timber, 'logs').beam([-100, 34, 84], [-36, 34, 84], 1.6, 1.6, 5).cyl(-98, 0, 84, 2, 34, { seg: 5 }).cyl(-38, 0, 84, 2, 34, { seg: 5 }); logPile(f, 116, 92, 40, 1.5, 2); barrel(f, -10, 72, 8, 18, 8);
    },
    defenseTower(f) { f.use(CLAN.stone, 'rock').box(0, -9, 0, 94, 30, 94, { taper: 0.88 }); c.palisade(f, 0, 0, 39, 46); c.watch(f, 0, 0, 58, 130); c.skull(f, 0, 152, 37, 1.5); banner(f, 34, 158, 34, CLAN, { h: 48, w: 18 }); f.vent(-30, 172, 30, 'torch', 2); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(CLAN.stone, 'rock').box(x, -30, 0, w, 48, depth + 3, { taper: 1, taperZ: 0.86 }); const m = Math.round(w / 10.5); for (let i = 0; i < m; i++) { const u = x - w / 2 + (i + 0.5) * w / m, t = 88 + (i * 37 + Math.round(u)) % 13; f.use(CLAN.timber, 'logs', { jitter: 0.16 }).cyl(u, 12, 6, 6, t - 12, { seg: 7, cap: false }).use(0xa07b4e, 'planks').cone(u, t, 6, 6, 15, { seg: 7 }); } f.use(0x53391f, 'logs').box(x, 34, -1, w, 6, 6).box(x, 70, -1, w, 6, 6).use(CLAN.trim, 'planks').box(x, 56, -9, w, 4, 18, { bottom: true }); for (let u = x - w / 2 + 14; u < x + w / 2; u += 34) f.use(0x53391f, 'logs').beam([u, 10, -16], [u, 58, -14], 3, 3, 6); };
        if (!opening) { run(0, length + 1); for (const s of [-1, 1]) f.use(CLAN.timber, 'logs').beam([s * length * 0.28, 4, depth / 2 + 13], [s * length * 0.28, 48, 12], 4, 2.6, 6); c.skull(f, 0, 78, 14, 1.1); return; }
        const pier = (length - opening) / 2; for (const s of [-1, 1]) { const x = s * (opening + pier) / 2; f.use(CLAN.stone, 'rock').box(x, -30, 0, pier, 62, depth + 4, { taper: 0.92 }); for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(CLAN.timber, 'logs').cyl(x + a * pier * 0.3, 20, b * depth * 0.3, 6.4, 112, { seg: 8 }).cone(x + a * pier * 0.3, 132, b * depth * 0.3, 6.4, 15, { seg: 8 }); }
        f.use(0x53391f, 'logs').beam([-length / 2, GATE_CLEARANCE + 6, depth * 0.3], [length / 2, GATE_CLEARANCE + 6, depth * 0.3], 7, 7, 8).beam([-length / 2, GATE_CLEARANCE + 6, -depth * 0.3], [length / 2, GATE_CLEARANCE + 6, -depth * 0.3], 7, 7, 8).use(CLAN.trim, 'planks').box(0, 100, 0, length - 10, 5, depth * 0.8, { bottom: true }); c.skull(f, 0, GATE_CLEARANCE + 12, depth * 0.3 + 9, 2); c.dragon(f, opening / 2, 106, depth * 0.3, 1.2); c.dragon(f, -opening / 2, 106, depth * 0.3, 1.2, Math.PI);
    },
    gate(f, opening) { for (let x = -opening / 2 + 6; x < opening / 2; x += 10.6) f.use(CLAN.timber, 'logs', { jitter: 0.16 }).cyl(x, 0, 0, 5.2, GATE_CLEARANCE - 12, { seg: 7, cap: false }).cone(x, GATE_CLEARANCE - 12, 0, 5.2, 10, { seg: 7 }); f.use(0x53391f, 'logs').box(0, 18, 5, opening - 4, 7, 5).box(0, 58, 5, opening - 4, 7, 5).box(0, 18, -5, opening - 4, 7, 5); f.use(0xffffff, 'planks', { team: 1 }).at(0, 40, 6, () => f.cyl(0, 0, 0, 14, 4, { seg: 14 }), { rx: Math.PI / 2 }); }
};

export const peoples = { kingdom, emirate, 'iron-host': iron, 'night-court': night, 'warlike-clan': clan };

// ------------------------------------------------------------------- exports

const built = new Map();
function build(key, draw, options) {
    if (!built.has(key)) {
        const f = new Form(key.length * 31 + key.charCodeAt(key.length - 1) * 7 + 5);
        draw(f);
        const geometry = f.settle().settle(0.09).finish(options);
        geometry.userData = { vents: f.vents, guests: f.guests, triangles: f.triangles };
        built.set(key, geometry);
    }
    return built.get(key);
}

const typeOf = type => type === 'town-center' ? 'townCenter' : type;
const SIZES = { townCenter: [740, 640], house: [180, 156], barracks: [288, 244], archeryRange: [320, 262], stable: [330, 270], craftery: [284, 234], blacksmith: [268, 230], university: [322, 280], navy: [300, 250], defenseTower: [110, 110] };

export function buildingModel(building, people) {
    const type = typeOf(building.type), [w, h] = SIZES[type] || [building.width, building.height];
    const base = build(`${people}:${type}`, f => (peoples[people][type] || peoples[people].house)(f), { ground: 26 });
    if (Math.abs(building.width - w) < 2 && Math.abs(building.height - h) < 2) return base;
    // Old saves and other maps may use different footprints.
    const key = `${people}:${type}:${building.width}:${building.height}`;
    if (!built.has(key)) {
        const scaled = base.clone().scale(building.width / w, (building.width / w + building.height / h) / 2, building.height / h);
        scaled.userData = { vents: base.userData.vents.map(([x, y, z, ...rest]) => [x * building.width / w, y * building.width / w, z * building.height / h, ...rest]), guests: base.userData.guests.map(g => ({ ...g, x: g.x * building.width / w, y: g.y * building.width / w, z: g.z * building.height / h, s: g.s * Math.min(building.width / w, building.height / h) })) };
        scaled.computeBoundingBox();
        scaled.computeBoundingSphere();
        built.set(key, scaled);
    }
    return built.get(key);
}

export const buildingVents = (building, people) => buildingModel(building, people).userData.vents;
// Plants, animals, engines and statues that belong to a yard but have models of their own
export const buildingGuests = (building, people) => buildingModel(building, people).userData.guests;
export const wallModel = (length, depth, opening, people) => build(`${people}:wall:${Math.round(length)}:${depth}:${opening}`, f => peoples[people].wall(f, length, depth, opening));
export const gateModel = (people, opening) => build(`${people}:gate:${opening}`, f => peoples[people].gate(f, opening));

// The deck top sits at 13. Abutments reach down to the banks.
export function bridgeModel(length, width, people) {
    return build(`${people}:bridge:${length}:${width}`, f => {
        const a = length / 2, b = width / 2, rise = u => 13 * (1 - (2 * u / length) ** 2) * 0;
        if (people === 'warlike-clan' || people === 'night-court') {
            const p = peoples[people].palette;
            for (let u = -a + 5; u < a; u += 10) f.use(p.deck, 'planks', { jitter: 0.14 }).box(u, 7 + rise(u), 0, 9, 6, width, { bottom: true });
            f.use(p.timber, 'logs'); for (const s of [-1, 1]) { f.box(0, 1, s * b * 0.7, length, 7, 8, { bottom: true }); for (let i = 0; i <= Math.round(length / 60); i++) { const u = -a + 6 + i * (length - 12) / Math.round(length / 60); f.cyl(u, -70, s * (b - 4), 5.5, 112, { seg: 7 }); if (people === 'night-court') f.use(p.glow, 'plain', { glow: 1 }).ball(u, 46, s * (b - 4), 4, { seg: 7 }).use(p.timber, 'logs'); else f.cone(u, 42, s * (b - 4), 5.5, 9, { seg: 7 }); } f.box(0, 28, s * (b - 4), length, 4, 4); }
            return;
        }
        const p = people === 'stone' ? KINGDOM : peoples[people].palette, arches = Math.max(1, Math.round(length / 110)), pitch = length / arches, surface = people === 'emirate' ? 'sandstone' : 'masonry';
        f.use(people === 'stone' ? 0xa59c8a : p.stone, 'gravel').box(0, 4, 0, length, 9, width - 10, { bottom: true });
        for (const s of [-1, 1]) {
            for (let i = 0; i < arches; i++) for (const m of [-1, 1]) { f.at(-a + (i + 0.5) * pitch, -46, s * (b - 6), () => { f.use(p.stone, surface); const R = pitch * 0.4, H = 40, o = []; for (let j = 0; j <= 5; j++) { const t = j / 5 * Math.PI / 2; o.push([Math.cos(t) * R, Math.sin(t) * H]); } for (let j = 0; j < 5; j++) f.slab([[pitch / 2, o[j][1]], [pitch / 2, o[j + 1][1]], o[j + 1], o[j]], 0, 11); f.slab([[pitch / 2, H], [pitch / 2, 57], [0, 57], [0, H]], 0, 11); }, { sx: m }); }
            f.use(p.stone, surface).box(0, 13, s * (b - 5), length, 13, 8).use(p.trim, p.trimSurface || 'ashlar').box(0, 26, s * (b - 5), length + 4, 4, 11);
            for (let i = 0; i <= arches; i++) f.use(p.stone, surface).box(-a + i * pitch, -80, s * (b - 5), 16, 116, 17, { taper: 0.9 });
            if (people === 'iron-host') for (let i = 0; i <= arches; i++) r.hung(f, -a + i * pitch, 46, s * (b - 5));
        }
        for (let i = 0; i <= arches; i++) f.use(p.stone, surface).box(-a + i * pitch, -80, 0, pitch * 0.2, 84, width - 10);
    });
}

export function scaffoldModel(w, d, h) {
    return build(`scaffold:${w}:${d}:${h}`, f => {
        const a = w * 0.45, b = d * 0.43, n = Math.max(2, Math.round(w / 62)), m = Math.max(2, Math.round(d / 62)), levels = Math.max(1, Math.round(h / 40));
        for (const [count, length, along, off] of [[n, a, 1, b], [m, b, 0, a]]) for (const s of [-1, 1]) {
            for (let i = 0; i <= count; i++) { const u = -length + 2 * length * i / count, x = along ? u : s * off, z = along ? s * off : u; f.use(0x8f6d42, 'logs', { jitter: 0.14 }).cyl(x, -4, z, 2.4, h + 8, { seg: 5 }); }
            for (let j = 1; j <= levels; j++) { const y = j * h / levels; f.use(0xb08a58, 'planks').box(along ? 0 : s * off, y - 3, along ? s * off : 0, along ? length * 2 : 13, 2.6, along ? 13 : length * 2, { bottom: true }); for (let i = 0; i < count; i++) if ((i + j) % 2) { const u = -length + 2 * length * i / count, v = u + 2 * length / count, y0 = y - h / levels; f.use(0x8f6d42, 'logs').beam(along ? [u, y0, s * off] : [s * off, y0, u], along ? [v, y, s * off] : [s * off, y, v], 1.6, 1.6, 4); } }
        }
        f.at(w * 0.36, 0, d * 0.56, () => { crate(f, 0, 0, 0, 14); for (let i = 0; i < 5; i++) f.use(0xa9a294, 'ashlar').box(-22 - i % 3 * 10, (i / 3 | 0) * 7, 0, 9, 7, 7); }); logPile(f, -w * 0.3, d * 0.55, Math.min(60, w * 0.3), 0, 2);
    });
}

export function rubbleModel(w, d, people) {
    const p = peoples[people].palette, wooden = people === 'warlike-clan', wall = { kingdom: 'masonry', emirate: 'sandstone', 'iron-host': 'masonry', 'night-court': 'ashlar', 'warlike-clan': 'logs' }[people], block = wooden ? p.timber : p.stone;
    return build(`rubble:${people}:${Math.round(w)}:${Math.round(d)}`, f => {
        const size = Math.min(1.5, Math.max(0.6, Math.hypot(w, d) / 300)), any = (a, b) => a + f.random() * (b - a), spot = r => { const a = f.random() * 6.28, t = Math.sqrt(f.random()) * r; return [Math.cos(a) * t * w, Math.sin(a) * t * d]; };
        // Heaps of broken stone and plaster that run into one another and run out into the ground
        const heap = (x, z, rx, rz, h) => { const seed = f.random() * 9, at = (i, j) => { const a = i % 20 / 20 * 6.2832, t = j / 6, rough = 1 + 0.2 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 7 + seed * 3); return [x + Math.cos(a) * rx * t * rough, h * (1 - t * t) ** 1.4 * (1 + 0.22 * Math.sin(a * 5 + j * 2 + seed)) - 3 * t - 0.6, z + Math.sin(a) * rz * t * rough]; }; for (let j = 0; j < 6; j++) for (let i = 0; i < 20; i++) { if (j) f.tri(at(i, j), at(i + 1, j), at(i + 1, j + 1)); f.tri(at(i, j), at(i + 1, j + 1), at(i, j + 1)); } };
        for (let i = 0; i < 9; i++) { const [x, z] = i ? spot(0.36) : [0, 0], r = any(0.16, 0.3) * (i ? 1 : 1.3); f.use(i % 3 ? 0x6a6055 : 0x57493c, 'gravel'); heap(x, z, w * r * 1.15, d * r * 1.25, any(13, 26) * size); }
        // Stumps of wall still stand, torn off at different heights
        for (let i = 0; i < Math.round(3 + w * d / 60000); i++) {
            const a = i * 2.1 + f.random(), x = Math.cos(a) * w * 0.4, z = Math.sin(a) * d * 0.38, parts = Math.round(any(3, 6)), top = any(26, 52) * size;
            f.at(x, 0, z, () => { for (let k = 0; k < parts; k++) { const h = top * Math.max(0.16, 1 - Math.abs(k - parts * 0.35) / parts * any(1, 1.9)); if (wooden) f.use(0x2c211a, 'logs').beam([k * 9, -4, 0], [k * 9 + any(-3, 3), h, any(-3, 3)], 4.2, 3, 7); else f.use(block, wall, { jitter: 0.05 }).box(k * 12 * size, -6, any(-0.6, 0.6), 12.4 * size, h + 6, 12 * size, { taper: any(0.82, 1) }); } }, { ry: Math.abs(x) / w > Math.abs(z) / d ? Math.PI / 2 : 0 });
        }
        // Slabs of the old roof
        for (let i = 0; i < Math.round(4 + w * d / 22000); i++) { const [x, z] = spot(0.38), s = any(18, 34) * size; f.use(i % 4 ? p.roof : p.trim, p.roofSurface, { team: i % 3 ? 0.3 : 0.06, jitter: 0.1 }).at(x, any(8, 17) * size, z, () => f.box(0, -1.5, 0, s, 3, s * any(0.6, 1), { taper: any(0.75, 1) }), { ry: f.random() * 6, rx: any(-0.55, 0.55), rz: any(-0.55, 0.55) }); }
        // Fallen blocks
        for (let i = 0; i < Math.min(54, 12 + w * d / 1600); i++) { const [x, z] = spot(0.52), s = any(3.5, 9.5) * size, lift = Math.max(0, 1 - Math.hypot(x / w, z / d) * 2) * 13 * size; crag(f, x, lift + s * 0.3, z, s, block, { surface: wooden ? 'planks' : 'rock', cuts: 7, rough: 0.03, detail: 1 }); }
        // Burnt beams
        for (let i = 0; i < Math.round(6 + w * d / 14000); i++) { const [x, z] = spot(0.36), a = f.random() * 6.28, l = any(26, 58) * size; f.use(0x1d1714, 'logs').beam([x, any(2, 9), z], [x + Math.cos(a) * l, any(12, 34) * size, z + Math.sin(a) * l], any(2.2, 3.4), any(1.6, 2.6), 7); }
    });
}
