import * as THREE from '../../vendor/three/three.module.min.js';
import { CLIMB, DESCEND } from './climbs.mjs';

// Rigid skeletons whose clips are baked into one float texture per figure: three
// texels per bone, one row per frame. The vertex shader in shading.mjs reads it.

const FRAMES_PER_SECOND = 24;
const local = new THREE.Matrix4(), bind = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

export class Rig {
    constructor() { this.bones = []; this.index = {}; }

    bone(name, parent, x, y, z) {
        this.index[name] = this.bones.length;
        this.bones.push({ name, parent: parent === null ? -1 : this.index[parent], x, y, z });
        return this.index[name];
    }

    // clips: { name: { seconds, loop, pose(t) -> { bone: [rx, ry, rz, x, y, z, scale] } } }
    bake(clips) {
        const rows = {}, frames = [];
        for (const [name, { seconds = 1, loop = true, pose }] of Object.entries(clips)) {
            const count = Math.max(2, Math.round(seconds * FRAMES_PER_SECOND));
            rows[name] = [frames.length, count, seconds, loop];
            for (let i = 0; i <= count; i++) frames.push(pose(loop && i === count ? 0 : i / count));
        }
        const width = this.bones.length * 3, data = new Float32Array(width * frames.length * 4), world = this.bones.map(() => new THREE.Matrix4());
        frames.forEach((pose, row) => this.bones.forEach((bone, i) => {
            const [rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0, scale = 1] = pose[bone.name] || [], parent = this.bones[bone.parent];
            p.set(bone.x - (parent?.x || 0) + x, bone.y - (parent?.y || 0) + y, bone.z - (parent?.z || 0) + z);
            // Poses give limb spread as outward-positive and tails as raised-negative.
            const out = /(arm|leg)[RL]$/.test(bone.name) ? -1 : 1, lift = bone.name.endsWith('tail') ? -1 : 1;
            local.compose(p, q.setFromEuler(e.set(rx * lift, ry, rz * out, 'YXZ')), s.setScalar(Math.max(scale, 1e-4)));
            world[i].copy(local);
            if (parent) world[i].premultiply(world[bone.parent]);
            const m = bind.makeTranslation(-bone.x, -bone.y, -bone.z).premultiply(world[i]).elements, o = (row * width + i * 3) * 4;
            for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = m[c * 4 + r];
        }));
        const texture = new THREE.DataTexture(data, width, frames.length, THREE.RGBAFormat, THREE.FloatType);
        texture.needsUpdate = true;
        return { texture, rows };
    }
}

const { sin, cos, PI, max, min, abs } = Math;
export const TAU = PI * 2;
export const ease = t => t * t * (3 - 2 * t);
export const ramp = (a, b, t) => ease(min(1, max(0, (t - a) / (b - a))));
export const blend = (a, b, t) => { const out = {}; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { const u = a[key] || [], v = b[key] || []; out[key] = Array.from({ length: 7 }, (_, i) => { const d = i === 6 ? 1 : 0; return (u[i] ?? d) + ((v[i] ?? d) - (u[i] ?? d)) * t; }); } return out; };
// Walk through key poses: [[time, pose], ...], eased between neighbours.
export const keys = (list, t) => { for (let i = 1; i < list.length; i++) if (t <= list[i][0]) return blend(list[i - 1][1], list[i][1], ramp(list[i - 1][0], list[i][0], t)); return list[list.length - 1][1]; };

// ------------------------------------------------------------------ people

export function personBones(rig, parent = null, x = 0, y = 0, z = 0, k = '') {
    const b = (name, from, px, py, pz) => rig.bone(k + name, from === null ? parent : k + from, x + px, y + py, z + pz);
    b('hips', null, 0, 21, 0);
    b('chest', 'hips', 0, 23, 0);
    b('head', 'chest', 0, 35, 0);
    for (const [side, m] of [['R', -1], ['L', 1]]) {
        b('arm' + side, 'chest', m * 6.6, 32.5, 0);
        b('hand' + side, 'arm' + side, m * 7.4, 25.5, 0);
        b('grip' + side, 'hand' + side, m * 7.6, 18.5, 0);
        b('leg' + side, 'hips', m * 3.2, 21, 0);
        b('shin' + side, 'leg' + side, m * 3.4, 11.5, 0);
    }
    b('cape', 'chest', 0, 33, -4);
}

