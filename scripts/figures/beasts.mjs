import { BEASTS } from '../../js/render/rig.mjs';
import { noise, fbm, soft, mix, clamp01 } from './clay.mjs';

// Sculpted animals with their tack and armour. They face +z.

const { sin, cos, abs, max, min, hypot, PI, sqrt } = Math, TAU = PI * 2, GOLD = 0xe6a032, SIDES = [['R', -1], ['L', 1]];
const COATS = { horse: 0x7a4f33, camel: 0xc7a06a, boar: 0x54433a, wolf: 0x545966, bear: 0x67492f, elephant: 0x8f8781 };
const DARKS = { horse: 0x2a1f19, camel: 0x8f6d40, boar: 0x2b211c, wolf: 0x2e313a, bear: 0x3c2a1d, elephant: 0x6f6763 };
const rgb = hex => [16, 8, 0].map(s => ((hex >> s & 255) / 255) ** 2.2), scaled = (c, k) => { c.rgb = c.rgb.map(v => v * k); }, toward = (c, to, t) => { t = clamp01(t); c.rgb = c.rgb.map((v, i) => mix(v, to[i], t)); };
// Tufts stand up from the hide. They never sink into it: pits would show as dark spots.
// Long hair falls in streaks: narrow across, long down the flanks and back along the body.
const shag = (amount, k = 1) => (x, y, z) => (noise(x * 2.4 * k, y * 0.45 * k, z * 0.9 * k) - 0.45) * amount + (noise(x * 5 * k, y * 1.1 * k, z * 2.2 * k) - 0.5) * amount * 0.35;
const coat = (amount, k = 1) => (x, y, z) => { const tuft = noise(x * 1.5 * k, y * 0.62 * k, z * 0.4 * k) - 0.4, fine = noise(x * 3 * k, y * 1.5 * k, z * 0.9 * k) - 0.5; return (tuft > 0 ? tuft : tuft * 0.22) * amount * 0.82 + fine * amount * 0.26; };

