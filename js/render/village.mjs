// A free village (js/villages.js): round houses of wattle under tall straw caps, set about an old bell
// frame. Its banner takes the colour of the kingdom it trusts.
import { build } from './architecture.mjs';
import { well, barrel, hay, logPile, garden, tree, beast, crate, pennant, signalLamp } from './props.mjs';
import { sash } from './ornament.mjs';
import { DETAIL } from './surfaces.mjs';

const { PI, cos, sin } = Math;
const SIDES = [-1, 1], BRASS = 0xd7a64e, ROPE = 0xd0b27a, IRON = 0x484145;
const FOLK = { stone: 0x8d8674, timber: 0x6b5138, roof: 0xb79a5c, roofSurface: 'thatch', trim: 0xa89c80, cloth: 0xffffff, door: 0x6d4a2c, fence: 'wattle' };
// A woven standard with a diamond and a forked hem. Work the pattern
// into the cloth itself so both faces keep their embroidery as they billow.
function standard(f, x, top, z, width, length) {
    const point = (i, t) => {
        const u = i / 10;
        const notch = Math.max(0, t - 0.7) * (1 - 2 * Math.abs(u - 0.5)) * 0.62;
        return [x + width * (u - 0.5), top - length * (t - notch), z + sin(4 * PI * u + 2 * t) * (0.65 + t * 1.6)];
    };
    f.drape(DETAIL.banner, x - width / 2, top, width, length, () => {
        const field = () => f.use(0xffffff, 'damask', { team: 1, jitter: 0 });
        const gold = () => f.use(BRASS, 'cloth', { jitter: 0.03 });
        const silk = () => f.use(0xffe6ac, 'cloth', { jitter: 0.02 });
        const diamond = r => r < 2 ? gold() : r === 3 ? silk() : field();
        const grid = Array.from({ length: 21 }, (_, j) => Array.from({ length: 11 }, (_, i) => point(i, j / 20)));
        for (let j = 0; j < 20; j++) for (let i = 0; i < 10; i++) {
            // Split cells on the diagonal running along the diamond's edge.
            const r = Math.abs(i - 4.5) + Math.abs(j - 7.5);
            if (r <= 4) {
                const x = i < 5 ? i + 1 : i, y = j < 8 ? j + 1 : j;
                const u = i < 5 ? i : i + 1, v = j < 8 ? j : j + 1;
                const a = grid[y][x], b = grid[y][u], c = grid[v][u], d = grid[v][x];
                diamond(r - 1).tri(a, b, d).tri(a, d, b);
                diamond(r).tri(c, b, d).tri(c, d, b);
            } else {
                if (j === 1 || j === 14) silk();
                else if (j === 19 || j === 16 || !i || i === 9) gold();
                else field();
                f.quad(grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1], grid[j][i], true);
            }
        }
    });
    for (const k of [-0.4, 0, 0.4]) {
        f.use(0x71442b, 'leather').box(x + k * width, top - 2, z - 2, 2.8, 8, 5);
        f.use(BRASS, 'bronze').beam([x + k * width, top, z], [x + k * width, top, z + 1.9], 1.2);
    }
}