// Resting arms for each way of holding things.
const HOLD = {
    arms: { armR: [-0.1, 0, 0.1], handR: [-0.35], armL: [-0.1, 0, -0.1], handL: [-0.35] },
    shield: { armR: [-0.2, 0, 0.16], handR: [-1.05], armL: [-0.35, 0.2, -0.16], handL: [-1.15, -0.5] },
    two: { armR: [-0.35, -0.2, 0.1], handR: [-1.1, 0.35], armL: [-0.5, 0.45, -0.1], handL: [-1.0, 0.5] },
    spear: { armR: [-0.25, 0, 0.2], handR: [-1.3], armL: [-0.35, 0.2, -0.16], handL: [-1.15, -0.5] },
    bow: { armR: [-0.1, 0, 0.1], handR: [-0.4], armL: [-0.45, 0, -0.14], handL: [-0.5] },
    crossbow: { armR: [-0.5, -0.1, 0.12], handR: [-0.95, 0.3], armL: [-0.75, 0.35, -0.1], handL: [-0.75, 0.3] },
    pair: { armR: [-0.3, 0, 0.24], handR: [-1.0], armL: [-0.3, 0, -0.24], handL: [-1.0] }
};

export function personIdle(hold, t) {
    const a = sin(t * TAU), h = HOLD[hold], out = { chest: [0.03 + a * 0.02, sin(t * TAU + 1) * 0.04, 0], hips: [0, 0, 0, 0, -0.25 + a * 0.25, 0], head: [-0.02 - a * 0.02, sin(t * TAU) * 0.2, 0], cape: [0.12 + a * 0.05],
        legR: [0.06, 0, 0.07], legL: [-0.1, 0, -0.07], shinR: [0.04], shinL: [0.06] };
    for (const name in h) out[name] = [h[name][0] + a * 0.03, h[name][1] || 0, h[name][2] || 0];
    return out;
}

// Bend a two-part leg so that its foot reaches a place below the hip. `fore` points
// the joint forwards (knees), otherwise backwards (hocks).
export function reach(upper, lower, z, y, fore = true) {
    const far = min(Math.hypot(z, y), (upper + lower) * 0.9995), line = Math.atan2(-z, -y), angle = (a, b, c) => Math.acos(max(-1, min(1, (a * a + b * b - c * c) / (2 * a * b))));
    const hip = angle(upper, far, lower), foot = angle(lower, far, upper);
    return fore ? [line - hip, hip + foot] : [line + hip, -hip - foot];
}

// Where a foot is in its stride: pushed back along the ground while it carries
// weight, then lifted and swung forward. [forwards, up]
export function footfall(t, sweep, duty, lift, lead = 0.46) {
    t -= Math.floor(t);
    if (t < duty) return [sweep * (lead - t / duty), 0];
    const k = (t - duty) / (1 - duty), k2 = k * k, k3 = k2 * k, pull = -sweep * min(1, (1 - duty) / duty) * 0.55;
    return [sweep * (lead - 1) * (2 * k3 - 3 * k2 + 1) + pull * (k3 - 2 * k2 + k) + sweep * lead * (3 * k2 - 2 * k3) + pull * (k3 - k2), lift * sin(PI * Math.pow(k, 0.8))];
}

// A jog at `run` 0.3, a sprint at 0.8, a laden walk below 0.1.
const pace = run => ({ sweep: 21 + run * 11, duty: max(0.34, 0.55 - run * 0.42), lift: 3 + run * 5 });
export const personStride = run => { const { sweep, duty } = pace(run); return sweep / duty; };

export function personWalk(hold, t, { run = 0.35, lean = 0.1 } = {}) {
    const a = t * TAU, { sweep, duty, lift } = pace(run), w = 0.4 + run * 0.5, h = HOLD[hold], free = hold === 'arms' || hold === 'bow' ? 1 : 0.3, rise = -1.3 - run + cos(a * 2 - duty * TAU) * -(0.5 + run);
    const out = { hips: [0, cos(a - 0.4) * (0.1 + run * 0.12), sin(a - 0.4) * 0.035, 0, rise, 0], chest: [lean + run * 0.2, -cos(a - 0.4) * (0.16 + run * 0.16), 0], head: [-lean * 0.8 - run * 0.14, cos(a - 0.4) * 0.07, 0], cape: [0.4 + run * 0.7 + sin(a * 2) * 0.1] };
    for (const [side, from] of [['R', 0], ['L', 0.5]]) { const [z, y] = footfall(t + from, sweep, duty, lift), [up, low] = reach(9.5, 11.5, z, y - 21 - rise); out['leg' + side] = [up, 0, side === 'R' ? 0.02 : -0.02]; out['shin' + side] = [low]; }
    for (const name in h) out[name] = [...h[name]];
    const swing = cos(a - 0.5) * w * free; out.armR[0] += swing; out.armL[0] -= swing; out.handR[0] -= 0.5 * free * run * 2 + max(0, -swing) * 0.4; out.handL[0] -= 0.5 * free * run * 2 + max(0, swing) * 0.4;
    return out;
}