export function beast(f, b, kind, o = {}) {
    const g = BEASTS[kind], { h, l, w } = g, base = o.coat || COATS[kind], dark = rgb(o.dark || DARKS[kind]), part = (bone, side, end) => b[bone + end + side];
    // Countershading: dark back and lower legs, light belly.
    const hide = (belly = 0.16, legs = h * 0.5) => (p, n, c) => { toward(c, dark, soft(legs, legs * 0.3, p[1]) * 0.75 + soft(0.5, 1, n[1]) * 0.22); if (n[1] < -0.3 && p[1] > legs) scaled(c, 1 + belly); scaled(c, 0.86 + noise(p[0] * 0.5, p[1] * 0.5, p[2] * 0.35) * 0.34 + n[1] * 0.1); };
    // Wild game (o.tip): finer, with grizzled hair tips that catch the light on the back and
    // shoulders, and broad patches of lighter and darker coat.
    const fine = (cell, tris) => o.tip ? { cell: cell * 0.7, tris: Math.round(tris * 1.6) } : { cell, tris };
    const fur = (belly, legs) => !o.tip ? hide(belly, legs) : (p, n, c) => {
        hide(belly, legs)(p, n, c);
        const patch = noise(p[0] * 0.22 + 7, p[1] * 0.22, p[2] * 0.18);
        toward(c, rgb(o.tip), (0.12 + soft(0.1, 0.95, n[1]) * 0.42) * (0.65 + patch * 0.5) * soft(legs, legs + 9, p[1]));
        scaled(c, 0.91 + patch * 0.18);
    };
    const eye = (x, y, z, r, colour = 0x120d0a, glow = 0) => { f.bone(b.skull); for (const m of [-1, 1]) f.use(colour, 'plain', { glow, jitter: 0 }).ball(m * x, y, z, r, { seg: 8, rings: 6 }); if (!glow) for (const m of [-1, 1]) f.use(0xffffff, 'plain', { jitter: 0 }).ball(m * (x + r * 0.5), y + r * 0.5, z + r * 0.45, r * 0.3, { seg: 5, rings: 4 }); };
    const hoof = (x, z, r, split = false, colour = 0x2a211c) => { f.use(colour, 'plain').spin(x, 0, z, [[r * 1.22, 0], [r * 1.16, 0.5], [r * 0.92, 2.6], [r * 0.6, 2.9]], { seg: 12 }); if (split) f.use(0x0f0b09, 'plain').box(x, 0.1, z + r * 0.95, 0.4, 2, 0.8); };

    if (kind === 'horse') {
        f.clay({ colour: base, surface: 'fur', cell: 0.62, tris: 2600, blend: 2, paint: hide() }, c => {
            c.orb(b.body, [0, 34.6, 3.5], [7.2, 8.2, 12], { k: 3 }).orb(b.body, [0, 33.8, -5], [7.1, 7.2, 9.5], { k: 3 }).orb(b.body, [0, 36.4, -13.2], [6.9, 7.3, 7.6], { k: 3 }).orb(b.body, [0, 34.4, 13], [5.6, 7, 5.4], { k: 2.5 }).limb(b.body, [0, 40.4, 11], [0, 40.6, -9], 2.6, 2.2, { k: 2.5 });
            for (const [s, m] of SIDES) {
                const F = part('up', s, 'F'), f2 = part('low', s, 'F'), B = part('up', s, 'B'), b2 = part('low', s, 'B');
                c.orb(F, [m * 4.4, 32.6, 13], [2.9, 6.6, 4.4], { k: 2 }).limb(F, [m * 4.6, 27, 14.6], [m * 4.6, 16.4, 15], 2.9, 1.75, { k: 1.5 }).orb(f2, [m * 4.6, 15, 15.2], [1.7, 2.1, 1.8], { k: 0.8 }).limb(f2, [m * 4.6, 14, 15.1], [m * 4.6, 5.6, 14.8], 1.3, 1.1, { k: 0.8 }).orb(f2, [m * 4.6, 4.9, 14.7], [1.35, 1.5, 1.6], { k: 0.8 }).limb(f2, [m * 4.6, 4.4, 14.9], [m * 4.6, 2.4, 15.8], 1.15, 1.35, { k: 0.6 });
                c.orb(B, [m * 4.2, 32, -13.6], [3.3, 7, 5.6], { k: 2 }).limb(B, [m * 4.4, 27, -12.6], [m * 4.6, 18.6, -14.4], 3.5, 2.1, { k: 1.6 }).orb(b2, [m * 4.6, 15.2, -17], [1.6, 2.4, 1.8], { k: 1 }).limb(B, [m * 4.6, 19, -14.4], [m * 4.6, 15.6, -16.6], 2, 1.6, { k: 0.8 }).limb(b2, [m * 4.6, 14.6, -17], [m * 4.6, 5.6, -15.8], 1.4, 1.15, { k: 0.8 }).orb(b2, [m * 4.6, 4.9, -15.8], [1.4, 1.5, 1.6], { k: 0.8 }).limb(b2, [m * 4.6, 4.4, -15.6], [m * 4.6, 2.4, -14.6], 1.15, 1.35, { k: 0.6 });
            }
            c.chain(b.neck, [[0, 37, 13], [0, 43.6, 18.6], [0, 48.4, 21.6]], [5.8, 4.4, 3.2], { k: 2, sx: 0.74 }).limb(b.neck, [0, 34.6, 16], [0, 45, 22.6], 3.6, 2, { k: 2, sx: 0.8 });
        });
        for (const [s, m] of SIDES) { f.bone(part('low', s, 'F')); hoof(m * 4.6, 16, 1.65); f.bone(part('low', s, 'B')); hoof(m * 4.6, -14.4, 1.65); }
        f.clay({ colour: base, surface: 'fur', cell: 0.36, tris: 900, blend: 1, paint: (p, n, c) => { hide(0.1, 0)(p, n, c); toward(c, dark, soft(43.4, 40.4, p[1]) * 0.8); } }, c => {
            c.orb(b.skull, [0, 49.4, 23.4], [2.5, 3, 3.1], { k: 1.6 }).limb(b.skull, [0, 48.2, 25], [0, 42.4, 31.6], 2.5, 1.65, { k: 1.4, sx: 0.84 }).orb(b.skull, [0, 41.6, 32.4], [1.75, 1.75, 1.9], { k: 1 }).limb(b.skull, [0, 42.8, 29.4], [0, 40, 31.9], 1.2, 0.95, { k: 0.8 });
            for (const m of [-1, 1]) c.orb(b.skull, [m * 1.35, 46.4, 24.9], [1.15, 2.5, 2.3], { k: 1 }).orb(b.skull, [m * 2, 48.7, 26], [0.8, 0.75, 1.1], { k: 0.8 }).limb(b.skull, [m * 1.4, 51.6, 22.4], [m * 1.8, 55.4, 22.6], 1, 0.16, { k: 0.5 }).orb(b.skull, [m * 1.3, 42.1, 33.6], [0.5, 0.65, 0.5], { cut: true, k: 0.35 });
        });
        eye(2.28, 48.3, 26.6, 0.6);
        const mane = rgb(o.dark || DARKS.horse); f.clay({ colour: o.dark || DARKS.horse, surface: 'fur', cell: 0.42, tris: 620, detail: (x, y, z) => (noise(x * 1.6, y * 0.35, z * 1.7) - 0.42) * 1.6, paint: (p, n, c) => { c.rgb = mane; scaled(c, 0.8 + noise(p[0] * 2, p[1] * 0.5, p[2] * 2) * 0.9); } }, c => { for (let i = 0; i < 8; i++) { const t = i / 7, z = mix(22.8, 9.6, t), y = mix(52.4, 42, t) + sin(t * PI) * 0.9; c.limb(b.neck, [0, y, z], [1.6 + t, y - 5.4 - sin(t * PI) * 1.6, z + 0.4], 1.3, 0.7, { k: 0.8 }); } c.limb(b.skull, [0, 52, 23.4], [0.2, 47.4, 27.4], 1.1, 0.35, { k: 0.8 }); });
        tail(f, b, [[0, 38.4, -19], [0, 37.4, -22.4], [0, 29, -24.8], [0.5, 17, -25.4], [0.2, 11, -24.6]], [1, 1.9, 2.3, 1.7, 0.3], mane);
    } else if (kind === 'camel') {
        f.clay({ colour: base, surface: 'fur', cell: 0.66, tris: 2600, blend: 2, detail: coat(0.8), paint: hide(0.12, 14) }, c => {
            c.orb(b.body, [0, 41, 4], [7.6, 8.8, 12], { k: 3 }).orb(b.body, [0, 41, -7], [7, 7.2, 10], { k: 3 }).orb(b.body, [0, 42.4, -14.6], [6, 6.6, 6.4], { k: 3 }).orb(b.body, [0, 48.6, -4.4], [4.6, 6.6, 8], { k: 3.4 }).orb(b.body, [0, 38, 14], [5.4, 7, 5], { k: 3 });
            for (const [s, m] of SIDES) {
                const F = part('up', s, 'F'), f2 = part('low', s, 'F'), B = part('up', s, 'B'), b2 = part('low', s, 'B');
                c.orb(F, [m * 4.8, 38, 14.6], [2.8, 6.6, 4], { k: 2 }).limb(F, [m * 5, 33, 15.8], [m * 5, 19.8, 16], 2.6, 1.8, { k: 1.4 }).orb(f2, [m * 5, 18.4, 16.3], [2, 2.5, 2.1], { k: 0.8 }).limb(f2, [m * 5, 17, 16.2], [m * 5, 3.6, 16], 1.5, 1.25, { k: 0.8 }).orb(f2, [m * 5, 1.5, 17], [2.6, 1.6, 3], { k: 1 });
                c.orb(B, [m * 4.6, 38, -14.4], [2.9, 7, 4.8], { k: 2 }).limb(B, [m * 4.8, 33, -13.6], [m * 5, 21, -15], 3, 1.9, { k: 1.4 }).orb(b2, [m * 5, 18.8, -17.2], [1.7, 2.6, 1.9], { k: 1 }).limb(b2, [m * 5, 18, -17.2], [m * 5, 3.6, -16.4], 1.6, 1.25, { k: 0.8 }).orb(b2, [m * 5, 1.5, -15.4], [2.5, 1.6, 2.9], { k: 1 });
            }
            c.above([0, 1, 0], 0, 0.2).chain(b.neck, [[0, 40, 14], [0, 38.4, 21], [0, 42.4, 27], [0, 51, 29.8], [0, 57.6, 30.4]], [5, 4.3, 3.6, 3, 2.7], { k: 2, sx: 0.8 });
        });
        f.clay({ colour: DARKS.camel, surface: 'fur', cell: 0.5, tris: 420, detail: coat(1.8, 1.3), paint: hide(0, 0) }, c => c.chain(b.neck, [[0, 35.6, 19], [0, 37.4, 26], [0, 45.4, 31.4]], [2.8, 2.4, 1], { k: 1.4 }).orb(b.body, [0, 55.2, -4.4], [2.6, 2, 4.4], { k: 1 }));
        f.clay({ colour: base, surface: 'fur', cell: 0.38, tris: 820, blend: 1, paint: hide(0.1, 0) }, c => {
            c.orb(b.skull, [0, 60.4, 31], [2.6, 2.9, 3.3], { k: 1.4 }).limb(b.skull, [0, 59.6, 33], [0, 57, 41], 2.4, 1.8, { k: 1.4, sx: 0.86 }).orb(b.skull, [0, 57.4, 42], [1.8, 1.6, 1.7], { k: 0.9 }).limb(b.skull, [0, 57.6, 34.6], [0, 55.2, 41], 1.7, 1.2, { k: 0.5 });
            for (const m of [-1, 1]) c.orb(b.skull, [m * 2.1, 60.6, 33.8], [0.9, 0.8, 1.2], { k: 0.6 }).limb(b.skull, [m * 2.2, 62.4, 29.4], [m * 3.5, 64, 28.6], 0.85, 0.3, { k: 0.4 }).orb(b.skull, [m * 1.1, 58, 43.3], [0.35, 0.5, 0.5], { cut: true, k: 0.3 });
        });
        eye(2.45, 60.5, 34.5, 0.62); f.clay({ colour: DARKS.camel, surface: 'fur', cell: 0.4, tris: 120, detail: coat(1.1, 1.6) }, c => c.orb(b.skull, [0, 62.6, 30], [1.9, 1.3, 2.2]));
        tail(f, b, [[0, 44, -20], [0, 40, -22.6], [0, 31, -23], [0, 26, -22.4]], [1, 0.8, 1, 0.4], rgb(DARKS.camel));
    } else if (kind === 'boar') {
        f.clay({ colour: base, surface: 'fur', ...fine(0.6, 2600), blend: 2, detail: o.wild ? shag(0.3, 1.2) : coat(1.5, 1.2), paint: fur(0.05, 8) }, c => {
            c.orb(b.body, [0, 25, 5], [8.6, 10, 11], { k: 3 }).orb(b.body, [0, 28.6, 9], [6.4, 8, 8], { k: 3 }).orb(b.body, [0, 23, -7], [7.8, 8.2, 11], { k: 3 }).orb(b.body, [0, 24, -13.4], [6.8, 7.4, 6.4], { k: 2.5 });
            for (const [s, m] of SIDES) {
                const F = part('up', s, 'F'), f2 = part('low', s, 'F'), B = part('up', s, 'B'), b2 = part('low', s, 'B');
                c.orb(F, [m * 6, 20.6, 12], [3.4, 6.4, 4.8], { k: 2 }).limb(F, [m * 6, 16, 13], [m * 6, 9.8, 13.2], 3, 2, { k: 1.4 }).limb(f2, [m * 6, 9, 13.2], [m * 6, 3, 13], 1.7, 1.25, { k: 0.9 });
                c.orb(B, [m * 5.6, 20, -12.6], [3.6, 6.8, 5.4], { k: 2 }).limb(B, [m * 6, 15.6, -12], [m * 6, 10, -14.2], 3.2, 2, { k: 1.4 }).limb(b2, [m * 6, 9.4, -14.6], [m * 6, 3, -13.4], 1.7, 1.25, { k: 0.9 });
            }
            c.limb(b.neck, [0, 26, 11], [0, 24, 20], 8.2, 6.6, { k: 2.4, sx: 0.88 });
        });
        for (const [s, m] of SIDES) { f.bone(part('low', s, 'F')); hoof(m * 6, 13.2, 1.5, true, 0x1d1714); f.bone(part('low', s, 'B')); hoof(m * 6, -13.2, 1.5, true, 0x1d1714); }
        f.clay({ colour: base, surface: 'fur', ...fine(0.42, 1000), blend: 1.2, detail: (x, y, z) => z > 31 ? 0 : coat(0.9, 1.4)(x, y, z), paint: (p, n, c) => { fur(0, 0)(p, n, c); if (p[2] > 33.4) c.rgb = rgb(o.wild ? 0x3e3230 : 0x9a6f62); } }, c => {
            c.orb(b.skull, [0, 24.4, 21.6], [5.6, 5.8, 5.6], { k: 2 }).limb(b.skull, [0, 23, 24], [0, 18.8, 33], 4.8, 2.7, { k: 1.8, sx: 0.92 }).orb(b.skull, [0, 18.4, 34], [2.9, 2.6, 0.9], { k: 0.4 }).limb(b.skull, [0, 18.6, 24], [0, 16, 31], 3, 1.5, { k: 1.2 });
            for (const m of [-1, 1]) c.limb(b.skull, [m * 3.6, 28.4, 19.6], [m * 6.4, 33, 18], 1.9, 0.4, { k: 0.7 }).orb(b.skull, [m * 3, 25.6, 27], [1.2, 0.9, 1.6], { k: 0.8 }).orb(b.skull, [m * 1.1, 18.6, 35], [0.55, 0.7, 0.6], { cut: true, k: 0.2 });
        });
        if (o.wild) f.clay({ colour: DARKS.boar, surface: 'fur', cell: 0.3, tris: 1600, detail: (x, y, z) => (noise(x * 3, y * 0.5, z * 3) - 0.4) * 0.8, paint: (p, n, c) => { scaled(c, 0.7 + noise(p[0] * 3, p[1] * 0.6, p[2] * 3) * 0.7); if (o.tip) toward(c, rgb(o.tip), soft(0.6, 0.9, noise(p[0] * 4, p[1] * 0.8, p[2] * 4)) * 0.4); } }, c => { for (let i = 0; i < 30; i++) { const z = 22 - i * 1.3, y = 30.4 + sin(min(1, i / 8) * PI / 2) * 4.8 - max(0, i - 8) * 0.32, x = ((i * 7) % 5 - 2) * 0.35, len = 2.2 + ((i * 3) % 4) * 0.4; c.limb(i < 6 ? b.neck : b.body, [x, y - 1.4, z], [x * 1.6, y + len * 0.7, z - len * 0.8], 0.75, 0.16, { k: 0.4 }); } });
        else f.clay({ colour: DARKS.boar, surface: 'fur', cell: 0.48, tris: 700, detail: coat(1.4, 1.6) }, c => { for (let i = 0; i < 13; i++) { const z = 21 - i * 2.8, y = 30.4 + sin(min(1, i / 4) * PI / 2) * 5.6 - max(0, i - 4) * 0.72; c.limb(i < 3 ? b.neck : b.body, [0, y - 1.6, z], [(i % 3 - 1) * 0.6, y + 2.6 - i * 0.08, z - 2.8], 1.5, 0.2, { k: 0.5 }); } });
        // A wild boar's tusks: the lower pair curve up out of the jaw a hand's width, the upper are short.
        if (o.wild) { f.bone(b.skull).use(0xd9cfb4, 'plain'); for (const m of [-1, 1]) f.rod([[m * 2.2, 17.4, 30.6], [m * 3.6, 17.6, 32], [m * 4.3, 19.4, 32.6], [m * 4.1, 21.2, 32]], [0.62, 0.55, 0.38, 0.05], 8).rod([[m * 2.2, 19.2, 31], [m * 3.2, 19.6, 31.6], [m * 3.5, 20.6, 31.4]], [0.45, 0.32, 0.06], 7); f.use(0x1a110c, 'plain', { jitter: 0 }); for (const m of [-1, 1]) f.ball(m * 3.6, 25.2, 27.6, 0.45, { seg: 9, rings: 6, sx: 0.6, sy: 0.75 }); }
        else { f.bone(b.skull).use(0xf2ead4, 'plain'); for (const m of [-1, 1]) f.rod([[m * 2.3, 17, 29.8], [m * 4.9, 16.6, 31.8], [m * 6.3, 19.2, 33], [m * 6, 23.4, 32.2], [m * 4.7, 26, 30.6]], [1.1, 1.05, 0.85, 0.5, 0.06], 8).rod([[m * 2.2, 19, 30.4], [m * 4.1, 20.4, 31.4], [m * 4.5, 22.6, 31.2]], [0.8, 0.6, 0.08], 7);
        eye(3.75, 25.2, 27.9, 0.62, 0xe8502c, 0.5); } tail(f, b, [[0, 28, -18.6], [0, 26, -21.6], [0.6, 20, -21.6], [0.4, 16.6, -20.8]], [0.8, 0.6, 0.6, 0.9], rgb(DARKS.boar));
    } else if (kind === 'wolf') {
        f.clay({ colour: base, surface: 'fur', cell: 0.56, tris: 2600, blend: 1.8, detail: coat(1.4, 1.25), paint: hide(0.35, 11) }, c => {
            c.orb(b.body, [0, 28, 6], [6, 7.8, 10], { k: 3 }).orb(b.body, [0, 27.6, -6], [5, 5.6, 10], { k: 3 }).orb(b.body, [0, 28.2, -13], [5.2, 6, 6], { k: 2.5 }).orb(b.body, [0, 32, 8], [4, 4.4, 7], { k: 2.5 });
            for (const [s, m] of SIDES) {
                const F = part('up', s, 'F'), f2 = part('low', s, 'F'), B = part('up', s, 'B'), b2 = part('low', s, 'B');
                c.orb(F, [m * 4.2, 25.8, 12.8], [2.5, 6.4, 3.9], { k: 1.8 }).limb(F, [m * 4.4, 21.6, 14.4], [m * 4.4, 12.6, 14.4], 2.3, 1.5, { k: 1.2 }).limb(f2, [m * 4.4, 12, 14.6], [m * 4.4, 3.4, 15.4], 1.45, 1.1, { k: 0.8 }).orb(f2, [m * 4.4, 1.5, 16.8], [1.9, 1.5, 2.7], { k: 0.8 });
                c.orb(B, [m * 4, 25.4, -12.8], [2.8, 6.4, 5], { k: 1.8 }).limb(B, [m * 4.3, 20.6, -11.4], [m * 4.4, 14.6, -14], 2.6, 1.7, { k: 1.2 }).limb(b2, [m * 4.4, 13.6, -16.6], [m * 4.4, 3.6, -15.4], 1.35, 1.1, { k: 0.8 }).limb(B, [m * 4.4, 14.8, -14], [m * 4.4, 13, -16.6], 1.7, 1.4, { k: 0.8 }).orb(b2, [m * 4.4, 1.5, -14], [1.8, 1.5, 2.6], { k: 0.8 });
            }
            c.above([0, 1, 0], 0, 0.2).limb(b.neck, [0, 30, 12], [0, 34, 21.4], 6, 4.4, { k: 2.2, sx: 0.92 });
        });
        f.clay({ colour: 0x8f95a2, surface: 'fur', cell: 0.5, tris: 760, detail: coat(2.4, 1.2), paint: (p, n, c) => { toward(c, rgb(DARKS.wolf), soft(29, 36, p[1]) * 0.95); scaled(c, 0.8 + noise(p[0], p[1] * 0.6, p[2]) * 0.5); } }, c => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; c.limb(b.neck, [sin(a) * 3.8, 32 + cos(a) * 4.2, 18.4 - cos(a) * 1.6], [sin(a) * 5.6, 30 + cos(a) * 5.2, 12.8 - cos(a) * 1], 2.2, 1.4, { k: 1 }); } });
        f.clay({ colour: base, surface: 'fur', cell: 0.34, tris: 1050, blend: 1, detail: (x, y, z) => z > 29 ? 0 : coat(0.55, 1.8)(x, y, z), paint: (p, n, c) => { hide(0.4, 0)(p, n, c); toward(c, rgb(0x9aa0ac), soft(34.6, 32.4, p[1]) * 0.8); if (p[2] > 35.4 && p[1] > 33.2) c.rgb = [0.012, 0.012, 0.016]; } }, c => {
            c.orb(b.skull, [0, 35.8, 23], [3.7, 3.6, 4.1], { k: 1.4 }).limb(b.skull, [0, 34.6, 26], [0, 33.8, 34.2], 2.5, 1.35, { k: 1.3, sx: 0.9 }).orb(b.skull, [0, 34.5, 35.6], [0.95, 0.8, 0.8], { k: 0.4 }).limb(b.skull, [0, 32.4, 25.4], [0, 31.6, 32.8], 1.6, 0.8, { k: 0.4 });
            for (const m of [-1, 1]) c.limb(b.skull, [m * 2.2, 38.2, 22.4], [m * 3.1, 43.2, 21.8], 1.6, 0.2, { k: 0.5 }).orb(b.skull, [m * 2.7, 34, 23.6], [1.7, 2, 2.2], { k: 1 }).limb(b.skull, [m * 1, 37, 26.4], [m * 2.4, 37.8, 24.6], 0.6, 0.5, { k: 0.4 });
        });
        f.bone(b.skull).use(0xf2ead4, 'plain'); for (const m of [-1, 1]) f.rod([[m * 0.95, 33, 33.4], [m * 1, 31, 33.6]], [0.36, 0.05], 5).rod([[m * 1.1, 32.8, 31], [m * 1.1, 31.6, 31]], [0.28, 0.05], 5);
        eye(1.95, 36.6, 27, 0.56, 0x9be4ff, 1); tail(f, b, [[0, 30, -18], [0, 28, -23], [0, 22, -28.6], [0, 15.6, -31.6]], [1.5, 2.5, 2.6, 0.4], rgb(base));
    } else if (kind === 'bear') {
        f.clay({ colour: base, surface: 'fur', ...fine(0.72, 3000), blend: 2.4, detail: o.wild ? shag(0.38, 1) : coat(2, 0.95), paint: fur(0.04, 10) }, c => {
            c.orb(b.body, [0, 29, 5], [9.6, 10.4, 13], { k: 4 }).orb(b.body, [0, 35.6, 8], [7.4, 6.8, 8.4], { k: 4 }).orb(b.body, [0, 27.6, -6], [9.8, 9.6, 12], { k: 4 }).orb(b.body, [0, 30, -13.6], [9.2, 9.4, 8.2], { k: 4 });
            for (const [s, m] of SIDES) {
                const F = part('up', s, 'F'), f2 = part('low', s, 'F'), B = part('up', s, 'B'), b2 = part('low', s, 'B');
                c.orb(F, [m * 7.8, 26, 13.6], [4.2, 8.6, 5.6], { k: 2.6 }).limb(F, [m * 8, 20, 15.4], [m * 8.2, 12.4, 16], 4.2, 3.5, { k: 2 }).limb(f2, [m * 8.2, 11.4, 16], [m * 8.2, 4, 16.6], 3.6, 2.9, { k: 1.6 }).orb(f2, [m * 8.2, 2.1, 18.6], [3.5, 2.3, 4.4], { k: 1.4 });
                c.orb(B, [m * 7.4, 24, -14.6], [4.6, 8.6, 6.8], { k: 2.6 }).limb(B, [m * 7.8, 18, -13.4], [m * 8, 12.6, -14.6], 4.8, 3.8, { k: 2 }).limb(b2, [m * 8, 11.4, -15.4], [m * 8, 4, -16.6], 3.6, 2.8, { k: 1.6 }).orb(b2, [m * 8, 2, -13.8], [3.4, 2.2, 4.8], { k: 1.4 });
                for (const [low, z] of [[f2, 22], [b2, -10]]) for (let i = -2; i <= 2; i++) c.orb(low, [m * 8.2 + i * 1.35, 1.5, z - abs(i) * 0.45], [0.85, 1.2, 1.4], { k: 0.4 });
            }
            c.above([0, 1, 0], 0, 0.3).limb(b.neck, [0, 33.6, 12], [0, 34, 22], 8.2, 6.6, { k: 3 });
        });
        // A wild bear's claws are horn, dull and half hidden in the fur of the paw.
        const claw = o.wild ? [0x6e604e, 0.72] : [0xd8ccb0, 1];
        for (const [s, m] of SIDES) for (const [end, z] of [['F', 23], ['B', -9]]) { const q = end === 'B' ? claw[1] * 0.8 : claw[1]; f.bone(part('low', s, end)).use(claw[0], 'plain'); for (let i = -2; i <= 2; i++) f.rod([[m * 8.2 + i * 1.3, 1.7, z - 0.6 - abs(i) * 0.45], [m * 8.2 + i * 1.4, 1.3, z - 0.6 + 1.8 * q - abs(i) * 0.45], [m * 8.2 + i * 1.4, 0.2, z - 0.6 + 2.8 * q - abs(i) * 0.45]], [0.42, 0.32, 0.06], 6); }
        if (o.wild) wildBearHead(f, b, o, base, fur); else {
            f.clay({ colour: base, surface: 'fur', ...fine(0.46, 1400), blend: 1.4, detail: (x, y, z) => z > 31.5 ? 0 : coat(1.1, 1.4)(x, y, z), paint: (p, n, c) => { fur(0, 0)(p, n, c); toward(c, rgb(o.muzzle || 0xa98a62), soft(29, 33, p[2]) * 0.8); if (p[2] > 37.6 && p[1] > 31.6) c.rgb = [0.01, 0.008, 0.008]; if (p[2] > 32 && abs(p[1] - 30.4) < 0.3) scaled(c, 0.25); } }, c => {
                c.orb(b.skull, [0, 35.6, 25], [6, 5.8, 6], { k: 2.2 }).orb(b.skull, [0, 38, 27.6], [3.6, 2.4, 3], { k: 1.6 }).limb(b.skull, [0, 33.4, 29.4], [0, 32.4, 36.2], 3.5, 2.3, { k: 1.8 }).orb(b.skull, [0, 33, 38], [1.5, 1.15, 1], { k: 0.5 }).limb(b.skull, [0, 30.4, 28], [0, 29.4, 34.8], 2.5, 1.5, { k: 0.5 });
                for (const m of [-1, 1]) c.orb(b.skull, [m * 4.4, 33.4, 25.6], [2.8, 3.6, 3.6], { k: 1.8 }).orb(b.skull, [m * 4.7, 40.8, 23.8], [2.3, 2.4, 1.3], { k: 0.8 }).orb(b.skull, [m * 4.8, 40.9, 25.1], [1.3, 1.4, 0.7], { cut: true, k: 0.3 }).limb(b.skull, [m * 1.4, 37.6, 30.6], [m * 3.6, 37.7, 28.8], 0.9, 0.8, { k: 0.8 });
            });
            eye(2.5, 36.3, 31.1, 0.68); f.bone(b.skull).use(0xf2ead4, 'plain'); for (const m of [-1, 1]) f.rod([[m * 1.5, 31.5, 35.8], [m * 1.5, 29.2, 36.2]], [0.5, 0.06], 6);
        }
        f.clay({ colour: base, surface: 'fur', cell: 0.6, tris: 120, detail: coat(1.4) }, c => c.orb(b.tail, [0, 31, -21.4], [2.2, 2.4, 2.4]));
    } else elephant(f, b, o, base, hide);
    tack(f, b, kind, o);
}

