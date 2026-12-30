// A free village (js/villages.js): round houses of wattle under tall straw caps, set about an old bell
// frame. Its banner takes the colour of the kingdom it trusts.
import { build } from './architecture.mjs';
import { well, barrel, hay, logPile, garden, tree, beast, crate } from './props.mjs';

const { PI, cos, sin } = Math;
const FOLK = { stone: 0x8d8674, timber: 0x6b5138, roof: 0xb79a5c, roofSurface: 'thatch', trim: 0xa89c80, cloth: 0xffffff, door: 0x6d4a2c, fence: 'wattle' };
function roundHouse(f, x, z, r, turn, chimney) {
    f.at(x, 0, z, () => {
        f.use(FOLK.stone, 'masonry').cyl(0, -10, 0, r + 4, 20, { seg: 16 }).use(0xd8c39a, 'adobe').cyl(0, 8, 0, r, 36, { seg: 16 });
        f.use(FOLK.timber, 'logs'); for (let i = 0; i < 9; i++) { const a = PI / 2 + PI / 9 + i * 2 * PI / 9; f.beam([cos(a) * (r + 1), 4, sin(a) * (r + 1)], [cos(a) * (r + 1), 45, sin(a) * (r + 1)], 2.4, 2.4, 6); }
        // The cap, in three thick coats of straw, tied at the top
        f.use(0xa98b4e, 'thatch').lathe(0, 38, 0, [[r + 17, -6], [r + 18, 0], [r * 0.72, 30], [r * 0.7, 26]], { seg: 20 }).use(FOLK.roof, 'thatch').lathe(0, 38, 0, [[r * 0.84, 22], [r * 0.84, 28], [r * 0.38, 58], [r * 0.36, 54]], { seg: 20 });
        f.use(0xc7ab6c, 'thatch').lathe(0, 38, 0, [[r * 0.5, 48], [r * 0.5, 54], [r * 0.12, 86], [0, 92]], { seg: 16 }).use(FOLK.timber, 'logs').cyl(0, 118, 0, r * 0.18, 4, { seg: 10 });
        f.use(0x4a3524, 'logs').box(-13, -2, r, 5, 40, 8).box(13, -2, r, 5, 40, 8).box(0, 36, r, 33, 5, 10).use(FOLK.door, 'planks').box(0, 0, r - 1, 22, 37, 5);
        f.at(0, 0, 0, () => f.use(0x4a3524, 'logs').box(0, 17, r - 1, 17, 15, 6).use(0xffc36a, 'glass', { glow: 0.55 }).box(0, 19, r + 1, 11, 10, 4), { ry: 0.85 });
        if (chimney) f.use(FOLK.stone, 'masonry').box(-r * 0.62, 20, -r * 0.5, 14, 74, 14, { taper: 0.9 }).vent(-r * 0.62, 98, -r * 0.5, 'smoke', 4);
    }, { ry: turn });
}
export const villageModel = () => build('village:free', f => {
    f.use(0x8b7650, 'dirt').cyl(0, -8, 8, 150, 10, { r2: 146, seg: 22 });
    roundHouse(f, -108, -44, 46, 0.45, true); roundHouse(f, 12, -84, 52, 0, true); roundHouse(f, 122, -30, 42, -0.6, false); roundHouse(f, -126, 70, 36, 1.1, false);
    // The bell, between two leaning posts
    f.use(FOLK.timber, 'logs').beam([-2, -4, 22], [8, 78, 22], 5, 4, 8).beam([46, -4, 22], [36, 78, 22], 5, 4, 8).beam([-6, 76, 22], [50, 76, 22], 4.4, 4.4, 8);
    f.use(0xb08a42, 'bronze').lathe(22, 44, 22, [[13, 0], [11, 4], [8, 16], [5, 23], [0, 26]], { seg: 14 }).cyl(22, 38, 22, 2.4, 8, { seg: 7 }).use(FOLK.roof, 'thatch').gable(22, 80, 22, 66, 18, 26, { over: 5, thick: 5 });
    // The banner of a friend
    f.use(FOLK.timber, 'logs').cyl(86, -4, 60, 3, 128, { seg: 8 }).cyl(86, 124, 60, 4.4, 5, { seg: 8 }).use(0xffffff, 'cloth', { team: 1 }).box(103, 74, 60, 32, 44, 1.6).use(FOLK.timber, 'logs').box(103, 118, 60, 36, 3, 3);
    well(f, -42, 42, FOLK); hay(f, 160, 44, 18, 0.3); barrel(f, -60, -8); barrel(f, -48, -14); crate(f, 70, -46, 0, 14); logPile(f, 60, -112, 40, 0.2, 3);
    garden(f, -30, 112, 76, 38, [0x5d8236, 0x7a9a3e, 0xc8a040]); tree(f, 168, -92, 'round', 1); tree(f, -176, 6, 'round', 0.9);
    beast(f, 42, 84, 'sheep', 0.6); beast(f, 66, 98, 'sheep', 2.2); beast(f, 8, 66, 'hen', 1); beast(f, 0, 78, 'hen', 3);
});