function roundHouse(f, x, z, r, turn, chimney) {
    f.at(x, 0, z, () => {
        f.use(FOLK.stone, 'masonry').cyl(0, -10, 0, r + 4, 20, { seg: 16 }).use(0xd8c39a, 'adobe').cyl(0, 8, 0, r, 36, { seg: 16 });
        f.use(FOLK.timber, 'logs'); for (let i = 0; i < 9; i++) { const a = PI / 2 + PI / 9 + i * 2 * PI / 9; f.beam([cos(a) * (r + 1), 4, sin(a) * (r + 1)], [cos(a) * (r + 1), 45, sin(a) * (r + 1)], 2.4, 2.4, 6); }
        // Tied bundles overhang a dark eave. Short reed ends break up the cut edge.
        const straw = r > 48 ? 0xc3a571 : r < 40 ? 0x99713e : 0xb68b50;
        f.use(0x583929, 'logs').cyl(0, 35, 0, r + 10, 4, { seg: 20, bottom: true });
        const course = (y, foot, crown, h, tone) => {
            f.use(tone, 'thatch').lathe(0, y, 0, [[foot - 7, 0], [foot, 0], [foot, 5], [crown, h]], { seg: 20, sharp: true });
            for (let i = 0; i < 20; i++) {
                const a = i * PI / 10, drop = 1.6 + f.random() * 3;
                f.use(tone, 'thatch', { jitter: 0.13 }).beam([foot * cos(a), y - drop, foot * sin(a)], [(foot - 2) * cos(a), y + 7, (foot - 2) * sin(a)], 1.8, 1, 4);
            }
        };
        course(35, r + 15, r * 0.66, 32, straw);
        course(61, r * 0.85, r * 0.36, 34, FOLK.roof);
        course(88, r * 0.51, 4, 36, straw);
        // Long, forked hazel spars pin down the ridges of the thatch.
        for (let i = 0; i < 10; i++) {
            const a = i * PI / 5, pt = (rad, h) => [rad * cos(a), h, rad * sin(a)];
            f.use(0x825c33, 'logs').curve([pt(r * 0.52, 94), pt(r * 0.19, 118), pt(1, 127), pt(-7, 136)], 1.15, 0.8, 5);
        }
        f.use(0x74472e, 'logs').cyl(0, 116, 0, r * 0.23 + 1, 9, { r2: 6, seg: 10 });
        f.use(ROPE, 'cloth').cyl(0, 118, 0, r * 0.22 + 1, 2.8, { r2: r * 0.2 + 1, seg: 10 });
        f.use(0x4a3524, 'logs').box(-13, -2, r, 5, 40, 8).box(13, -2, r, 5, 40, 8).box(0, 34, r, 33, 5, 10);
        f.use(FOLK.door, 'boards').box(0, 3, r, 22, 32, 5);
        for (const y of [10, 28]) f.use(IRON, 'iron').box(-4, y, r + 3, 18, 2.5, 1.4);
        f.use(BRASS, 'bronze').ball(7, 18, r + 3.4, 1.6, { seg: 6, rings: 4 });
        f.use(0xb1a491, 'ashlar').box(0, 0, r + 9, 29, 5, 13);
        for (const s of SIDES) f.at(0, 0, 0, () => {
            sash(f, 0, 16, r + 0.6, 13, 14, FOLK.timber, 0xffc478, { cross: true });
            for (const dx of SIDES) f.use(chimney ? 0x54766a : 0x96432c, 'boards').box(dx * 11.6, 15, r - 1.5, 6, 16, 2);
        }, { ry: s * PI * 4 / 9 });
        if (chimney) {
            const cx = -r * 0.62, cz = -r * 0.5;
            f.use(FOLK.stone, 'masonry').box(cx, 20, cz, 14, 74, 14, { taper: 0.9 });
            f.use(0xb9a687, 'ashlar').box(cx, 89, cz, 16, 5, 16).use(0x382a23, 'iron').box(cx, 94, cz, 10, 0.8, 10).vent(cx, 98, cz, 'smoke', 4);
        }
    }, { ry: turn });
}
export const villageModel = () => build('village:free', f => {
    f.use(0x8b7650, 'dirt').cyl(0, -8, 8, 150, 10, { r2: 146, seg: 22 });
    roundHouse(f, -108, -44, 46, 0.45, true); roundHouse(f, 12, -84, 52, 0, true); roundHouse(f, 122, -30, 42, -0.6, false); roundHouse(f, -126, 70, 36, 1.1, false);
    // The bell, between two leaning posts
    f.use(FOLK.timber, 'logs').beam([-2, -4, 22], [8, 78, 22], 5, 4, 8).beam([46, -4, 22], [36, 78, 22], 5, 4, 8).beam([-6, 76, 22], [50, 76, 22], 4.4, 4.4, 8);
    f.use(0x704734, 'boards').gable(22, 80, 22, 66, 18, 26, { over: 5, thick: 5 });
    f.use(0x577574, 'shingle').gable(22, 82, 22, 67, 19, 27, { over: 7, thick: 4 });
    f.use(0x9b713a, 'bronze').lathe(22, 42, 22, [[10, 4], [12, 0], [14, 0], [14, 3], [11, 6], [8, 18], [8, 22], [4, 25], [0, 26]], { seg: 16 });
    f.use(BRASS, 'bronze').cyl(22, 44, 22, 14.4, 2, { seg: 16 }).cyl(22, 59, 22, 9.2, 1.8, { seg: 16 });
    f.use(IRON, 'iron').cyl(22, 38, 22, 1.6, 40, { seg: 7 }).ball(22, 38, 22, 3.3, { seg: 7, rings: 4 });
    f.use(ROPE, 'cloth').curve([[22, 37, 22], [24, 21, 28], [20, 13, 30]], 0.9);
    for (const s of SIDES) {
        f.use(0xa88054, 'planks').bar([22 + s * 16, 57, 22], [22 + s * 28, 76, 22], 4);
        f.use(FOLK.stone, 'ashlar').box(22 + s * 23, -4, 22, 15, 15, 15, { taper: 0.8 });
        f.use(BRASS, 'bronze').beam([22 + s * 25, 76, 22], [22 + s * 29, 76, 22], 5.3);
    }
    // A woven sign shows the colour of the village's ally.
    f.use(FOLK.timber, 'logs').cyl(86, -4, 60, 3, 128, { seg: 8 }).beam([82, 118, 60], [124, 118, 60], 2.4);
    f.use(BRASS, 'bronze').lathe(86, 122, 60, [[3, 0], [5, 3], [4, 6], [0, 12]], { seg: 8 });
    standard(f, 105, 115, 62, 29, 60);
    signalLamp(f, 86, 50, 60, { s: 0.76 });
    // The worn path from the bell to the gardens.
    for (let i = 0; i < 8; i++) for (const s of SIDES) {
        const x = 22 + s * 6 + sin(i) * 2;
        f.use(0xbba889, 'flagstone', { jitter: 0.12 }).box(x, -1, 39 + i * 12 + s * 1.5, 11, 3.8, 10, { taper: 0.85 });
    }
    well(f, -42, 42, FOLK); hay(f, 160, 44, 18, 0.3); barrel(f, -60, -8); barrel(f, -48, -14); crate(f, 70, -46, 0, 14); logPile(f, 60, -112, 40, 0.2, 3);
    garden(f, -30, 112, 76, 38, [0x5d8236, 0x7a9a3e, 0xc8a040]); tree(f, 168, -92, 'round', 1); tree(f, -176, 6, 'round', 0.9);
    beast(f, 42, 84, 'sheep', 0.6); beast(f, 66, 98, 'sheep', 2.2); beast(f, 8, 66, 'hen', 1); beast(f, 0, 78, 'hen', 3);
});

