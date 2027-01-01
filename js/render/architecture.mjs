import * as THREE from '../../vendor/three/three.module.min.js';
import { crag } from './nature.mjs';
import { kingdomPalace, emiratePalace, ironPalace, nightPalace, clanPalace } from './palaces.mjs';
import { glazing, sash, rose, lancet, corbels, courses, knotwork, armillary, observatory } from './ornament.mjs';
import { DETAIL, LAYER, layerScale } from './surfaces.mjs';
import { Form } from './shapes.mjs';
import { shell, diamonds, stepped, steeple, ribbed, striped, bow } from './forms.mjs';
import { door, crate, barrel, hay, logPile, rail, yard, paving, banner, wallBanner, spill, pennant, torch, signalLamp, dummy, rack, targetButt, anvil, forge, trough, well, cart, wheel, drying, laundry,
    garden, tree, crane, stall, tent, beast, campfire, boatHull, jetty } from './props.mjs';

export const WALL_HEIGHT = 109;
export const GATE_CLEARANCE = 88;

// Five ways of building. Each people has its own walls, roofs, openings and
// yards; only the footprints match, because those belong to the game rules.
const GLOW = 0xffc46a;

const KINGDOM = { emblem: 'crown', stone: 0xb7ae9c, trim: 0xd2c9b4, plaster: 0xeadfc6, timber: 0x54382a, door: 0x6d4627, roof: 0x5fa79d, roofSurface: 'scales', tile: 0xb0683f, cloth: 0xffffff, fence: 'post', deck: 0x8f6d47 };
const EMIRATE = { emblem: 'sun', stone: 0xd8b888, stoneSurface: 'sandstone', trim: 0xf0dcb4, trimSurface: 'adobe', plaster: 0xe9d0a2, timber: 0x7a5232, door: 0x2c6b46, roof: 0xd9c090, roofSurface: 'adobe', dome: 0x2f8f57, gold: 0xe9b949, cloth: 0xffffff, fence: 'wall', target: 0x3a8a55, trough: 0xd8b888, deck: 0xa8835a };
const IRON = { emblem: 'tiger', sign: 0x3a2320, stone: 0x85837e, trim: 0x9d3b2c, trimSurface: 'planks', plaster: 0x9b968c, timber: 0x7e3024, door: 0x5e2a22, roof: 0x4d5358, roofSurface: 'iron', dark: 0x2e2a29, gold: 0xd9a440, cloth: 0xffffff, fence: 'wall', cap: 0x4d5459, deck: 0x6f5238 };
const NIGHT = { emblem: 'moon', stone: 0x74727c, trim: 0x96939f, plaster: 0x55556a, timber: 0x2c2430, door: 0x3d2240, roof: 0x353746, roofSurface: 'slate', cloth: 0xffffff, fence: 'iron', glow: 0xc79bff, target: 0x7a3fa8, deck: 0x453b45 };
const CLAN = { emblem: 'paw', stone: 0x7f7a70, trim: 0x8a6540, trimSurface: 'planks', plaster: 0xa08058, timber: 0x6a4a30, door: 0x4f3220, roof: 0xa98a50, roofSurface: 'thatch', turf: 0x6c6e44, bone: 0xe8dec4, cloth: 0xffffff, fence: 'stakes', deck: 0x7a5a3a };

// ---------------------------------------------------------------- shared bits

function archOutline(w, h, point = 0.34) {
    const a = w / 2, spring = h * (1 - point);
    return [[-a, 0], [a, 0], [a, spring], [a * 0.82, spring + (h - spring) * 0.45], [a * 0.46, spring + (h - spring) * 0.8], [0, h], [-a * 0.46, spring + (h - spring) * 0.8], [-a * 0.82, spring + (h - spring) * 0.45], [-a, spring]];
}

function arch(f, x, y, z, w, h, frame, pane, { rim = 3, point = 0.34, glow = 0.55, surface = 'limestone', hearth = false, recess = 0 } = {}) {
    f.at(x, y, z, () => {
        if (recess) {
            glazing(f, archOutline(w, h, point), w, h, frame, pane, { rim, surface, glow: 0, glass: 'glaze', depth: recess });
            return;
        }
        if (glow && !hearth) {
            glazing(f, archOutline(w, h, point), w, h, frame, pane, { rim, surface, glow });
            f.use(frame, surface).box(0, -rim - 1.5, 2, w + rim * 2 + 3, 2.4, 6);
            if (w >= 11 && h >= 22) {
                f.use(0x463d36, 'metal').box(0, 0, 2.1, 1.25, h * 0.96, 1.3);
                f.box(0, h * 0.51, 2.1, w, 1.25, 1.4);
            }
            return;
        }
        // Doorways, blind arches and the mouths of furnaces have no glazing.
        f.use(frame, surface).slab(archOutline(w + rim * 2, h + rim, point), 0, 4);
        f.use(pane, hearth ? 'rock' : 'limestone', { glow, detail: hearth ? DETAIL.hearth : 0 }).slab(archOutline(w, h, point), 1, 4);
    });
}

function lattice(f, x, y, z, w, h, frame, pane, glow = 0.3) {
    sash(f, x, y, z + 1, w, h, frame, pane, { glow, paper: true, bars: w > 13 ? 3 : 1, cross: true });
}

function stack(f, x, z, base, h, colour, surface = 'masonry', s = 13, rate = 2.2) {
    f.assembly(() => {
        f.use(colour, surface).box(x, base, z, s, h, s).box(x, base + h, z, s + 5, 4, s + 5);
        f.use(0x231f1d, 'brick').box(x, base + h + 3, z, s - 4, 2, s - 4);
        f.vent(x, base + h + 6, z, 'smoke', rate);
    });
}

// A palace drawn on 1100 by 900, on today's wider plot
const widened = (f, sy, draw) => f.at(0, 0, 0, draw, { sx: 1260 / 1100, sy, sz: 1020 / 900 });

// -------------------------------------------------------------- Valmere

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
                else sash(f, u + pitch / 2, y + h * 0.55, 1.6, pitch * 0.43, h * 0.29, KINGDOM.timber, GLOW);
            }
        });
    },
    // Steep and straight. Stone gables climb in steps, plastered ones carry a painted board, and the
    // glazed roofs of the great houses wear a net of diamonds.
    roof(f, x, y, z, w, d, h, { tile = KINGDOM.roof, surface = 'scales', turn = false, gable = KINGDOM.plaster, wall = gable === KINGDOM.plaster ? 'plaster' : 'masonry', team = 0.3, dormers = 0, net = tile === KINGDOM.roof, size = 24 } = {}) {
        const [W, D] = turn ? [d, w] : [w, d], stone = wall === 'masonry', over = 9, long = stone ? W - 2 * over - 6 : W;
        f.at(x, y, z, () => {
            f.use(tile, surface, { team }).gable(0, 0, 0, long, h, D, { over, thick: 5 });
            if (net) diamonds(f, 0, 0, 0, long, h, D, { over, thick: 5, size });
            if (stone) for (const s of [-1, 1]) f.at(s * (W / 2 - 4.6), 0, 0, () => stepped(f, 0, 0, 0, D, h, { steps: Math.max(4, Math.round(h / 11)), stone: gable, cap: KINGDOM.trim }), { ry: s * Math.PI / 2 });
            else {
                f.use(gable, wall).gableWall(0, 0, 0, W, h, D);
                f.use(KINGDOM.timber, 'planks'); for (const s of [-1, 1]) {
                    const e0 = s * (W / 2 + 8); f.bar([e0, -7, D / 2 + 9], [e0, h + 6, 0], 5, 3).bar([e0, -7, -D / 2 - 9], [e0, h + 6, 0], 5, 3);
                    f.box(s * (W / 2 + 1), 0, 0, 3, h * 0.9, 4).box(s * (W / 2 + 1), h * 0.42, 0, 3, 4, D * 0.54).cone(e0, h + 3, 0, 3, 16, { seg: 5 });
                }
            }
            f.use(net || stone ? 0x3b4a4a : 0x7a4a34, net || stone ? 'metal' : 'tile').box(0, h + 3, 0, long + (stone ? 0 : 14), 4, 5);
            for (let i = 0; i < dormers; i++) {
                const u = (i - (dormers - 1) / 2) * W / dormers, z = D / 2 - 2, sill = h * 0.27, tall = h * 0.27, front = z + 10;
                f.use(KINGDOM.plaster, 'plaster').box(u, h * 0.08, z, 21, h * 0.19 + tall, 20).gableWall(u, sill + tall, z, 21, 16, 20, { turn: true });
                f.use(KINGDOM.timber, 'planks'); for (const s of [-1, 1]) f.box(u + s * 9.6, h * 0.08, front, 2.6, h * 0.19 + tall, 2).bar([u + s * 13, sill + tall - 3, front + 2], [u, sill + tall + 18, front + 2], 2.6);
                sash(f, u, sill, front + 0.1, 11, tall - 1, KINGDOM.timber, GLOW);
                f.use(tile, surface, { team }).gable(u, sill + tall, z - 5, 21, 16, 28, { turn: true, over: 3, thick: 3 });
            }
        }, { ry: turn ? Math.PI / 2 : 0 });
    },
    // A lean-to roof: slates in front, boards beneath, the eave beam and rafter ends showing.
    lean(f, x0, x1, low, front, high, back, team = 0.3) {
        f.use(KINGDOM.roof, 'slate', { team }).quad([x0, low, front], [x1, low, front], [x1, high, back], [x0, high, back]).use(KINGDOM.timber, 'planks').quad([x0, low - 4, front], [x0, high - 4, back], [x1, high - 4, back], [x1, low - 4, front]).quad([x0, low - 4, front], [x1, low - 4, front], [x1, low, front], [x0, low, front]);
        for (const [x, s] of [[x0, -1], [x1, 1]]) f.bar([x, low - 1, front], [x, high - 1, back], 3.4, 5);
        for (let u = x0 + 9; u < x1 - 4; u += 13) f.box(u, low - 6.5, front - 1, 2.6, 3, 6);
    },
    // A square town tower: stone bands, paired lights, a gallery on corbels and a steep
    // hipped roof behind it.
    tower(f, x, z, r, h, { roof = true, flag = true, y = 0 } = {}) {
        const w = r * 1.84, a = w / 2;
        f.at(x, y, z, () => {
            f.use(0x9c9482, 'masonry').box(0, -8, 0, w + 10, 26, w + 10, { taper: 0.95 }).use(KINGDOM.stone, 'masonry').box(0, 10, 0, w, h - 10, w);
            f.use(KINGDOM.stone, 'ashlar'); for (const p of [-1, 1]) for (const q of [-1, 1]) f.box(p * (a - 2), -6, q * (a - 2), r * 0.42, h * 0.62, r * 0.42).box(p * (a - 3), h * 0.5, q * (a - 3), r * 0.3, h * 0.46, r * 0.3);
            f.use(KINGDOM.trim, 'ashlar'); for (const t of [0.34, 0.62]) f.box(0, h * t, 0, w + 5, 4, w + 5);
            f.faces(0, 0, w, w, () => {
                const tall = Math.min(32, h * 0.19), wide = Math.min(9, r * 0.27);
                for (const s of [-1, 1]) arch(f, s * wide * 0.95, h * 0.67, 0.5, wide, tall, KINGDOM.trim, GLOW, { rim: 2, glow: 0.45, point: 0.4 });
                arch(f, 0, h * 0.4, 0.5, wide * 0.8, tall * 0.72, KINGDOM.trim, GLOW, { rim: 2, glow: 0.4, point: 0.4 });
                corbels(f, w + 6, h - 9, KINGDOM.trim, { pitch: 8, out: 6 });
            });
            f.use(KINGDOM.trim, 'ashlar').box(0, h - 4, 0, w + 12, 6, w + 12, { bottom: true }).use(KINGDOM.stone, 'masonry').battlement(0, h + 2, 0, w + 12, w + 12, { size: 7, h: 9, gap: 6, thick: 5 });
            if (!roof) { if (flag) pennant(f, 0, h + 2, 0, KINGDOM, 44, 1.2); return; }
            f.use(KINGDOM.stone, 'masonry').box(0, h, 0, w * 0.86, 16, w * 0.86);
            f.use(KINGDOM.roof, 'scales', { team: 0.4 }).hip(0, h + 15, 0, w * 0.86, r * 1.75, w * 0.86, { over: 6, thick: 4, ridge: 0.28 });
            f.use(0x3b4a4a, 'metal'); for (const s of [-1, 1]) f.cone(s * w * 0.12, h + 17 + r * 1.75, 0, 2, 15, { seg: 6 }).ball(s * w * 0.12, h + 23 + r * 1.75, 0, 2.6, { seg: 6 });
            if (flag) pennant(f, 0, h + 14 + r * 1.75, 0, KINGDOM, 24);
        });
    }
};