// The Moot Hill (js/goals.js): a stepped stone where a great pole stands. Whoever holds the hill flies
// their colours from it. The stones about it are set one by one, so that they follow the ground.
export const mootModel = () => build('moot:pole', f => {
    f.use(0x857f70, 'masonry').cyl(0, -14, 0, 62, 22, { r2: 58, seg: 12 }).use(0x989180, 'masonry').cyl(0, 8, 0, 44, 11, { r2: 41, seg: 12 }).use(0xa79f8c, 'masonry').cyl(0, 19, 0, 27, 12, { r2: 24, seg: 10 });
    f.use(0x54402c, 'logs').cyl(0, 28, 0, 6.5, 226, { r2: 4, seg: 10 });
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; f.beam([cos(a) * 25, 27, sin(a) * 25], [cos(a) * 4, 74, sin(a) * 4], 4.5, 4.5, 6); }
    f.use(0xb08a42, 'bronze').cyl(0, 74, 0, 8, 5, { seg: 10 }).cyl(0, 196, 0, 6.6, 4, { seg: 10 }).lathe(0, 252, 0, [[4, 0], [10, 7], [10, 12], [3, 20], [0, 30]], { seg: 12 });
    // A long two-tailed banner hangs from the yard, a short one streams above it
    f.use(0x54402c, 'logs').beam([-44, 214, 0], [44, 214, 0], 4, 4, 7);
    f.use(0xffffff, 'cloth', { team: 1 }).box(-22, 122, 5, 32, 90, 1.8).box(22, 122, 5, 32, 90, 1.8).box(-30, 104, 5, 15, 19, 1.8).box(30, 104, 5, 15, 19, 1.8).box(22, 232, 0, 38, 15, 1.6);
    f.use(0xe9dcb8, 'cloth').box(-22, 158, 6.6, 32, 5, 1).box(22, 158, 6.6, 32, 5, 1).box(-22, 140, 6.6, 32, 3, 1).box(22, 140, 6.6, 32, 3, 1);
    // A horn on a rest, to call the people
    f.use(0x54402c, 'logs').cyl(34, 16, 30, 2.4, 26, { seg: 6 }).use(0xd8c39a, 'adobe').beam([24, 44, 24], [44, 39, 36], 4, 4, 6).use(0xb08a42, 'bronze').beam([44, 39, 36], [50, 38, 40], 6, 6, 8);
});
export const mootStone = () => build('moot:stone', f => {
    f.use(0x8b8474, 'masonry').box(0, -16, 0, 40, 30, 26, { taper: 0.82 }).use(0x77805c, 'thatch').box(-4, 13, -2, 24, 2.4, 15, { taper: 0.7 });
});
