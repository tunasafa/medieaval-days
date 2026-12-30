import * as THREE from '../../vendor/three/three.module.min.js';

// What people do with their hands: holds, blows, shots and work.
//
// A move is written down as places in the figure's own frame (feet at the origin, +y up,
// +z ahead, the right hand at -x): where the weapon is and which way it points, where the
// free hand goes and where the feet stand. Inverse kinematics then finds the joints, frame
// by frame, so that hands stay on shafts and strings and feet stay on the ground.
//
// Channels of a key pose, besides the bones themselves:
//   $W  the weapon's grip       $D  where it points       $C  where its edge faces
//   $on [right, left, right share, left share]: places of the hands along the weapon,
//       and how firmly each is tied to it. A hand with share 0 follows $R or $L.
//   $R, $L  free hands          $F  where the shield faces
//   $fR, $fL  [x, y, z, yaw] of the soles
//   $draw  [how far the string is pulled, share of the right hand tied to it]
//   $arrow [size of the arrow or bolt in hand]
// Bows are held in the left hand: $L is the bow's grip, $D the way it shoots, $C its top.

const { sin, cos, PI, max, min, abs, hypot, sqrt } = Math, TAU = PI * 2;
const vec = (a = [0, 0, 0]) => new THREE.Vector3(a[0] || 0, a[1] || 0, a[2] || 0);
const UPPER = 7.0456, FORE = 7.0029, THIGH = 9.502, SHIN = 11.5;

// ------------------------------------------------------------------ bows

// Half length, and how far behind the grip the string rests (scripts/figures/people.mjs draws them).
export const BOWS = { bow: { r: 15.5, e: 4.6 }, longbow: { r: 21.5, e: 4.6 }, recurve: { r: 14, e: 1.87 }, hornbow: { r: 16, e: 1.87 } };
export const NOCK = 1.9;               // the arrow lies on the hand, a little above the grip
export const SPAN = { rest: [0, 1.7, 1], loose: [0, -1, 5] };         // a crossbow's string: spanned, and how far it has run when loosed

// The string does not stretch: the limbs must bend until it reaches the fingers.
export function bend({ r, e }, draw) {
    if (draw < 0.05) return 0;
    let low = 0, high = 0.9;
    for (let i = 0; i < 18; i++) { const a = (low + high) / 2, y = e * cos(a) + r * sin(a), z = r * cos(a) - e * sin(a); if (y + sqrt(max(0, r * r - z * z)) < e + draw) low = a; else high = a; }
    return low;
}

// Extra bones for a string that is drawn and an arrow that comes and goes.
export function gearBones(rig, kinds = [], k = '', x = 0, y = 0, z = 0) {
    for (const kind of kinds) {
        const bow = BOWS[kind], m = bow ? 7.6 : -7.6, grip = k + (bow ? 'gripL' : 'gripR');
        if (bow) { rig.bone(k + 'limbU', grip, x + m, y + 17.9, z); rig.bone(k + 'limbD', grip, x + m, y + 17.9, z); rig.bone(k + 'nock', grip, x + m, y + 17.9 + bow.e, z + NOCK); }
        else if (kind === 'crossbow' || kind === 'repeater') rig.bone(k + 'nock', grip, x + m, y + 17.9 + SPAN.rest[1], z + SPAN.rest[2]);
        else continue;
        rig.bone(k + 'arrow', k + 'gripR', x - 7.6, y + 17.9, z).hidden = true;
    }
}

const FORWARD_EDGE = new Set(['axe', 'halberd', 'woodaxe', 'greataxe', 'crossbow', 'repeater']);
export const gearOf = (kind, wide = 1) => ({ kind, wide, edge: FORWARD_EDGE.has(kind) ? 1 : -1, bow: BOWS[kind], cross: kind === 'crossbow' || kind === 'repeater' });

// ---------------------------------------------------------------- the solver

const basis = (y, zHint) => { const z = zHint.clone().addScaledVector(y, -zHint.dot(y)); if (z.lengthSq() < 1e-8) z.set(1, 0, 0).addScaledVector(y, -y.x); z.normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z); };
const restBasis = (x, y) => basis(vec([-x, -y, 0]).normalize(), vec([0, 0, 1])).transpose();
const euler = new THREE.Euler(), angles = (m, out = 1) => { euler.setFromRotationMatrix(m, 'YXZ'); return [euler.x, euler.y, euler.z * out]; };
const turned = (v, m) => v.clone().transformDirection(m);
const joint = (from, offset, [rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0] = []) => new THREE.Matrix4().makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ')).setPosition(offset[0] + x, offset[1] + y, offset[2] + z).premultiply(from);
const inverseTurn = m => new THREE.Matrix4().extractRotation(m).transpose();

// Two bones from `root` to `goal`, the middle joint on the side of `pole`.
function twoBone(root, goal, a, b, pole) {
    const way = goal.clone().sub(root), far = way.length(), d = min(max(far, abs(a - b) + 0.6), (a + b) * 0.999); way.divideScalar(far || 1);
    const along = (a * a - b * b + d * d) / (2 * d), off = sqrt(max(0, a * a - along * along)), side = pole.clone().addScaledVector(way, -pole.dot(way)); if (side.lengthSq() < 1e-6) side.set(0, -1, 0); side.normalize();
    return { mid: root.clone().addScaledVector(way, along).addScaledVector(side, off), end: root.clone().addScaledVector(way, d), side, short: max(0, far - d) };
}

export let strain = 0;                 // how far the worst hand or foot fell short, for checks
export const restStrain = () => { strain = 0; };

// An arm whose fist reaches `fist`. `axis`: the way a held shaft runs through it; `face`: where a shield on it looks.
function arm(chest, m, fist, { axis, face, pole, wide }) {
    const root = vec([m * 6.6, 9.5, 0]).applyMatrix4(chest), fistAt = vec([m * 7.6 * (wide - 1), -0.6, 0]), goal = fist.clone(); let out;
    for (let i = 0; i < 3; i++) {
        const { mid, end, side, short } = twoBone(root, goal, UPPER, FORE, pole);
        const upper = basis(mid.clone().sub(root).normalize().negate(), side.clone().negate()).multiply(restBasis(m * 0.8, -7));
        const y = end.clone().sub(mid).normalize().negate(), hinge = side.clone().negate().addScaledVector(y, side.dot(y)).multiplyScalar(0.25);
        const z = face ? face.clone().multiplyScalar(m).cross(y) : axis ? axis.clone().addScaledVector(y, -axis.dot(y)) : vec();
        const fore = basis(y, z.add(face ? vec() : hinge)).multiply(restBasis(m * 0.2, -7));
        out = { upper, fore, mid, fist: end.clone().add(fistAt.clone().applyMatrix4(fore)), short };
        goal.copy(fist).sub(fistAt.clone().applyMatrix4(fore));
    }
    strain = max(strain, out.short);
    return { ...out, pose: [angles(inverseTurn(chest).multiply(out.upper), -1), angles(inverseTurn(out.upper).multiply(out.fore))] };
}

const mixed = (a, b, t) => a.clone().lerp(b, t);