function tail(f, b, points, radii, colour) { f.clay({ surface: 'fur', cell: 0.45, tris: 300, detail: (x, y, z) => (noise(x * 1.8, y * 0.35, z * 1.6) - 0.42) * 1.3, paint: (p, n, c) => { c.rgb = colour; scaled(c, 0.7 + noise(p[0] * 2, p[1] * 0.5, p[2] * 2) * 0.8); } }, c => c.chain(b.tail, points, radii, { k: 1 })); }

function elephant(f, b, o, base, hide) {
    const wrinkles = (x, y, z) => (fbm(x * 0.35, y * 0.6, z * 0.35) - 0.5) * 0.9, skin = (p, n, c) => { hide(0.1, 0)(p, n, c); toward(c, [0.16, 0.12, 0.085], soft(16, 2, p[1]) * 0.55); scaled(c, 0.82 + fbm(p[0] * 0.5, p[1] * 1.1, p[2] * 0.5) * 0.38); };
    f.clay({ colour: base, surface: 'leather', cell: 1.05, tris: 3000, blend: 3, detail: wrinkles, paint: skin }, c => {
        c.orb(b.body, [0, 51, 6], [17, 18.4, 20], { k: 6 }).orb(b.body, [0, 51, -10], [17.4, 18.6, 20], { k: 6 }).orb(b.body, [0, 50, -20], [14, 16, 12], { k: 6 });
        for (const [s, m] of SIDES) for (const [end, n] of [['F', 1], ['B', -1]]) { const up = b['up' + end + s], low = b['low' + end + s], z = n * 22;
            c.orb(up, [m * 11, 40, z - n * 2], [7.4, 13, 9], { k: 4 }).limb(up, [m * 11.6, 32, z], [m * 12, 18.4, z], 7.4, 6, { k: 2.5 }).limb(low, [m * 12, 17, z - (n < 0 ? 1.4 : 0)], [m * 12, 5, z], 5.9, 5.5, { k: 2 }).limb(low, [m * 12, 3.4, z + 0.8], [m * 12, 2, z + 0.8], 6.4, 6.6, { k: 1.6 }); }
        c.above([0, 1, 0], 0, 0.4).limb(b.neck, [0, 55, 20], [0, 58, 30], 14, 11, { k: 5 });
    });
    f.use(0xe0d6c0, 'plain'); for (const [s, m] of SIDES) for (const [end, n] of [['F', 1], ['B', -1]]) { f.bone(b['low' + end + s]); for (let i = -1; i <= 1; i++) f.ball(m * 12 + i * 3.9, 1.5, n * 22 + 6.6 - abs(i) * 1.2, 1.6, { seg: 8, sy: 0.9 }); }
    f.clay({ colour: base, surface: 'leather', cell: 0.7, tris: 2000, blend: 1.8, detail: (x, y, z) => wrinkles(x * 1.6, y * 1.6, z * 1.6) + (z > 44 && y < 52 ? -abs(sin(y * 1.5)) * 0.35 : 0), paint: skin }, c => {
        c.orb(b.skull, [0, 60.4, 35], [10.6, 12, 11], { k: 4 }); for (const m of [-1, 1]) c.orb(b.skull, [m * 4.4, 70, 35], [5.6, 5, 6], { k: 3 }).orb(b.skull, [m * 7.8, 55, 38], [4.4, 5.6, 5], { k: 3 }).orb(b.skull, [m * 5.6, 51.4, 43], [3.2, 4, 3.6], { k: 2 });
        c.chain([b.trunk, b.trunk], [[0, 58, 44], [0, 49.4, 49.4], [0, 36, 50.6]], [6.6, 5.3, 4.2], { k: 2.4 }).chain(b.trunk2, [[0, 35, 50.6], [0, 22, 49.4], [0, 13, 51.4], [0, 9.4, 55.6]], [4.2, 3.2, 2.5, 2.1], { k: 1.6 });
    });
    const x = 8.8; f.bone(b.skull).use(0x15110f, 'plain').ball(-x, 60.4, 43.4, 1.15, { seg: 8 }).ball(x, 60.4, 43.4, 1.15, { seg: 8 }).use(0xffffff, 'plain').ball(-x - 0.6, 61, 44, 0.32, { seg: 5 }).ball(x + 0.6, 61, 44, 0.32, { seg: 5 }).use(0xf4ecd8, 'plain'); for (const m of [-1, 1]) f.rod([[m * 5.6, 50, 45], [m * 7.4, 42.6, 51], [m * 8, 40, 58], [m * 7.4, 42, 64.6], [m * 6, 47, 69]], [2.6, 2.4, 2, 1.4, 0.2], 10);
    if (o.tusks) { f.use(GOLD, 'metal'); for (const m of [-1, 1]) f.rod([[m * 7, 44, 49.6], [m * 7.6, 41.4, 54]], 2.9, 10).rod([[m * 7.2, 43, 65.4], [m * 5.8, 48, 70.4]], [1.7, 0.1], 8); }
    for (const [name, m] of [['earR', -1], ['earL', 1]]) f.sheet({ colour: 0x8a817b, surface: 'leather', nu: 12, nv: 12, thick: 1.4, paint: (p, u, v, c) => { scaled(c, 0.85 + fbm(u * 5, v * 5, 2) * 0.4 - u * 0.08); toward(c, rgb(0xa58578), soft(0.7, 1, u) * 0.4); } }, (u, v) => { const out = u * (17.5 * Math.pow(sin(clamp01(v * 0.9 + 0.1) * PI), 0.45)), y = mix(73, 46, v) - u * 4 * (v - 0.2); return [m * (9.6 + out * 0.86), y + sin(u * 5 + v * 4) * 0.4, 33 + out * 0.28 + sin(u * 4 + v * 6) * 0.9 - v * 2]; }, () => [[b[name], 1]]);
    f.clay({ colour: base, surface: 'leather', cell: 0.6, tris: 160, paint: skin }, c => c.chain(b.tail, [[0, 56, -30], [0, 44, -34.6], [0, 32, -35.4]], [1.5, 1, 0.7], { k: 1 })); tail(f, b, [[0, 32, -35.4], [0, 25, -35.6]], [1.1, 1.6], rgb(0x2a2422));
}

