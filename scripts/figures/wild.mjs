import { BEASTS } from '../../js/render/rig.mjs';
import { noise, fbm, soft, mix, clamp01 } from './clay.mjs';
import { beast } from './beasts.mjs';

// Game animals, outside and inside: coat, meat, ribs, bare skull and loose bones each
// hang on their own bone (js/render/wild.mjs). They face +z and stand on y = 0.

const { sin, cos, abs, max, min, hypot, PI, sqrt } = Math, TAU = PI * 2, SIDES = [['R', -1], ['L', 1]], BONE = 0xe6dcc2, MEAT = 0x9c3a2e;
const rgb = hex => [16, 8, 0].map(s => ((hex >> s & 255) / 255) ** 2.2), scaled = (c, k) => { c.rgb = c.rgb.map(v => v * k); }, toward = (c, to, t) => { t = clamp01(t); c.rgb = c.rgb.map((v, i) => mix(v, to[i], t)); };
const coat = (amount, k = 1) => (x, y, z) => { const tuft = noise(x * 1.5 * k, y * 0.62 * k, z * 0.4 * k) - 0.4, fine = noise(x * 3 * k, y * 1.5 * k, z * 0.9 * k) - 0.5; return (tuft > 0 ? tuft : tuft * 0.22) * amount * 0.82 + fine * amount * 0.26; };
const mottle = (p, n, c) => scaled(c, 0.93 + noise(p[0] * 0.35, p[1] * 0.35, p[2] * 0.25) * 0.14 + n[1] * 0.06);
// Short summer coats lie flat and smooth; only long or winter coats stand up in tufts.
const sleek = s => s.hair <= 0.7;

// ------------------------------------------------------------------ what differs

// trunk: soft volumes [x, y, z, rx, ry, rz]. leg: thickness of fore and hind legs.
// neck: points and radii. head: [skull radius, muzzle length, muzzle radius, drop, ear].
const KINDS = {
    deer: {
        coat: 0x96582f, dark: 0x5e3823, belly: 0xc9a67c, legs: 0x6e4a33, hair: 0.5,
        trunk: [[0, 28, 4, 5, 6.4, 8.8], [0, 27.8, -4, 4.9, 5.6, 8.6], [0, 29.2, -10.6, 4.8, 5.6, 5.4], [0, 27.4, 10, 3.9, 5.4, 4.4]], leg: [0.72, 0.82], hoof: 1.25,
        neck: [[[0, 28.6, 10.4], [0, 36, 14.4], [0, 42.6, 17.4]], [4.4, 3.2, 2.5]], mane: [[0, 31, 12.6, 3.6, 4.6, 3], [0, 36, 14.8, 2.9, 3.8, 2.6]], head: [2.3, 8.6, 1.25, 3.4, 4.6],
        paint: (p, n, c) => { const r = hypot(p[0], p[1] - 30.4); if (p[2] < -13 && r < 4.6) toward(c, rgb(0xe9d8b4), soft(4.8, 3.4, r)); }, tail: [[[0, 32, -15], [0, 30, -16.6], [0, 27, -17]], [1.2, 1.3, 0.5], 0xd9c29a]
    },
    reindeer: {
        coat: 0x8b7a68, dark: 0x57493d, belly: 0xb9aa96, legs: 0x4e4238, hair: 0.9,
        trunk: [[0, 25.6, 4, 5.7, 6.8, 8.8], [0, 25.2, -4, 5.6, 6.2, 8.8], [0, 26.4, -11, 5.3, 6, 5.6], [0, 25, 10.6, 4.6, 5.8, 4.6]], leg: [0.8, 0.9], hoof: 1.7,
        neck: [[[0, 26, 11], [0, 29, 16], [0, 32.6, 20.6]], [5, 4, 3]], mane: [[0, 23.4, 13.6, 3.6, 5.4, 3.6], [0, 25.6, 17, 3, 5, 3]], maneColour: 0xe6dfd2, head: [2.6, 8.8, 1.7, 3.6, 3],
        paint: (p, n, c) => { toward(c, rgb(0xd9d0c2), soft(-12.6, -15.4, p[2]) * 0.8); }, tail: [[[0, 29, -15.6], [0, 27, -17], [0, 24.6, -17.2]], [1.3, 1.5, 0.5], 0xe9e3d8]
    },
    moose: {
        coat: 0x4c382b, dark: 0x2a1f19, belly: 0x5c4636, legs: 0x8f8272, hair: 1,
        trunk: [[0, 41, 5, 7.4, 9.4, 11.4], [0, 47, 8, 4.8, 6, 7], [0, 39.8, -5, 7, 7.8, 11], [0, 40, -13.6, 6.4, 7.4, 6.8], [0, 40, 12.4, 5.8, 8, 5.6]], leg: [0.98, 1.06], hoof: 2,
        neck: [[[0, 43, 12], [0, 46.6, 18], [0, 48.6, 24]], [6.6, 5.4, 4]], mane: [[0, 48.6, 14.6, 2.4, 4, 5]], head: [3.4, 15, 2.6, 6, 5.4], nose: [0, 43.2, 39, 2.9, 3, 3.2], bell: true, tail: [[[0, 41, -19.4], [0, 38.6, -20.6]], [1, 0.4], 0x3a2a20]
    },
    gazelle: {
        coat: 0xc99352, dark: 0xa87238, belly: 0xf2e8d6, legs: 0xc99a62, hair: 0.2,
        trunk: [[0, 21.4, 3, 3.6, 4.5, 6.6], [0, 21.2, -3, 3.4, 3.9, 6.6], [0, 22.2, -7.8, 3.4, 4.1, 4], [0, 21, 7.4, 2.8, 3.9, 3.2]], leg: [0.46, 0.54], hoof: 0.85,
        neck: [[[0, 22, 7.8], [0, 28, 10.8], [0, 33.2, 13]], [2.9, 2, 1.65]], head: [1.7, 6.2, 0.95, 2.6, 4],
        paint: (p, n, c) => { const band = abs(p[1] - 20.2 - sin(p[2] * 0.4) * 0.3); if (abs(p[0]) > 2 && p[2] > -7 && p[2] < 7) toward(c, rgb(0x3a2418), soft(1.15, 0.7, band)); if (p[1] < 19 && p[1] > 14) toward(c, rgb(0xf6eedd), soft(19.4, 18.6, p[1])); if (p[2] < -10.2) toward(c, rgb(0xf6eedd), 0.9); },
        tail: [[[0, 24, -11.2], [0, 21.6, -12.6], [0, 18, -12.4]], [0.6, 0.7, 0.4], 0x2a1b14]
    },
    bighorn: {
        coat: 0x94704e, dark: 0x5c4430, belly: 0xd9c8ac, legs: 0x5a4534, hair: 0.45,
        trunk: [[0, 21.6, 3.4, 5.7, 6.3, 7.6], [0, 21.4, -4, 5.5, 6, 7.6], [0, 22.4, -9.2, 5.2, 5.8, 4.8], [0, 21.2, 8.6, 4.5, 5.6, 4]], leg: [0.76, 0.86], hoof: 1.35,
        neck: [[[0, 23, 8.6], [0, 28, 12.4], [0, 32.4, 15.8]], [4.9, 4, 3.1]], head: [2.6, 7.6, 1.6, 3.2, 2.4],
        paint: (p, n, c) => { const r = hypot(p[0], p[1] - 22.6); if (p[2] < -11.4) toward(c, rgb(0xf0e8d8), soft(5.4, 4, r)); if (p[2] > 21 && p[1] < 32) toward(c, rgb(0xe6d9c2), soft(21, 23, p[2]) * 0.8); }, tail: [[[0, 25, -13.4], [0, 23, -14.4]], [0.9, 0.4], 0x3e2c20]
    },
    bison: {
        coat: 0x84603c, dark: 0x3a281b, belly: 0x6a4a30, legs: 0x2c1e16, hair: 0.7,
        trunk: [[0, 32, 6, 9, 11.6, 11.6], [0, 41, 8, 6, 7.4, 9], [0, 29, -5, 8.2, 8.8, 11.4], [0, 29.4, -13, 7, 7.8, 6.6], [0, 29, 12.6, 7.8, 9.6, 5.8]], leg: [1.1, 1.14], hoof: 1.9,
        neck: [[[0, 35, 13], [0, 31.4, 21]], [9, 7]], head: [5, 9, 3.4, 8.4, 2.6], broad: true, beard: true,
        paint: (p, n, c) => { toward(c, rgb(0x33231a), soft(-4, 7, p[2] + p[1] * 0.12 + noise(p[0] * 0.12, p[1] * 0.12, 3) * 2) * 0.9); },
        mane: [[0, 40, 10.4, 7.8, 9, 7.4], [0, 34.4, 17.4, 8.4, 9, 5.8], [0, 22.4, 14, 6.6, 7.4, 5.4], [0, 42.6, 3.6, 5.8, 6.2, 7.4]], maneColour: 0x3a281c, maneHair: 1.9, pants: true,
        tail: [[[0, 35, -19.4], [0, 30, -21.4], [0.4, 22, -21.4], [0.3, 18, -20.8]], [0.9, 0.7, 0.9, 0.4], 0x2c1e16]
    },
    aurochs: {
        coat: 0x3a2a22, dark: 0x1c1512, belly: 0x5a4233, legs: 0x2c211b, hair: 0.35,
        trunk: [[0, 32.4, 5.6, 8.4, 9.8, 12], [0, 39.4, 8, 5, 5.2, 7.6], [0, 31.4, -5, 8.6, 9, 12], [0, 33, -14, 7.8, 8.2, 7], [0, 31, 13, 7, 9, 5.6]], leg: [1.1, 1.18], hoof: 2,
        neck: [[[0, 35.6, 14], [0, 38.4, 20.6], [0, 39.4, 26]], [7.8, 6.8, 4.8]], head: [4.3, 10.6, 2.9, 6.8, 4.6], broad: true, dewlap: true,
        paint: (p, n, c) => { if (abs(p[0]) < 1.5 && n[1] > 0.5 && p[2] < 12) toward(c, rgb(0xb08a5c), 0.8); if (p[2] > 34.6) toward(c, rgb(0xd9ccb4), soft(34.4, 35.6, p[2]) * soft(39.4, 37.6, p[2])); }, tail: [[[0, 39.4, -20.4], [0, 34, -22.6], [0.4, 22, -22.8], [0.3, 14, -22]], [0.9, 0.7, 0.6, 1.5], 0x1c1512]
    }
};

