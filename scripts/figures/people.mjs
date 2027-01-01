import { noise, fbm, clamp01, soft, mix } from './clay.mjs';
import { NOCK } from '../../js/render/moves.mjs';

// Sculpted people. They are built around the bones in js/render/rig.mjs, face +z
// and have their right hand at -x. `look` sets the proportions of the whole cast.

const { sin, cos, abs, max, min, atan2, hypot, PI } = Math, TAU = PI * 2;
export const METAL = 0xaeb4bb, WOOD = 0x7d5834, GOLD = 0xe6a032, LEATHER = 0x5a3a22;
export const look = { head: 1, hand: 1.12, limb: 1, gear: 1 };

const scaled = (c, k) => { c.rgb = c.rgb.map(v => v * k); };
const toward = (c, rgb, t) => { c.rgb = c.rgb.map((v, i) => mix(v, rgb[i], t)); };
// Light from above and wear below, painted into the colours like a miniature.
const wash = (strength = 1, low = 0, high = 44) => (p, n, c) => scaled(c, 1 + strength * (n[1] * 0.13 + (noise(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7) - 0.5) * 0.22 + ((p[1] - low) / (high - low) - 0.6) * 0.22));
const muddy = (strength = 0.5, level = 9) => { const base = wash(); return (p, n, c) => { base(p, n, c); toward(c, [0.12, 0.085, 0.05], strength * soft(level, 0, p[1] + noise(p[0], p[1] * 0.4, p[2]) * 4)); }; };
const creases = (amount, x = 0.55, y = 1.15) => (px, py, pz) => (fbm(px * x + 31, py * y + pz * 0.35, pz * x) - 0.5) * amount;
const strands = (amount, k = 2.1) => (x, y, z) => (noise(atan2(x, z + 0.001) * 4.2 * k * 0.5, y * 0.28, hypot(x, z) * 0.6) - 0.45) * amount + (noise(x * k, y * 0.5, z * k) - 0.5) * amount * 0.6;
const shag = amount => (x, y, z) => (noise(x * 0.95, y * 0.42 + 7, z * 0.95) - 0.4) * amount + (noise(x * 2.2, y * 0.9, z * 2.2) - 0.5) * amount * 0.5;
const both = (a, b) => (x, y, z) => a(x, y, z) + b(x, y, z);

const PLATE = { mail: 'mail', plate: 'metal', lamellar: 'plates', leather: 'leather', fur: 'fur' };

export function person(f, b, o = {}) {
    const { skin = 0xc99a73, shirt = 0xb7a27c, shirtTeam = 0, legs = 0x5b4a3a, boots = 0x3b2d22, skirt = 0, skirtColour = shirt, skirtTeam = shirtTeam, armour = null, armourColour = METAL, sleeves = shirt, gloves = null, belt = 0x3f2c1d, wide: W = 1, robe = false, sleeveTeam = shirtTeam } = o;
    const L = look.limb * (W > 1.1 ? 1.06 : 1), iron = armour === 'plate', hard = iron || armour === 'lamellar' || armour === 'mail', surface = PLATE[armour] || 'cloth', bareChest = o.bare && !armour && shirt === sleeves && !skirtTeam && o.hat === 'wolfhat';
    const trunkDetail = armour === 'fur' ? shag(1.1) : armour === 'lamellar' ? (x, y, z) => { const row = y / 1.75, t = row - Math.floor(row); return (t < 0.18 ? -0.28 : 0.1) + (abs(sin(atan2(x, z) * 11 + Math.floor(row) * 1.57)) < 0.2 ? -0.12 : 0); } : armour === 'mail' ? creases(0.5, 0.4, 0.8) : armour === 'leather' ? (x, y, z) => creases(0.35)(x, y, z) + (abs(y - 29.5) < 0.35 ? -0.22 : 0) : iron ? null : bareChest ? null : creases(0.95);

    // Trunk
    f.clay({ colour: armour ? armourColour : shirt, surface: bareChest ? 'plain' : surface, team: armour ? (armour === 'leather' ? shirtTeam : 0) : shirtTeam, cell: 0.42, tris: iron ? 520 : 700, blend: 1.5, detail: trunkDetail, paint: wash(1.1, 14, 40) }, c => {
        c.orb(b.hips, [0, 21.2, -0.3], [5.1 * W, 3.7, 3.9], { k: 2.4 });
        for (const m of [-1, 1]) c.orb(b.hips, [m * 2.4 * W, 19.8, -1.2], [2.9 * W, 2.8, 2.9], { k: 1.6 });
        c.orb(b.chest, [0, 25.6, -0.1], [4.7 * W, 4, 3.5], { k: 2.6 }).orb(b.chest, [0, 30, -0.3], [6.1 * W, 5, 4], { k: 2.4 });
        for (const m of [-1, 1]) c.orb(b.chest, [m * 2.7 * W, 31, 1.7], [3.1 * W, bareChest ? 2.1 : 2.4, 2.2], { k: bareChest ? 0.6 : 1.4 }).limb(b.chest, [m * 1.4, 34.6, -0.8], [m * 6 * W, 33, -0.3], 2.1, 2.4, { k: 1.6 });
        if (bareChest) for (const m of [-1, 1]) for (let i = 0; i < 3; i++) c.orb(b.chest, [m * 1.25, 27.6 - i * 1.9, 3.1 - i * 0.12], [1.15, 0.85, 0.7], { k: 0.35 });
        if (iron) c.orb(b.chest, [0, 29.4, 1.3], [5.9 * W, 4.6, 3.9], { k: 0.9 }).limb(b.chest, [0, 32.4, 4.4], [0, 26, 4.6], 0.6, 0.9, { k: 1.3 });
        c.limb(b.chest, [0, 33.6, -0.6], [0, 35.4, -0.4], 3, 2.6, { k: 1.2 });
        if (!skirt && !o.tabard) c.orb(b.hips, [0, 19.4, 0], [5.5 * W, 2.6, 4.2], { k: 1.4 });
    });
    // Belt, buckle, pouch and sheath
    const waist = (y, r, h, colour, s = 'leather', more = {}) => f.bone(b.hips).use(colour, s, more).spin(0, y, -0.15, [[r - 0.5, -h / 2], [r, -h / 2 + 0.1], [r + 0.12, 0], [r, h / 2 - 0.1], [r - 0.5, h / 2]], { seg: 18, sx: W, sz: 0.8 });
    waist(22.9, 5.75, 1.7, belt); f.use(GOLD, 'metal').box(0, 22, 4.55, 2.3, 1.9, 0.6);
    if (!robe && !iron) { f.clay({ colour: LEATHER, surface: 'leather', cell: 0.4, tris: 70, paint: wash() }, c => c.block(b.hips, [4.6 * W, 20.9, 2.6], [1.5, 1.7, 1], 0.6, { turn: [0, 0.75, 0] }).block(b.hips, [4.7 * W, 22, 2.75], [1.65, 0.7, 1.15], 0.4, { turn: [0, 0.75, 0], colour: 0x3c2617, k: 0.1 })); }
    if (o.arms?.some(a => ['sword', 'scimitar', 'dao', 'rapier', 'greatsword'].includes(a))) f.bone(b.hips).use(0x2d1f16, 'leather').loft([[-4.4, 21.8, 1.4], [-5.4, 15, -5], [-6, 9.5, -10.6]].map(([x, y, z], i) => [[x * W * 1.12 * -1 + 0.5, y, z], [-x * W * 1.12, y + 1.3 - i * 0.3, z + 0.6], [-x * W * 1.12 - 0.5, y, z], [-x * W * 1.12, y - 1.1 + i * 0.3, z - 0.6]].reverse())).use(GOLD, 'metal').ball(6.7 * W, 9.3, -10.8, 0.8, { seg: 6 });

    // Skirts hang in folds and swing with the thighs.
    const hang = (v, x) => { const w = 0.92 * soft(-0.12, 0.5, v) * soft(0.2, 2.6, abs(x)); return [[b.hips, 1 - w], [b[x < 0 ? 'legR' : 'legL'], w]]; };
    const drape = (from, length, rx, rz, flare, ripple, colour, s, team, trim = null, thick = 0.35) => { const n = 9, place = (u, v) => { const a = u * TAU, r = 1 + v * flare + cos(a * n + sin(a * 2) * 1.4) * ripple * v, q = 1 + (cos(a * 4 + 1) * 0.5 + sin(a * 3)) * 0.018 * v; return [sin(a) * rx * W * r, from - length * v * q, cos(a) * rz * r - 0.2]; };
        f.sheet({ colour, surface: s, team, nu: 36, nv: max(3, Math.round(length / 2.4)), thick, loop: true, paint: (p, u, v, c, side) => { const fold = cos(u * TAU * n + sin(u * TAU * 2) * 1.4); scaled(c, (1.04 - v * 0.22 + fold * 0.14 * v) * (side ? 0.6 : 1)); if (trim !== null && v > 0.86 && !side) { c.team = trim.team || 0; c.rgb = trim.rgb; } } }, place, (u, v) => hang(v, place(u, v)[0]));
        if (o.vestments) {
            // Weave a front panel into the skirt using the same leg weights as the folds.
            const stitch = (u, v) => {
                const [x, y, z] = place((u - 0.5) * 0.148, v);
                return [x, y, z + 0.42];
            };
            f.sheet({ colour: o.cape, surface: 'damask', team: 0.16, nu: 8, nv: 10, thick: 0.18,
                paint(p, u, v, c) {
                    if (u === 0 || u === 1 || v > 0.89 || abs(u - 0.5) * 0.42 + abs(v - 0.61) < 0.105) {
                        c.rgb = [0.98, 0.62, 0.18]; c.team = 0;
                    }
                } }, stitch, (u, v) => hang(v, stitch(u, v)[0]));
        }
    };
    const gold = { rgb: [0.74, 0.42, 0.075] };
    if (skirt) drape(22.9, skirt + 1.4, robe ? 5.1 : 5.4, robe ? 4.3 : 4.6, robe ? 0.26 : 0.36, robe ? 0.05 : 0.07, skirtColour, armour === 'mail' && !skirtTeam ? 'mail' : skirtColour === armourColour && armour === 'lamellar' ? 'plates' : 'cloth', skirtTeam, o.vestments || skirtTeam > 0.6 ? gold : null);
    if (armour === 'leather') for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.13, x = sin(a) * 5.75 * W, z = cos(a) * 4.7 - 0.2; f.bone(b.hips).use(armourColour, 'leather', { jitter: 0.12 }).at(x, 22.2, z, () => f.loft([[[-1.15, 0, -0.1], [1.15, 0, -0.1], [1.15, 0, 0.35], [-1.15, 0, 0.35]], [[-1.25, -4.6, 0.5], [1.25, -4.6, 0.5], [1.25, -4.6, 0.95], [-1.25, -4.6, 0.95]], [[-0.5, -5.8, 0.7], [0.5, -5.8, 0.7], [0.5, -5.8, 1.05], [-0.5, -5.8, 1.05]]].map(r => r.reverse())), { ry: atan2(x, z) }); }
    if (armour === 'lamellar') for (const m of [-1, 1]) panel(f, b, m, W, armourColour, 23.2, 8.6);
    if (iron) { for (let i = 0; i < 3; i++) f.bone(b.hips).use(armourColour, 'metal', { jitter: 0.1 }).spin(0, 21.6 - i * 1.75, -0.2, [[5.9 + i * 0.42, -1.35], [6.15 + i * 0.42, -1.25, 1], [5.5 + i * 0.42, 0.9, 1], [4.9, 1.1]], { seg: 20, sx: W, sz: 0.82 }); for (const m of [-1, 1]) f.clay({ colour: armourColour, surface: 'metal', cell: 0.4, tris: 90, paint: wash() }, c => c.orb(b['leg' + (m < 0 ? 'R' : 'L')], [m * 3.4 * W, 16.2, 1.5], [2.7 * W, 3, 2.3])); }
    if (o.tabard) tabard(f, b, W, o);

    // Legs and boots
    for (const [side, m] of [['R', -1], ['L', 1]]) {
        const up = b['leg' + side], low = b['shin' + side], K = L * (iron ? 1.08 : 1), ax = m * 3.5;
        f.clay({ colour: iron ? armourColour : legs, surface: iron ? 'metal' : 'cloth', cell: 0.42, tris: 300, blend: 1, detail: iron ? null : creases(0.75, 0.6, 1.3), paint: muddy(0.4, 8) }, c => {
            c.limb(up, [m * 2.9 * W, 20.6, -0.1], [m * 3.35, 11.8, 0.3], 3 * K * (W > 1.04 ? 1.06 : 1), 2.2 * K, { k: 1.2 }).orb(up, [m * 3.1 * W, 16.8, 0.9], [2.5 * K, 4.2, 2.5 * K], { k: 1.4 });
            c.limb(low, [m * 3.35, 11.6, 0.2], [ax, 4, -0.5], 2.1 * K, 1.45 * K, { k: 1 }).orb(low, [ax, 8.4, -1], [1.8 * K, 3, 1.75 * K], { k: 1.2 });
            if (iron) c.orb(low, [m * 3.4, 11.7, 1.3], [1.9, 1.9, 1.9], { k: 0.2 }).orb(low, [m * 3.9 + m, 11.7, 0.2], [1, 1.5, 1.6], { k: 0.3 }).limb(low, [ax, 10, 1.3], [ax, 4.4, 0.6], 1.2, 1, { k: 0.5 });
        });
        if (armour === 'lamellar' || armour === 'mail') f.clay({ colour: armour === 'mail' ? METAL : armourColour, surface: 'metal', cell: 0.36, tris: 90, paint: wash() }, c => c.orb(low, [m * 3.4, 11.6, 1.2], [1.9, 2, 1.6]).limb(low, [ax, 10, 0.9], [ax, 6, 0.55], 2, 2.15, { k: 0.5 }));
        const cuff = iron ? 0 : 1;
        f.clay({ colour: iron ? armourColour : boots, surface: iron ? 'metal' : 'leather', cell: 0.36, tris: 260, blend: 1, detail: iron ? (x, y, z) => z > 1 ? (abs(sin(z * 2)) < 0.3 ? -0.14 : 0.04) : 0 : creases(0.5, 0.8, 1.4), paint: (p, n, c) => { muddy(0.55, 5)(p, n, c); if (p[1] < 0.55) scaled(c, 0.45); } }, c => {
            c.limb(low, [ax, 2, -0.7], [ax, 7, -0.6], 1.75, 2.15, { k: 0.8 }).orb(low, [ax, 1.1, -1.5], [1.65, 1.5, 1.7], { k: 1 }).limb(low, [ax, 1.5, -0.4], [m * 3.95, 0.95, 3.4], 1.75, 1.35, { k: 1.2, sx: 1.08 }).orb(low, [m * 3.95, 0.8, 3.2], [1.75, 1.15, 2], { k: 0.8 });
            if (cuff) c.limb(low, [ax, 7.1, -0.6], [ax, 7.9, -0.6], 2.5, 2.6, { k: 0.15, colour: 0x2b1e15 });
            c.above([0, 1, 0], 0, 0.15);
        });
        if (armour === 'fur' || o.collar) f.bone(low).use(0x3a2819, 'leather').spin(ax, 5.2, -0.62, [[2, -0.3], [2.3, 0], [2, 0.3]], { seg: 8 }).spin(ax, 3.4, -0.62, [[1.9, -0.3], [2.2, 0], [1.9, 0.3]], { seg: 8 });
    }

    // Arms
    for (const [side, m] of [['R', -1], ['L', 1]]) {
        const arm = b['arm' + side], fore = b['hand' + side], sx = m * 6.7 * W, ex = m * 7.4 * W, wx = m * 7.6 * W, shell = armour && armour !== 'leather' && armour !== 'fur', A = L * (o.bare && W > 1.1 ? 1.14 : 1);
        const naked = o.bare && sleeves === 0xc9936a || o.bare && !shell && armour;
        f.clay({ colour: naked ? skin : shell ? armourColour : sleeves, surface: naked ? 'plain' : shell ? (armour === 'lamellar' ? 'cloth' : PLATE[armour]) : 'cloth', team: naked || shell ? 0 : sleeveTeam, cell: 0.38, tris: 300, blend: 0.9, detail: naked || iron ? null : creases(0.85, 0.7, 1.35), paint: wash(1, 16, 36) }, c => {
            c.orb(arm, [sx, 32.3, -0.1], [2.75 * A, 2.8, 2.8 * A], { k: 1 }).limb(arm, [sx, 32, -0.1], [ex, 25.9, -0.1], 2.3 * A, 1.8 * A, { k: 1 }).orb(arm, [(sx + ex) / 2 + m * 0.1, 29, 0.75], [1.75 * A, 2.3, 1.6 * A], { k: naked ? 0.6 : 1.2 });
            c.limb(fore, [ex, 25.5, -0.1], [wx, 20.4, 0.1], 1.85 * A, o.bare || iron ? 1.2 : 1.75, { k: 0.9 }).orb(fore, [ex + m * 0.2, 24, -0.1], [1.85 * A, 2, 1.85 * A], { k: 0.8 });
            if (!o.bare && !iron) c.limb(fore, [wx, 20.9, 0.1], [wx, 20.3, 0.1], 1.95, 2, { k: 0.2 });
            if (iron) c.orb(fore, [ex + m * 0.7, 25.6, -0.2], [1.9, 1.7, 2.1], { k: 0.2 }).limb(fore, [wx, 22, 0.1], [wx, 20.2, 0.1], 1.6, 2.1, { k: 0.2 });
        });
        if (naked || armour === 'leather' || armour === 'fur' || o.quiver) f.bone(fore).use(o.quiver ? 0x6a4328 : LEATHER, 'leather').spin((ex + wx * 2) / 3, 22.1, 0.05, [[1.5, -1.9], [1.85, -1.8], [2.05, 1.5], [1.6, 1.7]], { seg: 10 }).use(0x2d1f16, 'leather').spin((ex + wx * 2) / 3, 22.1, 0.05, [[1.9, -1], [2.12, -0.8], [1.9, -0.6]], { seg: 10 }).spin((ex + wx * 2) / 3, 22.1, 0.05, [[1.95, 0.5], [2.16, 0.7], [1.95, 0.9]], { seg: 10 });
        if (armour === 'lamellar') f.clay({ colour: armourColour, surface: 'plates', cell: 0.4, tris: 110, paint: wash() }, c => c.orb(fore, [(ex + wx) / 2 + m * 0.35, 22.6, 0], [1.9, 2.9, 2]));
        if (o.pauldron) pauldron(f, b, side, m, sx, o, W);
        if (o.vestments) {
            f.bone(fore).use(0x513627, 'leather').spin(wx, 20.6, 0, [[2.24, 0], [2.28, 2.4]], { seg: 9 });
            f.use(o.people === 'night-court' ? 0xddd4ec : GOLD, 'metal').spin(wx, 20.5, 0, [[2.34, 0], [2.35, 0.8]], { seg: 9 });
        }
        fist(f, fore, wx, m, iron ? armourColour : gloves ?? skin, iron || gloves ? (iron ? 'metal' : 'leather') : 'plain', iron);
    }
    if (o.sash) sash(f, b, W);
    if (o.vestments) {
        // A jewelled clasp on the baldric.
        const trim = o.people === 'night-court' ? 0xe7defd : GOLD;
        f.bone(b.chest).use(trim, 'metal').ball(-1.4, 29.6, 4.8, 1.85, { seg: 8, rings: 4, sz: 0.5 });
        f.use(0xffffff, 'glaze', { team: 0.88 }).ball(-1.4, 29.6, 5.6, 1, { seg: 7, rings: 4, sz: 0.52 });
    }
    if (o.collar) f.clay({ colour: o.collar, surface: 'fur', cell: 0.5, tris: 420, detail: shag(1.5), paint: wash(1.3, 28, 38) }, c => { for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; c.orb(b.chest, [sin(a) * 5.6 * W, 33.6 + cos(a * 2) * 0.5 - (cos(a) > 0.7 ? 1.4 : 0), cos(a) * 3.5 - 0.4], [2.2, 1.7, 1.7], { k: 0.8 }); } });
    if (armour === 'fur') for (const m of [-1, 1]) f.bone(b.chest).use(0x3a2819, 'leather').rod([[m * 4.6 * W, 33.8, 2.6], [m * 1.6 * W, 29.4, 4.8], [-m * 2.4 * W, 25, 4.3]], 0.5, 5);

    head(f, b, o, W);
    if (o.cape) cape(f, b, o, W);
    if (o.quiver) quiver(f, b);
    if (o.pack) f.clay({ colour: o.pack, surface: 'cloth', cell: 0.5, tris: 160, detail: creases(0.8) }, c => c.orb(b.chest, [0, 29, -6.4], [4, 4.6, 2.8]));
}

