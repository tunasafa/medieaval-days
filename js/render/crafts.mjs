// What the crafts (js/crafts.js) look like: tools in the hand, ploughs, nets, and what stands round a building site.
// A tool lies along +z from the grip of the right hand, where scripts of js/render/moves.mjs hold it; ploughs go towards +z.
import { build, peoples } from './architecture.mjs';
import { TRUNK } from './rig.mjs';
import { wagonWheel, crate, logPile, pennant, drying } from './props.mjs';

const SIDES = [-1, 1], { PI, sin, cos, round, max, min } = Math, TAU = PI * 2;
const ASH = 0xb1814c, IRON = 0x505760, STEEL = 0xc5d5d9, BRASS = 0xe0ac55, ROPE = 0xdec48a;
const timberOf = people => peoples[people].palette.timber;
export const GRIP = [-7.6, 17.9, 0];
const inHand = (key, draw) => build(key, f => f.at(...GRIP, () => draw(f)));

// ---- In the hand
export const TOOL_OF = { dig: 'stick', spear: 'spear', cast: 'net' };
export const toolModel = name => inHand('craft:tool:' + name, f => {
    if (name !== 'net') {
        f.use(0x743c26, 'leather').beam([0, 0, -6], [0.2, 0, 5], 1.26, 1.26, 7);
        for (const z of [-6, -4, 4]) f.use(ROPE, 'cloth').beam([0.1, 0, z], [0.1, 0, z + 1.2], 1.4, 1.4, 7);
    }
    if (name === 'stick') {
        // A digging stick: a hardened point, a stone ring for weight, a peg for the foot
        f.use(ASH, 'logs').beam([0, 0, -13], [0.4, 0, 6], 0.95, 1.05, 7).beam([0.4, 0, 6], [0, 0, 24], 1.05, 0.9, 7).use(0x4a3626, 'logs').beam([0, 0, 24], [0, 0, 29], 0.9, 0.15, 7);
        f.use(0x8d8a80, 'rock').at(0.3, 0, -9, () => f.lathe(0, -1.3, 0, [[1, 0], [2.2, 0.5], [2.4, 1.3], [2.2, 2.1], [1, 2.6]], { seg: 9 }), { rx: PI / 2 }).use(ASH, 'logs').beam([-3.4, 0, 20], [0.4, 0, 20.4], 0.7, 0.8, 5);
    } else if (name === 'spear') {
        // A fishing spear with three barbed prongs
        f.use(ASH, 'logs').beam([0, 0, -20], [0, 0, 24], 0.8, 0.75, 7);
        f.use(IRON, 'iron').beam([0, 0, 20], [0, 0, 25], 1.12, 1.45, 7).beam([0, 0, -18], [0, 0, -21], 1, 0.8);
        for (const z of [20, 23]) f.use(BRASS, 'bronze').beam([0, 0, z], [0, 0, z + 1.2], 1.5);
        for (const x of [-2.4, 0, 2.4]) {
            const tip = x ? 35 : 37;
            f.use(0x97a8b8, 'metal').beam([x * 0.35, 0, 24], [x, 0, 27], 0.57, 0.46, 5).beam([x, 0, 27], [x, 0, tip - 2], 0.46, 0.36, 5);
            f.use(STEEL, 'metal').beam([x, 0, tip - 2], [x, 0, tip], 0.66, 0.04, 5).beam([x, 0, tip - 1], [x + (x < 0 ? 1.25 : -1.25), 0, tip - 3.6], 0.42, 0.08, 4);
        }
    } else {
        // The net gathered in the hand, its weights hanging down
        f.use(0x43736a, 'cloth').ball(0, -5, 1, 3.6, { sy: 1.6, sz: 0.8, seg: 8, lump: 0.12 });
        for (let i = 0; i < 8; i++) {
            const x = 3.6 * cos(i * PI / 4), z = 2.9 * sin(i * PI / 4), end = [x * 1.3, -13 - i % 3, 1 + z];
            f.use(ROPE, 'cloth').beam([0, 2, 0], [x, -5, z + 1], 0.5, 0.45, 4).beam([x, -5, z + 1], end, 0.45, 0.4, 4);
            f.use(IRON, 'metal').ball(...end, 0.95, { seg: 5, rings: 3 });
        }
        f.use(0xad5432, 'leather').cyl(0, -2, 0.25, 2.4, 2.5, { seg: 8, r2: 1.5 });
    }
});
export const seedBag = () => build('craft:seedbag', f => {
    f.use(0x805031, 'leather').bar([4, 24, 6], [-6, 34, 2], 1.6, 0.65);
    f.use(0xd2b17d, 'cloth').lathe(4.6, 16, 5.6, [[0.1, 0], [3.4, 1], [4.6, 4], [3.7, 8]], { seg: 9 });
    f.use(0x85482a, 'leather').lathe(4.6, 23, 5.6, [[4.1, 0], [4.2, 1.7], [3.1, 1.7]], { seg: 9 });
    f.use(0xe9b74e, 'thatch').ball(4.6, 24, 5.6, 3.5, { sy: 0.38, half: true, seg: 9, rings: 3 });
    for (let i = 0; i < 7; i++) f.use(0xffde87, 'plain').ball(4.6 + cos(i * 2.4) * i * 0.45, 25.3 - i * 0.1, 5.6 + sin(i * 2.4) * i * 0.45, 0.5, { seg: 4, rings: 3 });
});