// Attack clips start on the blow itself, recover, then wind up for the next one.
export function personAttack(kind, hold, t) {
    const rest = personIdle(hold, 0.1), stance = { legR: [0.35, 0, 0.12], legL: [-0.5, 0, -0.1], shinR: [0.25], shinL: [0.42] };
    const at = extra => ({ ...rest, ...stance, ...extra });
    if (kind === 'swing') return keys([
        [0, at({ hips: [0, 0.35, 0, 0, -1.6, 2], chest: [0.28, 0.5, 0], armR: [-1.15, 0.5, 0.1], handR: [-0.3], cape: [0.7] })], [0.14, at({ hips: [0, 0.5, 0, 0, -1.8, 2], chest: [0.36, 0.75, 0], armR: [-0.7, 1.0, 0.1], handR: [-0.35], cape: [0.5] })],
        [0.5, at({})], [0.86, at({ hips: [0, -0.4, 0, 0, -0.6, -1.5], chest: [-0.12, -0.6, 0], armR: [-2.6, -0.5, 0.35], handR: [-1.2], armL: [-0.7, 0.3, -0.2], cape: [0.2] })], [1, at({ hips: [0, 0.2, 0, 0, -1.4, 1.4], chest: [0.18, 0.25, 0], armR: [-1.6, 0.2, 0.2], handR: [-0.5], cape: [0.6] })]], t);
    if (kind === 'slam') return keys([
        [0, at({ hips: [0, 0.1, 0, 0, -3, 2.5], chest: [0.62, 0.12, 0], armR: [-0.95, -0.35, 0], handR: [-0.25], armL: [-0.95, 0.5, 0], handL: [-0.3, 0.3], cape: [0.9] })], [0.2, at({ hips: [0, 0.1, 0, 0, -3.2, 2.5], chest: [0.68, 0.16, 0], armR: [-0.8, -0.35, 0], handR: [-0.25], armL: [-0.8, 0.5, 0], handL: [-0.3, 0.3], cape: [0.6] })],
        [0.55, at({})], [0.85, at({ hips: [0, -0.2, 0, 0, 0, -1.5], chest: [-0.3, -0.25, 0], armR: [-2.9, -0.2, 0.1], handR: [-1.0], armL: [-2.8, 0.35, -0.1], handL: [-1.0, 0.2], cape: [0.1] })], [1, at({ chest: [0.35, 0, 0], hips: [0, 0, 0, 0, -2, 2], armR: [-1.5, -0.3, 0], handR: [-0.4], armL: [-1.5, 0.45, 0], handL: [-0.4, 0.2], cape: [0.7] })]], t);
    if (kind === 'thrust') return keys([
        [0, at({ hips: [0, 0.5, 0, 0, -2.2, 4], chest: [0.25, 0.35, 0], armR: [-1.3, 0, 0.05], handR: [-0.15], gripR: [1.42], cape: [0.6] })], [0.2, at({ hips: [0, 0.4, 0, 0, -2, 3], chest: [0.2, 0.25, 0], armR: [-1.1, 0, 0.1], handR: [-0.35], gripR: [1.42] })],
        [0.6, at({ gripR: [0.9] })], [0.88, at({ hips: [0, -0.4, 0, 0, -1, -2], chest: [0, -0.5, 0], armR: [0.55, 0, 0.3], handR: [-1.9], gripR: [1.35] })], [1, at({ hips: [0, 0.2, 0, 0, -1.8, 2.5], chest: [0.15, 0.1, 0], armR: [-0.8, 0, 0.1], handR: [-0.8], gripR: [1.5] })]], t);
    if (kind === 'shoot') { const aim = { hips: [0, -0.9, 0, 0, -0.6, 0], head: [0, 0.85, 0], armL: [-1.6, 0.9, 0], handL: [-0.04], legR: [0.15, 0, 0.18], legL: [-0.15, 0, -0.18], shinR: [0.05], shinL: [0.1], cape: [0.15] }; return keys([
        [0, at({ ...aim, chest: [-0.04, 0, 0], armR: [-1.45, -0.75, 0.5], handR: [-2.15] })], [0.1, at({ ...aim, chest: [-0.07, -0.1, 0], armR: [-1.4, -1.25, 0.6], handR: [-1.5] })], [0.32, at({ ...aim, chest: [0.02, 0.1, 0], armR: [0.4, 0, 0.5], handR: [-2.4] })],
        [0.6, at({ ...aim, chest: [0, 0, 0], armR: [-1.5, 0.4, 0.1], handR: [-0.6] })], [0.85, at({ ...aim, chest: [-0.04, 0, 0], armR: [-1.45, -0.7, 0.5], handR: [-2.1] })], [1, at({ ...aim, chest: [-0.04, 0, 0], armR: [-1.45, -0.75, 0.5], handR: [-2.15] })]], t); }
    if (kind === 'crank') return keys([                                      // crossbow: level, loose, brace and span
        [0, at({ chest: [-0.06, 0, 0], armR: [-1.15, -0.15, 0.2], handR: [-0.5, 0.3], armL: [-1.35, 0.4, 0], handL: [-0.25, 0.2], head: [0.12, 0, 0.08] })], [0.1, at({ chest: [-0.16, 0, 0], armR: [-1.3, -0.15, 0.2], handR: [-0.5, 0.3], armL: [-1.5, 0.4, 0], handL: [-0.25, 0.2] })],
        [0.32, at({ chest: [0.5, 0, 0], hips: [0, 0, 0, 0, -3, 0], armR: [-0.6, -0.1, 0], handR: [-0.2], armL: [-0.6, 0.2, 0], handL: [-0.2] })], [0.58, at({ chest: [0.2, 0, 0], armR: [-0.4, -0.1, 0], handR: [-1.5], armL: [-0.4, 0.2, 0], handL: [-1.5] })], [0.82, at({ chest: [-0.04, 0, 0], armR: [-1.15, -0.15, 0.2], handR: [-0.5, 0.3], armL: [-1.35, 0.4, 0], handL: [-0.25, 0.2], head: [0.12, 0, 0.08] })], [1, at({ chest: [-0.06, 0, 0], armR: [-1.15, -0.15, 0.2], handR: [-0.5, 0.3], armL: [-1.35, 0.4, 0], handL: [-0.25, 0.2], head: [0.12, 0, 0.08] })]], t);
    if (kind === 'throw') return keys([
        [0, at({ hips: [0, 0.5, 0, 0, -1.5, 3], chest: [0.4, 0.6, 0], armR: [-1.5, 0.2, 0.1], handR: [-0.1], gripR: [1.3, 0, 0, 0, 0, 0, 0.01], armL: [0.5, 0, -0.3], cape: [0.7] })], [0.25, at({ chest: [0.5, 0.7, 0], armR: [-0.5, 0.4, 0], handR: [-0.2], gripR: [0, 0, 0, 0, 0, 0, 0.01] })], [0.45, at({ armR: [0.9, 0, 0.3], handR: [-2.2], gripR: [0, 0, 0, 0, 0, 0, 1] })],
        [0.85, at({ hips: [0, -0.6, 0, 0, -1, -2], chest: [-0.2, -0.6, 0], armR: [-2.4, -0.6, 0.6], handR: [-1.1], gripR: [1.9], armL: [-1.3, 0.2, 0] })], [1, at({ hips: [0, 0.3, 0, 0, -1.3, 2], chest: [0.2, 0.3, 0], armR: [-2.1, 0.1, 0.2], handR: [-0.3], gripR: [1.5], armL: [0.1, 0, -0.2] })]], t);
    return keys([                                                             // pair: two quick cuts
        [0, at({ hips: [0, 0.4, 0, 0, -1.8, 3], chest: [0.3, 0.6, 0], armR: [-1.2, 0.6, 0], handR: [-0.2], armL: [-0.2, 0, -0.6], handL: [-1.2], cape: [0.8] })], [0.16, at({ hips: [0, -0.3, 0, 0, -1.8, 3], chest: [0.3, -0.5, 0], armR: [-0.3, 0, 0.6], handR: [-1.2], armL: [-1.2, -0.6, 0], handL: [-0.2], cape: [0.6] })], [0.5, at({})],
        [0.85, at({ chest: [-0.05, -0.5, 0], armR: [-1.9, -0.6, 0.7], handR: [-1.2], armL: [-0.9, 0.2, -0.3], handL: [-1.2], cape: [0.2] })], [1, at({ hips: [0, 0.2, 0, 0, -1.5, 2], chest: [0.2, 0.3, 0], armR: [-1.5, 0.2, 0.3], handR: [-0.6], armL: [-0.5, 0, -0.4] })]], t);
}