// Curled fingers around whatever the hand holds.
function fist(f, bone, x, m, colour, surface, iron) {
    const s = look.hand * (iron ? 1.12 : 1);
    f.clay({ colour, surface, cell: 0.24 * s, tris: 230, blend: 0.5, paint: wash(0.9, 16, 21) }, c => {
        c.limb(bone, [x, 20.6, 0.1], [x, 19.4, 0.1], 1.1 * s, 1.15 * s, { k: 0.5 }).block(bone, [x + m * 0.5 * s, 18.7, 0.1], [0.75 * s, 1.35 * s, 1.5 * s], 0.5, { k: 0.5 });
        for (let i = 0; i < 4; i++) { const z = 0.1 + (1.15 - i * 0.76) * s; c.chain(bone, [[x + m * 0.95 * s, 18.4, z], [x + m * 0.75 * s, 17.1, z], [x - m * 0.45 * s, 16.75, z], [x - m * 1 * s, 17.5, z]], [0.5 * s, 0.5 * s, 0.46 * s, 0.4 * s], { k: 0.14 }); }
        c.chain(bone, [[x - m * 0.2, 19.4, 1.1 * s], [x - m * 1.05 * s, 18.7, 1.3 * s], [x - m * 1.1 * s, 17.8, 0.8 * s]], [0.55 * s, 0.5 * s, 0.42 * s], { k: 0.2 });
    });
}

function panel(f, b, m, W, colour, top, length) {
    for (const [a0, a1, leg] of [[0.28, 1.15, 0.8], [1.25, 2.05, 0.6]]) { const at = (u, v) => { const a = m * mix(a0, a1, u), r = 1 + v * 0.3; return [sin(a) * 5.9 * W * r, top - length * v, cos(a) * 4.9 * r - 0.2]; };
        f.sheet({ colour, surface: 'plates', nu: 6, nv: 6, thick: 0.6, paint: (p, u, v, c) => { scaled(c, 0.82 + (v * 6 % 1 < 0.5 ? 0.3 : 0)); if (v > 0.9) c.rgb = [0.6, 0.34, 0.06]; } }, at, (u, v) => [[b.hips, 1 - v * leg], [b[m < 0 ? 'legR' : 'legL'], v * leg]]); }
}

function tabard(f, b, W, o) {
    const iron = o.armour === 'plate';
    for (const way of [1, -1]) {
        const at = (u, v) => { const y = 33.9 - v * 20.5, x = (u * 2 - 1) * mix(4.5, 4.3, v) * W * (1 + max(0, v - 0.5) * 0.28), under = o.skirt ? 4.4 * (1 + (22.9 - y) / (o.skirt + 1.4) * 0.36) + 0.75 : 4.75 + (22 - y) * 0.1, body = y > 27 ? 4.55 : y > 22 ? mix(4.55, o.skirt ? 5.15 : 4.75, (27 - y) / 5) : under, bend = 1 - (x / (8.6 * W)) ** 2; return [x, y, way * (body * bend + (iron ? 0.75 : 0.2) + (v > 0.55 ? cos(u * 9 + way) * 0.3 * (v - 0.5) * 2 : 0)) - 0.25]; };
        f.sheet({ colour: 0xffffff, team: 1, nu: 14, nv: 20, thick: 0.3, paint: (p, u, v, c) => { const edge = min(u, 1 - u) < 0.075 || v > 0.95, x = (u - 0.5) * 9, y = p[1] - 28.4, cross = (abs(x) < 0.75 && y > -5 && y < 3.2) || (abs(y) < 0.75 && abs(x) < 2.7); if (edge || cross) { c.team = 0; c.rgb = edge ? [0.74, 0.42, 0.075] : [0.86, 0.82, 0.7]; } scaled(c, 1.04 - v * 0.2 + cos(u * 9 + way) * 0.1 * v); } }, at,
            (u, v) => { const y = 33.9 - v * 20.5, x = (u * 2 - 1) * 4.4, w = soft(23, 17, y) * 0.9 * soft(0.2, 2.6, abs(x)); return y > 22.6 ? [[b.chest, soft(21.5, 25, y)], [b.hips, 1 - soft(21.5, 25, y)]] : [[b.hips, 1 - w], [b[x < 0 ? 'legR' : 'legL'], w]]; });
    }
    f.bone(b.chest).use(0xffffff, 'cloth', { team: 1 }); for (const m of [-1, 1]) f.loft([[m * 2.2 * W, 3.9], [m * 4.4 * W, 0], [m * 2.2 * W, -4.3]].map(([, z], i) => { const y = i === 1 ? 35.3 + (iron ? 0.6 : 0) : 33.6, x0 = m * 1.9 * W, x1 = m * 4.5 * W, r = [[x0, y, z], [x1, y - (i === 1 ? 0.8 : 0), z], [x1, y + 0.35 - (i === 1 ? 0.8 : 0), z], [x0, y + 0.35, z]]; return m < 0 ? r.reverse() : r; }).map(r => r.reverse()));
}

