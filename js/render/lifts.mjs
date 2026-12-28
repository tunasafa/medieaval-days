// The five ways up a cliff (rules in js/lifts.js). Each is made of two stations, the line that
// joins them and the cars that run on it. Stations face the cliff along +x and the ramp for
// passengers comes in from -x, so the upper one is the lower one's plan turned round.
import { build, peoples } from './architecture.mjs';
import { pennant, roundel, signalLamp } from './props.mjs';
import { lancet } from './ornament.mjs';
import { DETAIL } from './surfaces.mjs';

const SIDES = [-1, 1], { PI, hypot, max, min, round, atan2 } = Math;
export const LANE = 17, ROPE = 62;                                              // half the distance of the two lines; rope above the car's floor
const HOIST_ROPE = 78;

// Ramp and platform. The deck lies 9 above the ground, or flush with it for the plank road.
function deck(f, wood, post, surface = 'planks', h = 9, half = 34) {
    f.use(wood, surface, { jitter: 0.12 });
    for (let x = -14; x < 40; x += 9) f.box(x + 4, h - 3, 0, 8.4, 3, half * 2, { bottom: true });
    for (const s of SIDES) f.use(post, 'logs').box(13, -8, s * (half - 3), 54, h + 5, 5).bar([-46, 0, s * (half - 8)], [-13, h - 2.2, s * (half - 8)], 4);
    f.use(wood, surface, { jitter: 0.12 }); for (let i = 0; i < 4; i++) f.at(-42 + i * 8.6, 0.6 + i * (h - 2.6) / 3.6, 0, () => f.box(0, 0, 0, 8, 2.4, half * 2 - 10, { bottom: true }), { rz: atan2(h, 34) });
}
const rails = (f, hex, surface, half = 34, h = 9) => { f.use(hex, surface); for (const s of SIDES) { for (const x of [-12, 12, 38]) f.box(x, h, s * half, 3.6, 20, 3.6); f.bar([-12, h + 18, s * half], [38, h + 18, s * half], 2.8).bar([-12, h + 9, s * half], [38, h + 9, s * half], 2); } };
const wheelOf = (f, x, y, z, r, hex, surface, { spokes = 8, thick = 5, flat = false } = {}) => f.at(x, y, z, () => {
    f.use(hex, surface); for (let i = 0; i < 16; i++) { const a = i * PI / 8, b = a + PI / 8; f.bar([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], thick, thick); }
    for (let i = 0; i < spokes; i++) { const a = i * 2 * PI / spokes; f.bar([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], thick * 0.6); } f.cyl(0, 0, 0, thick * 0.9, 1, { seg: 8 });
}, flat ? { rx: PI / 2 } : {});
const flagOf = (f, x, y, z, s = 1) => pennant(f, x, y, z, { timber: 0x5a4632, cloth: 0xffffff }, 34, s * 0.9);

// Paired lights on the two sides of the ramp keep the centre clear for passengers.
function rampLights(f, x, z, timber) {
    for (const side of SIDES) {
        f.use(timber, 'logs').cyl(x, 2, side * z, 2.4, 26, { seg: 6 });
        f.bar([x, 24, side * z], [-12, 24, side * z], 3.5);
        signalLamp(f, x, 29, side * z, { s: 0.59 });
    }
}

