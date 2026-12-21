// Works out the climbing clips of people with inverse kinematics and writes js/render/climbs.mjs.
//   node scripts/solve-climbs.mjs
// Each clip is a loop in which hands and feet hold still against the rock while the body moves
// past them. Every frame is solved for the joint angles that put fingers and toes on their holds,
// keep knees, elbows, chest and head clear of the rock, stay inside what joints can do and change
// little from the frame before. Each joint is then fitted with a short Fourier series, so the
// clip loops without a seam.
//   climb    facing the rock, which runs along the body (the plane z = FACE). Played backwards it
//            is the climb down: the holds stay where they are on the rock.
//   descend  facing down a slope of DESCEND_SLOPE degrees, crouched, feet flat on the rock and a
//            hand trailing behind on each side.
import * as THREE from '../vendor/three/three.module.min.js';
import { writeFileSync } from 'node:fs';
import { Rig, personBones } from '../js/render/rig.mjs';

const { PI, sin, cos, max, hypot, atan2 } = Math;
const FACE = 9.5, CLIMB_STEP = 24, DESCEND_SLOPE = 40, DESCEND_STEP = 18, FRAMES = 48, HARMONICS = 6;
const rig = new Rig(); personBones(rig);

// Points on the body, in the figure's frame (feet at the origin, +y up, +z forward).
const local = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
function probes(pose) {
    const world = rig.bones.map(() => new THREE.Matrix4());
    rig.bones.forEach((bone, i) => {
        const [rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0] = pose[bone.name] || [], parent = rig.bones[bone.parent];
        p.set(bone.x - (parent?.x || 0) + x, bone.y - (parent?.y || 0) + y, bone.z - (parent?.z || 0) + z);
        local.compose(p, q.setFromEuler(e.set(rx, ry, rz * (/(arm|leg)[RL]$/.test(bone.name) ? -1 : 1), 'YXZ')), s.setScalar(1));       // as Rig.bake does
        world[i].copy(local); if (parent) world[i].premultiply(world[bone.parent]);
    });
    const at = (name, x, y, z) => { const i = rig.index[name], b = rig.bones[i]; return new THREE.Vector3(x - b.x, y - b.y, z - b.z).applyMatrix4(world[i]); };
    const out = { chest: at('chest', 0, 32, 4.5), belly: at('hips', 0, 24, 4), head: at('head', 0, 40, 4.5), seat: at('hips', 0, 20, -4) };
    for (const [side, m] of [['R', -1], ['L', 1]]) Object.assign(out, {
        ['elbow' + side]: at('hand' + side, m * 7.4, 25.5, 0), ['wrist' + side]: at('grip' + side, m * 7.6, 18.5, 0), ['finger' + side]: at('grip' + side, m * 7.6, 15, 0),
        ['knee' + side]: at('shin' + side, m * 3.4, 11.5, 1.5), ['heel' + side]: at('shin' + side, m * 3.4, 0.5, -1.5), ['toe' + side]: at('shin' + side, m * 3.4, 0.5, 4.5)
    });
    return out;
}
// How far each point must keep from the rock: about the thickness of the body there.
const CLEAR = { finger: 0.8, wrist: 1.4, elbow: 2.2, knee: 2.4, toe: 0.4, heel: 0.4, chest: 3, belly: 3, head: 3.5, seat: 3 };
const clearance = name => CLEAR[name.replace(/[RL]$/, '')];

// The joints that move, with their reach: [bone, channel, low, high, rest]. Channels 0-2 turn, 3-5 move.
const joints = () => [
    ['hips', 0, -0.4, 0.9, 0.05], ['hips', 1, -0.35, 0.35, 0], ['hips', 2, -0.3, 0.3, 0], ['hips', 4, -10, 3, -1], ['hips', 5, -5, 6, 0],
    ['chest', 0, -0.35, 0.6, 0.1], ['chest', 1, -0.4, 0.4, 0], ['chest', 2, -0.3, 0.3, 0],
    ['head', 0, -0.9, 0.4, -0.3], ['head', 1, -0.5, 0.5, 0],
    ['armR', 0, -3.2, 0.9, -1.5], ['armR', 1, -0.6, 0.6, 0], ['armR', 2, -0.25, 2.2, 0.2], ['handR', 0, -2.5, 0, -0.8],
    ['armL', 0, -3.2, 0.9, -1.5], ['armL', 1, -0.6, 0.6, 0], ['armL', 2, -2.2, 0.25, -0.2], ['handL', 0, -2.5, 0, -0.8],
    ['legR', 0, -2.1, 0.7, -0.5], ['legR', 1, -0.6, 0.6, 0], ['legR', 2, -0.15, 1.0, 0.25], ['shinR', 0, 0, 2.5, 0.6],
    ['legL', 0, -2.1, 0.7, -0.5], ['legL', 1, -0.6, 0.6, 0], ['legL', 2, -1.0, 0.15, -0.25], ['shinL', 0, 0, 2.5, 0.6]
];