function pauldron(f, b, side, m, sx, o, W) {
    const bone = b['arm' + side], s = o.pauldronSurface || 'metal', team = o.pauldronTeam || 0;
    if (s === 'plates') {                                                     // hanging shoulder guard of laced scales
        const at = (u, v) => { const a = (u - 0.5) * 2.5, r = 3.2 + v * 0.9; return [sx + m * (cos(a) * r * 0.92 + 0.1), 35 - v * 7.6 - (1 - cos(a)) * 0.9, sin(a) * r * 1.18]; };
        f.sheet({ colour: o.pauldron, surface: 'plates', team, nu: 8, nv: 8, thick: 0.6, paint: (p, u, v, c) => { scaled(c, v * 5 % 1 < 0.22 ? 0.6 : 1.1 - v * 0.1); if (v > 0.93 || v < 0.06) { c.team = 0; c.rgb = [0.6, 0.34, 0.06]; } } }, at, () => [[bone, 1]]);
        f.clay({ colour: o.pauldron, surface: 'plates', team, cell: 0.45, tris: 110, paint: wash() }, c => c.orb(bone, [sx + m * 0.4, 33.7, -0.1], [3.3, 2, 3.5]));
    } else f.clay({ colour: o.pauldron, surface: s, team, cell: 0.4, tris: 330, blend: 0.4, paint: (p, n, c) => { wash(1.3, 28, 38)(p, n, c); } }, c => { c.orb(bone, [sx + m * 0.6, 33.4, -0.1], [3.7 * W, 2.7, 3.8]); for (let i = 0; i < 2; i++) c.orb(bone, [sx + m * (1.1 + i * 0.25), 31.6 - i * 1.5, -0.1], [3.2 - i * 0.2, 1.4, 3.5 - i * 0.3], { k: 0.12 }); c.limb(bone, [sx - m * 1.6, 35, 2.2], [sx - m * 1.6, 35, -2.4], 0.6, 0.6, { k: 0.4 }); });
}

function sash(f, b, W) {
    for (const way of [1, -1]) { const at = (u, v) => { const t = v, x = mix(-5.6, 4.6, t) * W, y = mix(34.4, 23.4, t), bulge = (1 - (x / (8 * W)) ** 2) * (way > 0 ? 4.9 : 4.7) - (t < 0.1 ? (0.1 - t) * 14 : 0); return [x + (u - 0.5) * 2.4, y + (u - 0.5) * 2.4, way * bulge - 0.2 + cos(u * 12) * 0.12]; }; f.sheet({ colour: 0xffffff, team: 1, nu: 4, nv: 12, thick: 0.4, paint: (p, u, v, c) => { scaled(c, 0.9 + cos(u * 12) * 0.14); if (u < 0.1 || u > 0.9) { c.team = 0; c.rgb = [0.74, 0.42, 0.075]; } } }, at, (u, v) => [[b.chest, soft(1.05, 0.8, v)], [b.hips, 1 - soft(1.05, 0.8, v)]]); }
    f.sheet({ colour: 0xffffff, team: 1, nu: 4, nv: 8, thick: 0.4, paint: (p, u, v, c) => { scaled(c, 1 - v * 0.2 + cos(u * 9) * 0.1); if (v > 0.9) { c.team = 0; c.rgb = [0.74, 0.42, 0.075]; } } }, (u, v) => [4.9 * W + (u - 0.5) * (2 + v) * 0.7, 23 - v * 9, 2.9 - (u - 0.5) * (2 + v) + v * 0.6], (u, v) => [[b.hips, 1 - v * 0.6], [b.legL, v * 0.6]]);
}

// Trace the sign carried on the staff in gilt or silver thread on the moving cape.
function embroidery(f, people, at, ties, length) {
    const strokes = [], ring = (rx, ry, from = 0, arc = TAU, width = 0.045) => strokes.push({
        path: t => [0.5 + rx * sin(from + t * arc), 0.5 - ry * cos(from + t * arc)], width, n: 24
    });
    const seam = (x, y, u, v, width = 0.042, n = 8) => strokes.push({ path: t => [mix(x, u, t), mix(y, v, t)], width, n });
    const clan = people === 'warlike-clan', moon = people === 'night-court';
    const options = { colour: clan ? 0xf2db9e : moon ? 0xe7dfff : 0xffd57a, surface: 'cloth', lift: clan ? 0.94 : 0.66, wide: 16 / length };
    // Dye the ground under the stitching, following the folds and bone weights of the cape.
    const patch = (u, v) => [0.5 + (u - 0.5) * 0.74, 0.5 + (v - 0.5) * (0.53 - abs(u - 0.5) * 0.42)];
    f.sheet({ colour: clan ? 0x59322b : 0x41273a, surface: 'cloth', nu: 16, nv: 8, thick: 0.12 }, (u, v) => {
        const [x, y, z] = at(...patch(u, v));
        return [x, y, z - (clan ? 0.67 : 0.36)];
    }, (u, v) => ties(...patch(u, v)));
    for (const x of [0.06, 0.94]) seam(x, 0.15, x, 0.93, 0.026, 14);
    seam(0.06, 0.93, 0.94, 0.93, 0.036, 24);
    if (clan) {
        for (const s of [-1, 1]) {
            seam(0.5, 0.67, 0.5 + s * 0.23, 0.49);
            seam(0.5 + s * 0.23, 0.5, 0.5 + s * 0.26, 0.38);
            seam(0.5 + s * 0.12, 0.57, 0.5 + s * 0.08, 0.39);
        }
    } else if (moon) {
        ring(0.23, 0.15, 0.76, TAU - 1.52, t => 0.014 + 0.06 * sin(PI * t));
        seam(0.5, 0.32, 0.5, 0.49); seam(0.4, 0.41, 0.6, 0.41, 0.028);
    } else if (people === 'emirate') {
        for (const s of [-1, 1]) {
            seam(0.5, 0.32, 0.5 + s * 0.2, 0.43); seam(0.5 + s * 0.2, 0.43, 0.5 + s * 0.13, 0.6);
        }
        seam(0.32, 0.62, 0.68, 0.62); seam(0.5, 0.46, 0.5, 0.56, 0.06);
    } else if (people === 'iron-host') {
        ring(0.24, 0.16); seam(0.5, 0.34, 0.5, 0.68);
        for (const s of [-1, 1]) seam(0.5 + s * 0.13, 0.41, 0.5 + s * 0.1, 0.58);
    } else {
        ring(0.14, 0.085);
        for (let i = 0; i < 8; i++) {
            const x = cos(i * PI / 4), y = sin(i * PI / 4);
            seam(0.5 + x * 0.17, 0.5 + y * 0.11, 0.5 + x * 0.28, 0.5 + y * 0.18, 0.032, 4);
        }
    }
    f.trace(options, at, strokes, ties);
}

function cape(f, b, o, W) {
    const own = o.cape === true, colour = own ? 0xffffff : o.cape, length = o.capeLength || 26, fur = o.capeSurface === 'fur', folds = 5;
    const at = (u, v) => { const s = u * 2 - 1, wideness = mix(5.9, 9.2, Math.pow(v, 0.8)) * W, fold = cos(s * PI * folds * 0.5 + 0.4) * (0.25 + v * 1.15), wrap = (1 - v * 0.85) * s * s * 4.4, rag = v > 0.95 ? (noise(u * 14, 3, length) - 0.5) * 1.6 : 0; return [s * wideness, 34.7 - v * length + rag + (1 - abs(s)) * 0.6 * (1 - v), -3.9 - v * 2.6 - (1 - s * s) * 1.1 + wrap - fold * 0.75]; };
    const ties = (u, v) => [[b.chest, 1 - soft(0.02, 0.22, v)], [b.cape, soft(0.02, 0.22, v)]];
    f.sheet({ colour, surface: fur ? 'fur' : 'cloth', team: own ? 1 : o.capeTeam || 0, nu: 22, nv: 14, thick: fur ? 1 : 0.4, lining: own ? 0x5a4632 : null, paint: (p, u, v, c, side) => { const fold = cos((u * 2 - 1) * PI * folds * 0.5 + 0.4); scaled(c, (1.1 - v * 0.3 + fold * 0.17) * (side ? 0.85 : 1)); if (!fur && !side && (v > 0.93 || min(u, 1 - u) < 0.04)) { c.team = 0; c.rgb = own ? [0.74, 0.42, 0.075] : c.rgb.map(x => x * 1.8); } } }, at, ties);
    if (o.vestments) embroidery(f, o.people, at, ties, length);
    const ruff = fur ? colour : own ? null : colour;
    if (fur) f.clay({ colour, surface: 'fur', cell: 0.5, tris: 360, detail: shag(1.7), paint: wash(1.3, 28, 38) }, c => { for (let i = 0; i < 11; i++) { const a = PI * 0.28 + i / 10 * PI * 1.44; c.orb(b.chest, [sin(a) * 6.6 * W, 34, cos(a) * 3.9 - 0.5], [2.4, 1.9, 1.9], { k: 0.8 }); } });
    else { f.clay({ colour: ruff ?? 0xffffff, team: own ? 1 : o.capeTeam || 0, surface: 'cloth', cell: 0.45, tris: 260, detail: creases(0.9), paint: wash(1, 28, 38) }, c => { for (let i = 0; i < 9; i++) { const a = PI * 0.2 + i / 8 * PI * 1.6; c.orb(b.chest, [sin(a) * 5.6 * W, 34.6, cos(a) * 3.4 - 0.4], [1.9, 1.15, 1.5], { k: 1 }); } }); f.bone(b.chest).use(GOLD, 'metal'); for (const m of [-1, 1]) f.ball(m * 3.9 * W, 34.2, 3, 1.05, { seg: 8, sz: 0.6 }); f.rod([[-3.9 * W, 34.2, 3.3], [0, 33.1, 4.6], [3.9 * W, 34.2, 3.3]], 0.28, 5); }
}

function quiver(f, b) {
    f.bone(b.chest).at(-2.8, 24, -6, () => { f.use(0x6d4527, 'leather').spin(0, 0, 0, [[0, -0.2], [1.5, 0], [1.95, 5], [2.3, 12], [1.9, 12.2], [1.7, 11]], { seg: 10 }).use(0x3a2416, 'leather').spin(0, 2.4, 0, [[1.7, -0.5], [2.1, 0], [1.8, 0.5]], { seg: 10 }).spin(0, 10.8, 0, [[2.1, -0.7], [2.55, 0], [2.2, 0.7]], { seg: 10 });
        for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 1.15 : 0, x = cos(a) * r, z = sin(a) * r, h = 17.6 + (i * 5 % 4) * 0.5; f.use(0xb9935c, 'planks').rod([[x, 10, z], [x * 1.25, h, z * 1.25]], 0.17, 4); for (const t of [0, 1.05, 2.1]) f.use(i % 3 ? 0xf0e6cc : 0xffffff, 'cloth', { team: i % 3 ? 0 : 1 }).at(x * 1.22, h - 3, z * 1.22, () => f.quad([0, 0, 0.05], [0.75, 0.5, 0], [0.75, 2.6, 0], [0, 3, 0.05], true), { ry: a + t }); } }, { rz: -0.4, rx: -0.06 });
    f.bone(b.chest).use(0x3a2416, 'leather').rod([[5, 24.6, 3.6], [1.4, 28.6, 4.9], [-3.4, 33.4, 3.6], [-4.6, 35.4, 0]], 0.5, 5);
}

// ------------------------------------------------------------------ heads