// A cousin of the same build, `k` times the size: every place and length scaled together.
function cousin(kind, k, own) {
    const s = KINDS[kind], at = list => list.map(v => v * k), points = ([line, radii]) => [line.map(at), at(radii)];
    const made = { ...s, trunk: s.trunk.map(at), leg: s.leg.map(v => v * Math.sqrt(k)), hoof: s.hoof * k, neck: points(s.neck), head: at(s.head), tail: [...points(s.tail), s.tail[2]] };
    if (s.mane) made.mane = s.mane.map(at);
    if (s.nose) made.nose = at(s.nose);
    if (s.paint) made.paint = (p, n, c) => s.paint(p.map(v => v / k), n, c);
    return { ...made, ...own };
}
// Alpine ibex: grey-brown, a dark stripe down the front of the legs, great ridged horns.
KINDS.ibex = { ...KINDS.bighorn, coat: 0x8a7a64, dark: 0x4e4436, belly: 0xcfc4ae, legs: 0x3e3428, hair: 0.5,
    paint: (p, n, c) => { if (p[2] > 21 && p[1] < 32) toward(c, rgb(0xd8ccb6), soft(21, 23, p[2]) * 0.6); if (p[2] < -11.4) toward(c, rgb(0xe6dccb), soft(5.4, 4, hypot(p[0], p[1] - 22.6)) * 0.7); } };
// Wild goat: smaller, shaggy and dark, with a beard and horns swept back.
KINDS.goat = cousin('bighorn', 0.86, { coat: 0x6e5a48, dark: 0x3a2c22, belly: 0xa8967e, legs: 0x3a2e24, hair: 1.3, beard: true,
    paint: (p, n, c) => { if (abs(p[0]) < 1.4 && n[1] > 0.5) toward(c, rgb(0x2a1e16), 0.7); } });
// Water buffalo: slate grey, sparse coat, wide horns swept out and back.
KINDS.buffalo = { ...KINDS.aurochs, coat: 0x4a4a48, dark: 0x2a2a2a, belly: 0x5c5a56, legs: 0x3a3836, hair: 0.2, dewlap: false,
    paint: (p, n, c) => { if (p[1] < 12) toward(c, rgb(0x6a5e50), soft(12, 6, p[1]) * 0.6); }, tail: [[[0, 39.4, -20.4], [0, 34, -22.6], [0.4, 22, -22.8], [0.3, 14, -22]], [0.9, 0.7, 0.6, 1.2], 0x2a2a2a] };
// Musk ox: a bison's build in a long dark skirt of hair that nearly sweeps the ground.
KINDS.muskox = cousin('bison', 0.82, { coat: 0x3a2c22, dark: 0x1e1612, belly: 0x2e231b, legs: 0xb8aa94, hair: 1.4, maneColour: 0x2a1f18, maneHair: 2.8, beard: false,
    paint: (p, n, c) => { if (p[1] > 30 && abs(p[0]) < 5 && p[2] > -6 && p[2] < 4) toward(c, rgb(0x8a7660), 0.55); } });
// Chamois: a small goat-antelope, dark in coat with a pale face crossed by dark stripes.
KINDS.chamois = cousin('bighorn', 0.8, { coat: 0x7a5a3e, dark: 0x2e2218, belly: 0x9a7a5a, legs: 0x2a2018, hair: 0.6,
    paint: (p, n, c) => { if (p[2] > 13.4) { toward(c, rgb(0xe8dcc6), 0.8); if (abs(abs(p[0]) - 1.2) < 0.55) toward(c, rgb(0x1e1812), 0.85); } } });
// Mouflon: the wild sheep of the islands, fox-red with a pale saddle and white socks.
KINDS.mouflon = cousin('bighorn', 0.94, { coat: 0x8a4a2a, dark: 0x3a2418, belly: 0xe8dcc8, legs: 0xd8ccb8, hair: 0.4,
    paint: (p, n, c) => { if (abs(p[0]) > 2.8 && p[2] > -3.4 && p[2] < 3.4 && p[1] > 18 && p[1] < 23) toward(c, rgb(0xe6dcc6), 0.65); if (p[2] < -10.6) toward(c, rgb(0xf0e8d8), 0.8); } });
// Wapiti: a red deer half as large again, with a dark shaggy neck and a pale rump.
KINDS.wapiti = cousin('deer', 1.22, { coat: 0xb08a5c, dark: 0x4a3020, belly: 0x6a4a30, legs: 0x4a3424, hair: 0.7, maneColour: 0x4a3020 });

KINDS.muskox.mane = [...KINDS.muskox.mane, [5.2, 17, 0, 3.4, 9, 13], [-5.2, 17, 0, 3.4, 9, 13], [0, 14, 0, 4, 5, 12]];

// ------------------------------------------------------------------ hoofed beasts

function hoofed(f, b, kind) {
    const s = KINDS[kind], { h, l, w, head: root } = BEASTS[kind], base = rgb(s.coat), dark = rgb(s.dark), belly = rgb(s.belly), shin = rgb(s.legs), k = h / 31;
    const bottom = min(...s.trunk.map(t => t[1] - t[4])), top = max(...s.trunk.map(t => t[1] + t[4]));
    const hide = (p, n, c) => { toward(c, dark, soft(top - 3, top, p[1]) * 0.6 + soft(0.6, 1, n[1]) * 0.2); toward(c, belly, soft(-0.15, -0.75, n[1]) * soft(bottom + 6, bottom + 2, p[1]) * 0.85); toward(c, shin, soft(h * 0.62, h * 0.34, p[1]) * 0.9); s.paint?.(p, n, c); mottle(p, n, c); };
    f.clay({ colour: s.coat, surface: sleek(s) ? 'hide' : 'fur', cell: 0.3 + h * 0.011, tris: 2500, blend: 1.4 + h * 0.018, detail: sleek(s) ? coat(s.hair * 0.25, 1.6) : coat(s.hair * 0.7, 1.5), paint: hide }, c => {
        for (const [x, y, z, rx, ry, rz] of s.trunk) c.orb(b.hide, [x, y, z], [rx, ry, rz], { k: 3 });
        for (const [side, m] of SIDES) {
            const F = b['upF' + side], f2 = b['lowF' + side], B = b['upB' + side], b2 = b['lowB' + side], [tf, tb] = s.leg, x = m * w, y = v => v * k;
            c.orb(F, [x * 0.94, y(32.6), l * 0.88], [2.9 * tf + 0.5, 7 * k, 4.6 * tf + 0.6], { k: 2 }).limb(F, [x, y(27.4), l * 0.97], [x, y(16.4), l], 3.2 * tf, 1.8 * tf, { k: 1.4 }).orb(f2, [x, y(15), l + 0.15], [1.75 * tf, 2.2 * k, 1.85 * tf], { k: 0.8 }).limb(f2, [x, y(14), l + 0.1], [x, y(5.6), l], 1.35 * tf, 1.15 * tf, { k: 0.8 }).orb(f2, [x, y(4.9), l], 1.5 * tf, { k: 0.7 }).limb(f2, [x, y(4.4), l], [x, y(2.4), l + k], 1.2 * tf, 1.4 * tf, { k: 0.6 });
            c.orb(B, [x * 0.9, y(32), -l * 0.92], [3.4 * tb + 0.4, 7.4 * k, 5.8 * tb + 0.4], { k: 2 }).limb(B, [x * 0.96, y(27), -l * 0.86], [x, y(18.6), -l * 0.97], 3.7 * tb, 2.1 * tb, { k: 1.6 }).orb(b2, [x, y(15.2), -l - 2 * k], [1.6 * tb, 2.5 * k, 1.8 * tb], { k: 1 }).limb(B, [x, y(19), -l * 0.97], [x, y(15.6), -l - 1.6 * k], 2 * tb, 1.6 * tb, { k: 0.8 }).limb(b2, [x, y(14.6), -l - 2 * k], [x, y(5.6), -l - 0.8 * k], 1.4 * tb, 1.15 * tb, { k: 0.8 }).orb(b2, [x, y(4.9), -l - 0.8 * k], 1.5 * tb, { k: 0.7 }).limb(b2, [x, y(4.4), -l - 0.6 * k], [x, y(2.4), -l + 0.4 * k], 1.2 * tb, 1.4 * tb, { k: 0.6 });
            if (s.pants) c.limb(F, [x, y(26), l], [x, y(13), l + 0.6], 4.6, 3.2, { k: 2 });
        }
        c.chain(b.nape, s.neck[0], s.neck[1], { k: 2.2, sx: 0.86 });
        if (s.dewlap) c.chain(b.nape, [[0, 30, 15], [0, 30.6, 21], [0, 34.4, 26.6]], [2.6, 2.2, 1.2], { k: 2, sx: 0.5 });
    });
    for (const [side, m] of SIDES) for (const [end, z] of [['F', l + 1.1 * k], ['B', -l + 0.5 * k]]) {
        const r = s.hoof; f.bone(b['low' + end + side]).use(0x241c18, 'plain').spin(m * w, 0, z, [[r * 1.22, 0], [r * 1.14, 0.5], [r * 0.9, 2.4 * max(0.7, k)], [r * 0.5, 2.7 * max(0.7, k)]], { seg: 12 }).use(0x0e0b09, 'plain').box(m * w, 0.1, z + r * 0.95, r * 0.26, 2 * k + 0.4, r * 0.6);
    }
    const shaggy = s.maneHair || 1.5;
    if (s.mane) f.clay({ colour: s.maneColour || s.dark, surface: 'fur', cell: 0.5, tris: 800, detail: (x, y, z) => (noise(x * 2.4, y * 0.45, z * 1.2) - 0.45) * shaggy * 0.6 + (noise(x * 5, y, z * 2.6) - 0.5) * shaggy * 0.2, paint: (p, n, c) => { scaled(c, 0.84 + noise(p[0] * 2.4, p[1] * 0.4, p[2] * 1.2) * 0.32); } }, c => s.mane.forEach(([x, y, z, rx, ry, rz], i) => c.orb(s.pants && i !== 1 ? b.hide : b.nape, [x, y, z], [rx, ry, rz], { k: 2 })));
    head(f, b, kind, s, root, base, dark, shin);
    f.clay({ colour: s.tail[2], surface: 'fur', cell: 0.36, tris: 200, detail: coat(0.7, 1.4), paint: (p, n, c) => scaled(c, 0.85 + noise(p[0] * 2.4, p[1] * 0.4, p[2] * 2.4) * 0.3) }, c => c.chain(b.tail, s.tail[0], s.tail[1], { k: 1 }));
}

