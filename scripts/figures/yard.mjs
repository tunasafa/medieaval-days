import { noise, fbm, soft, mix } from './clay.mjs';

// What stands about in the yards: straw training dummies, sheep and hens.
// Everything hangs on the one bone `body` unless a part is named below.

const { sin, cos, abs, max, PI } = Math, TAU = PI * 2;
const scaled = (c, k) => { c.rgb = c.rgb.map(v => v * k); }, rgb = hex => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => ((v / 255 + 0.055) / 1.055) ** 2.4);
const straw = (k = 1) => (x, y, z) => (noise(x * 2.1, y * 0.34, z * 2.1) - 0.45) * 0.9 * k, dry = (p, n, c) => scaled(c, 0.62 + noise(p[0] * 2.2, p[1] * 0.4, p[2] * 2.2) * 0.75);

export function yardThing(f, b, name, people) {
    f.bone(b.body); const all = () => [[b.body, 1]];
    if (name === 'dummy') {
        const wood = { kingdom: 0x7a5836, emirate: 0x9a6b3a, 'iron-host': 0x8d3226, 'night-court': 0x4a4250, 'warlike-clan': 0x5a4331 }[people];
        f.use(wood, 'logs').rod([[0, -3, 0], [0.3, 20, 0], [0, 46, 0]], [2.4, 2.2, 2], 9).rod([[-18, 30.4, 0], [0, 31, 0.2], [18, 30.2, 0]], [1.5, 1.7, 1.5], 8);
        for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; f.rod([[cos(a) * 12, -1.4, sin(a) * 12], [cos(a) * 1.4, 11, sin(a) * 1.4]], [1.3, 1.2], 7); }
        // A sack of straw on a post: chest, hips, arms tied at the wrists, a head of sackcloth.
        f.clay({ colour: 0xc9a45a, surface: 'thatch', cell: 0.6, tris: 1300, detail: straw(), paint: dry }, c => {
            c.orb(b.body, [0, 30, 0.4], [7.4, 7, 5.6], { k: 3 }).orb(b.body, [0, 20.6, 0.4], [6.4, 5.6, 5.2], { k: 2.6 }).limb(b.body, [0, 18, 0.4], [0, 12.4, 0.6], 6.4, 7.6, { k: 2 });
            for (const m of [-1, 1]) c.limb(b.body, [m * 6, 32.4, 0.2], [m * 15, 30.6, 0.4], 3.1, 2.4, { k: 2 }).orb(b.body, [m * 17.6, 30.4, 0.4], [2.4, 3.2, 2.8], { k: 0.8 });
        });
        f.clay({ colour: 0xcdb48a, surface: 'cloth', cell: 0.46, tris: 620, detail: (x, y, z) => (fbm(x * 0.5, y * 0.7, z * 0.5) - 0.5) * 0.8, paint: (p, n, c) => scaled(c, 0.75 + fbm(p[0] * 0.4, p[1] * 0.4, p[2] * 0.4) * 0.45) }, c => c.orb(b.body, [0, 43.6, 0.3], [4.6, 5.4, 4.7]).orb(b.body, [0.6, 49, 0], [1.6, 1.7, 1.5], { k: 1.6 }).orb(b.body, [0, 38.6, 0.2], [2.6, 1.6, 2.6], { k: 1.4 }));
        const cord = (y, r, rz = r, turns = 2) => { f.use(0x8a6b41, 'cloth'); for (let t = 0; t < turns; t++) f.rod(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * TAU; return [cos(a) * r, y + t * 1.1 + sin(a * 2) * 0.2, 0.4 + sin(a) * rz]; }), 0.55, 5); };
        cord(24, 6.4, 5.5); cord(39, 2.7, 2.7); for (const m of [-1, 1]) f.use(0x8a6b41, 'cloth').rod(Array.from({ length: 11 }, (_, i) => { const a = i / 10 * TAU; return [m * 14.8, 30.6 + cos(a) * 2.6, 0.4 + sin(a) * 2.6]; }), 0.5, 5);
        // Tabard in the colour of the owner, and a target painted over the heart
        f.sheet({ colour: 0xffffff, surface: 'cloth', team: 1, nu: 14, nv: 12, thick: 0.4, hue: (u, v) => { const d = Math.hypot((u - 0.5) * 11, (v - 0.36) * 16); return d < 1.1 ? [[0.62, 0.1, 0.05], 0] : d < 2.5 ? [[0.8, 0.76, 0.66], 0] : d < 3.8 ? [[0.62, 0.1, 0.05], 0] : [[0.86, 0.86, 0.86], 1]; } }, (u, v) => { const x = (u - 0.5) * 11, y = 36.4 - v * 18; return [x, y, 6.5 - x * x * 0.055 - abs(v - 0.28) * 2.2 + sin(u * 11) * v * 0.6 + (v > 0.6 ? (v - 0.6) * 4 : 0)]; }, all);
        // Painted face, wooden sword, battered shield
        f.use(0x2a1d16, 'plain'); for (const m of [-1, 1]) for (const q of [-1, 1]) f.rod([[m * 1.7 - q * 0.8, 45.4, 4.65], [m * 1.7 + q * 0.8, 43.8, 4.75]], 0.32, 4); f.rod([[-1.6, 41.3, 4.4], [0, 40.9, 4.7], [1.6, 41.4, 4.4]], 0.32, 4);
        f.use(0xa57f4e, 'planks').rod([[-17.4, 25, 0.6], [-17.8, 33, 1.4], [-18.4, 53, 3]], [0.8, 1.1, 0.5], 6).rod([[-21, 33.4, 1.4], [-14.6, 33.2, 1.4]], 0.7, 6);
        f.at(17.4, 29.6, 4.4, () => { f.use(0x8a6238, 'planks').spin(0, 0, 0, [[0, -0.8], [7.4, -0.8], [7.6, 0.2], [5, 1.5], [2, 2.1], [0, 2.2]], { seg: 22 }).use(0x6d737b, 'metal').spin(0, 0, 0, [[7.1, -1.1], [7.9, -0.7], [7.9, 0.7], [7.1, 0.9]], { seg: 22 }).spin(0, 1.8, 0, [[2.2, 0], [1.7, 1.5], [0, 2.2]], { seg: 14 }); for (const a of [0.4, 2.2, 4.1]) f.use(0x3b2a1c, 'plain').rod([[cos(a) * 2.8, 1.9, sin(a) * 2.8], [cos(a + 0.5) * 6, 1.2, sin(a + 0.5) * 6]], 0.22, 4); }, { rx: PI / 2 - 0.12 });
    } else if (name === 'sheep') {
        const curls = (x, y, z) => (noise(x * 0.95, y * 0.95, z * 0.95) - 0.4) * 1.9 + (noise(x * 2, y * 2, z * 2) - 0.5) * 0.5;
        f.clay({ colour: 0xe9e1d0, surface: 'fur', cell: 0.5, tris: 2000, detail: curls, paint: (p, n, c) => scaled(c, 0.62 + noise(p[0] * 0.95, p[1] * 0.95, p[2] * 0.95) * 0.55 - soft(10, 5, p[1]) * 0.18) }, c => c.orb(b.body, [0, 13.4, 1.6], [5.4, 5.8, 8.4], { k: 2 }).orb(b.body, [0, 13.2, -4.6], [5.6, 5.8, 6], { k: 2 }).orb(b.body, [0, 12, -11.2], [1.6, 2.8, 1.5], { k: 0.8 }));
        for (const m of [-1, 1]) for (const z of [5.4, -6.4]) { f.clay({ colour: 0x3b322c, surface: 'fur', cell: 0.36, tris: 170 }, c => c.limb(b.body, [m * 2.8, 9.6, z], [m * 2.9, 5, z + (z < 0 ? -0.6 : 0.2)], 1.7, 0.95).limb(b.body, [m * 2.9, 5, z + (z < 0 ? -0.6 : 0.2)], [m * 2.9, 0.8, z], 0.95, 0.85)); f.use(0x1d1815, 'plain').rod([[m * 2.9, -0.2, z + 0.2], [m * 2.9, 1.3, z]], [1.15, 0.95], 7); }
        f.clay({ colour: 0x473c34, surface: 'fur', cell: 0.3, tris: 620, paint: (p, n, c) => scaled(c, 0.85 + noise(p[0], p[1], p[2]) * 0.3) }, c => { c.limb(b.head, [0, 16, 8.4], [0, 17.6, 12.6], 3.1, 2.7, { k: 1.4 }).limb(b.head, [0, 17.4, 13], [0, 14.6, 17.6], 2.6, 1.7, { k: 1.2, sx: 0.86 }); for (const m of [-1, 1]) c.limb(b.head, [m * 2.2, 18.2, 12.6], [m * 5.4, 17, 12], 0.95, 0.7, { k: 0.5 }); });
        f.clay({ colour: 0xe9e1d0, surface: 'fur', cell: 0.42, tris: 260, detail: curls, paint: (p, n, c) => scaled(c, 0.75 + noise(p[0] * 0.95, p[1] * 0.95, p[2] * 0.95) * 0.4) }, c => c.orb(b.head, [0, 20, 12], [2.2, 1.4, 2]));
        f.bone(b.head).use(0x0d0b0a, 'plain'); for (const m of [-1, 1]) f.ball(m * 2, 17.2, 14.6, 0.44, { seg: 7 });
    } else {
        f.clay({ colour: 0xb5793c, surface: 'plain', cell: 0.26, tris: 900, blend: 0.5, detail: (x, y, z) => (noise(x * 2.2, y * 1.6, z * 2.2) - 0.5) * 0.35, paint: (p, n, c) => { scaled(c, 0.65 + noise(p[0] * 2, p[1] * 2, p[2] * 2) * 0.7); if (p[2] < -3) c.rgb = rgb(0x2d2a2b); } }, c => c.orb(b.body, [0, 4.6, 0], [2.2, 2.3, 3.2]).limb(b.body, [0, 5, -2.2], [0, 8, -5], 1.6, 0.9, { k: 1 }).limb(b.head, [0, 5.4, 2], [0, 8.4, 3], 1.4, 0.85, { k: 0.8 }).orb(b.head, [0, 9, 3.3], [0.95, 1, 1.05], { k: 0.5 }));
        f.bone(b.head).use(0xc43a2c, 'plain').rod([[0, 10, 2.5], [0, 10.7, 3.2], [0, 10.1, 4]], [0.3, 0.5, 0.25], 6).rod([[0, 8.6, 4.1], [0, 7.7, 4.2]], [0.3, 0.35], 5).use(0xd9973a, 'plain').rod([[0, 9, 4], [0, 8.8, 5.3]], [0.42, 0.05], 6).use(0x0d0b0a, 'plain').ball(0.8, 9.3, 3.7, 0.2, { seg: 5 }).ball(-0.8, 9.3, 3.7, 0.2, { seg: 5 });
        f.bone(b.body).use(0xd9973a, 'plain'); for (const m of [-1, 1]) { f.rod([[m * 0.9, 2.8, 0.2], [m * 1, 0.4, 0.3]], 0.24, 5); for (const k of [-0.5, 0, 0.5]) f.rod([[m * 1, 0.35, 0.3], [m * 1 + k, 0.1, 1.4]], 0.16, 4); }
    }
}