function head(f, b, o, W) {
    const { skin = 0xc99a73, hair = 0x4a3222, beard = 0, hat } = o, B = b.head, K = look.head, hidden = ['great', 'beak'].includes(hat) || hat === 'mask';
    f.at(0, 35, 0, () => f.at(0, -35, 0, () => {
        if (!hidden) {
            f.clay({ colour: skin, cell: 0.27, tris: 800, blend: 0.8, paint: (p, n, c) => {
                wash(0.8, 33, 45)(p, n, c); const cheek = Math.exp(-(((abs(p[0]) - 1.9) / 1) ** 2 + ((p[1] - 38.9) / 1) ** 2)) * (p[2] > 1 ? 1 : 0), nose = Math.exp(-((p[0] / 0.8) ** 2 + ((p[1] - 39) / 0.8) ** 2)) * (p[2] > 4 ? 1 : 0);
                c.rgb[0] *= 1 + cheek * 0.14 + nose * 0.12; c.rgb[1] *= 1 - cheek * 0.1 - nose * 0.1; c.rgb[2] *= 1 - cheek * 0.12 - nose * 0.1;
                if (p[2] > 2 && abs(p[1] - 37.55) < 0.28 && abs(p[0]) < 1.15) toward(c, [0.3, 0.1, 0.08], 0.75);                  // mouth
                if (p[2] > 2.4 && abs(p[1] - 41.05) < 0.3 && abs(abs(p[0]) - 1.45) < 0.85) toward(c, [0.09, 0.05, 0.03], 0.8);      // brows
                if (!beard && p[2] > 0.6 && p[1] < 38.4 && p[1] > 35.6) scaled(c, 0.9);
            } }, c => {
                c.orb(B, [0, 41, -0.4], [3.45, 3.7, 4], { k: 1 }).orb(B, [0, 39, 0.9], [2.85, 3.2, 3.1], { k: 1.2 }).orb(B, [0, 37.4, 1.6], [2.2, 1.55, 2.1], { k: 1.2 }).orb(B, [0, 36.55, 3], [1, 0.8, 0.8], { k: 0.9 });
                for (const m of [-1, 1]) c.orb(B, [m * 1.8, 39.1, 2.75], [1.05, 0.8, 0.9], { k: 0.9 }).orb(B, [m * 3.45, 39.7, -0.2], [0.5, 1.15, 0.85], { k: 0.3, turn: [0.2, 0, 0] }).orb(B, [m * 0.65, 38.7, 4.45], [0.45, 0.4, 0.5], { k: 0.35 });
                c.limb(B, [-1.8, 41, 3], [1.8, 41, 3], 0.65, 0.65, { k: 0.8 }).limb(B, [0, 40.6, 3.6], [0, 38.95, 4.75], 0.42, 0.62, { k: 0.5 }).limb(B, [-0.75, 37.95, 3.6], [0.75, 37.95, 3.6], 0.36, 0.36, { k: 0.3 }).limb(B, [-0.6, 37.2, 3.6], [0.6, 37.2, 3.6], 0.38, 0.38, { k: 0.3 });
                for (const m of [-1, 1]) c.orb(B, [m * 1.35, 40.1, 4.05], [0.75, 0.5, 0.6], { cut: true, k: 0.5 });
                c.limb(b.chest, [0, 34.2, -0.5], [0, 34.6, -0.5], 2.5, 2.2, { k: 0.8 }).limb(B, [0, 35.4, -0.5], [0, 37.6, -0.6], 2.05, 2, { k: 1 });
            });
            f.bone(B); for (const m of [-1, 1]) f.use(0xe8e2d6, 'plain', { jitter: 0 }).ball(m * 1.35, 40.12, 3.2, 0.62, { seg: 8, rings: 6, sx: 1.1, sy: 0.75 }).use(0x1c120c, 'plain', { jitter: 0 }).ball(m * 1.32, 40.12, 3.52, 0.38, { seg: 7, rings: 5 });
            if (hair) hairdo(f, B, o, hair);
            if (beard) beardo(f, b, beard, hair || 0x4a3222);
        } else f.clay({ colour: 0x1b1a20, surface: 'cloth', cell: 0.5, tris: 160 }, c => c.orb(B, [0, 40, 0], [3.6, 4.4, 4]).limb(b.chest, [0, 34, -0.5], [0, 36, -0.5], 2.6, 2.4, { k: 1 }));
        hat && headgear(f, b, hat, o, W);
    }), { s: K });
}

function hairdo(f, B, o, colour) {
    const long = ['iron-host'].includes(o.people) || o.hat === 'topknot', wild = o.beard >= 0.6, covered = o.hat && !['topknot', 'cap', 'straw'].includes(o.hat);
    const tone = (p, n, c) => scaled(c, 0.75 + noise(p[0] * 2.2, p[1] * 0.4, p[2] * 2.2) * 0.65 + n[1] * 0.16);
    f.clay({ colour, surface: 'fur', cell: 0.34, tris: covered ? 220 : 420, detail: strands(0.75), paint: tone }, c => {
        c.orb(B, [0, 41.5, -0.8], [3.95, 3.95, 4.2], { k: 1 }); for (const m of [-1, 1]) c.limb(B, [m * 3.2, 41.4, 0.6], [m * 3.25, 38.6, 0.5], 1, 0.6, { k: 0.7 });
        c.limb(B, [0, 40, -3.2], [0, wild ? 34 : 37.4, -3.4], 3, wild ? 1.9 : 2.2, { k: 1.2, sx: 1.15 }); if (wild) for (const m of [-1, 1]) c.limb(B, [m * 2.8, 39, -2], [m * 3.4, 34, -2.4], 1.6, 1, { k: 0.8 });
        c.orb(B, [0, 39, 4], [2.9, 3.1, 3.5], { cut: true, k: 0.4 });
    });
    if (wild) for (const m of [-1, 1]) braid(f, B, [[m * 3.5, 38.6, 1], [m * 4.1, 35.4, 2], [m * 4, 32, 2.8], [m * 3.8, 29.4, 2.9]], 0.78, colour);
}

function braid(f, bone, points, r, colour) {
    const n = 8, at = t => { const s = t * (points.length - 1), i = min(points.length - 2, Math.floor(s)), q = s - i; return points[i].map((v, k) => mix(v, points[i + 1][k], q)); };
    f.clay({ colour, surface: 'fur', cell: 0.3, tris: 150, paint: wash(1.4, 26, 40) }, c => { for (let i = 0; i < n; i++) { const p = at(i / (n - 1)), s = r * (1 - i / n * 0.4); c.orb(bone, [p[0] + (i % 2 ? 1 : -1) * r * 0.28, p[1], p[2]], [s, s * 1.15, s], { k: 0.16 }); } });
    f.bone(bone).use(GOLD, 'metal').spin(...at(0.86), [[r * 0.5, -0.4], [r * 0.95, -0.3], [r * 0.95, 0.3], [r * 0.5, 0.4]], { seg: 7 });
}

function beardo(f, b, size, colour) {
    const long = size > 0.55 ? (size - 0.4) * 6.4 : 0.4, B = b.head;
    f.clay({ colour, surface: 'fur', cell: 0.3, tris: 360, blend: 0.6, detail: (x, y, z) => (noise(x * 1.9, y * 0.32, z * 1.2) - 0.45) * 0.95, paint: (p, n, c) => scaled(c, 0.72 + noise(p[0] * 2.1, p[1] * 0.35, p[2]) * 0.7 + n[1] * 0.1) }, c => {
        for (const m of [-1, 1]) c.limb(B, [m * 2.95, 39.2, 0.9], [m * 1.9, 36.8, 2.4], 0.6, 1.1, { k: 0.7 }).limb(B, [m * 0.25, 38.2, 4.15], [m * 1.9, 37.1, 3.5], 0.55, 0.3, { k: 0.3 });
        c.orb(B, [0, 36.6, 2.7], [2, 1.35, 1.5], { k: 0.9 }).limb(B, [0, 36.6, 2.9], [0, 36 - long, 3.2 + long * 0.25], 1.75, 0.6 + size * 0.2, { k: 0.9, sx: 1.25 });
        c.orb(B, [0, 37.6, 4.6], [0.8, 0.28, 0.7], { cut: true, k: 0.2 });
    });
    if (size >= 1) f.bone(B).use(GOLD, 'metal').spin(0, 36.6 - long, 3.1 + long * 0.24, [[0.6, -0.5], [1.15, -0.35], [1.15, 0.35], [0.6, 0.5]], { seg: 9, sx: 1.2 });
}