function head(f, b, kind, s, [, y, z], base, dark, shin) {
    const [r, long, snout, drop, ear] = s.head, nose = rgb(0x1a1412), wide = s.broad ? 0.96 : 0.84, tip = [0, y - drop, z + long];
    f.clay({ colour: s.coat, surface: sleek(s) && !s.beard ? 'hide' : 'fur', cell: 0.2 + r * 0.05, tris: 1000, blend: 0.9, detail: s.beard ? coat(0.5, 1.6) : coat(0.08, 2.2), paint: (p, n, c) => { toward(c, dark, soft(y + r * 0.2, y + r * 1.4, p[1]) * 0.35); toward(c, shin, soft(0.45, 0.85, (p[2] - z) / long) * (kind === 'gazelle' ? 0 : 0.5)); if (kind === 'gazelle') { if (abs(abs(p[0]) - r * 0.62) < 0.42 && p[2] > z + 1.6) toward(c, rgb(0x3a2418), 0.85); else if (p[2] > z + 2 && p[1] < y - 1.4) toward(c, rgb(0xf6eedd), 0.8); } s.paint?.(p, n, c); if (hypot(p[0], p[1] - tip[1] - snout * 0.15, p[2] - tip[2] - snout * 0.9) < snout * 0.95) c.rgb = [...nose]; mottle(p, n, c); } }, c => {
        c.orb(b.face, [0, y + r * 0.24, z + r * 0.2], [r * 0.92, r * 1.02, r * 1.24], { k: 1.4 }).limb(b.face, [0, y - r * 0.1, z + r * 0.8], tip, r * 0.86, snout, { k: 1.2, sx: wide }).orb(b.face, [0, tip[1] + snout * 0.1, tip[2] + snout * 0.45], [snout * (s.broad ? 1.24 : 1), snout * 0.95, snout * 0.85], { k: 0.8 }).limb(b.face, [0, y - r * 0.8, z + r * 0.9], [0, tip[1] - snout * 0.62, tip[2] - snout * 0.4], r * 0.5, snout * 0.6, { k: 0.7 });
        if (s.nose) { const [nx, ny, nz, ...nr] = s.nose; c.orb(b.face, [nx, ny, nz], nr, { k: 1.6 }); }
        for (const m of [-1, 1]) c.orb(b.face, [m * r * 0.62, y - r * 0.5, z + r * 0.5], [r * 0.5, r * 0.8, r * 0.9], { k: 1 }).orb(b.face, [m * r * 0.72, y + r * 0.24, z + r * 1.06], [r * 0.3, r * 0.3, r * 0.42], { k: 0.5 }).orb(b.face, [m * snout * 0.5, tip[1] + snout * 0.35, tip[2] + snout * 1.15], [snout * 0.2, snout * 0.3, snout * 0.3], { cut: true, k: 0.2 })
            .limb(b.face, [m * r * 0.72, y + r * 0.8, z - r * 0.25], [m * (r * 0.8 + ear * 0.82), y + r * 0.9 + ear * (s.broad ? -0.12 : 0.42), z - r * 0.5], r * 0.34, 0.16, { k: 0.5 }).orb(b.face, [m * (r * 0.8 + ear * 0.42), y + r * 0.86 + ear * (s.broad ? -0.04 : 0.22), z - r * 0.3], [ear * 0.44, ear * 0.2, 0.34], { k: 0.5, turn: [0.3, 0, m * (s.broad ? -0.1 : 0.45)] });
    });
    f.bone(b.face).use(0x1c120c, 'plain', { jitter: 0 }); const e = r * 0.21; for (const m of [-1, 1]) f.ball(m * r * 0.86, y + r * 0.26, z + r * 1.1, e, { seg: 10, rings: 7, sx: 0.55, sy: 0.8 });
    if (s.bell) f.clay({ colour: s.dark, surface: 'fur', cell: 0.4, tris: 240, detail: coat(1, 1.3) }, c => c.limb(b.nape, [0, 42.6, 24.4], [0, 35.6, 24.8], 1.9, 0.5, { sx: 0.55 }));
    if (s.beard) f.clay({ colour: 0x2a1c14, surface: 'fur', cell: 0.46, tris: 620, detail: (x, q, v) => (noise(x * 2.6, q * 0.4, v * 2.6) - 0.45) * 1.1, paint: (p, n, c) => scaled(c, 0.84 + noise(p[0] * 2.6, p[1] * 0.4, p[2] * 2.6) * 0.32) }, c => c.orb(b.face, [0, y + r * 0.95, z + r * 0.55], [r * 0.86, r * 0.6, r * 0.7], { k: 1.2 }).limb(b.face, [0, y - r * 1.2, z + r * 0.5], [0, y - r * 2.6, z + r * 0.9], 2.6, 0.7, { k: 1.4, sx: 0.8 }));
    horns(f, b, kind, r, y, z);
}

function horns(f, b, kind, r, y, z) {
    // A wapiti carries a red deer's antlers half as large again.
    const q = kind === 'wapiti' ? 1.45 : 1, tine = (list, radii, seg = 7) => f.rod(list, radii.map(v => v * q), seg);
    f.bone(b.horns);
    if (kind === 'deer' || kind === 'wapiti') for (const m of [-1, 1]) {
        const at = (x, up, fw) => [m * x * q, y + r + up * q, z + fw * q]; f.use(0x8d6f4e, 'bark', { jitter: 0.1 }); tine([at(1.1, 0, -0.4), at(3, 5, -2.6), at(6.2, 10.6, -3.6), at(8, 16, -1.4), at(7.4, 20, 1.2)], [0.95, 0.85, 0.75, 0.6, 0.4], 8); f.use(0xcdb48c, 'plain');
        tine([at(1.7, 1.4, -0.8), at(2.6, 2.4, 3.2), at(2.8, 5.4, 5.6)], [0.6, 0.45, 0.08]); tine([at(3.6, 6, -2.8), at(5.4, 7.4, 1.4), at(5.6, 10, 3.4)], [0.55, 0.4, 0.07]); tine([at(6.6, 12, -3.5), at(9.8, 13.4, -1.4), at(11, 16.4, -0.4)], [0.5, 0.36, 0.07]); tine([at(8, 16, -1.4), at(9.6, 19, -2.6), at(9.6, 22, -3)], [0.5, 0.34, 0.06]); tine([at(7.6, 19, 0.6), at(6.2, 22, 2.6), at(5.2, 23.6, 4.2)], [0.4, 0.3, 0.06]);
    } else if (kind === 'reindeer') for (const m of [-1, 1]) {
        const at = (x, up, fw) => [m * x, y + r + up, z + fw]; f.use(0x9a8468, 'bark', { jitter: 0.1 }); tine([at(1, 0, -0.6), at(3.4, 3.6, -5), at(6.8, 9.4, -7.6), at(8.6, 16, -5.4), at(7.4, 21, -0.6)], [0.9, 0.8, 0.7, 0.62, 0.42], 8); f.use(0xd0bd9a, 'plain');
        tine([at(1.4, 0.8, -1), at(1.6, 2.4, 3.6), at(1.2, 2.6, 7)], [0.6, 0.5, 0.3]); if (m > 0) for (const q of [-0.8, 0.8, 2.2]) tine([at(1.2, 2.4, 5.6), at(1, 2.4 + q, 8.6)], [0.4, 0.07], 5);
        tine([at(3.6, 4, -5.2), at(5.6, 6, -1), at(5.8, 8.6, 1.4)], [0.5, 0.4, 0.07]); tine([at(5, 6.4, -6.8), at(7, 7, -10), at(7.4, 9, -11.6)], [0.4, 0.3, 0.06]); for (const [t, q] of [[12, 3], [16, 4], [19, 3.4]]) tine([at(8.2, t, -6 + (t - 12) * 0.5), at(9.6, t + q * 0.6, -7.6 + (t - 12) * 0.5), at(9.8, t + q, -8.4 + (t - 12) * 0.6)], [0.42, 0.3, 0.06]);
    } else if (kind === 'moose') {
        // Palms: a broad hollow plate on a short beam, with a row of points along the rim
        for (const m of [-1, 1]) {
            const beam = [[m * 1.8, y + r * 0.8, z - 0.6], [m * 5.4, y + r + 0.8, z - 0.8], [m * 8.6, y + r + 2.4, z - 1]];
            const at = (u, v) => { const a = (u - 0.5) * 2.5, q = v * (9.4 + cos(a * 2) * 1.6), away = cos(a) * q, side = sin(a) * q * 1.25; return [m * (7.6 + away * 0.84), y + r + 2 + away * 0.62 + abs(side) * 0.16 + v * v * 1.4, z - 1 - side * 0.95 + away * -0.06]; };
            f.use(0xa08460, 'bark', { jitter: 0.06 }).rod(beam, [1.5, 1.35, 1.9], 9);
            f.sheet({ colour: 0xb59a74, surface: 'bark', nu: 14, nv: 7, thick: 1, paint: (p, u, v, c) => { scaled(c, 0.72 + noise(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7) * 0.4); toward(c, rgb(0xe6d6b2), soft(0.7, 1, v) * 0.7); } }, at, () => [[b.horns, 1]]);
            f.bone(b.horns).use(0xdcc9a2, 'plain'); for (let i = 0; i < 8; i++) { const u = 0.04 + i * 0.131, p = at(u, 0.92), q = at(u, 1.34 + (i % 2) * 0.1); f.rod([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.2, (p[2] + q[2]) / 2], [q[0], q[1] + 1.4, q[2]]], [0.95, 0.62, 0.08], 6); }
        }
    } else if (kind === 'gazelle') for (const m of [-1, 1]) {
        const at = t => [m * (0.75 + sin(t * PI * 0.9) * 1.9 + t * 0.4), y + r * 0.8 + t * 12.6, z - 0.2 - sin(t * PI * 0.8) * 4.6 + t * t * 2.6], n = 12; f.use(0x2c2320, 'plain').rod(Array.from({ length: n + 1 }, (_, i) => at(i / n)), Array.from({ length: n + 1 }, (_, i) => 0.62 * (1 - i / n * 0.85) * (i % 2 || i > 9 ? 1 : 1.24)), 8);
    } else if (kind === 'chamois') for (const m of [-1, 1]) {
        // Short black horns, straight up and hooked back at the tip
        f.use(0x1c1814, 'plain').rod([[m * 0.9, y + r * 0.8, z + 0.4], [m * 1.2, y + r + 3.6, z + 0.2], [m * 1.3, y + r + 5.6, z - 0.8], [m * 1.2, y + r + 5.2, z - 2.4]], [0.55, 0.45, 0.3, 0.06], 7);
    } else if (kind === 'bighorn' || kind === 'mouflon') for (const m of [-1, 1]) {
        // One full curl: back, down, and forward past the jaw
        const n = 22, at = t => { const a = t * 5.1 + 0.5, q = 5 - t * 1.7; return [m * (1.5 + t * 4.4 + sin(t * PI) * 1.4), y + r * 0.5 - 1.6 + sin(a) * q * 1.1 + 1, z - 2.4 + cos(a) * q * -0.98 + 2.6]; };
        f.use(0xb0936a, 'bark', { jitter: 0.08 }).rod(Array.from({ length: n + 1 }, (_, i) => at(i / n)), Array.from({ length: n + 1 }, (_, i) => 2 * (1 - (i / n) ** 1.4 * 0.86) * (i % 2 ? 1.05 : 0.95)), 9);
    } else if (kind === 'bison') for (const m of [-1, 1]) f.use(0x2a231f, 'plain').rod([[m * 3.9, y + 3, z + 1.6], [m * 7.4, y + 3.8, z + 1.8], [m * 8.8, y + 6.6, z + 1.6], [m * 8, y + 9.6, z + 1]], [1.45, 1.2, 0.85, 0.1], 9);
    else if (kind === 'ibex') for (const m of [-1, 1]) {
        // Scimitars sweeping up and back, knobbed with growth ridges along the front
        const n = 20, at = t => { const a = t * 1.85; return [m * (1.4 + t * 3.2), y + r * 0.8 + sin(a) * 13.6, z - 0.3 - (1 - cos(a)) * 11.4]; };
        f.use(0x8c7a5e, 'bark', { jitter: 0.08 }).rod(Array.from({ length: n + 1 }, (_, i) => at(i / n)), Array.from({ length: n + 1 }, (_, i) => 1.7 * (1 - (i / n) ** 1.2 * 0.82) * (i % 2 ? 1.12 : 0.92)), 8);
    } else if (kind === 'goat') for (const m of [-1, 1]) {
        const n = 12, at = t => { const a = t * 1.6; return [m * (1 + t * 3.6), y + r * 0.8 + sin(a) * 7.4, z - 0.2 - (1 - cos(a)) * 7]; };
        f.use(0x5a4a3a, 'bark', { jitter: 0.08 }).rod(Array.from({ length: n + 1 }, (_, i) => at(i / n)), Array.from({ length: n + 1 }, (_, i) => 1.1 * (1 - (i / n) * 0.86)), 7);
    } else if (kind === 'buffalo') for (const m of [-1, 1]) f.use(0x2e2a26, 'plain').rod([[m * 2.6, y + 3.2, z + 1], [m * 8, y + 3.8, z - 0.4], [m * 13, y + 4.8, z - 4], [m * 15, y + 7.6, z - 9], [m * 13.4, y + 10, z - 13]], [2.2, 2, 1.6, 1, 0.2], 9);
    else if (kind === 'muskox') for (const m of [-1, 1]) {
        // A broad boss over the brow, then down past the eye and hooked up at the tip
        f.use(0xcfc2a8, 'plain').rod([[m * 0.4, y + r * 0.95, z + 0.4], [m * 3.6, y + r * 1.05, z], [m * 6.4, y + r * 0.3, z + 0.6], [m * 7, y - r * 0.8, z + 2]], [2.4, 2.6, 1.9, 1.4], 9)
            .use(0x2a2420, 'plain').rod([[m * 7, y - r * 0.8, z + 2], [m * 7.8, y - r * 0.6, z + 4.4], [m * 8.8, y + r * 0.1, z + 5]], [1.4, 0.9, 0.15], 7);
    } else if (kind === 'aurochs') for (const m of [-1, 1]) { const line = [[m * 2.8, y + 3.4, z + 1], [m * 8, y + 4.4, z + 1.2], [m * 12.6, y + 6.6, z + 4.6], [m * 12.4, y + 11, z + 9.4], [m * 9.4, y + 15, z + 11.4]]; f.use(0xe2d5b8, 'plain').rod(line.slice(0, 4), [1.75, 1.5, 1.2, 0.8], 9).use(0x1e1815, 'plain').rod(line.slice(3), [0.8, 0.08], 9); }
}