const STATIONS = {
    // A crane house with a treadwheel that two men walk round; a stone pad and guide posts below.
    kingdom(f, end) {
        f.use(0x9c9482, 'masonry').box(6, -20, 0, 78, 26, 78, { taper: 0.94 }); deck(f, 0x9a7a52, 0x5f4630); rails(f, 0x5f4630, 'logs');
        rampLights(f, -22, 34, 0x5f4630);
        if (end === 'low') {
            for (const s of SIDES) for (const z of [0, 2 * LANE]) f.use(0x5f4630, 'logs').box(33, 0, s * LANE + (z - LANE) * 0.82, 5, 40, 5);
            f.use(0x8a6339, 'planks').box(-2, 9, 28, 13, 12, 11).box(12, 9, 29, 11, 10, 10).use(0xb59a68, 'cloth').ball(4, 25, 28, 6, { sy: 0.7, seg: 8 }); flagOf(f, 38, 28, -34); return;
        }
        f.use(0x5f4630, 'logs'); for (const s of SIDES) for (const x of [-8, 36]) f.box(x, 0, s * 37, 8, 74, 8).bar([x, 46, s * 37], [x + (x < 0 ? 18 : -18), 72, s * 37], 4.5);
        for (const s of SIDES) f.box(14, 70, s * 37, 60, 7, 8); for (const x of [-12, 14, 40]) f.box(x, 74, 0, 8, 7, 86);
        f.use(0xb08a58, 'planks').box(12, 80, 0, 62, 3, 82, { bottom: true });
        for (const s of SIDES) wheelOf(f, 2, 108, s * 22, 25, 0x8b6a42, 'planks', { spokes: 6, thick: 5.5 });
        f.use(0x7d5a38, 'planks'); for (let i = 0; i < 16; i++) { const a = i * PI / 8; f.box(2 + Math.cos(a) * 25, 107 + Math.sin(a) * 25, 0, 4, 2.6, 42, { bottom: true }); }
        f.use(0x4a3a2a, 'logs').beam([2, 108, -40], [2, 108, 40], 4.4, 4.4, 8);
        f.use(0x5f4630, 'logs'); for (const s of SIDES) for (const x of [-16, 38]) f.box(x, 82, s * 38, 6, 60, 6);
        f.use(0x8a4a38, 'tile', { team: 0.04 }).gable(11, 140, 0, 66, 34, 86, { over: 8, thick: 5, turn: true }); flagOf(f, 11, 172, 0);
    },
    // A whitewashed mast house with striped awnings and a great bollard wheel turned by a capstan.
    emirate(f, end) {
        f.use(0xd8b888, 'sandstone').box(6, -20, 0, 80, 26, 80, { taper: 0.95 }); deck(f, 0xa8835a, 0x7a5232, 'planks'); rails(f, 0x7a5232, 'planks');
        for (const s of SIDES) { f.use(0xe9d0a2, 'adobe').box(30, 0, s * 37, 22, 84, 15, { taper: 0.82 }).use(0xf0dcb4, 'adobe').box(30, 84, s * 37, 22, 5, 16).use(0x2f8f94, 'glaze').ball(30, 89, s * 37, 9, { sy: 1.15, seg: 10, half: true }).use(0xe9b949, 'metal').cone(30, 99, s * 37, 1.6, 9, { seg: 6 }); }
        f.use(0x7a5232, 'planks').box(30, 74, 0, 9, 8, 62); wheelOf(f, 30, 72, 0, LANE, 0x7a5232, 'planks', { flat: true, thick: 4.5 });
        for (const s of SIDES) {
            f.at(30, 33, s * 44, () => lancet(f, 0, 0, 0, 9, 25, 0xf0dcb4, 0x75d4cf,
                { glow: 0.7, rim: 1.5, hood: false }), { ry: s > 0 ? 0 : PI, rx: -0.016 });
            f.use(0x7a5232, 'planks').box(-10, 9, s * 33, 3.6, 42, 3.6);
        }
        f.at(-18, 47, 0, () => {
            for (let i = 0; i < 7; i++) {
                const u = -35 + i * 10;
                f.use(i % 2 ? 0xf2e6cc : 0xffffff, i % 2 ? 'cloth' : 'damask', { team: i % 2 ? 0 : 1 })
                    .quad([u, 0, 0], [u + 10, 0, 0], [u + 10, 16, -44], [u, 16, -44], true);
                f.drape(DETAIL.banner, u, 0, 10, 9, () => {
                    f.quad([u, -6, 0], [u + 10, -6, 0], [u + 10, 0, 0], [u, 0, 0], true);
                    f.tri([u, -6, 0], [u + 5, -9, 0], [u + 10, -6, 0]);
                });
            }
        }, { ry: -PI / 2 });
        if (end === 'low') { f.use(0x8a5a3a, 'planks').cyl(-4, 9, 27, 5.5, 13, { seg: 9 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; f.beam([-4, 18, 27], [-4 + Math.cos(a) * 17, 18, 27 + Math.sin(a) * 11], 1.2, 1.2, 5); } }
        else { for (const [x, z] of [[-8, 27], [2, 29]]) f.use(0xb06a42, 'plaster').lathe(x, 9, z, [[3, 0], [5.4, 5], [4.6, 10], [2, 12], [2.8, 14]], { seg: 9 }); }
    },
    // A tiled gatehouse: the plank road begins under its roof.
    'iron-host'(f) {
        f.use(0x85837e, 'masonry').box(6, -20, 0, 78, 22, 78, { taper: 0.96 }); f.use(0x6f5238, 'planks'); for (let x = -40; x < 42; x += 9) f.box(x + 4, 0.4, 0, 8.4, 2.6, 46, { bottom: true });
        for (const s of SIDES) { for (const x of [-22, 24]) f.use(0x85837e, 'ashlar').box(x, 0, s * 27, 11, 8, 11).use(0x8d2f25, 'planks').cyl(x, 8, s * 27, 4.2, 56, { seg: 9 }); f.use(0x8d2f25, 'planks').box(1, 58, s * 27, 60, 6, 5).box(1, 22, s * 27, 46, 3, 3).box(1, 12, s * 27, 46, 2.4, 2.4); for (let x = -18; x < 22; x += 7) f.box(x, 12, s * 27, 2, 11, 2); }
        for (const x of [-22, 24]) f.use(0x8d2f25, 'planks').box(x, 60, 0, 5, 6, 60); f.use(0x3a2320, 'planks').box(-25.6, 48, 0, 2, 12, 30).use(0xd9a440, 'metal').box(-26.8, 51, 0, 1, 6, 20);
        // The roof sweeps up at its four corners.
        const roof = (y, w, d, h) => { const a = w / 2, b = d / 2, at = [[-a, -b], [a, -b], [a, b], [-a, b]]; at.forEach(([x, z], i) => { const [p, q] = at[(i + 1) % 4], m = [(x + p) / 2, (z + q) / 2], top = (u, v) => [u * 0.16, y + h, v * 0.16], mid = (u, v) => [u * 0.55, y + h * 0.36, v * 0.55]; f.use(0x4a5a58, 'pantile', { team: 0.18 }); for (const [u, v, g, k] of [[x, z, 7, 0], [p, q, 7, 1]]) { const c = [u * 1.08, y + g, v * 1.08], e = [m[0], y, m[1]]; if (k) f.quad(e, mid(...m), mid(u, v), c, true).quad(mid(...m), top(...m), top(u, v), mid(u, v), true); else f.quad(c, mid(u, v), mid(...m), e, true).quad(mid(u, v), top(u, v), top(...m), mid(...m), true); } f.use(0xd9a440, 'metal').beam([x * 1.08, y + 8, z * 1.08], [x * 0.55, y + h * 0.36 + 1.6, z * 0.55], 1.5, 1.5, 5); }); f.use(0x3a4a48, 'pantile').box(0, y + h - 2, 0, w * 0.2, 5, d * 0.2); };
        roof(65, 84, 86, 30);
        for (const s of SIDES) {
            f.use(0x44332a, 'iron').cyl(-30, 54, s * 27, 0.8, 7, { seg: 5 });
            signalLamp(f, -30, 41, s * 27, { s: 0.65, light: 0xff5726, cap: 0xb79045, paper: true });
        }
        flagOf(f, 0, 96, 0, 0.8);
    },
    // A black iron frame of pointed ribs with violet lamps.
    'night-court'(f, end) {
        f.use(0x74727c, 'rubble').box(6, -20, 0, 80, 26, 80, { taper: 0.93 }); deck(f, 0x453b45, 0x2c2430); f.use(0x23222a, 'metal'); for (const s of SIDES) for (let x = -12; x < 42; x += 6) f.box(x, 9, s * 34, 1.5, 19, 1.5).cone(x, 28, s * 34, 1.5, 5, { seg: 4 }); for (const s of SIDES) f.box(14, 22, s * 34, 54, 1.8, 1.8);
        for (const x of [2, 34]) for (const s of SIDES) { f.use(0x55556a, 'ashlar').box(x, 0, s * 38, 10, 58, 9, { taper: 0.8 }).use(0x2a2935, 'metal').curve([[x, 56, s * 37], [x, 74, s * 33], [x, 90, s * 20], [x, 101, 0]], 2.6, 2.2, 6).use(0x353746, 'slate').cone(x, 58, s * 39, 5.4, 34, { seg: 6 }); }
        f.use(0x2a2935, 'metal').beam([-6, 101, 0], [42, 101, 0], 2.6, 2.6, 6).box(34, 72, 0, 5, 5, 64); wheelOf(f, 34, 71, 0, LANE, 0x2a2935, 'metal', { flat: true, thick: 3.4 }); for (const x of [2, 18, 34]) f.cone(x, 102, 0, 2.4, 20, { seg: 5 });
        for (const s of SIDES) {
            f.use(0x2a2935, 'metal').beam([-12, 28, s * 34], [-12, 46, s * 34], 1.2, 1.2, 5);
            signalLamp(f, -12, 46, s * 34, { s: 0.62, light: 0xc79bff, cap: 0x59526d });
        }
        if (end === 'high') f.at(1, 92, 0, () => {
            f.use(0x302935, 'iron').bar([0, 0, 0], [0, 9, 0], 1.6).bar([-9, 0, 0], [9, 0, 0], 1.6);
            f.drape(DETAIL.banner, -8, 0, 16, 44, () => {
                f.use(0x613460, 'damask', { team: 0.8 });
                for (let i = 0; i < 4; i++) {
                    const a = 8 - i * 0.5, b = a - 0.5, y = -11 * i;
                    f.quad([-a, y, 0], [a, y, 0], [b, y - 11, 0], [-b, y - 11, 0], true);
                }
            });
        }, { ry: -PI / 2 });
    },
    // A winding drum between log trestles under a turf roof, hung with skulls.
    'warlike-clan'(f, end) {
        f.use(0x7f7a70, 'rock').box(6, -20, 0, 82, 25, 82, { taper: 0.93 }); deck(f, 0x7a5a3a, 0x5a3f28, 'logs'); f.use(0x6a4a30, 'logs'); for (const s of SIDES) { for (const x of [-12, 12, 38]) f.cyl(x, 0, s * 35, 3.4, 30, { seg: 7 }).cone(x, 30, s * 35, 3.4, 6, { seg: 7 }); f.beam([-14, 24, s * 35], [40, 24, s * 35], 2.4, 2.4, 6); }
        rampLights(f, -24, 35, 0x6a4a30);
        if (end === 'low') { for (let i = 0; i < 5; i++) f.use(0x7d5a38, 'logs', { jitter: 0.18 }).beam([-6 + i % 3 * 7, 12 + (i / 3 | 0) * 6, 22], [-6 + i % 3 * 7, 12 + (i / 3 | 0) * 6, 33], 3.4, 3.4, 7); flagOf(f, 38, 31, -35); return; }
        for (const s of SIDES) f.use(0x5a3f28, 'logs').beam([-12, 0, s * 37], [12, 78, s * 34], 5, 4.4, 8).beam([38, 0, s * 37], [12, 78, s * 34], 5, 4.4, 8);
        f.use(0x5a3f28, 'logs').beam([12, 78, -46], [12, 78, 46], 5, 5, 8); f.use(0x8a6540, 'logs').beam([4, 47, -35], [4, 47, 35], 11, 11, 12).use(0xb59a68, 'cloth'); for (let z = -26; z < 28; z += 4) f.beam([4, 47, z], [4, 47, z + 2.6], 12.2, 12.2, 12);
        for (const s of SIDES) for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.5; f.use(0x6a4a30, 'logs').beam([4, 47, s * 40], [4 + Math.cos(a) * 24, 47 + Math.sin(a) * 24, s * 41], 2, 1.8, 6); }
        f.use(0xa98a50, 'thatch', { team: 0.04 }).gable(12, 72, 0, 62, 17, 88, { over: 9, thick: 6, turn: true });
        f.use(0x94763e, 'thatch').gable(12, 83, 0, 34, 10, 92, { over: 5, thick: 5, turn: true });
        f.use(0x6f8040, 'turf').box(12, 94, 0, 9, 5, 106);
        for (const z of [-50, -17, 17, 50]) f.use(0x5a3f28, 'logs')
            .beam([-2, 84, z], [20, 103, z], 1.8, 1.5, 6).beam([26, 84, z], [4, 103, z], 1.8, 1.5, 6);
        // Seat the painted shield on the lower pitch of the thatch.
        const slope = 17 / 31;
        f.at(-18.5, 95.35 - 30.5 * slope, 0, () => roundel(f, 0, 0, 0, peoples['warlike-clan'].palette, 9.5, 0), { rz: Math.atan(slope) });
        flagOf(f, 38, 31, -35);
        for (const s of SIDES) {
            f.use(0xe8dec4, 'ivory').ball(12, 96, s * 55, 5.4, { seg: 8 })
                .beam([12, 96, s * 55], [12, 88, s * 57], 4, 2.4, 6);
            for (const side of SIDES) {
                f.use(0xe8dec4, 'ivory').curve([[12, 98, s * 55], [12 + side * 9, 101, s * 56], [12 + side * 12, 108, s * 55]], 2, 0.4, 5);
                f.use(0x211810, 'leather').ball(12 + side * 2.4, 96, s * 59.4, 1.4, { seg: 5 });
            }
        }
    }
};