const kingdom = {
    palette: KINGDOM,
    townCenter: f => kingdomPalace(f, kit),
    // An eight-sided chapel under an open lantern where the Dawnflame burns.
    shrine(f) {
        f.use(0xc0b394, 'ashlar').box(0, -5, 62, 190, 7.6, 84);
        const eight = { seg: 8, smooth: false, from: Math.PI / 8 }, flat = Math.cos(Math.PI / 8);
        f.use(0x9c9482, 'masonry').cyl(0, -8, -24, 70, 18, eight).use(KINGDOM.stone, 'masonry').cyl(0, 0, -24, 64, 62, eight).use(KINGDOM.trim, 'ashlar').cyl(0, 58, -24, 68, 6, eight);
        f.at(0, 0, -24, () => f.ringOf(8, 64 * flat, i => f.at(0, 0, 0, () => {
            f.use(KINGDOM.stone, 'masonry').box(-24.5, -8, 1, 9, 58, 9, { taperZ: 0.7 });
            if (i !== 2) arch(f, 0, 17, 0.6, 15, 33, KINGDOM.trim, i % 2 ? 0xf0b45c : 0xe8855a, { glow: 0.55, point: 0.45 });
        }, { ry: Math.PI / 2 })));
        f.use(KINGDOM.roof, 'slate', { team: 0.35 }).cyl(0, 64, -24, 72, 34, { ...eight, r2: 30 });
        f.assembly(() => {
            f.use(KINGDOM.trim, 'ashlar').cyl(0, 97, -24, 33, 6, eight);
            f.at(0, 103, -24, () => f.ringOf(8, 26, () => f.use(KINGDOM.trim, 'limestone').lathe(0, 0, 0, [[3.6, 0], [2.6, 4], [2.3, 25], [3.8, 29]], { seg: 8 }), Math.PI / 8));
            f.use(0x54412c, 'bronze').lathe(0, 103, -24, [[8, 0], [4, 3], [4, 8], [13, 14], [14, 17], [0, 15]], { seg: 14 }).vent(0, 121, -24, 'brazier', 15);
            f.use(KINGDOM.trim, 'ashlar').cyl(0, 132, -24, 31, 5, eight).use(0xc79a3f, 'bronze', { team: 0.12 }).cyl(0, 137, -24, 33, 34, { ...eight, r2: 0 });
            f.at(0, 137, -24, () => f.ringOf(8, 0, () => {
                f.use(0xf1c361, 'bronze').beam([33, 0, 0], [0, 34, 0], 1.6, 1, 5);
                f.use(0x986127, 'bronze').ball(33, 0, 0, 2.8, { seg: 6, rings: 4 });
            }, Math.PI / 8));
            f.use(0xe0b04a, 'metal').ball(0, 172, -24, 4.4, { seg: 10 }).at(0, 184, -24, () => { for (let i = 0; i < 8; i++) f.at(0, 0, 0, () => f.box(0, 4.5, 0, 1.7, i % 2 ? 6 : 10, 1.7), { rz: i * Math.PI / 4 }); f.ball(0, 0, 0, 4.6, { sz: 0.5, seg: 12 }); });
        });
        // The porch, and the sunrise in glass above its gable
        k.wall(f, 0, 34, 50, 32, 42); k.roof(f, 0, 42, 34, 50, 32, 34, { turn: true, gable: KINGDOM.stone, team: 0.35 });
        rose(f, 0, 54, 50.6, 8, KINGDOM.trim, 0xffd9a0); door(f, 0, 50.5, 20, 32, KINGDOM, { arch: 0.4 });
        for (const x of [-1, 1]) {
            f.use(KINGDOM.stone, 'masonry').box(x * 46, -4, 78, 15, 20, 15).use(KINGDOM.trim, 'ashlar').box(x * 46, 16, 78, 19, 4, 19).use(0x54412c, 'bronze').cyl(x * 46, 20, 78, 5, 6, { r2: 8, seg: 12 }).vent(x * 46, 28, 78, 'brazier', 6);
            garden(f, x * 82, 54, 30, 44, [0x5d8236, 0xe0b23c, 0xe8d9a0]); tree(f, x * 96, 8, 'cypress', 1);
            banner(f, x * 34, 0, 56, KINGDOM, { h: 60, w: 15 });
        }
        yard(f, -112, -40, 112, 104, KINGDOM, { gap: 74 });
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
        k.roof(f, -26, 84, -18, 132, 92, 48, { team: 0.4, dormers: 2 });
        k.tower(f, 88, -62, 30, 132);
        f.use(KINGDOM.stone, 'masonry').box(84, -6, 4, 44, 66, 62); f.battlement(84, 60, 4, 48, 66, { size: 9, h: 10, gap: 9, thick: 5 });
        door(f, -14, 46, 34, 46, KINGDOM, { arch: 0.4, frame: 6 });
        for (const u of [-80, -52, 24, 52]) arch(f, u, 24, 45.5, 8, 23, KINGDOM.trim, GLOW, { glow: 0.4 });
        f.faces(-14, -16, 184, 122, (_, side) => {
            for (const u of side === 2 ? [-48, -8, 32, 72] : [-36, 0, 36])
                arch(f, u, 23, 0.5, 10, 24, KINGDOM.trim, GLOW, { glow: 0.38, rim: 2.4 });
        }, [2, 3]);
        f.at(106, 0, 4, () => {
            for (const u of [-13, 13]) arch(f, u, 23, 0.5, 9, 21, KINGDOM.trim, GLOW, { glow: 0.38 });
        }, { ry: Math.PI / 2 });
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
        f.use(KINGDOM.plaster, 'plaster').box(54, 0, -88, 114, 76, 4); k.lean(f, -4, 115, 50, 12, 82, -94, 0.35);
        f.at(54, 0, -90, () => {
            f.use(KINGDOM.timber, 'planks');
            for (const y of [5, 37, 73]) f.box(0, y, 0, 114, 5, 5);
            for (const u of [-52, -26, 0, 26, 52]) f.box(u, 0, 0, 5, 76, 5);
            for (const u of [-39, -13, 13, 39]) sash(f, u, 48, 0, 12, 17, KINGDOM.timber, GLOW);
        }, { ry: Math.PI });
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
        f.at(0, 0, -104, () => {
            for (let u = -110; u <= 110; u += 44) sash(f, u, 16, 0.5, 18, 11, KINGDOM.timber, GLOW, { bars: 2, glow: 0.29 });
        }, { ry: Math.PI });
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
        f.use(0x9a7a52, 'cedar').box(0, 27, -78, 200, 47, 5).box(-98, 27, -28, 5, 47, 104).box(98, 27, -28, 5, 47, 104);
        // The open front admits carts. The saw benches get light from high
        // windows set between the posts on the other three sides.
        f.faces(0, -27, 201, 107, (length, side) => {
            const bays = side === 2 ? 4 : 2, pitch = (length - 6) / bays;
            f.use(KINGDOM.timber, 'planks').box(0, 26, 0, length + 4, 5, 7).box(0, 69, 0, length + 4, 5, 7);
            for (let i = 0; i <= bays; i++) {
                const u = (i - bays / 2) * pitch;
                f.use(KINGDOM.timber, 'planks').box(u, 26, 0, 6, 48, 7);
                if (i < bays) sash(f, u + pitch / 2, 39, 0.4, 23, 21, KINGDOM.timber, GLOW, { bars: 2 });
            }
        }, [1, 2, 3]);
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
        f.use(KINGDOM.stone, 'masonry').box(-70, -7, -30, 44, 130, 52, { taper: 0.7 });
        stack(f, -70, -30, 123, 40, KINGDOM.stone, 'masonry', 24, 7.2);
        for (const x of [-76, -32, 10]) f.use(KINGDOM.timber, 'planks').box(x, 0, 84, 6, 43, 6).bar([x, 30, 84], [x, 44, 68], 3.4); f.use(KINGDOM.timber, 'planks').box(-74, 0, 42, 6, 50, 6);
        k.lean(f, -84, 18, 44, 92, 53, 38);
        forge(f, -46, 50, KINGDOM, 0.9); f.vent(-46, 26, 52, 'fire', 4); anvil(f, 0, 62, 0.4); trough(f, 34, 56, KINGDOM, 30); rack(f, 84, 44, KINGDOM); rack(f, 88, 72, KINGDOM, { kind: 'axe', ry: -0.5 });
        door(f, 34, 28.5, 24, 36, KINGDOM); arch(f, 74, 16, 28, 13, 20, KINGDOM.trim, 0xff9a4a, { glow: 0.9 });
        f.faces(22, -26, 140, 108, (_, side) => {
            for (const u of side === 2 ? [-43, 0, 43] : [-23, 23])
                arch(f, u, 20, 0.4, 14, 26, KINGDOM.trim, 0xffad59, { glow: 0.72 });
        }, [1, 2]);
        f.use(0x211f1e, 'dirt').ball(-104, 0, 74, 19, { sy: 0.6, seg: 8, half: true, lump: 0.12 }); barrel(f, 58, 70); crate(f, -104, 0, 34, 18);
    },
    university(f) {
        f.use(0xc0b394, 'ashlar').box(0, -5, 84, 250, 7.6, 96);
        // Cloister college with a chapel nave and a scholar's tower.
        k.wall(f, 0, -44, 238, 104, 66); k.roof(f, 0, 66, -44, 238, 104, 60, { dormers: 5, gable: KINGDOM.stone, team: 0.35 });
        f.faces(0, -44, 238, 104, (length, side) => { const n = side % 2 ? 3 : 8; for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * length / n; if (side || Math.abs(u) > 50) { arch(f, u, 20, 0.5, 13, 34, KINGDOM.trim, 0x9fc4e8, { glow: 0.45 }); } f.use(KINGDOM.stone, 'masonry').box(-length / 2 + i * length / n, 0, 4, 7, 54, 12, { taperZ: 0.4 }); } });
        k.wall(f, 0, 22, 84, 64, 78); k.roof(f, 0, 78, 22, 84, 64, 56, { turn: true, gable: KINGDOM.stone, team: 0.35 });
        arch(f, 0, 40, 55, 30, 29, KINGDOM.trim, 0x88b8ec, { glow: 0.65, rim: 3 });
        rose(f, 0, 96, 54.5, 11, KINGDOM.trim, 0xf3edff);
        door(f, 0, 55, 22, 32, KINGDOM, { arch: 0.4 });
        k.tower(f, -98, -62, 27, 148);
        // The armillary sits in a fixed meridian ring on a stone drum.
        f.use(KINGDOM.stone, 'masonry').cyl(96, 60, -60, 17, 73, { seg: 12 });
        f.assembly(() => {
            f.use(KINGDOM.trim, 'limestone').cyl(96, 132, -60, 19, 4, { seg: 16 });
            armillary(f, 96, 136, -60);
        });
        for (const s of [-1, 1]) { garden(f, s * 86, 88, 56, 42, [0x5d8236, 0x8f7fc0, 0xd9b23c]); tree(f, s * 124, 44, 'cypress', 1.1); }
        f.use(KINGDOM.trim, 'ashlar').lathe(0, 0, 94, [[20, -3], [20, 9], [16, 9], [16, 3]], { seg: 14 }).use(0x4d8a94, 'glaze', { detail: DETAIL.pool }).cyl(0, 2, 94, 16, 4, { seg: 14 }).use(KINGDOM.trim, 'ashlar').cyl(0, 4, 94, 4, 22, { r2: 2.6, seg: 8 }).ball(0, 28, 94, 5, { seg: 8 });
        for (let i = 0; i < 4; i++) f.at(0, 0, 94, () => spill(f, 4, 28, 8, 22), { ry: i * Math.PI / 2 });
        yard(f, -150, 40, 150, 134, KINGDOM, { gap: 70 });
    },
    navy(f) {
        k.wall(f, -45, -26, 126, 106, 44); k.timbered(f, -45, 44, -26, 134, 112, 30); k.roof(f, -45, 74, -26, 134, 112, 54, { team: 0.35, dormers: 2 });
        door(f, -45, 28, 32, 36, KINGDOM, { arch: 0.4 }); stack(f, -92, -48, 84, 54, KINGDOM.stone);
        jetty(f, 60, 42, 112, 96, KINGDOM); jetty(f, -45, 66, 128, 46, KINGDOM, 8);
        boatHull(f, 62, 24, 46, 108, 34, 26, 0x9c7443, { ribs: true, ry: 0.06 }); crane(f, 108, -24, KINGDOM, 2.2, 96);
        barrel(f, -84, 58, 7, 17, 8); barrel(f, -70, 64, 7, 17, 8); crate(f, -14, 8, 62, 17); crate(f, 4, 8, 74, 14, 0x8a6339, 0.5);
        f.at(112, 72, 82, () => f.assembly(() => {
            f.use(KINGDOM.stone, 'masonry').cyl(0, -102, 0, 13, 102, { r2: 10, seg: 12 });
            f.use(KINGDOM.trim, 'limestone').cyl(0, -2, 0, 12, 3, { seg: 12 });
            f.use(0x413b36, 'metal').cyl(0, 1, 0, 10, 2, { seg: 8 }).cyl(0, 18, 0, 11, 2, { seg: 8 });
            f.ringOf(8, 8.6, () => f.cyl(0, 2, 0, 0.8, 17, { seg: 5 }));
            f.use(0xffb04a, 'glass', { glow: 0.89, detail: DETAIL.lantern }).cyl(0, 3, 0, 8, 15, { seg: 8, smooth: false });
            f.vent(0, 11, 5, 'lantern', 47);
            f.use(KINGDOM.roof, 'scales', { team: 0.5 }).lathe(0, 20, 0, [[14, 0], [13, 6], [8, 12], [0, 15]], { seg: 12 });
            f.use(0xc39547, 'metal').ball(0, 37, 0, 2.2, { seg: 6 });
        }));
        pennant(f, -45, 130, -26, KINGDOM, 34, 1.3);
    },
    defenseTower(f) {
        f.use(0x9c9482, 'masonry').box(0, -9, 0, 92, 18, 92);
        k.tower(f, 0, 0, 36, 158);
        torch(f, 30, 0, 44, 30);
        f.vent(30, 36, 44, 'torch', 2);
        f.use(KINGDOM.stone, 'limestone').slab(archOutline(29, 36, 0.4), 37, 15);
        door(f, 0, 44.5, 18, 30, KINGDOM, { arch: 0.4 });
    },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(KINGDOM.stone, 'masonry').box(x, -30, 0, w, 24 + 30, depth - 2).box(x, 24, 0, w, 62, depth - 9); f.use(KINGDOM.trim, 'ashlar').box(x, 84, 0, w, 5, depth); f.use(KINGDOM.stone, 'masonry');
            const n = Math.max(1, Math.round(w / 23)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const q = w / n * 0.31; f.slab([[q, 0], [q, 11], [q * 0.7, 17], [0, 20], [-q * 0.7, 17], [-q, 11], [-q, 0]].map(([a, b]) => [x - w / 2 + (i + 0.5) * w / n + a, 89 + b]), s * (depth / 2 - 4), 7); }
            f.use(0xa09784, 'ashlar').box(x, 86, 0, w, 4, depth - 14); };
        if (!opening) { run(0, length + 1); for (const s of [-1, 1]) f.use(KINGDOM.stone, 'masonry').box(s * length * 0.25, -30, 0, 15, 106, depth + 5, { taperZ: 0.8 }); return; }
        const pier = (length - opening) / 2;
        for (const s of [-1, 1]) { f.use(KINGDOM.stone, 'masonry').box(s * (opening + pier) / 2, -30, 0, pier, 156, depth + 8); f.battlement(s * (opening + pier) / 2, 126, 0, pier + 4, depth + 12, { size: 10, h: 12, gap: 8, thick: 6 }); torch(f, s * (opening / 2 + 7), 50, depth / 2 + 8, 14); }
        f.use(KINGDOM.stone, 'masonry').box(0, GATE_CLEARANCE, 0, opening + 2, 24, depth + 2, { bottom: true }).battlement(0, 112, 0, opening, depth + 4, { size: 11, h: 12, gap: 9, thick: 6 });
        wallBanner(f, 0, 109, depth / 2 + 3, KINGDOM, 26, 37, 6);
    },
    gate(f, opening) { const a = opening / 2; f.use(0x4a4038, 'metal'); for (let x = -a + 6; x < a; x += 12) f.box(x, 0, 0, 3.4, GATE_CLEARANCE - 4, 3.4).cone(x, -1, 0, 2.4, 1, { seg: 4 }); for (let y = 12; y < GATE_CLEARANCE - 6; y += 14) f.box(0, y, 0, opening - 3, 3, 4); }
};

// ---------------------------------------------------------------- Shamsar

const e = {
    jar(f, x, y, z, s = 1) {
        f.at(x, y, z, () => {
            f.use(0xb7673f, 'adobe').lathe(0, 0, 0, [[4, 0], [8, 8], [7, 12], [4, 16], [4, 19]], { seg: 10 });
            f.use(0x4f9e63, 'glaze').lathe(0, 0, 0, [[8.2, 8], [7.6, 11]], { seg: 10, repeats: 2 });
            f.use(0xe4c687, 'glaze').lathe(0, 0, 0, [[4, 18], [5, 19], [5, 20], [3, 20], [3, 17]], { seg: 10 });
            f.use(0x382116, 'adobe').cyl(0, 16, 0, 3.2, 1, { seg: 10 });
        }, { s });
    },
    // Fit a whole number of star tiles between two brass rails.
    inlay(f, x, y, z, w, h) {
        const a = [x - w / 2, y, z], b = [x + w / 2, y, z], c = [x + w / 2, y + h, z], d = [x - w / 2, y + h, z];
        const tile = 1 / layerScale[LAYER.mosaic];
        const u = Math.max(1, Math.round(w / h)) * tile, v = Math.max(1, Math.round(h / w)) * tile;
        f.use(0xc5c3b4, 'mosaic').tri(a, b, c, null, [[0, 0], [u, 0], [u, v]]).tri(a, c, d, null, [[0, 0], [u, v], [0, v]]);
        f.use(EMIRATE.gold, 'metal');
        if (w > h) f.bar(a, b, 1.5).bar(c, d, 1.5);
        else f.bar(a, d, 1.5).bar(b, c, 1.5);
    },
    block(f, x, z, w, d, h, { y = 0, parapet = true, colour = EMIRATE.plaster, windows = 0, frontBeams = true } = {}) {
        f.use(colour, 'adobe').box(x, y - (y ? 0 : 8), z, w, h + (y ? 0 : 8), d);
        if (!y) f.use(EMIRATE.stone, 'sandstone').box(x, -8, z, w + 9, 20, d + 9, { taper: 0.97 });
        f.use(EMIRATE.trim, 'adobe').box(x, y + h - 9, z, w + 4, 4, d + 4);
        if (parapet) {
            f.use(colour, 'adobe').box(x, y + h, z, w + 2, 3, d + 2);
            for (const [length, deep, along] of [[w, d, 1], [d, w, 0]]) { const n = Math.max(3, Math.round(length / 14)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = -length / 2 + (i + 0.5) * length / n, v = s * (deep / 2 - 2.5), px = along ? x + u : x + v, pz = along ? z + v : z + u; f.box(px, y + h + 3, pz, along ? 9 : 5, 5, along ? 5 : 9).box(px, y + h + 8, pz, along ? 4 : 5, 4, along ? 5 : 4); } }
        }
        f.faces(x, z, w, d, (length, side) => {
            const count = windows ? Math.round(length / windows) : 0;
            const tall = Math.min(26, h * 0.34), wide = Math.min(14, tall * 0.55);
            if (h >= 26 && (side !== 0 || frontBeams)) {
                f.use(EMIRATE.timber, 'logs');
                for (let u = -length / 2 + 12; u < length / 2 - 6; u += 22)
                    f.at(u, y + h - 15, 0, () => f.cyl(0, 0, 0, 1.9, 8, { seg: 5 }), { rx: Math.PI / 2 });
            }
            for (let i = 0; i < count; i++) {
                const u = -length / 2 + (i + 0.5) * length / count;
                arch(f, u, y + h * (h > 96 ? 0.49 : 0.29), 0.45, wide, tall, EMIRATE.trim, i % 3 === 1 ? 0xffc777 : 0x9fd6a0,
                    { glow: 0.45, surface: 'sandstone', point: 0.45, rim: 2.5 });
            }
        });
    },
    dome(f, x, y, z, r, { colour = EMIRATE.dome, surface = 'glaze', team = 0.5, drum = 0.45 } = {}) {
        // A round room under a pointed dome cut into ribs.
        const great = r > 50, h = drum * r, seg = great ? 36 : 18;
        f.use(EMIRATE.trim, 'limestone').cyl(x, y, z, r * 0.96, h + r * 0.1, { seg });
        if (h >= 13) f.at(x, y, z, () => {
            const count = great ? 18 : 10;
            f.ringOf(count, r * 0.96, i => f.at(0, 0, 0, () =>
                arch(f, 0, 3.5 + h * 0.1, 0, Math.min(16, r * 0.26), h * 0.62, great ? EMIRATE.dome : EMIRATE.stone,
                    i % 3 ? 0x9fd8a4 : 0xffcd87, { glow: 0.54, surface: great ? 'glaze' : 'sandstone', rim: great ? 3 : 1.25 }), { ry: Math.PI / 2 }));
            if (great) f.use(EMIRATE.trim, 'limestone').ringOf(count, r * 1.02, () =>
                f.lathe(0, 0, 0, [[4.8, 0], [4.8, 6], [3.4, 9], [3.4, h - 9], [5, h - 6], [5, h]], { seg: 8 }), Math.PI / count);
        });
        else if (r > 14 && h >= 6) f.use(0xdcd6c8, 'mosaic').lathe(x, y, z, [[r * 0.98, 2.5], [r * 0.98, h]], { seg, repeats: Math.round(r * 0.34) });
        if (great) f.use(0xdedacc, 'mosaic').lathe(x, y + h, z, [[r * 1.03, -8], [r * 1.03, 4]], { seg, repeats: 24 });
        ribbed(f, x, y + h, z, r, { colour, surface, team, gold: EMIRATE.gold });
    },
    // A wind tower: tall slots at the top catch the breeze and send it down into the rooms.
    minaret(f, x, z, r, h, y = 0) {
        const low = h * 0.6, high = h * 0.25, w = r * 2.3, foot = y ? 0 : 8;
        f.use(EMIRATE.stone, 'sandstone').box(x, y - foot, z, w * 1.16, 18 + foot, w * 1.16, { taper: 0.95 });
        f.use(EMIRATE.plaster, 'adobe').box(x, y + 6, z, w, low - 6, w, { taper: 0.84 });
        f.faces(x, z, w * 0.88, w * 0.88, () => { for (const v of [0.4, 0.62, 0.84]) for (const u of [-0.26, 0, 0.26]) f.use(EMIRATE.timber, 'logs').at(u * w, y + low * v, 0, () => f.cyl(0, 0, 0, 1.4 + r * 0.03, r * 0.42 + 4, { seg: 5 }), { rx: Math.PI / 2 }); });
        f.use(0xdacdb8, 'mosaic').box(x, y + low - 4, z, w * 0.96, 9, w * 0.96).use(EMIRATE.gold, 'metal').box(x, y + low + 5, z, w, 2, w);
        f.use(EMIRATE.plaster, 'adobe').box(x, y + low + 7, z, w * 0.86, high - 7, w * 0.86);
        f.faces(x, z, w * 0.86, w * 0.86, length => {
            for (let i = 0; i < 4; i++) { const u = (i - 1.5) * length / 4; f.use(0x2a2018, 'adobe').box(u, y + low + 12, 0, length * 0.15, high - 22, 1.2); }
            for (let i = 0; i < 5; i++) f.use(i % 4 ? EMIRATE.dome : EMIRATE.trim, i % 4 ? 'glaze' : 'adobe', { team: i % 4 ? 0.4 : 0 }).box((i - 2) * length / 4, y + low + 7, 1, length * 0.075, high - 9, r * 0.16 + 2);
        });
        f.use(EMIRATE.trim, 'adobe').box(x, y + low + high - 3, z, w * 1.06, 6, w * 1.06, { bottom: true });
        f.use(EMIRATE.plaster, 'adobe').battlement(x, y + low + high + 3, z, w * 1.04, w * 1.04, { size: r * 0.34, h: r * 0.34, gap: r * 0.22, thick: 4, taper: 0.6 });
        for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(EMIRATE.trim, 'adobe').cone(x + a * w * 0.5, y + low + high + 3, z + b * w * 0.5, r * 0.2, r * 0.8, { seg: 6 });
    },
    arcade(f, x, z, w, h, n, depth = 26) {
        const pitch = w / n;
        for (let i = 0; i <= n; i++) { const u = x - w / 2 + i * pitch; f.use(EMIRATE.trim, 'sandstone').lathe(u, 0, z, [[4.6, -3], [4.6, 4], [3.1, 6], [2.8, h * 0.5], [4.8, h * 0.56]], { seg: 8 }); }
        for (let i = 0; i < n; i++) { const u = x - w / 2 + (i + 0.5) * pitch, s = pitch / 2; f.use(EMIRATE.plaster, 'adobe'); for (const a of [-1, 1]) { f.at(u, h * 0.54, z, () => { const o = [[s, 0], [s, h * 0.46], [0, h * 0.46], [0, h * 0.36], [s * 0.46, h * 0.26], [s * 0.8, h * 0.1]]; for (let j = 1; j < o.length - 1; j++) f.slab([o[0], o[j], o[j + 1]], 0, 8); }, { sx: a }); } }
        f.use(EMIRATE.plaster, 'adobe').box(x, h, z - depth / 2 + 5, w + 10, 7, depth + 4, { bottom: true });
        const zf = z + 5 + 2, zb = z - depth + 3; f.use(EMIRATE.trim, 'adobe').box(x, h + 7, zf - 2, w + 10, 4, 4).box(x - w / 2 - 3, h + 7, (zf + zb) / 2, 4, 4, depth + 2).box(x + w / 2 + 3, h + 7, (zf + zb) / 2, 4, 4, depth + 2); for (let u = -w / 2 + 6; u < w / 2; u += 14) f.use(EMIRATE.timber, 'logs').at(x + u, h + 2, zf, () => f.cyl(0, 0, 0, 1.6, 6, { seg: 5 }), { rx: Math.PI / 2 });
    },
    awning(f, x, y, z, w, d, drop = 13) {
        const n = Math.round(w / 10), low = y - drop, front = z + d;
        for (let i = 0; i < n; i++) {
            const a = x - w / 2 + i * w / n, b = a + w / n, mid = y - drop * 0.64;
            f.use(i % 2 ? 0xf2e6cc : 0x58a868, i % 2 ? 'cloth' : 'damask', { team: i % 2 ? 0 : 0.54 })
                .quad([a, low, front], [b, low, front], [b, mid, z + d / 2], [a, mid, z + d / 2], true)
                .quad([a, mid, z + d / 2], [b, mid, z + d / 2], [b, y, z], [a, y, z], true);
            f.drape(DETAIL.banner, a, low, b - a, 8, () => {
                f.quad([a, low - 5, front], [b, low - 5, front], [b, low, front], [a, low, front], true);
                f.tri([a, low - 5, front], [(a + b) / 2, low - 8, front], [b, low - 5, front]);
            });
        }
        f.use(EMIRATE.timber, 'planks').box(x, low - 2, front - 2, w + 3, 2, 2);
        for (const s of [-1, 1]) f.cyl(x + s * (w / 2 - 2), 0, front - 2, 1.5, low - 0.8, { seg: 5 });
    },
    portal(f, x, z, w, h, d = 14) {
        const front = z + d / 2;
        striped(f, x, -6, z, w, h + 6, d); f.use(EMIRATE.trim, 'limestone').box(x, h - 11, z, w + 2, 11, d + 1).use(EMIRATE.plaster, 'adobe').battlement(x, h, z, w, d, { size: 7, h: 7, gap: 5, thick: 5, taper: 0.5 });
        e.inlay(f, x, h - 9, front + 0.8, w * 0.9, 7);
        arch(f, x, 0, front + 0.6, w * 0.62, h * 0.8, EMIRATE.dome, 0x2a373a, { recess: 5, point: 0.45, surface: 'glaze' });
        f.at(x, 0, front + 2, () => f.use(EMIRATE.door, 'planks').slab(archOutline(w * 0.44, h * 0.58, 0.45), 0, 3));
    },
    pool(f, x, z, w, d) { f.use(EMIRATE.trim, 'sandstone').box(x, -4, z, w, 10, d).use(0x3a9aa4, 'glaze', { detail: DETAIL.pool }).box(x, 0, z, w - 8, 7, d - 8); }
};