// Offset every other row by half a knot so crossed strands meet in a diamond mesh.
export const NET_TOP = 9;
export const spreadNet = () => build('craft:net:spread', f => {
    const spokes = 14, rows = 6;
    const knot = (i, j) => {
        const t = j / rows, a = (i + (j % 2) * 0.5) * TAU / spokes;
        return [cos(a) * 25 * t, (1 - t * t) * NET_TOP, sin(a) * 25 * t];
    };
    for (let i = 0; i < spokes; i++) {
        f.use(0xf6e8bf, 'cloth', { jitter: 0.03 });
        for (let j = 1; j <= rows; j++) {
            const here = knot(i, j);
            f.beam(here, knot(i, j - 1), 0.35, 0.35, 3);
            if (j > 1) f.beam(here, knot(i + (j % 2 ? 1 : -1), j - 1), 0.35, 0.35, 3);
        }
        f.use(0xd99c45, 'cloth').beam(knot(i, rows), knot(i + 1, rows), 0.74, 0.74, 5);
        f.use(0x4a5863, 'metal').ball(...knot(i, rows), 1.24, { seg: 5, rings: 3 });
    }
    f.use(0xb7672c, 'leather').cyl(0, NET_TOP - 1, 0, 2, 2, { seg: 8, r2: 1.2 });
});
export const RING = 60, FLOATS = 14;
export const ringRope = () => build('craft:net:ring', f => {
    const n = FLOATS * 3, spot = (i, r, y) => [cos(i / n * TAU) * r, y, sin(i / n * TAU) * r];
    const edge = i => spot(i, RING, i % 3 ? 0.32 : 1.1);
    for (let i = 0; i < n; i++) {
        f.use(ROPE, 'cloth').beam(edge(i), edge(i + 1), 0.9, 0.9, 4);
        const knot = spot(i + 0.5, RING - 4, -2.6);
        f.use(0x99b9a2, 'cloth').beam(edge(i), knot, 0.44, 0.44, 3).beam(knot, edge(i + 1), 0.44, 0.44, 3);
    }
});
export const netFloat = people => build('craft:net:float:' + people, f => {
    f.use(0xcc8e4a, 'bark').cyl(0, -1.4, 0, 2, 3.1, { seg: 8, r2: 3.4 });
    f.use(0xf5ebca, 'cloth').cyl(0, 1.7, 0, 3.45, 1.35, { seg: 8, r2: 3.1 });
    f.use(0xffffff, 'damask', { team: 0.85 }).cyl(0, 3, 0, 3.15, 2.7, { seg: 8, r2: 1.6 });
    f.use(0x623821, 'logs').cyl(0, 5.7, 0, 0.84, 0.8, { seg: 5 });
});
export const fishModel = () => build('craft:fish', f => {
    // Dark blue back, silvery flanks, pale belly. The tail narrows before the fork.
    const sections = [[-5, 0.28], [-2, 0.75], [1, 1], [4, 0.76], [5.8, 0.12]];
    const point = ([z, r], i) => [cos(i * PI / 4) * r * 1.35, sin(i * PI / 4) * r * 2.2, z];
    for (let i = 0; i < 8; i++) {
        f.use([0x6bafb4, 0x295970, 0x295970, 0x6bafb4, 0xd4e7e8, 0xffefd1, 0xffefd1, 0xd4e7e8][i], 'scales');
        for (let j = 1; j < sections.length; j++) {
            const a = sections[j - 1], b = sections[j];
            f.quad(point(a, i), point(a, i + 1), point(b, i + 1), point(b, i));
        }
    }
    f.use(0xcf7841, 'scales').quad([0, 1.8, 1.8], [0, 3.5, -0.8], [0, 2.8, -1.6], [0, 1.2, -2.5], true);
    for (const s of SIDES) {
        f.quad([0, 0.6 * s, -4], [0, 2.85 * s, -8.6], [0, 0, -7.3], [0, 0, -4], true);
        f.quad([s, 0, 2], [s * 2.5, -1, 0], [s * 2.7, -1.2, -1.4], [s, -0.8, 0.4], true);
    }
    for (const s of SIDES) {
        f.use(0xf0b14f, 'metal').beam([s * 0.5, 0.5, 3.65], [s * 1.18, 0.5, 3.65], 0.55, 0.55, 7);
        f.use(0x192331, 'metal').beam([s * 1.17, 0.5, 3.65], [s * 1.24, 0.5, 3.65], 0.32, 0.32, 6);
    }
});