// ------------------------------------------------------------------ the inside

function carcass(f, b, { trunk, girth, z0, z1, top, bottom, neck, skull, coatColour, belly, ribs = 8, horn = false, bird = false }) {
    // Trunk of meat, marbled with fat, the colour deepening towards the belly
    const across = (top + bottom) / 2;
    f.clay({ colour: MEAT, surface: 'leather', cell: max(0.4, girth * 0.07), tris: 900, detail: (x, y, z) => (fbm(x * 0.5, y * 0.5, z * 0.5) - 0.5) * girth * 0.12, paint: (p, n, c) => {
        const fat = noise(p[0] * 0.5 + 7, p[1] * 0.45, p[2] * 0.4), bar = sin((p[2] - z0) / (z1 - z0) * PI * ribs * 2.3); toward(c, rgb(0xe9c9ae), soft(0.6, 0.78, fat) * 0.75 + soft(0.5, 0.95, bar) * 0.3); toward(c, rgb(0x5c1a18), soft(across, bottom, p[1]) * 0.5); scaled(c, 0.85 + noise(p[0] * 1.4, p[1] * 1.4, p[2] * 1.4) * 0.35);
    } }, c => trunk.forEach(([x, y, z, rx, ry, rz]) => c.orb(b.meat, [x, y, z], [rx * 0.86, ry * 0.86, rz * 0.92], { k: 2.6 })));
    // Backbone, ribs, shoulder blades and hips
    const t = girth * 0.07 + 0.16, n = 14; f.bone(b.ribs).use(BONE, 'plain', { jitter: 0.06 }); const back = i => [0, top - girth * 0.28 - sin(i / n * PI) * girth * 0.06, mix(z0, z1, i / n)];
    f.rod(Array.from({ length: n + 1 }, (_, i) => back(i)), Array.from({ length: n + 1 }, (_, i) => t * (i % 2 ? 1.9 : 1.25)), 7); for (let i = 1; i < n; i++) { const [, y, z] = back(i); f.rod([[0, y, z], [0, y + t * 3.6 * (1 + sin(i / n * PI) * 0.5), z - t]], [t * 0.7, t * 0.3], 5); }
    for (let i = 0; i < ribs; i++) { const u = i / (ribs - 1), z = mix(z0 - (z0 - z1) * 0.06, mix(z0, z1, 0.64), u), g = girth * (0.74 + sin((0.25 + u * 0.6) * PI) * 0.24), deep = (top - bottom) * (0.82 - u * 0.2), y = top - girth * 0.3; for (const m of [-1, 1]) f.rod([[m * t, y, z], [m * g * 0.72, y - deep * 0.12, z - t * 2], [m * g, y - deep * 0.45, z - t * 4], [m * g * 0.82, y - deep * 0.8, z - t * 3], [m * g * 0.28, y - deep, z]], [t * 1.05, t, t * 0.95, t * 0.8, t * 0.5], 6); }
    f.clay({ colour: BONE, surface: 'plain', cell: max(0.3, girth * 0.06), tris: 260, paint: mottle }, c => { for (const m of [-1, 1]) c.orb(b.ribs, [m * girth * 0.5, top - girth * 0.62, z1 + girth * 0.24], [girth * 0.16, girth * 0.42, girth * 0.5], { turn: [0.5, 0, m * -0.3], k: 0.8 }); c.limb(b.ribs, [-girth * 0.4, top - girth * 0.4, z1 + girth * 0.5], [girth * 0.4, top - girth * 0.4, z1 + girth * 0.5], girth * 0.12, girth * 0.12, { k: 0.8 }); });
    // Neck bones
    f.bone(b.spine).use(BONE, 'plain', { jitter: 0.06 }); const path = neck, m = path.length - 1; for (let i = 0; i < m * 4; i++) { const q = i / 4, j = min(m - 1, Math.floor(q)), p = [0, 1, 2].map(v => mix(path[j][v], path[j + 1][v], q - j)); f.ball(p[0], p[1], p[2], t * (bird ? 1.5 : 2), { seg: 6, rings: 4 }); }
    f.rod(path, t * 1.1, 5);
    bareSkull(f, b, skull, horn, bird);
    // The skin, spread out beside the kill, and two gnawed leg bones
    const far = -(top * 0.62 + girth * 1.3), size = girth * 1.15; f.clay({ colour: coatColour, surface: 'fur', cell: max(0.42, girth * 0.08), tris: 420, detail: coat(0.5, 1.2), paint: (p, n, c) => { const edge = hypot((p[0] - far) / size, p[2] / (size * 1.5)); toward(c, rgb(belly), soft(0.62, 0.95, edge)); mottle(p, n, c); } }, c => { c.orb(b.pelt, [far, 0.5, 0], [size, 0.75, size * 1.5], { k: 1 }); if (!bird) for (const q of [-1, 1]) for (const r of [-1, 1]) c.limb(b.pelt, [far + q * size * 0.6, 0.5, r * size], [far + q * size * 1.35, 0.45, r * size * 1.5], size * 0.24, size * 0.12, { k: 0.8 }); });
    const shank = (bone, x, z, turn, long) => { const a = [x - cos(turn) * long, t * 1.6, z - sin(turn) * long], e = [x + cos(turn) * long, t * 1.6, z + sin(turn) * long]; f.bone(bone).use(BONE, 'plain', { jitter: 0.06 }).rod([a, [x, t * 1.9, z], e], [t * 1.5, t * 1.05, t * 1.4], 7); for (const p of [a, e]) for (const q of [-1, 1]) f.ball(p[0] - sin(turn) * q * t * 1.1, p[1], p[2] + cos(turn) * q * t * 1.1, t * 1.5, { seg: 7, rings: 5 }); };
    shank(b.boneA, top * 0.55, z0 * 0.8, 0.6, girth * 0.85); shank(b.boneB, top * 0.7, -z0 * 0.5, -0.9, girth * 0.7);
}

function bareSkull(f, b, [, y, z, r, long, snout, drop], horn, bird) {
    const hollow = rgb(0x2a211a), tip = [0, y - drop, z + long];
    f.clay({ colour: BONE, surface: 'plain', cell: 0.16 + r * 0.05, tris: 560, blend: 0.6, paint: (p, n, c) => { for (const m of [-1, 1]) { const d = hypot(p[0] - m * r * 0.66, p[1] - y - r * 0.14, p[2] - z - r * 0.9); toward(c, hollow, soft(r * 0.42, r * 0.3, d)); } toward(c, hollow, soft(snout * 1, snout * 0.6, hypot(p[0], p[1] - tip[1] - snout * 0.4, p[2] - tip[2] - snout * 0.5)) * 0.9); mottle(p, n, c); } }, c => {
        c.orb(b.bare, [0, y + r * 0.2, z + r * 0.1], [r * 0.74, r * 0.8, r * 1.1], { k: 0.8 });
        if (bird) c.limb(b.bare, [0, y, z + r * 0.6], tip, r * 0.5, snout * 0.5, { k: 0.5 });
        else c.limb(b.bare, [0, y, z + r * 0.8], tip, r * 0.56, snout * 0.72, { k: 0.8, sx: 0.8 }).limb(b.bare, [0, y - r * 0.72, z + r * 0.5], [0, tip[1] - snout * 0.9, tip[2] - snout * 0.6], r * 0.3, snout * 0.4, { k: 0.3, sx: 1.1 });
        for (const m of [-1, 1]) c.orb(b.bare, [m * r * 0.74, y + r * 0.14, z + r * 0.94], [r * 0.3, r * 0.36, r * 0.36], { cut: true, k: 0.25 });
    });
}

// ------------------------------------------------------------------ the odd ones