export function personWork(kind, t) {
    const rest = personIdle('arms', 0.2), low = { legR: [0.4, 0, 0.12], legL: [-0.55, 0, -0.1], shinR: [0.3], shinL: [0.5] };
    if (kind === 'chop') return keys([[0, { ...rest, ...low, hips: [0, 0.5, 0, 0, -1.8, 1], chest: [0.35, 0.6, 0], armR: [-1.1, 0.55, 0], handR: [-0.25], armL: [-1.1, 0.1, 0.3], handL: [-0.5] }], [0.12, { ...rest, ...low, hips: [0, 0.45, 0, 0, -1.8, 0.8], chest: [0.33, 0.52, 0], armR: [-1.05, 0.5, 0], handR: [-0.35], armL: [-1.05, 0.1, 0.3], handL: [-0.5] }],
        [0.68, { ...rest, ...low, hips: [0, -0.5, 0, 0, -0.8, -1], chest: [0, -0.8, 0], armR: [-1.4, -0.9, 0.6], handR: [-1.3], armL: [-1.5, -0.5, 0.4], handL: [-0.8] }], [1, { ...rest, ...low, hips: [0, 0.5, 0, 0, -1.8, 1], chest: [0.35, 0.6, 0], armR: [-1.1, 0.55, 0], handR: [-0.25], armL: [-1.1, 0.1, 0.3], handL: [-0.5] }]], t);
    if (kind === 'mine') { const hit = { ...rest, ...low, hips: [0, 0, 0, 0, -3, 1.5], chest: [0.75, 0, 0], armR: [-0.95, -0.35, 0], handR: [-0.2], armL: [-0.95, 0.5, 0], handL: [-0.25, 0.2], head: [-0.3] }; return keys([[0, hit], [0.14, { ...hit, chest: [0.66, 0, 0], armR: [-1.05, -0.35, 0], armL: [-1.05, 0.5, 0] }], [0.66, { ...rest, ...low, chest: [-0.28, 0, 0], armR: [-2.9, -0.2, 0.1], handR: [-0.9], armL: [-2.8, 0.35, -0.1], handL: [-0.9, 0.2], hips: [0, 0, 0, 0, -0.4, -1] }], [1, hit]], t); }
    if (kind === 'hammer') { const hit = { ...rest, ...low, hips: [0, 0.2, 0, 0, -2.4, 1], chest: [0.36, 0.3, 0], armR: [-1.1, 0.1, 0], handR: [-0.35], armL: [-0.9, 0.1, 0], handL: [-0.6] }; return keys([[0, hit], [0.15, { ...hit, armR: [-1.35, 0.1, 0], handR: [-0.5] }], [0.6, { ...hit, chest: [0.14, -0.1, 0], armR: [-2.1, 0, 0.2], handR: [-1.3] }], [1, hit]], t); }
    if (kind === 'butcher') {                                                   // down on one knee: long pulls with the knife, then a tug at the cut
        const saw = sin(t * TAU * 3) * (1 - ramp(0.62, 0.7, t)), tug = ramp(0.7, 0.78, t) - ramp(0.9, 1, t);
        return { ...rest, hips: [0.12 - tug * 0.2, saw * 0.05, 0, 0, -9.6, -1], chest: [0.72 - tug * 0.4, saw * 0.12, 0], head: [-0.2], legR: [0.2, 0, 0.14], shinR: [1.5], legL: [-1.5, 0, -0.16], shinL: [1.52], armR: [-0.85 + saw * 0.3 - tug * 0.2, 0.15, 0.05], handR: [-0.45 - saw * 0.35], armL: [-1.05 + tug * 0.35, -0.25, 0], handL: [-0.3 - tug * 0.9], cape: [0.2] };
    }
    const a = sin(t * TAU), b = cos(t * TAU);                                  // reap: bent low, both hands busy
    return { ...rest, hips: [0.25, 0, 0, 0, -6.5, -2], chest: [0.85, a * 0.2, 0], head: [-0.45], legR: [0.15, 0, 0.1], legL: [-0.95, 0, -0.1], shinR: [0.95], shinL: [1.0], armR: [-0.95 + a * 0.35, 0.1, 0], handR: [-0.5 - b * 0.4], armL: [-0.95 - a * 0.35, -0.1, 0], handL: [-0.5 + b * 0.4], cape: [0.2] };
}