const emirate = {
    palette: EMIRATE,
    townCenter: f => widened(f, 1.1, () => emiratePalace(f, kit)),
    // Seven lamps: six on their pillars down a garden of still water, the seventh over the dome.
    shrine(f) {
        paving(f, 0, 52, 200, 108, 0xdcc39a, 'sandstone', 2.4);
        e.block(f, 0, -36, 122, 82, 46); e.dome(f, 0, 48, -36, 34, { drum: 0.5, team: 0.35 });
        for (const x of [-1, 1]) e.dome(f, x * 47, 48, -36, 10, { drum: 0.3 });
        e.portal(f, 0, 8, 52, 62);
        for (const x of [-1, 1]) arch(f, x * 43, 12, 5.6, 14, 28, EMIRATE.trim, 0xffc878, { glow: 0.55, surface: 'sandstone' });
        const lamp = (x, y, z, s) => f.at(x, y, z, () => f.assembly(() => {
            f.use(EMIRATE.gold, 'metal').lathe(0, 0, 0, [[0, 0], [5, 2], [5.4, 4]], { seg: 8, sharp: true }).lathe(0, 14, 0, [[5.6, 0], [3.4, 4], [1, 8], [0, 12]], { seg: 8, sharp: true });
            f.use(0xffbf53, 'glass', { detail: DETAIL.lantern, glow: 0.9 }).lathe(0, 4, 0, [[5, 0], [5, 10]], { seg: 8, sharp: true, repeats: 2 });
            f.vent(0, 9, 5, 'lantern', 34 * s);
        }), { s });
        for (const x of [-1, 1]) for (let i = 0; i < 3; i++) {
            const z = 30 + i * 30, h = 52 - i * 8;
            f.use(EMIRATE.trim, 'sandstone').box(x * 50, -4, z, 15, 9, 15).lathe(x * 50, 5, z, [[5.4, 0], [3.8, 4], [3.2, h - 6], [6, h]], { seg: 10 }).use(0xdcd6c8, 'mosaic').lathe(x * 50, 5 + h * 0.5, z, [[4.1, 0], [4.1, 6]], { seg: 12, repeats: 3 });
            lamp(x * 50, 5 + h, z, 1);
        }
        lamp(0, 118, -36, 1.35);
        e.pool(f, 0, 66, 40, 66);
        for (const x of [-1, 1]) { tree(f, x * 86, 34, 'cypress', 1.1); tree(f, x * 86, 78, 'cypress', 0.9); garden(f, x * 74, 56, 16, 60, [0x5d8236, 0xc95a6a, 0xe8d9a0]); }
        e.jar(f, -70, 0, 14, 1); e.jar(f, 70, 0, 14, 1);
        yard(f, -112, -20, 112, 106, EMIRATE, { gap: 78 });
        // Carry the tilework of the lamp columns around the reflecting garden.
        for (const s of [-1, 1]) {
            f.use(0xdcd6c8, 'mosaic').box(s * 75, 11, 106, 73, 8, 8.9).box(s * 112, 11, 43, 8.9, 8, 126);
            for (const x of [39, 112]) {
                f.use(EMIRATE.trim, 'sandstone').box(s * x, -4, 106, 11, 30, 11).box(s * x, 26, 106, 13, 3, 13);
                f.use(EMIRATE.dome, 'glaze').lathe(s * x, 29, 106, [[5, 0], [4, 3], [0, 7]], { seg: 8 });
            }
        }
    },
    house(f) {
        e.block(f, -18, -4, 78, 86, 46, { frontBeams: false });
        e.block(f, 34, 8, 44, 62, 34, { frontBeams: false });
        e.block(f, -24, -16, 50, 50, 26, { y: 46 });
        e.dome(f, 34, 34, 2, 17, { colour: 0x7fb487, team: 0.22 });
        // Leave the projecting ends of the roof beams between openings.
        f.faces(-18, -4, 78, 86, length => {
            for (const u of [23, 45]) arch(f, u - length / 2, 16, 0.4, 11, 14, EMIRATE.trim, 0x9fd6a0,
                { surface: 'sandstone', point: 0.45, rim: 2 });
        }, [2, 3]);
        f.faces(34, 8, 44, 62, () => {
            for (const u of [-8, 14]) lattice(f, u, 15, 0, 12, 8, EMIRATE.timber, GLOW);
        }, [1]);
        f.faces(-24, -16, 50, 50, () => lattice(f, -2, 51, 0, 13, 9, EMIRATE.timber, GLOW));
        door(f, -22, 39.5, 18, 31, EMIRATE, { arch: 0.4 }); arch(f, 34, 11, 39.5, 10, 16, EMIRATE.trim, 0x9fd6a0, { glow: 0.45, surface: 'sandstone' }); lattice(f, 4, 22, 39, 13, 16, EMIRATE.timber, GLOW, 0.5);
        e.awning(f, 34, 33, 40, 42, 19, 8);
        // A rug airing on the terrace, clear of the parapet and upper room.
        f.assembly(() => {
            f.use(0x9a302b, 'cloth').box(-29, 49, 21.5, 36, 0.65, 17);
            f.use(0xe4b856, 'cloth').box(-29, 49.65, 21.5, 32, 0.4, 14);
            f.use(0xb5432e, 'damask').box(-29, 50.05, 21.5, 29, 0.4, 11);
        });
        tree(f, -66, 52, 'palm', 0.9); e.pool(f, 10, 58, 30, 20);
        e.jar(f, 59, 0, 56); e.jar(f, 72, 0, 48, 0.8); e.jar(f, 51, 0, 68, 0.7);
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
        f.use(0xb5432e, 'damask', { team: 0.6 }).box(-30, 0, 46, 22, 10, 14).use(0xd9a440, 'cloth').box(-30, 10, 46, 18, 7, 12); hay(f, -112, 86, 13);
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
        e.block(f, 26, -24, 130, 112, 50, { windows: 34 }); f.use(EMIRATE.plaster, 'brick').lathe(-66, 0, -26, [[34, -8], [34, 20], [27, 62], [15, 98], [12, 118], [8, 118], [8, 108]], { seg: 14 }); f.vent(-66, 122, -26, 'smoke', 6); arch(f, -66, 4, 8, 22, 26, EMIRATE.trim, 0xff8a3a, { glow: 1, hearth: true, surface: 'adobe' });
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
        e.awning(f, -92, 42, 42, 34, 34, 8);
        for (let i = 0; i < 5; i++) e.jar(f, -18 + i * 13, i < 2 ? 8 : 12, 66 + i % 2 * 10, 1 - i % 2 * 0.14);
        crate(f, -70, 8, 72, 16);
    },
    defenseTower(f) { f.use(EMIRATE.stone, 'sandstone').box(0, -9, 0, 88, 30, 88, { taper: 0.9 }); f.use(EMIRATE.plaster, 'adobe').box(0, 14, 0, 72, 116, 72, { taper: 0.84 }); e.block(f, 0, 0, 76, 76, 24, { y: 130 }); e.dome(f, 0, 154, 0, 25); f.faces(0, 0, 66, 66, () => { arch(f, 0, 66, 1, 11, 26, EMIRATE.trim, 0x9fd6a0, { glow: 0.45, surface: 'sandstone' }); for (const s of [-1, 1]) f.use(EMIRATE.timber, 'planks').box(s * 22, 122, 6, 5, 10, 10); }); door(f, 0, 39, 20, 32, EMIRATE, { arch: 0.4 }); pennant(f, 26, 154, 26, EMIRATE, 40); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(EMIRATE.stone, 'sandstone').box(x, -30, 0, w, 50, depth).use(EMIRATE.plaster, 'adobe').box(x, 20, 0, w, 70, depth - 5, { taperZ: 0.86 }).use(EMIRATE.dome, 'glaze', { team: 0.6 }).box(x, 72, 0, w, 6, depth - 7).use(EMIRATE.trim, 'adobe').box(x, 88, 0, w, 4, depth - 4);
            const n = Math.max(1, Math.round(w / 17)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = x - w / 2 + (i + 0.5) * w / n; f.use(EMIRATE.plaster, 'adobe').box(u, 92, s * (depth / 2 - 5), 11, 8, 6).use(EMIRATE.dome, 'glaze', { team: 0.5 }).box(u, 100, s * (depth / 2 - 5), 7, 4, 6, { taper: 0.5 }); } };
        if (!opening) { run(0, length + 1); f.use(EMIRATE.plaster, 'brick').cyl(0, -30, 0, depth * 0.56, 138, { r2: depth * 0.46, seg: 14 }); f.use(EMIRATE.trim, 'adobe').cyl(0, 102, 0, depth * 0.52, 6, { seg: 14 }); return; }
        const pier = (length - opening) / 2; f.use(EMIRATE.plaster, 'adobe');
        for (const s of [-1, 1]) { const x = s * (opening + pier) / 2; f.use(EMIRATE.plaster, 'adobe').box(x, -30, 0, pier, 148, depth + 8); e.dome(f, x, 118, 0, Math.min(pier, depth) * 0.46); }
        f.use(EMIRATE.plaster, 'adobe').box(0, GATE_CLEARANCE, 0, opening + 2, 32, depth + 4, { bottom: true }).use(EMIRATE.dome, 'glaze', { team: 0.7 }).box(0, 98, 0, opening + 2, 12, depth + 6); e.block(f, 0, 0, opening, depth, 6, { y: 120 });
    },
    gate(f, opening) { const a = opening / 2; f.use(EMIRATE.door, 'planks', { team: 0.35 }).box(0, 0, 0, opening - 2, GATE_CLEARANCE - 2, 6).use(EMIRATE.gold, 'metal'); for (let x = -a + 9; x < a - 4; x += 13) for (let y = 10; y < GATE_CLEARANCE - 8; y += 15) f.ball(x, y, 3.4, 2, { seg: 6 }).ball(x, y, -3.4, 2, { seg: 6 }); f.box(0, 0, 0, 2, GATE_CLEARANCE - 2, 7); }
};

// ------------------------------------------------------------------ Ferrgard

const r = {
    plinth(f, x, z, w, d, h = 16) { f.use(IRON.stone, 'masonry').box(x, -8, z, w, h + 8, d, { taper: 0.95 }).use(0xa7a49c, 'ashlar').box(x, h - 3, z, w * 0.96, 4, d * 0.96); },
    stairs(f, x, z, w, h) { for (let i = 0; i < 4; i++) f.use(0xa7a49c, 'ashlar').box(x, -4, z - i * 6, w, 4 + h * (i + 1) / 4, 7); for (const s of [-1, 1]) f.use(IRON.stone, 'ashlar').box(x + s * (w / 2 + 3), -4, z - 8, 6, h + 8, 24); },
    // Thick stone bound with iron, slits full of forge light, and a roof of stacked plates.
    pavilion(f, x, y, z, w, d, h, roofH, { over = 22, open = false, team = 0.3, bays = Math.max(3, Math.round(w / 34)), ridge = true, glow = 0.62, royal = false, entry = 1 } = {}) {
        if (!open) f.use(IRON.stone, 'masonry').box(x, y, z, w - 4, h, d - 4);
        f.faces(x, z, w - 4, d - 4, (length, side) => {
            const n = side % 2 ? Math.max(2, Math.round(d / 34)) : bays, pitch = length / n;
            if (open) {
                f.use(IRON.stone, 'ashlar'); for (let i = 0; i <= n; i++) f.box(-length / 2 + i * pitch, y - 2, 0, 11, h * 0.3, 11, { taper: 0.8 });
                f.use(IRON.timber, 'cedar'); for (let i = 0; i <= n; i++) f.box(-length / 2 + i * pitch, y + h * 0.28, 0, 7, h * 0.72, 7);
            } else {
                for (let i = 0; i <= n; i++) f.use(IRON.stone, 'ashlar').box(-length / 2 + i * pitch, y, 0, 9, h, 11, { taperZ: 0.6, taper: 1 }).use(0x3a3d40, 'metal').box(-length / 2 + i * pitch, y + h * 0.55, 2.4, 10, 3, 7);
                for (let i = 0; i < n; i++) {
                    const u = -length / 2 + (i + 0.5) * pitch;
                    if (!side && Math.abs(u) < entry) continue;
                    for (const m of pitch > 27 ? [-1, 1] : [0]) arch(f, u + m * pitch * 0.17, y + h * 0.2, 0.4, Math.min(7, pitch * 0.2), h * 0.5, 0x3a3d40, 0xffa04a, { glow, point: 0.12, rim: 1.8, surface: 'metal' });
                }
            }
            f.use(IRON.timber, 'cedar').box(0, y + h - 8, 0, length + 6, 8, 7);
            if (royal) f.use(IRON.gold, 'metal').box(0, y + h - 5, 3.8, length + 7, 2, 1.4);
        });
        shell(f, x, y + h, z, w, roofH, d, { over, team, ridge, dark: 0x33373b, gold: IRON.gold });
    },
    // A blunt turret with ember slits and a crown of iron blades. `ember` hangs a great coal between four horns.
    turret(f, x, y, z, w, d, h, { team = 0.6, ember = 0, taper = 0.88 } = {}) {
        const W = w * taper, D = d * taper, top = y + h, slits = side => Math.max(1, Math.round((side % 2 ? D : W) / 30));
        f.use(IRON.stone, 'masonry').box(x, y, z, w, h, d, { taper, taperZ: taper });
        f.use(0x33373b, 'metal').box(x, top - 7, z, W + 5, 5, D + 5, { bottom: true });
        f.use(IRON.stone, 'ashlar').box(x, top - 2, z, W + 12, 9, D + 12, { bottom: true });
        f.faces(x, z, W + 1, D + 1, (length, side) => {
            const n = slits(side), pitch = length / n;
            for (let i = 0; i < n; i++) arch(f, -length / 2 + (i + 0.5) * pitch, top - 7 - Math.min(24, h * 0.62), 1.6, 5, Math.min(18, h * 0.5), 0x3a3d40, 0xffa04a, { glow: 0.62, point: 0.12, rim: 1.8, surface: 'metal' });
        });
        f.faces(x, z, W + 6, D + 6, length => {
            const n = Math.max(2, Math.round(length / 22)), pitch = length / n;
            f.use(IRON.roof, 'iron', { team }); for (let i = 0; i < n; i++) f.box(-length / 2 + (i + 0.5) * pitch, top + 7, 0, pitch * 0.66, 15, 6, { taper: 0.6, taperZ: 0.7 });
        });
        if (!ember) return;
        f.use(0x33373b, 'metal'); for (const a of [-1, 1]) for (const b of [-1, 1]) f.curve([[x + a * W * 0.36, top + 4, z + b * D * 0.36], [x + a * W * 0.46, top + 4 + ember * 1.5, z + b * D * 0.46], [x + a * 3, top + 4 + ember * 3, z + b * 3]], 3.4, 1.2, 5);
        f.use(0x33373b, 'metal').lathe(x, top + 5 + ember * 0.7, z, [[ember * 0.3, 0], [ember * 0.75, ember * 0.35], [ember * 0.8, ember * 0.5]], { seg: 9 });
        f.use(0xff8a2c, 'cloth', { glow: 0.95 }).ball(x, top + 5 + ember * 1.25, z, ember * 0.62, { seg: 7, flat: true });
    },
    lantern(f, x, z, s = 1) {
        f.at(x, 0, z, () => {
            f.use(IRON.stone, 'ashlar').box(0, -2, 0, 13, 5, 13).box(0, 3, 0, 9, 14, 9, { taper: 0.72 });
            f.use(0x33373b, 'metal').box(0, 17, 0, 11, 2, 11);
            f.use(0xffa646, 'cloth', { detail: DETAIL.lantern, glow: 0.86 }).box(0, 19, 0, 6.4, 9, 6.4).vent(0, 23, 3, 'lantern', 29 * s);
            f.use(0x33373b, 'metal'); for (const a of [-1, 1]) for (const b of [-1, 1]) f.bar([a * 4.6, 18, b * 4.6], [a * 3.4, 29, b * 3.4], 1.4);
            f.box(0, 28, 0, 11, 5, 11, { taper: 0.35 });
        }, { s });
    },
    // A caged ember on a chain
    hung(f, x, y, z, drop = 11) {
        const lamp = () => {
            f.use(0xff9a38, 'damask', { glow: 0.8, detail: DETAIL.lantern }).lathe(x, y, z, [[2.8, -6], [5, -1], [5, 2], [2.8, 6]], { seg: 6, sharp: true });
            f.use(0x33373b, 'metal').cyl(x, y + 5.4, z, 5, 2.4, { seg: 6, r2: 2 }).cyl(x, y - 7.4, z, 3.4, 2, { seg: 6 });
            f.vent(x, y, z + 4, 'lantern', 36);
        };
        if (drop > 7) {
            const cord = drop - 7;
            f.suspend(x, y + drop, z, drop, cord, () => { lamp(); f.use(0x33373b, 'metal').cyl(x, y + 7, z, 0.8, cord, { seg: 4, cap: false }); });
        } else { lamp(); f.use(0x33373b, 'metal').cyl(x, y - 17, z, 2.3, 11, { seg: 6 }); }
    },
    // Two slabs of rock leaning together under one bar of iron
    archway(f, x, z, w, h) {
        for (const s of [-1, 1]) f.use(IRON.stone, 'rock').box(x + s * (w / 2 + 2), -6, z, 17, h + 8, 19, { taper: 0.66, dx: -s * 5 }).use(0x33373b, 'metal').box(x + s * (w / 2 - 1), h * 0.45, z, 15.4, 4, 17);
        f.use(0x33373b, 'metal').box(x, h - 14, z, w + 12, 9, 10).use(IRON.gold, 'metal').box(x, h - 11, z + 5.4, w, 2.4, 1);
        wallBanner(f, x, h - 14, z + 5.4, IRON, w * 0.4, 18, 4);
    }
};