// Seen from above a station's ramp faces away from the cliff at both ends.
export const stationModel = (people, end) => build(`${people}:station:${end}`, f => STATIONS[people](f, end), { ground: 26 });
// The build menu shows the upper station, which has the machinery.
for (const people in STATIONS) peoples[people].lift = f => STATIONS[people](f, 'high');

// Everything between the stations. `course` comes from Lifts.course; x runs along it, y is height above `base`.
export function lineModel(id, people, course, ground, base) {
    return build(`${people}:line:${id}:${course.revision}`, f => {
        const ride = course.points.slice(2, -2).map(p => [p.d, p.h - base]), { span } = course, at = d => { let i = 1; while (i < ride.length - 1 && ride[i][0] < d) i++; const [a, p] = ride[i - 1], [b, q] = ride[i]; return p + (q - p) * max(0, min(1, (d - a) / (b - a || 1))); };
        const floor = d => ground(d) - base;
        if (people === 'kingdom') {
            // One long jib, braced from the crane house, out over the landing below
            const top = ride[1][1] + HOIST_ROPE; f.use(0x5f4630, 'logs');
            for (const s of SIDES) { f.bar([-12, top, s * 26], [span + 24, top, s * 26], 6, 7).bar([span * 0.12, top, s * 26], [span + 12, top + 54, s * 10], 4.5); for (let d = 0; d < span; d += 34) f.bar([d, top, -s * 26], [d + 34, top, s * 26], 3); }
            for (let d = -10; d <= span; d += 34) f.bar([d, top, -28], [d, top, 28], 5); f.bar([span + 10, top - 60, 0], [span + 10, top + 56, 0], 9);
            for (const s of SIDES) f.bar([span * 0.52, top, s * 26], [span - 20, floor(span) + 4, s * 30], 5.5);
            f.use(0xb59a68, 'cloth'); for (const s of SIDES) f.beam([span + 10, top + 54, 0], [-8, top + 4, s * 24], 1.1, 1.1, 4);
            return;
        }
        if (people === 'emirate' || people === 'night-court') {
            const dark = people === 'night-court', wood = dark ? 0x2a2935 : 0x7a5232, rope = dark ? 0x3a3a44 : 0xb89a66;
            f.use(rope, dark ? 'metal' : 'cloth'); for (const s of SIDES) for (let i = 1; i < ride.length; i++) { const [a, p] = ride[i - 1], [b, q] = ride[i]; f.beam([a, p + ROPE, s * LANE], [b, q + ROPE, s * LANE], 1.5, 1.5, 5); }
            // A mast wherever the rope is carried over an edge
            let last = -1e3;
            for (const [d, h] of ride.slice(1, -1)) {
                if (d - last < 46 || d < 60 || span - d < 60) continue;
                last = d; const low = floor(d) - 14, y = h + ROPE;
                if (dark) { f.use(wood, 'metal'); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.bar([d + a * 8, low, b * 7], [d + a * 2.4, y, b * 2.4], 2.6); for (let v = low + 20; v < y - 8; v += 18) { const k = 1 - (v - low) / (y - low) * 0.68; f.bar([d - 8 * k, v, 7 * k], [d + 8 * k, v + 10, 7 * k], 1.6).bar([d + 8 * k, v, -7 * k], [d - 8 * k, v + 10, -7 * k], 1.6); } f.box(d, y - 1, 0, 4.5, 5, LANE * 2 + 12).cone(d, y + 4, 0, 4, 26, { seg: 5 }).use(0xc79bff, 'glass', { glow: 1, detail: DETAIL.lantern }).ball(d, y - 9, 0, 3.4, { seg: 7 }); }
                else { f.use(0xe9d0a2, 'adobe').cyl(d, low, 0, 12, 26, { r2: 9, seg: 10 }).use(wood, 'planks').cyl(d, low + 20, 0, 5, y - low - 18, { r2: 4, seg: 8 }).box(d, y - 1, 0, 6, 5, LANE * 2 + 12); for (const s of SIDES) f.bar([d, y - 26, 0], [d, y, s * 17], 3.4); f.use(0xe9b949, 'metal').ball(d, y + 8, 0, 4, { seg: 8 }); }
            }
            return;
        }
        if (people === 'warlike-clan') {
            for (let d = 30, i = 0; d < span - 4; d += 12, i++) { const y = at(d), low = floor(d); f.use(0x6a4a30, 'logs', { jitter: 0.16 }).beam([d, y - 5, -37], [d, y - 5, 37], 2.8, 2.8, 6); if (i % 4 === 0 && y - low > 8) for (const s of SIDES) f.beam([d - 3, low - 12, s * 40], [d, y - 5, s * 30], 4, 3.4, 7).beam([d, low + (y - low) * 0.35, s * 37], [d, low + (y - low) * 0.75, -s * 32], 2.2, 2.2, 5); }
            for (const s of SIDES) for (const r of [-1, 1]) for (let d = 26; d < span - 6; d += 40) { const e = min(span - 2, d + 41); f.use(0x8a6540, 'logs', { jitter: 0.14 }).beam([d, at(d) - 1.6, s * LANE + r * 10], [e, at(e) - 1.6, s * LANE + r * 10], 2.9, 2.9, 7); }
            f.use(0xb59a68, 'cloth'); for (const s of SIDES) for (let i = 1; i < ride.length; i++) f.beam([ride[i - 1][0], ride[i - 1][1] + 4, s * LANE], [ride[i][0], ride[i][1] + 4, s * LANE], 1.2, 1.2, 4);
            return;
        }
        // The plank road: treads on beams let into the rock, a red rail on the open side, a roof now and then.
        const half = 19, slope = d => (at(d + 5) - at(d - 5)) / 10;
        for (let d = 28, i = 0; d < span - 26; i++) {
            const run = 8.4 / hypot(1, min(1.6, Math.abs(slope(d)))), y = at(d), low = floor(d); f.use(0x7a5a3e, 'planks', { jitter: 0.14 }).box(d + run / 2, y - 3, 0, run + 1.4, 3, half * 2, { bottom: true });
            if (i % 5 === 0) { f.use(0x8d2f25, 'planks'); for (const s of SIDES) f.box(d, y - 3, s * (half + 1), 3.4, 25, 3.4).bar([d, y - 4, s * half], [d + 7, low - 12, s * (half - 7)], 4.2); f.use(0x4e3a2a, 'logs').beam([d, y - 5, -half - 4], [d, y - 5, half + 4], 3, 3, 6); }
            d += run;
        }
        f.use(0x8d2f25, 'planks'); for (const s of SIDES) for (let d = 28; d < span - 28; d += 16) { const e = min(span - 26, d + 16); for (const h of [10, 20]) f.bar([d, at(d) + h, s * (half + 1)], [e, at(e) + h, s * (half + 1)], 2.2); }
        for (let d = 110; d < span - 90; d += 130) { const y = at(d); for (const s of SIDES) for (const x of [-14, 14]) f.use(0x8d2f25, 'planks').box(d + x, at(d + x), s * (half + 1), 3.8, y + 50 - at(d + x), 3.8); f.use(0x4a5a58, 'tile', { team: 0.15 }).gable(d, y + 50, 0, 40, 15, half * 2 + 8, { over: 7, thick: 4 }); f.use(0xd9a440, 'metal').box(d, y + 66, 0, 54, 2.6, 3); }
    });
}