// Cross-sections the harness has to follow: half width, height of the widest
// point, height above it, and where the trunk begins and ends.
const TRUNK = { horse: [7.9, 34.6, 8.9, -21, 17.5], camel: [8.4, 41, 10, -21, 18], boar: [9.2, 25, 10.2, -19, 18], wolf: [6.8, 28, 7.4, -18, 15], bear: [10.8, 29, 11, -21, 19], elephant: [18.4, 51, 19.2, -30, 25] };

function tack(f, b, kind, o) {
    const [rx, cy, ry, z0, z1] = TRUNK[kind], big = kind === 'elephant', seatY = { horse: 43.6, camel: 54, boar: 34.4, wolf: 35.2, bear: 40.6, elephant: 70 }[kind];
    // A cloth or armour skirt over the back, closed at breast and rump when `full`.
    const drape = (from, to, drop, colour, surface, team, { full = false, thick = 0.45, ripple = 0.8, lift = 0.5, paint, nu = 26, nv = 14, flare = 0.14 } = {}) => {
        for (const m of [-1, 1]) {
            const at = (u, v) => { const z = mix(from, to, u), t = (z - (z0 + z1) / 2) / ((z1 - z0) / 2), taper = full ? Math.pow(max(0.0008, 1 - Math.pow(abs(t), 5)), 0.5) : 1, shoulder = kind === 'bear' ? Math.exp(-(((z - 8) / 8) ** 2)) * 3 : kind === 'boar' ? Math.exp(-(((z - 8) / 8) ** 2)) * 2.6 : kind === 'camel' ? Math.exp(-(((z + 4) / 7) ** 2)) * 5 : 0;
                const a = min(1, v / 0.5) * PI / 2, below = max(0, v - 0.5) * 2, fold = (cos(z * 0.85 + m) * 0.6 + cos(z * 0.43 + 2) * 0.5) * ripple * below; return [m * (sin(a) * (rx + lift) * taper * (1 + below * flare) + fold * taper), cy + cos(a) * (ry + lift + shoulder) * (0.4 + 0.6 * sqrt(taper)) - below * drop, z]; };
            f.sheet({ colour, surface, team, nu, nv, thick, paint: (p, u, v, c, side) => { const z = mix(from, to, u), below = max(0, v - 0.5) * 2; scaled(c, (1.08 - below * 0.2 + cos(z * 0.85 + m) * 0.12 * below * ripple) * (side ? 0.55 : 1)); paint?.(u, v, c, z, p, side); } }, at,
                (u, v) => { const z = mix(from, to, u), leg = b[(z > 0 ? 'upF' : 'upB') + (m < 0 ? 'R' : 'L')], near = soft(13, 2, abs(abs(z) - BEASTS[kind].l)), k = max(0, v - 0.5) * 2 * 0.5 * near; return [[b.body, 1 - k], [leg, k]]; });
        }
    };
    const gold = [0.74, 0.42, 0.075], trim = (c, hue = gold) => { c.team = 0; c.rgb = hue; };
    if (o.cloth) {
        const full = kind === 'horse' && o.cloth > 8;
        if (full) {
            drape(z0 - 1.4, z1 + 1.4, 16.5, 0xffffff, 'cloth', 1, { full: true, nu: 34, nv: 18, paint: (u, v, c, z, p) => { if (v > 0.95) trim(c); else if (v > 0.5 && abs(hypot((abs(abs(z) - 9)) / 3.2, (v - 0.72) / 0.1) - 0.75) < 0.28) trim(c, [0.8, 0.74, 0.58]); } });
            f.clay({ colour: 0xffffff, team: 1, surface: 'cloth', cell: 0.5, tris: 700, blend: 2, detail: (x, y, z) => (noise(x * 0.5, y * 0.8, z * 0.5) - 0.5) * 0.9, paint: (p, n, c) => { scaled(c, 0.85 + n[1] * 0.12 + noise(p[0], p[1] * 0.6, p[2]) * 0.3); } }, c => c.chain(b.neck, [[0, 36.8, 13], [0, 43.4, 18.4], [0, 47.4, 21]], [6.7, 5.2, 4], { k: 2, sx: 0.8 }).limb(b.neck, [0, 33, 16.4], [0, 43.4, 22], 4.4, 2.7, { k: 2, sx: 0.86 }).limb(b.body, [0, 35, 8], [0, 34, 14], 8, 6.6, { k: 3, sx: 0.95 }));
        } else { const long = big ? 17 : 11, mid = big ? -5 : -2; drape(mid - long, mid + long, big ? 21 : o.cloth * 2.4, 0xffffff, 'cloth', 1, { ripple: big ? 1.1 : 0.5, paint: (u, v, c) => { const e = min(u, 1 - u); if (v > 0.93 || e < 0.05) trim(c); else if (v > 0.78 && v < 0.83 || e > 0.1 && e < 0.14) trim(c, [0.75, 0.66, 0.45]); } });
            f.bone(b.body); for (const m of [-1, 1]) for (let i = 0; i <= 8; i++) { const z = mix(mid - long, mid + long, i / 8), x = m * (rx + 0.5) * 1.16, y = cy - (big ? 21 : o.cloth * 2.4); f.use(GOLD, 'metal').ball(x, y - 0.4, z, big ? 1.1 : 0.6, { seg: 6 }).use(0xc8402c, 'cloth', { team: 0.6 }).rod([[x, y - 0.8, z], [x, y - (big ? 5 : 3), z]], [big ? 0.7 : 0.4, big ? 1.2 : 0.75], 6); } }
    }
    if (o.plates) plates(f, b, kind, o.plates, drape, trim);
    if (o.saddle && !big) {
        f.clay({ colour: o.saddle, surface: 'leather', cell: 0.42, tris: 620, paint: (p, n, c) => scaled(c, 0.8 + n[1] * 0.18 + noise(p[0] * 0.9, p[1] * 0.9, p[2] * 0.9) * 0.35) }, c => {
            const y = seatY; c.orb(b.body, [0, y - 0.8, -2], [5.6, 1.7, 7], { k: 1 }).orb(b.body, [0, y + 1.4, -8], [4.8, 3.2, 1.5], { k: 1.2 }).orb(b.body, [0, y + 1.6, 4.4], [2.6, 2.8, 1.3], { k: 1.2 }).orb(b.body, [0, y + 4, 4.8], [1, 1, 1], { k: 0.5 }); for (const m of [-1, 1]) c.block(b.body, [m * (rx + 0.35), cy + 2.2, -1.6], [0.6, 5, 4.4], 0.55, { k: 0.7, turn: [0, 0, m * 0.1] }).chain(b.body, [[m * 3.6, y - 0.6, -2], [m * (rx * 0.72), mix(y, cy, 0.42), -2], [m * (rx + 0.1), cy + 5, -1.8]], [1.6, 1.3, 1.1], { k: 1.6, sz: 2.8 });
        });
        f.bone(b.body); for (const m of [-1, 1]) { const x = m * (rx + 1.5); f.use(0x2d1f16, 'leather').rod([[m * (rx + 1.1), cy + 1, 1.4], [x, cy - 5.6, 3]], 0.42, 5).use(0x9aa0a8, 'metal').rod([[x, cy - 5.4, 3], [x + m * 1.2, cy - 8.4, 3], [x - m * 1, cy - 8.6, 3], [x, cy - 5.4, 3]], 0.34, 5).use(GOLD, 'metal').ball(m * 4.7, seatY + 1.6, -8, 0.7, { seg: 7 }); }
        if (!(kind === 'horse' && o.cloth)) girth(f, b, rx + 0.35, cy, ry, -1.5);
    }
    if (o.reins) bridle(f, b, kind, seatY);
    if (o.bells) { const [, ny, nz] = BEASTS[kind].neck, r = { camel: 5, bear: 8.4, elephant: 14, horse: 6, wolf: 6, boar: 8 }[kind], drop = { camel: 3, bear: 2, elephant: 6 }[kind] || 2; f.bone(b.neck).use(0x7a2c20, 'leather', { team: 0.6 }); const at = a => [sin(a) * r * 0.96, ny - 1 - cos(a) * r - 0.2, nz + drop + cos(a) * r * 0.42]; f.rod(Array.from({ length: 13 }, (_, i) => at(-1.9 + i / 12 * 3.8)), big ? 1 : 0.62, 6); for (let i = 0; i < 7; i++) { const p = at(-1.2 + i * 0.4); f.use(GOLD, 'metal').spin(p[0], p[1] - (big ? 4 : 2.4), p[2] + 0.4, [[big ? 2 : 1.15, 0], [big ? 1.5 : 0.9, 1], [big ? 0.9 : 0.5, 2], [0, 2.4]], { seg: 9 }); } }
}