// Turn the channels of a pose into joints. In the frame 'chest' places move with the chest.
export function solve(pose, gear = gearOf(''), frame = 'figure') {
    const out = {}; for (const key in pose) if (key[0] !== '$') out[key] = pose[key];
    const hips = joint(new THREE.Matrix4(), [0, 21, 0], pose.hips), chest = joint(hips, [0, 2, 0], pose.chest), { wide, bow } = gear;
    const spot = a => { const v = vec(a); return frame === 'chest' ? v.sub(vec([0, 23, 0])).applyMatrix4(chest) : v; }, way = a => { const v = vec(a).normalize(); return frame === 'chest' ? turned(v, chest) : v; };
    const pole = (name, m) => way(pose[name] || [m * 0.55, -0.8, -0.55]);
    const holdIn = (side, m, limb, at, frameTurn) => {           // the weapon bone, wherever the hand is
        const grip = at.clone().sub(vec([m * 7.6 * (wide - 1), -0.6, 0]).applyMatrix4(frameTurn)), back = inverseTurn(limb.fore), place = grip.sub(limb.mid).applyMatrix4(back);
        const [rx, ry, rz] = angles(back.multiply(frameTurn)); out['grip' + side] = [rx, ry, rz, place.x - m * 0.2, place.y + 7, place.z, 1];
    };
    const settle = (side, limb) => { [out['arm' + side], out['hand' + side]] = limb.pose; };
    if (bow && pose.$L) {
        const [draw = 0, tied = 0] = pose.$draw || [], aim = way(pose.$D), top = way(pose.$C), frameTurn = basis(aim.clone().negate(), top);
        // A string that lies close to its bow must come within reach of the right hand first.
        const left = arm(chest, 1, spot(pose.$L).addScaledVector(aim, -(4.6 - bow.e) * max(0, 1 - draw / FULL)), { axis: top, pole: pole('$pL', 1), wide });
        settle('L', left); holdIn('L', 1, left, left.fist, frameTurn);
        const on = (y, z) => left.fist.clone().add(vec([0, y, z]).applyMatrix4(frameTurn)), nock = on(bow.e + draw, NOCK), flex = bend(bow, draw);
        out.limbU = [-flex]; out.limbD = [flex]; out.nock = [0, 0, 0, 0, draw, 0];
        if (pose.$R) {
            const right = arm(chest, -1, mixed(spot(pose.$R), nock, tied), { axis: mixed(way(pose.$A || [0, 0.4, 1]), aim, tied), pole: pole('$pR', -1), wide }); settle('R', right);
            const shaft = mixed(way(pose.$A || [0, 0.4, 1]), on(-1, NOCK).sub(right.fist).normalize(), tied).normalize(); holdIn('R', -1, right, right.fist, basis(vec([0, 1, 0]).addScaledVector(shaft, -shaft.y).normalize(), shaft));
        }
        out.arrow = [0, 0, 0, 0, 0, 0, pose.$arrow?.[0] ?? 0];
    } else if (pose.$W) {
        const D = way(pose.$D), C = way(pose.$C); C.addScaledVector(D, -C.dot(D)).normalize();
        const W = spot(pose.$W), [zR = 0, zL = 0, wR = 1, wL = 0] = pose.$on || [], frameTurn = basis(C.clone().multiplyScalar(gear.edge), D), along = z => W.clone().addScaledVector(D, z);
        const right = arm(chest, -1, wR >= 1 ? along(zR) : mixed(spot(pose.$R), along(zR), wR), { axis: D, pole: pole('$pR', -1), wide }); settle('R', right);
        if (wR >= 1) W.add(right.fist.clone().sub(along(zR)));                // an arm that is too short keeps its weapon
        holdIn('R', -1, right, W, frameTurn); if (pose.$size) out.gripR[6] = pose.$size[0];
        if (!pose.$DL && (wL > 0 || pose.$L)) settle('L', arm(chest, 1, wL >= 1 ? along(zL) : mixed(spot(pose.$L), along(zL), wL), { axis: D, face: pose.$F && way(pose.$F), pole: pole('$pL', 1), wide }));
        if (pose.$DL) { const limb = arm(chest, 1, spot(pose.$L), { axis: way(pose.$DL), pole: pole('$pL', 1), wide }), d = way(pose.$DL), c = way(pose.$CL); c.addScaledVector(d, -c.dot(d)).normalize(); settle('L', limb); holdIn('L', 1, limb, limb.fist, basis(c.multiplyScalar(gear.edge), d)); }
        if (gear.cross) { const [span = 1] = pose.$draw || []; out.nock = [0, 0, 0, 0, SPAN.loose[1] * (1 - span), SPAN.loose[2] * (1 - span)]; out.arrow = [0, 0, 0, 0, 1.75, 1.2, pose.$arrow?.[0] ?? 0]; }
    }
    for (const [side, m] of [['R', -1], ['L', 1]]) {
        const foot = pose['$f' + side]; if (!foot) continue;
        const root = vec([m * 3.2, 0, 0]).applyMatrix4(hips), knee = vec([sin(foot[3] || 0), 0.1, cos(foot[3] || 0)]), { mid, end, short } = twoBone(root, vec(foot), THIGH, SHIN, knee); strain = max(strain, short);
        // The thigh keeps the way of the hips: skirts hang on it. Only the shin turns with the foot.
        const thigh = basis(mid.clone().sub(root).normalize().negate(), turned(vec([0, 0, 1]), hips)).multiply(restBasis(m * 0.2, -9.5)), shin = basis(end.sub(mid).normalize().negate(), knee);
        out['leg' + side] = angles(inverseTurn(hips).multiply(thigh), -1); out['shin' + side] = angles(inverseTurn(thigh).multiply(shin));
    }
    return out;
}

// ------------------------------------------------------------------- timing