const iron = {
    palette: IRON,
    townCenter: f => ironPalace(f, kit),
    // Two roofs set against the living rock, reached through a red gate. A great bell answers for the mountain.
    shrine(f) {
        crag(f, -46, 12, -62, 44, 0x77756e, { sy: 1.6, sink: 16, top: 0x68744e, seed: 11 });
        crag(f, 22, 26, -60, 50, 0x807e76, { sy: 2.1, sink: 20, top: 0x68744e, seed: 4 });
        crag(f, 78, 4, -60, 32, 0x77756e, { sy: 1, sink: 10, top: 0x68744e, seed: 23 });
        paving(f, 0, 66, 72, 80, 0x9c998f, 'ashlar', 2);
        r.plinth(f, 0, -16, 128, 84, 18); r.stairs(f, 0, 44, 42, 18);
        r.pavilion(f, 0, 18, -18, 96, 58, 36, 24, { ridge: false, entry: 12 });
        r.turret(f, 0, 62, -18, 46, 34, 40, { ember: 11 });
        f.at(0, 18, 0, () => door(f, 0, 12.6, 20, 28, IRON, { arch: 0 }));
        for (const x of [-1, 1]) { r.hung(f, x * 28, 40, 20); r.lantern(f, x * 34, 66, 1.05); r.lantern(f, x * 34, 100, 1.05); }
        r.archway(f, 0, 92, 54, 62);
        // The bell under its own small roof
        f.at(82, 0, 52, () => {
            f.use(IRON.stone, 'masonry').box(0, -5, 0, 44, 11, 40);
            for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(IRON.timber, 'planks').cyl(a * 16, 6, b * 14, 2.8, 40, { seg: 8 });
            f.use(IRON.timber, 'planks').box(0, 42, 0, 38, 5, 6).box(0, 42, 0, 6, 5, 34);
            f.use(0x5d6b52, 'bronze').lathe(0, 14, 0, [[10.6, 0], [9.8, 2], [8.6, 10], [7.6, 18], [4.4, 23], [0, 24.5]], { seg: 18 }).use(IRON.dark, 'metal').cyl(0, 37, 0, 1.4, 6, { seg: 6 });
            shell(f, 0, 48, 0, 36, 18, 32, { over: 8, team: 0.35, rows: 2 });
        });
        tree(f, -88, 34, 'cypress', 1); tree(f, -80, 88, 'cypress', 0.8); crag(f, -62, 2, 62, 11, 0x85837e, { seed: 9 }); crag(f, -78, 1, 56, 6, 0x85837e, { seed: 13 });
        yard(f, -112, 10, 112, 106, IRON, { gap: 82 });
    },
    house(f) {
        r.plinth(f, -2, -6, 116, 84, 9); r.pavilion(f, -2, 9, -8, 102, 66, 34, 34, { over: 18, lift: 10 }); door(f, -2, 26, 22, 28, IRON, { arch: 0.05, y: 9 }); r.stairs(f, -2, 44, 26, 9); r.hung(f, -24, 34, 34); r.hung(f, 20, 34, 34);
        f.use(IRON.plaster, 'plaster').box(-58, 0, -18, 22, 22, 46); shell(f, -58, 22, -18, 22, 12, 46, { over: 5, team: 0.3, rows: 2 });
        r.lantern(f, 40, 54); tree(f, 62, 44, 'cypress', 0.9); f.use(0x7d786e, 'rock').ball(44, 1, 68, 7, { seg: 6, flat: true }).ball(58, 0, 66, 5, { seg: 6, flat: true }); f.use(0xd9d0ba, 'gravel').box(50, -5, 58, 56, 6.4, 28); garden(f, -56, 52, 46, 30, [0x7a9a3e, 0x5d8236]);
        stack(f, -44, -30, 42, 34, IRON.stone, 'masonry', 9); yard(f, -86, -62, 86, 74, IRON, { gap: 42, at: 0.49 });
    },
    barracks(f) {
        f.use(0x9d9484, 'cobble').box(0, -5, 84, 260, 6.6, 72);
        r.plinth(f, -33, -16, 184, 132, 20); r.pavilion(f, -33, 20, -22, 158, 92, 42, 30, { over: 18, lift: 14, ridge: false }); r.turret(f, -33, 72, -22, 78, 50, 46);
        f.use(IRON.stone, 'masonry').box(102, -8, -58, 58, 84, 64, { taper: 0.82 }); r.pavilion(f, 102, 76, -58, 46, 48, 28, 28, { over: 16, lift: 10, open: true }); f.use(0xb08a4a, 'metal').lathe(102, 80, -58, [[8, 0], [7, 9], [3, 13], [0, 14]], { seg: 10 });        // alarm bell
        r.stairs(f, -33, 64, 44, 20); door(f, -33, 25, 32, 36, IRON, { arch: 0.05, y: 20 });
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (i !== 1) dummy(f, -106 + i * 104, 80 + j * 24, IRON, 0); rack(f, 70, 40, IRON); rack(f, -92, 62, IRON, { kind: 'axe' });
        f.use(0xb5302a, 'cloth', { team: 0.6 }).at(40, 18, 96, () => f.cyl(0, -9, 0, 14, 18, { seg: 14, bottom: true }), { rx: Math.PI / 2 }); f.use(0xe8dcc0, 'leather').at(40, 18, 105.6, () => f.cyl(0, 0, 0, 12.6, 0.6, { seg: 14 }), { rx: Math.PI / 2 }); f.use(IRON.timber, 'planks').bar([28, -2, 96], [30, 18, 96], 3).bar([52, -2, 96], [50, 18, 96], 3); // war drum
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
        f.use(IRON.stone, 'masonry').box(0, -8, -78, 208, 60, 16).box(-96, -8, -28, 18, 50, 114).box(96, -8, -28, 18, 50, 114); r.pavilion(f, 0, 0, -28, 200, 110, 72, 34, { open: true, over: 24, lift: 15, ridge: false, bays: 4 }); r.turret(f, 0, 92, -28, 92, 46, 42);
        // The Walking Keep waiting for its wheels
        f.guest('figure:engine', -8, 1, 58, { ry: Math.PI / 2, s: 0.82 });
        forge(f, 78, -44, IRON, 0.8); f.vent(78, 22, -42, 'fire', 3); logPile(f, -98, 92, 56, 0); crane(f, 102, 64, IRON, 2.8, 88); for (let i = 0; i < 6; i++) f.use(0x8a8d90, 'metal').box(58 + i % 3 * 10, (i / 3 | 0) * 4, 98, 8, 4, 22);
        rail(f, -138, 20, -138, 112, IRON); r.lantern(f, -122, 34, 1.2); stack(f, 78, -60, 60, 74, IRON.stone, 'masonry', 14);
    },
    blacksmith(f) {
        f.use(0x6f675c, 'cobble').box(0, -5, 60, 250, 6.6, 92);
        r.plinth(f, 18, -24, 154, 122, 12); r.pavilion(f, 26, 12, -28, 126, 96, 44, 36, { over: 16, lift: 13 });
        f.use(IRON.stone, 'masonry').box(-72, -8, -26, 50, 140, 56, { taper: 0.56 });
        stack(f, -72, -26, 132, 30, IRON.stone, 'masonry', 20, 8.2);
        arch(f, -72, 6, 3, 24, 28, 0x9a968c, 0xff7a2a, { glow: 1, hearth: true, point: 0.2 });
        r.pavilion(f, -34, 0, 74, 88, 42, 42, 18, { open: true, over: 9, lift: 8, ridge: false, bays: 2 }); forge(f, -52, 70, IRON, 0.8); f.vent(-52, 24, 72, 'fire', 5); anvil(f, -10, 78, 0.3); trough(f, 36, 62, IRON, 32); rack(f, 78, 52, IRON, { kind: 'axe' }); rack(f, 82, 80, IRON);
        f.use(0x4a4e54, 'metal').at(112, 0, 48, () => f.use(0x5c4229, 'planks').box(0, 0, 0, 3, 34, 3).box(0, 26, 0, 22, 3, 3).use(0x6c7278, 'plates', { team: 0.3 }).cyl(0, 10, 0, 9, 20, { r2: 11, seg: 9 }).use(0x6c7278, 'metal').ball(0, 37, 0, 6, { seg: 8 })); door(f, 22, 25, 24, 34, IRON, { arch: 0.05, y: 12 }); f.use(0x211f1e, 'dirt').ball(-110, 0, 74, 20, { sy: 0.6, seg: 8, half: true, lump: 0.12 });
    },
    university(f) {
        f.use(0xa49e90, 'ashlar').box(0, -5, 84, 270, 8, 100);
        r.plinth(f, 0, -32, 280, 138, 16); for (const s of [-1, 1]) r.pavilion(f, s * 106, 16, -40, 58, 86, 36, 30, { over: 13, lift: 11 });
        // A shaft sunk upwards: six leaning sides, a stair of ledges and a star held in an iron claw.
        f.use(IRON.stone, 'masonry').box(0, -8, 4, 96, 34, 100, { taper: 0.92 });
        f.use(IRON.stone, 'masonry').lathe(0, 26, 0, [[45, 0], [39, 44], [38, 46], [32, 92], [31, 94], [25, 140], [31, 150], [31, 156], [0, 156]], { seg: 6, sharp: true, repeats: 4 });
        for (const [y, r] of [[44, 40.5], [92, 33], [138, 26.5]]) f.use(0x33373b, 'metal').cyl(0, 26 + y, 0, r, 5, { seg: 6, smooth: false }).use(IRON.gold, 'metal').cyl(0, 31 + y, 0, r - 0.6, 1.6, { seg: 6, smooth: false });
        for (let i = 0; i < 12; i++) { const y = 52 + i * 9.4, r = 42 - i * 1.65; f.at(0, y, 0, () => { if (i % 2) arch(f, 0, 0, r * 0.866, 6, 17, 0x3a3d40, 0xffa04a, { glow: 0.7, point: 0.12, rim: 1.8, surface: 'metal' }); else f.use(IRON.roof, 'iron', { team: 0.5 }).box(0, 0, r * 0.866 + 2, r * 0.8, 4, 12); }, { ry: Math.PI / 6 + i * Math.PI / 3 }); }
        f.use(0x33373b, 'metal'); for (let i = 0; i < 6; i++) f.at(0, 182, 0, () => f.curve([[26, 0, 0], [34, 16, 0], [28, 36, 0], [13, 48, 0]], 3.4, 1, 6), { ry: i * Math.PI / 3 });
        f.assembly(() => { f.use(IRON.gold, 'metal').cyl(0, 182, 0, 3, 14, { seg: 6 }); f.use(0xffd27a, 'glass', { glow: 0.95, detail: DETAIL.lantern }).ball(0, 208, 0, 11, { seg: 6, flat: true }); f.use(IRON.gold, 'metal'); for (let i = 0; i < 8; i++) f.at(0, 208, 0, () => f.cone(0, 10, 0, 3, i % 2 ? 8 : 14, { seg: 4 }), { rz: i * Math.PI / 4 }); });
        door(f, 0, 38, 20, 28, IRON, { arch: 0.05, y: 26 }); r.stairs(f, 0, 72, 32, 26); r.lantern(f, -48, 92, 1.3); r.lantern(f, 48, 92, 1.3); tree(f, -104, 78, 'cypress', 1.2); tree(f, 112, 84, 'cypress', 1.1);
        f.use(0xe0d8c4, 'gravel').box(-92, -5, 108, 74, 8.6, 38); f.use(0x7d786e, 'rock').ball(-104, 4, 106, 9, { seg: 6, flat: true }).ball(-80, 3, 112, 6, { seg: 6, flat: true }); f.use(0x3a9aa4, 'glaze', { detail: DETAIL.pool }).cyl(96, -2, 112, 24, 6, { seg: 14 }); yard(f, -154, -94, 154, 134, IRON, { gap: 76 });
    },
    navy(f) {
        r.plinth(f, -45, -26, 134, 116, 14); r.pavilion(f, -45, 14, -28, 112, 88, 38, 24, { over: 20, lift: 13, ridge: false }); r.turret(f, -45, 66, -28, 52, 44, 46, { ember: 12 }); door(f, -45, 17, 26, 34, IRON, { arch: 0.05, y: 14 });
        jetty(f, 60, 42, 112, 96, IRON); jetty(f, -45, 66, 128, 46, IRON, 8); boatHull(f, 62, 24, 46, 106, 40, 28, 0x7a5638, { ribs: true, ry: 0.06, prow: 0.6, stern: 0.8 }); crane(f, 108, -24, IRON, 2.2, 92); for (let i = 0; i < 3; i++) r.hung(f, -86 + i * 40, 46, 34); crate(f, -78, 8, 64, 17); barrel(f, -58, 72, 7, 17, 8); r.archway(f, -14, 88, 46, 62); for (let i = 0; i < 4; i++) f.use(0xb5302a, 'cloth', { team: 0.8 }).box(104, 24, 74 - i * 8, 30, 2, 6);
    },
    defenseTower(f) { f.use(IRON.stone, 'masonry').box(0, -9, 0, 96, 88, 96, { taper: 0.76 }); r.turret(f, 0, 78, 0, 72, 72, 62, { ember: 17, taper: 0.94 }); door(f, 0, 46, 20, 32, IRON, { arch: 0.05 }); },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(IRON.stone, 'masonry').box(x, -30, 0, w, 98, depth + 5, { taper: 1, taperZ: 0.7 }).use(IRON.plaster, 'plaster').box(x, 68, 0, w, 25, depth * 0.52).use(IRON.timber, 'planks').box(x, 90, 0, w, 4, depth * 0.62); const n = Math.max(1, Math.round(w / 32)); for (let i = 0; i < n; i++) { const u = x - w / 2 + (i + 0.5) * w / n; for (const s of [-1, 1]) f.use(IRON.dark, 'plain').box(u, 76, s * depth * 0.26, 4, 9, 1.4).use(IRON.timber, 'planks').box(u + w / n / 2 - 2, 68, s * depth * 0.265, 4, 24, 2); } { const m = Math.max(1, Math.round(w / 34)); for (let i = 0; i < m; i++) for (const q of [-1, 1]) f.use(IRON.roof, 'iron', { team: 0.55 }).box(x - w / 2 + (i + 0.5) * w / m, 88, q * depth * 0.3, w / m * 0.72, 22, 6, { taper: 0.72, taperZ: 0.8 }); } };
        if (!opening) { run(0, length + 1); return; }
        const pier = (length - opening) / 2; for (const s of [-1, 1]) f.use(IRON.stone, 'masonry').box(s * (opening + pier) / 2, -30, 0, pier, 118, depth + 9, { taperZ: 0.86, taper: 1 });
        f.use(IRON.timber, 'planks').box(0, GATE_CLEARANCE, 0, length - 4, 8, depth + 2, { bottom: true });
        r.pavilion(f, 0, 96, 0, length - 22, depth - 4, 24, 26, { over: 17, lift: 13, team: 0.5, bays: 5 });
        for (const s of [-1, 1]) {
            const x = s * (opening / 2 + 4);
            f.use(IRON.timber, 'cedar').box(x, 90, depth / 2 + 4, 3.2, 3, 10);
            r.hung(f, x, 80, depth / 2 + 7);
        }
    },
    gate(f, opening) { f.use(IRON.door, 'planks', { team: 0.25 }).box(0, 0, 0, opening - 2, GATE_CLEARANCE - 2, 7).use(0x3a3836, 'metal').box(0, 12, 0, opening - 2, 5, 8.4).box(0, 60, 0, opening - 2, 5, 8.4).box(0, 0, 0, 2, GATE_CLEARANCE - 2, 8); f.use(IRON.gold, 'metal'); for (const a of [-1, 1]) for (const s of [-1, 1]) f.ball(a * 12, 38, s * 4, 4.4, { seg: 8 }); for (let x = -opening / 2 + 10; x < opening / 2; x += 14) for (const y of [26, 48, 74]) f.ball(x, y, 4, 1.7, { seg: 5 }).ball(x, y, -4, 1.7, { seg: 5 }); }
};

// ---------------------------------------------------------------- Noctharn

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
                    if (i < bays) lancet(f, u + W / bays / 2, h * 0.26, D / 2, Math.min(13, W / bays * 0.42), h * 0.56, NIGHT.trim, i % 3 === 1 ? NIGHT.glow : GLOW, { hood: h > 90 });
                }
            }, { ry: s * Math.PI });
            f.use(NIGHT.roof, 'slate', { team }).gable(0, h, 0, W, roofH, D, { over: 6, thick: 4 }); f.use(0x23242b, 'metal').box(0, h + roofH + 3, 0, W + 10, 3, 3); for (let u = -W / 2; u <= W / 2; u += 13) f.cone(u, h + roofH + 6, 0, 1.4, 7, { seg: 4 });
            if (front) for (const s of [-1, 1]) f.at(s * W / 2, 0, 0, () =>
                rose(f, 0, h + roofH * 0.34, 0.4, D * 0.12, NIGHT.trim, 0xe7d9ff, { glass: 'moon' }), { ry: s * Math.PI / 2 });
        }, { ry: turn ? Math.PI / 2 : 0 });
    },
    spire(f, x, z, w, h, roofH, { team = 0.4, y = 0, flag = false, entryHeight = 0 } = {}) {
        f.use(NIGHT.stone, 'ashlar').box(x, y - 8, z, w, h + 8, w);
        f.faces(x, z, w, w, (_, side) => {
            f.use(NIGHT.stone, 'ashlar').box(-w / 2, y - 8, 1, 7, h * 0.88 + 8, 7).box(w / 2, y - 8, 1, 7, h * 0.88 + 8, 7);
            const clear = side === 0 && entryHeight ? entryHeight + 6 : 0;
            const upper = Math.max(clear, h * 0.56), lower = Math.max(clear, h * 0.18);
            lancet(f, 0, y + upper, 0, w * 0.28, h * 0.88 - upper, NIGHT.trim, GLOW);
            if (h * 0.4 - lower >= 9)
                lancet(f, 0, y + lower, 0, w * 0.2, h * 0.4 - lower, NIGHT.trim, NIGHT.glow, { hood: false });
            if (clear < h * 0.48) f.use(NIGHT.trim, 'ashlar').box(0, y + h * 0.48, 0, w + 4, 3, 5);
        });
        f.use(NIGHT.trim, 'ashlar').box(x, y + h, z, w + 7, 5, w + 7); for (const a of [-1, 1]) for (const b of [-1, 1]) n.pinnacle(f, x + a * w / 2, y + h + 4, z + b * w / 2, w / 52 + 0.28);
        f.use(0x413953, 'scales', { team }).lathe(x, y + h + 5, z,
            [[w * 0.56, 0], [w * 0.4, roofH * 0.24], [w * 0.2, roofH * 0.6], [0, roofH]], { seg: 8, sharp: true, repeats: Math.max(1, Math.round(w * 0.044)) });
        f.use(0xb9a8d8, 'metal').cyl(x, y + h + roofH, z, 1, 16, { seg: 5 }).box(x, y + h + roofH + 9, z, 8, 1.6, 1.6);
        if (flag) pennant(f, x, y + h + roofH + 8, z, NIGHT, 22);
    },
    lamp(f, x, z, h = 40) {
        f.use(0x23242b, 'metal').cyl(x, -2, z, 3.6, 5, { seg: 6 }).cyl(x, 0, z, 1.3, h, { seg: 5 })
            .curve([[x, h, z], [x + 4, h + 6, z], [x + 9, h + 3, z]], 1.1, 1, 5);
        f.assembly(() => {
            f.use(NIGHT.glow, 'glass', { glow: 0.93, detail: DETAIL.lantern }).cyl(x + 9, h - 8, z, 3, 8, { r2: 3.6, seg: 6, bottom: true });
            f.use(0x23242b, 'metal').cone(x + 9, h, z, 4.6, 5, { seg: 6 }).cyl(x + 9, h - 10, z, 2, 2, { r2: 3.5, seg: 6 });
            f.vent(x + 9, h - 4, z + 2.8, 'violet', 34);
        });
    },
    statue(f, x, z, s = 1) { f.use(NIGHT.trim, 'ashlar').box(x, -3, z, 22 * s, 7, 22 * s).box(x, 4, z, 18 * s, 13 * s, 18 * s, { taper: 0.92 }).box(x, 4 + 13 * s, z, 21 * s, 3 * s, 21 * s); f.guest('statue:elite', x, 4 + 16 * s, z, { s: s * 0.92 }); },
    grave(f, x, z, t = 0) { f.use(NIGHT.trim, 'ashlar', { jitter: 0.14 }).at(x, 0, z, () => f.slab(archOutline(10, 18, 0.3), 0, 3.4), { rz: t, ry: t * 2 }); }
};