function girth(f, b, rx, cy, ry, z) { f.bone(b.body).use(0x2d1f16, 'leather').rod(Array.from({ length: 15 }, (_, i) => { const a = -PI * 0.5 + i / 14 * PI * 2 - PI / 2; return [cos(a) * rx * 1.02, cy + sin(a) * ry * 0.95 - 0.4, z]; }).slice(0, 15), 0.5, 5); }

function bridle(f, b, kind, seatY) {
    const p = { horse: { bit: [2.1, 42.4, 31], nose: [0, 44.2, 29.6, 2.5], cheek: [2.5, 50.2, 23.4] }, camel: { bit: [2, 57, 40], nose: [0, 58.2, 38.4, 2.5], cheek: [2.8, 61.6, 30.4] }, boar: { bit: [3.6, 20, 29.4], nose: [0, 20.6, 29, 3.8], cheek: [5.4, 27, 21] }, wolf: { bit: [2, 33, 31], nose: [0, 33.8, 30.2, 2.4], cheek: [3.7, 37, 23] }, bear: { bit: [3.1, 31.4, 33.4], nose: [0, 32.2, 33, 3.5], cheek: [5.9, 37, 25] }, elephant: { bit: [9, 56, 42], nose: [0, 56, 42, 0], cheek: [9, 66, 36] } }[kind];
    if (!p) return; const r = kind === 'bear' || kind === 'boar' ? 0.5 : 0.36;
    f.bone(b.skull).use(0x3a2416, 'leather'); if (p.nose[3]) f.rod(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return [cos(a) * p.nose[3], p.nose[1] + sin(a) * p.nose[3] * 0.8, p.nose[2] + sin(a) * p.nose[3] * 0.5]; }), r, 5); for (const m of [-1, 1]) f.rod([[m * p.bit[0], p.bit[1], p.bit[2]], [m * p.cheek[0], p.cheek[1], p.cheek[2]]], r, 5).use(GOLD, 'metal').ball(m * p.bit[0] * 1.06, p.bit[1], p.bit[2], r * 1.9, { seg: 7 }).use(0x3a2416, 'leather');
    f.bone(b.neck); for (const m of [-1, 1]) f.rod([[m * p.bit[0] * 1.1, p.bit[1], p.bit[2]], [m * (p.bit[0] + 2.4), mix(p.bit[1], seatY + 4, 0.5) - 2, mix(p.bit[2], 8, 0.5)], [m * 2.2, seatY + 4.4, 8]], r * 0.8, 5);
}