function headgear(f, b, kind, o, W) {
    const c = o.hatColour ?? METAL, team = o.hatTeam || 0, B = b.head;
    f.bone(B);
    const dome = (tall = 4.6, r = 4.75, extra = []) => f.use(c, 'metal', { jitter: 0.02 }).spin(0, 40.6, -0.3, [[r - 0.45, -0.4], [r, -0.3], [r, 0.5], [r * 0.95, tall * 0.4], [r * 0.74, tall * 0.74], [r * 0.4, tall * 0.94], [0, tall], ...extra], { seg: 20, sz: 1.04 });
    const band = (y, r, h, colour = GOLD) => f.use(colour, 'metal').spin(0, y, -0.3, [[r - 0.3, -h / 2], [r + 0.22, -h / 2], [r + 0.3, 0], [r + 0.22, h / 2], [r - 0.3, h / 2]], { seg: 20, sz: 1.04 });
    // Mail or cloth hanging from a helmet's rim onto the shoulders, open at the face.
    const veil = (colour, surface, from = 40, length = 6.6, open = 0.72, t = 0) => { const at = (u, v) => { const a = open + (TAU - open * 2) * u, r = 4.55 + v * v * 2.5; return [sin(a) * r * (1 + v * 0.12), from - length * v + cos(a * 7) * 0.12 * v, cos(a) * r * 0.96 - 0.4 - v * 0.2]; }; f.sheet({ colour, surface, team: t, nu: 26, nv: 7, thick: 0.45, paint: (p, u, v, q) => scaled(q, 1.05 - v * 0.15 + cos(u * 40) * 0.05) }, at, (u, v) => [[B, 1 - v * 0.65], [b.chest, v * 0.65]]); };
    const rivets = (n, y, r) => { f.use(0xd8dce0, 'metal'); for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.2; f.ball(sin(a) * r, y, cos(a) * r * 1.04 - 0.3, 0.3, { seg: 5, rings: 4 }); } };
    const hornAt = (points, radii, colour = 0xe8dec4) => { f.use(colour, 'plain', { jitter: 0.03 }); for (const m of [-1, 1]) f.rod(points.map(([x, y, z]) => [x * m, y, z]), radii, 9); f.use(0x4a3626, 'metal'); for (const m of [-1, 1]) f.ball(points[0][0] * m, points[0][1], points[0][2], radii[0] * 1.22, { seg: 8, rings: 6 }); };
    // Folded cloth hood. The opening frames the face.
    const hood = (colour, t, mantle = 6.4, peak = true) => {
        f.clay({ colour, team: t, surface: 'cloth', cell: 0.36, tris: 640, blend: 1.6, detail: creases(0.85, 0.5, 0.8), paint: (p, n, q) => { wash(1.1, 30, 46)(p, n, q); if (hypot(p[0] / 3.3, (p[1] - 39.6) / 4) < 1 && p[2] > 0 && p[2] < 3.6) scaled(q, 0.35); } }, k => {
            k.orb(B, [0, 40.8, -0.5], [4.7, 5, 5], { k: 1 }).orb(B, [0, 38, -1.4], [4.6, 4, 4.4], { k: 1.4 }); if (peak) k.limb(B, [0, 43.6, -3.2], [0, 42.4, -7], 2.2, 0.8, { k: 1.6 });
            k.limb(b.chest, [-mantle * 0.62 * W, 33.9, -0.3], [mantle * 0.62 * W, 33.9, -0.3], 3.3, 3.3, { k: 1.8 }).orb(b.chest, [0, 34.2, 0], [5.6 * W, 2.6, 4.9], { k: 1.6 });
            k.orb(B, [0, 39.5, 3.6], [3, 3.75, 4.4], { cut: true, k: 0.5 });
        });
    };
    switch (kind) {
        case 'straw': f.clay({ colour: 0xd8b761, surface: 'thatch', cell: 0.4, tris: 460, detail: (x, y, z) => (noise(atan2(x, z) * 9, hypot(x, z) * 0.5, 1) - 0.5) * 0.4, paint: wash(1.4, 38, 47) }, k => k.orb(B, [0, 42.6, -0.3], [4.4, 3, 4.6], { k: 0.8 }).orb(B, [0, 41.7, -0.2], [8.6, 0.62, 8.2], { k: 1.1, turn: [0.08, 0, 0.05] }).orb(B, [0, 40, 0], [4, 1.9, 4.2], { cut: true, k: 0.2 })); f.use(0xffffff, 'cloth', { team: 1 }).spin(0, 42.6, -0.3, [[4.4, -0.7], [4.75, -0.5], [4.65, 0.5], [4.2, 0.7]], { seg: 18, sz: 1.04 }); break;
        case 'cap': f.clay({ colour: c, team, cell: 0.36, tris: 260, detail: creases(0.6), paint: wash() }, k => k.orb(B, [0, 42, -0.6], [4.4, 3.4, 4.7]).limb(B, [0, 45, -1], [0, 45.6, -1], 1.6, 1.2, { k: 1 }).orb(B, [0, 38.4, 4], [3, 2.6, 3], { cut: true, k: 0.3 })); break;
        case 'hood': hood(c, team); break;
        case 'kettle': dome(4.5, 4.35); f.use(c, 'metal', { jitter: 0.02 }).spin(0, 40.9, -0.1, [[4.2, 0.5], [5.6, 0.1], [7.1, -0.9], [7.2, -1.15, 1], [6.9, -1.15, 1], [4.2, 0]], { seg: 24 }); band(41.4, 4.35, 0.8, 0x8b9097); rivets(8, 41.4, 4.65); f.use(c, 'metal').loft([[-0.5, 41], [-0.35, 45.2]].map(([w, y]) => [[w, y, 4.5 - (y - 41) * 0.95], [-w, y, 4.5 - (y - 41) * 0.95], [-w, y, 3.8 - (y - 41) * 0.95], [w, y, 3.8 - (y - 41) * 0.95]])); f.use(0x3a2819, 'leather').rod([[-3.5, 39.6, 1.2], [-2.4, 36.4, 2.4], [0, 35.6, 3], [2.4, 36.4, 2.4], [3.5, 39.6, 1.2]], 0.28, 5); break;
        case 'nasal': veil(0x9aa0a8, 'mail', 40.6, 7, 0.66); dome(6, 4.75); band(40.7, 4.75, 1.2); f.use(c, 'metal').loft([[0.75, 40.9, 4.9], [0.6, 37.8, 5.6]].map(([w, y, z]) => [[w, y, z], [0, y, z + 0.4], [-w, y, z], [0, y, z - 0.5]].reverse())); f.use(GOLD, 'metal'); for (const a of [0, PI / 2]) f.at(0, 0, 0, () => f.rod([[0, 41.2, 4.65], [0, 43.2, 4.3], [0, 45.2, 2.8], [0, 46.6, -0.3], [0, 45.2, -3.4], [0, 43.2, -4.9], [0, 41.2, -5.2]], 0.28, 5), { ry: a }); rivets(10, 40.7, 5.05); break;
        case 'great':
            f.use(c, 'metal', { jitter: 0.02 }).spin(0, 35.2, 0.1, [[4.4, 0], [4.9, 0.3], [5.05, 4.6], [4.8, 7.8], [4.1, 9.4, 1], [2.4, 10], [0, 10.2]], { seg: 22, sz: 1.08 });
            f.use(0x0c0c0e, 'plain').box(-2.25, 40.2, 4.75, 3.2, 0.75, 1.2).box(2.25, 40.2, 4.75, 3.2, 0.75, 1.2); for (const m of [-1, 1]) for (let i = 0; i < 6; i++) f.ball(m * (1.3 + i % 3 * 0.8), 38.2 - (i / 3 | 0) * 1, 5.25 - (i % 3) * 0.18, 0.24, { seg: 5, rings: 4 });
            f.use(GOLD, 'metal').loft([[0.55, 35.6], [0.5, 44]].map(([w, y]) => [[w, y, 5.1], [0.15, y, 5.85], [-0.15, y, 5.85], [-w, y, 5.1]].reverse())).box(0, 41.1, 4.9, 8.4, 0.75, 0.75); band(35.8, 4.85, 0.8); rivets(12, 43, 4.85);
            if (o.plume) plume(f, B, 45); else { f.use(GOLD, 'metal'); f.spin(0, 45, 0, [[1.3, 0], [0.9, 0.7], [0.4, 1.4], [0, 1.6]], { seg: 10 }); } break;
        case 'turban': turban(f, B, c, team, o.plume); break;
        case 'spike': veil(0xb6a36a, 'mail', 40.4, 7.2, 0.68); f.use(c, 'metal', { jitter: 0.02 }).spin(0, 40.4, -0.3, [[4.5, -0.3], [4.9, 0], [4.9, 1.6], [4.5, 3.4], [3.2, 5.2], [1.6, 6.6], [0.7, 7.6], [0, 8]], { seg: 20, sz: 1.04 }); f.use(0x8f7a3a, 'metal'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; f.rod([[sin(a) * 4.85, 42, cos(a) * 5 - 0.3], [sin(a) * 3.6, 45, cos(a) * 3.7 - 0.3], [sin(a) * 1, 47.4, cos(a) - 0.3]], 0.2, 4); } band(41, 4.85, 1.3); f.use(GOLD, 'metal').spin(0, 47.8, -0.3, [[0.9, 0], [1.1, 0.6], [0.5, 1.2], [0.4, 3], [0, 6.2]], { seg: 8 }); f.use(0xffffff, 'cloth', { team: 1 }).rod([[0, 49.4, -0.6], [0, 50.6, -2.6], [0, 49.4, -4.8]], [0.7, 0.9, 0.2], 6); break;
        case 'veil': hood(c, team, 6, false); f.clay({ colour: c, team, cell: 0.34, tris: 200, detail: creases(0.5), paint: wash() }, k => k.orb(B, [0, 37.6, 1.9], [3.1, 2, 2.9])); f.use(0xffffff, 'cloth', { team: 1 }).spin(0, 42.4, -0.4, [[4.5, -0.7], [4.95, -0.4], [4.95, 0.4], [4.5, 0.7]], { seg: 18, sz: 1.05 }); break;
        case 'cone': f.use(c, 'thatch', { team }).spin(0, 40.4, -0.2, [[7.6, 0.2], [8, 0], [5.4, 2.1], [2.8, 4.4], [0.8, 6.4], [0, 6.9]], { seg: 22 }).spin(0, 40.4, -0.2, [[0, 5.4], [3, 2.8], [7.6, 0.2]], { seg: 22 }); f.use(0x5a4028, 'thatch'); for (const [r, y] of [[7.7, 0.35], [5, 2.65], [2.5, 4.9]]) f.spin(0, 40.4 + y, -0.2, [[r - 0.2, -0.2], [r + 0.15, 0], [r - 0.3, 0.3]], { seg: 22 }); f.use(0x3a2819, 'cloth').rod([[-3.6, 40, 1], [-2.2, 36.4, 2.6], [0, 35.7, 3.1], [2.2, 36.4, 2.6], [3.6, 40, 1]], 0.22, 4); break;
        case 'lamellar': veil(c, 'plates', 40.4, 6.6, 0.85); dome(5.4, 4.8); f.use(c, 'metal'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.39; f.rod([[sin(a) * 4.8, 41, cos(a) * 5 - 0.3], [sin(a) * 4.2, 43.6, cos(a) * 4.4 - 0.3], [sin(a) * 1.2, 45.9, cos(a) * 1.2 - 0.3]], 0.24, 4); } band(40.8, 4.8, 1.1); f.use(c, 'metal').loft([[3.6, 40.6, 4], [3, 40, 6.2]].map(([w, y, z]) => [[-w, y, z], [w, y, z], [w, y + 0.4, z], [-w, y + 0.4, z]])); f.use(GOLD, 'metal').spin(0, 45.8, -0.3, [[0.9, 0], [0.5, 0.8], [0.3, 3.2], [0, 3.3]], { seg: 8 }); tassel(f, B, [0, 49, -0.3], 0xc8402c, 0.8); break;
        case 'horned': veil(c, 'plates', 40.4, 7, 0.82); dome(5, 5); band(40.8, 5, 1.2); f.use(c, 'metal').loft([[4.2, 40.9, 3.6], [3.4, 40.1, 6.6]].map(([w, y, z]) => [[-w, y, z], [w, y, z], [w, y + 0.45, z], [-w, y + 0.45, z]])); hornAt([[1.2, 42.6, 4.9], [3.8, 45, 5.5], [5.6, 49, 5.2], [5.4, 53.4, 4.2]], [0.85, 0.75, 0.5, 0.1], GOLD); f.use(GOLD, 'metal').ball(0, 42.8, 5, 1.2, { seg: 9, sz: 0.5 }); f.clay({ colour: 0xa32a22, surface: 'metal', cell: 0.28, tris: 220, paint: wash(1, 34, 40) }, k => k.orb(B, [0, 37.6, 2.2], [2.9, 2.1, 2.7]).limb(B, [-1.6, 38.6, 4.2], [1.6, 38.6, 4.2], 0.45, 0.45, { k: 0.4 }).orb(B, [0, 37.5, 5], [1.4, 0.4, 0.8], { cut: true, k: 0.2 })); break;
        case 'mask':
            hood(0x22202c, 0.25); f.clay({ colour: 0xeae4da, cell: 0.25, tris: 420, paint: (p, n, q) => { wash(0.8, 34, 45)(p, n, q); for (const m of [-1, 1]) if (hypot((p[0] - m * 1.35) / 0.95, (p[1] - 40.2) / 0.48) < 1) q.rgb = [0.005, 0.005, 0.01]; if (abs(p[0]) < 0.3 && p[1] > 41.6) q.rgb = [0.3, 0.12, 0.5]; if (abs(p[1] - 37.2) < 0.2 && abs(p[0]) < 0.9) q.rgb = [0.12, 0.02, 0.03]; } }, k => k.orb(B, [0, 39.5, 2.1], [2.85, 4, 2.5], { k: 0.4 }).limb(B, [0, 40.8, 4.1], [0, 39, 4.9], 0.35, 0.5, { k: 0.5 }).orb(B, [0, 36.6, 3.3], [1, 0.8, 0.9], { k: 0.8 })); break;
        case 'beak':
            f.clay({ colour: 0x1f1c24, surface: 'cloth', cell: 0.36, tris: 420, blend: 1.4, detail: creases(0.6), paint: wash(1, 32, 46) }, k => k.orb(B, [0, 40.2, -0.5], [4.4, 4.8, 4.7], { k: 1 }).limb(b.chest, [-3.6, 34, -0.3], [3.6, 34, -0.3], 3, 3, { k: 2 }));
            f.use(0x25222a, 'leather').spin(0, 42.6, -0.3, [[4.2, 0], [8.3, -0.6], [8.6, -0.35], [8.3, -0.1], [4.6, 0.6], [4.5, 4.6], [4.2, 5.1, 1], [0, 5.3]], { seg: 24 }).use(0x6a3f8a, 'cloth', { team: 0.8 }).spin(0, 43.9, -0.3, [[4.5, -0.6], [4.8, -0.5], [4.75, 0.5], [4.4, 0.6]], { seg: 24 });
            f.clay({ colour: 0xd8ccb0, surface: 'leather', cell: 0.3, tris: 320, paint: (p, n, q) => { wash(1, 34, 43)(p, n, q); if (abs(p[0]) < 0.16) scaled(q, 0.6); } }, k => k.orb(B, [0, 39.6, 2.6], [2.8, 2.9, 2], { k: 1 }).chain(B, [[0, 39.4, 3.6], [0, 38.4, 7.4], [0, 35.6, 11]], [2, 1.35, 0.3], { k: 1 })); for (const m of [-1, 1]) f.use(0x4a3a22, 'metal').ball(m * 1.6, 40.6, 4.2, 1.1, { seg: 10, sz: 0.6 }).use(0x8fe0c0, 'plain', { glow: 0.7 }).ball(m * 1.62, 40.6, 4.55, 0.78, { seg: 9, sz: 0.6 }); break;
        case 'crown': veil(0x3a3b48, 'mail', 40.4, 6.6, 0.7); dome(5, 4.85); band(41.2, 4.9, 1.4, 0x565868); f.use(0x2c2c36, 'metal'); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; f.at(sin(a) * 4.9, 41.6, cos(a) * 5.1 - 0.3, () => f.loft([[0.7, 0], [0.45, i === 0 ? 4.6 : 3.4], [0.02, i === 0 ? 9 : 7]].map(([w, y]) => [[w, y, 0], [0, y, -w * 0.6], [-w, y, 0], [0, y, w * 0.6]])), { ry: a, rx: 0.12 }); } f.clay({ colour: 0x3a3b48, surface: 'metal', cell: 0.28, tris: 260, paint: (p, n, q) => { wash()(p, n, q); if (abs(p[1] - 39.9) < 0.42 && abs(abs(p[0]) - 1.4) < 1) q.rgb = [0.25, 0.1, 0.5], q.glow = 0.9; } }, k => k.orb(B, [0, 38.8, 1.8], [3.1, 3.4, 2.9]).limb(B, [0, 41.4, 4.3], [0, 36.6, 4.3], 0.3, 0.7, { k: 0.6 })); break;
        case 'wolfhat': pelt(f, b, c, W, 0x9be4ff); break;
        case 'horns': dome(5, 4.85); band(40.9, 4.85, 1.5, 0x8a6a3a); f.use(0x8a6a3a, 'metal').loft([[0.85, 41, 4.9], [0.6, 38, 5.5]].map(([w, y, z]) => [[w, y, z], [0, y, z + 0.4], [-w, y, z], [0, y, z - 0.5]].reverse())).rod([[0, 41.4, 4.8], [0, 43.6, 4.2], [0, 45.6, 1.8], [0, 45.9, -0.3], [0, 45.4, -2.6], [0, 43, -4.9], [0, 41.4, -5.3]], 0.42, 6); rivets(10, 40.9, 5.2); hornAt([[4.5, 42.6, 0], [7.6, 43.2, 0.2], [10, 45.6, 0.5], [10.8, 50, 1.4]], [1.5, 1.35, 0.9, 0.12]); break;
        case 'antlers': pelt(f, b, 0x6a4c30, W, null); f.use(0xcdbb92, 'plain'); for (const m of [-1, 1]) { f.rod([[m * 2.4, 45, -0.4], [m * 5, 48.4, -1.4], [m * 7.4, 52.4, -1.4], [m * 7.6, 57.6, 0.4]], [0.95, 0.8, 0.6, 0.12], 7).rod([[m * 4.6, 48, -1.2], [m * 5.6, 50.6, 1.6], [m * 5.2, 53, 3.2]], [0.65, 0.45, 0.1], 6).rod([[m * 6.6, 51, -1.4], [m * 10, 53, -0.4], [m * 12, 56.6, 1]], [0.6, 0.42, 0.1], 6).rod([[m * 7.6, 54, -0.9], [m * 10, 57, -2.4]], [0.45, 0.1], 5); } break;
        case 'topknot': f.clay({ colour: o.hair || 0x1b1715, surface: 'fur', cell: 0.3, tris: 260, detail: strands(0.4), paint: wash() }, k => k.orb(B, [0, 46, -1.6], [1.7, 1.5, 1.7], { k: 0.6 }).limb(B, [0, 45.6, -2.6], [0, 44, -5.6], 1.2, 1, { k: 0.5 }).limb(B, [0, 44, -5.6], [0, 38, -6.6], 1.1, 0.4, { k: 0.5 })); f.bone(B).use(0xffffff, 'cloth', { team: 1 }).spin(0, 42.3, -0.5, [[3.9, -0.5], [4.25, -0.3], [4.25, 0.3], [3.9, 0.5]], { seg: 18, sz: 1.06 }).use(GOLD, 'metal').spin(0, 44.9, -1.6, [[1.3, -0.3], [1.65, 0], [1.3, 0.3]], { seg: 10 }); break;
    }
}

