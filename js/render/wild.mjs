import { workshop } from './workshop.mjs';
import { Rig, TAU, BEASTS, ramp, keys, reach, footfall, beastBones, beastGait, beastStride, beastAttack } from './rig.mjs';

// Game animals: skeletons and clips. The bodies are sculpted by scripts/figures/wild.mjs.
//
// Every joint has the flesh hanging on a bone of its own, so that a carcass can be
// taken apart without moving the rest: `hide` is the skinned-off coat, then `meat`
// shrinks inside the `ribs`, the legs go one by one, and the head becomes a `bare`
// skull. The clip `cut` runs through all of it: 0 is untouched, 1 is clean bones.

const { sin, cos, PI, abs, max, min } = Math;
const gone = [0, 0, 0, 0, 0, 0, 0], sized = v => [0, 0, 0, 0, 0, 0, v];
const mix = (a, b, t) => a + (b - a) * t;

// `girth`: half the width of the trunk, so that a fallen animal lies on the ground.
// `low`: how the muzzle hangs from the head, up and forwards, for grazing.
export const GAME = {
    deer: { kind: 'deer', girth: 5.2, low: [-3.4, 9], height: 52, females: true, seconds: { walk: 1.1, run: 0.62 } },
    reindeer: { kind: 'reindeer', girth: 5.8, low: [-4, 9.6], height: 50, seconds: { walk: 1.15, run: 0.66 } },
    moose: { kind: 'moose', girth: 7.6, low: [-6, 15], height: 66, females: true, seconds: { walk: 1.5, run: 0.85 } },
    gazelle: { kind: 'gazelle', girth: 3.7, low: [-2.6, 6.6], height: 42, seconds: { walk: 1, run: 0.52 } },
    bighorn: { kind: 'bighorn', girth: 5.9, low: [-3.2, 8], height: 42, seconds: { walk: 1.05, run: 0.6 } },
    bison: { kind: 'bison', girth: 9.6, low: [-9, 7], height: 50, seconds: { walk: 1.35, run: 0.72 } },
    aurochs: { kind: 'aurochs', girth: 9, low: [-7, 10], height: 52, seconds: { walk: 1.35, run: 0.76 } },
    boar: { kind: 'boar', girth: 7.6, low: [-6, 12], height: 36, attack: 'boar', seconds: { walk: 0.95, run: 0.55 } },
    snowBear: { kind: 'bear', girth: 9.8, low: [-3, 12], height: 46, attack: 'bear', scale: 1.14, seconds: { walk: 1.3, run: 0.75 } },
    tortoise: { kind: 'tortoise', girth: 9, low: [-1, 4], height: 24, scale: 1.1, seconds: { walk: 2, run: 1.5 } },
    ostrich: { bird: true, h: 34, w: 3.5, upper: 17, neck: [0, 41, 8], neck2: [0, 52, 12], head: [0, 64, 12.4], tail: [0, 42, -12], girth: 7.4, height: 70, seconds: { walk: 1.1, run: 0.5 }, sweep: [20, 34], peck: [1.9, 0.5] },
    ibex: { kind: 'ibex', girth: 5.6, low: [-3.2, 8], height: 44, females: true, seconds: { walk: 1.05, run: 0.6 } },
    goat: { kind: 'goat', girth: 5, low: [-2.8, 7], height: 38, females: true, seconds: { walk: 0.95, run: 0.55 } },
    buffalo: { kind: 'buffalo', girth: 9, low: [-7, 10], height: 52, seconds: { walk: 1.4, run: 0.78 } },
    muskox: { kind: 'muskox', girth: 8.2, low: [-7.4, 5.7], height: 42, seconds: { walk: 1.3, run: 0.72 } },
    brownBear: { kind: 'bear', girth: 9.8, low: [-3, 12], height: 46, attack: 'bear', scale: 1.1, seconds: { walk: 1.3, run: 0.75 } },
    wildHorse: { kind: 'horse', girth: 7.2, low: [-10, 9.4], height: 56, seconds: { walk: 1.15, run: 0.52 } },
    pheasant: { bird: true, h: 9.6, w: 1.6, upper: 4.6, neck: [0, 13.9, 4.5], neck2: [0, 17.1, 6.1], head: [0, 20.8, 6.4], tail: [0, 12.8, -4.8], girth: 3.2, height: 24, seconds: { walk: 0.6, run: 0.3 }, sweep: [6.4, 12], peck: [1.5, 0.7] },
    chamois: { kind: 'chamois', girth: 4.6, low: [-2.6, 6.4], height: 36, seconds: { walk: 0.95, run: 0.52 } },
    mouflon: { kind: 'mouflon', girth: 5.5, low: [-3, 7.6], height: 40, females: true, seconds: { walk: 1, run: 0.58 } },
    wapiti: { kind: 'wapiti', girth: 6.4, low: [-4.2, 11], height: 64, females: true, seconds: { walk: 1.25, run: 0.7 } },
    junglefowl: { bird: true, h: 9.6, w: 1.6, upper: 4.6, neck: [0, 13.9, 4.5], neck2: [0, 17.1, 6.1], head: [0, 20.8, 6.4], tail: [0, 12.8, -4.8], girth: 3.2, height: 24, seconds: { walk: 0.55, run: 0.28 }, sweep: [6.4, 12], peck: [1.3, 0.8] },
    capercaillie: { bird: true, h: 9.6, w: 1.6, upper: 4.6, neck: [0, 13.9, 4.5], neck2: [0, 17.1, 6.1], head: [0, 20.8, 6.4], tail: [0, 12.8, -4.8], girth: 3.8, height: 24, scale: 1.1, seconds: { walk: 0.8, run: 0.4 }, sweep: [5, 9], peck: [1.6, 0.7] },
    peafowl: { bird: true, h: 12, w: 2, upper: 5.8, neck: [0, 17.4, 5.6], neck2: [0, 21.4, 7.6], head: [0, 26, 8], tail: [0, 16, -6], girth: 4, height: 32, females: true, seconds: { walk: 0.7, run: 0.34 }, sweep: [8, 15], peck: [1.5, 0.7] }
};