function tortoise(f, b) {
    const shell = 0x6d5f3a, skin = 0x77705a, wrinkles = (x, y, z) => (fbm(x * 0.9, y * 1.4, z * 0.9) - 0.5) * 0.7;
    // Plates of the shell: six-sided fields with rings of growth
    const field = (x, z) => { const gx = 6.6, gz = 7.6, j = Math.round(z / gz), off = abs(j) % 2 ? gx / 2 : 0, i = Math.round((x - off) / gx); let best = 9, next = 9; for (let v = j - 1; v <= j + 1; v++) for (let u = i - 1; u <= i + 1; u++) { const cx = u * gx + (abs(v) % 2 ? gx / 2 : 0), d = hypot(x - cx, (z - v * gz) * 0.9); if (d < best) { next = best; best = d; } else if (d < next) next = d; } return [best, next - best]; };
    f.clay({ colour: shell, surface: 'leather', cell: 0.42, tris: 2000, error: 0.03, detail: (x, y, z) => { const [d, e] = field(x * (1 + y * 0.012), z); return y < 7 ? 0 : soft(0, 1.1, e) * 0.7 + cos(d * 4.2) * 0.1; }, paint: (p, n, c) => { const [d, e] = field(p[0] * (1 + p[1] * 0.012), p[2]); toward(c, rgb(0x2c2616), soft(0.9, 0.2, e)); toward(c, rgb(0xa8915a), soft(2, 0.4, d) * 0.55); scaled(c, 0.8 + cos(d * 4.2) * 0.14 + noise(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8) * 0.3); if (n[1] < -0.2) c.rgb = rgb(0x8a6a50); } }, c => c.orb(b.ribs, [0, 8, 0], [12.4, 13.4, 15.4], { k: 1 }).orb(b.ribs, [0, 5, 0], [13.4, 3.4, 16.2], { k: 1.6 }).orb(b.ribs, [0, 4, 0], [11, 9.4, 13.6], { cut: true, k: 0.8 }).above([0, 1, 0], 3.6, 0.6));
    f.clay({ colour: 0xb8a272, surface: 'leather', cell: 0.5, tris: 420, paint: (p, n, c) => { const line = min(abs(p[0]), abs((p[2] + 40) % 6.4 - 3.2)); toward(c, rgb(0x5a4a2c), soft(0.5, 0.2, line) * 0.8); mottle(p, n, c); } }, c => c.orb(b.hide, [0, 4.4, 0], [10.6, 1.4, 13.4]));
    f.clay({ colour: skin, surface: 'leather', cell: 0.4, tris: 1700, detail: wrinkles, paint: (p, n, c) => { scaled(c, 0.62 + fbm(p[0] * 0.9, p[1] * 1.4, p[2] * 0.9) * 0.75); } }, c => {
        for (const [side, m] of SIDES) for (const [end, q] of [['F', 1], ['B', -1]]) { const up = b['up' + end + side], low = b['low' + end + side]; c.limb(up, [m * 7, 7.2, q * 8], [m * 9.6, 4.4, q * 9.6], 3, 2.7, { k: 1.2 }).limb(low, [m * 9.8, 4, q * 9.8], [m * 10, 1.4, q * 10], 2.6, 2.6, { k: 1 }); for (let i = -1; i <= 1; i++) c.orb(low, [m * 10 + i * 1.5, 0.7, q * 10 + 2.2], [0.6, 0.6, 0.8], { k: 0.3 }); }
        c.above([0, 1, 0], 0, 0.2).chain(b.nape, [[0, 7.4, 10], [0, 9.6, 14.4], [0, 12.2, 18]], [2.6, 2, 1.8], { k: 1 }).limb(b.tail, [0, 6, -13.4], [0, 3.4, -17.4], 1.4, 0.3, { k: 0.6 });
    });
    f.clay({ colour: skin, surface: 'leather', cell: 0.26, tris: 520, detail: wrinkles, paint: (p, n, c) => { scaled(c, 0.7 + noise(p[0] * 2, p[1] * 2, p[2] * 2) * 0.5); if (abs(p[1] - 12.2 - p[0] * p[0] * 0.04) < 0.14 && p[2] > 19) scaled(c, 0.3); } }, c => { c.orb(b.face, [0, 13, 19.4], [2.1, 2, 2.9], { k: 0.8 }).orb(b.face, [0, 12.6, 21.6], [1.4, 1.3, 1.4], { k: 0.8 }); });
    f.bone(b.face); for (const m of [-1, 1]) f.use(0x0e0a08, 'plain').ball(m * 1.75, 13.6, 20.6, 0.42, { seg: 7 });
    // Meat fills the shell. On its back the opening faces up.
    f.clay({ colour: MEAT, surface: 'leather', cell: 0.6, tris: 600, detail: (x, y, z) => (fbm(x * 0.5, y * 0.5, z * 0.5) - 0.5) * 1.4, paint: (p, n, c) => { toward(c, rgb(0xe6cfa8), soft(0.58, 0.76, noise(p[0] * 0.5, p[1] * 0.5, p[2] * 0.4)) * 0.8); scaled(c, 0.8 + noise(p[0], p[1], p[2]) * 0.4); } }, c => c.orb(b.meat, [0, 7, 0], [9.6, 4, 12], { k: 1 }));
    f.bone(b.spine).use(BONE, 'plain').rod([[0, 8, 11], [0, 10, 14.6], [0, 12.2, 18]], 0.5, 6); bareSkull(f, b, [0, 13, 19.2, 1.9, 2.6, 0.9, 0.6]);
    for (const [bone, x, z, a] of [[b.boneA, 17, 7, 0.5], [b.boneB, 16, -8, -0.8]]) f.bone(bone).use(BONE, 'plain').rod([[x - cos(a) * 3, 0.7, z - sin(a) * 3], [x, 0.8, z], [x + cos(a) * 3, 0.7, z + sin(a) * 3]], [0.9, 0.55, 0.85], 7);
    f.clay({ colour: 0xb8a272, surface: 'leather', cell: 0.5, tris: 260, paint: mottle }, c => c.orb(b.pelt, [-19, 0.8, 2], [7, 0.9, 9], { turn: [0.06, 0.4, 0.05] }));
}

function ostrich(f, b, g) {
    const plume = (x, y, z) => (noise(x * 0.8, y * 0.5, z * 0.55) - 0.36) * 2.4 + (noise(x * 1.9, y * 1.1, z * 1.3) - 0.5) * 0.8, pink = 0xc99a84, shade = (p, n, c) => scaled(c, 0.7 + noise(p[0] * 0.9, p[1] * 0.6, p[2] * 0.6) * 0.8);
    f.clay({ colour: 0x2a2523, surface: 'fur', cell: 0.52, tris: 2200, blend: 1.6, detail: plume, paint: shade }, c => { c.orb(b.hide, [0, 41, 0], [7.2, 7.4, 10.6], { k: 3 }).orb(b.hide, [0, 42.6, -7], [5.6, 5.8, 6.6], { k: 3 }).orb(b.hide, [0, 40, 6.6], [5, 5.8, 4.4], { k: 2 }); });
    for (const [side, m] of SIDES) {
        const w = b['wing' + side]; f.clay({ colour: 0x2a2523, surface: 'fur', cell: 0.5, tris: 700, detail: plume, paint: (p, n, c) => { toward(c, rgb(0xf0ebe0), soft(-4, -9, p[2]) * 0.95); shade(p, n, c); } }, c => c.orb(w, [m * 7.4, 41.4, -1.4], [1.9, 4.8, 8], { k: 1.6 }).limb(w, [m * 7.4, 39.6, -6], [m * 7, 36.4, -12], 2, 0.8, { k: 1.4 }).limb(w, [m * 7.6, 42.4, -6], [m * 7.6, 39.6, -13], 2, 0.8, { k: 1.4 }));
        const up = b['up' + side], low = b['low' + side]; f.clay({ colour: pink, surface: 'leather', cell: 0.4, tris: 900, blend: 1, detail: (x, y, z) => y < 17 ? (fbm(x, y * 2.2, z) - 0.5) * 0.3 : 0, paint: (p, n, c) => { scaled(c, 0.74 + noise(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7) * 0.4); toward(c, rgb(0x9a7a68), soft(18, 10, p[1]) * 0.5); } }, c => {
            c.orb(up, [m * 3.5, 33.6, -0.6], [3.5, 7, 4.8], { k: 1.6 }).limb(up, [m * 3.5, 28, -0.6], [m * 3.5, 18.4, -3], 3, 1.6, { k: 1.4 }).orb(low, [m * 3.5, 17, -3.2], [1.6, 1.9, 1.7], { k: 0.8 }).limb(low, [m * 3.5, 16, -3], [m * 3.5, 2.8, 0], 1.3, 1.1, { k: 0.8 }).limb(low, [m * 3.5, 1.6, 0], [m * 3.3, 0.9, 5.4], 1.3, 0.8, { k: 0.8 }).limb(low, [m * 3.8, 1.4, 0.4], [m * 5.6, 0.8, 3], 0.8, 0.5, { k: 0.6 }); }); f.bone(low).use(0x2a221d, 'plain').rod([[m * 3.3, 0.9, 5.2], [m * 3.3, 0.4, 7]], [0.7, 0.1], 6);
    }
    f.clay({ colour: pink, surface: 'leather', cell: 0.34, tris: 900, blend: 1, detail: (x, y, z) => (fbm(x * 0.9, y * 2, z * 0.9) - 0.5) * 0.4, paint: (p, n, c) => { toward(c, rgb(0xe6ddd0), soft(1.4, 0.3, abs(p[1] - 46.4))); scaled(c, 0.75 + noise(p[0], p[1], p[2]) * 0.4); } }, c => c.chain([b.nape, b.nape, b.nape2, b.nape2], [[0, 40.4, 7], [0, 45.4, 10.6], [0, 52, 12], [0, 58, 12], [0, 63.4, 12.2]], [3.4, 2, 1.6, 1.4, 1.35], { k: 0.9 }));
    f.clay({ colour: pink, surface: 'leather', cell: 0.24, tris: 620, paint: (p, n, c) => { if (p[2] > 14.8) toward(c, rgb(0x8a6a50), 0.7); scaled(c, 0.82 + noise(p[0] * 2, p[1] * 2, p[2] * 2) * 0.3); if (abs(p[1] - 64.3) < 0.12 && p[2] > 14.4) scaled(c, 0.3); } }, c => c.orb(b.face, [0, 65.2, 12.8], [1.75, 1.6, 2.2], { k: 0.8 }).limb(b.face, [0, 64.8, 14], [0, 64, 18], 1.2, 0.8, { k: 0.8, sx: 1.2 }));
    f.bone(b.face); for (const m of [-1, 1]) f.use(0x0e0a08, 'plain').ball(m * 1.5, 65.8, 13.6, 0.62, { seg: 8 }); for (let i = 0; i < 9; i++) f.use(0x3a322d, 'plain').rod([[(i % 3 - 1) * 0.8, 66.4, 12.6 - Math.floor(i / 3) * 0.7], [(i % 3 - 1) * 1.3, 67.8, 12 - Math.floor(i / 3) * 0.9]], [0.14, 0.04], 4);
    f.clay({ colour: 0xece6da, surface: 'fur', cell: 0.5, tris: 520, detail: plume, paint: shade }, c => { for (let i = -2; i <= 2; i++) c.limb(b.tail, [i * 1.2, 43, -11], [i * 2.4, 45.4 - abs(i) * 1.2, -17.4], 2, 1.1, { k: 1 }); });
    carcass(f, b, { trunk: [[0, 41, 0, 7, 7, 10.4], [0, 42.4, -7, 5.4, 5.6, 6]], girth: g.girth * 0.82, z0: 8, z1: -10, top: 47.4, bottom: 35, neck: [[0, 41, 8], [0, 52, 12], [0, 63, 12.2]], skull: [0, 65, 12.6, 1.7, 5.4, 0.9, 1], coatColour: 0x2a2523, belly: 0xe6ddd0, ribs: 6, bird: true });
}