function plume(f, bone, y) {
    f.clay({ colour: 0xffffff, team: 1, surface: 'fur', cell: 0.4, tris: 320, detail: (x, py, z) => (noise(x * 2.4, py * 0.8, z * 1.6) - 0.4) * 1.1, paint: wash(1.2, 40, 54) }, c => c.chain(bone, [[0, y - 0.4, 0], [0, y + 4.6, -0.6], [0, y + 6.4, -4], [0, y + 3.4, -8], [0, y - 1.6, -9.6]], [0.5, 1.3, 1.8, 1.6, 0.5], { k: 0.8, sx: 0.75 }));
}
function tassel(f, bone, [x, y, z], colour, team) { f.clay({ colour, team, surface: 'fur', cell: 0.36, tris: 150, detail: (a, b, c) => (noise(a * 2.6, b * 0.5, c * 2.6) - 0.4) * 0.9, paint: wash(1.2, y - 5, y + 2) }, c => c.orb(bone, [x, y, z], [1.1, 0.9, 1.1], { k: 0.6 }).limb(bone, [x, y - 0.4, z], [x, y - 3.2, z - 0.4], 1.2, 1.9, { k: 0.8 })); }
function turban(f, B, colour, team, feather) {
    f.clay({ colour, team, surface: 'cloth', cell: 0.34, tris: 760, detail: creases(0.4, 0.9, 0.9), paint: (p, n, c) => { wash(1.3, 39, 48)(p, n, c); } }, c => {
        for (let k = 0; k < 4; k++) { const n = 11, tilt = (k % 2 ? 0.2 : -0.18) * (1 - k * 0.12), R = 4.6 - k * 0.62, y = 41.7 + k * 1.35, r = 1.45 - k * 0.06; for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 1) / n * TAU, at = t => [sin(t) * R, y + cos(t + k * 2.1) * tilt * 4 + (k === 0 ? cos(t) * 0.7 : 0), cos(t) * R * 1.04 - 0.5]; c.limb(B, at(a), at(e), r, r, { k: i ? 0.5 : 0.14 }); } }
        c.orb(B, [0, 45.4, -0.5], [3, 2.3, 3], { k: 0.3 }).limb(B, [0.6, 40.6, -4.8], [1.4, 34.6, -5.8], 1.2, 1.5, { k: 0.6, sx: 1.2 });
    });
    if (feather) { f.bone(B).use(GOLD, 'metal').ball(0, 43.4, 4.7, 1.25, { seg: 9, sz: 0.6 }).use(0x2f8f7a, 'plain', { glow: 0.25 }).ball(0, 43.4, 5.2, 0.7, { seg: 8 }); f.sheet({ colour: 0xf2ead4, nu: 3, nv: 8, thick: 0.2, paint: (p, u, v, c) => scaled(c, 1 - abs(u - 0.5) * 0.4) }, (u, v) => [(u - 0.5) * 2.4 * sin(v * PI * 0.9 + 0.2), 43.8 + v * 8 - v * v * 1.4, 4.7 - v * v * 4.6], () => [[B, 1]]); }
}
// A beast's head and hide worn over the hair.
function pelt(f, b, colour, W, eyes) {
    const B = b.head;
    f.clay({ colour, surface: 'fur', cell: 0.36, tris: 820, blend: 1.4, detail: shag(1), paint: (p, n, c) => { wash(1.4, 30, 48)(p, n, c); if (p[2] > 8.6) c.rgb = [0.02, 0.02, 0.02]; } }, c => {
        c.orb(B, [0, 42.2, -0.8], [4.7, 4.3, 5], { k: 1 }).orb(B, [0, 44, 1.6], [3.4, 2.5, 3.4], { k: 1.2 }).limb(B, [0, 43.6, 3.6], [0, 42.6, 8.6], 2, 1.1, { k: 0.9, sx: 1.1 }); for (const m of [-1, 1]) c.limb(B, [m * 2.6, 45.2, 0], [m * 3.6, 48.6, -0.6], 1.3, 0.35, { k: 0.5 }).limb(B, [m * 1.5, 45.4, 3.4], [m * 2.6, 45, 2.4], 0.7, 0.6, { k: 0.5 }).limb(b.chest, [m * 3, 37, -2], [m * 5.4 * W, 33.8, 0.4], 2, 2.2, { k: 1.4 });
        c.limb(b.chest, [0, 38, -3.6], [0, 32, -5], 3.4, 4, { k: 1.8, sx: 1.4 }).orb(B, [0, 39, 4], [2.95, 3.2, 4], { cut: true, k: 0.4 });
    });
    f.bone(B).use(0xf0e8d4, 'plain'); for (const m of [-1, 1]) { for (const [z, l] of [[7.6, 1.7], [6, 1.1], [4.6, 1]]) f.rod([[m * 1.05, 42.1, z], [m * 1.1, 42.1 - l, z + 0.1]], [0.34, 0.05], 5); f.use(eyes ?? 0x15100c, 'plain', { glow: eyes ? 0.8 : 0 }).ball(m * 1.75, 44.4, 5, 0.5, { seg: 7 }).use(0xf0e8d4, 'plain'); }
}

// ------------------------------------------------------------------- arms
// Weapon length points +z out of the grip, its edge along y.