// Hand over hand up a rock face. The body leans with the slope, so the wall is straight ahead.
// Climbing clips come from scripts/solve-climbs.mjs (inverse kinematics): hands and feet hold
// still on the rock while the body moves past them, and nothing goes into the rock.
const fromWaves = (table, t, extra) => {
    const pose = { ...extra };
    for (const [bone, channels] of Object.entries(table)) {
        const out = pose[bone] = [0, 0, 0, 0, 0, 0, 1];
        for (const [channel, c] of Object.entries(channels)) { let v = c[0]; for (let h = 1; 2 * h < c.length; h++) v += c[2 * h - 1] * cos(TAU * h * t) + c[2 * h] * sin(TAU * h * t); out[channel] = v; }
    }
    return pose;
};
// Facing the rock. Played backwards it is the climb down.
export const personClimb = t => fromWaves(CLIMB, t, { cape: [0.12] });
// Facing down a slope too steep to walk, crouched, with a hand trailing on each side.
export const personDescend = t => fromWaves(DESCEND, t, { cape: [0.3] });

export function personFall(t) {
    const a = ramp(0, 0.62, t), k = ramp(0.55, 0.75, t) * (1 - ramp(0.75, 1, t)) * 0.06;
    return { hips: [-a * PI * 0.48 + k, a * 0.3, a * 0.1, 0, -a * 17.2, -a * 9], chest: [-0.18 * sin(a * PI), 0.1 * a, 0], head: [-0.3 * sin(a * PI) + a * 0.12, 0.6 * a, 0], armR: [-0.6 * sin(a * PI) - a * 0.2, 0, 0.25 + a * 1.15], handR: [-0.7 + a * 0.3], armL: [-0.9 * sin(a * PI), 0, -0.25 - a * 0.8], handL: [-0.6 * (1 - a) - 0.2],
        legR: [-a * 0.28, 0, 0.1 + a * 0.18], shinR: [0.7 * sin(a * PI) + a * 0.5], legL: [0.05, 0, -0.1 - a * 0.14], shinL: [0.4 * sin(a * PI)], cape: [0.05] };
}