// The padded girth follows the animal's torso. Tie the shafts or traces to the brass rings.
export const HARNESS_RING = Object.fromEntries(Object.entries(TRUNK).map(([kind, [width, height]]) => [kind, [width + 2.6, height, 6]]));
export const harness = kind => build('craft:harness:' + kind, f => {
    const [pin, y, z] = HARNESS_RING[kind], w = pin - 1.3, h = TRUNK[kind][2] + (kind === 'bear' ? 3.8 : 1.6);
    const point = (a, z) => [w * cos(a), y + h * sin(a), z - 2 * sin(a)];
    for (let i = 0; i < 16; i++) {
        const a = i * TAU / 16, b = (i + 1) * TAU / 16;
        const strip = (from, to) => f.quad(point(a, from), point(b, from), point(b, to), point(a, to), true);
        f.use(0x623522, 'leather'); strip(2, 4); strip(8, 10);
        f.use(0xffffff, 'damask', { team: 0.75 }); strip(4, 8);
    }
    for (const s of SIDES) {
        f.use(0x72422b, 'leather').bar([s * w, y, 6], [s * w * 0.77, y - 2, 17], 2.8);
        f.use(BRASS, 'bronze').beam([s * (w - 1), y, z], [s * pin, y, z], 2.6, 2.4, 9);
    }
});
export const trace = () => build('craft:trace', f => f.use(0x6a3924, 'leather').cyl(0, 0, 0, 1.05, 1, { seg: 6 }));

