// The witch's house (js/witch.js): a wrecked ship turned over for a roof, far from any water.
import { build } from './architecture.mjs';
import { crate, campfire, signalLamp, barrel } from './props.mjs';
import { lancet, rose, raven } from './ornament.mjs';
import { DETAIL } from './surfaces.mjs';

const { PI, cos, sin } = Math;
const SIDES = [-1, 1], OAK = 0x52382a, IRON = 0x45424a, BRASS = 0xc89245;

// The keel, overlapping strakes, iron straps and nail heads all follow the
// same hull. A little sheer at either end gives the wreck its upturned profile.
function wreck(f) {
    const point = (u, t, side, lift = 0) => {
        const bow = Math.abs(u) ** 3, width = 48 * Math.max(0.025, 1 - Math.abs(u) ** 2.6) ** 0.7;
        const a = t * PI / 2;
        const drop = 56 * (1 - cos(a)) * (1 + (u > 0 ? 0.34 : 0.18) * bow);
        return [106 * u, -drop - 17 * bow * cos(a) + lift * cos(a), side * (width + lift) * sin(a)];
    };
    const plank = [0x77523e, 0x83624b, 0x8c6b50, 0x725440, 0x654636, 0x486766, 0x375955, 0x644833, 0x795b43, 0x53392b];
    for (let i = 0; i < 16; i++) {
        const u = i / 8 - 1, v = u + 0.125;
        f.use(OAK, 'logs').bar(point(u, 0, 1, 2), point(v, 0, 1, 2), 8);
        for (const s of SIDES) {
            for (let j = 0; j < plank.length; j++) {
                const lo = j / 10, hi = (j + 1) / 10;
                f.use(plank[j], 'boards', { jitter: 0.12 });
                f.quad(point(u, lo, s), point(v, lo, s), point(v, hi, s, 1.1), point(u, hi, s, 1.1), true);
                f.use(0x392b25, 'logs').quad(point(u, hi, s), point(u, hi, s, 1.1), point(v, hi, s, 1.1), point(v, hi, s), true);
            }
            f.use(OAK, 'logs').bar(point(u, 1, s), point(v, 1, s), 4.5);
        }
    }
    for (const u of [-0.875, -0.625, -0.25, 0.25, 0.625, 0.875]) {
        for (const s of SIDES) {
            f.use(IRON, 'iron').curve(Array.from({ length: 11 }, (_, i) => point(u, i / 10, s, 1.3)), 1.9, 2.2, 5);
            for (const t of [0.2, 0.5, 0.8]) f.use(BRASS, 'bronze').ball(...point(u, t, s, 3), 1.3, { seg: 5, rings: 3 });
        }
        f.use(IRON, 'iron').box(u * 106, -17 * Math.abs(u) ** 3 - 1, 0, 4.5, 8, 10);
    }
    // Patches of lichen flatten against the boards, trailing down the sides.
    for (const [u, t, s] of [[-0.48, 0.28, 1], [0.51, 0.43, 1], [0.12, 0.35, -1], [-0.74, 0.58, -1]]) {
        for (let i = 0; i < 9; i++) {
            const v = t + i * 0.029, along = u + sin(i * 2.4) * 0.05;
            f.at(...point(along, v, s, 1.1), () => {
                f.use(i % 2 ? 0x728348 : 0x556738, 'turf').ball(0, 0, 0, 7 - i * 0.52, { sy: 0.31, sz: 1.4, seg: 6, rings: 3, lump: 0.14 });
            }, { rx: s * v * PI / 2 });
        }
    }
}

function porch(f) {
    f.use(OAK, 'logs').box(0, 39, 44, 49, 5, 24).gableWall(0, 44, 41, 47, 31, 24, { turn: true });
    f.use(0x443650, 'slate').gable(0, 44, 41, 47, 31, 24, { turn: true, over: 5, thick: 3 });
    for (const s of SIDES) {
        f.use(0x94684a, 'boards').bar([s * 28, 39, 58], [0, 77, 58], 4.6);
        f.use(BRASS, 'bronze').bar([s * 25, 40, 60], [0, 74, 60], 1.2);
        f.use(OAK, 'logs').box(s * 17, -2, 49, 6, 48, 7);
        for (const y of [6, 34]) f.use(IRON, 'iron').box(s * 17, y, 49, 7.4, 4, 8);
        const x = s * 27;
        f.suspend(x, 41, 58, 18, 8, () => {
            f.use(IRON, 'metal').cyl(x, 30, 58, 0.6, 11, { seg: 5 });
            signalLamp(f, x, 20, 58, { s: 0.54, light: 0xe9a5ff });
        });
    }
    rose(f, 0, 54, 53.8, 7.6, BRASS, 0xd8adff, { glass: 'moon', rim: 1.8 });
    f.use(0x3f2547, 'boards').box(0, -1, 44, 29, 41, 5);
    for (const y of [9, 30]) f.use(IRON, 'iron').box(-6, y, 47, 17, 3, 1.6).use(BRASS, 'metal').ball(2, y + 1.5, 48, 1.55, { seg: 6, rings: 3 });
    f.use(BRASS, 'bronze').ball(9, 20, 48, 2.2, { seg: 7 });
    f.use(0x82766d, 'ashlar').box(0, -2, 52, 33, 6, 14);
    raven(f, 0, 77, 57, 0.84, 1.35);
}

