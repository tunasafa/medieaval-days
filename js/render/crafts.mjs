// What the crafts (js/crafts.js) look like: tools in the hand, ploughs, nets, and what stands round a building site.
// A tool lies along +z from the grip of the right hand, where scripts of js/render/moves.mjs hold it; ploughs go towards +z.
import { build, peoples } from './architecture.mjs';
import { wheel, crate, logPile } from './props.mjs';

const SIDES = [-1, 1], { PI, sin, cos, round, max, min } = Math, TAU = PI * 2;
const ASH = 0x9a7348, IRON = 0x5b6066, ROPE = 0xc2ab7c;
const timberOf = people => peoples[people].palette.timber;
const inHand = (key, draw) => build(key, f => f.at(-7.6, 17.9, 0, () => draw(f)));

// ---- In the hand
export const TOOL_OF = { dig: 'stick', spear: 'spear', cast: 'net' };
export const toolModel = name => inHand('craft:tool:' + name, f => {
    if (name === 'stick') {
        // A digging stick: a hardened point, a stone ring for weight, a peg for the foot
        f.use(ASH, 'logs').beam([0, 0, -13], [0.4, 0, 6], 0.95, 1.05, 7).beam([0.4, 0, 6], [0, 0, 24], 1.05, 0.9, 7).use(0x4a3626, 'logs').beam([0, 0, 24], [0, 0, 29], 0.9, 0.15, 7);
        f.use(0x8d8a80, 'rock').at(0.3, 0, -9, () => f.lathe(0, -1.3, 0, [[1, 0], [2.2, 0.5], [2.4, 1.3], [2.2, 2.1], [1, 2.6]], { seg: 9 }), { rx: PI / 2 }).use(ASH, 'logs').beam([-3.4, 0, 20], [0.4, 0, 20.4], 0.7, 0.8, 5);
    } else if (name === 'spear') {
        // A fishing spear with three barbed prongs
        f.use(ASH, 'logs').beam([0, 0, -20], [0, 0, 24], 0.8, 0.75, 7);
        f.at(0, 0, 22, () => f.cyl(0, 0, 0, 1.15, 3, { seg: 7 }), { rx: PI / 2 }).use(IRON, 'metal');
        for (const x of [-1.7, 0, 1.7]) f.beam([x * 0.4, 0, 24], [x, 0, 27], 0.38, 0.38, 5).beam([x, 0, 27], [x, 0, 35], 0.38, 0.12, 5).beam([x, 0, 34], [x + (x < 0 ? 0.9 : -0.9), 0, 32.4], 0.12, 0.3, 4);
    } else {
        // The net gathered in the hand, its weights hanging down
        f.use(0xa8966e, 'cloth').ball(0, -4, 1, 3.4, { sy: 1.9, sz: 0.8, seg: 8, lump: 0.16 }).ball(0, 1.4, 0, 1.7, { seg: 7 }).use(0x8f7f5a, 'cloth');
        for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.5; f.beam([x * 0.7, -8, 1], [x * 1.3, -14 + (i % 2) * 2.4, 1.6], 0.55, 0.3, 4).use(0x6a6c70, 'metal').ball(x * 1.3, -14.6 + (i % 2) * 2.4, 1.6, 0.8, { seg: 5 }).use(0x8f7f5a, 'cloth'); }
    }
});
export const seedBag = () => build('craft:seedbag', f => f.use(0xb59a68, 'cloth').ball(4.6, 20.5, 5.6, 4.4, { sy: 0.9, sz: 0.75, seg: 9, lump: 0.08 }).use(0xe0bd62, 'plain').cyl(4.6, 22.6, 5.6, 3, 1.2, { seg: 8 }).use(0x7a6242, 'cloth').beam([4, 24, 6], [-6, 34, 2], 0.6, 0.6, 4));