function plates(f, b, kind, colour, drape, trim) {
    const steel = (p, n, c) => scaled(c, 0.8 + n[1] * 0.2 + noise(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8) * 0.4), gold = [0.74, 0.42, 0.075], scales = (u, v, c) => { scaled(c, v * 9 % 1 < 0.24 ? 0.55 : 1.12); if (v > 0.95 || u < 0.03 || u > 0.97) trim(c); };
    if (kind === 'horse') {
        f.clay({ colour, surface: 'metal', cell: 0.34, tris: 520, paint: (p, n, c) => { steel(p, n, c); if (abs(p[0]) < 0.3) c.rgb = gold; } }, c => { c.orb(b.skull, [0, 50.2, 24], [2.9, 2.6, 2.9], { k: 1 }).limb(b.skull, [0, 49.6, 25.4], [0, 43.8, 32], 2.5, 1.8, { k: 1 }); for (const m of [-1, 1]) c.orb(b.skull, [m * 2.4, 48.4, 26.8], [1.3, 1, 1.3], { cut: true, k: 0.3 }).limb(b.skull, [m * 1.6, 51.6, 22.8], [m * 1.8, 53.4, 22.8], 1.2, 0.9, { k: 0.4 }); c.above([0, 0.7, 0.71], 49.5, 0.2); });
        f.bone(b.skull).use(GOLD, 'metal').spin(0, 51, 26, [[0.9, 0], [0.6, 1], [0, 6]], { seg: 8 });
        if (colour !== 0xb6bcc4) { drape(-19, 17, 8, colour, 'plates', 0.15, { ripple: 0.2, thick: 0.9, paint: scales }); for (let i = 0; i < 5; i++) f.clay({ colour, surface: 'metal', cell: 0.5, tris: 120, paint: steel }, c => { const t = i / 4; c.orb(b.neck, [0, mix(39, 50, t), mix(12.4, 20, t)], [mix(6, 3.6, t), mix(3.4, 2.4, t), mix(4.4, 3, t)], { turn: [-0.7, 0, 0] }); }); }
    }
    if (kind === 'boar') {
        drape(-17, 16.5, 6.5, colour, 'plates', 0.1, { ripple: 0.15, thick: 1, lift: 0.9, paint: scales });
        f.clay({ colour, surface: 'metal', cell: 0.42, tris: 520, paint: (p, n, c) => { steel(p, n, c); if (abs(p[0]) < 0.45) c.rgb = gold; } }, c => { c.orb(b.skull, [0, 26, 22], [5.9, 5.4, 5.6], { k: 1.4 }).limb(b.skull, [0, 25, 24.6], [0, 21, 31.6], 4.7, 2.8, { k: 1.4 }); for (const m of [-1, 1]) c.orb(b.skull, [m * 3.8, 25.4, 28.4], [1.7, 1.4, 1.8], { cut: true, k: 0.3 }); c.above([0, 0.8, 0.6], 35.4, 0.3); }); f.bone(b.skull).use(GOLD, 'metal').rod([[0, 30.6, 24.4], [0, 34.6, 27.4], [0, 39, 28]], [1.3, 0.9, 0.08], 8);
    }
    if (kind === 'wolf') {
        drape(1, 14, 2.6, colour, 'plates', 0.2, { ripple: 0.1, thick: 0.9, lift: 1.6, paint: scales, nu: 14 });
        f.clay({ colour, surface: 'metal', cell: 0.34, tris: 420, paint: (p, n, c) => { steel(p, n, c); if (abs(p[0]) < 0.3) c.rgb = gold; } }, c => { c.orb(b.skull, [0, 36.8, 23.4], [3.9, 3.4, 4], { k: 1 }).limb(b.skull, [0, 36, 26], [0, 35, 33.4], 2.4, 1.4, { k: 1 }); for (const m of [-1, 1]) c.orb(b.skull, [m * 2, 36.5, 27.4], [1.1, 0.8, 1.2], { cut: true, k: 0.2 }).orb(b.skull, [m * 2.7, 40, 22], [1.7, 3, 1.5], { cut: true, k: 0.3 }); c.above([0, 0.92, 0.39], 43.9, 0.2); });
        for (const m of [-1, 1]) for (let i = 0; i < 3; i++) f.bone(b.body).use(colour, 'metal').rod([[m * (4.6 - i * 0.6), 34.6 + i * 0.5, 11 - i * 4], [m * (6.6 - i * 0.6), 38.6 + i * 0.4, 9 - i * 4]], [1, 0.06], 7);
    }
    if (kind === 'elephant') {
        f.clay({ colour, surface: 'plates', cell: 0.7, tris: 700, paint: (p, n, c) => { steel(p, n, c); if (abs(p[0]) < 0.9 || p[2] < 37) c.rgb = gold; } }, c => { c.orb(b.skull, [0, 63, 37], [10.4, 12.4, 11], { k: 3 }); for (const m of [-1, 1]) c.orb(b.skull, [m * 4.4, 71, 36.4], [5.9, 5, 6.2], { k: 3 }).orb(b.skull, [m * 9, 60.4, 44], [3, 2.6, 3], { cut: true, k: 0.6 }); c.chain(b.trunk, [[0, 60, 45.4], [0, 50, 50.4], [0, 42, 51]], [6.4, 5.5, 4.8], { k: 2 }).above([0, 0.35, 0.94], 58.6, 0.4); });
        f.bone(b.skull).use(GOLD, 'metal').spin(0, 74, 42, [[2.4, 0], [1.5, 1.4], [0.7, 4], [0, 10]], { seg: 10 }).use(0xc8402c, 'plain', { glow: 0.35, team: 0.6 }).ball(0, 66, 47.6, 2.2, { seg: 10 });
    }
}