const night = {
    palette: NIGHT,
    townCenter: f => widened(f, 1.04, () => nightPalace(f, kit)),
    // A narrow chapel behind a ring of stone, the full moon that the dead look through.
    shrine(f) {
        f.use(0x64626f, 'ashlar').box(0, -5, 62, 176, 8, 84);
        n.nave(f, 0, -34, 66, 104, 62, 64, { turn: true, bays: 3, team: 0.3, front: false });
        rose(f, 0, 74, 18.6, 14, NIGHT.trim, 0xe7d9ff, { glass: 'moon' });
        door(f, 0, 18.5, 22, 36, NIGHT, { arch: 0.5 });
        n.spire(f, -54, -52, 30, 82, 66, { flag: true });
        // The moon gate, veiled
        const cy = 40, R = 34, points = Array.from({ length: 33 }, (_, i) => { const a = -Math.PI / 2 + 0.55 + i / 32 * (Math.PI * 2 - 1.1); return [Math.cos(a) * R, cy + Math.sin(a) * R, 70]; });
        f.use(NIGHT.trim, 'limestone').curve(points, 5.4, 5.4, 8).use(0xb9a8d8, 'metal').curve(points.map(([x, y, z]) => [x * 0.88, cy + (y - cy) * 0.88, z]), 1.1, 1.1, 6);
        for (const x of [-1, 1]) f.use(NIGHT.stone, 'ashlar').box(x * 22, -6, 70, 17, 19, 19).use(NIGHT.trim, 'ashlar').box(x * 22, 12, 70, 20, 4, 22);
        // Pin the heads to the inner arc. Gather each pleated veil to the side
        // at the waist of the gate and let its silver hem hang loose.
        for (const s of [-1, 1]) {
            const veil = (i, j) => {
                const u = i / 10, t = j / 12, x = 3 + u * 17;
                const top = cy + Math.sqrt((R - 4.5) ** 2 - x * x);
                const gather = Math.sin(Math.PI * t);
                return [s * (x + (12 - 5 * u) * t + (8 - 7 * u) * gather),
                    top + (18 + 5 * u - top) * t, 70 + 3 * t + Math.sin(u * Math.PI * 5 + t) * (1.1 + t)];
            };
            f.drape(DETAIL.banner, s > 0 ? 3 : -27, cy + R - 5, 24, 51, () => {
                for (let j = 0; j < 12; j++) for (let i = 0; i < 10; i++) {
                    if (i === 0 || j === 10) f.use(0xece3ff, 'cloth');
                    else if (i === 9 || j === 11 || j === 7) f.use(0x684684, 'damask');
                    else f.use(0xcfc6e2, 'damask', { team: 0.22 });
                    f.quad(veil(i, j), veil(i + 1, j), veil(i + 1, j + 1), veil(i, j + 1), true);
                }
            });
        }
        f.at(0, cy + R + 4, 70, () => f.use(0xe6def5, 'metal').curve(Array.from({ length: 13 }, (_, i) => { const a = -2.4 + i / 12 * 4.8 - Math.PI / 2; return [Math.cos(a) * 7, 8 + Math.sin(a) * 7, 0]; }), 1.8, 0.4, 6));
        for (const [x, z, t] of [[-88, 18, 0.08], [-70, 30, -0.1], [-92, 48, -0.05], [-72, 64, 0.12], [-90, 82, 0.04]]) n.grave(f, x, z, t);
        n.statue(f, 74, 38, 1); n.lamp(f, 54, 86, 42); n.lamp(f, -62, 90, 42); tree(f, 92, 80, 'dead', 0.9);
        yard(f, -112, 0, 112, 106, NIGHT, { gap: 80 });
    },
    house(f) {
        n.nave(f, -14, -8, 62, 84, 52, 60, { turn: true, bays: 2, front: true }); n.spire(f, 36, 2, 36, 70, 58); f.use(NIGHT.stone, 'ashlar').box(22, -6, -24, 44, 50, 44); f.use(NIGHT.roof, 'slate', { team: 0.25 }).hip(22, 44, -24, 44, 36, 44, { over: 5 });
        door(f, -14, 35, 18, 34, NIGHT, { arch: 0.5 }); n.lamp(f, -52, 50, 34); tree(f, 64, 52, 'dead', 0.8); for (const [x, z, t] of [[26, 60, 0.1], [42, 64, -0.1], [34, 48, 0.05]]) n.grave(f, x, z, t); stack(f, 24, -44, 44, 58, NIGHT.stone, 'ashlar', 10); garden(f, -60, 20, 24, 44, [0x5a3a6a, 0x3f5233]); yard(f, -84, -8, 84, 74, NIGHT, { gap: 40, at: 0.42 });
    },
    barracks(f) {
        f.use(0x73717c, 'flagstone').box(0, -5, 84, 256, 6.6, 72);
        n.nave(f, -18, -20, 176, 88, 68, 62, { fly: true, bays: 5, team: 0.35 }); n.spire(f, 86, -62, 46, 128, 88, { flag: true }); n.spire(f, -14, 30, 46, 78, 60, { entryHeight: 51 }); door(f, -14, 54, 26, 46, NIGHT, { arch: 0.5, frame: 5 });
        // Mount the ivory masks on the two outer buttresses, clear of the glass.
        for (const u of [-70.8, 34.8]) f.at(u, 45, 54, () => {
            f.use(0x39303e, 'iron').box(0, -6, -4, 6, 13, 9);
            const rim = [[0, -14], [7, -8], [11, 3], [9, 10], [0, 13], [-9, 10], [-11, 3], [-7, -8]];
            f.use(0x885631, 'bronze').slab(rim, 0, 3.6);
            f.use(0xe3d6c3, 'ivory').slab(rim.map(([x, y]) => [x * 0.87, y * 0.9]), 2, 2);
            for (const s of [-1, 1]) f.at(0, 0, 0, () => {
                f.use(0x211829, 'iron').slab([[1, 1], [4, -0.5], [7, 1], [8, 4], [3, 3]], 3.15, 0.7);
                f.use(0xd0a76c, 'metal').bar([0, 3, 3.8], [9, 6, 3.8], 1.5).bar([6, -2, 3.4], [3, -8, 3.4], 1);
                f.use(0xf0e3c9, 'ivory').tri([0, -4, 6], [2, -3, 3], [0, 4, 3]);
            }, { sx: s });
            f.use(0xcccaff, 'glaze', { team: 0.85 }).slab([[0, 5], [3, 9], [0, 14], [-3, 9]], 3.2, 2.4);
        });
        dummy(f, -96, 92, NIGHT, 0.3); dummy(f, 92, 90, NIGHT, -0.4); dummy(f, 62, 102, NIGHT); rack(f, -60, 72, NIGHT, { ry: 0.2 }); rack(f, 44, 70, NIGHT, { kind: 'axe' }); n.lamp(f, -118, 60, 44); n.lamp(f, 106, 62, 44); yard(f, -134, 42, 134, 116, NIGHT, { gap: 72, at: 0.45 });
    },
    archeryRange(f) {
        f.use(0x7a7880, 'flagstone').box(-4, -5, 22, 220, 6.6, 92);
        n.nave(f, -84, -46, 66, 92, 60, 64, { turn: true, bays: 3, team: 0.35 }); door(f, -84, 2, 20, 36, NIGHT, { arch: 0.5 });
        f.use(NIGHT.stone, 'ashlar').box(42, -8, -88, 132, 91, 10);
        f.at(42, 0, -93, () => {
            f.use(NIGHT.trim, 'limestone').box(0, 74, 0, 132, 5, 6);
            for (const u of [-48, -16, 16, 48]) lancet(f, u, 22, 0, 12, 39, NIGHT.trim, NIGHT.glow);
        }, { ry: Math.PI });
        for (let i = 0; i < 5; i++) { const x = -22 + i * 32; f.use(NIGHT.trim, 'ashlar').box(x, -4, 14, 7, 54, 9); n.pinnacle(f, x, 50, 15, 0.72); if (i < 4) { for (const a of [-1, 1]) f.use(NIGHT.stone, 'ashlar').at(x + 16, 28, 12, () => f.slab([[13, 0], [13, 22], [0, 22], [3, 17], [9, 9]], 0, 5), { sx: a }); } }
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
        f.faces(0, -30, 208, 114, (_, side) => {
            f.use(NIGHT.trim, 'limestone');
            if (side === 2) f.box(0, 60, -4, 213, 5, 12);
            else f.box(0, 62, -3, 114, 8, 11);
            for (const u of side === 2 ? [-75, -25, 25, 75] : [-25, 25])
                lancet(f, u, 17, 0.3, 14, 34, NIGHT.trim, u < 0 ? 0xffae5c : NIGHT.glow);
            if (side !== 2) rose(f, 0, 96, -1.6, 12, NIGHT.trim, 0xe7d9ff, { glass: 'moon' });
        }, [1, 2, 3]);
        // A bell hung for tuning. The turned lip and raised facets catch
        // the light where the rest of the casting has gone green.
        f.at(-6, 0, 62, () => {
            f.use(NIGHT.timber, 'cedar').box(0, 70, 0, 72, 8, 9);
            for (const s of [-1, 1]) {
                f.use(NIGHT.timber, 'cedar').bar([s * 40, -2, 15], [s * 28, 72, 0], 6).bar([s * 40, -2, -15], [s * 28, 72, 0], 6);
                f.use(0x504554, 'iron').box(s * 28, 69, 0, 5, 10, 11);
            }
            f.use(0x443b3c, 'iron').box(0, 63, 0, 9, 16, 11).cyl(0, 16, 0, 1.8, 48, { seg: 6 }).ball(0, 16, 0, 4, { seg: 7 });
            f.use(0x9f845c, 'bronze').lathe(0, 24, 0, [[14, 17], [22, 0], [25, 0], [25, 3], [21, 7], [17.6, 13],
                [15.2, 21], [14.5, 30], [13, 35], [9, 39], [4, 41]], { seg: 20, repeats: 4 });
            f.use(0xe0b363, 'metal').cyl(0, 25, 0, 25.6, 2, { seg: 20, cap: false })
                .cyl(0, 33, 0, 20.7, 2.2, { r2: 19.6, seg: 20, cap: false }).cyl(0, 53, 0, 15.6, 2.4, { seg: 20, cap: false });
            f.ringOf(10, 15.7, () => f.at(0, 45, 0, () =>
                f.slab([[0, -6], [3, 0], [0, 5], [-3, 0]], 0, 1.8), { ry: Math.PI / 2, rx: -0.2 }));
        });
        forge(f, 72, -44, NIGHT, 0.85); f.vent(72, 22, -42, 'fire', 3); crane(f, 102, 64, NIGHT, 2.8, 92); logPile(f, -98, 98, 52, 0, 2, 0x4a3a38); barrel(f, 60, 98); barrel(f, 76, 102); for (let i = 0; i < 4; i++) f.use(0x584642, 'iron').ball(-104 + i * 13, 6, 66, 6, { seg: 8 }); n.lamp(f, -122, 40, 46); stack(f, -70, -68, 100, 66, NIGHT.stone, 'ashlar', 14);
    },
    blacksmith(f) {
        f.use(0x6c6870, 'flagstone').box(0, -5, 60, 246, 6.6, 92);
        n.nave(f, 28, -28, 122, 88, 66, 58, { bays: 3, team: 0.3 }); f.use(NIGHT.stone, 'ashlar').box(-68, -8, -28, 48, 150, 50, { taper: 0.62 }); for (const a of [-1, 1]) n.pinnacle(f, -68 + a * 15, 142, -28, 0.9); f.vent(-68, 156, -28, 'smoke', 6); arch(f, -68, 6, -2, 24, 40, NIGHT.trim, 0xff6a3a, { glow: 1, hearth: true, point: 0.45 });
        f.use(NIGHT.timber, 'planks'); for (const x of [-78, -34, 10]) f.box(x, 0, 86, 6, 42, 6).bar([x, 28, 86], [x, 43, 70], 3.4); for (const x of [-78, 10]) f.box(x, 0, 48, 6, 50, 6); f.use(NIGHT.roof, 'slate', { team: 0.3 }).quad([-88, 44, 94], [20, 44, 94], [20, 57, 40], [-88, 57, 40]).quad([-88, 40, 94], [-88, 53, 40], [20, 53, 40], [20, 40, 94]).use(NIGHT.timber, 'planks').quad([-88, 39, 94.2], [20, 39, 94.2], [20, 44, 94.2], [-88, 44, 94.2]); for (const x of [-88, 20]) f.bar([x, 42, 94], [x, 55, 40], 3.4, 5.4);
        forge(f, -50, 64, NIGHT, 0.82); f.vent(-50, 26, 66, 'fire', 4); anvil(f, -8, 72, 0.4); trough(f, 42, 62, NIGHT, 30); rack(f, 84, 48, NIGHT); rack(f, 86, 76, NIGHT, { kind: 'axe' }); n.lamp(f, 114, 44, 42); door(f, 28, 18, 20, 38, NIGHT, { arch: 0.5 }); f.use(0x211f1e, 'dirt').ball(-108, 0, 72, 18, { sy: 0.6, seg: 8, half: true, lump: 0.12 });
    },
    university(f) {
        f.use(0x64626f, 'ashlar').box(0, -5, 84, 274, 8, 100);
        n.nave(f, 0, -50, 244, 86, 66, 64, { fly: true, bays: 7, team: 0.25 });
        // Put a flat face of the octagon behind each opening.
        const drum = { seg: 8, smooth: false, from: Math.PI / 8 };
        f.use(NIGHT.stone, 'ashlar').cyl(0, -8, 16, 50, 92, drum);
        f.at(0, 0, 16, () => f.ringOf(8, 50 * Math.cos(drum.from), i => {
            if (i > 4) return;  // the nave covers the rear faces
            f.at(0, 0, 0, () => {
                if (i === 2) rose(f, 0, 62, 0.5, 11, NIGHT.trim, 0xe7d9ff, { glass: 'moon' });
                else lancet(f, 0, 22, 0.5, 15, 44, NIGHT.trim, i % 2 ? GLOW : NIGHT.glow, { glow: 0.8 });
            }, { ry: Math.PI / 2 });
        }));
        f.assembly(() => {
            f.use(NIGHT.trim, 'limestone').cyl(0, 84, 16, 54, 6, drum);
            observatory(f, 0, 90, 16);
        });
        n.spire(f, -106, -58, 42, 112, 88, { flag: true }); n.spire(f, 106, -58, 42, 112, 88); door(f, 0, 63, 22, 38, NIGHT, { arch: 0.5 }); n.statue(f, -62, 94); n.statue(f, 62, 94); n.lamp(f, -120, 70, 46); n.lamp(f, 112, 70, 46); tree(f, -128, 112, 'dead'); garden(f, 112, 112, 52, 30, [0x6a4a86, 0x3f5233]); yard(f, -152, 30, 152, 134, NIGHT, { gap: 72 });
    },
    navy(f) {
        n.nave(f, -45, -28, 122, 92, 54, 62, { bays: 3, team: 0.35 }); n.spire(f, -92, -56, 34, 110, 74, { flag: true }); door(f, -45, 19, 30, 44, NIGHT, { arch: 0.5, frame: 5 }); jetty(f, 60, 42, 112, 96, NIGHT); jetty(f, -45, 66, 128, 46, NIGHT, 8); boatHull(f, 62, 24, 46, 112, 30, 28, 0x3c3440, { ribs: true, ry: 0.06, prow: 0.9, stern: 0.6 }); crane(f, 108, -24, NIGHT, 2.2, 96);
        n.lamp(f, -100, 78, 48); n.lamp(f, 104, 84, 50); n.statue(f, -6, 72, 0.9); crate(f, -80, 8, 62, 18, 0x4a3a40); crate(f, -62, 8, 72, 14, 0x4a3a40, 0.4); f.use(0x23242b, 'metal').curve([[8, 12, 84], [18, -6, 92], [30, -14, 96]], 1.6, 1.6, 5);
    },
    defenseTower(f) {
        f.use(0x4d4d5c, 'rubble').box(0, -9, 0, 88, 24, 88, { taper: 0.92 });
        n.spire(f, 0, 0, 62, 150, 98, { team: 0.5, flag: true, entryHeight: 40 });
        for (const a of [-1, 1]) for (const b of [-1, 1])
            f.use(NIGHT.stone, 'ashlar').box(a * 34, -8, b * 34, 15, 92, 15, { taper: 0.6 });
        f.use(NIGHT.stone, 'ashlar').slab(archOutline(30, 40, 0.5), 36, 13);
        door(f, 0, 42.5, 18, 34, NIGHT, { arch: 0.5 });
        f.faces(0, 0, 66, 66, () => f.use(0x55556a, 'rock').curve([[-31, 138, 0], [-38, 142, 9], [-44, 140, 17]], 3.6, 1.8, 6));
    },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(0x4d4d5c, 'rubble').box(x, -30, 0, w, 48, depth).use(NIGHT.stone, 'ashlar').box(x, 18, 0, w, 72, depth - 14).use(NIGHT.trim, 'ashlar').box(x, 88, 0, w, 5, depth - 7).use(0x23242b, 'metal'); for (let u = x - w / 2 + 5; u < x + w / 2; u += 9) f.box(u, 93, 0, 1.7, 16, 1.7).cone(u, 109, 0, 2.2, 8, { seg: 4 }); f.box(x, 102, 0, w, 1.8, 1.8); };
        if (!opening) { run(0, length + 1); const m = Math.round(length / 80); for (let i = 0; i < m; i++) { const u = (i + 0.5 - m / 2) * length / m; for (const s of [-1, 1]) { f.use(NIGHT.stone, 'ashlar').box(u, -30, s * (depth / 2 - 3), 11, 104, 13, { taperZ: 0.5 }); f.at(u + length / m / 2, 0, s * (depth / 2 - 7), () => arch(f, 0, 30, 0, 16, 44, NIGHT.trim, 0x2a2834, { glow: 0, point: 0.45 }), { ry: s > 0 ? 0 : Math.PI }); } n.pinnacle(f, u, 88, 0, 1); } return; }
        const pier = (length - opening) / 2; for (const s of [-1, 1]) n.spire(f, s * (opening + pier) / 2, 0, Math.max(pier, 22), 128, 52, { team: 0.55 });
        f.use(NIGHT.stone, 'ashlar').box(0, GATE_CLEARANCE, 0, opening + 2, 26, depth - 6, { bottom: true }).gableWall(0, 114, 0, opening, 30, depth - 8, { turn: true }).use(NIGHT.roof, 'slate', { team: 0.4 }).gable(0, 114, 0, opening * 0.62, 30, depth - 6, { turn: true, over: 3, thick: 3 });
        for (const ry of [0, Math.PI]) f.at(0, 0, 0, () => rose(f, 0, 124, depth / 2 - 3.5, 8, NIGHT.trim, 0xe7d9ff, { glass: 'moon' }), { ry });
    },
    gate(f, opening) { const a = opening / 2; f.use(0x1f2028, 'metal'); for (let x = -a + 5; x < a; x += 9) f.box(x, 0, 0, 2.4, GATE_CLEARANCE - 8, 2.4).cone(x, GATE_CLEARANCE - 8, 0, 2.6, 7, { seg: 4 }); for (const y of [8, 40, 68]) f.box(0, y, 0, opening - 2, 3.6, 3.6); f.use(0xffffff, 'damask', { team: 1 }); for (const s of [-1, 1]) f.at(s * opening * 0.25, 54, 0, () => f.cyl(0, -2, 0, 9, 4, { seg: 12, bottom: true }), { rx: Math.PI / 2 }); }
};