function bones(rig, g) {
    if (g.bird) {
        rig.bone('body', null, 0, g.h, 0);
        rig.bone('neck', 'body', ...g.neck); rig.bone('neck2', 'neck', ...g.neck2); rig.bone('skull', 'neck2', ...g.head); rig.bone('tail', 'body', ...g.tail); rig.bone('fan', 'body', ...g.tail);
        for (const [side, m] of [['R', -1], ['L', 1]]) { rig.bone('wing' + side, 'body', m * g.girth * 0.7, g.h + g.girth * 0.9, g.neck[2] * 0.55); rig.bone('up' + side, 'body', m * g.w, g.h, 0); rig.bone('low' + side, 'up' + side, m * g.w, g.h - g.upper, 0); }
        rig.bone('nape2', 'neck2', ...g.neck2);
    } else beastBones(rig, g.kind);
    const at = g.bird ? g : BEASTS[g.kind], h = at.h;
    for (const name of ['hide', 'meat', 'ribs']) rig.bone(name, 'body', 0, h, 0);
    rig.bone('nape', 'neck', ...at.neck); rig.bone('spine', 'neck', ...at.neck);
    for (const name of ['face', 'bare', 'horns']) rig.bone(name, 'skull', ...at.head);
    rig.bone('pelt', null, 0, 0, 0); rig.bone('boneA', null, 0, 0, 0); rig.bone('boneB', null, 0, 0, 0);
}

// Bones that only show once the knife is out.
const whole = shell => ({ meat: gone, ribs: shell ? sized(1) : gone, spine: gone, bare: gone, pelt: gone, boneA: gone, boneB: gone, fan: gone });

// ------------------------------------------------------------- four-footed

// How far the neck must bend for the muzzle to reach the grass.
function bend({ neck, head, h }, [my, mz]) {
    const y = head[1] - neck[1], z = head[2] - neck[2], muzzle = t => neck[1] + y * cos(t) - z * sin(t) + my * cos(t * 0.62) - mz * sin(t * 0.62);
    let low = 0, high = 2.1;
    for (let i = 0; i < 20; i++) { const t = (low + high) / 2; if (muzzle(t) > h * 0.04 + 0.8) low = t; else high = t; }
    return low;
}