// ---- Nets on the water. Real cords rather than a painted cloth: one looks through them.
export const spreadNet = () => build('craft:net:spread', f => {
    const R = 25, spokes = 14, rings = [0.22, 0.44, 0.66, 0.85, 1], spot = (i, t) => { const a = i / spokes * TAU; return [cos(a) * R * t, (1 - t * t) * 9, sin(a) * R * t]; };
    f.use(0xf0e4bf, 'cloth', { jitter: 0.04 });
    for (let i = 0; i < spokes; i++) { let last = [0, 9.2, 0]; for (const t of rings) { const next = spot(i + (rings.indexOf(t) % 2) * 0.5, t); f.beam(last, next, 0.42, 0.42, 3); last = next; } }
    rings.forEach((t, k) => { for (let i = 0; i < spokes; i++) f.beam(spot(i + (k % 2) * 0.5, t), spot(i + 1 + (k % 2) * 0.5, t), k === 4 ? 0.75 : 0.42, k === 4 ? 0.75 : 0.42, 3); });
    f.use(0x5c5f64, 'metal'); for (let i = 0; i < spokes; i++) f.ball(...spot(i, 1), 1.05, { seg: 5 });
});
export const RING = 60;
export const ringRope = () => build('craft:net:ring', f => {
    f.use(0xb59d68, 'cloth'); const n = 40, spot = (i, r, y) => [cos(i / n * TAU) * r, y, sin(i / n * TAU) * r];
    for (let i = 0; i < n; i++) { f.beam(spot(i, RING, 0.8), spot(i + 1, RING, 0.8), 0.85, 0.85, 4); if (i % 2) f.beam(spot(i, RING, 0.6), spot(i + 1, RING * 0.9, -3.2), 0.4, 0.4, 3).beam(spot(i, RING, 0.6), spot(i - 1, RING * 0.9, -3.2), 0.4, 0.4, 3); }
});
export const netFloat = people => build('craft:net:float:' + people, f => f.use(0xc79a5e, 'bark').ball(0, 1.4, 0, 3, { sy: 0.72, seg: 9 }).use(0xffffff, 'cloth', { team: 1 }).cyl(0, 2.9, 0, 1.5, 1.2, { seg: 8 }));
export const fishModel = () => build('craft:fish', f => f.use(0xaab8bc, 'scales').ball(0, 0, 0, 2.2, { sx: 0.55, sy: 0.85, sz: 2.5, seg: 8 }).use(0x7f9298, 'scales').tri([0, 0, -4.6], [0, 2.6, -8], [0, -2.4, -8]).tri([0, 0, -4.6], [0, -2.4, -8], [0, 2.6, -8]).tri([0, 1.4, 1.6], [0, 3.6, -1.4], [0, 1.4, -2.2]).tri([0, 1.4, 1.6], [0, 1.4, -2.2], [0, 3.6, -1.4]));