// --------------------------------------------------------------- Skarnvik

const c = {
    // Neck and head of a dragon as on a ship's prow: open jaws, a curled crest, facing +x.
    dragon(f, x, y, z, s = 1, ry = 0, colour = CLAN.trim) { f.at(x, y, z, () => {
        f.use(colour, colour === CLAN.trim ? 'cedar' : 'bronze').curve([[-3, -6, 0], [4, 4, 0], [7, 14, 0], [6, 24, 0], [11, 32, 0], [20, 34, 0]], 4.6, 3.4, 7).beam([18, 34, 0], [34, 30, 0], 4.2, 1.9, 7).beam([19, 31, 0], [29, 23, 0], 2.6, 0.9, 5);
        f.curve([[17, 37, 0], [11, 43, 0], [4, 42, 0], [2, 36, 0], [6, 34, 0]], 2, 0.8, 5).curve([[33, 31, 0], [37, 34, 0], [35, 38, 0], [31, 36, 0]], 1.4, 0.6, 5);
        f.use(0xd9a440, 'metal').ball(22, 36, 3, 1.4, { seg: 5 }).ball(22, 36, -3, 1.4, { seg: 5 }).at(7, 15, 0, () => f.cyl(0, 0, 0, 5, 2, { seg: 8 })).at(6, 22, 0, () => f.cyl(0, 0, 0, 4.7, 2, { seg: 8 }));
    }, { s, ry }); },
    // A round shield hung on a wall that faces `ry`.
    shield(f, x, y, z, r = 9, i = 0, ry = 0) { f.at(x, y, z, () => f.at(0, 0, 0, () => {
        const a = [0xffffff, 0x3a2c22, 0xffffff][i % 3], b = [0xe8dcc0, 0xffffff, 0x7a3426][i % 3], team = c => c === 0xffffff ? 0.9 : 0;
        for (let k = 0; k < 8; k++) f.use(k % 2 ? a : b, 'planks', { team: team(k % 2 ? a : b) }).cyl(0, 0, 0, r, 2.4, { seg: 2, from: k * Math.PI / 4, arc: Math.PI / 4 });
        f.use(0x8a8d90, 'metal').cyl(0, 0.2, 0, r * 1.07, 1.8, { seg: 14, cap: false }).ball(0, 2, 0, r * 0.3, { seg: 7, half: true, rings: 2 });
    }, { rx: Math.PI / 2 }), { ry }); },
    // A hall with bowed sides under a roof like an upturned ship. Slanting posts all round take the
    // thrust of the roof, as in the ring forts of the Danes.
    longhouse(f, x, z, w, d, h, roofH, { turn = false, roof = CLAN.roof, surface = 'thatch', team = 0.12, shields = true, smoke = true, y = 0, heads = true, fine = false, frontGap = 36 } = {}) {
        f.at(x, y, z, () => {
            const [W, D] = turn ? [d, w] : [w, d], hull = bow(W, D, h, roofH), over = 13, a = W / 2, reach = a + 12, dark = 0x53391f, n = fine ? 18 : 10;
            const at = i => -a + W * i / n, tints = { thatch: [0xad8c50, 0xa4844a, 0xb39355, 0x9c7e47], turf: [0x73744a, 0x676a40, 0x7f7c52, 0x5f6239], shingle: [0x6a4c34, 0x5a3f2b, 0x775840, 0x51402f] }[surface];
            for (const ry of [0, Math.PI]) f.at(0, 0, 0, () => {
                for (let i = 0; i < n; i++) {
                    const [u, v] = [at(i), at(i + 1)], [p, q] = [hull.half(u), hull.half(v)];
                    f.use(CLAN.stone, 'rubble').quad([u, -8, p + 4], [v, -8, q + 4], [v, 7, q + 4], [u, 7, p + 4]).quad([u, 7, p + 4], [v, 7, q + 4], [v, 7, q - 1], [u, 7, p - 1]);
                    f.use(0x875d37, 'logwall').quad([u, 6, p], [v, 6, q], [v, h + 3, q], [u, h + 3, p]);
                }
                // The roof, its underside and the edge of the eaves
                f.use(roof, surface, { team });
                for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const [u, v] = [-reach + 2 * reach * i / n, -reach + 2 * reach * (i + 1) / n], s = (u, v) => { const p = hull.skin(u, v, over); return [p[0], p[1] + 7, p[2]]; }; f.quad(s(u, k / 3), s(v, k / 3), s(v, (k + 1) / 3), s(u, (k + 1) / 3)); }
                f.use(dark, 'planks');
                for (let i = 0; i < n; i++) { const [u, v] = [-reach + 2 * reach * i / n, -reach + 2 * reach * (i + 1) / n], p = hull.skin(u, 0, over), q = hull.skin(v, 0, over), up = ([a, b, c]) => [a, b + 7, c], r = hull.skin(u, 1, over), t = hull.skin(v, 1, over); f.quad(p, q, up(q), up(p)).quad(q, p, r, t); }
                const lean = Math.hypot(roofH, D / 2);
                courses(f, reach * 2, (u, v, up) => { const p = hull.skin(u, v, over); return [p[0], p[1] + 7.4 + up * D / 2 / lean, p[2] + up * roofH / lean]; }, { rows: Math.max(4, Math.round(lean / (surface === 'shingle' ? 9.5 : 13))), step: surface === 'shingle' ? 7 : 10, tints, surface, moss: surface === 'thatch' ? 0.03 : 0 });
                // Slanting posts, with shields and small lights between them
                const m = Math.max(3, Math.round(W / 34)), pitch = W / m;
                f.use(dark, 'logs'); for (let i = 0; i < m; i++) { const u = (i + 0.5) * pitch - a, b = hull.half(u); if (ry || Math.abs(u) > frontGap / 2) f.beam([u, -4, b + 21], [u, h * 0.92, b + 2], 3.1, 2.5, 6); }
                for (let i = 1; i < m; i++) {
                    const u = i * pitch - a; if (!ry && Math.abs(u) < frontGap / 2 + 4) continue;
                    const face = Math.atan2(hull.half(u - 4) - hull.half(u + 4), 8);
                    if (i % 3 === 1 || !shields) { if (shields || i % 2) f.at(u, h * 0.32, hull.half(u) + 0.5, () => sash(f, 0, 0, 0, 12, Math.min(20, h * 0.36), 0x39251a, 0xffb452, { glow: 0.75 }), { ry: face }); }
                    else c.shield(f, u, h * 0.62, hull.half(u) + 1.4, 8.8, i, face);
                }
            }, { ry });
            const b = hull.half(a), top = hull.ridge(a);
            for (const s of [-1, 1]) {
                f.at(s * a, 0, 0, () => {
                    f.use(CLAN.stone, 'rubble').box(0, -8, -1, b * 2 + 8, 15, 8).use(0x7d5532, 'logwall').quad([-b, 6, 0], [b, 6, 0], [b, h, 0], [-b, h, 0]).tri([-b, h, 0], [b, h, 0], [0, top, 0]);
                    f.use(dark, 'logs'); for (const u of [-0.98, -0.5, 0.5, 0.98]) f.cyl(u * b, -6, 1, 3.6, h + 6 + (1 - Math.abs(u)) * roofH * 0.8, { seg: 7 }); f.box(0, h - 3, 1.6, b * 2, 6, 5);
                    for (const u of b > 50 ? [-b * 0.25, b * 0.25] : [0]) sash(f, u, h + roofH * 0.12, 0.6, Math.min(15, b * 0.34), Math.min(17, roofH * 0.26), 0x39251a, 0xffb452, { cross: true, glow: 0.75 });
                    // Carved boards that cross over the ridge
                    const [, low, out] = hull.skin(a, 0, over), high = hull.ridge(reach) + 9;
                    for (const q of [-1, 1]) { f.use(CLAN.trim, 'cedar', { team: 0.35 }).bar([q * (out + 2), low + 1, 13], [-q * 9, high + 13, 13], 6, 4); if (fine) knotwork(f, q * out, low + 4, q * 6, high - 4, 15.6, 6, 0xd9a440, 0.8); }
                }, { ry: s * Math.PI / 2 });
                if (heads) c.dragon(f, s * (reach - 2), hull.ridge(reach) + 10, 0, Math.min(1.7, 0.55 + D / 150), s > 0 ? 0 : Math.PI);
            }
            f.use(dark, 'logs').curve(Array.from({ length: n + 1 }, (_, i) => { const u = -reach + 2 * reach * i / n; return [u, hull.ridge(u) + 9, 0]; }), 3.6, 3.6, 6);
            if (smoke) f.assembly(() => {
                f.use(dark, 'planks').box(0, hull.ridge(0) - 2, 0, 26, 15, 16).use(0x5a3f2b, 'shingle').gable(0, hull.ridge(0) + 14, 0, 26, 9, 18, { over: 6, thick: 3 });
                f.vent(0, hull.ridge(0) + 24, 0, 'smoke', 2.6);
            });
        }, { ry: turn ? Math.PI / 2 : 0 });
    },
    // The porch projects beyond a steeply pitched eave. Its gable lights the hall.
    porch(f, x, z, w, h) {
        const span = w + 15, top = h + 6, front = z + 19;
        f.use(0x895d36, 'logwall').box(x, -3, z + 2, span, top + 3, 34).gableWall(x, top, z + 2, span, 24, 34, { turn: true });
        f.use(0x62402c, 'shingle').gable(x, top, z + 2, span, 24, 34, { turn: true, over: 4, thick: 4 });
        for (const s of [-1, 1]) {
            const u = x + s * (span / 2 - 1);
            f.use(0x4c301c, 'logs').cyl(u, -3, front, 3.1, top + 5, { seg: 7 });
            f.use(CLAN.trim, 'cedar').bar([u + s * 5, top - 4, front + 4], [x, top + 26, front + 4], 3.8);
        }
        door(f, x, front + 0.5, w, h, CLAN, { arch: 0.15 });
        sash(f, x, top + 2, front + 0.4, 10, 10, 0x372219, 0xffba57, { glow: 0.78 });
    },
    // Hides laced into one awning, sagging between its poles.
    hide(f, x0, x1, low, front, high, back) {
        const nx = 10, nz = 5, spot = (i, j) => { const u = i / nx, v = j / nz, edge = (j === 0 || j === nz ? (i % 2) * 2.4 : 0) * (j ? -1 : 1); return [x0 + (x1 - x0) * u, low + (high - low) * v - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 4 - Math.abs(Math.sin(u * Math.PI * 2)) * 1.4, front + (back - front) * v - edge]; };
        for (let i = 0; i < nx; i++) { f.use([0x8f6238, 0x7a5230, 0xa3764a][(i >> 1) % 3], 'fur', { jitter: 0.08 }); for (let j = 0; j < nz; j++) f.quad(spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1), true); }
        f.use(0xd8c69a, 'cloth'); for (let i = 2; i < nx; i += 2) f.curve(Array.from({ length: nz + 1 }, (_, j) => { const p = spot(i, j); return [p[0], p[1] + 0.5, p[2]]; }), 0.55, 0.55, 4);
    },
    // A rune stone with a painted serpent, or, when it stands tall, a carved post with a dragon's head.
    totem(f, x, z, h = 74) {
        if (h >= 100) {
            f.use(CLAN.timber, 'cedar').box(x, -4, z, 17, h, 17, { taper: 0.7 }).use(0xd9a440, 'metal').box(x, h * 0.12, z, 18, 3, 18).box(x, h * 0.9, z, 13.6, 3, 13.6);
            f.faces(x, z, 17, 17, () => f.at(0, 0, 0, () => knotwork(f, 0, h * 0.16, 0, h * 0.88, 0.7, 9, 0xd9a440, 1), { rx: -0.022 }));
            c.dragon(f, x, h, z + 1, 1.5, -Math.PI / 2); return;
        }
        const w = h * 0.4, top = h * 0.86, red = 0x9c2f22;
        f.at(x, 0, z, () => {
            f.use(0x8b8678, 'rock', { jitter: 0.1 }).slab([[-w * 0.5, -6], [w * 0.5, -6], [w * 0.53, top * 0.5], [w * 0.4, top * 0.84], [w * 0.08, top], [-w * 0.3, top * 0.93], [-w * 0.52, top * 0.6]], 0, w * 0.34);
            const line = [[-0.36, 0.1], [-0.38, 0.6], [-0.22, 0.82], [0.04, 0.88], [0.28, 0.78], [0.38, 0.5], [0.36, 0.1]].map(([a, b]) => [a * w, b * top, w * 0.18]);
            f.use(red, 'plain', { jitter: 0 }).curve(line, w * 0.04, w * 0.04, 4); knotwork(f, 0, top * 0.12, 0, top * 0.72, w * 0.18, w * 0.42, red, w * 0.028);
            f.use(red, 'plain', { jitter: 0 }); for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1, v = top * (0.16 + i * 0.065); f.box(s * w * 0.29, v, w * 0.18, w * 0.03, top * 0.07, 0.8).bar([s * w * 0.29, v + top * 0.05, w * 0.185], [s * w * 0.22, v + top * 0.03, w * 0.185], w * 0.03, 0.8); }
        }, { ry: -x * 0.002, rz: 0.03 });
    },
    palisade(f, x, z, r0, h) { f.at(x, 0, z, () => f.ringOf(Math.round(r0 / 1.35), r0, i => { f.use(CLAN.timber, 'logs', { jitter: 0.15 }); const t = h + i * 5 % 7; f.cyl(0, -8, 0, 4.4, t + 8, { seg: 6, cap: false }).cone(0, t, 0, 4.4, 11, { seg: 6 }); })); },
    hides(f, x, z, ry = 0) { f.at(x, 0, z, () => { f.use(CLAN.timber, 'logs').cyl(-14, -2, 0, 1.8, 38, { seg: 5 }).cyl(14, -2, 0, 1.8, 38, { seg: 5 }).beam([-16, 35, 0], [16, 35, 0], 1.5, 1.5, 5).use(0x8f6238, 'fur').slab([[-10, 7], [0, 4], [10, 8], [12, 30], [0, 34], [-12, 30]], 0, 1.2); }, { ry }); },
    watch(f, x, z, w, h) { f.use(CLAN.timber, 'logs'); for (const a of [-1, 1]) for (const b of [-1, 1]) f.beam([x + a * w * 0.56, -6, z + b * w * 0.56], [x + a * w * 0.42, h, z + b * w * 0.42], 4.6, 3.8, 7); for (const y of [0.1, 0.5]) for (const s of [-1, 1]) f.beam([x - w * 0.52, h * y, z + s * w * 0.5], [x + w * 0.46, h * (y + 0.38), z + s * w * 0.45], 2, 2, 5).beam([x + s * w * 0.5, h * y, z - w * 0.5], [x + s * w * 0.45, h * (y + 0.38), z + w * 0.45], 2, 2, 5); f.use(CLAN.trim, 'planks').box(x, h - 4, z, w * 1.16, 5, w * 1.16, { bottom: true }); f.faces(x, z, w * 1.12, w * 1.12, length => { for (let u = -length / 2 + 3; u < length / 2; u += 8) f.use(CLAN.timber, 'logs', { jitter: 0.14 }).cyl(u, h, 0, 3.8, 22, { seg: 6, cap: false }).cone(u, h + 22, 0, 3.8, 7, { seg: 6 }); }); for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(CLAN.timber, 'logs').cyl(x + a * w * 0.46, h, z + b * w * 0.46, 2.4, 44, { seg: 6 }); f.use(0x7d5532, 'planks').gableWall(x, h + 42, z, w, w * 0.62, w).use(0x5a3f2b, 'shingle').gable(x, h + 42, z, w, w * 0.62, w, { over: 10, thick: 5 }).use(CLAN.trim, 'cedar', { team: 0.35 }); for (const s of [-1, 1]) { const e0 = x + s * (w / 2 + 11), t = h + 42 + w * 0.62; for (const q of [-1, 1]) f.bar([e0, h + 36, z + q * (w / 2 + 11)], [e0, t + 14, z - q * 7], 4.4, 3.4); } f.faces(x, z, w * 1.16, w * 1.16, length => { for (let i = 0; i < 3; i++) c.shield(f, (i - 1) * length * 0.32, h + 12, 5, w * 0.11 + 2, i); }); }
};