// Cars stand on their floor at y = 0 and hang from, or run on, the line.
const CARS = {
    kingdom(f) {
        f.use(0x9a7a52, 'planks', { jitter: 0.1 }); for (let x = -18; x < 18; x += 7.2) f.box(x + 3.6, -4, 0, 6.9, 4, 31, { bottom: true }); f.use(0x5f4630, 'logs').box(0, -7, 0, 40, 3.4, 4, { bottom: true });
        for (const x of [-18, 18]) for (const s of SIDES) f.use(0x5f4630, 'logs').box(x, 0, s * 14.4, 3, 19, 3).use(0xb59a68, 'cloth').beam([x, 18, s * 14.4], [0, 62, 0], 0.9, 0.9, 4); for (const s of SIDES) f.use(0x5f4630, 'logs').box(0, 16, s * 14.4, 38, 2.4, 2.4).use(0xffffff, 'cloth', { team: 1 }).quad([-17, 16, s * 15.8], [17, 16, s * 15.8], [17, 5, s * 15.8], [-17, 5, s * 15.8], true);
        f.use(0x3a3430, 'metal').ball(0, 63, 0, 3, { seg: 7 });
    },
    emirate(f) {
        f.use(0xb9763c, 'thatch').lathe(0, -3, 0, [[0.1, 0], [12, 0], [15.4, 8], [16.6, 19], [15, 19.5], [14, 8], [11, 2.6], [0.1, 2.6]], { seg: 14 }).use(0x8a5a2e, 'thatch').lathe(0, 14, 0, [[16, 0], [17.8, 1.6], [16, 3.4]], { seg: 14 });
        for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; f.use(0xd8bd86, 'cloth').beam([Math.cos(a) * 16, 16, Math.sin(a) * 16], [0, ROPE - 7, 0], 0.9, 0.9, 4); }
        for (let i = 0; i < 8; i++) { const a = i * PI / 4, b = a + PI / 4, p = t => [Math.cos(t) * 19, 45, Math.sin(t) * 19]; f.use(i % 2 ? 0xf2e6cc : 0xffffff, 'cloth', { team: i % 2 ? 0 : 1 }).tri(p(b), p(a), [0, 55, 0]).tri(p(a), p(b), [0, 55, 0]); }
        wheelOf(f, 0, ROPE - 3, 0, 4, 0x7a5232, 'planks', { spokes: 4, thick: 2 });
    },
    'night-court'(f) {
        f.use(0x2c2430, 'planks').box(0, -5, 0, 38, 5, 27, { bottom: true }).cone(0, -5, 0, 0.1, 0.1); f.use(0x23222a, 'metal'); for (const x of [-18, 18]) for (const s of SIDES) f.box(x, 0, s * 12.6, 2.2, 42, 2.2); for (const s of SIDES) { f.box(0, 13, s * 12.6, 38, 2, 1.6).box(0, 41, s * 12.6, 40, 2.4, 2.4); for (const x of [-9, 0, 9]) f.box(x, 0, s * 12.6, 1.2, 14, 1.2); }
        f.use(0x353746, 'slate', { team: 0.3 }).gable(0, 43, 0, 40, 13, 27, { over: 3, thick: 2.4 }); f.use(0x23222a, 'metal'); for (const x of [-21, 21]) f.cone(x, 54, 0, 1.4, 9, { seg: 4 }); f.beam([0, 55, 0], [0, ROPE, 0], 1.8, 1.8, 6); wheelOf(f, 0, ROPE - 2, 0, 3.6, 0x23222a, 'metal', { spokes: 4, thick: 1.8 });
        for (const x of [-20, 20]) f.use(0xc79bff, 'glass', { glow: 1, detail: DETAIL.lantern }).ball(x, 35, 0, 2.8, { seg: 7 });
    },
    'warlike-clan'(f) {
        for (let x = -19; x < 20; x += 7.6) f.use(0x7d5a38, 'logs', { jitter: 0.16 }).beam([x, -2, -15], [x, -2, 15], 3.4, 3.4, 7); for (const s of SIDES) f.use(0x53391f, 'logs').beam([-23, -5, s * 10], [23, -5, s * 10], 3.4, 3, 7).beam([23, -5, s * 10], [30, 3, s * 10], 3, 1.6, 6);
        for (const s of SIDES) { for (const x of [-19, 19]) f.use(0x6a4a30, 'logs').cyl(x, 0, s * 14, 2.2, 19, { seg: 6 }); f.beam([-20, 16, s * 14], [20, 16, s * 14], 1.9, 1.9, 6); f.use(0xffffff, 'cloth', { team: 0.8 }).ball(0, 10, s * 15.4, 7, { sz: 0.25, seg: 12 }); }
        f.use(0xe8dec4, 'plaster').ball(27, 12, 0, 4.6, { seg: 8 }).beam([27, 14, 2], [25, 23, 11], 1.4, 0.4, 5).beam([27, 14, -2], [25, 23, -11], 1.4, 0.4, 5); f.use(0x6a4a30, 'logs').beam([22, -2, 0], [27, 10, 0], 2, 2, 6);
    }
};
export const carModel = people => build(`${people}:car`, f => CARS[people](f));
export const ropeModel = () => build('lift:rope', f => f.use(0xb59a68, 'cloth').cyl(0, 0, 0, 1.2, 1, { seg: 5, cap: false }));
export const hangsFrom = people => people === 'kingdom' ? HOIST_ROPE : 0;