// ---- Ploughs. The blade is at the origin, the hands of whoever steers it at z = -22.
export const TEAM = 72;                                                         // from the blade forward to the middle of the beast
export const ploughModel = (people, level) => build(`craft:plough:${people}:${level}`, f => {
    const wood = timberOf(people), deep = level === 2;
    f.use(wood, 'logs', { jitter: 0.08 });
    // Two stilts, bent like horns, and the peg between them
    for (const s of SIDES) f.beam([s * 1.6, 3, -2], [s * 4, 13, -13], 1.6, 1.3, 6).beam([s * 4, 13, -13], [s * 5.6, 21, -21], 1.3, 1.1, 6).beam([s * 5.6, 21, -21], [s * 5.8, 21.6, -26], 1.1, 1.2, 6);
    f.beam([-3.4, 12, -12], [3.4, 12, -12], 0.9, 0.9, 5);
    if (!deep) {
        // The scratch plough: one crooked limb runs from the sole up into the beam
        f.beam([0, 0.4, -7], [0, -1.5, 6], 2.3, 2, 7).beam([0, 1, -3], [0, 13, 11], 2.2, 2, 7).beam([0, 13, 11], [0, 17, 30], 2, 1.7, 7).beam([0, 17, 30], [0, 20, 58], 1.7, 1.4, 7);
        f.use(IRON, 'metal').at(0, -1.6, 5, () => f.cone(0, 0, 0, 2.5, 9, { seg: 4 }), { rx: PI / 2 + 0.12 }).use(ROPE, 'cloth').cyl(0, 6, 5.2, 2.7, 2.6, { seg: 8 });
    } else {
        // Wheels carry the beam, a knife cuts the turf, the blade undercuts it and the board lays it over
        f.box(0, -1, -2, 3.6, 3.4, 20, { bottom: true }).beam([0, 2, -6], [0, 14, -4], 2, 1.8, 6).beam([0, 13, -8], [0, 15, 24], 2.3, 2, 7).beam([0, 15, 24], [0, 20, 58], 1.8, 1.4, 7);
        f.use(IRON, 'metal').box(0, 3, 13, 1.2, 15, 3.2, { taperZ: 0.6 }).at(0.6, -1.8, 8, () => f.cone(0, 0, 0, 3.6, 11, { seg: 4 }), { rx: PI / 2 + 0.1 }).box(0, 15.4, 13, 4.6, 2.4, 5);
        f.use(0x7b8288, 'iron'); const curl = t => [3 + t * 7.5, 1 + t * 1.2, 5 - t * 15], lip = t => [1.8 + t * 11.5, 10.5 + t * 1.8, 4 - t * 14];
        for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4; f.quad(curl(a), curl(b), lip(b), lip(a), true); }
        f.use(wood, 'logs').beam([-11, 8, 27], [11, 8, 27], 1.4, 1.4, 6).box(0, 8, 27, 5, 8, 4); for (const s of SIDES) f.at(s * 10.5, 8, 27, () => wheel(f, 0, 0, 0, s < 0 ? 8 : 9.4, wood, 2.2, 6), { ry: PI / 2 });
        f.use(0xffffff, 'cloth', { team: 1 }).box(0, 12.4, 18, 5, 1.6, 6);
    }
    // The bar behind the beast, and the two traces along its flanks
    f.use(wood, 'logs').beam([-11, 18, 45], [11, 18, 45], 1.3, 1.3, 6).use(0x6a4a30, 'leather');
    for (const s of SIDES) f.beam([s * 10.5, 18, 45], [s * 10.8, 21, 66], 0.55, 0.55, 4).beam([s * 10.8, 21, 66], [s * 8.6, 25, 86], 0.55, 0.55, 4);
});