const clan = {
    palette: CLAN,
    townCenter: f => clanPalace(f, kit),
    // Standing stones round a fire, before a turf hall crowned with the Elk.
    shrine(f) {
        c.longhouse(f, 0, -52, 122, 60, 26, 52, { roof: CLAN.turf, surface: 'turf', team: 0.12, shields: false });
        // The long turf eaves would hide the door without a projecting porch.
        c.porch(f, 0, -20, 22, 26);
        const hall = bow(122, 60, 26, 52);
        for (const x of [-55, -32, 32, 55]) {
            const ribs = [0, 0.35, 0.7, 1].map(t => {
                const [, y, z] = hall.skin(x, t);
                return [x, y + 9, z - 50];
            });
            f.use(CLAN.timber, 'cedar').curve(ribs, 2.4, 1.8, 6);
            f.use(0xc59344, 'bronze').ball(...ribs[0], 3, { seg: 7, rings: 4 });
        }
        // The Elk itself, carved whole from one oak, with gilded antlers, over the door
        f.at(0, 71, -5, () => f.assembly(() => {
            f.use(CLAN.timber, 'logs').beam([0, -16, -6], [0, 14, -6], 4, 3.4, 8);
            f.use(0x8a5a32, 'planks').ball(0, 4, 0, 8.6, { sy: 0.95, sz: 0.9, seg: 12 }).beam([0, 3, 3], [0, -14, 12], 6.6, 4.2, 10).ball(0, -14.6, 12, 4.6, { sx: 1.1, seg: 9 });
            f.use(0x4a2e1b, 'planks'); for (const a of [-1, 1]) f.bar([a * 1.4, 6, 7.4], [a * 8, 8.4, 3.4], 2.2, 2.4).ball(a * 1.9, -14, 16, 1.2, { seg: 6 }); for (const a of [-1, 1]) f.beam([a * 7, 5, -1], [a * 15, 6.5, -2], 2.8, 0.9, 6);
            f.use(0xd9a440, 'metal'); for (const a of [-1, 1]) f.ball(a * 5, 2.6, 6.4, 1.8, { seg: 8 }); f.box(0, -8, 9.6, 11, 2, 9);
            f.use(0xffffff, 'planks', { team: 0.95 }).box(0, 6, 6.6, 2.4, 6, 3).box(0, -3.4, 8.6, 11.6, 2, 6);
            f.use(0xc9963f, 'cedar'); for (const a of [-1, 1]) {
                f.curve([[a * 5, 9, 0], [a * 17, 18, -3], [a * 31, 23, -2], [a * 41, 34, 1], [a * 41, 50, 4]], 3.2, 0.7, 8);
                for (const [x, y, u, v] of [[17, 18, 14, 32], [27, 22, 27, 41], [36, 28, 49, 38], [12, 14, 18, 7]]) f.curve([[a * x, y, -2], [a * (x + u) / 2 + a * 1.6, (y + v) / 2, 0], [a * u, v, 4]], 2.1, 0.45, 7);
            }
        }));
        const stones = [[-62, 14, 44], [-76, 48, 52], [-62, 84, 38], [62, 14, 48], [76, 48, 42], [62, 84, 50]];
        for (const [i, [x, z, h]] of stones.entries()) {
            f.at(x, 0, z, () => {
                f.use(CLAN.stone, 'rock', { jitter: 0.08 }).box(0, -8, 0, 19, h + 8, 12, { taper: 0.72 }).box(0, h - 1, 0, 13, 6, 8, { taper: 0.5 });
                f.use(0xb5402c, 'plain', { jitter: 0, team: 0.7 }).curve([[-3, h * 0.36, 6.4], [3.4, h * 0.5, 6], [-2.6, h * 0.58, 5.8], [3, h * 0.74, 5.2]], 0.9, 0.9, 5);
            }, { ry: -x * 0.006, rz: (i % 3 - 1) * 0.045 });
            crag(f, x + (i % 2 ? 13 : -13), 0, z + 4, 6, 0x7f7a70, { seed: i * 7 + 1, top: 0x6f8040 });
        }
        campfire(f, 0, 44, 15); f.vent(0, 7, 44, 'brazier', 11);
        c.totem(f, -96, 4, 78); c.totem(f, 96, 4, 78); c.hides(f, 98, 66, -0.5);
        yard(f, -114, -30, 114, 106, CLAN, { gap: 86, kind: 'stakes' });
    },
    house(f) {
        c.longhouse(f, -8, -10, 100, 68, 28, 60, { roof: CLAN.turf, surface: 'turf', team: 0.1, shields: false });
        c.porch(f, -8, 24, 19, 25);
        campfire(f, -46, 56, 10, true); c.hides(f, 44, 54, -0.3); logPile(f, 66, 14, 30, Math.PI / 2, 3); beast(f, 14, 60, 'sheep', 0.6); beast(f, 66, 58, 'sheep', 2.6, 0.9); barrel(f, -70, 24);
        yard(f, -84, -4, 84, 74, CLAN, { gap: 46, at: 0.45, kind: 'wattle' });
    },
    barracks(f) {
        f.use(0x8a7350, 'dirt').box(0, -5, 84, 256, 6.6, 72);
        c.longhouse(f, -12, -22, 186, 92, 44, 82, { frontGap: 66 });
        c.watch(f, 94, -62, 42, 112); c.porch(f, -12, 24, 34, 40);
        // Fighting ring
        f.at(58, 0, 88, () => f.ringOf(11, 30, i => { if (i !== 3) f.use(0x7d786e, 'rock', { jitter: 0.14 }).ball(0, 3, 0, 5, { seg: 6, flat: true, lump: 0.12 }); })); dummy(f, 58, 88, CLAN, -0.3); dummy(f, -100, 94, CLAN, 0.3); dummy(f, -66, 102, CLAN); rack(f, -62, 58, CLAN, { kind: 'axe' }); rack(f, -110, 62, CLAN, { ry: 0.5 });
        campfire(f, 0, 92, 12); barrel(f, 28, 52, 9, 20); barrel(f, 46, 48, 9, 20); c.totem(f, -128, 40, 78); yard(f, -134, 60, 134, 116, CLAN, { gap: 70, at: 0.5 });
    },
    archeryRange(f) {
        f.use(0x8f7a54, 'dirt').box(-4, -5, 26, 230, 6.6, 92);
        c.longhouse(f, -78, -46, 88, 82, 32, 68, { turn: true, shields: false }); door(f, -78, -3, 22, 29, CLAN, { arch: 0.15 });
        for (let i = 0; i < 5; i++) f.use(CLAN.timber, 'logs').cyl(-14 + i * 29, -4, 0, 4, 52, { seg: 7 }).cyl(-14 + i * 29, -4, -86, 4, 66, { seg: 7 }); f.use(CLAN.roof, 'thatch', { team: 0.12 }).quad([-24, 48, 13], [114, 48, 13], [114, 76, -96], [-24, 76, -96]).quad([-24, 39, 13], [-24, 67, -96], [114, 67, -96], [114, 39, 13]).quad([-24, 39, 13], [114, 39, 13], [114, 48, 13], [-24, 48, 13]);
        f.use(0x8d6e44, 'thatch').box(44, 0, -86, 122, 40, 3); rack(f, 14, -70, CLAN, { kind: 'bow' }); rack(f, 74, -70, CLAN, { kind: 'bow' });
        for (let i = 0; i < 3; i++) targetButt(f, -78 + i * 48, 66, CLAN, Math.PI);
        // A hide target sewn around a straw bear, painted on both sides.
        f.at(66, 0, 66, () => {
            f.use(CLAN.timber, 'logs').box(0, -2, 0, 5, 27, 5).box(0, 0, 0, 8, 3, 26);
            f.use(0x684128, 'fur').ball(0, 24, 0, 13, { sx: 1.4, seg: 12 }).ball(12, 28, 0, 10, { seg: 9 })
                .ball(20, 32, 0, 8, { seg: 9 });
            f.use(0xad8150, 'hide').ball(26, 30, 0, 4.7, { sx: 1.2, sy: 0.8, seg: 8 });
            f.use(0x291e18, 'leather').ball(31, 31, 0, 2.3, { seg: 6 });
            for (const s of [-1, 1]) {
                f.use(0x493024, 'fur').ball(17, 38, s * 5, 3, { seg: 7 });
                f.use(0x1f1815, 'leather').ball(24, 34, s * 6.1, 1.2, { seg: 6 });
                f.at(0, 24, s * 12, () => {
                    f.use(0xdac597, 'leather').cyl(0, -1.6, 0, 8, 2.6, { seg: 12 });
                    f.use(0xa32e22, 'leather').cyl(0, 1, 0, 4.6, 0.8, { seg: 12 });
                }, { rx: s * Math.PI / 2 });
                f.use(0x835b35, 'cedar').beam([s * 4, 25, -12], [s * 6, 31, -30], 0.72, 0.72, 4);
                f.use(CLAN.bone, 'ivory').beam([s * 5.5, 29.5, -25.5], [s * 6, 31, -30], 1.5, 0.8, 4);
            }
        });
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
        f.use(0x9a7f4c, 'thatch', { team: 0.12 }).quad([-112, 48, 24], [112, 48, 24], [112, 120, -28], [-112, 120, -28], true)
            .quad([112, 50, -80], [-112, 50, -80], [-112, 120, -28], [112, 120, -28], true);
        // The rear wall leans in with the posts. Keep the frames flush with it.
        f.at(0, -2, -94, () => {
            f.use(0x835b35, 'logwall').box(0, 0, -2, 224, Math.hypot(52, 14), 4);
            f.use(0x53391f, 'logs').beam([-112, 51, 0], [112, 51, 0], 3, 3, 6);
            for (let u = -100; u <= 100; u += 40) f.cyl(u, 0, 0, 3.1, 53, { seg: 7 });
            for (const u of [-80, 0, 80]) sash(f, u, 22, 0.5, 19, 16, 0x43251b, 0xffb452, { glow: 0.52 });
        }, { ry: Math.PI, rx: -Math.atan2(14, 52) });
        // Rows of bundled reeds held down by timber poles on the open shed.
        for (const side of [-1, 1]) {
            const low = side === 1 ? 48 : 50, rise = 120 - low, length = Math.hypot(52, rise);
            const surface = (u, t, lift) => [side * u, low + t * rise + lift * 52 / length, -28 + side * (52 * (1 - t) + lift * rise / length)];
            courses(f, 224, surface, { rows: 5, step: 13, moss: 0.035 });
            f.use(0x634429, 'logs');
            for (let u = -100; u <= 100; u += 40) f.beam(surface(u, 0, 2.8), surface(u, 1.07, 2.8), 2.4, 2, 6);
            f.beam(surface(-111, 0.43, 2.5), surface(111, 0.43, 2.5), 1.8, 1.8, 6);
            c.dragon(f, side * 110, 116, -28, 0.95, side > 0 ? 0 : Math.PI);
        }
        f.guest('figure:engine', -8, 1, 56, { ry: 1.3, s: 0.92 });
        // A forged pitch pot standing over the coals. The feet leave the
        // flame visible, and the turned rim closes the gap to the liquid.
        f.at(84, 0, 62, () => {
            campfire(f, 0, 0, 16);
            f.use(0x514b44, 'iron').ringOf(3, 15, () => f.beam([4, 0, 0], [-4, 21, 0], 2.6, 2.2, 6));
            f.lathe(0, 14, 0, [[0, 0], [9, 0], [16, 5], [18, 12], [16, 19], [17.5, 22], [14, 22], [13, 16]], { seg: 16 });
            f.use(0x987654, 'bronze').cyl(0, 24, 0, 18.6, 3, { seg: 16, cap: false })
                .cyl(0, 34, 0, 18, 2, { seg: 16, cap: false });
            for (const s of [-1, 1]) f.curve([[s * 16, 25, 0], [s * 23, 29, 0], [s * 21, 35, 0], [s * 16, 33, 0]], 1.7, 1.7, 6);
            f.use(0x622816, 'rock', { glow: 0.58, detail: DETAIL.hearth }).cyl(0, 30, 0, 13.5, 2, { seg: 16 });
            f.vent(0, 36, 0, 'smoke', 5).vent(0, 5, 0, 'fire', 4);
        });
        logPile(f, -98, 96, 62, 0.1, 4); logPile(f, 62, 106, 54, -0.1, 2); f.use(0x8d8778, 'rock'); for (let i = 0; i < 9; i++) f.ball(112 + i % 3 * 12 - 6, 6 + (i > 5 ? 9 : 0), 4 - (i / 3 | 0) % 2 * 14, 7.5, { seg: 6, flat: true, lump: 0.14 }); crate(f, -50, 0, -54, 20); wheel(f, 26, 15, -62, 15); c.totem(f, -126, 34, 70);
    },
    blacksmith(f) {
        f.use(0x6f5c44, 'dirt').box(0, -5, 60, 250, 6.6, 92);
        c.longhouse(f, 26, -24, 124, 92, 32, 68, { smoke: false }); f.use(CLAN.stone, 'rock').lathe(-68, 0, -24, [[38, -8], [35, 22], [26, 58], [19, 92], [13, 94], [12, 80]], { seg: 11, sharp: true }); f.vent(-68, 100, -24, 'smoke', 7); f.vent(-68, 92, -24, 'fire', 4); arch(f, -68, 2, 12, 26, 27, CLAN.stone, 0xff6a1c, { glow: 1, hearth: true, point: 0.2, surface: 'rock' });
        for (const [x, z, t] of [[-80, 94, 46], [10, 94, 46], [-80, 46, 57], [10, 46, 57]]) f.use(CLAN.timber, 'logs').cyl(x, -4, z, 4, t, { seg: 8 }).cone(x, t - 4, z, 4, 9, { seg: 8 }); c.hide(f, -86, 16, 43, 98, 54, 43); forge(f, -52, 68, { ...CLAN, stoneSurface: 'rock' }, 0.8); f.vent(-52, 24, 70, 'fire', 5); anvil(f, -8, 78, 0.4); trough(f, 40, 62, CLAN, 32); rack(f, 78, 50, CLAN, { kind: 'axe' }); rack(f, 84, 80, CLAN, { kind: 'axe', ry: -0.4 });
        f.at(114, 0, 50, () => { f.use(CLAN.timber, 'planks').cyl(0, -2, 0, 3, 44, { seg: 6 }).use(0x6d7176, 'metal').box(0, 38, 0, 34, 15, 15); }); door(f, 36, 22, 20, 27, CLAN, { arch: 0.15 }); f.use(0x211f1e, 'dirt').ball(-112, 0, 74, 20, { sy: 0.6, seg: 8, half: true, lump: 0.12 }); barrel(f, 62, 60);
    },
    university(f) {
        f.use(0x74804a, 'turf').box(0, -5, 64, 290, 7, 150);
        // Hall of the rune-singer behind a ring of standing stones
        c.longhouse(f, 0, -56, 226, 76, 36, 76, { roof: CLAN.turf, surface: 'turf', shields: false }); for (const s of [-1, 1]) c.totem(f, s * 122, -10, 92);
        f.use(CLAN.stone, 'rock').cyl(0, -6, 24, 52, 13, { seg: 16 }).use(0x9d978a, 'ashlar').cyl(0, 6, 24, 46, 3, { seg: 16 });
        f.at(0, 6, 24, () => f.ringOf(9, 43, i => { f.use(CLAN.stone, 'rock', { jitter: 0.12 }).box(0, -8, 0, 8, 52 + i % 3 * 9, 17, { taper: 0.72 }); f.use(0x9c2f22, 'plain'); for (let j = 0; j < 3; j++) { f.box(-4.3, 11 + j * 11, 0, 1.2, 7, 1.6).bar([-4.3, 16 + j * 11, 0], [-4.3, 18 + j * 11, 4], 1.3).bar([-4.3, 13 + j * 11, 0], [-4.3, 15 + j * 11, -4], 1.3); } }));
        f.use(CLAN.stone, 'rock').box(0, 8, 24, 26, 14, 18, { taper: 0.9 }).use(0x9c2f22, 'plain').box(0, 22, 24, 13, 1, 2).box(0, 22, 24, 2, 1, 11); campfire(f, -86, 92, 13); campfire(f, 86, 92, 13); tree(f, 128, 70, 'round', 1.5, 0x5d7038); tree(f, -130, 66, 'round', 1.4, 0x66783e); c.hides(f, 40, 112, 0.2); door(f, 0, -17, 24, 32, CLAN, { arch: 0.15 }); yard(f, -152, 40, 152, 134, CLAN, { gap: 90, kind: 'wattle' });
    },
    navy(f) {
        // A boathouse shaped like an upturned hull. The ribs carry both
        // the roof and the windows on the sloping sides of the hull.
        f.use(CLAN.stone, 'rubble').box(-45, -8, -26, 132, 16, 110);
        const ribs = Array.from({ length: 9 }, (_, i) => {
            const u = (i - 4) / 4, k = Math.sqrt(1 - u * u * 0.72), x = u * 62, h = 46 + k * 50;
            return { foot: [x, 6, k * 54], eave: [x, h * 0.66, k * 41], peak: [x, h, 0] };
        });
        for (const ry of [0, Math.PI]) f.at(-45, 0, -26, () => {
            for (let i = 0; i < ribs.length; i++) {
                const a = ribs[i], b = ribs[i + 1];
                f.use(0x53391f, 'logs').beam(a.foot, a.eave, 2.1, 2.1, 6).beam(a.eave, a.peak, 2.1, 2.1, 6);
                if (!b) continue;
                f.use(0x8a5c35, 'logwall').quad(a.foot, b.foot, b.eave, a.eave);
                f.use(0x654329, 'shingle').quad(a.eave, b.eave, b.peak, a.peak);
                f.use(CLAN.trim, 'cedar', { team: 0.62 }).bar(a.eave, b.eave, 4);
                if (Math.abs(i - 3.5) !== 1.5 && Math.abs(i - 3.5) !== 2.5) continue;
                const slope = rib => (rib.foot[2] - rib.eave[2]) / (rib.eave[1] - 6);
                const depth = rib => rib.foot[2] - slope(rib) * 17;
                const angle = Math.atan((depth(a) - depth(b)) / (b.foot[0] - a.foot[0]));
                const tilt = -Math.atan((slope(a) + slope(b)) * 0.5 * Math.cos(angle));
                f.at((a.foot[0] + b.foot[0]) / 2, 23, (depth(a) + depth(b)) / 2, () =>
                    sash(f, 0, 0, 0.4, 9.2, 18, 0x493122, GLOW, { glow: 0.68 }), { ry: angle, rx: tilt });
            }
            const { foot, eave, peak } = ribs[8], mirror = ([x, y, z]) => [x, y, -z];
            f.use(CLAN.timber, 'logwall').quad(foot, mirror(foot), mirror(eave), eave).tri(eave, mirror(eave), peak);
            f.at(62, 20, 0, () => sash(f, 0, 0, 0.4, 18, 19, 0x493122, GLOW), { ry: Math.PI / 2 });
        }, { ry });
        f.use(0x53391f, 'logs').curve(ribs.map(({ peak: [x, h] }) => [x - 45, h, -26]), 4, 4, 7);
        c.dragon(f, 16, 71, -26, 1.7); c.dragon(f, -106, 71, -26, 1.7, Math.PI);
        f.at(0, 8, 0, () => c.porch(f, -45, 15, 19, 32));
        jetty(f, 60, 42, 112, 96, CLAN); jetty(f, -45, 66, 128, 46, CLAN, 8);
        boatHull(f, 62, 24, 46, 122, 26, 20, 0x7a5638, { ribs: true, ry: 0.06, prow: 1.6, stern: 1.4 }); c.dragon(f, 120, 60, 42, 0.9); c.totem(f, 112, -24, 92);
        for (let i = 0; i < 4; i++) drying(f, -90 + i * 14, 34, 84, 11, 20 - i % 3, i === 1 ? CLAN.cloth : 0xb9a06a, i === 1 ? 0.65 : 0);
        f.use(CLAN.timber, 'logs').beam([-100, 34, 84], [-36, 34, 84], 1.6, 1.6, 5).cyl(-98, 0, 84, 2, 34, { seg: 5 }).cyl(-38, 0, 84, 2, 34, { seg: 5 }); logPile(f, 116, 92, 40, 1.5, 2); barrel(f, -10, 72, 8, 18, 8);
    },
    defenseTower(f) {
        f.use(CLAN.stone, 'rock').box(0, -9, 0, 94, 30, 94, { taper: 0.88 });
        c.palisade(f, 0, 0, 39, 46);
        c.watch(f, 0, 0, 58, 130);
        banner(f, 34, 136, 39, CLAN, { h: 67, w: 18 });
        // Carry the signal light beyond the thatch. Leave the lookout open.
        f.at(-32, 145, 52, () => f.assembly(() => {
            f.use(CLAN.trim, 'cedar').box(0, -8, -10, 6, 5, 32, { bottom: true })
                .beam([4, -18, -23], [0, -8, 0], 2.4, 2.4, 6);
            signalLamp(f, 0, 0, 0);
            f.vent(0, 7.5, 6, 'lantern', 43);
        }));
    },
    wall(f, length, depth, opening) {
        const run = (x, w) => { f.use(CLAN.stone, 'rock').box(x, -30, 0, w, 48, depth + 3, { taper: 1, taperZ: 0.86 }); const m = Math.round(w / 10.5); for (let i = 0; i < m; i++) { const u = x - w / 2 + (i + 0.5) * w / m, t = 88 + (i * 37 + Math.round(u)) % 13; f.use(CLAN.timber, 'logs', { jitter: 0.16 }).cyl(u, 12, 6, 6, t - 12, { seg: 7, cap: false }).use(0xa07b4e, 'planks').cone(u, t, 6, 6, 15, { seg: 7 }); } f.use(0x53391f, 'logs').box(x, 34, -1, w, 6, 6).box(x, 70, -1, w, 6, 6).use(CLAN.trim, 'planks').box(x, 56, -9, w, 4, 18, { bottom: true }); for (let u = x - w / 2 + 14; u < x + w / 2; u += 34) f.use(0x53391f, 'logs').beam([u, 10, -16], [u, 58, -14], 3, 3, 6); };
        if (!opening) { run(0, length + 1); for (const s of [-1, 1]) f.use(CLAN.timber, 'logs').beam([s * length * 0.28, 4, depth / 2 + 13], [s * length * 0.28, 48, 12], 4, 2.6, 6); for (const s of [-1, 1]) c.shield(f, s * length * 0.14, 62, 13.4, 10, s > 0 ? 1 : 0); return; }
        const pier = (length - opening) / 2; for (const s of [-1, 1]) { const x = s * (opening + pier) / 2; f.use(CLAN.stone, 'rock').box(x, -30, 0, pier, 62, depth + 4, { taper: 0.92 }); for (const a of [-1, 1]) for (const b of [-1, 1]) f.use(CLAN.timber, 'logs').cyl(x + a * pier * 0.3, 20, b * depth * 0.3, 6.4, 112, { seg: 8 }).cone(x + a * pier * 0.3, 132, b * depth * 0.3, 6.4, 15, { seg: 8 }); }
        f.use(0x53391f, 'logs').beam([-length / 2, GATE_CLEARANCE + 6, depth * 0.3], [length / 2, GATE_CLEARANCE + 6, depth * 0.3], 7, 7, 8).beam([-length / 2, GATE_CLEARANCE + 6, -depth * 0.3], [length / 2, GATE_CLEARANCE + 6, -depth * 0.3], 7, 7, 8).use(CLAN.trim, 'planks').box(0, 100, 0, length - 10, 5, depth * 0.8, { bottom: true }); for (let i = -1; i < 2; i++) c.shield(f, i * 27, GATE_CLEARANCE + 6, depth * 0.3 + 8, 11, i + 1); c.dragon(f, opening / 2, 106, depth * 0.3, 1.2); c.dragon(f, -opening / 2, 106, depth * 0.3, 1.2, Math.PI);
    },
    gate(f, opening) { for (let x = -opening / 2 + 6; x < opening / 2; x += 10.6) f.use(CLAN.timber, 'logs', { jitter: 0.16 }).cyl(x, 0, 0, 5.2, GATE_CLEARANCE - 12, { seg: 7, cap: false }).cone(x, GATE_CLEARANCE - 12, 0, 5.2, 10, { seg: 7 }); f.use(0x53391f, 'logs').box(0, 18, 5, opening - 4, 7, 5).box(0, 58, 5, opening - 4, 7, 5).box(0, 18, -5, opening - 4, 7, 5); f.use(0xffffff, 'planks', { team: 1 }).at(0, 40, 6, () => f.cyl(0, 0, 0, 14, 4, { seg: 14 }), { rx: Math.PI / 2 }); }
};

