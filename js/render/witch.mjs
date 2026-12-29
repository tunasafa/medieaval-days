// The witch's house (js/witch.js): a wrecked ship turned over for a roof, far from any water.
import { build } from './architecture.mjs';
import { boatHull, crate, campfire } from './props.mjs';

const { PI, cos, sin } = Math;
export const witchHouse = () => build('witch:house', f => {
    f.use(0x4c4a36, 'gravel').cyl(0, -10, 0, 104, 13, { r2: 92, seg: 18 });
    // Low walls of field stone, with gaps stopped by ship's planks
    for (let i = 0; i < 13; i++) {
        const a = -PI / 2 + (i + 1) * 2 * PI / 14 + PI, x = cos(a) * 66, z = -sin(a) * 34 * (sin(a) < 0 ? 1 : 0.95);
        if (z > 24 && Math.abs(x) < 20) continue;
        f.use(i % 3 ? 0x6d6a60 : 0x57544c, 'masonry', { jitter: 0.12 }).box(x, -4, z, 31, 40 + i % 4 * 3, 17, { taper: 0.9 });
    }
    f.use(0x4a3b2b, 'planks', { jitter: 0.14 }).box(0, -2, -4, 112, 38, 48);
    // The hull, keel up and a little aslant
    f.at(2, 92, -2, () => boatHull(f, 0, 0, 0, 212, 96, 56, 0x94805f), { rx: PI, rz: 0.07 });
    f.use(0x6b5236, 'logs').beam([-104, 84, -2], [100, 99, -2], 5, 4, 7);
    for (const [x, s] of [[-50, 1], [18, -1], [58, 1]]) f.use(0x6f7a3a, 'gravel').ball(x, 78, s * 20 - 2, 15, { sy: 0.4, seg: 9 });
    // Strakes: long planks lapped over the hull, one or two sprung loose
    for (const s of [-1, 1]) for (let j = 1; j < 5; j++) for (let i = 0; i < 7; i++) {
        const at = k => { const u = (k / 7 * 2 - 1) * 0.94, t = j / 5, w = 48 * Math.max(0.02, 1 - Math.abs(u) ** 2.6) ** 0.7, up = 56 * (1 + (u > 0 ? 0.4 : 0.2) * Math.abs(u) ** 3), side = t < 0.5 ? t * 1.64 : 0.82 + (t - 0.5) * 0.36; return [2 + u * 106, 93.5 + u * 7.4 - (56 * 0.35 * Math.abs(u) ** 3 * (1 - t) + up * t), -2 + s * (w * side + 1.2)]; };
        if ((i * 5 + j * 3 + s) % 13 === 0) continue;
        f.use((i + j) % 3 ? 0x7d6a4c : 0xa08a66, 'planks', { jitter: 0.1 }).bar(at(i), at(i + 1), 2.6, 3);
    }
    // Door, two small lit windows, and what hangs before them
    f.use(0x2c231b, 'logs'); for (const s of [-1, 1]) f.box(s * 16, -2, 42, 7, 47, 8); f.box(0, 42, 42, 46, 7, 10);
    f.use(0x3b2a4a, 'planks').box(0, -1, 38, 27, 43, 5).use(0xb79045, 'bronze').ball(8, 20, 41.5, 2.2, { seg: 7 });
    for (const x of [-42, 42]) f.use(0x2c231b, 'logs').box(x, 14, 34, 21, 19, 9).use(0xc79bff, 'glass', { glow: 0.8 }).box(x, 17, 37, 14, 13, 4);
    for (const [x, drop, hex] of [[-26, 16, 0xd9cfb4], [-32, 9, 0x8b5a3a], [27, 12, 0xb79045], [34, 20, 0xd9cfb4]]) f.use(0x2c231b, 'logs').beam([x, 46, 46], [x, 46 - drop, 46], 0.8, 0.8, 5).use(hex, 'bronze').ball(x, 44 - drop, 46, 3.1, { seg: 7, sy: 1.3 });
    // A crooked chimney through the planks
    f.use(0x5d574e, 'masonry').box(-34, 60, -16, 20, 50, 20, { taper: 0.9 }); f.at(-35, 108, -16, () => f.box(0, 0, 0, 16, 28, 16, { taper: 0.92 }), { rz: 0.17 }); f.use(0x3f3a34, 'ashlar').box(-40, 134, -16, 21, 5, 21).vent(-40, 141, -16, 'smoke', 5);
    // The mast lies where it fell, with the anchor nobody will need again
    f.use(0x6b5945, 'logs').beam([62, 2, 60], [116, 74, -40], 4.6, 3, 8).beam([84, 48, -22], [118, 36, 20], 2.4, 2, 6);
    f.at(-78, 0, 50, () => { f.use(0x3c3a3a, 'metal').beam([0, 0, 0], [6, 44, -4], 2.6, 2.4, 6).beam([-8, 38, -4], [20, 40, -4], 1.8, 1.8, 6); for (let i = 0; i < 6; i++) { const a = PI + i * PI / 6, b = a + PI / 6; f.beam([cos(a) * 17, 17 + sin(a) * 15, 0], [cos(b) * 17, 17 + sin(b) * 15, 0], 2.4, 2.4, 6); } }, { rz: 0.2 });
    campfire(f, 52, 62, 11, true); crate(f, -48, 0, 60, 13, 0x6d5236, 0.4);
    f.use(0x8a7a5c, 'ashlar'); for (let i = 0; i < 4; i++) f.box((i % 2 ? 7 : -6), -4, 56 + i * 13, 19, 6, 11);
});