// The Moot Hill (js/goals.js): a stepped stone where a great pole stands. Whoever holds the hill flies
// their colours from it. The stones about it are set one by one, so that they follow the ground.
export const mootModel = () => build('moot:pole', f => {
    // Three courses of fitted stone with projecting nosings and inset bronze markers.
    for (const [r, y, h, count] of [[61, -14, 22, 16], [44, 8, 11, 12], [27, 19, 12, 10]]) {
        f.use(0x605b52, 'masonry').cyl(0, y, 0, r - 2, h - 1, { seg: count * 2 });
        for (let i = 0; i < count; i++) {
            const a = i * 2 * PI / count;
            f.use(i % 3 ? 0xb4a995 : 0x979182, 'ashlar').cyl(0, y, 0, r, h, { from: a, arc: 2 * PI / count - 0.012, seg: 3, r2: r - 1 });
        }
        f.use(0xd0c5a6, 'limestone').cyl(0, y + h - 3, 0, r + 0.4, 1.8, { seg: count * 2, cap: false });
    }
    for (let i = 0; i < 8; i++) f.at(0, 8.4, 0, () => {
        f.use(i % 2 ? 0x716c5c : BRASS, 'bronze').quad([0, 0, 45], [-5, 0, 50], [0, 0, 59], [5, 0, 50]);
    }, { ry: i * PI / 4 });
    f.use(FOLK.timber, 'logs').cyl(0, 28, 0, 6.5, 226, { r2: 4, seg: 10 });
    for (const y of [31, 78, 196, 218, 249]) {
        const r = y < 100 ? 8.4 : 6.5;
        f.use(IRON, 'iron').cyl(0, y, 0, r, 7, { seg: 12 }).use(BRASS, 'bronze').cyl(0, y + 2, 0, r + 0.4, 3, { seg: 12 });
    }
    for (let i = 0; i < 4; i++) f.at(0, 0, 0, () => {
        f.use(0x865534, 'boards').bar([0, 20, 32], [0, 76, 4], 7);
        f.use(IRON, 'iron').box(0, 19, 32, 11, 8, 12);
        f.use(BRASS, 'metal').beam([0, 23, 38], [0, 23, 40], 2);
        f.use(ROPE, 'cloth').beam([0, 38, 6], [0, 22, 29], 1.3);
    }, { ry: i * PI / 2 });
    f.use(BRASS, 'bronze').lathe(0, 252, 0, [[4, 0], [9, 4], [6, 8], [5, 14], [10, 17], [9, 23], [2, 27], [0, 36]], { seg: 10, sharp: true });
    f.use(0xffcb70, 'glass', { detail: DETAIL.lantern, glow: 0.85 }).cyl(0, 259, 0, 7.8, 9, { seg: 8 });
    pennant(f, 0, 219, 0, FOLK, 33, 2.05);
    f.use(0x694329, 'logs').beam([-50, 214, 0], [50, 214, 0], 4, 4, 8);
    for (const side of SIDES) {
        f.use(ROPE, 'cloth').beam([side * 3, 239, 0], [side * 45, 214, 0], 1.25);
        f.use(BRASS, 'bronze').beam([side * 44, 214, 0], [side * 51, 214, 0], 5.2, 4.4, 8);
        standard(f, side * 24, 211, 4, 34, 111);
    }
    // A flared ivory horn on an iron cradle, with brass lip and mouthpiece.
    f.at(26, 8, 43, () => {
        for (const x of [-10, 9]) f.use(IRON, 'iron').cyl(x, -6, 0, 2, x > 0 ? 21 : 26, { seg: 6 });
        f.use(0xf4dfae, 'ivory').curve([[-18, 27, 0], [-12, 21, 0], [-4, 18, 0], [5, 17, 0], [17, 19, 0]], 1.8, 7.5, 9);
        f.use(BRASS, 'bronze').beam([14, 18.5, 0], [18, 19.3, 0], 7.5, 8.6, 10).beam([-17, 26, 0], [-20, 29, 0], 2.3, 2.3);
        f.use(0x4e301e, 'leather').beam([17, 19, 0], [18.5, 19.4, 0], 6, 6.7, 10);
    }, { ry: -0.5 });
});
export const mootStone = () => build('moot:stone', f => {
    f.use(0x827c6f, 'rock').box(0, -16, 0, 40, 30, 26, { taper: 0.84, dx: 1.5 });
    f.use(0xa6a08b, 'ashlar').box(1.5, 13, 0, 35, 5, 23, { taper: 0.84 });
    f.use(0x787758, 'turf').ball(-6, 18, -2, 7, { sy: 0.23, sz: 0.86, seg: 7, rings: 3, flat: true, lump: 0.13 })
        .ball(-1, 18, -5, 4, { sy: 0.35, seg: 6, rings: 3, flat: true, lump: 0.12 });
    f.use(0x584e42, 'iron').bar([8, 18, -6], [3, 18, 0], 1.2).bar([3, 18, 0], [8, 18, 6], 1.2);
    for (const s of SIDES) {
        f.use(0x484337, 'iron').bar([s * 6, 5, 12.1], [0, 11, 11.6], 1.8).bar([s * 6, 5, 12.1], [0, -1, 12.8], 1.8);
    }
});