// A limb that holds its place on the rock from t0 for share of the loop, then is lifted over to the next hold.
// place(along, off) gives a point at a distance along the way and off the rock.
const hold = (place, t0, first, share, step, x, lift) => t => {
    const u = ((t - t0) % 1 + 1) % 1, last = first - share * step;
    if (u < share) return { on: true, at: place(first - u * step, x, 0) };
    const k = (u - share) / (1 - share), eased = k * k * (3 - 2 * k);
    return { on: false, at: place(last + (first - last) * eased, x, lift * sin(PI * k)) };
};

const TASKS = {
    climb: () => {
        const place = (y, x, off) => ({ x, y, z: FACE - 0.6 - off });
        return {
            surface: pt => FACE - pt.z,
            holds: { fingerR: hold(place, 0, 45, 0.6, CLIMB_STEP, -8.5, 3.2), fingerL: hold(place, 0.5, 45, 0.6, CLIMB_STEP, 8.5, 3.2), toeR: hold(place, 0.25, 12.5, 0.6, CLIMB_STEP, -6, 3.2), toeL: hold(place, 0.75, 12.5, 0.6, CLIMB_STEP, 6, 3.2) },
            // Hips in to the rock, so that the feet carry the weight.
            extra: (pts, add) => add('hips in', 0.15 * (FACE - pts.belly.z - 4.5) ** 2)
        };
    },
    descend: list => {
        const S = DESCEND_SLOPE * PI / 180, place = (along, x, off) => ({ x, y: -along * sin(S) + (0.6 + off) * cos(S), z: along * cos(S) + (0.6 + off) * sin(S) });
        list.find(j => j[0] === 'head' && j[1] === 0)[4] = 0.3;           // looking where the feet go
        const surface = pt => pt.y * cos(S) + pt.z * sin(S);
        return {
            surface,
            holds: { toeR: hold(place, 0, 6.5, 0.62, DESCEND_STEP, -4.6, 4.5), toeL: hold(place, 0.5, 6.5, 0.62, DESCEND_STEP, 4.6, 4.5), fingerR: hold(place, 0.5, -5, 0.62, DESCEND_STEP, -11, 4.5), fingerL: hold(place, 0, -5, 0.62, DESCEND_STEP, 11, 4.5) },
            extra: (pts, add, v, t, holds) => {
                // A planted foot stands on its sole.
                for (const side of ['R', 'L']) if (holds['toe' + side](t).on) add('flat foot', 20 * (surface(pts['heel' + side]) - 0.4) ** 2);
                // Three points of support: the weight lies between the feet and the trailing hands.
                const feet = (pts.toeR.z + pts.toeL.z + pts.heelR.z + pts.heelL.z) / 4, hands = (pts.fingerR.z + pts.fingerL.z) / 2, middle = (pts.chest.z + pts.belly.z) / 2;
                add('balance', (middle - (feet * 0.65 + hands * 0.35)) ** 2);
                // The back stays nearly upright, leaning a little down the slope.
                add('upright', 30 * (atan2(pts.chest.z - pts.seat.z, pts.chest.y - pts.seat.y) - 0.3) ** 2);
                add('look', 6 * (v[8] - 0.3) ** 2);
            }
        };
    }
};