function stand(g, t) {
    const a = t * TAU, look = ramp(0.1, 0.18, t) - ramp(0.36, 0.44, t), other = ramp(0.55, 0.62, t) - ramp(0.82, 0.9, t);
    return { body: [0, 0, 0, 0, sin(a * 2) * 0.2, 0], neck: [-0.05 + sin(a * 2) * 0.02, look * 0.5 - other * 0.55, 0], skull: [0.03 + sin(a * 2 + 1) * 0.02, look * 0.35 - other * 0.3, 0], tail: [-0.1 - max(0, sin(a * 9)) * (sin(a) > 0.3 ? 0.5 : 0), sin(a * 9) * 0.35 * (sin(a * 2) > 0 ? 1 : 0), 0] };
}

function graze(g, t) {
    const a = t * TAU, b = BEASTS[g.kind], down = bend(b, g.low) * (1 - 0.8 * (ramp(0.76, 0.84, t) - ramp(0.93, 1, t))), munch = sin(a * 14) * 0.05, sway = sin(a) * 0.22, reachOut = ramp(0.3, 0.42, t) - ramp(0.62, 0.74, t);
    const out = { body: [0.03, 0, 0, 0, -0.3, 0], neck: [down, sway, 0], skull: [-down * 0.38 + munch, sway * 0.4, 0], tail: [-0.12, sin(a * 8) * 0.4 * (sin(a * 2 + 1) > 0 ? 1 : 0.1), 0] };
    out.upFR = [-0.22 * reachOut]; out.lowFR = [0.12 * reachOut]; out.upBL = [0.1 * reachOut]; out.lowBL = [-0.06 * reachOut];
    return out;
}

// Down on the knees, over on the flank, a last kick, and the head drops.
function drop(g, t) {
    const b = BEASTS[g.kind], { h, w } = b, knees = ramp(0, 0.22, t) * (1 - ramp(0.3, 0.55, t)), roll = ramp(0.16, 0.6, t) ** 1.5, thud = sin(PI * ramp(0.6, 0.78, t)) * (1 - t), limp = ramp(0.45, 0.9, t), kick = sin(t * 46) * (1 - ramp(0.55, 0.98, t)) * roll;
    if (g.kind === 'tortoise') {                                                // flipped on its back
        const over = ramp(0.1, 0.7, t), paddle = sin(t * 30) * (1 - ramp(0.6, 1, t)) * 0.4, out = { body: [0, 0, over * 2.95 - sin(PI * ramp(0.7, 0.95, t)) * 0.14, 0, sin(over * PI) * 9 + over * 7.2, 0], neck: [-0.3 * over + paddle * 0.5, 0.3 * over, 0], skull: [0.4 * over], tail: [0.2] };
        for (const key of ['FR', 'FL', 'BR', 'BL']) { out['up' + key] = [(key[0] === 'F' ? -0.5 : 0.5) * over + paddle, 0, (key[1] === 'R' ? -0.5 : 0.5) * over]; out['low' + key] = [0.5 * over]; }
        return out;
    }
    const out = { body: [0.34 * knees, 0.16 * roll, roll * 1.53 - thud * 0.12, -roll * h * 0.28, -knees * h * 0.26 - roll * (h - g.girth * 0.95) + thud * 1.6, knees * 3 + roll * 2],
        neck: [-0.3 * knees + 0.22 * limp, -0.2 * limp, 0.3 * limp + kick * 0.06], skull: [0.2 * knees + 0.16 * limp, -0.14 * limp, 0.12 * limp], tail: [0.1 * limp, 0, 0.3 * limp] };
    for (const key of ['FR', 'FL', 'BR', 'BL']) {
        const front = key[0] === 'F', top = key[1] === 'L', fold = front ? knees : knees * 0.25;
        out['up' + key] = [(front ? -0.55 : 0.3) * fold + (front ? -0.42 : 0.4) * limp * (top ? 1.2 : 0.5) + kick * (top ? 0.26 : 0.12), 0, top ? -min(0.6, w * 1.7 / h) * limp : 0.03 * limp];
        out['low' + key] = [(front ? 1.7 : -0.5) * fold + (front ? 0.75 : -0.55) * limp * (top ? 0.8 : 1.3) + kick * 0.2];
    }
    return out;
}