export function weapon(f, b, kind, { side = 'R', colour = METAL, hilt = GOLD, wide = 1, people = 'kingdom' } = {}) {
    const x = (side === 'R' ? -7.6 : 7.6) * wide, y = 17.9, G = look.gear;
    f.bone(b['grip' + side]);
    f.at(x, y, 0, () => {
        const shaft = (back, front, r = 0.72, c = WOOD) => { f.use(c, 'planks', { jitter: 0.06 }).rod([[0, 0, -back], [0, 0, front]], r * G, 8); };
        const wrap = (from, to, r, c = 0x3a2418) => { f.use(c, 'leather'); const n = Math.round((to - from) / 1.3); for (let i = 0; i < n; i++) f.at(0, 0, from + (i + 0.5) * (to - from) / n, () => f.spin(0, 0, 0, [[r * 0.7, -0.62], [r * 1.12, -0.35], [r * 1.12, 0.35], [r * 0.7, 0.62]], { seg: 8 }), { rx: PI / 2 }); };
        const blade = (from, to, w, t = 0.62, bend = 0, { tip = 0.8, single = false } = {}) => { const n = 9, rings = []; for (let i = 0; i <= n; i++) { const u = i / n, k = u < tip ? 1 - u * 0.12 : (1 - tip * 0.12) * Math.pow(max(0.0004, 1 - (u - tip) / (1 - tip)), 0.7), h = w / 2 * k * G, up = bend * u * u, z = from + (to - from) * u, tt = t / 2 * (1 - u * 0.4) * (u > 0.96 ? 0.4 : 1); rings.push(single ? [[0, h + up, z], [-tt, h * 0.6 + up, z], [-tt * 0.2, -h + up, z], [tt * 0.2, -h + up, z], [tt, h * 0.6 + up, z]] : [[0, h + up, z], [-tt, h * 0.24 + up, z], [-tt, -h * 0.24 + up, z], [0, -h + up, z], [tt, -h * 0.24 + up, z], [tt, h * 0.24 + up, z]]); } f.use(colour, 'metal', { jitter: 0 }).loft(rings); };
        const ball = (z, r) => f.use(hilt, 'metal').ball(0, 0, z, r, { seg: 9, rings: 7 }), guard = (z, l, r = 0.62) => f.use(hilt, 'metal').rod([[0, -l, z + 0.5], [0, -l * 0.5, z], [0, 0, z - 0.2], [0, l * 0.5, z], [0, l, z + 0.5]], [r * 1.2, r, r * 1.1, r, r * 1.2], 7);
        const head = (z, l, w) => f.use(colour, 'metal').loft([[0, 0.35], [0.1, 0.5], [0.28, 1], [0.42, 0.92], [1, 0.02]].map(([u, k]) => { const q = z + l * u, h = w * k * G; return [[0, h, q], [-h * 0.26 - 0.1, 0, q], [0, -h, q], [h * 0.26 + 0.1, 0, q]]; })).at(0, 0, z - 1.6, () => f.spin(0, 0, 0, [[0.8, 0], [1.02, 0.2], [0.8, 2.2]], { seg: 8 }), { rx: PI / 2 });
        const axe = (z, s, way) => { const o2 = [[-1.2, 0.5], [-1.5, 2.4], [-3.6, 6], [-2, 7.1], [0.4, 7.5], [2.8, 7], [4.2, 5.8], [2, 2.6], [1.3, 0.5]].map(([u, v]) => [z + u * s * G, way * v * s * G]), mid = [0, 1, 2, 3, 4, 5, 6, 7, 8]; f.use(colour, 'metal', { jitter: 0.02 }); const p = (i, d) => [d * ([0, 8].includes(i) ? 0.95 : [1, 7].includes(i) ? 0.62 : 0.06) * s, o2[i][1], o2[i][0]]; for (const d of [1, -1]) for (const [a, e, c] of [[0, 1, 8], [8, 1, 7], [7, 1, 2], [7, 2, 6], [6, 2, 3], [6, 3, 5], [5, 3, 4]]) (d * way > 0 ? f.tri(p(a, d), p(e, d), p(c, d)) : f.tri(p(a, d), p(c, d), p(e, d))); for (const i of mid) { const j = (i + 1) % 9; if (way > 0) f.quad(p(i, 1), p(j, 1), p(j, -1), p(i, -1), true); else f.quad(p(i, -1), p(j, -1), p(j, 1), p(i, 1), true); } f.use(0x3c3a38, 'metal').at(0, 0, z - 1.4 * s, () => f.spin(0, 0, 0, [[0.8, 0], [1.2, 0.2], [1.2, 2.6 * s], [0.8, 2.8 * s]], { seg: 8 }), { rx: PI / 2 }); };
        const bow = (r, tip, colourOf, thick, recurve) => { const from = f.position.length, pts = []; for (let i = 0; i <= 12; i++) { const u = i / 6 - 1, a = abs(u), curve = recurve ? -2.2 * sin(a * PI * 0.9) + (a > 0.75 ? -(a - 0.75) * 9 : 0) + a * 4.6 : -1.4 + a * a * 5.4; pts.push([0, -(recurve ? 1.4 - curve : 1 - curve) + 1.6, u * r]); } f.use(colourOf, 'planks', { jitter: 0.03 }).rod(pts, pts.map((_, i) => thick * (1.05 - abs(i / 6 - 1) * 0.6)), 8); f.use(0x3a2418, 'leather').rod([[0, pts[6][1], -1.9], [0, pts[6][1], 1.9]], thick * 1.35, 8); const e = pts[0][1]; f.use(tip, 'plain').ball(0, e, -r, thick * 0.75, { seg: 6 }).ball(0, e, r, thick * 0.75, { seg: 6 });
            // The string runs from tip to nock to tip, and the limbs bend with it (js/render/moves.mjs).
            f.tie(from, (px, py, pz) => { const u = abs(pz) / r; return [b.limbU === undefined ? f.state.bone : pz > 0 ? b.limbU : b.limbD, f.state.bone, soft(0.06, 0.8, u)]; });
            for (const [z, limb] of [[r, b.limbU], [-r, b.limbD]]) { const at = f.position.length; f.use(0xe8e0cc, 'plain').rod([[0, e, z], [0, e, NOCK]], 0.14, 4); f.tie(at, (px, py, pz) => [b.nock, limb, abs(pz - NOCK) < 0.5 ? 1 : 0]); }
            nocked(24); };
        // The arrow in the right hand: its nock at the fingers
        const nocked = (long, r = 0.3, fletch = 0xf0e8d4) => { f.bone(b.arrow); f.at(-7.6 * wide - x, 0, 0, () => { f.use(0xb9935c, 'planks').rod([[0, 0, -0.4], [0, 0, long]], r, 5).use(METAL, 'metal').rod([[0, 0, long - 0.4], [0, 0, long + 2.6]], [r * 2.4, 0.05], 5).use(fletch, 'cloth'); for (const a of [0, 2.1, 4.2]) f.at(0, 0, 0, () => f.quad([0, r * 0.6, 0.8], [0, r + 1, 1.1], [0, r + 0.9, long * 0.18], [0, r * 0.6, long * 0.24], true), { rz: a }); }); };
        switch (kind) {
            case 'sword': shaft(2.4, 1.4, 0.62, 0x3a2418); wrap(-2.2, 1.2, 0.72); ball(-3.1, 1.15); guard(1.9, 3.7); blade(2, 22.5, 2.6, 0.72); break;
            case 'greatsword': shaft(4.6, 3, 0.7, 0x3a2418); wrap(-4.4, 2.6, 0.8); ball(-5.2, 1.4); guard(3.4, 5.4, 0.75); blade(3.6, 35, 3.4, 0.85); break;
            case 'scimitar': shaft(2.2, 1.2, 0.62, 0x3a2418); wrap(-2, 1, 0.72); f.use(hilt, 'metal').rod([[0, 0, -2.4], [0, 1.6, -3.4]], [0.9, 0.6], 7); guard(1.6, 2.8); blade(1.6, 21, 2.7, 0.6, 6.4, { tip: 0.6, single: true }); break;
            case 'rapier': shaft(2.2, 1.2, 0.5, 0x2a2430); f.use(hilt, 'metal').at(0, 0, 1.4, () => f.spin(0, 0, 0, [[0.6, 1], [2.3, 0.4], [2.5, -0.4], [1.9, -1]], { seg: 14 }), { rx: PI / 2 }).rod([[0, -2.2, 1.2], [0, -2.4, -0.8], [0, -0.8, -2.6]], 0.24, 5); ball(-2.8, 0.8); blade(2, 25.5, 1.15, 0.6); break;
            case 'dagger': shaft(1.8, 1, 0.6, 0x2a2430); wrap(-1.8, 0.8, 0.7); ball(-2.3, 0.8); guard(1.2, 1.9, 0.5); blade(1.4, 13.5, 2, 0.6, -2.6, { tip: 0.5 }); break;
            case 'dao': shaft(2.8, 1.6, 0.66, 0x6a1f18); wrap(-2.6, 1.2, 0.76, 0x8d2f25); f.use(hilt, 'metal').at(0, 0, 1.6, () => f.spin(0, 0, 0, [[0.6, -0.4], [2.1, -0.3], [2.1, 0.3], [0.6, 0.4]], { seg: 14 }), { rx: PI / 2 }); ball(-3.3, 1); blade(2, 22.5, 3.9, 0.8, 3, { tip: 0.72, single: true }); break;
            case 'mace': shaft(3, 14, 0.7, 0x4a3626); wrap(-2.8, 2, 0.8); ball(-3.5, 1); f.use(colour, 'metal').at(0, 0, 13.6, () => { f.spin(0, 0, 0, [[0.7, -0.6], [1.5, 0.3], [1.7, 2.6], [1.1, 5], [0.4, 6.4], [0, 6.8]], { seg: 12 }); for (let i = 0; i < 7; i++) f.at(0, 0, 0, () => f.loft([[0.5, 0.35], [2.4, 0.22], [4.8, 0.35]].map(([q, w], k) => { const out = [2, 3.5, 2][k] * G; return [[out, q, 0.05], [1, q, w], [1, q, -w], [out, q, -0.05]]; })), { ry: i / 7 * TAU }); }, { rx: PI / 2 }); break;
            case 'axe': shaft(4.4, 17.6, 0.76); wrap(-3, 2.4, 0.85); axe(15.4, 1.05, 1); break;
            case 'greataxe': shaft(9, 23.5, 0.9); wrap(-7, -1, 1); wrap(3, 8, 1); axe(20.6, 1.5, 1); axe(20.6, 1.5, -1); head(23, 5, 1.1); break;
            case 'woodaxe': shaft(4, 17.4, 0.74); axe(15.4, 0.86, 1); f.use(colour, 'metal').box(0, -1.9, 15, 1.5, 1.6, 2.2); break;
            case 'hammer': shaft(4, 13, 0.72); f.use(colour, 'metal').loft([[-3.6, 1], [-3.2, 1.35], [-1.2, 1.15], [1.4, 1.05], [3.4, 1.3], [3.8, 1]].map(([q, w]) => [[w, q, 13 + w], [w, q, 13 - w], [-w, q, 13 - w], [-w, q, 13 + w]])); break;
            case 'warhammer': shaft(9, 23, 0.95); wrap(-7, -1, 1.05); f.use(0x6d7176, 'metal').loft([[-6.4, 2.4], [-6, 3], [-3, 3], [-2.4, 2.3], [2.4, 2.3], [3, 3], [6, 3], [6.4, 2.4]].map(([q, w]) => [[w, q, 22.5 + w], [w, q, 22.5 - w], [-w, q, 22.5 - w], [-w, q, 22.5 + w]])); f.use(GOLD, 'metal').box(0, -1, 22.5, 4.9, 2, 4.9); break;
            case 'club': f.clay({ colour: 0x6a4a2c, surface: 'logs', cell: 0.4, tris: 280, detail: (a, c, d) => (fbm(a * 0.9, c * 0.9, d * 0.35) - 0.5) * 1.1, paint: wash(1, 12, 24) }, c => c.chain(f.state.bone, [[0, 0, -3], [0, 0, 5], [0.3, 0.2, 13], [0, 0, 19]], [0.75, 1, 1.9, 2.5], { k: 0.8 })); for (let i = 0; i < 9; i++) { const a = i * 2.1, z = 11.6 + i * 0.95; f.use(0xe8dec4, 'plain').rod([[cos(a) * 1.5, sin(a) * 1.5, z], [cos(a) * 4, sin(a) * 4, z + 0.9]], [0.55, 0.06], 6); } f.use(0x3a2819, 'leather'); wrap(-2.6, 2, 0.95); break;
            case 'pick': shaft(4, 18, 0.74); f.use(colour, 'metal').loft([[-9.4, 0.1, 12.6], [-5, 0.6, 15.6], [0, 1, 17], [5, 0.6, 15.6], [9.4, 0.1, 12.6]].map(([q, w, z]) => [[w, q, z + w], [w, q, z - w], [-w, q, z - w], [-w, q, z + w]])); break;
            case 'sickle': shaft(2.2, 2, 0.68); f.use(colour, 'metal').loft([[0, 0, 2, 0.5], [0, 4, 3.4, 0.9], [0, 7, 7, 1.1], [0, 7.2, 11.4, 0.9], [0, 4.4, 14.6, 0.5], [0, 2, 15.6, 0.05]].map(([, q, z, w]) => [[0.28, q, z], [0.02, q - w * 1.1, z - w * 0.3], [-0.28, q, z], [0, q + w * 0.35, z + w * 0.3]].reverse())); break;
            case 'spear': shaft(19, 29, 0.68); wrap(-3, 4, 0.8); head(29, 8.6, 2); f.use(0xffffff, 'cloth', { team: 1 }).rod([[0, -0.4, 27], [0, -3.4, 26.2], [0.4, -6, 25]], [0.8, 1.1, 0.15], 6); f.use(colour, 'metal').rod([[0, 0, -19], [0, 0, -21.5]], [0.8, 0.1], 7); break;
            case 'lance': f.use(0xffffff, 'planks', { team: 0.85 }).rod([[0, 0, 2], [0, 0, 24], [0, 0, 47]], [1.7, 1.25, 0.8], 10).use(0xf0e8d2, 'planks'); for (let i = 0; i < 5; i++) f.at(0, 0, 8 + i * 7.6, () => f.spin(0, 0, 0, [[1.2, -0.8], [1.78 - i * 0.16, -0.7], [1.72 - i * 0.16, 0.7], [1.1, 0.8]], { seg: 10 }), { rx: PI / 2 }); f.use(WOOD, 'planks').rod([[0, 0, -12], [0, 0, 2]], [1.3, 0.9], 9); f.use(colour, 'metal').at(0, 0, 2.6, () => f.spin(0, 0, 0, [[1, 4.6], [1.6, 3], [3.9, -0.4], [3.6, -0.7], [1, 1]], { seg: 16 }), { rx: PI / 2 }); head(47, 7, 1.5); pennon(f, 35); break;
            case 'longspear': shaft(16, 45, 0.74); wrap(-3, 4, 0.86); head(45, 9.4, 1.9); pennon(f, 33); break;
            case 'halberd': shaft(17, 31, 0.76); axe(26.4, 1.1, 1); head(30.4, 10, 1.1); f.use(colour, 'metal').loft([[0, 1.1, 26.6], [-3.4, 0.8, 26.8], [-6.6, 0.06, 25.2]].map(([q, w, z]) => [[w * 0.5, q, z], [0, q, z - w], [-w * 0.5, q, z], [0, q, z + w]].reverse())); f.use(0xffffff, 'cloth', { team: 1 }).rod([[0, 0.8, 22], [0.4, -2.6, 21.4], [0.2, -5, 20.6]], [0.9, 1.1, 0.15], 6); break;
            case 'glaive': shaft(18, 25, 0.78); wrap(-4, 5, 0.9, 0x6a1f18); f.use(GOLD, 'metal').at(0, 0, 24.4, () => f.spin(0, 0, 0, [[0.7, -1], [1.7, -0.5], [1.9, 0.4], [0.8, 1]], { seg: 10 }), { rx: PI / 2 }); blade(25, 42, 3.7, 0.9, 5, { tip: 0.62, single: true }); f.use(0xc8402c, 'cloth', { team: 0.8 }).rod([[0, -0.6, 23.4], [0.4, -3.6, 22.6], [0.2, -6.4, 22]], [0.9, 1.3, 0.2], 7); break;
            case 'scythe': shaft(18, 26, 0.76, 0x3a3038); wrap(-4, 4, 0.9, 0x1d1a22); f.use(colour, 'metal').loft([[1, 26.4, 1.5], [-5, 28.6, 1.8], [-11, 28, 1.7], [-16.6, 25, 1.3], [-20.6, 20.4, 0.7], [-22.4, 16.4, 0.05]].map(([q, z, w]) => [[0.34, q, z + w * 0.5], [0.02, q - w * 0.2, z - w], [-0.34, q, z + w * 0.5], [0, q + w * 0.3, z + w * 0.8]].reverse())); f.use(0xc79bff, 'plain', { glow: 0.9 }).ball(0, 0.4, 26.6, 0.9, { seg: 8 }); break;
            case 'staff': {
                // One staff for each faith: a flame in a ring, a lamp, a ringed bell-staff, a crescent, antlers
                // The tassel hangs on the outer side, clear of the face when healing.
                const team = (z, r) => {
                    f.use(0xffffff, 'cloth', { team: 1 }).rod([[0, 0, z], [0, 2.4, z - 1], [0.4, 3.2, z - 5.6]], [r, r * 0.7, r * 1.7], 7);
                    f.use(trim, 'metal').ball(0, 2.4, z - 1, r * 1.28, { seg: 6, rings: 4 });
                };
                const trim = people === 'night-court' ? 0xe7defd : hilt;
                f.use(trim, 'metal');
                for (const z of [-19, -5, 4, 17, 22]) f.rod([[0, 0, z], [0, 0, z + 1.5]], [1.06, 0.94], 8);
                f.use(0x3c271c, 'leather').rod([[0, 0, -4], [0, 0, 4]], 0.9, 8);
                const gold = hilt, loop = (z, r, thick, from = 0, to = TAU, n = 18) => f.rod(Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [0, sin(a) * r, z - Math.cos(a) * r]; }), thick, 6);
                if (people === 'emirate') { shaft(19, 24, 0.6, 0x6a4630); team(20, 0.7); f.use(gold, 'metal').rod([[0, 0, 24], [0, 1.4, 28], [0, 4.6, 29.4], [0, 6.4, 27]], 0.5, 6).ball(0, 6.4, 25.6, 1.9, { seg: 8, sz: 0.5 }).ball(0, 6.4, 20.6, 1.7, { seg: 8, sz: 0.5 }); f.use(0xffc45e, 'plain', { glow: 1 }).ball(0, 6.4, 23, 1.75, { seg: 9, sz: 1.25 }); }
                else if (people === 'iron-host') { shaft(19, 24, 0.62, 0x5a2a20); team(20, 0.7); f.use(gold, 'metal').ball(0, 0, 24.6, 1.3, { seg: 8 }); loop(29.4, 4.4, 0.5); for (const m of [-1, 1]) for (const z of [27.4, 30.6]) f.rod(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU; return [sin(a) * 1.5, m * 4.4 + (Math.cos(a) - 1) * 1.1 * m * -0.4, z - 1.4 + Math.cos(a) * 1.5]; }), 0.24, 4); f.ball(0, 0, 34.4, 1.1, { seg: 7 }); }
                else if (people === 'night-court') { shaft(19, 25, 0.55, 0x2c2430); team(21, 0.65); f.use(0xd8d2ea, 'metal').ball(0, 0, 25.4, 1.1, { seg: 8 }); f.rod(Array.from({ length: 17 }, (_, i) => { const a = 0.75 + i / 16 * (TAU - 1.5); return [0, sin(a) * 5, 31.4 - Math.cos(a) * -5]; }), Array.from({ length: 17 }, (_, i) => 0.12 + sin(i / 16 * PI) * 1.05), 7); f.use(0xc79bff, 'plain', { glow: 1 }).ball(0, 0, 32, 1.35, { seg: 8 }); }
                else if (people === 'warlike-clan') { shaft(19, 25, 0.8, 0x5c4028); wrap(18, 23, 0.95, 0x8d2f25); team(19, 0.8); f.use(0xdccfa8, 'plain'); for (const m of [-1, 1]) f.rod([[0, m * 0.6, 24], [0, m * 4, 27], [0, m * 6.4, 31], [0, m * 5.6, 36]], [0.9, 0.75, 0.55, 0.1], 6).rod([[0, m * 4, 27], [0, m * 2.6, 31.5]], [0.6, 0.1], 5).rod([[0, m * 6, 30], [0, m * 9, 33]], [0.55, 0.1], 5); }
                else { shaft(19, 24, 0.62, 0x7a5232); team(20, 0.7); f.use(gold, 'metal').ball(0, 0, 24.6, 1.3, { seg: 8 }); loop(30, 4.8, 0.55); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; f.rod([[0, sin(a) * 4.8, 30 - Math.cos(a) * 4.8], [0, sin(a) * 7, 30 - Math.cos(a) * 7]], [0.5, 0.08], 5); } f.use(0xffa23c, 'plain', { glow: 1 }).rod([[0, 0, 26.6], [0, 0.5, 28.6], [0, -0.3, 31], [0, 0, 33.6]], [0.7, 1.7, 1.2, 0.08], 8); }
                break;
            }
            case 'javelin': shaft(17, 19, 0.55); wrap(-1.6, 1.6, 0.66); head(19, 6.6, 1.35); f.use(0xffffff, 'cloth', { team: 1 }).rod([[0, -0.3, 17.6], [0, -2.6, 16.8]], [0.6, 0.15], 5); break;
            case 'bow': bow(15.5, 0xd8c8a4, 0x7a4e2a, 0.85, false); break;
            case 'longbow': bow(21.5, 0xd8c8a4, 0xa8743a, 0.85, false); break;
            case 'recurve': bow(14, 0xe8dec4, 0x6d3c22, 0.85, true); break;
            case 'hornbow': bow(16, 0x2a211c, 0xcdbb92, 0.95, true); break;
            case 'crossbow': case 'repeater': {
                f.use(0x6d4527, 'planks').loft([[-9, 1.2, -1.8], [-5, 1, -0.6], [0, 0.95, 0], [8, 1.05, 0.2], [14, 0.9, 0.3]].map(([z, w, q]) => [[w, q - 1.2, z], [w, q + 1.2, z], [-w, q + 1.2, z], [-w, q - 1.2, z]]));
                const limb = kind === 'repeater' ? 0x8d2f25 : 0x8b9097; f.use(limb, 'metal').rod([[-10.6, 0.6, 6], [-7, 0.6, 10.4], [0, 0.6, 12.8], [7, 0.6, 10.4], [10.6, 0.6, 6]], [0.45, 0.8, 1.1, 0.8, 0.45], 7).use(0x2d2a28, 'metal').rod([[-1.8, 0, 14.4], [-1.6, -0.4, 17.4], [1.6, -0.4, 17.4], [1.8, 0, 14.4]], 0.4, 6).rod([[0, -1.2, -1], [0, -3.2, -2.6]], 0.35, 5);
                for (const m of [-1, 1]) { const at = f.position.length; f.use(0xe8e0cc, 'plain').rod([[m * 10.6, 0.7, 6], [0, 1.7, 1]], 0.2, 4); f.tie(at, px => [b.nock, f.state.bone, abs(px) < 1 ? 1 : 0]); }
                if (kind === 'repeater') f.use(0x6d4527, 'planks').box(0, 1.6, 4, 2.6, 5, 9).use(GOLD, 'metal').box(0, 2.2, 8.4, 2.9, 4, 0.5).box(0, 2.2, -0.4, 2.9, 4, 0.5).use(0x4a3020, 'planks').rod([[0, 6.4, 3], [0, 9.6, -2]], 0.6, 6);
                nocked(11.4, 0.34, 0xa83c34); break;
            }
        }
    }, { rz: kind === 'staff' ? 1.18 : 0 });
}
function pennon(f, z) { for (const [from, to, colour, team] of [[0, 0.5, 0xffffff, 1], [0.5, 1, 0xf2e8d0, 0]]) f.sheet({ colour, team, nu: 4, nv: 8, thick: 0.16, rim: false, paint: (p, u, v, c) => scaled(c, 1 + sin(v * 9) * 0.16) }, (u, v) => { const t = from + (to - from) * u, long = 14 * (1 - abs(t - 0.5) * (0.4 + v * 1.1) * 0.6); return [sin(v * 7.5 + t) * 0.75 * v, -0.5 - v * long, z + t * 7.4 * (1 - v * 0.42) + v * 1.2]; }, () => [[f.state.bone, 1]]); }