export const RIDE = { legR: [-1.15, 0, 0.62], shinR: [1.2], legL: [-1.15, 0, -0.62], shinL: [1.2] };

// ------------------------------------------------------------------ beasts

// Proportions: shoulder height, half body length, half width of stance, neck root, head root.
export const BEASTS = {
    horse: { h: 31, l: 15, w: 4.6, neck: [0, 34, 14], head: [0, 49, 23], tail: [0, 34, -18] },
    camel: { h: 38, l: 16, w: 5, neck: [0, 39, 17], head: [0, 59, 31], tail: [0, 42, -20] },
    boar: { h: 19, l: 13, w: 6, neck: [0, 24, 13], head: [0, 23, 22], tail: [0, 27, -19] },
    wolf: { h: 25, l: 15, w: 4.4, neck: [0, 29, 14], head: [0, 34, 22], tail: [0, 28, -18] },
    bear: { h: 23, l: 16, w: 7.6, neck: [0, 32, 16], head: [0, 33, 25], tail: [0, 30, -21] },
    elephant: { h: 37, l: 22, w: 12, neck: [0, 56, 25], head: [0, 56, 32], tail: [0, 54, -32] },
    // Game: js/render/wild.mjs
    deer: { h: 25, l: 11.5, w: 3.4, neck: [0, 28, 11], head: [0, 43, 18], tail: [0, 29, -14.4] },
    reindeer: { h: 22, l: 12, w: 3.9, neck: [0, 26.4, 12], head: [0, 33, 21.5], tail: [0, 27, -15] },
    moose: { h: 36, l: 15, w: 4.8, neck: [0, 41, 14], head: [0, 49, 25], tail: [0, 39, -18.6] },
    gazelle: { h: 19, l: 8.6, w: 2.3, neck: [0, 21.6, 8.4], head: [0, 33.6, 13.4], tail: [0, 22, -10.8] },
    bighorn: { h: 18.4, l: 10, w: 3.6, neck: [0, 23, 10], head: [0, 33, 16.6], tail: [0, 24, -13] },
    bison: { h: 25, l: 14.5, w: 5.8, neck: [0, 34, 14], head: [0, 29, 24], tail: [0, 34, -19.4] },
    aurochs: { h: 27, l: 15.5, w: 5.6, neck: [0, 36, 16], head: [0, 39, 27], tail: [0, 38.6, -19.6] },
    tortoise: { h: 7.4, l: 9, w: 9, neck: [0, 10.4, 12], head: [0, 12.6, 18.6], tail: [0, 6.6, -14] },
    ibex: { h: 18.4, l: 10, w: 3.6, neck: [0, 23, 10], head: [0, 33, 16.6], tail: [0, 24, -13] },
    buffalo: { h: 27, l: 15.5, w: 5.6, neck: [0, 36, 16], head: [0, 39, 27], tail: [0, 38.6, -19.6] }
};
// Smaller or larger cousins drawn from the same body (scripts/figures/wild.mjs does the same).
const cousin = (kind, k) => { const b = BEASTS[kind]; return { h: b.h * k, l: b.l * k, w: b.w * k, neck: b.neck.map(v => v * k), head: b.head.map(v => v * k), tail: b.tail.map(v => v * k) }; };
BEASTS.goat = cousin('bighorn', 0.86);
BEASTS.muskox = cousin('bison', 0.82);
BEASTS.chamois = cousin('bighorn', 0.8);
BEASTS.mouflon = cousin('bighorn', 0.94);
BEASTS.wapiti = cousin('deer', 1.22);

export function beastBones(rig, kind, parent = null, x = 0, y = 0, z = 0, s = 1, k = '') {
    const b = BEASTS[kind], at = (name, from, px, py, pz) => rig.bone(k + name, from === null ? parent : k + from, x + px * s, y + py * s, z + pz * s);
    at('body', null, 0, b.h, 0);
    at('neck', 'body', ...b.neck); at('skull', 'neck', ...b.head); at('tail', 'body', ...b.tail);
    if (kind === 'elephant') { at('trunk', 'skull', 0, 51, 46); at('trunk2', 'trunk', 0, 34, 50); at('earR', 'skull', -11, 62, 34); at('earL', 'skull', 11, 62, 34); }
    for (const [side, m] of [['R', -1], ['L', 1]]) for (const [end, n] of [['F', 1], ['B', -1]]) { at('up' + end + side, 'body', m * b.w, b.h, n * b.l); at('low' + end + side, 'up' + end + side, m * b.w, b.h * 0.48, n * b.l); }
}