// ---- Ploughs. The blade is at the origin, the hands of whoever steers it at z = -22.
export const TEAM = 72;                                                         // from the blade forward to the middle of the beast
export const PLOUGH_AXLE = { y: 8, z: 27, radius: 9.4 };
export const SWINGLETREE = [10.5, 18, 45];
export const ploughWheels = people => build('craft:plough:wheels:' + people, f => {
    f.use(IRON, 'iron').beam([-11, 0, 0], [11, 0, 0], 1.4);
    wagonWheel(f, 10.5, PLOUGH_AXLE.radius, 2.4, 6, peoples[people].palette);
});
export const ploughModel = (people, level) => build(`craft:plough:${people}:${level}`, f => {
    const wood = timberOf(people), deep = level === 2;
    // Two stilts, bent like horns, and the peg between them
    for (const s of SIDES) {
        f.use(ASH, 'logs').beam([s * 1.6, 3, -2], [s * 4, 13, -13], 1.6, 1.3).beam([s * 4, 13, -13], [s * 5.6, 21, -21], 1.3, 1.1);
        f.use(0x653a2b, 'leather').beam([s * 5.6, 21, -21], [s * 5.8, 21.6, -27], 1.4, 1.6);
        f.use(deep ? BRASS : ROPE, deep ? 'bronze' : 'cloth').beam([s * 5.6, 20.8, -20.6], [s * 5.7, 21.1, -22.4], 1.65);
        f.use(ROPE, 'cloth').beam([s * 3.6, 11, -11], [s * 4.1, 13.4, -13.6], 1.75);
    }
    f.use(wood, 'logs').beam([-5.6, 12, -12], [5.6, 12, -12], 1.15);
    f.use(0xb28152, 'logs');
    if (!deep) {
        // The scratch plough: one crooked limb runs from the sole up into the beam
        f.beam([0, 0.4, -7], [0, -1.5, 6], 2.3, 2, 7).beam([0, 1, -3], [0, 13, 11], 2.2, 2, 7).beam([0, 13, 11], [0, 17, 30], 2, 1.7, 7).beam([0, 17, 30], [0, 18, 49], 1.7, 1.4, 7);
        f.use(IRON, 'iron').beam([0, -0.8, 2], [0, -1.6, 7], 2.7, 3.4, 7);
        f.use(STEEL, 'metal').beam([0, -1.6, 7], [0, -2.6, 15], 3.4, 0.2, 5);
        f.use(ROPE, 'cloth').beam([0, 6, 2.8], [0, 9.8, 7.3], 2.65);
        f.use(wood, 'logs').beam([0, 1, 4], [0, 16, 23], 1.05);
    } else {
        // Wheels carry the beam, a knife cuts the turf, the blade undercuts it and the board lays it over
        f.box(0, -1, -2, 3.6, 3.4, 20, { bottom: true }).beam([0, 2, -6], [0, 14, -4], 2, 1.8, 6).beam([0, 13, -8], [0, 15, 24], 2.3, 2, 7).beam([0, 15, 24], [0, 18.5, 49], 1.8, 1.4, 7);
        f.use(IRON, 'iron').box(0, -1, 13, 1.5, 19, 4, { taperZ: 0.6 }).box(0, 12.4, 13, 5.4, 4.6, 5);
        f.use(STEEL, 'metal').bar([0, -1, 15], [0, 12.4, 14.5], 1.1);
        f.use(BRASS, 'bronze').beam([-3.2, 14.7, 13], [3.2, 14.7, 13], 1);
        // A rolled mouldboard flares out from the share. The cutting edge is polished by the soil.
        const blade = (t, v) => [1 + t * (10 + 3 * v) - 3.6 * sin(PI * v), -1.5 + t * 2 + v * (6 + t * 6), 13 - t * 23 - v * (7 - t * 6)];
        for (let i = 0; i < 5; i++) {
            const a = i / 5, b = (i + 1) / 5;
            f.use(i === 0 || i === 4 ? STEEL : 0x8999a5, 'metal', { jitter: 0 });
            for (let j = 0; j < 5; j++) f.quad(blade(j / 5, a), blade((j + 1) / 5, a), blade((j + 1) / 5, b), blade(j / 5, b), true);
        }
        f.use(IRON, 'iron').bar([0, 3, -6], blade(0.85, 0.65), 2.4).bar([0, 2, 6], [1, -1.4, 13], 2.8);
        const { y, z } = PLOUGH_AXLE;
        f.use(wood, 'logs').box(0, y, z, 5, 8, 4).box(0, y - 2, z, 14, 4, 4);
        for (const s of SIDES) f.use(IRON, 'iron').bar([s * 6, y, z], [s * 1.5, 15, z], 1.6);
        f.use(0xffffff, 'damask', { team: 0.88 }).box(0, 12.9, z, 5.4, 4.7, 8);
        for (const end of [-4, 4]) f.use(BRASS, 'bronze').box(0, 12.6, z + end, 5.7, 5.4, 1.2);
    }
    // Swingletree behind the beast. The two traces are fitted when it turns.
    const [half, up, forward] = SWINGLETREE;
    f.use(wood, 'logs').beam([-half - 1.5, up, forward], [half + 1.5, up, forward], 1.6);
    f.use(ROPE, 'cloth').beam([0, 17.8, 42], [0, 18.6, 48], 2.15);
    for (const s of SIDES) {
        f.use(deep ? BRASS : ROPE, deep ? 'bronze' : 'cloth').beam([s * (half - 1.5), up, forward], [s * (half + 1.1), up, forward], 2);
    }
});