function peafowl(f, b, g) {
    const feather = (x, y, z) => (noise(x * 2, y * 1.3, z * 1.2) - 0.5) * 0.4, shade = (p, n, c) => scaled(c, 0.7 + noise(p[0] * 1.8, p[1] * 1.4, p[2] * 1.2) * 0.7);
    f.clay({ colour: 0x1f4f9a, surface: 'fur', cell: 0.3, tris: 1300, blend: 0.9, detail: feather, paint: (p, n, c) => { toward(c, rgb(0x3f7a4c), soft(1, -3, p[2]) * 0.9); toward(c, rgb(0x6a5a44), soft(15, 12.6, p[1]) * 0.7); shade(p, n, c); } }, c => c.orb(b.hide, [0, 16, 0.6], [3.7, 3.7, 5.8], { k: 1.4 }).orb(b.hide, [0, 16.4, -4], [2.8, 2.8, 3.6], { k: 1.2 }).orb(b.hide, [0, 16, 4.6], [2.7, 3, 2.4], { k: 1 }));
    f.clay({ colour: 0x1d4fb0, surface: 'fur', cell: 0.24, tris: 700, blend: 0.6, detail: feather, paint: (p, n, c) => { toward(c, rgb(0x1f8a8a), soft(0.5, 1, n[1]) * 0.4 + soft(18, 15, p[1]) * 0.3); shade(p, n, c); } }, c => c.chain([b.nape, b.nape2], [[0, 17, 5], [0, 21.4, 7.2], [0, 25.6, 7.9]], [2.5, 1.5, 1.1], { k: 0.8 }));
    f.clay({ colour: 0x1d4fb0, surface: 'fur', cell: 0.18, tris: 380, paint: (p, n, c) => { if (abs(p[1] - 26.4) < 0.36 && abs(p[0]) > 0.7) c.rgb = rgb(0xf0ece0); mottle(p, n, c); } }, c => c.orb(b.face, [0, 26.6, 8.4], [1.15, 1.2, 1.5], { k: 0.5 }));
    f.bone(b.face).use(0xb8a888, 'plain').rod([[0, 26.4, 9.6], [0, 26, 11.6]], [0.5, 0.06], 6).use(0x0e0a08, 'plain').ball(1.02, 26.8, 8.9, 0.22, { seg: 6 }).ball(-1.02, 26.8, 8.9, 0.22, { seg: 6 }); for (let i = -2; i <= 2; i++) f.use(0x1c2a44, 'plain').rod([[0, 27.6, 7.8], [i * 0.5, 30 - abs(i) * 0.2, 7]], [0.1, 0.06], 4).use(0x2a7ab0, 'plain').ball(i * 0.5, 30.2 - abs(i) * 0.2, 6.95, 0.34, { seg: 5 });
    for (const [side, m] of SIDES) {
        f.clay({ colour: 0x8a7a5e, surface: 'fur', cell: 0.28, tris: 420, detail: feather, paint: (p, n, c) => { toward(c, rgb(0x3a3026), soft(0.1, 0.3, abs(((p[2] * 0.7 + p[1] * 0.3 + 40) % 1) - 0.5)) * 0.55); toward(c, rgb(0x7a4a2a), soft(-3, -6, p[2])); shade(p, n, c); } }, c => c.orb(b['wing' + side], [m * 3.4, 16.6, -0.6], [0.9, 2.5, 4.6], { k: 0.8 }).limb(b['wing' + side], [m * 3.3, 16, -3.4], [m * 2.6, 15.4, -7.6], 1.2, 0.4, { k: 0.8 }));
        const up = b['up' + side], low = b['low' + side]; f.clay({ colour: 0x6a5a44, surface: 'fur', cell: 0.26, tris: 160 }, c => c.limb(up, [m * 1.9, 13, 0], [m * 2, 7, -0.6], 1.5, 0.5)); f.bone(low).use(0x8a7c66, 'plain').rod([[m * 2, 6.6, -0.6], [m * 2, 0.6, 0.2]], [0.42, 0.34], 6); for (const q of [-0.8, 0, 0.8]) f.rod([[m * 2, 0.4, 0.2], [m * 2 + q, 0.2, 2.2]], [0.3, 0.1], 4); f.rod([[m * 2, 0.4, 0.2], [m * 2, 0.2, -1]], [0.26, 0.1], 4);
    }
    // The train: long plumes with an eye at every tip, trailing folded or opened as a fan
    const bronze = rgb(0x3f6a34), eye = (d, c) => { if (d < 0.3) c.rgb = rgb(0x14246a); else if (d < 0.56) c.rgb = rgb(0x1f9aa8); else if (d < 0.84) c.rgb = rgb(0xb07a34); else if (d < 1) c.rgb = rgb(0x8aa83a); };
    const rings = (first, more, from, gap, count) => Array.from({ length: count }, (_, ring) => Array.from({ length: first + ring * more }, (_, i) => [(i + (ring % 2 ? 0.25 : 0.75)) / (first + ring * more), from + ring * gap])).flat(), train = rings(3, 0, 0.3, 0.085, 9), wheel = rings(9, 3, 0.42, 0.17, 4);
    const eyes = (u, v, spread, long, c, spots, size) => { for (const [su, sv] of spots) { const d = hypot((u - su) * spread, (v - sv) * long) / size; if (d < 1) { eye(d, c); return; } } };
    f.sheet({ colour: 0x3f6a34, surface: 'fur', nu: 26, nv: 46, thick: 0.4, paint: (p, u, v, c) => { c.rgb = [...bronze]; scaled(c, 0.6 + noise(u * 34, v * 5, 1) * 0.9); eyes(u, v, 4.4 + v * 9, 34, c, train, 1.35); } }, (u, v) => { const x = (u - 0.5) * 2; return [x * (2.2 + v * 4.6), 17 - v * 13.6 - v * (1 - v) * 2 - x * x * (1.4 + v * 0.6) + sin(u * 40) * 0.12, -5 - v * 33]; }, () => [[b.tail, 1]]);
    f.sheet({ colour: 0x3f6a34, surface: 'fur', nu: 64, nv: 22, thick: 0.35, paint: (p, u, v, c, side) => { c.rgb = side ? [...bronze] : rgb(0x6a5a44); scaled(c, 0.6 + noise(u * 60, v * 4, 1) * 0.9); if (side) eyes(u, v, 100 * v, 27, c, wheel, 2.1); } }, (u, v) => { const a = (u - 0.5) * 3.7, r = 2 + v * 27 * (1 + sin(u * 120) * 0.012); return [sin(a) * r, 16 + cos(a) * r, -6 - v * 4 + cos(a * 2) * v * 1.4]; }, () => [[b.fan, 1]]);
    carcass(f, b, { trunk: [[0, 16, 0.4, 3.4, 3.4, 5.4]], girth: g.girth * 0.8, z0: 4.4, z1: -5, top: 19, bottom: 13, neck: [[0, 17, 5], [0, 21.4, 7.2], [0, 25.6, 7.9]], skull: [0, 26.5, 8.2, 1, 2.8, 0.4, 0.3], coatColour: 0x2c5a8a, belly: 0x3f7a4c, ribs: 5, bird: true });
}