// ---- Building sites
const ladder = (f, x, z, ry, h, lean) => f.at(x, 0, z, () => {
    const foot = h * lean; f.use(0xa98252, 'logs', { jitter: 0.1 });
    for (const s of SIDES) f.beam([s * 7, -3, foot], [s * 5.6, h, 0], 1.7, 1.3, 5);
    for (let i = 1; i < h / 9; i++) { const t = i * 9 / h; f.beam([-6.6 + t, i * 9, foot * (1 - t)], [6.6 - t, i * 9, foot * (1 - t)], 0.95, 0.95, 4); }
}, { ry });
export function siteModel(w, d, h, level) {
    return build(`craft:site:${w}:${d}:${h}:${level}`, f => {
        const a = w * 0.45, b = d * 0.43, tall = min(h, 110);
        // Stone, timber, a mortar trough
        f.at(w * 0.34, 0, d * 0.56, () => { crate(f, 0, 0, 0, 14); for (let i = 0; i < 6; i++) f.use(0xa9a294, 'ashlar').box(-22 - i % 3 * 10, (i / 3 | 0) * 7, 0, 9, 7, 7); f.use(0x8a6a44, 'planks').box(26, 0, 3, 22, 6, 12, { taper: 1.15 }).use(0xcfc6b2, 'plaster').box(26, 4, 3, 21, 1.8, 11); });
        logPile(f, -w * 0.3, d * 0.56, min(60, w * 0.3), 0, 2);
        if (!level) {
            // Nothing but ladders, and trestles to stand on
            const n = max(1, min(4, round(w / 190)));
            for (let i = 0; i < n; i++) { const x = -a * 0.72 + (n > 1 ? i / (n - 1) : 0.3) * a * 1.44; ladder(f, x, b, 0, tall, 0.3); if (n > 1 || w > 120) ladder(f, x * 0.8, -b, PI, tall * 0.9, 0.3); }
            for (const s of SIDES) ladder(f, s * a, -b * 0.25 * s, s * PI / 2, tall * 0.86, 0.3);
            for (const x of [-a * 0.2, a * 0.42]) { f.use(0x8f6d42, 'logs'); for (const s of SIDES) f.beam([x + s * 14, -2, b + 22], [x + s * 11, 18, b + 16], 1.6, 1.4, 5).beam([x + s * 14, -2, b + 8], [x + s * 11, 18, b + 15], 1.6, 1.4, 5); f.use(0xb08a58, 'planks').box(x, 18, b + 15.5, 36, 2.4, 11, { bottom: true }); }
            return;
        }
        const n = max(2, round(w / 62)), m = max(2, round(d / 62)), levels = max(1, round(h / 40));
        for (const [count, length, along, off] of [[n, a, 1, b], [m, b, 0, a]]) for (const s of SIDES) {
            const at = (u, y, out = 0) => along ? [u, y, s * (off + out)] : [s * (off + out), y, u];
            for (let i = 0; i <= count; i++) {
                const u = -length + 2 * length * i / count; f.use(0x8f6d42, 'logs', { jitter: 0.14 });
                f.beam(at(u, -4, 7), at(u, h + 8, 7), 2.3, 2, 5);
                for (let j = 1; j <= levels; j++) f.beam(at(u, j * h / levels - 4, -7), at(u, j * h / levels - 4, 10), 1.5, 1.5, 4);
            }
            for (let j = 1; j <= levels; j++) {
                const y = j * h / levels; f.use(0xb08a58, 'planks', { jitter: 0.12 }); const [px, , pz] = at(0, 0);
                for (const strip of [-4, 2.4]) f.box(px + (along ? 0 : s * strip), y - 2.6, pz + (along ? s * strip : 0), along ? length * 2 : 6, 2.4, along ? 6 : length * 2, { bottom: true });
                f.use(0x9a7748, 'logs').beam(at(-length, y + 13, 7), at(length, y + 13, 7), 1.2, 1.2, 4);
                for (let i = 0; i < count; i++) if ((i + j) % 2) { const u = -length + 2 * length * i / count; f.beam(at(u, y - h / levels, 8.4), at(u + 2 * length / count, y - 3, 8.4), 1.3, 1.3, 4); }
            }
        }
        // Ladders from deck to deck
        const rise = h / levels; for (let j = 0; j < levels; j++) f.at(-a * 0.5 + (j % 2) * a * 0.5, j * rise, b + 1, () => ladder(f, 0, 0, 0, rise + 5, 0.16));
    });
}
// The hoist: a tower of beams with a tread wheel at its foot; the arm on top turns, the rope runs and the load rises.
export const HOIST = { arm: 92, drop: 12 };
export const hoistTower = (people, h) => build(`craft:hoist:${people}:${h}`, f => {
    const wood = timberOf(people), half = 13, steps = max(2, round(h / 34));
    f.use(0x8d8674, 'masonry').box(0, -8, 0, 40, 13, 40, { taper: 0.94 }).use(wood, 'logs', { jitter: 0.1 });
    for (const x of SIDES) for (const z of SIDES) f.beam([x * half, 3, z * half], [x * half * 0.8, h, z * half * 0.8], 2.6, 2.1, 6);
    for (let j = 0; j < steps; j++) {
        const y0 = 5 + j * (h - 6) / steps, y1 = 5 + (j + 1) * (h - 6) / steps, k0 = half * (1 - 0.2 * y0 / h), k1 = half * (1 - 0.2 * y1 / h);
        for (const s of SIDES) { const o = j % 2 ? s : -s; f.beam([-o * k0, y0, s * k0], [o * k1, y1, s * k1], 1.4, 1.4, 4).beam([s * k0, y0, o * k0], [s * k1, y1, -o * k1], 1.4, 1.4, 4); f.beam([-k1, y1, s * k1], [k1, y1, s * k1], 1.5, 1.5, 4).beam([s * k1, y1, -k1], [s * k1, y1, k1], 1.5, 1.5, 4); }
    }
    f.use(wood, 'planks').box(0, h - 1, 0, 30, 4, 30, { bottom: true }).use(IRON, 'metal').cyl(0, h + 3, 0, 8, 2.4, { seg: 14 });
});
export const hoistWheel = people => build(`craft:hoist:wheel:${people}`, f => {
    // Turns about x, beside the tower
    const wood = timberOf(people), r = 23; f.use(wood, 'planks', { jitter: 0.1 });
    for (const x of [-6, 6]) for (let i = 0; i < 16; i++) { const a = i * PI / 8, b = a + PI / 8; f.bar([x, cos(a) * r, sin(a) * r], [x, cos(b) * r, sin(b) * r], 2, 3.4); if (i % 4 === 0) f.bar([x, 0, 0], [x, cos(a) * r, sin(a) * r], 2, 2.4); }
    f.use(0xb08a58, 'planks'); for (let i = 0; i < 24; i++) { const a = i * PI / 12; f.beam([-6, cos(a) * (r - 1), sin(a) * (r - 1)], [6, cos(a) * (r - 1), sin(a) * (r - 1)], 1.1, 1.1, 4); }
    f.use(0x4a3a2a, 'logs').beam([-22, 0, 0], [22, 0, 0], 2.6, 2.6, 8).use(ROPE, 'cloth'); for (const s of SIDES) f.beam([s * 17, 0, 0], [s * 9, 0, 0], 3.8, 3.8, 9);
});
export const hoistArm = people => build(`craft:hoist:arm:${people}`, f => {
    const wood = timberOf(people), L = HOIST.arm; f.use(wood, 'logs', { jitter: 0.08 });
    f.beam([0, 2, 0], [0, 34, 0], 4, 3, 8).beam([0, 9, 0], [L, 25, 0], 3.2, 2.2, 7).beam([0, 32, 0], [L - 6, 25, 0], 1, 0.8, 4).beam([-34, 11, 0], [2, 9, 0], 2.8, 3.2, 7).beam([0, 32, 0], [-31, 12, 0], 1, 1, 4).beam([20, 13, 0], [2, 26, 0], 1.7, 1.7, 5);
    f.use(0x8b8475, 'ashlar').box(-32, 0, 0, 13, 13, 14).use(IRON, 'metal').box(-32, 12.6, 0, 14, 1.4, 4).at(L - 1, 23.4, 0, () => f.cyl(0, -1.6, 0, 4.2, 3.2, { seg: 12, bottom: true }), { rx: PI / 2 });
    f.use(0xffffff, 'cloth', { team: 1 }).box(8, 34, 0, 15, 8, 0.7, { bottom: true }).use(wood, 'logs').beam([0, 33, 0], [0, 45, 0], 1.1, 0.8, 5);
});
export const hoistRope = () => build('craft:hoist:rope', f => f.use(ROPE, 'cloth').cyl(0, 0, 0, 0.75, 1, { seg: 5 }));
export const hoistLoad = kind => build('craft:hoist:load:' + kind, f => {
    // Hangs from the origin
    f.use(IRON, 'metal').cyl(0, -3, 0, 1.6, 4, { seg: 7 }).use(ROPE, 'cloth'); for (const x of SIDES) for (const z of SIDES) f.beam([0, -2, 0], [x * 11, -20, z * 6], 0.5, 0.5, 4);
    if (kind === 'stone') { f.use(0xa98252, 'planks').box(0, -23, 0, 28, 2.4, 17, { bottom: true }).use(0xb0a998, 'ashlar'); for (let i = 0; i < 5; i++) f.box(-8 + i % 3 * 8.4 + (i > 2 ? 4 : 0), -20.6 + (i > 2 ? 7 : 0), 0, 7.8, 7, 13, { bottom: true }); }
    else for (let i = 0; i < 5; i++) f.use([0xa98252, 0x9a7446][i % 2], 'logs').beam([-24, -23 + (i > 2 ? 4.4 : 0), -5 + i % 3 * 5 + (i > 2 ? 2.4 : 0)], [24, -23 + (i > 2 ? 4.4 : 0), -5 + i % 3 * 5 + (i > 2 ? 2.4 : 0)], 2.5, 2.3, 7);
});