function solveClip(name) {
    const list = joints(), task = TASKS[name](list), rest = list.map(j => j[4]);
    const pose = v => { const out = {}; list.forEach(([bone, channel], i) => { (out[bone] ||= [0, 0, 0, 0, 0, 0])[channel] = v[i]; }); return out; };
    const cost = (v, t, prev) => {
        let c = 0; const add = (_, x) => { c += x; }, pts = probes(pose(v));
        list.forEach(([, , low, high, still], i) => { const x = v[i]; if (x < low) c += 400 * (low - x) ** 2; if (x > high) c += 400 * (x - high) ** 2; c += 0.04 * (x - still) ** 2; if (prev) c += 2.5 * (x - prev[i]) ** 2; });
        for (const [k, pt] of Object.entries(pts)) { const gap = task.surface(pt), need = clearance(k); if (gap < need) c += 60 * (need - gap) ** 2; }
        for (const [k, plan] of Object.entries(task.holds)) { const { on, at } = plan(t), pt = pts[k]; c += (on ? 30 : 6) * ((pt.x - at.x) ** 2 + (pt.y - at.y) ** 2 + (pt.z - at.z) ** 2); }
        task.extra(pts, add, v, t, task.holds);
        // Knees and elbows go out to the side, never across the body.
        for (const [k, side] of [['kneeR', -1], ['kneeL', 1], ['elbowR', -1], ['elbowL', 1]]) { const x = pts[k].x * side; if (x < 5) c += 4 * (5 - x) ** 2; }
        return c;
    };
    // Pattern search, from a few starting poses.
    const search = (t, start, prev) => {
        let v = start.slice(), best = cost(v, t, prev), step = 0.25;
        while (step > 0.002) {
            let moved = false;
            for (let i = 0; i < v.length && !moved; i++) for (const d of [1, -1]) {
                const w = v.slice(); w[i] += d * (list[i][1] >= 3 ? step * 8 : step); const c = cost(w, t, prev);
                if (c < best) { best = c; v = w; moved = true; break; }
            }
            if (!moved) step *= 0.5;
        }
        return { v, best };
    };
    const frames = []; let prev = null;
    // Several rounds of the loop, so that the first frame knows the last.
    for (let round = 0; round < 4; round++) for (let i = 0; i < FRAMES; i++) {
        let found = null;
        for (const start of round ? [frames[i], prev, rest] : [prev || rest, rest]) { const r = search(i / FRAMES, start, prev); if (!found || r.best < found.best) found = r; }
        prev = frames[i] = found.v;
    }
    const waves = list.map((_, j) => {
        const c = [frames.reduce((sum, f) => sum + f[j], 0) / FRAMES];
        for (let h = 1; h <= HARMONICS; h++) { let a = 0, b = 0; frames.forEach((f, i) => { a += f[j] * cos(2 * PI * h * i / FRAMES); b += f[j] * sin(2 * PI * h * i / FRAMES); }); c.push(2 * a / FRAMES, 2 * b / FRAMES); }
        return c.map(x => +x.toFixed(3));
    });
    // How well the fitted clip keeps to its holds.
    const wave = (c, t) => { let sum = c[0]; for (let h = 1; h <= HARMONICS; h++) sum += c[2 * h - 1] * cos(2 * PI * h * t) + c[2 * h] * sin(2 * PI * h * t); return sum; };
    let slip = 0, deepest = Infinity;
    for (let i = 0; i < 96; i++) {
        const t = i / 96, pts = probes(pose(waves.map(c => wave(c, t))));
        for (const [k, plan] of Object.entries(task.holds)) { const { on, at } = plan(t); if (on) slip = max(slip, hypot(pts[k].x - at.x, pts[k].y - at.y, pts[k].z - at.z)); }
        for (const pt of Object.values(pts)) deepest = Math.min(deepest, task.surface(pt));
    }
    console.log(`${name}: holds slip at most ${slip.toFixed(2)}, nearest point ${deepest.toFixed(2)} from the rock`);
    const table = {}; list.forEach(([bone, channel], i) => { (table[bone] ||= {})[channel] = waves[i]; });
    return table;
}

const climb = solveClip('climb'), descend = solveClip('descend');
writeFileSync(new URL('../js/render/climbs.mjs', import.meta.url), `// Made by scripts/solve-climbs.mjs: do not edit by hand.
// Joint angles of the climbing clips as Fourier series over one loop: { bone: { channel: [mean, cos 1, sin 1, cos 2, sin 2, ...] } }.
export const FACE = ${FACE};                  // the rock lies this far in front of a climber's feet
export const CLIMB_STEP = ${CLIMB_STEP};             // how far one loop of the climb goes up the rock
export const DESCEND_SLOPE = ${DESCEND_SLOPE};          // the slope the climb down facing out was worked out on, in degrees
export const DESCEND_STEP = ${DESCEND_STEP};           // how far one loop of it goes down the slope
export const CLIMB = ${JSON.stringify(climb)};
export const DESCEND = ${JSON.stringify(descend)};
`);