// Fowl on the pheasant's frame: a copper cock pheasant, a red junglefowl with his arched
// tail, a slate-black capercaillie with his tail spread.
const FOWL = {
    pheasant: { body: 0xa8541e, scallop: 0x2a1a10, belly: 0x6a2a14, neck: 0x1f4a3a, ring: 0xece6da, head: 0x1a3a46, face: 0xc0281e, wing: 0x8a6a44, bill: 0xc8b48a, tail: 0xb08a5a, bars: 0x3a2614, tailEnd: [[-1, 15.4, -18], [0, 15.4, -22], [1, 15.4, -18]] },
    junglefowl: { body: 0x7a3218, scallop: 0x3a160c, belly: 0x1a1a14, neck: 0xd8862a, ring: null, head: 0xb83a1e, face: 0xc8241a, wing: 0x223a2c, bill: 0xb8a070, tail: 0x16302a, bars: null, comb: true, tailEnd: [[-1.6, 21, -9], [0, 22.4, -11], [1.6, 21, -9]], arch: true },
    capercaillie: { body: 0x2c2c30, scallop: null, belly: 0x1c3a2c, neck: 0x2a2a2e, ring: null, head: 0x26262a, face: null, brow: 0xc8281e, wing: 0x5a4632, bill: 0xd8d0b8, tail: 0x1c1c1e, bars: null, tailEnd: [[-2.8, 16, -10], [-1, 17, -11.4], [1, 17, -11.4], [2.8, 16, -10]], stout: 1.3, beard: true }
};
function fowl(f, b, g, type) {
    const o = FOWL[type], wide = o.stout || 1, feather = (x, y, z) => (noise(x * 2.4, y * 1.5, z * 1.4) - 0.5) * 0.32, shade = (p, n, c) => scaled(c, 0.72 + noise(p[0] * 2, p[1] * 1.6, p[2] * 1.4) * 0.6);
    f.clay({ colour: o.body, surface: 'fur', cell: 0.26, tris: 1100, blend: 0.8, detail: feather, paint: (p, n, c) => {
        if (o.scallop) toward(c, rgb(o.scallop), soft(0.12, 0.04, abs(((p[2] * 0.9 + p[1] * 0.4 + 40) % 1.6) / 1.6 - 0.5)) * 0.6);
        toward(c, rgb(o.belly), type === 'capercaillie' ? soft(1.5, 4.5, p[2]) * soft(10.6, 13.6, p[1]) * 0.9 : soft(-0.2, -0.8, n[1]) * 0.5); shade(p, n, c); } },
        c => c.orb(b.hide, [0, 12.8, 0.5], [3 * wide, 3, 4.6], { k: 1.2 }).orb(b.hide, [0, 13.1, -3.2], [2.3 * wide, 2.3, 2.9], { k: 1 }).orb(b.hide, [0, 12.8, 3.7], [2.2 * wide, 2.4, 1.9], { k: 0.9 }));
    f.clay({ colour: o.neck, surface: 'fur', cell: 0.2, tris: 500, blend: 0.5, detail: type === 'junglefowl' ? (x, y, z) => (noise(x * 1.6, y * 0.6, z * 1.6) - 0.4) * 0.8 : feather, paint: (p, n, c) => { if (o.ring && abs(p[1] - 15.2) < 0.45) c.rgb = rgb(o.ring); shade(p, n, c); } },
        c => c.chain([b.nape, b.nape2], [[0, 13.6, 4], [0, 17.1, 5.8], [0, 20.5, 6.3]], [2 * wide, 1.25 * wide, 0.9 * wide], { k: 0.7 }));
    f.clay({ colour: o.head, surface: 'fur', cell: 0.15, tris: 320, paint: (p, n, c) => {
        if (o.face && abs(p[0]) > 0.45 && p[2] > 6.4 && p[1] < 21.6) c.rgb = rgb(o.face);
        if (o.brow && abs(p[0]) > 0.5 && p[1] > 21.6 && p[1] < 22.2 && p[2] > 6.2) c.rgb = rgb(o.brow); mottle(p, n, c); } }, c => c.orb(b.face, [0, 21.3, 6.7], [0.95, 1, 1.25], { k: 0.5 }));
    f.bone(b.face).use(o.bill, 'plain').rod([[0, 21.1, 7.7], [0, 20.6, 9.2]], type === 'capercaillie' ? [0.55, 0.12] : [0.4, 0.05], 6).use(0x0e0a08, 'plain').ball(0.82, 21.5, 7.1, 0.18, { seg: 6 }).ball(-0.82, 21.5, 7.1, 0.18, { seg: 6 });
    if (o.comb) f.bone(b.face).use(0xc8241a, 'plain').box(0, 22.1, 6.9, 0.4, 1.4, 2.2, { taper: 0.6 }).ball(0, 19.9, 7.4, 0.55, { sy: 1.5, seg: 6 });
    for (const [side, m] of SIDES) {
        f.clay({ colour: o.wing, surface: 'fur', cell: 0.24, tris: 360, detail: feather, paint: (p, n, c) => { if (type === 'pheasant') toward(c, rgb(0x3a2a1a), soft(0.1, 0.3, abs(((p[2] * 0.8 + 40) % 1) - 0.5)) * 0.5);  shade(p, n, c); } },
            c => c.orb(b['wing' + side], [m * 2.7 * wide, 13.3, -0.5], [0.75, 2, 3.7], { k: 0.7 }).limb(b['wing' + side], [m * 2.6 * wide, 12.8, -2.7], [m * 2.1, 12.3, -6], 1, 0.35, { k: 0.7 }));
        const up = b['up' + side], low = b['low' + side], shin = 0x8a7c66;
        f.clay({ colour: type === 'capercaillie' ? 0x3a3630 : 0x6a4a34, surface: 'fur', cell: 0.22, tris: 140 }, c => c.limb(up, [m * 1.5, 10.4, 0], [m * 1.6, 5.6, -0.5], 1.2, 0.4));
        f.bone(low).use(shin, 'plain').rod([[m * 1.6, 5.3, -0.5], [m * 1.6, 0.5, 0.2]], [0.34, 0.27], 6); for (const q of [-0.7, 0, 0.7]) f.rod([[m * 1.6, 0.4, 0.2], [m * 1.6 + q, 0.2, 1.9]], [0.26, 0.08], 4);
    }
    f.clay({ colour: o.tail, surface: 'fur', cell: 0.2, tris: 520, paint: (p, n, c) => { if (o.bars) toward(c, rgb(o.bars), soft(0.18, 0.06, abs(((-p[2] + 40) % 2.2) / 2.2 - 0.5)) * 0.8); shade(p, n, c); } }, c => {
        for (const [x, y, z] of o.tailEnd) {
            const mid = o.arch ? [x * 0.8, y + 1.2, (z - 4.8) * 0.5 - 2] : null;
            if (mid) c.limb(b.tail, [x * 0.3, 13.6, -4.4], mid, 1.1, 0.7, { k: 0.5, sx: 0.5 }).limb(b.tail, mid, [x, y - 4, z - 2], 0.7, 0.15, { k: 0.5, sx: 0.5 });
            else c.limb(b.tail, [x * 0.5, 13.4, -4.8], [x, y, z], 0.9, 0.15, { k: 0.5, sx: 0.5 });
        }
    });
    carcass(f, b, { trunk: [[0, 12.8, 0.3, 2.7 * wide, 2.7, 4.3]], girth: g.girth * 0.8, z0: 3.5, z1: -4, top: 15.2, bottom: 10.4, neck: [[0, 13.6, 4], [0, 17.1, 5.8], [0, 20.5, 6.3]], skull: [0, 21.2, 6.6, 0.8, 2.2, 0.3, 0.25], coatColour: o.body, belly: o.belly, ribs: 5, bird: true });
}