// Footfalls of each gait: when every foot lands, how long it stays down and how
// far it sweeps. Slow teams trot, riders gallop, an elephant always walks.
export function gaitOf(kind, speed) {
    const { h } = BEASTS[kind];
    if (kind === 'elephant') return { sweep: h * 0.8, duty: 0.62, lift: 5, falls: { BL: 0, FL: 0.24, BR: 0.5, FR: 0.74 }, pitch: 0.012, bounce: 0.5, sink: 1.2 };
    if (kind === 'tortoise') return { sweep: 7, duty: 0.66, lift: 1.6, falls: { BL: 0, FL: 0.24, BR: 0.5, FR: 0.74 }, pitch: 0.02, bounce: 0.3, sink: 0.5 };
    if (speed < 0.2) return { sweep: h * 0.66, duty: 0.63, lift: h * 0.12, falls: { BL: 0, FL: 0.22, BR: 0.5, FR: 0.72 }, pitch: 0.014, bounce: h * 0.012, sink: h * 0.03 };
    if (speed < 0.6) return { sweep: h * 0.74, duty: 0.5, lift: h * 0.17, falls: { BL: 0, FR: 0.03, BR: 0.5, FL: 0.53 }, pitch: 0.02, bounce: h * 0.03, sink: h * 0.05 };
    const bear = kind === 'bear';
    return { sweep: h * (bear ? 0.92 : 0.96), duty: bear ? 0.34 : 0.3, lift: h * 0.26, falls: { BL: 0, BR: 0.1, FL: 0.44, FR: 0.55 }, pitch: bear ? 0.13 : 0.09, bounce: h * 0.055, sink: h * 0.06 };
}
export const beastStride = (kind, speed) => { const { sweep, duty } = gaitOf(kind, speed); return sweep / duty; };

export function beastGait(kind, t, speed = 0.5, k = '', phase = 0, s = 1) {
    t += phase; const { h, l } = BEASTS[kind], g = gaitOf(kind, speed), a = t * TAU, gallop = speed >= 0.6 && kind !== 'elephant', out = {};
    const tip = gallop ? -g.pitch * cos(a - 1.3) : g.pitch * sin(a * 2), rise = (gallop ? cos(a - 5.8) : cos(a * 2 - 1.6)) * g.bounce - g.sink;
    for (const key in g.falls) {
        const front = key[0] === 'F', [z, y] = footfall(t - g.falls[key] + 1, g.sweep, g.duty, g.lift, front ? 0.5 : 0.42), hip = h + rise - (front ? l : -l) * sin(tip);
        const [up, low] = reach(h * 0.52, h * 0.48, z, y - hip, front); out[k + 'up' + key] = [up - tip]; out[k + 'low' + key] = [low];
    }
    out[k + 'body'] = [tip, 0, gallop ? 0 : sin(a) * 0.018, 0, rise * s, 0];
    out[k + 'neck'] = [-tip * 1.1 + (gallop ? 0.16 : 0.04) + sin(a + 1) * 0.04, 0, 0]; out[k + 'skull'] = [tip * 0.5 - (gallop ? 0.1 : 0.02), 0, 0]; out[k + 'tail'] = [gallop ? -0.8 + sin(a) * 0.16 : -0.3 + sin(a * 2) * 0.06, sin(a) * 0.14, 0];
    if (kind === 'elephant') Object.assign(out, { [k + 'trunk']: [sin(a) * 0.14], [k + 'trunk2']: [-0.2 + sin(a + 1) * 0.2], [k + 'earR']: [0, 0.3 + sin(a * 2) * 0.16], [k + 'earL']: [0, -0.3 - sin(a * 2) * 0.16] });
    return out;
}

export function beastIdle(kind, t, k = '') {
    const a = t * TAU, out = { [k + 'body']: [0, 0, 0, 0, sin(a) * 0.25, 0], [k + 'neck']: [0.07 + sin(a) * 0.05, sin(a) * 0.12], [k + 'skull']: [sin(a + 0.6) * 0.06, sin(a + 1) * 0.1], [k + 'tail']: [-0.1, sin(a * 3) * 0.3] };
    if (kind === 'elephant') Object.assign(out, { [k + 'trunk']: [sin(a) * 0.1, 0, sin(a) * 0.12], [k + 'trunk2']: [-0.15 + sin(a + 1) * 0.2], [k + 'earR']: [0, 0.35 + sin(a * 3) * 0.28], [k + 'earL']: [0, -0.35 - sin(a * 3) * 0.28] });
    return out;
}