export const kit = { k, e, r, n, c, stack, KINGDOM, EMIRATE, IRON, NIGHT, CLAN, arch, lattice, GLOW };
export const peoples = { kingdom, emirate, 'iron-host': iron, 'night-court': night, 'warlike-clan': clan };

// ------------------------------------------------------------------- exports

const built = new Map();
export function build(key, draw, options) {
    if (!built.has(key)) {
        const f = new Form(key.length * 31 + key.charCodeAt(key.length - 1) * 7 + 5);
        draw(f);
        const geometry = f.settle().settle(0.09).finish(options);
        geometry.userData = { vents: f.vents, guests: f.guests, triangles: f.triangles, pieces: options?.breaks ? breakApart(geometry, f.assemblies) : [] };
        built.set(key, geometry);
    }
    return built.get(key);
}

// Which parts of a building come down as it is battered: the pieces that stand up on their own
// above the walls (battlements, chimneys, dormers, turret roofs, finials). A piece is a run of
// triangles that share corners. Neighbouring pieces break at about the same damage, the higher
// first, and some never do, so even a near-ruin keeps its outline. Each corner gets the damage
// (0 to 1) at which its piece is gone in `crack`; 0 means it never breaks. Returns the pieces,
// for the dust and stones that fall when one breaks.
function breakApart(geometry, assemblies) {
    const position = geometry.attributes.position, colour = geometry.attributes.color, n = position.count, triangles = n / 3;
    const parent = new Int32Array(triangles).map((_, i) => i), root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    const corners = new Map();
    for (let v = 0; v < n; v++) {
        const key = Math.round(position.getX(v) * 20) + ',' + Math.round(position.getY(v) * 20) + ',' + Math.round(position.getZ(v) * 20), t = v / 3 | 0;
        const other = corners.get(key);
        if (other === undefined) corners.set(key, t); else parent[root(t)] = root(other);
    }
    for (const { first, end } of assemblies)
        for (let t = first + 1; t < end; t++) parent[root(t)] = root(first);
    const box = geometry.boundingBox, tall = box.max.y, wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z), groups = new Map();
    for (let t = 0; t < triangles; t++) {
        const r = root(t); let g = groups.get(r);
        if (!g) groups.set(r, g = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], rgb: [0, 0, 0], corners: [] });
        for (let v = t * 3; v < t * 3 + 3; v++) {
            g.corners.push(v);
            for (let a = 0; a < 3; a++) { const p = position.getComponent(v, a); g.lo[a] = Math.min(g.lo[a], p); g.hi[a] = Math.max(g.hi[a], p); g.rgb[a] += colour.getComponent(v, a); }
        }
    }
    const crack = new Uint8Array(n), pieces = [], seed = (tall * 13.7 + wide * 3.1) % 6.28;
    for (const g of groups.values()) {
        const [x0, y0, z0] = g.lo, [x1, y1, z1] = g.hi, size = [x1 - x0, y1 - y0, z1 - z0];
        // Standing clear above the ground floor, solid rather than a panel on a wall, and not a whole wing.
        if (y0 < Math.max(18, tall * 0.3) || Math.min(...size) < 3.5 || Math.max(size[0], size[2]) > wide * 0.4) continue;
        const x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2, u = x / wide * 6.5, w = z / wide * 6.5;
        const patch = 0.5 + 0.32 * Math.sin(u + seed) * Math.cos(w * 0.8 - seed * 1.7) + 0.14 * Math.sin(u * 2.3 - w * 1.9 + seed * 3);
        const at = patch - 0.16 * (y / tall) + 0.08 * (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1);
        if (at > 0.84) continue;                                          // this one outlasts the rest
        const breaks = Math.min(0.94, Math.max(0.3, 0.3 + at * 0.7)), mark = Math.round(breaks * 255), k = 3 / g.corners.length;
        for (const v of g.corners) crack[v] = mark;
        pieces.push({ at: mark / 255, x, y, z, size: Math.max(...size), colour: (Math.min(255, g.rgb[0] * k * 255) << 16) | (Math.min(255, g.rgb[1] * k * 255) << 8) | Math.min(255, g.rgb[2] * k * 255) });
    }
    // Effects stop and restart at the same damage threshold as their mount.
    for (const { first, end, vents } of assemblies) {
        const mark = first < end && crack[first * 3];
        if (mark) for (const vent of vents) vent[5] = mark / 255;
    }
    geometry.setAttribute('crack', new THREE.BufferAttribute(crack, 1, true));
    return pieces;
}

const typeOf = type => type === 'town-center' ? 'townCenter' : type;
const SIZES = { townCenter: [1260, 1020], house: [180, 156], barracks: [288, 244], archeryRange: [320, 262], stable: [330, 270], craftery: [284, 234], blacksmith: [268, 230], university: [322, 280], navy: [300, 250], defenseTower: [110, 110], shrine: [240, 220] };

// Storeys are high enough for the people who live in them: someone on foot stands 47 tall.
const RISE = { house: 1.25, blacksmith: 1.2, stable: 1.2, archeryRange: 1.2, craftery: 1.2, navy: 1.2, barracks: 1.14, university: 1.14, shrine: 1.14 };

export function buildingModel(building, people) {
    const type = typeOf(building.type), [w, h] = SIZES[type] || [building.width, building.height];
    const base = build(`${people}:${type}`, f => f.at(0, 0, 0, () => (peoples[people][type] || peoples[people].house)(f), { sy: RISE[type] || 1 }), { ground: 26, breaks: true });
    if (Math.abs(building.width - w) < 2 && Math.abs(building.height - h) < 2) return base;
    // Old saves and other maps may use different footprints.
    const key = `${people}:${type}:${building.width}:${building.height}`;
    if (!built.has(key)) {
        const sx = building.width / w, sz = building.height / h, sy = (sx + sz) / 2;
        const scaled = base.clone().scale(sx, sy, sz);
        // Geometry.scale moves positions but the pivot and cord lengths are
        // stored separately in the rim attribute, in sixteenths of a unit.
        const { make, rim } = scaled.attributes;
        for (let i = 0; i < make.count; i++) {
            const detail = make.getW(i);
            if (detail === DETAIL.turntable) {
                rim.setXY(i, 32768 + Math.round((rim.getX(i) - 32768) * sx), 32768 + Math.round((rim.getY(i) - 32768) * sz));
            } else if (detail === DETAIL.pendant) {
                rim.setX(i, Math.round(rim.getX(i) * sy));
                rim.setW(i, Math.max(1, Math.round(rim.getW(i) * sy)));
            }
        }
        // The mouths of chimneys, light sources and other attachments must
        // follow the same vertical scale as the masonry, even on narrow plots.
        const { vents, guests, pieces, triangles } = base.userData;
        scaled.userData = {
            triangles,
            vents: vents.map(([x, y, z, ...rest]) => [x * sx, y * sy, z * sz, ...rest]),
            guests: guests.map(g => ({ ...g, x: g.x * sx, y: g.y * sy, z: g.z * sz, s: g.s * Math.min(sx, sz) })),
            pieces: pieces.map(p => ({ ...p, x: p.x * sx, y: p.y * sy, z: p.z * sz, size: p.size * sy }))
        };
        scaled.computeBoundingBox();
        scaled.computeBoundingSphere();
        built.set(key, scaled);
    }
    return built.get(key);
}

export const buildingVents = (building, people) => buildingModel(building, people).userData.vents;
// Plants, animals, engines and statues that belong to a yard but have models of their own
export const buildingGuests = (building, people) => buildingModel(building, people).userData.guests;
export const wallModel = (length, depth, opening, people) => build(`${people}:wall:${Math.round(length)}:${depth}:${opening}`, f => peoples[people].wall(f, length, depth, opening), { breaks: true });
// Stonework under a wall that crosses a hollow. The wall's own base ends 30 below its foot.
export const wallFooting = (length, depth, opening, people) => build(`${people}:footing:${Math.round(length)}:${depth}:${opening}`, f => {
    const { stone } = peoples[people].palette, pier = (length - opening) / 2;
    f.use(stone, people === 'emirate' ? 'sandstone' : people === 'warlike-clan' ? 'rock' : 'masonry');
    for (const s of opening ? [-1, 1] : [0]) f.box(s * (opening + pier) / 2, -82, 0, opening ? pier : length + 1, 58, depth + 6);
});
// Stands where two sections meet at an angle and closes the corner.
export const wallCorner = people => build(`${people}:wallcorner`, f => {
    const p = peoples[people].palette, H = WALL_HEIGHT, iron = 0x484248, gold = 0xe6b457;
    if (people === 'warlike-clan') {
        f.ringOf(9, 17, i => {
            const h = H + 4 + Math.sin(i * Math.PI * 2 / 3) * 4;
            f.use(p.timber, 'logs', { jitter: 0.14 }).cyl(0, -30, 0, 6.6, h + 30, { seg: 7 });
            f.use(i % 2 ? 0xb98b5a : 0x976842, 'cedar').cone(0, h, 0, 6.6, 14, { seg: 7, smooth: false });
            f.use(iron, 'iron').cyl(0, h - 5, 0, 7, 4, { seg: 7 });
        });
        f.use(p.timber, 'logs').cyl(0, -30, 0, 15, H + 26, { seg: 8 });
        for (const y of [26, 78]) {
            f.use(0x563925, 'leather').cyl(0, y - 2, 0, 24.2, 9, { seg: 16 });
            for (const dy of [0, 4]) f.use(0xc69e67, 'cloth').cyl(0, y + dy, 0, 24.9, 2.5, { seg: 16, cap: false });
        }
        f.ringOf(4, 23, () => {
            f.use(iron, 'iron').beam([0, 56, 0], [3, 56, 0], 10.5, 10.5, 10);
            f.use(0xffffff, 'boards', { team: 0.72 }).beam([3, 56, 0], [4, 56, 0], 8.6, 8.6, 10);
            f.use(gold, 'bronze').beam([4, 56, 0], [6.8, 56, 0], 4, 1.6);
        });
        return;
    }
    const east = people === 'iron-host', desert = people === 'emirate', night = people === 'night-court';
    const surface = p.stoneSurface || (night ? 'ashlar' : 'masonry'), seg = desert ? 16 : 8;
    const trim = east ? 'cedar' : p.trimSurface || 'ashlar';
    f.use(p.stone, surface).cyl(0, -30, 0, 27, 46, { seg }).cyl(0, 14, 0, 24.5, H - 18, { seg });
    f.use(p.trim, trim).cyl(0, 14, 0, 26.6, 4, { seg }).cyl(0, H - 9, 0, 27.4, 5, { seg });
    // The jambs sit on the flats of the drum, clear of the vertical stone joints.
    f.ringOf(8, 24.5 * Math.cos(Math.PI / seg), () => {
        f.use(0x211c22, 'iron').box(0.35, 63, 0, 1.1, 21, 4.6, { taperZ: 0.62 });
        f.use(p.trim, trim).box(0.8, 60, 0, 3.8, 3, 10).box(0.6, 84, 0, 3.4, 4, 9, { taperZ: 0.73 });
        f.use(east ? p.timber : p.stone, east ? 'logs' : surface).box(1.6, 91, 0, 7.6, 10, 6, { taper: 1.28 });
    }, Math.PI / seg);
    if (people === 'kingdom') {
        f.use(p.stone, surface).cyl(0, H - 4, 0, 27, 5, { seg });
        f.use(0x79695b, 'flagstone').cyl(0, H, 0, 19, 1.5, { seg });
        f.ringOf(8, 22, () => {
            f.use(p.stone, surface).box(0, H + 1, 0, 8, 11, 11);
            f.use(p.trim, 'limestone').box(0, H + 12, 0, 10, 3, 13, { taper: 0.78 });
        });
        f.use(p.timber, 'boards').box(0, H + 1.5, 0, 17, 1.2, 17);
        for (const z of [-5, 5]) f.use(iron, 'iron').box(0, H + 2.7, z, 17, 1, 2);
    } else if (desert) {
        f.use(0x287a61, 'glaze').cyl(0, H - 5, 0, 26, 7, { seg });
        f.use(p.gold, 'bronze').cyl(0, H + 1, 0, 26.5, 2, { seg });
        f.use(0x43836d, 'scales', { team: 0.21 }).lathe(0, H + 3, 0, [[24, 0], [23, 7], [18, 14], [9, 20], [0, 23]], { seg });
        f.use(gold, 'metal').lathe(0, H + 23, 0, [[8, 0], [2, 4], [4, 7], [0, 14]], { seg: 8 });
    } else if (east) {
        f.use(iron, 'iron').cyl(0, H - 5, 0, 32, 3, { seg });
        f.use(0x535862, 'tile').lathe(0, H - 3, 0, [[33, 0], [33, 3], [21, 7], [10, 14], [3, 21]], { seg, sharp: true });
        f.ringOf(8, 0, () => f.use(p.trim, 'cedar').curve([[2, H + 18, 0], [21, H + 4.7, 0], [34, H + 1, 0]], 1.6, 1.8, 4));
        f.use(p.gold, 'bronze').lathe(0, H + 16, 0, [[5, 0], [2, 5], [4, 8], [0, 14]], { seg });
    } else {
        f.use(p.stone, surface).cyl(0, H - 4, 0, 25, 6, { seg });
        f.use(0x292639, 'slate').lathe(0, H + 2, 0, [[27, 0], [26, 4], [16, 13], [3, 39], [0, 42]], { seg, sharp: true });
        f.use(0xa6a3b6, 'metal').cyl(0, H + 39, 0, 2, 12, { seg, r2: 0.1 });
        f.use(p.glow, 'glass', { glow: 0.85, detail: DETAIL.lantern }).ball(0, H + 42, 0, 3.6, { seg: 8, rings: 4 });
        f.ringOf(4, 22, () => {
            f.use(p.trim, 'ashlar').box(0, H - 5, 0, 6, 14, 6);
            f.use(0x272638, 'slate').cone(0, H + 9, 0, 5, 13, { seg: 4 });
        });
    }
});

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
            if (people === 'iron-host') for (let i = 0; i <= arches; i++) r.hung(f, -a + i * pitch, 46, s * (b - 5), 0);
        }
        for (let i = 0; i <= arches; i++) f.use(p.stone, surface).box(-a + i * pitch, -80, 0, pitch * 0.2, 84, width - 10);
    });
}

export function rubbleModel(w, d, people) {
    const p = peoples[people].palette, wooden = people === 'warlike-clan', wall = { kingdom: 'masonry', emirate: 'sandstone', 'iron-host': 'masonry', 'night-court': 'ashlar', 'warlike-clan': 'logs' }[people], block = wooden ? p.timber : p.stone;
    return build(`rubble:${people}:${Math.round(w)}:${Math.round(d)}`, f => {
        const size = Math.min(2.2, Math.max(0.6, Math.hypot(w, d) / 300)), any = (a, b) => a + f.random() * (b - a), spot = r => { const a = f.random() * 6.28, t = Math.sqrt(f.random()) * r; return [Math.cos(a) * t * w, Math.sin(a) * t * d]; };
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