// Butchering: skin off, one leg after another, then the neck, then the last of the trunk.
const LEGS = [['BL', 0.22], ['FL', 0.38], ['BR', 0.52], ['FR', 0.64]];
function butchered(g, t, lie, legs, shell) {
    const off = (from, span = 0.035) => 1 - ramp(from, from + span, t), skinned = 1 - off(0.07, 0.07), cut = { ...lie };
    const scaled = (name, k) => { const p = cut[name] || []; cut[name] = [p[0] || 0, p[1] || 0, p[2] || 0, p[3] || 0, p[4] || 0, p[5] || 0, k]; };
    const { w, l = 0, h, tail } = g.bird ? g : BEASTS[g.kind];
    // Skin between two joints must not span the gap once both are gone: they meet in one point.
    const merge = (name, x, y, z) => { if (cut[name][6] <= 0.001) cut[name] = [0, 0, 0, x, y, z, 0]; };
    for (const [key, from] of legs) { scaled('up' + key, off(from)); merge('up' + key, key.endsWith('R') ? w : -w, 0, key[0] === 'F' ? -l : key[0] === 'B' ? l : 0); }
    scaled('hide', 1 - skinned); scaled('tail', off(0.1)); merge('tail', -tail[0], h - tail[1], -tail[2]); scaled('ribs', shell ? 1 : skinned); scaled('meat', skinned * (1 - 0.12 * ramp(0.15, 0.4, t)) * mix(1, 0.3, ramp(0.4, 0.97, t)) * off(0.96, 0.04));
    scaled('nape', off(0.74)); if (g.bird) { scaled('nape2', off(0.74)); scaled('fan', 0); scaled('wingL', off(0.26)); scaled('wingR', off(0.6)); }
    scaled('spine', 1 - off(0.74)); scaled('face', off(0.86)); scaled('bare', 1 - off(0.85)); scaled('pelt', skinned * off(0.56, 0.04)); scaled('boneA', 1 - off(legs[1][1])); scaled('boneB', 1 - off(legs[legs.length - 1][1]));
    return cut;
}

// --------------------------------------------------------------- two-footed

function birdStep(g, t, run) {
    const a = t * TAU, sweep = g.sweep[run ? 1 : 0], duty = run ? 0.36 : 0.6, lift = g.h * (run ? 0.34 : 0.16), rise = run ? cos(a * 2 - 1.2) * g.h * 0.03 - g.h * 0.05 : cos(a * 2) * g.h * 0.012 - g.h * 0.03;
    const nod = run ? 0 : sin(a * 2 + 0.8), out = { body: [run ? 0.12 : 0.02, 0, sin(a) * 0.03, 0, rise, 0], neck: [(run ? 0.3 : 0.05) + nod * 0.12, 0, 0], neck2: [(run ? -0.12 : -0.05) - nod * 0.1, 0, 0], skull: [run ? -0.24 : nod * 0.04, 0, 0], tail: [run ? -0.1 : sin(a * 2) * 0.03, sin(a) * 0.05, 0] };
    for (const [side, from] of [['R', 0], ['L', 0.5]]) { const [z, y] = footfall(t + from, sweep, duty, lift), [up, low] = reach(g.upper, g.h - g.upper, z, y - g.h - rise, false); out['up' + side] = [up - out.body[0]]; out['low' + side] = [low]; out['wing' + side] = run ? [0.1, 0, (side === 'R' ? -1 : 1) * (0.5 + sin(a * 2) * 0.14)] : []; }
    return out;
}
function birdStand(g, t) {
    const a = t * TAU, look = ramp(0.1, 0.13, t) - ramp(0.3, 0.33, t), other = ramp(0.45, 0.48, t) - ramp(0.7, 0.73, t);
    return { body: [0, 0, 0, 0, sin(a * 2) * 0.1, 0], neck: [sin(a * 2) * 0.03, 0, 0], neck2: [0, look * 0.4 - other * 0.5, 0], skull: [0, look * 0.6 - other * 0.7, 0], tail: [0, sin(a) * 0.05, 0] };
}
function birdPeck(g, t) {
    const a = t * TAU, up = ramp(0.7, 0.76, t) - ramp(0.93, 1, t), d = 1 - up, jab = max(0, sin(a * 9)) ** 4 * d;
    return { body: [0.24 * d, 0, 0, 0, -0.4 * d, 0], neck: [g.peck[0] * d + jab * 0.14, sin(a) * 0.2, 0], neck2: [g.peck[1] * d, 0, 0], skull: [-0.5 * d + jab * 0.3, 0, 0], tail: [0.1 * d], upR: [-0.24 * d], upL: [-0.24 * d] };
}
// The cock opens his train, shivers it and turns a little to be admired.
function display(g, t) {
    const a = t * TAU, open = ramp(0.12, 0.24, t) - ramp(0.82, 0.94, t), shiver = sin(a * 40) * 0.02 * open;
    const p = birdStand(g, 0); return { ...p, body: [0, sin(a * 2) * 0.4 * open, 0], neck: [-0.14 * open, 0, 0], tail: [0, 0, 0, 0, 0, 0, max(0.001, 1 - open * 1.2)], fan: [0.12 * open + shiver, 0, 0, 0, 0, 0, open], wingR: [0, 0, -0.35 * open], wingL: [0, 0, 0.35 * open] };
}
function birdDrop(g, t) {
    const roll = ramp(0.1, 0.55, t) ** 1.4, limp = ramp(0.4, 0.85, t), kick = sin(t * 50) * (1 - ramp(0.5, 0.95, t)) * roll, flap = sin(t * 40) * (1 - ramp(0.3, 0.8, t));
    return { body: [0.2 * sin(roll * PI), 0, roll * 1.5, -roll * g.h * 0.2, -roll * (g.h - g.girth * 0.9), 0], neck: [0.5 * limp, -0.2 * limp, 0.5 * limp], neck2: [0.3 * limp, 0, 0.35 * limp], skull: [0.3 * limp, 0, 0.2], tail: [0.05 * roll, 0, 0],
        wingR: [0, 0, -0.2 * roll], wingL: [0.2 * limp, 0, 0.3 * limp + flap * 0.8], upR: [-0.35 * limp + kick * 0.3], lowR: [0.6 * limp], upL: [0.3 * limp + kick * 0.5, 0, -0.18 * limp], lowL: [0.7 * limp] };
}