// Shields sit on the left forearm. The outer face looks along +x at rest.
export function shield(f, b, kind, { wide = 1, grip = 'L' } = {}) {
    const m = grip === 'L' ? 1 : -1, bone = b['hand' + grip];
    f.bone(bone);
    f.at(m * 10.4 * wide, 21, 1, () => {
        // A curved board: outline(v) gives the half width at height v (0 top, 1 point).
        const board = (top, bottom, half, curve, colour, team, { surface = 'planks', rim = 0x8b9097, mark } = {}) => {
            const at = (u, v, lift = 0) => { const w = half(v), q = (u * 2 - 1) * w; return [m * (lift + curve * (1 - (q / 9) ** 2) + sin(v * PI) * 0.8), mix(top, bottom, v), q]; };
            f.sheet({ colour, surface, team, nu: 12, nv: 16, thick: 0.9, lining: 0x6a4a2e, paint: (p, u, v, c, side) => { if (!side) { scaled(c, 1.06 - v * 0.18 + (noise(u * 9, v * 9, 4) - 0.5) * 0.2); mark?.(u * 2 - 1, v, c); } } }, (u, v) => at(u, v), () => [[bone, 1]]);
            f.use(rim, 'metal'); const edge = []; for (let i = 0; i <= 14; i++) edge.push(at(0, i / 14)); for (let i = 14; i >= 0; i--) edge.push(at(1, i / 14)); for (let i = 5; i >= 0; i--) edge.push(at(i / 6, 0)); f.rod(edge, 0.55, 6);
        };
        const boss = (x, y, z, r, colour = 0xb6bcc4) => f.use(colour, 'metal').at(x, y, z, () => f.spin(0, 0, 0, [[r * 1.5, 0], [r * 1.45, 0.3], [r, 0.45], [r * 0.85, r * 0.65], [r * 0.4, r * 0.95], [0, r]], { seg: 14 }), { rz: -m * PI / 2 });
        const round = (r, colour, team, surface, mark) => { const n = 26, at = (u, v) => { const a = u * TAU, q = v * r; return [m * (1.7 * (1 - v * v) + 0.2), cos(a) * q, sin(a) * q]; }; f.sheet({ colour, surface, team, nu: n, nv: 6, thick: 0.9, loop: true, lining: 0x6a4a2e, paint: (p, u, v, c, side) => { if (!side) { scaled(c, 1.05 - v * 0.12); mark?.(u, v, c); } } }, (u, v) => at(u, 0.02 + v * 0.98), () => [[bone, 1]]); f.use(0x8b9097, 'metal').rod(Array.from({ length: n + 1 }, (_, i) => at(i / n, 1)), 0.6, 6); };
        const cream = [0.78, 0.72, 0.56], gold = [0.74, 0.42, 0.075];
        if (kind === 'heater') board(7.6, -12.4, v => v < 0.35 ? 7.6 : 7.6 * Math.sqrt(max(0.004, 1 - ((v - 0.35) / 0.65) ** 2)), 2.2, 0xffffff, 1, { mark: (u, v, c) => { if (abs(u) < 0.16 || abs(v - 0.32) < 0.07) { c.team = 0; c.rgb = cream; } } });
        if (kind === 'kite') board(9.6, -17, v => 6.8 * Math.sqrt(max(0.004, v < 0.28 ? 1 - ((0.28 - v) / 0.3) ** 2 : 1 - ((v - 0.28) / 0.72) ** 1.7)), 2.4, 0xffffff, 1, { mark: (u, v, c) => { if (abs(abs(u) * 0.6 + v * 0.8 - 0.62) < 0.07) { c.team = 0; c.rgb = gold; } } });
        if (kind === 'tower') { board(14, -14, v => 8 * (v < 0.08 ? 0.82 + v * 2.2 : 1), 2.8, 0x8d2f25, 0.8, { rim: 0x4a4e54, mark: (u, v, c) => { if (abs(hypot(u * 0.6, (v - 0.5) * 1.6) - 0.34) < 0.06) { c.team = 0; c.rgb = gold; } } }); boss(m * 3.4, 0, 0, 2.5, GOLD); }
        if (kind === 'bat') board(9, -13, v => (v < 0.12 ? 6 + abs(v - 0.06) * 30 : 8.6 * (1 - v * 0.55) + sin(v * 13) * 1.1) * Math.sqrt(max(0.004, 1 - v ** 3)), 1.8, 0x2c2a38, 0.65, { surface: 'metal', rim: 0x6a6c7e, mark: (u, v, c) => { if (abs(u) < 0.07 || abs(abs(u) - v * 0.9) < 0.06) { c.team = 0; c.rgb = [0.25, 0.24, 0.32]; } } });
        if (kind === 'round') { round(9.6, 0xffffff, 1, 'planks', (u, v, c) => { if (Math.floor(u * 8) % 2 && v > 0.3) { c.team = 0; c.rgb = cream; } }); boss(m * 1.9, 0, 0, 2.7); }
        if (kind === 'buckler') { round(7.7, 0xe6a032, 0.45, 'metal', (u, v, c) => { if (v > 0.62 && v < 0.8) { c.team = 0; c.rgb = gold; } }); boss(m * 1.9, 0, 0, 2.2, GOLD); }
        if (kind === 'hide') { round(9.8, 0x9a6b3a, 0.35, 'fur', (u, v, c) => scaled(c, 0.75 + noise(u * 8, v * 4, 2) * 0.6)); f.use(0xe8dec4, 'plain'); for (let i = 0; i < 4; i++) f.rod([[m * 2, sin(i * 1.57) * 2.4, cos(i * 1.57) * 2.4], [m * 4.6, sin(i * 1.57) * 4, cos(i * 1.57) * 4]], [0.7, 0.08], 6); boss(m * 1.8, 0, 0, 2, 0x8d9196); }
    });
}