// ---- Building sites
const ladder = (f, x, z, ry, h, lean) => f.at(x, 0, z, () => {
    const foot = h * lean; f.use(0xa98252, 'logs', { jitter: 0.1 });
    for (const s of SIDES) f.beam([s * 7, -3, foot], [s * 5.6, h, 0], 1.7, 1.3, 5);
    for (let i = 1; i < h / 9; i++) { const t = i * 9 / h; f.beam([-6.6 + t, i * 9, foot * (1 - t)], [6.6 - t, i * 9, foot * (1 - t)], 0.95, 0.95, 4); }
}, { ry });
// A scaffold of poles and decks stands round every site. With the invention it also gets guard rails, crossed braces and cloths.
const decksOf = h => max(1, round(h / (h > 120 ? 40 : 34)));
// How high it stands: always up to a finished deck, so that every ladder leans on something. The next deck goes up in one swift lift.
export function scaffoldRise(h, done) {
    const decks = decksOf(h), part = min(1, done * 1.8) * (decks - 1), whole = Math.floor(part), t = max(0, (part - whole - 0.75) * 4);
    return part >= decks - 1 ? h + 40 : (1 + whole + t * t * (3 - 2 * t)) * h / decks + 6;
}
// One side of a scaffold: poles, and decks from end to end. `foot`: how far the poles go into the ground.
function scaffoldSide(f, { count, length, along, off, s }, h, level, foot = 4) {
    const levels = decksOf(h);
    const at = (u, y, out = 0) => along ? [u, y, s * (off + out)] : [s * (off + out), y, u];
    for (let i = 0; i <= count; i++) {
        const u = -length + 2 * length * i / count; f.use(0x8f6d42, 'logs', { jitter: 0.14 });
        f.beam(at(u, -foot, 7), at(u, h + 16, 7), 2.3, 2, 5);
        for (let j = 1; j <= levels; j++) {
            const y = j * h / levels - 4;
            f.use(0x744c32, 'logs').beam(at(u, y, -7), at(u, y, 11), 1.7, 1.7, 4);
            f.use(ROPE, 'cloth').cyl(...at(u, y - 2, 7), 2.9, 4, { seg: 5, cap: false });
        }
    }
    for (let j = 1; j <= levels; j++) {
        const y = j * h / levels; f.use(0xb08a58, 'planks', { jitter: 0.12 }); const [px, , pz] = at(0, 0);
        for (const strip of [-4, 2.4]) f.box(px + (along ? 0 : s * strip), y - 2.6, pz + (along ? s * strip : 0), along ? length * 2 : 6, 2.4, along ? 6 : length * 2, { bottom: true });
        if (level) f.use(0x9a7748, 'logs').beam(at(-length, y + 13, 7), at(length, y + 13, 7), 1.2, 1.2, 4);
        for (let i = 0; i < count; i++) if ((i + j) % 2) {
            const u = -length + 2 * length * i / count, v = u + 2 * length / count;
            f.use(0x784c2d, 'logs').bar(at(u, y - h / levels, 8.4), at(v, y - 3, 8.4), 2.3);
            if (level) f.use(ASH, 'planks').bar(at(v, y - h / levels, 6), at(u, y - 3, 6), 2.3);
        }
    }
    if (!level) return;
    // Striped, wind-blown cloths over the outer rails, clear of the stairway.
    const span = min(30, length * 1.3 / count);
    f.at(...at(length - length / count, h + 13, 7), () => {
        drying(f, 0, 0, 0, span, 23, 0xffffff, 0.8);
        for (const end of SIDES) drying(f, end * span * 0.55, 0, 0, span * 0.11, 23, 0xf3da9f);
    }, { ry: along ? (s < 0 ? PI : 0) : s * PI / 2 });
}
// Along a section of wall, on both sides of it. Its ends stay open, for the next section or a tower.
export const wallScaffold = (long, depth, h, level) => build(`craft:wallsite:${long}:${depth}:${h}:${level}`, f => {
    const off = depth / 2 + 9, decks = decksOf(h), rise = h / decks;
    for (const s of SIDES) {
        scaffoldSide(f, { count: max(1, round(long / 54)), length: long / 2 - 7, along: 1, off, s }, h, level, 28);
        for (let j = 0; j < decks; j++) f.at((j % 2 ? 1 : -1) * s * long * 0.16, j * rise, s * (off + 1), () => ladder(f, 0, 0, 0, rise + 5, 0.16), { ry: s > 0 ? 0 : PI });
    }
});
export function siteModel(w, d, h, level) {
    return build(`craft:site:${w}:${d}:${h}:${level}`, f => {
        const a = w * 0.45, b = d * 0.43;
        // Stone, timber, a mortar trough
        f.at(w * 0.34, 0, d * 0.56, () => { crate(f, 0, 0, 0, 14); for (let i = 0; i < 6; i++) f.use(0xa9a294, 'ashlar').box(-22 - i % 3 * 10, (i / 3 | 0) * 7, 0, 9, 7, 7); f.use(0x8a6a44, 'planks').box(26, 0, 3, 22, 6, 12, { taper: 1.15 }).use(0xcfc6b2, 'plaster').box(26, 4, 3, 21, 1.8, 11); });
        logPile(f, -w * 0.3, d * 0.56, min(60, w * 0.3), 0, 2);
        const n = max(2, round(w / 62)), m = max(2, round(d / 62)), levels = decksOf(h);
        for (const s of SIDES) { scaffoldSide(f, { count: n, length: a, along: 1, off: b, s }, h, level); scaffoldSide(f, { count: m, length: b, along: 0, off: a, s }, h, level); }
        // Ladders from deck to deck
        const rise = h / levels; for (let j = 0; j < levels; j++) f.at(-a * 0.5 + (j % 2) * a * 0.5, j * rise, b + 1, () => ladder(f, 0, 0, 0, rise + 5, 0.16));
    });
}
// The hoist: a tower of beams with a tread wheel at its foot; the arm on top turns, the rope runs and the load rises.
export const HOIST = { arm: 92, hook: 6 };
export const hoistTower = (people, h, side = -1) => build(`craft:hoist:${people}:${h}:${side}`, f => {
    const wood = timberOf(people), half = 13, steps = max(2, round(h / 34));
    f.use(0x8d8674, 'masonry').box(0, -8, 0, 40, 13, 40, { taper: 0.94 }).use(wood, 'logs', { jitter: 0.1 });
    for (const x of SIDES) for (const z of SIDES) {
        f.use(wood, 'logs').beam([x * half, 3, z * half], [x * half * 0.8, h, z * half * 0.8], 3, 2.4);
        f.use(IRON, 'iron').box(x * half, 4, z * half, 6.4, 9, 6.4);
        f.use(BRASS, 'bronze').box(x * half, 10, z * half, 6.8, 1.5, 6.8);
    }
    for (let j = 0; j < steps; j++) {
        const y0 = 5 + j * (h - 6) / steps, y1 = 5 + (j + 1) * (h - 6) / steps, k0 = half * (1 - 0.2 * y0 / h), k1 = half * (1 - 0.2 * y1 / h);
        for (const s of SIDES) {
            const o = j % 2 ? s : -s;
            f.use(0xa57949, 'boards').bar([-o * k0, y0, s * k0], [o * k1, y1, s * k1], 2.6).bar([s * k0, y0, o * k0], [s * k1, y1, -o * k1], 2.6);
            f.use(0x805034, 'logs').bar([-k1, y1, s * k1], [k1, y1, s * k1], 3.6).bar([s * k1, y1, -k1], [s * k1, y1, k1], 3.6);
            for (const z of SIDES) f.use(ROPE, 'cloth').cyl(s * k1, y1 - 2.3, z * k1, 3.4, 4.6, { seg: 6 });
        }
    }
    // Axle bearing, winding drum and the running line up to the pivot.
    const axle = side * 13;
    f.use(wood, 'logs').box(axle, 20, 0, 5, 7, 27);
    f.use(IRON, 'iron').beam([axle, 24, 0], [side * 18, 24, 0], 5, 5, 10);
    f.use(ROPE, 'cloth').beam([side * 19, 24, -4], [side * 19, h + 3, -4], 0.8).beam([side * 19, h + 3, -4], [0, h + 8, 0], 0.8);
    f.use(ASH, 'boards').box(0, h - 1, 0, 38, 4, 33, { bottom: true });
    f.use(IRON, 'iron').cyl(0, h + 3, 0, 10, 4, { seg: 14 });
    f.use(BRASS, 'bronze').cyl(0, h + 4, 0, 10.4, 1.4, { seg: 14 });
});
export const hoistWheel = people => build(`craft:hoist:wheel:${people}`, f => {
    // Turns about x, beside the tower
    const wood = timberOf(people), r = 23; f.use(wood, 'planks', { jitter: 0.1 });
    for (const x of [-6, 6]) for (let i = 0; i < 16; i++) { const a = i * PI / 8, b = a + PI / 8; f.bar([x, cos(a) * r, sin(a) * r], [x, cos(b) * r, sin(b) * r], 2, 3.4); if (i % 4 === 0) f.bar([x, 0, 0], [x, cos(a) * r, sin(a) * r], 2, 2.4); }
    f.use(0xb08a58, 'planks'); for (let i = 0; i < 24; i++) { const a = i * PI / 12; f.beam([-6, cos(a) * (r - 1), sin(a) * (r - 1)], [6, cos(a) * (r - 1), sin(a) * (r - 1)], 1.1, 1.1, 4); }
    f.use(0x4a3a2a, 'logs').beam([-18, 0, 0], [18, 0, 0], 2.6, 2.6, 8);
    for (const s of SIDES) {
        f.use(IRON, 'iron').beam([s * 4, 0, 0], [s * 8, 0, 0], 6, 6, 10);
        f.use(ROPE, 'cloth').beam([s * 8, 0, 0], [s * 14, 0, 0], 4.1, 4.1, 10);
        f.use(BRASS, 'bronze').beam([s * 14, 0, 0], [s * 16, 0, 0], 5, 4.2, 10);
        for (let i = 0; i < 4; i++) {
            const y = cos(i * PI / 2) * r, z = sin(i * PI / 2) * r;
            f.beam([s * 6, y, z], [s * 8, y, z], 1.7, 1.35);
        }
    }
});
export const hoistArm = people => build(`craft:hoist:arm:${people}`, f => {
    const p = peoples[people].palette, L = HOIST.arm, hub = L - 5;
    f.use(p.timber, 'logs').beam([0, 0, 0], [0, 38, 0], 4.5, 3.2, 8);
    f.use(ASH, 'boards').bar([-36, 8, 0], [0, 9, 0], 6).bar([0, 9, 0], [hub, 23, 0], 5.2);
    f.use(p.timber, 'logs').bar([2, 29, 0], [32, 14, 0], 3.8);
    for (const y of [6, 11, 33]) f.use(IRON, 'iron').cyl(0, y, 0, 4.8, 3, { seg: 8 });
    for (const s of SIDES) {
        f.use(ROPE, 'cloth').beam([-32, 10, s * 3], [0, 36, s * 3], 0.9).beam([0, 36, s * 3], [hub, 25, s * 3], 0.9);
        // Straps wrap beneath the counterweight, and cheeks hold the tip pulley on its pin.
        f.use(IRON, 'iron').box(-30 + s * 4.5, -4.4, 0, 2, 15, 16, { bottom: true });
        f.bar([hub - 9, 21.5, s * 2.7], [hub, 24, s * 2.7], 3.8);
    }
    f.use(0xb7afa2, 'ashlar').box(-30, -4, 0, 15, 11, 14, { bottom: true });
    f.use(BRASS, 'bronze').box(-30, 2, 0, 15.8, 1.6, 16.4);
    f.use(ROPE, 'cloth').beam([0, 29, 0], [hub, 28, 0], 0.75);
    f.use(0xb87e3d, 'bronze').beam([hub, 24, -2.6], [hub, 24, 2.6], 4.5, 4.5, 14);
    f.use(BRASS, 'metal').beam([hub, 24, -5.3], [hub, 24, 5.3], 1.7, 1.7, 8);
    pennant(f, 0, 36, 0, p, 19, 1.05);
    f.use(BRASS, 'bronze').ball(0, 55, 0, 2, { seg: 7, rings: 4 });
});
export const hoistRope = () => build('craft:hoist:rope', f => f.use(ROPE, 'cloth').cyl(0, 0, 0, 0.75, 1, { seg: 5 }));
export const hoistLoad = kind => build('craft:hoist:load:' + kind, f => {
    // The block and iron hook travel back empty after each delivery.
    f.use(IRON, 'iron').cyl(0, HOIST.hook - 3, 0, 2.1, 4, { seg: 8 });
    f.use(BRASS, 'bronze').cyl(0, HOIST.hook - 2, 0, 2.3, 1.7, { seg: 8 });
    f.use(0x858f97, 'metal').beam([0, 4, 0], [-1.6, 0.5, 0], 1.1).beam([-1.6, 0.5, 0], [1, -0.5, 0], 1.1).beam([1, -0.5, 0], [2, 2, 0], 1.1, 0.3);
    if (kind === 'hook') return;
    const stone = kind === 'stone', end = stone ? 13 : 14, bottom = stone ? -23.3 : -25.6;
    f.use(ROPE, 'cloth');
    for (const s of SIDES) {
        // A sling on each end runs over the shoulders, down the sides and underneath.
        for (const z of [-8.7, 8.7]) {
            const shoulder = [s * end, stone ? -12.5 : -19, z];
            if (stone) {
                const corner = [s * 8, -5.7, z * 0.8];
                f.beam([0, 0, 0], corner, 0.8).beam(corner, shoulder, 0.8);
            } else f.beam([0, 0, 0], shoulder, 0.8);
            f.beam(shoulder, [s * end, bottom, z], 0.8);
        }
        f.beam([s * end, bottom, -8.7], [s * end, bottom, 8.7], 0.8);
    }
    if (stone) {
        f.use(ASH, 'planks').box(0, -23, 0, 28, 2.4, 17, { bottom: true });
        for (let i = 0; i < 5; i++) f.use(0xb0a998, 'ashlar').box(-8 + i % 3 * 8.4 + (i > 2 ? 4 : 0), -20.6 + (i > 2 ? 7 : 0), 0, 7.8, 7, 13);
    } else for (let i = 0; i < 5; i++) {
        const y = -23 + (i > 2 ? 4.4 : 0), z = -5 + i % 3 * 5 + (i > 2 ? 2.4 : 0), l = 23 + i % 3;
        f.use(i % 2 ? ASH : 0x825131, 'bark').beam([-l, y, z], [l, y, z], 2.5, 2.4, 7);
        for (const s of SIDES) f.use(0xe4b977, 'logs').beam([s * l, y, z], [s * (l + 0.2), y, z], 2.1, 2.1, 7);
    }
});