// ------------------------------------------------------------------ library

export const isGame = type => Object.hasOwn(GAME, type);

export function describeGame(type) {
    const g = GAME[type], rig = new Rig(), f = workshop.form(type.length * 23 + 3), b = rig.index, shell = type === 'tortoise', living = whole(shell);
    bones(rig, g);
    workshop.wild(f, b, type, g);
    const { walk, run } = g.seconds, s = g.scale || 1, alive = fn => t => ({ ...living, ...fn(t) }), fall = g.bird ? birdDrop : drop, legs = g.bird ? [['L', 0.4], ['R', 0.6]] : LEGS;
    const gait = speed => t => beastGait(g.kind, t, speed), gore = t => beastAttack(g.attack || 'boar', t), lie = fall(g, 1);
    const clips = {
        idle: { seconds: 6, pose: alive(t => (g.bird ? birdStand : stand)(g, t)) },
        graze: { seconds: g.bird ? 4 : 7, pose: alive(t => (g.bird ? birdPeck : graze)(g, t)) },
        walk: { seconds: walk, pose: alive(g.bird ? t => birdStep(g, t, false) : gait(0.15)) },
        run: { seconds: run, pose: alive(g.bird ? t => birdStep(g, t, true) : gait(0.9)) },
        attack: { seconds: 1, pose: alive(g.bird ? t => birdPeck(g, t) : gore) },
        die: { seconds: 1.35, loop: false, pose: alive(t => fall(g, t)) },
        cut: { seconds: 3, loop: false, pose: t => ({ ...living, ...butchered(g, t, lie, legs, shell) }) }
    };
    if (type === 'peafowl') clips.display = { seconds: 8, pose: alive(t => display(g, t)) };
    // Does have no antlers, peahens no train.
    if (g.females) for (const [name, clip] of Object.entries(clips)) if (name !== 'display') clips['f.' + name] = { ...clip, pose: t => ({ ...clip.pose(t), [g.bird ? 'tail' : 'horns']: gone }) };
    const stride = g.bird ? [g.sweep[0] / 0.6, g.sweep[1] / 0.36] : [beastStride(g.kind, 0.15), beastStride(g.kind, 0.9)];
    // Parts nobody sees until the knife is out: drawn only for a carcass (js/render/figures.mjs).
    const inner = new Set(Object.keys(living).filter(name => living[name][6] === 0 && name in b && !(name === 'fan' && clips.display)).map(name => b[name]));
    return { f, rig, clips, inner, wild: true, females: !!g.females, scale: s, height: g.height, radius: g.bird ? g.girth + 8 : BEASTS[g.kind].l + 9, stride: stride[0], runStride: stride[1], tilt: g.bird ? 0 : 0.8, dust: g.bird ? 0.35 : 0.8 };
}