// A wild horse of the old Iberian kind: dun, with black points, a dark stripe down the
// back, faint zebra bars on the legs, a pale mealy muzzle, eye rings and belly, and a
// two-tone mane. Sculpted finer than the riding horse, with the muscles showing.
function wildHorse(f, b) {
    const DUN = 0xae8554, black = rgb(0x1f1712), stripe = rgb(0x4a3020), mealy = rgb(0xcdb088), pale = rgb(0xd6b888), part = (bone, side, end) => b[bone + end + side];
    const grain = (p, n, c) => scaled(c, 0.93 + noise(p[0] * 0.3, p[1] * 0.3, p[2] * 0.22) * 0.1 + n[1] * 0.05);
    const hide = (p, n, c) => {
        const [x, y, z] = p, leg = y < 28 && abs(x) > 2.2;
        toward(c, pale, soft(-0.2, -0.8, n[1]) * soft(31.5, 27.5, y) * 0.8);
        toward(c, stripe, soft(0.5, 1, n[1]) * soft(36, 41, y) * 0.22);
        if (z > -22 && z < 12) toward(c, stripe, soft(1.25, 0.45, abs(x)) * soft(0.55, 0.85, n[1]) * soft(-22, -19, z) * soft(12, 9, z) * 0.9);
        if (leg) {
            toward(c, black, soft(16.5, 11.5, y) * 0.95);
            toward(c, stripe, soft(0.45, 0.9, sin(y * 2.1 + abs(z) * 0.2)) * soft(14.5, 17, y) * soft(23, 19, y) * 0.28);
        }
        // A faint bar across the withers, as on many duns.
        if (y > 34 && z > 7 && z < 12) toward(c, stripe, soft(1.2, 0.3, abs(z - 9.6 + (y - 40) * 0.25)) * soft(34, 39, y) * 0.35);
        grain(p, n, c);
    };
    f.clay({ colour: DUN, surface: 'hide', cell: 0.42, tris: 5400, blend: 2, detail: coat(0.05, 2), paint: hide }, c => {
        c.orb(b.body, [0, 34.6, 3.5], [7.2, 8.2, 12], { k: 3 }).orb(b.body, [0, 33.8, -5], [7.1, 7.2, 9.5], { k: 3 }).orb(b.body, [0, 36.6, -13.2], [6.9, 7.3, 7.6], { k: 3 }).orb(b.body, [0, 34.4, 13], [5.6, 7, 5.4], { k: 2.5 }).limb(b.body, [0, 40.4, 11], [0, 40.6, -9], 2.6, 2.2, { k: 2.5 });
        // Withers, chest, the line of the belly and the point of the hip.
        c.orb(b.body, [0, 41.6, 9.6], [2.3, 2.8, 4.6], { k: 1.6 }).orb(b.body, [0, 30.6, 15.4], [4.6, 5.4, 3], { k: 1.6 }).orb(b.body, [0, 28.6, 0], [5.8, 2.6, 9], { k: 2.4 });
        for (const [s, m] of SIDES) {
            const F = part('up', s, 'F'), f2 = part('low', s, 'F'), B = part('up', s, 'B'), b2 = part('low', s, 'B');
            c.orb(b.body, [m * 4.6, 37.6, 9.8], [1.9, 5.2, 3.2], { k: 1.4, turn: [-0.45, 0, 0] }).orb(b.body, [m * 5.2, 39.2, -10.4], [1.6, 2, 2.2], { k: 1.4 });
            c.orb(F, [m * 4.5, 32.4, 13], [3, 6.6, 4.5], { k: 1.8 }).orb(F, [m * 4.9, 27, 14.4], [2.1, 3.6, 2.6], { k: 1.2 }).limb(F, [m * 4.6, 26.4, 14.6], [m * 4.6, 16.8, 15], 2.6, 1.55, { k: 1.2 })
                .orb(f2, [m * 4.6, 15.2, 15.3], [1.55, 1.9, 1.75], { k: 0.6 }).limb(f2, [m * 4.6, 14, 15.1], [m * 4.6, 6, 14.8], 1.15, 1, { k: 0.6, sx: 0.85 }).orb(f2, [m * 4.6, 4.9, 14.75], [1.35, 1.35, 1.55], { k: 0.6 }).limb(f2, [m * 4.6, 4.4, 14.9], [m * 4.6, 2.6, 15.7], 1.05, 1.25, { k: 0.5 });
            c.orb(B, [m * 4.3, 32.4, -13.4], [3.5, 7.2, 5.9], { k: 1.8 }).orb(B, [m * 4.6, 25.4, -14.6], [2.6, 3.6, 3.4], { k: 1.4 }).limb(B, [m * 4.5, 24, -14], [m * 4.6, 18.6, -14.8], 2.6, 1.7, { k: 1.2 })
                .orb(b2, [m * 4.6, 15.4, -17], [1.4, 2.4, 2], { k: 0.7 }).limb(B, [m * 4.6, 19, -14.6], [m * 4.6, 15.6, -16.8], 1.7, 1.4, { k: 0.7 }).limb(b2, [m * 4.6, 14.6, -17], [m * 4.6, 6, -15.8], 1.2, 1, { k: 0.6, sx: 0.85 })
                .orb(b2, [m * 4.6, 4.9, -15.8], [1.35, 1.35, 1.55], { k: 0.6 }).limb(b2, [m * 4.6, 4.4, -15.6], [m * 4.6, 2.6, -14.7], 1.05, 1.25, { k: 0.5 });
        }
        c.chain(b.neck, [[0, 37, 13], [0, 43.6, 18.6], [0, 48.4, 21.6]], [5.8, 4.4, 3.2], { k: 2, sx: 0.74 }).limb(b.neck, [0, 34.6, 16], [0, 45, 22.6], 3.6, 2, { k: 2, sx: 0.8 }).limb(b.neck, [0, 42.4, 13.6], [0, 50.2, 20.8], 2.4, 1.4, { k: 1.6, sx: 0.6 });
    });
    for (const [s, m] of SIDES) for (const [end, z] of [['F', 16], ['B', -14.6]]) {
        f.bone(part('low', s, end)).use(0x3b3632, 'plain').spin(m * 4.6, 0, z - 0.3, [[1.5, 0], [1.46, 0.3], [1.28, 1.6], [1.12, 2.5], [0.9, 2.7]], { seg: 14 });
    }
    // The head hangs at about 45 degrees. `at(t, d, x)`: t runs along the face from the poll (0)
    // to the muzzle (1), d goes down from the line of the face towards the jaw.
    const P = [52.4, 22.2], L = 16.4, U = [-0.72, 0.695], D = [-0.695, -0.72];
    const at = (t, d = 0, x = 0) => [x, P[0] + U[0] * L * t + D[0] * d, P[1] + U[1] * L * t + D[1] * d];
    const along = p => ((p[1] - P[0]) * U[0] + (p[2] - P[1]) * U[1]) / L, depth = p => (p[1] - P[0]) * D[0] + (p[2] - P[1]) * D[1];
    const eye = at(0.3, 1.55), nostril = at(0.955, 1.65);
    f.clay({ colour: DUN, surface: 'hide', cell: 0.24, tris: 2600, blend: 0.9, paint: (p, n, c) => {
        const t = along(p), d = depth(p);
        toward(c, stripe, soft(1.2, -0.4, d) * soft(0.7, 0.2, t) * 0.25);
        toward(c, mealy, soft(0.8, 0.95, t) * 0.38 + soft(4.2, 5.8, d) * soft(0.45, 0.75, t) * 0.25);
        toward(c, rgb(0x5a4434), soft(0.94, 1.02, t) * soft(1.2, 3, d) * 0.35);
        toward(c, mealy, soft(1.5, 0.85, hypot(abs(p[0]) - 2.35, p[1] - eye[1], p[2] - eye[2])) * 0.45);
        if (p[1] > 55.4) toward(c, black, soft(55.4, 57.4, p[1]) * 0.85);
        if (t > 0.9 && abs(d - 3.75) < 0.18) toward(c, black, 0.7);
        if (hypot(abs(p[0]) - 1.45, p[1] - nostril[1], p[2] - nostril[2]) < 0.75) toward(c, black, 0.9);
        grain(p, n, c);
    } }, c => {
        const o = (centre, radii, k) => c.orb(b.skull, centre, radii, { k });
        o(at(0.02, 2.3), [2.15, 2.2, 2.2], 1.2); o(at(0.2, 1.95), [2.75, 2.3, 2.3], 1.4);
        c.limb(b.skull, at(0.18, 2.2), at(0.62, 2.35), 2.3, 1.9, { k: 1.4 }).limb(b.skull, at(0.62, 2.35), at(0.86, 2.4), 1.9, 2.05, { k: 1.2 });
        o(at(0.36, 5.3), [1.5, 2.3, 2.3], 1.4);
        c.limb(b.skull, at(0.42, 5.3), at(0.84, 3.95), 1.55, 1.15, { k: 1.2 });
        o(at(0.9, 2.45), [2.1, 2.2, 2.2], 1); o(at(0.985, 3), [1.7, 1.25, 1.25], 0.7); o(at(0.89, 4.5), [1.1, 1.05, 1.3], 0.6);
        for (const m of [-1, 1]) {
            c.orb(b.skull, at(0.36, 4.5, m * 1.7), [1.3, 3.15, 3.15], { k: 1.2 });
            c.orb(b.skull, at(0.27, 0.95, m * 2.2), [0.85, 0.7, 1.35], { k: 0.7 });
            c.limb(b.skull, at(0.36, 2.7, m * 2.05), at(0.56, 2.9, m * 1.75), 0.6, 0.38, { k: 0.6 });
            c.orb(b.skull, at(0.95, 1.7, m * 1.35), [0.85, 1, 0.9], { k: 0.5 }).orb(b.skull, at(0.965, 1.6, m * 1.5), [0.38, 0.72, 0.45], { cut: true, k: 0.2 });
            const base = at(0.01, 0.35, m * 1.55);
            c.limb(b.skull, base, [m * 2.4, base[1] + 5, base[2] + 0.9], 1.25, 0.16, { k: 0.4, sx: 0.62 }).orb(b.skull, [m * 2, base[1] + 2.4, base[2] + 0.75], [0.5, 1.6, 0.42], { cut: true, k: 0.2 });
        }
    });
    // Dark, set in under the brow: no white glint.
    f.bone(b.skull).use(0x1c120c, 'plain', { jitter: 0 }); for (const m of [-1, 1]) f.ball(m * 2.55, eye[1], eye[2], 0.72, { seg: 10, rings: 7, sx: 0.62, sy: 0.8 });
    // Mane: dark at the root, paler at the edge, falling to one side; then the forelock.
    const roots = rgb(0x1e1611), tips = rgb(0x8a6a48);
    f.clay({ colour: 0x1e1611, surface: 'fur', cell: 0.3, tris: 1300, detail: (x, y, z) => (noise(x * 2.4, y * 0.3, z * 2.6) - 0.42) * 1.3, paint: (p, n, c) => { c.rgb = [...roots]; toward(c, tips, soft(0.5, 2.6, abs(p[0])) * 0.55); scaled(c, 0.72 + noise(p[0] * 3, p[1] * 0.4, p[2] * 3) * 0.7); } }, c => {
        for (let i = 0; i < 12; i++) { const t = i / 11, z = mix(22.6, 9.4, t), y = mix(52.6, 42, t) + sin(t * PI) * 1.1, fall = 5.4 + sin(t * PI) * 2.6 + (i % 3) * 0.6; c.limb(b.neck, [0, y + 0.9, z], [1.6 + t * 1.4, y - fall, z + 0.5 + (i % 2) * 0.4], 1.3, 0.5, { k: 0.6 }); }
        c.limb(b.skull, [0, 53.6, 22.4], [0.3, 49.6, 26], 1, 0.3, { k: 0.6 }).limb(b.skull, [0, 53.6, 22.4], [-0.5, 49, 25.4], 0.85, 0.25, { k: 0.6 });
    });
    // Tail: a dun dock, then long dark hair to below the hocks, with loose strands.
    f.clay({ colour: 0x1e1611, surface: 'fur', cell: 0.3, tris: 900, detail: (x, y, z) => (noise(x * 2.6, y * 0.28, z * 2.6) - 0.42) * 1.2, paint: (p, n, c) => { c.rgb = [...roots]; if (p[1] > 35) toward(c, rgb(0x6a4c32), soft(35, 38, p[1]) * 0.7); scaled(c, 0.7 + noise(p[0] * 3, p[1] * 0.35, p[2] * 3) * 0.75); } },
        c => c.chain(b.tail, [[0, 38.6, -19], [0, 37.4, -22.2], [0, 29.4, -24.6], [0.4, 19, -25.4], [0.2, 11.6, -24.6]], [1.1, 1.9, 2.3, 1.8, 0.4], { k: 1 }));
    f.bone(b.tail).use(0x241a14, 'fur'); for (let i = 0; i < 5; i++) { const a = i * 1.3, x = cos(a) * 1.4, z = -24.6 + sin(a) * 1.1; f.rod([[x * 0.6, 30, z + 0.3], [x * 1.1, 20, z - 0.4], [x * 1.3, 11.4 - (i % 2) * 1.6, z]], [0.34, 0.26, 0.05], 5); }
}

export function wild(f, b, type, g) {
    if (type === 'tortoise') return tortoise(f, b);
    if (FOWL[type]) return fowl(f, b, g, type);
    if (type === 'ostrich') return ostrich(f, b, g);
    if (type === 'peafowl') return peafowl(f, b, g);
    const flesh = { ...b, body: b.hide, neck: b.nape, skull: b.face };
    if (type === 'boar') {
        beast(f, flesh, 'boar', { wild: true, tip: 0x9a8a74 });
        return carcass(f, b, { trunk: [[0, 25, 5, 8.4, 9.6, 10.6], [0, 23, -7, 7.6, 8, 11]], girth: g.girth, z0: 12, z1: -17, top: 33, bottom: 15.4, neck: [[0, 26, 13], [0, 24.6, 21]], skull: [0, 24, 22, 4.8, 12, 2.2, 5], coatColour: 0x54433a, belly: 0x2b211c });
    }
    if (type === 'snowBear') {
        beast(f, flesh, 'bear', { coat: 0xe6dcc4, dark: 0xc4b89c, muzzle: 0xd9d0bc, tip: 0xfaf6ec, wild: true });
        return carcass(f, b, { trunk: [[0, 29, 5, 9.4, 10, 12.6], [0, 28, -7, 9.4, 9.4, 12]], girth: g.girth, z0: 14, z1: -18, top: 38, bottom: 18.6, neck: [[0, 33, 16], [0, 33.6, 24]], skull: [0, 34.6, 25, 5, 12, 2.2, 2.6], coatColour: 0xece7da, belly: 0xb8ac96 });
    }
    if (type === 'brownBear') {
        beast(f, flesh, 'bear', { coat: 0x6b4a30, dark: 0x2e2016, muzzle: 0x9a7a56, tip: 0xb8925e, wild: true });
        return carcass(f, b, { trunk: [[0, 29, 5, 9.4, 10, 12.6], [0, 28, -7, 9.4, 9.4, 12]], girth: g.girth, z0: 14, z1: -18, top: 38, bottom: 18.6, neck: [[0, 33, 16], [0, 33.6, 24]], skull: [0, 34.6, 25, 5, 12, 2.2, 2.6], coatColour: 0x6b4a30, belly: 0x4a3222 });
    }
    if (type === 'wildHorse') {
        wildHorse(f, flesh);
        return carcass(f, b, { trunk: [[0, 34.6, 3.5, 7.2, 8.2, 12], [0, 33.8, -5, 7.1, 7.2, 9.5]], girth: g.girth, z0: 14, z1: -16, top: 42.6, bottom: 26.6, neck: [[0, 37, 13], [0, 43.6, 18.6], [0, 48.4, 21.6]], skull: [0, 49, 23.4, 2.6, 9.2, 1.7, 7.4], coatColour: 0xa07a4e, belly: 0xd8c4a0 });
    }
    hoofed(f, b, type);
    const s = KINDS[type], [r, long, snout, drop] = s.head, root = BEASTS[type].head, t = s.trunk;
    carcass(f, b, { trunk: t, girth: g.girth, z0: BEASTS[type].l * 0.96, z1: -BEASTS[type].l * 1.06, top: t[t.length > 4 ? 2 : 0][1] + t[t.length > 4 ? 2 : 0][4] + (t.length > 4 ? 2 : 0), bottom: t[0][1] - t[0][4] * 0.9, neck: s.neck[0], skull: [0, root[1], root[2], r, long, snout, drop], coatColour: s.coat, belly: s.belly });
}