// A smooth way through key poses [[time, pose], …]: no halt at the keys in between and no
// overshoot (monotone cubics). A blow lands at full speed, as the ends are left open.
export function flow(list) {
    const times = list.map(([t]) => t), n = times.length, tracks = [];
    for (const bone of new Set(list.flatMap(([, pose]) => Object.keys(pose)))) for (let c = 0; c < 7; c++) {
        const rest = c === 6 ? 1 : 0, v = list.map(([, pose]) => pose[bone]?.[c] ?? rest); if (v.every(x => x === rest)) continue;
        const slope = v.slice(1).map((x, i) => (x - v[i]) / (times[i + 1] - times[i])), m = v.map((_, i) => { if (!i) return slope[0]; if (i === n - 1) return slope[n - 2]; const [a, b] = [slope[i - 1], slope[i]]; if (a * b <= 0) return 0; const h0 = times[i] - times[i - 1], h1 = times[i + 1] - times[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; return (w1 + w2) / (w1 / a + w2 / b); });
        tracks.push([bone, c, v, m]);
    }
    return t => {
        let i = 0; while (i < n - 2 && t > times[i + 1]) i++;
        const h = times[i + 1] - times[i], u = min(1, max(0, (t - times[i]) / h)), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c = 3 * u2 - 2 * u3, d = (u3 - u2) * h, out = {};
        for (const [bone, k, v, m] of tracks) (out[bone] ||= [0, 0, 0, 0, 0, 0, 1])[k] = a * v[i] + b * m[i] + c * v[i + 1] + d * m[i + 1];
        return out;
    };
}

// ------------------------------------------------------------------- holds

// How things are carried, in the frame of the chest.
const GUARD = { $L: [5.5, 25.5, 9.5], $F: [0.75, 0, 0.65], $pL: [0.9, -0.5, -0.2] };
const HOLDS = {
    shield: { $W: [-8.6, 23.5, 7.5], $D: [0.12, 0.8, 0.6], $C: [0, -0.6, 0.8], ...GUARD },
    spear: { $W: [-10, 25, 6.5], $D: [0.04, 1, 0.05], $C: [0, 0, 1], ...GUARD },
    couch: { $W: [-8.2, 25.5, 4], $D: [0.1, 0.03, 1], $C: [0, -1, 0], $pR: [-0.8, -0.2, -0.8], ...GUARD },
    two: { $W: [-4.6, 28.6, 8.6], $D: [-0.62, 0.75, 0.22], $C: [0, 0, 1], $on: [0, -9, 1, 1] },
    crossbow: { $W: [-4, 25.5, 7.5], $D: [0.62, 0.42, 0.66], $C: [-0.3, 0.9, -0.3], $on: [0, 7.5, 1, 1], $draw: [1], $arrow: [0] },
    stilts: { $W: [-5.6, 21.5, 9.5], $D: [1, 0, 0.01], $C: [0, 0, 1], $on: [0, 11.2, 1, 1], $pR: [-1, -0.6, -0.5], $pL: [1, -0.6, -0.5] },       // both hands on a plough
    pair: { $W: [-8.6, 24.5, 7.5], $D: [0.1, 0.75, 0.66], $C: [0, -0.6, 0.7], $L: [8.6, 24.5, 7.5], $DL: [-0.1, 0.75, 0.66], $CL: [0, -0.6, 0.7] }
};
// Put what is carried into the hands of a pose whose body is already set.
export const carry = (pose, hold, gear) => hold in HOLDS ? solve({ ...pose, ...HOLDS[hold] }, gear, 'chest') : pose;

// ------------------------------------------------------------------- blows

// hips turn, drop and shift; chest leans and turns; the eyes stay on the enemy.
const body = (turn, drop, ahead, lean, twist, { roll = 0, cape = 0.3, look = 0, tip = 0 } = {}) => ({ hips: [tip, turn, 0, 0, drop, ahead], chest: [lean, twist, roll], head: [-(lean + tip) * 0.75 + look, -(turn + twist) * 0.88, -roll * 0.6], cape: [cape] });
const FEET = { $fR: [-4.6, 0, -5.5, -0.55], $fL: [4, 0, 5, 0.1] }, LUNGE = { $fR: [-4.6, 0, -5.5, -0.5], $fL: [4, 0, 8.5, 0.05] };
const COVER = { $L: [5, 26.5, 11], $F: [0.45, 0.05, 0.9], $pL: [0.9, -0.5, -0.1] }, ASIDE = { $L: [9.5, 25, 6], $F: [0.85, 0, 0.5], $pL: [0.8, -0.5, -0.3] };

const BLOWS = {
    // Down across the body from over the right shoulder
    swing: [
        [0, { ...body(0.3, -2.2, 2.4, 0.26, 0.42, { cape: 0.7 }), ...LUNGE, $W: [-1.5, 28, 14], $D: [0.1, 0.32, 1], $C: [0.55, -0.8, 0], ...ASIDE }],
        [0.09, { ...body(0.45, -2.6, 2.8, 0.36, 0.62, { cape: 0.75 }), ...LUNGE, $W: [5.5, 21.5, 11.5], $D: [0.75, -0.35, 0.65], $C: [0.5, -0.8, -0.3], ...ASIDE }],
        [0.2, { ...body(0.42, -2.4, 2.4, 0.32, 0.6, { cape: 0.5 }), ...LUNGE, $W: [6.5, 20.5, 9], $D: [0.9, -0.3, 0.3], $C: [0.3, -0.8, -0.5], ...ASIDE }],
        [0.45, { ...body(0, -1.4, 0, 0.08, 0.02), ...FEET, $W: [-7.5, 25, 9.5], $D: [0.15, 0.8, 0.6], $C: [0, -0.6, 0.8], ...COVER }],
        [0.62, { ...body(-0.12, -1.4, -0.4, 0.04, -0.15), ...FEET, $W: [-9, 29.5, 6.5], $D: [0.1, 0.95, 0.2], $C: [0, -0.2, 1], ...COVER }],
        [0.84, { ...body(-0.38, -1.1, -1.8, -0.1, -0.55, { cape: 0.15 }), ...FEET, $W: [-9.6, 40.5, -2.5], $D: [0.25, 0.5, -0.85], $C: [0.1, 0.85, 0.5], ...COVER }],
        [0.93, { ...body(-0.1, -1.6, 0.6, 0.06, -0.15, { cape: 0.35 }), ...LUNGE, $fL: [4, 1.2, 7, 0.05], $W: [-7.5, 40, 6], $D: [-0.05, 0.98, 0.15], $C: [0.3, 0, 1], ...COVER }],
        [1, { ...body(0.24, -2, 2.1, 0.22, 0.34, { cape: 0.6 }), ...LUNGE, $W: [-2.5, 30, 13.6], $D: [0.05, 0.5, 1], $C: [0.5, -0.8, 0.3], ...ASIDE }]],
    // Both hands, over the head and down. The leading hand slides along the shaft.
    slam: [
        [0, { ...body(0.12, -3.4, 2.4, 0.56, 0.2, { cape: 0.45 }), ...LUNGE, $W: [-1.6, 23, 13], $D: [0.05, -0.12, 1], $C: [0, -1, -0.1], $on: [0, -9, 1, 1] }],
        [0.08, { ...body(0.14, -3.9, 2.8, 0.68, 0.24, { cape: 0.5 }), ...LUNGE, $W: [-1.4, 19.5, 12.6], $D: [0.05, -0.36, 0.95], $C: [0, -1, -0.3], $on: [0, -9, 1, 1] }],
        [0.24, { ...body(0.14, -3.6, 2.6, 0.62, 0.2, { cape: 0.35 }), ...LUNGE, $W: [-1.4, 20.5, 12.6], $D: [0.05, -0.28, 0.96], $C: [0, -1, -0.3], $on: [0, -9, 1, 1] }],
        [0.52, { ...body(-0.2, -1.4, 0, 0.1, -0.15), ...FEET, $W: [-4.5, 28, 10], $D: [-0.3, 0.75, 0.6], $C: [0, -0.5, 0.8], $on: [1, -8, 1, 1] }],
        [0.7, { ...body(-0.3, -1, -0.8, -0.02, -0.25), ...FEET, $W: [-5.5, 33, 7], $D: [-0.3, 0.95, 0.1], $C: [0, 0, 1], $on: [3, -6.5, 1, 1] }],
        [0.86, { ...body(-0.12, -0.6, -1.8, -0.22, -0.18, { cape: 0.1 }), ...FEET, $W: [-1.4, 42.4, 3.6], $D: [-0.12, 0.42, -0.9], $C: [0, 0.9, 0.42], $on: [3, -4, 1, 1] }],
        [0.94, { ...body(0, -1.4, 0.4, 0.08, 0, { cape: 0.4 }), ...LUNGE, $fL: [4, 1.2, 7, 0.05], $W: [-1.8, 40, 9], $D: [-0.05, 0.92, 0.4], $C: [0, -0.3, 0.95], $on: [2, -7, 1, 1] }],
        [1, { ...body(0.1, -3, 2.1, 0.46, 0.16, { cape: 0.4 }), ...LUNGE, $W: [-1.6, 27, 13.2], $D: [0.03, 0.22, 1], $C: [0, -1, 0.2], $on: [0, -9, 1, 1] }]],
    // A spear driven from the hip, with the whole body behind it
    thrust: [
        [0, { ...body(0.42, -3, 4.2, 0.28, 0.4, { cape: 0.7 }), ...LUNGE, $W: [-3.5, 28, 16.5], $D: [0.06, 0.04, 1], $C: [0, -1, 0], $pR: [-0.8, -0.5, -0.4], ...ASIDE }],
        [0.1, { ...body(0.42, -2.9, 3.9, 0.27, 0.38, { cape: 0.6 }), ...LUNGE, $W: [-3.8, 27.8, 15.6], $D: [0.06, 0.03, 1], $C: [0, -1, 0], $pR: [-0.8, -0.5, -0.4], ...ASIDE }],
        [0.3, { ...body(0, -1.9, 0.6, 0.12, 0), ...FEET, $W: [-8.4, 26.5, 5], $D: [0.1, 0.06, 1], $C: [0, -1, 0], $pR: [-0.8, -0.3, -0.7], ...COVER }],
        [0.55, { ...body(-0.12, -1.6, 0, 0.08, -0.1), ...FEET, $W: [-8.8, 26.5, 4], $D: [0.1, 0.1, 1], $C: [0, -1, 0], $pR: [-0.8, -0.2, -0.8], ...COVER }],
        [0.87, { ...body(-0.45, -2.1, -2.2, 0.1, -0.42, { cape: 0.2 }), ...FEET, $W: [-8.6, 27.5, -5.5], $D: [0.16, 0.03, 1], $C: [0, -1, 0], $pR: [-0.6, 0.2, -1], ...COVER }],
        [1, { ...body(0.34, -2.7, 3.4, 0.24, 0.32, { cape: 0.6 }), ...LUNGE, $W: [-4.4, 28, 14.6], $D: [0.07, 0.04, 1], $C: [0, -1, 0], $pR: [-0.8, -0.5, -0.4], ...ASIDE }]],
    // A javelin from over the shoulder, then the next one off the back
    throw: [
        [0, { ...body(0.35, -1.8, 3, 0.3, 0.45, { cape: 0.7 }), ...LUNGE, $W: [-4.5, 40, 12.5], $D: [0.05, 0.12, 1], $C: [0, -1, 0], $size: [0], ...ASIDE }],
        [0.12, { ...body(0.5, -2.4, 3.4, 0.46, 0.65, { cape: 0.8 }), ...LUNGE, $W: [3, 25, 13], $D: [0.4, -0.7, 0.6], $C: [0, -1, 0], $size: [0], ...ASIDE }],
        [0.3, { ...body(0.05, -1.4, 0.6, 0.1, 0.05), ...FEET, $W: [-8.5, 34, -2], $D: [0.1, 0.9, 0.2], $C: [0, 0, 1], $size: [0], $pR: [-1, 0.3, -0.2], ...COVER }],
        [0.4, { ...body(-0.1, -1.2, 0, 0.02, -0.12), ...FEET, $W: [-7.5, 40, -4.5], $D: [0.1, 0.95, -0.1], $C: [0, 0, 1], $size: [1], $pR: [-1, 0.5, 0.2], ...COVER }],
        [0.58, { ...body(-0.25, -1.4, -0.5, 0, -0.25), ...FEET, $W: [-9.5, 38, 1], $D: [0.12, 0.35, 1], $C: [0, -1, 0.3], $size: [1], $pR: [-1, -0.4, -0.3], ...COVER }],
        [0.86, { ...body(-0.55, -1.9, -2.4, -0.16, -0.55, { cape: 0.15 }), ...FEET, $W: [-8.5, 39.5, -9.5], $D: [0.2, 0.2, 1], $C: [0, -1, 0.2], $size: [1], $pR: [-0.8, -0.6, -0.4], $L: [6, 33, 12.5], $F: [0.5, 0.1, 0.9], $pL: [0.9, -0.6, 0] }],
        [1, { ...body(0.28, -1.7, 2.7, 0.24, 0.36, { cape: 0.6 }), ...LUNGE, $W: [-5, 41, 10.5], $D: [0.06, 0.14, 1], $C: [0, -1, 0], $size: [1], $pR: [-0.9, -0.2, -0.3], ...ASIDE }]],
    // Right, then left
    pair: [
        [0, { ...body(0.35, -2.2, 2.6, 0.28, 0.45, { cape: 0.7 }), ...LUNGE, $W: [-0.5, 28, 14], $D: [0.2, 0.3, 1], $C: [0.6, -0.8, 0], $L: [10, 35, 0], $DL: [0, 0.9, -0.4], $CL: [-0.1, 0.4, 0.9] }],
        [0.1, { ...body(0.2, -2.4, 2.8, 0.32, 0.25, { cape: 0.7 }), ...LUNGE, $W: [4.5, 22.5, 11.5], $D: [0.75, -0.3, 0.65], $C: [0.5, -0.8, -0.3], $L: [8, 38, 6], $DL: [0.05, 0.95, 0.2], $CL: [-0.3, 0, 1] }],
        [0.2, { ...body(-0.3, -2.4, 3, 0.32, -0.42, { cape: 0.6 }), ...LUNGE, $W: [-4, 22.5, 9.5], $D: [0.3, 0.2, 0.9], $C: [0.4, -0.8, 0], $L: [0.5, 27.5, 14], $DL: [-0.2, 0.25, 1], $CL: [-0.6, -0.8, 0] }],
        [0.3, { ...body(-0.42, -2.5, 2.8, 0.34, -0.55, { cape: 0.55 }), ...LUNGE, $W: [-8.5, 23, 5.5], $D: [0.1, 0.6, 0.8], $C: [0.1, -0.7, 0.6], $L: [-4.5, 22, 11.5], $DL: [-0.75, -0.3, 0.65], $CL: [-0.5, -0.8, -0.3] }],
        [0.56, { ...body(0, -1.6, 0.2, 0.1, 0), ...FEET, $W: [-8.4, 26, 8], $D: [0.1, 0.75, 0.66], $C: [0, -0.6, 0.7], $L: [8.2, 26, 8], $DL: [-0.1, 0.75, 0.66], $CL: [0, -0.6, 0.7] }],
        [0.84, { ...body(-0.4, -1.3, -1.6, -0.06, -0.5, { cape: 0.2 }), ...FEET, $W: [-9.6, 40, -2], $D: [0.25, 0.55, -0.8], $C: [0.1, 0.85, 0.5], $L: [6, 27, 10], $DL: [-0.3, 0.7, 0.6], $CL: [0, -0.6, 0.7] }],
        [0.93, { ...body(-0.05, -1.7, 0.8, 0.1, -0.05, { cape: 0.4 }), ...LUNGE, $fL: [4, 1.2, 7, 0.05], $W: [-7, 39.5, 6.5], $D: [0, 0.98, 0.2], $C: [0.3, 0, 1], $L: [8.6, 30, 5], $DL: [-0.1, 0.85, 0.3], $CL: [0, -0.3, 0.9] }],
        [1, { ...body(0.28, -2, 2.3, 0.24, 0.36, { cape: 0.6 }), ...LUNGE, $W: [-1.8, 30, 13.8], $D: [0.12, 0.45, 1], $C: [0.55, -0.8, 0.2], $L: [9.8, 34, 1.5], $DL: [0, 0.95, -0.2], $CL: [-0.1, 0.2, 0.9] }]]
};

// The archer stands side on. The left arm holds the bow out and stays there; the right hand
// takes an arrow from the quiver, lays it on the string and draws it back to the jaw.
const SIDE = { $fR: [-2.2, 0, -5.6, -1.25], $fL: [1.6, 0, 5.4, -0.5] }, ARCHER = { $C: [-0.12, 1, 0], $D: [0, 0.03, 1], $pL: [0.9, -0.55, 0] };
const FULL = 10.6, stand = (turn, ahead, lean, twist, look = 0) => ({ ...body(turn, -0.35, ahead, lean, twist, { look, cape: 0.16 }), ...SIDE });
const HELD = { ...ARCHER, $L: [0.4, 33.8, 18.6] }, DRAWN = { $R: [-1.5, 36, 3.4], $pR: [-0.75, 0.4, -0.7], $A: [0, 0, 1] };
const SHOOT = [
    [0, { ...stand(-0.75, -0.8, -0.05, -0.5), ...HELD, ...DRAWN, $R: [-2, 36, 2], $draw: [0, 0], $arrow: [0] }],        // loosed: the string is home already
    [0.07, { ...stand(-0.77, -0.8, -0.07, -0.58), ...HELD, $C: [-0.12, 1, 0.14], $D: [0, -0.1, 1], ...DRAWN, $R: [-4.2, 36.4, -4], $draw: [0, 0], $arrow: [0] }],
    [0.16, { ...stand(-0.72, -0.6, -0.05, -0.5), ...HELD, $L: [0.8, 33, 18], ...DRAWN, $R: [-6, 38, -7], $A: [0, 0.8, 0.5], $draw: [0, 0], $arrow: [0] }],
    [0.26, { ...stand(-0.62, 0, 0, -0.3), ...HELD, $L: [1.4, 31, 16], $R: [-4.6, 40.5, -7.6], $pR: [-0.8, 0.6, -0.2], $A: [0.1, -0.95, 0.2], $draw: [0, 0], $arrow: [0] }],     // to the quiver
    [0.35, { ...stand(-0.54, 0.8, 0.05, -0.1), ...HELD, $L: [1.4, 30, 14.6], $R: [-8, 38.5, 1], $pR: [-0.9, 0.1, -0.3], $A: [0.2, -0.3, 0.9], $draw: [0, 0], $arrow: [1] }],
    [0.46, { ...stand(-0.48, 1.4, 0.1, 0, 0.16), ...HELD, $L: [1.2, 29.8, 14.2], $R: [-3, 31.5, 9], $pR: [-0.9, -0.3, -0.3], $A: [0.15, 0, 1], $draw: [0, 0.6], $arrow: [1] }],
    [0.52, { ...stand(-0.48, 1.5, 0.1, 0, 0.14), ...HELD, $L: [1, 30.4, 14.4], ...DRAWN, $pR: [-0.9, -0.1, -0.4], $draw: [0, 1], $arrow: [1] }],                    // nocked
    [0.64, { ...stand(-0.62, 0.4, 0.02, -0.24), ...HELD, $L: [0.6, 33.2, 17], ...DRAWN, $pR: [-0.85, 0.2, -0.6], $draw: [4.4, 1], $arrow: [1] }],
    [0.84, { ...stand(-0.75, -0.7, -0.05, -0.5), ...HELD, ...DRAWN, $draw: [FULL - 0.3, 1], $arrow: [1] }],                                                         // at the jaw
    [1, { ...stand(-0.75, -0.8, -0.055, -0.51), ...HELD, ...DRAWN, $draw: [FULL, 1], $arrow: [1] }]];

// The crossbow lies level at the shoulder. To span it, the foot goes into the stirrup and both hands haul.
const LEVEL = { $W: [-4.6, 34.6, 8.2], $D: [0.1, 0, 1], $C: [0, 1, 0], $on: [0, 7, 1, 1], $R: [-4.6, 34.6, 8.2], $L: [-3, 34, 16], $pR: [-0.85, -0.6, -0.2], $pL: [0.6, -0.9, 0] };
const DOWN = { $W: [0, 18.6, 11.4], $D: [0, -1, 0.12], $C: [0, 0.05, -1], $on: [0, 8, 0, 0], $pR: [-1, 0.2, -0.3], $pL: [1, 0.2, -0.3] }, sights = (lean, look = 0.1) => ({ ...body(-0.36, -1.2, 0, lean, -0.14, { roll: 0.05, look, cape: 0.2 }), ...FEET });
const CRANK = [
    [0, { ...sights(0.02), ...LEVEL, $W: [-4.6, 34.6, 7.6], $draw: [0], $arrow: [0] }],
    [0.06, { ...sights(-0.07), ...LEVEL, $W: [-4.6, 35.4, 6.6], $D: [0.1, 0.13, 1], $draw: [0], $arrow: [0] }],
    [0.16, { ...sights(0.04), ...LEVEL, $W: [-4.2, 32, 8.6], $D: [0.15, -0.3, 1], $draw: [0], $arrow: [0] }],
    [0.3, { ...body(0, -5.4, -1.4, 0.72, 0, { tip: 0.24, cape: 0.5, look: 0.3 }), $fR: [-4.6, 0, -4, -0.3], $fL: [1.5, 0.8, 10.6, 0], ...DOWN, $R: [-2.8, 12.6, 9.4], $L: [2.8, 12.6, 9.4], $draw: [0], $arrow: [0] }],
    [0.36, { ...body(0, -5.2, -1.4, 0.7, 0, { tip: 0.22, cape: 0.5, look: 0.3 }), $fR: [-4.6, 0, -4, -0.3], $fL: [1.5, 0.8, 10.6, 0], ...DOWN, $R: [-2.8, 13.2, 9.4], $L: [2.8, 13.2, 9.4], $draw: [0.1], $arrow: [0] }],
    [0.5, { ...body(0, -2.6, -1.8, 0.42, 0, { tip: 0.1, cape: 0.35, look: 0.3 }), $fR: [-4.6, 0, -4, -0.3], $fL: [1.5, 0.8, 10.6, 0], ...DOWN, $R: [-2.8, 17.8, 9.4], $L: [2.8, 17.8, 9.4], $draw: [1], $arrow: [0] }],
    [0.62, { ...body(-0.14, -1.6, 0, 0.18, -0.06, { cape: 0.25, look: 0.25 }), ...FEET, ...LEVEL, $W: [-4.4, 27, 9], $D: [0.3, 0.1, 1], $on: [0, 8, 1, 0], $L: [4.5, 24, 8], $draw: [1], $arrow: [0] }],
    [0.71, { ...body(-0.18, -1.5, 0, 0.16, -0.08, { cape: 0.25, look: 0.25 }), ...FEET, ...LEVEL, $W: [-4.4, 28, 9], $D: [0.25, 0.05, 1], $on: [0, 5, 1, 0], $L: [-1.6, 30.5, 14], $draw: [1], $arrow: [1] }],       // the bolt goes in
    [0.8, { ...sights(0.08), ...LEVEL, $W: [-4.6, 32, 8.4], $D: [0.15, -0.04, 1], $draw: [1], $arrow: [1] }],
    [0.89, { ...sights(0.02), ...LEVEL, $draw: [1], $arrow: [1] }],
    [1, { ...sights(0.02), ...LEVEL, $draw: [1], $arrow: [1] }]];

// -------------------------------------------------------------------- work

const WORK_FEET = { $fR: [-5, 0, -4, -0.6], $fL: [4.6, 0, 4.5, 0.25] }, LOW_FEET = { $fR: [-5.5, 0, -7, -0.4], $fL: [4.8, 0, 6, 0.2] };
const chopHit = { ...body(0.42, -2.2, 0.8, 0.34, 0.5, { cape: 0.4 }), ...WORK_FEET, $W: [1.5, 24, 9.5], $D: [-0.12, 0.04, 1], $C: [1, -0.25, 0.1], $on: [2.8, -1.4, 1, 1] };
const mineHit = { ...body(0.05, -3.6, 0.6, 0.72, 0.05, { cape: 0.5 }), ...WORK_FEET, $W: [-0.6, 19.5, 10.5], $D: [0.02, -0.5, 0.86], $C: [0, -0.86, -0.5], $on: [2.8, -1.6, 1, 1] };
const STEADY = { $L: [3.4, 20.5, 13], $pL: [0.9, -0.5, -0.3] }, hammerHit = { ...body(0.16, -2.6, 0.6, 0.38, 0.24), ...WORK_FEET, $W: [-2, 23.5, 12], $D: [0.16, -0.1, 1], $C: [0, -1, -0.1], ...STEADY };
const reapBody = (twist, lean = 0.8) => ({ ...body(0, -7, -2.5, lean, twist, { tip: 0.22, look: 0.3, cape: 0.2 }), ...LOW_FEET });
const WORK = {
    // Level into the trunk; the upper hand slides down the handle with the swing.
    chop: [[0, chopHit], [0.1, { ...chopHit, ...body(0.4, -2.2, 0.7, 0.33, 0.47, { cape: 0.4 }), $W: [1.4, 24, 9.2], $D: [-0.14, 0.05, 1] }], [0.24, { ...chopHit, ...body(0.25, -2, 0.2, 0.28, 0.26, { cape: 0.3 }), $W: [-0.5, 25, 8], $D: [-0.15, 0.2, 1], $on: [4, -1.4, 1, 1] }],
        [0.45, { ...body(-0.15, -1.5, -0.4, 0.08, -0.25), ...WORK_FEET, $W: [-2.6, 27.5, 8.6], $D: [-0.65, 0.7, 0.3], $C: [0.5, 0, 0.9], $on: [7, -1.4, 1, 1] }],
        [0.7, { ...body(-0.45, -1.2, -1.2, 0, -0.62, { cape: 0.2 }), ...WORK_FEET, $W: [-3.6, 32, 5.5], $D: [-0.7, 0.5, -0.5], $C: [0.1, 0.8, 0.6], $on: [7.5, -1.4, 1, 1] }],
        [0.88, { ...body(-0.05, -1.7, 0, 0.16, -0.1, { cape: 0.3 }), ...WORK_FEET, $W: [-3.4, 28.5, 9], $D: [-0.95, 0.25, 0.25], $C: [0.3, -0.1, 0.95], $on: [5, -1.4, 1, 1] }], [1, { ...chopHit, ...body(0.36, -2.1, 0.7, 0.31, 0.42, { cape: 0.4 }), $W: [0.6, 24.4, 9.7], $D: [-0.4, 0.06, 0.95], $C: [0.95, -0.25, 0.3] }]],
    mine: [[0, mineHit], [0.09, { ...mineHit, $W: [-0.6, 19.9, 10.2], $D: [0.02, -0.42, 0.9] }], [0.24, { ...mineHit, ...body(0, -3, 0.4, 0.55, 0), $W: [-0.8, 21.5, 10], $D: [0, -0.1, 1], $C: [0, -1, -0.1], $on: [5, -1.6, 1, 1] }],
        [0.48, { ...body(-0.12, -1.6, -0.4, 0.1, -0.12), ...WORK_FEET, $W: [-1.6, 28.5, 8.4], $D: [-0.12, 0.8, 0.6], $C: [0, -0.5, 0.8], $on: [5.5, -1.6, 1, 1] }],
        [0.74, { ...body(-0.1, -0.9, -1.4, -0.2, -0.1, { cape: 0.1 }), ...WORK_FEET, $W: [0.8, 38.4, 5.4], $D: [-0.1, 0.6, -0.8], $C: [0, 0.8, 0.55], $on: [5, -1.6, 1, 1] }],
        [0.9, { ...body(0, -1.8, -0.2, 0.2, 0, { cape: 0.3 }), ...WORK_FEET, $W: [-0.2, 36, 10.4], $D: [-0.03, 0.85, 0.5], $C: [0, -0.5, 0.85], $on: [3.6, -1.6, 1, 1] }], [1, { ...mineHit, ...body(0.04, -3.3, 0.5, 0.62, 0.04, { cape: 0.5 }), $W: [-0.6, 23, 11.6], $D: [0.02, -0.2, 0.98], $C: [0, -0.98, -0.2] }]],
    hammer: [[0, hammerHit], [0.12, { ...hammerHit, $W: [-2.6, 25.2, 11.6], $D: [0.14, 0.2, 1] }], [0.34, { ...hammerHit, ...body(0.02, -2.4, 0.2, 0.28, 0.04), $W: [-6, 30, 8], $D: [0, 0.85, 0.5], $C: [0, -0.5, 0.85] }],
        [0.62, { ...hammerHit, ...body(-0.1, -2.2, 0, 0.18, -0.16), $W: [-8, 36, 2.5], $D: [0.05, 0.85, -0.5], $C: [0, 0.5, 0.85] }], [0.84, { ...hammerHit, ...body(0.05, -2.4, 0.3, 0.3, 0.08), $W: [-5.5, 33.5, 9], $D: [0.05, 0.85, 0.5], $C: [0, -0.5, 0.85] }], [1, { ...hammerHit, $W: [-2.3, 24.6, 12], $D: [0.15, 0.08, 1] }]],
    // A digging stick driven into the ground, levered back and drawn out
    dig: [[0, { ...body(0.05, -3, 1.2, 0.46, 0.06, { cape: 0.4 }), ...WORK_FEET, $W: [-2.4, 20.5, 10.5], $D: [0.06, -0.95, 0.3], $C: [0, 0.3, 0.95], $on: [0, -7.5, 1, 1] }], [0.12, { ...body(0.05, -3.2, 1.3, 0.5, 0.06, { cape: 0.4 }), ...WORK_FEET, $W: [-2.4, 19.6, 10.6], $D: [0.06, -0.95, 0.32], $C: [0, 0.3, 0.95], $on: [0, -7.5, 1, 1] }],
        [0.36, { ...body(-0.02, -2.6, -0.4, 0.32, -0.04, { cape: 0.3 }), ...WORK_FEET, $W: [-2.6, 19.5, 8], $D: [0.05, -0.84, 0.55], $C: [0, 0.55, 0.84], $on: [0, -7.5, 1, 1] }], [0.6, { ...body(-0.06, -1.4, -0.2, 0.14, -0.08), ...WORK_FEET, $W: [-2.8, 26, 9.4], $D: [0.05, -0.93, 0.35], $C: [0, 0.35, 0.93], $on: [0, -7.5, 1, 1] }],
        [0.8, { ...body(-0.06, -1, 0, 0.06, -0.08, { cape: 0.2 }), ...WORK_FEET, $W: [-2.8, 29, 10], $D: [0.05, -0.96, 0.24], $C: [0, 0.24, 0.96], $on: [0, -7.5, 1, 1] }], [1, { ...body(0.05, -2.8, 1.1, 0.42, 0.06, { cape: 0.4 }), ...WORK_FEET, $W: [-2.4, 22, 10.6], $D: [0.06, -0.95, 0.28], $C: [0, 0.28, 0.95], $on: [0, -7.5, 1, 1] }]],
    // Seed out of the bag and away in a wide curve
    scatter: [[0, { ...body(0.2, -0.8, 0.2, 0.14, 0.2), ...WORK_FEET, $W: [2.5, 22.5, 9.5], $D: [0.2, -0.3, 1], $C: [0, 1, 0.3], $L: [6.6, 21, 9] }], [0.22, { ...body(0.24, -1, 0.2, 0.18, 0.26), ...WORK_FEET, $W: [3, 21.4, 8.6], $D: [0.2, -0.5, 1], $C: [0, 1, 0.3], $L: [6.6, 21, 9] }], [0.5, { ...body(-0.1, -1, 0.6, 0.12, -0.12, { cape: 0.4 }), ...WORK_FEET, $W: [-6, 24.5, 12.5], $D: [-0.4, 0, 1], $C: [0, 1, 0], $L: [6.6, 21, 9] }],
        [0.7, { ...body(-0.3, -1, 0.2, 0.08, -0.34, { cape: 0.4 }), ...WORK_FEET, $W: [-15, 26.5, 7], $D: [-0.8, 0.2, 0.6], $C: [0, 1, 0], $L: [6.6, 21, 9] }], [1, { ...body(0.2, -0.8, 0.2, 0.14, 0.2), ...WORK_FEET, $W: [2.5, 22.5, 9.5], $D: [0.2, -0.3, 1], $C: [0, 1, 0.3], $L: [6.6, 21, 9] }]],
    // Waiting over the water with the spear raised, then down in one stroke
    spear: [[0, { ...body(-0.3, -1.6, -0.6, 0.12, -0.35), ...WORK_FEET, $W: [-9, 34.5, 1.5], $D: [0.16, -0.5, 0.85], $C: [0, 0.85, 0.5], $L: [6.5, 25.5, 9.5] }], [0.34, { ...body(-0.34, -1.9, -0.7, 0.16, -0.38), ...WORK_FEET, $W: [-9, 35, 0.8], $D: [0.16, -0.52, 0.84], $C: [0, 0.84, 0.52], $L: [6.5, 26, 10] }], [0.6, { ...body(-0.4, -2.2, -1.1, 0.12, -0.46), ...WORK_FEET, $W: [-9.4, 36, -1.5], $D: [0.18, -0.52, 0.84], $C: [0, 0.84, 0.52], $L: [6, 27, 11] }],
        [0.67, { ...body(0.3, -3.6, 2.6, 0.52, 0.34, { cape: 0.7 }), ...LUNGE, $W: [-2.6, 22.5, 14.5], $D: [0.04, -0.62, 0.78], $C: [0, 0.78, 0.62], $L: [8, 22, 2] }], [0.76, { ...body(0.3, -3.7, 2.6, 0.54, 0.34, { cape: 0.5 }), ...LUNGE, $W: [-2.6, 21.8, 14.4], $D: [0.04, -0.62, 0.78], $C: [0, 0.78, 0.62], $L: [8, 22, 2] }], [0.9, { ...body(-0.05, -2, 0, 0.16, -0.08), ...WORK_FEET, $W: [-7, 28, 8], $D: [0.1, -0.3, 0.95], $C: [0, 0.95, 0.3], $L: [6.5, 24, 9] }],
        [1, { ...body(-0.3, -1.6, -0.6, 0.12, -0.35), ...WORK_FEET, $W: [-9, 34.5, 1.5], $D: [0.16, -0.5, 0.85], $C: [0, 0.85, 0.5], $L: [6.5, 25.5, 9.5] }]],
    // The net swung back, let fly, left to sink, and hauled in hand over hand
    cast: [[0, { ...body(-0.1, -1, 0, 0.12, -0.1), ...WORK_FEET, $W: [-5, 23, 9], $D: [0, 0.1, 1], $C: [0, 1, 0], $L: [5, 23, 9] }], [0.1, { ...body(-0.5, -2.2, -1, 0.16, -0.6, { cape: 0.2 }), ...WORK_FEET, $W: [-13, 22, -3], $D: [-0.2, 0.1, 1], $C: [0, 1, 0], $L: [-3, 22.5, 9.5] }], [0.18, { ...body(0.3, -1.4, 2, 0.24, 0.36, { cape: 0.7 }), ...LUNGE, $W: [-3, 32, 14], $D: [0, 0.3, 1], $C: [0, 1, 0], $L: [6, 30, 13] }],
        [0.28, { ...body(0.16, -1.2, 1.2, 0.18, 0.2, { cape: 0.5 }), ...LUNGE, $W: [-3.6, 27, 13], $D: [0, 0, 1], $C: [0, 1, 0], $L: [4.4, 26, 12] }], [0.56, { ...body(0, -1.2, 0.4, 0.14, 0), ...WORK_FEET, $W: [-3.6, 24, 12.5], $D: [0, 0, 1], $C: [0, 1, 0], $L: [3.6, 23.5, 10.5] }], [0.66, { ...body(-0.2, -2.4, -1.2, 0.02, -0.2), ...WORK_FEET, $W: [-4.6, 22, 5.5], $D: [0, 0, 1], $C: [0, 1, 0], $L: [3, 24.5, 14] }],
        [0.76, { ...body(0.2, -2.4, -0.8, 0.08, 0.2), ...WORK_FEET, $W: [-3.4, 24.5, 14], $D: [0, 0, 1], $C: [0, 1, 0], $L: [4.6, 22, 5.5] }], [0.86, { ...body(-0.2, -2.4, -1.2, 0.02, -0.2), ...WORK_FEET, $W: [-4.6, 22, 5.5], $D: [0, 0, 1], $C: [0, 1, 0], $L: [3, 24.5, 14] }], [1, { ...body(-0.1, -1, 0, 0.12, -0.1), ...WORK_FEET, $W: [-5, 23, 9], $D: [0, 0.1, 1], $C: [0, 1, 0], $L: [5, 23, 9] }]],
    // The left hand gathers the stalks, the sickle is drawn through them, the bunch goes aside.
    reap: [[0, { ...reapBody(0.12), $W: [-1, 8.5, 10], $D: [0.75, -0.15, 0.7], $C: [0.7, 0, -0.7], $L: [3.6, 10.5, 13] }], [0.16, { ...reapBody(0.24), $W: [3.4, 9.5, 8], $D: [0.95, -0.05, 0.3], $C: [0.3, 0, -0.95], $L: [4.4, 13, 12] }],
        [0.4, { ...reapBody(0.1, 0.68), $W: [-4, 11.5, 9], $D: [0.4, 0, 0.9], $C: [0.9, 0, -0.4], $L: [9.5, 14, 6] }], [0.64, { ...reapBody(-0.16, 0.76), $W: [-9.5, 10, 9], $D: [0.15, -0.15, 1], $C: [1, 0, -0.15], $L: [7, 10, 12.5] }],
        [0.84, { ...reapBody(-0.14), $W: [-8, 8.5, 11], $D: [0.3, -0.18, 0.95], $C: [0.95, 0, -0.3], $L: [2.6, 9.5, 14.5] }], [1, { ...reapBody(0.12), $W: [-1, 8.5, 10], $D: [0.75, -0.15, 0.7], $C: [0.7, 0, -0.7], $L: [3.6, 10.5, 13] }]]
};
// Engine crews turn a crank with both hands.
const winch = t => { const a = t * TAU, y = 24 + cos(a) * 4, z = 11 + sin(a) * 3.4; return { ...body(0, -2.2 + cos(a) * 0.7, sin(a) * 0.8, 0.34 - cos(a) * 0.16 + sin(a) * 0.05, 0, { cape: 0.25 }), ...WORK_FEET, $W: [-3.4, y, z], $D: [1, 0, 0.01], $C: [0, 0, 1], $on: [0, 6.8, 1, 1], $pR: [-1, -0.4, -0.2], $pL: [1, -0.4, -0.2] }; };
const butcher = t => {                                                            // down on one knee: long pulls with the knife, then a tug at the cut
    const s = (a, b) => { const u = min(1, max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); }, saw = sin(t * TAU * 3) * (1 - s(0.6, 0.7)) * s(0, 0.08), tug = s(0.7, 0.8) - s(0.9, 1);
    return { hips: [0.12 - tug * 0.2, saw * 0.05, 0, 0, -9.6, -1], chest: [0.72 - tug * 0.36, saw * 0.12, 0], head: [-0.2], cape: [0.2], legR: [0.2, 0, 0.14], shinR: [1.5], legL: [-1.5, 0, -0.16], shinL: [1.52], $W: [-2.4 + saw * 1.4, 8 + tug * 3, 12.5 + saw * 2.6 - tug * 3], $D: [0.5, -0.45, 0.8], $C: [0.3, -0.8, -0.5], $L: [4, 8.5 + tug * 6.5, 14 - tug * 4.5] };
};

const pray = t => {                                                              // on one knee, leaning on the staff, a slow bow and a hand to the heart
    const bow = 0.5 - Math.cos(t * TAU) * 0.5;
    return { hips: [0.06, 0, 0, 0, -9.6, -1], chest: [0.14 + bow * 0.3, 0, 0], head: [0.24 + bow * 0.24], cape: [0.12], legR: [0.2, 0, 0.14], shinR: [1.5], legL: [-1.5, 0, -0.16], shinL: [1.52],
        $W: [-9, 19.5 - bow * 0.6, 9], $D: [0.05, 1, 0.03], $C: [0, 0, 1], $L: [1.4, 20 - bow * 2.4, 8 + bow * 2], $pL: [0.9, -0.5, -0.2] };
};
const heal = t => {                                                              // the staff lifted, the free hand held out over the hurt
    const s = sin(t * TAU), c = Math.cos(t * TAU);
    return { hips: [0, 0.06 * s, 0, 0, -0.9, 0.6], chest: [0.05 + c * 0.03, 0.12 + s * 0.05, 0], head: [0.1, -0.1, 0], cape: [0.25 + s * 0.06], $fR: [-4.2, 1.2, -3.4, -0.35], $fL: [4, 1.2, 4.2, 0.1],
        $W: [-9.4, 30 + s * 1.4, 8.4], $D: [0.08, 0.97, 0.26], $C: [0, 0, 1], $L: [5.2, 29 - s * 1.2, 15], $pL: [0.9, -0.5, -0.2] };
};

// ------------------------------------------------------------------- moves

const SEAT = { legR: [-1.15, 0, 0.62], shinR: [1.2], legL: [-1.15, 0, -0.62], shinL: [1.2] };
export const seatedHips = hips => [0, (hips?.[1] || 0) * 0.3, 0];
// In the saddle blows go down past the mount's right shoulder, not through its neck.
const ASTRIDE = { swing: -0.62, slam: -0.75, pair: -0.5 };
function astride(pose, kind) {
    const out = { ...pose, ...SEAT, hips: seatedHips(pose.hips) }, turn = ASTRIDE[kind] || 0, c = cos(turn), s = sin(turn); delete out.$fR; delete out.$fL;
    for (const name of ['$W', '$D', '$C', '$R', '$L', '$F', '$DL', '$CL', '$pR', '$pL']) if (out[name]) { const [x, y, z] = out[name]; out[name] = [x * c + z * s, y, z * c - x * s]; }
    out.chest = [pose.chest[0], pose.chest[1] + turn * 0.75 + (pose.hips?.[1] || 0) * 0.5, pose.chest[2]]; out.head = [pose.head[0], -out.chest[1] * 0.5, 0];
    return out;
}

const ready = new Map(), made = (key, list) => ready.get(key) || ready.set(key, flow(list)).get(key);
// Attack clips start on the blow itself, recover, then wind up for the next one.
export function strikePose(kind, gear, t, mounted = false) {
    const list = kind === 'shoot' ? SHOOT : kind === 'crank' ? CRANK : BLOWS[kind], pose = made(kind, list)(t);
    if (kind === 'shoot' && !gear.bow) return solve(pose, gearOf('bow'));
    return solve(mounted ? astride(pose, kind) : pose, gear);
}
export function workPose(kind, gear, t) {
    return solve(kind === 'winch' ? winch(t) : kind === 'butcher' ? butcher(t) : kind === 'pray' ? pray(t) : kind === 'heal' ? heal(t) : made('work ' + kind, WORK[kind])(t), gear);
}

// ----------------------------------------------------------------- the fallen

const lying = (hold, gear) => {
    // From however the weapon was held, to lying beside its owner
    const start = HOLDS[hold] || {}, armed = !!start.$W, far = { $W: [-15, 2, -19], $D: [-0.55, 0.03, 0.8], $C: [0.8, 0, 0.55], $on: [0, 0, 1, 0], $L: [15.5, 3, -22] };
    if (!armed) return null;
    const pair = start.$DL ? { $DL: [0.5, 0.03, 0.85], $CL: [-0.85, 0, 0.5] } : {}, facing = start.$F ? { $F: [0.35, 1, 0.1] } : {}, L = start.$L || [2.2, 22.5, 7];
    return { from: { ...start, $on: [start.$on?.[0] || 0, start.$on?.[1] || 0, 1, 0], $L: L }, fling: { ...start, $W: [-14, 27, -7], $D: [-0.3, 0.75, 0.6], $C: [0.6, -0.2, 0.7], $on: [0, 0, 1, 0], $L: [14, 27, -7], ...(start.$DL ? { $DL: [0.3, 0.75, 0.6], $CL: [-0.6, -0.2, 0.7] } : {}) }, to: { ...far, ...pair, ...facing } };
};
const DROPPED = [[0, { $L: [8.2, 20.5, 7.6], $D: [0, -0.5, 0.87], $C: [0, 0.87, 0.5] }], [0.3, { $L: [14, 26, -6], $D: [0.5, 0.1, 0.85], $C: [-0.2, 0.95, 0.1] }],
    [0.64, { $L: [15.5, 2.4, -20], $D: [1, 0.05, 0.2], $C: [-0.2, 0.2, 1] }], [1, { $L: [15.5, 1.8, -20], $D: [1, 0, 0.2], $C: [-0.2, 0.02, 1] }]];
export function fallPose(pose, hold, gear, t) {
    if (hold === 'bow' && gear.bow) return solve({ ...pose, ...made('fall bow', DROPPED)(t) }, gear);
    const arms = lying(hold, gear); if (!arms) return pose;
    const held = made('fall ' + hold, [[0, arms.from], [0.3, arms.fling], [0.64, { ...arms.to, $W: [-15, 2.6, -19] }], [1, arms.to]])(t);
    delete pose.armR; delete pose.handR; delete pose.armL; delete pose.handL;
    return solve({ ...pose, ...held }, gear);
}