export function beastAttack(kind, t, k = '') {
    const rest = beastIdle(kind, 0), name = key => k + key, pose = o => ({ ...rest, ...Object.fromEntries(Object.entries(o).map(([key, v]) => [name(key), v])) });
    if (kind === 'elephant') return keys([[0, pose({ body: [0.1, 0, 0, 0, -2, 7], neck: [0.34], skull: [0.42], trunk: [-0.5], trunk2: [-1.1], upFR: [-0.5], upFL: [-0.25], earR: [0, 0.9], earL: [0, -0.9] })], [0.18, pose({ body: [-0.08, 0, 0, 0, 1, 6], neck: [-0.3], skull: [-0.5], trunk: [-1.2], trunk2: [-1.5], upFR: [-0.7], earR: [0, 1], earL: [0, -1] })], [0.55, pose({})], [0.86, pose({ body: [-0.16, 0, 0, 0, 2, -6], neck: [-0.2], skull: [-0.2], trunk: [-0.9], trunk2: [-1.4], upFR: [-0.9], lowFR: [1], upFL: [-0.4], earR: [0, 1], earL: [0, -1] })], [1, pose({ body: [0.03, 0, 0, 0, -1, 4], neck: [0.2], skull: [0.2], trunk: [-0.6], trunk2: [-1.1], upFR: [-0.6] })]], t);
    if (kind === 'bear') return keys([[0, pose({ body: [-0.42, 0.2, 0, 0, 4, 4], neck: [0.3], skull: [0.15], upFR: [-1.0, 0.5], lowFR: [0.1], upFL: [-0.4], lowFL: [0.9], upBR: [0.42], upBL: [0.42] })], [0.22, pose({ body: [-0.2, 0.3, 0, 0, 1, 3], upFR: [-0.2, 0.6], upFL: [-0.5], lowFL: [0.6], upBR: [0.2], upBL: [0.2] })], [0.5, pose({})], [0.85, pose({ body: [-0.62, -0.2, 0, 0, 8, -2], neck: [0.35], skull: [-0.1], upFR: [-1.9, -0.6], lowFR: [0.6], upFL: [-0.9], lowFL: [0.9], upBR: [0.62], upBL: [0.62] })], [1, pose({ body: [-0.5, 0.1, 0, 0, 5, 3], neck: [0.35], upFR: [-1.5, 0.1], lowFR: [0.2], upFL: [-0.6], lowFL: [0.9], upBR: [0.5], upBL: [0.5] })]], t);
    if (kind === 'wolf') return keys([[0, pose({ body: [0.12, 0, 0, 0, -1, 8], neck: [0.3], skull: [0.35], upFR: [-0.7], upFL: [-0.6], upBR: [0.5], upBL: [0.4], tail: [-1.2] })], [0.2, pose({ body: [0, 0.2, 0, 0, 0, 5], neck: [0.1, 0.4], skull: [0.1, 0.3] })], [0.55, pose({})], [0.85, pose({ body: [0.16, 0, 0, 0, -4, -6], neck: [-0.3], skull: [-0.2], upFR: [0.3], lowFR: [0.5], upFL: [0.3], lowFL: [0.5], upBR: [-0.6], lowBR: [0.9], upBL: [-0.6], lowBL: [0.9] })], [1, pose({ body: [0, 0, 0, 0, 1, 5], neck: [0.1], skull: [-0.2], upFR: [-0.6], upFL: [-0.6], upBR: [0.4], upBL: [0.4], tail: [-1] })]], t);
    if (kind === 'boar') return keys([[0, pose({ body: [0.06, 0, 0, 0, -0.5, 6], neck: [-0.3], skull: [-0.55], upFR: [-0.5], upFL: [-0.3], upBR: [0.4], upBL: [0.3] })], [0.22, pose({ neck: [-0.1], skull: [-0.2], body: [0, 0, 0, 0, 0, 3] })], [0.55, pose({})], [0.86, pose({ body: [0.1, 0, 0, 0, -1, -4], neck: [0.42], skull: [0.3], upFR: [-0.6], lowFR: [1.2] })], [1, pose({ body: [0.08, 0, 0, 0, -1, 3], neck: [0.2], skull: [0] })]], t);
    return keys([[0, pose({ body: [-0.1, 0, 0, 0, 1, 4], neck: [-0.1], upFR: [-0.6], lowFR: [0.7], upFL: [-0.2] })], [0.3, pose({ body: [0, 0, 0, 0, 0, 2] })], [0.6, pose({})], [0.88, pose({ body: [-0.14, 0, 0, 0, 1.6, -3], neck: [-0.2], upFR: [-0.5], lowFR: [1.0] })], [1, pose({ body: [-0.1, 0, 0, 0, 1, 2], neck: [-0.15], upFR: [-0.6], lowFR: [0.9] })]], t);
}

export function beastFall(kind, t, k = '', s = 1) {
    const a = ramp(0, 0.7, t), b = BEASTS[kind], out = { [k + 'body']: [0.16 * sin(a * PI), 0, a * 1.48, a * 8 * s, -a * (b.h - b.w * 1.15) * s, 0], [k + 'neck']: [0.3 * a, 0.2 * a], [k + 'skull']: [0.25 * a], [k + 'tail']: [-0.1] };
    for (const key of ['FR', 'FL', 'BR', 'BL']) { out[k + 'up' + key] = [(key[0] === 'F' ? -1 : 1) * 0.5 * a, 0, key[1] === 'R' ? 0.2 * a : -0.1 * a]; out[k + 'low' + key] = [0.7 * a]; }
    return out;
}