// A wild bear's head: a broad skull rising in a dish above a thick, tapering snout, a
// heavy ruff on the cheeks, small round ears set wide, small eyes and the mouth shut.
function wildBearHead(f, b, o, base, fur) {
    const muzzle = rgb(o.muzzle || 0xa98a62), nose = [0.012, 0.01, 0.01];
    f.clay({ colour: base, surface: 'fur', cell: 0.3, tris: 2400, blend: 1.4, detail: (x, y, z) => z > 33 ? shag(0.06, 2)(x, y, z) : shag(0.22, 1.4)(x, y, z), paint: (p, n, c) => {
        fur(0, 0)(p, n, c); toward(c, muzzle, soft(30.5, 34, p[2]) * 0.75);
        if (p[2] > 37.4 && p[1] > 32.2) c.rgb = [...nose];
        if (p[2] > 31 && p[1] < 31.6 && p[1] > 31) toward(c, nose, 0.6);
    } }, c => {
        c.orb(b.skull, [0, 35.4, 24.4], [6.4, 6, 6], { k: 2.2 }).orb(b.skull, [0, 38.6, 27.4], [4.2, 2.8, 3.4], { k: 1.8 }).orb(b.skull, [0, 32.6, 23.4], [5.2, 4.4, 4.6], { k: 2 });
        c.limb(b.skull, [0, 35, 29.6], [0, 33.6, 36.4], 3.3, 2.3, { k: 1.6, sx: 1.12 }).orb(b.skull, [0, 33.4, 37.6], [2.2, 1.7, 1.3], { k: 0.8 });
        c.limb(b.skull, [0, 31, 28.4], [0, 30.6, 34.8], 2.6, 1.6, { k: 1, sx: 1.05 });
        for (const m of [-1, 1]) {
            c.orb(b.skull, [m * 4.6, 33, 25], [3.3, 4.2, 4], { k: 2 }).orb(b.skull, [m * 2.9, 37.4, 30.2], [1.3, 0.9, 1.5], { k: 0.9 });
            c.orb(b.skull, [m * 5.2, 40.6, 22.6], [1.9, 1.9, 1.1], { k: 0.7, turn: [0, m * 0.5, 0] }).orb(b.skull, [m * 5.4, 40.6, 23.4], [1.05, 1.1, 0.6], { cut: true, k: 0.3, turn: [0, m * 0.5, 0] });
            c.orb(b.skull, [m * 1.05, 33.7, 38.8], [0.42, 0.45, 0.4], { cut: true, k: 0.2 });
        }
    });
    f.bone(b.skull).use(0x1a110c, 'plain', { jitter: 0 }); for (const m of [-1, 1]) f.ball(m * 2.85, 36.3, 31.2, 0.5, { seg: 9, rings: 6, sx: 0.6, sy: 0.75 });
}