export const witchHouse = () => build('witch:house', f => {
    f.use(0x776451, 'dirt').cyl(0, -10, 0, 104, 12, { r2: 92, seg: 18 });
    // Low walls of field stone, with gaps stopped by ship's planks
    for (let i = 0; i < 13; i++) {
        const a = -PI / 2 + (i + 1) * 2 * PI / 14 + PI, x = cos(a) * 66, z = -sin(a) * 34 * (sin(a) < 0 ? 1 : 0.95);
        if (z > 24 && Math.abs(x) < 20) continue;
        f.use(i % 3 ? 0x6d6a60 : 0x57544c, 'masonry', { jitter: 0.12 }).box(x, -4, z, 31, 40 + i % 4 * 3, 17, { taper: 0.9 });
    }
    f.use(0x4a3b2b, 'planks', { jitter: 0.14 }).box(0, -2, -4, 112, 38, 48);
    f.at(2, 92, -2, () => wreck(f), { rz: 0.07 });
    porch(f);
    for (const s of SIDES) {
        f.use(OAK, 'logs').box(s * 44, 9, 34, 24, 30, 11);
        lancet(f, s * 44, 12, 39.5, 14, 22, 0x866754, 0xcb93ff, { glow: 0.9, rim: 2, hood: false });
        f.at(s * 30, 0, -37, () => lancet(f, 0, 12, 4, 17, 24, 0x8c7c68, 0xbf8cf2), { ry: PI });
        // Bunches of herbs and strings of brass charms caught under the eaves.
        for (let i = 0; i < 3; i++) {
            const x = s * (33 + i * 5), y = 44 - (i % 2) * 5;
            f.suspend(x, 44, 45, 16, 10, () => {
                f.use(0xb39565, 'cloth').beam([x, 44, 45], [x, y - 16, 45], 0.65);
                f.use(i === 1 ? 0x9ca14d : 0xb27aa7, 'leaf').beam([x, y - 10, 45], [x + 1, y - 20, 45], 1, 2.6);
                f.use(BRASS, 'bronze').ball(x, y - 12, 45, 1.6, { seg: 6, rings: 3 });
            });
        }
    }
    // A crooked chimney through the planks
    f.use(0x5d574e, 'masonry').box(-34, 60, -16, 20, 50, 20, { taper: 0.9 }); f.at(-35, 108, -16, () => f.box(0, 0, 0, 16, 28, 16, { taper: 0.92 }), { rz: 0.17 }); f.use(0x3f3a34, 'ashlar').box(-40, 134, -16, 21, 5, 21).vent(-40, 141, -16, 'smoke', 5);
    for (const y of [100, 126]) f.use(IRON, 'iron').box(y === 100 ? -34 : -38, y, -16, 21, 4, 21);
    f.use(0x1f1b1a, 'iron').box(-40, 139, -16, 14, 0.6, 14);
    // The mast lies where it fell, with the anchor nobody will need again
    f.use(0x6b5945, 'logs').beam([62, 2, 60], [116, 74, -40], 4.6, 3, 8).beam([84, 48, -22], [118, 36, 20], 2.4, 2, 6);
    f.at(-78, 0, 50, () => { f.use(0x3c3a3a, 'metal').beam([0, 0, 0], [6, 44, -4], 2.6, 2.4, 6).beam([-8, 38, -4], [20, 40, -4], 1.8, 1.8, 6); for (let i = 0; i < 6; i++) { const a = PI + i * PI / 6, b = a + PI / 6; f.beam([cos(a) * 17, 17 + sin(a) * 15, 0], [cos(b) * 17, 17 + sin(b) * 15, 0], 2.4, 2.4, 6); } }, { rz: 0.2 });
    f.use(0xc0a673, 'cloth').beam([93, 43.3, 2.5], [96, 47.4, -3], 5.4);
    f.use(0x554263, 'damask');
    f.drape(DETAIL.banner, 92, 45, 26, 34, () => {
        const corner = (u, t) => [93 + u * 25 + sin(t * PI) * 2, 45 - 9 * u - t * (29 - u * 12 + sin(u * PI * 5) * 4), -5 + u * 25 + sin(u * PI * 3) * t * 3];
        for (let i = 0; i < 8; i++) for (const t of [0, 0.5]) f.quad(corner(i / 8, t), corner((i + 1) / 8, t), corner((i + 1) / 8, t + 0.5), corner(i / 8, t + 0.5), true);
    });
    campfire(f, 52, 62, 11, true); crate(f, -48, 0, 60, 13, 0x6d5236, 0.4);
    barrel(f, -63, 54, 7, 17);
    for (let i = 0; i < 3; i++) {
        const x = -51 + i * 4, h = i % 2 ? 7 : 5;
        f.use([0x719684, 0xb971cb, 0xd79353][i], 'glaze', { glow: 0.32 }).lathe(x, 13, 60, [[1.7, 0], [1.9, h * 0.48], [0.8, h * 0.69], [0.9, h]], { seg: 8 });
        f.use(0xb69460, 'logs').cyl(x, 13 + h, 60, 0.8, 1.2, { seg: 6 });
    }
    for (let i = 0; i < 4; i++) f.use(0x9a8d7a, 'ashlar').box(i % 2 ? 5 : -5, -4, 65 + i * 12, 21, 7, 11, { taper: 0.9 });
});
