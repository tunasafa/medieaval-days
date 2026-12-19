import { Form } from './shapes.mjs';

// Trees, bushes and deposits. `make.w` carries the sway: zero at the root.

function swayBy(form, height) {
    for (let i = 0; i < form.position.length / 3; i++) {
        const y = Math.max(0, form.position[i * 3 + 1]);
        form.make[i * 4 + 3] = Math.min(255, y / height * 130);
    }
    return form.finish();
}

// Loose sprays break up the smooth outline of a foliage clump.
function sprays(f, x, y, z, r, count, flat = 0.78) {
    for (let i = 0; i < count; i++) {
        const up = 1 - 1.7 * (i + 0.5) / count, side = Math.sqrt(Math.max(0, 1 - up * up)), a = i * 2.4 + f.random(), c = Math.cos(a), s = Math.sin(a), l = r * (0.3 + f.random() * 0.22);
        const p = [x + c * side * r * 0.9, y + up * r * 0.9 * flat, z + s * side * r * 0.9], tip = [p[0] + c * side * l, p[1] + up * l * 0.7 - l * 0.25, p[2] + s * side * l], w = l * 0.62;
        const left = [p[0] - s * w, p[1] + w * 0.3, p[2] + c * w], right = [p[0] + s * w, p[1] - w * 0.3, p[2] - c * w], n = [c * side, up * 0.7 + 0.45, s * side];
        f.tri(left, right, tip, [n, n, n]);
    }
}

function broadleaf(seed, greens, { height = 120, spread = 1, bark = 0x5d4632 } = {}) {
    const f = new Form(seed);
    const trunk = height * 0.42;
    f.use(bark, 'logs');
    f.cyl(0, -6, 0, height * 0.062, trunk + 6, { r2: height * 0.036, seg: 7 });
    for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + f.random(), r = height * (0.16 + f.random() * 0.1) * spread;
        f.beam([0, trunk * 0.72, 0], [Math.cos(a) * r, trunk * 1.2, Math.sin(a) * r], height * 0.026, height * 0.012, 5);
        f.beam([0, 2, 0], [Math.cos(a) * height * 0.12, -5, Math.sin(a) * height * 0.12], height * 0.04, height * 0.01, 5);
    }
    const clumps = 10;
    for (let i = 0; i < clumps; i++) {
        const t = i / (clumps - 1), a = i * 2.4, reach = height * 0.235 * spread * Math.sin(0.5 + t * 2.3) * (0.75 + f.random() * 0.4);
        f.use(greens[i % greens.length], 'leaf', { jitter: 0.14 });
        const r = height * (0.2 - t * 0.055) * (0.85 + f.random() * 0.3) * spread, x = Math.cos(a) * reach, y = trunk * 1.12 + t * height * 0.42, z = Math.sin(a) * reach;
        f.ball(x, y, z, r, { sy: 0.78, seg: 8, rings: 5, lump: 0.13 });
        sprays(f, x, y, z, r, 20);
    }
    return swayBy(f, height);
}

function pine(seed, greens, { height = 150, snow = false, bare = 0.16 } = {}) {
    const f = new Form(seed), tiers = 7;
    f.use(0x4c3a2b, 'logs').cyl(0, -6, 0, height * 0.045, height * 0.9, { r2: height * 0.01, seg: 6 });
    for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), y = height * (bare + t * 0.72), r = height * 0.235 * (1 - t * 0.82), spikes = 9;
        const turn = f.random() * 3, deep = height * 0.2 * (1 - t * 0.45);
        for (let k = 0; k < spikes; k++) {
            const a = turn + Math.PI * 2 * k / spikes, b = a + Math.PI / spikes, c = a - Math.PI / spikes, droop = 0.86 + f.random() * 0.28;
            const tip = [Math.cos(a) * r * droop, y - deep * 0.16, Math.sin(a) * r * droop], top = [0, y + deep, 0];
            const left = [Math.cos(c) * r * 0.55, y + deep * 0.1, Math.sin(c) * r * 0.55], right = [Math.cos(b) * r * 0.55, y + deep * 0.1, Math.sin(b) * r * 0.55];
            f.use(snow && k % 3 !== 2 ? (f.random() > 0.45 ? 0xeef4f8 : 0xcfdde2) : greens[(i + k) % greens.length], snow && k % 3 !== 2 ? 'snow' : 'leaf', { jitter: 0.12 });
            f.tri(tip, left, top).tri(right, tip, top);
            f.use(greens[0], 'leaf').tri(tip, right, left);
        }
    }
    return swayBy(f, height);
}

function palm(seed) {
    const f = new Form(seed), points = [];
    const lean = 12 + f.random() * 14;
    for (let i = 0; i <= 7; i++) { const t = i / 7; points.push([lean * t * t, t * 112 - 4, 0]); }
    f.use(0x8f7350, 'logs').curve(points, 7.5, 4.2, 7);
    const [x, y, z] = points[7];
    for (let k = 0; k < 11; k++) {
        const a = k * 2.399, rise = k < 4 ? 20 : 8, long = 46 + f.random() * 12;
        f.use(k % 2 ? 0x55803a : 0x6f9444, 'leaf', { jitter: 0.12 });
        let last = null;
        for (let i = 0; i <= 5; i++) {
            const t = i / 5, r = long * t, h = y + rise * Math.sin(t * 2.2) - 30 * t * t * t, w = 8.5 * Math.sin(Math.PI * (0.12 + t * 0.86));
            const c = [x + Math.cos(a) * r, h, z + Math.sin(a) * r], sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
            const now = [[c[0] + sx, h - w * 0.35, c[2] + sz], [c[0], h + 1.5, c[2]], [c[0] - sx, h - w * 0.35, c[2] - sz]];
            if (last) { f.quad(last[0], last[1], now[1], now[0], true); f.quad(last[1], last[2], now[2], now[1], true); }
            last = now;
        }
    }
    f.use(0x7a4a24, 'plain');
    for (let k = 0; k < 4; k++) f.ball(x + Math.cos(k * 1.6) * 5, y - 5, z + Math.sin(k * 1.6) * 5, 4, { seg: 6 });
    return swayBy(f, 150);
}

function acacia(seed) {
    const f = new Form(seed);
    f.use(0x6d523a, 'logs').curve([[0, -5, 0], [3, 26, 2], [-2, 50, 0]], 7, 5, 7);
    for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + f.random() * 0.4, r = 24 + f.random() * 18, y = 76 + f.random() * 14;
        f.use(0x6d523a, 'logs').beam([-2, 48, 0], [Math.cos(a) * r, y, Math.sin(a) * r], 3.6, 1.4, 5);
        f.use([0x7c8a3e, 0x8f9648, 0x6b7a36][i % 3], 'leaf', { jitter: 0.14 }).ball(Math.cos(a) * r, y + 4, Math.sin(a) * r, 25, { sy: 0.3, seg: 8, rings: 5, lump: 0.16 });
        sprays(f, Math.cos(a) * r, y + 4, Math.sin(a) * r, 25, 16, 0.3);
    }
    return swayBy(f, 110);
}

function deadTree(seed, bark = 0x57504a) {
    const f = new Form(seed);
    f.use(bark, 'logs');
    const grow = (a, length, r, yaw, pitch, depth) => {
        const b = [a[0] + Math.cos(yaw) * Math.cos(pitch) * length, a[1] + Math.sin(pitch) * length, a[2] + Math.sin(yaw) * Math.cos(pitch) * length];
        f.beam(a, b, r, r * 0.62, depth > 2 ? 6 : 4);
        if (depth) for (let i = 0; i < 2 + (depth > 1); i++) grow(b, length * (0.62 + f.random() * 0.2), r * 0.6, yaw + (i - 0.7) * 1.7 + f.random(), pitch * 0.7 + f.random() * 0.3, depth - 1);
    };
    grow([0, -5, 0], 46, 7, 0.4, 1.5, 3);
    return swayBy(f, 160);
}

function bush(seed, greens, { berries = null, flowers = null, size = 1 } = {}) {
    const f = new Form(seed);
    for (let i = 0; i < 7; i++) {
        const a = i * 2.4, r = i ? 15 * size : 0, s = (15 - (i ? 3 : 0)) * size * (0.85 + f.random() * 0.3);
        f.use(greens[i % greens.length], 'leaf', { jitter: 0.14 }).ball(Math.cos(a) * r, s * 0.62, Math.sin(a) * r, s, { sy: 0.86, seg: 7, rings: 5, lump: 0.14 });
        sprays(f, Math.cos(a) * r, s * 0.62, Math.sin(a) * r, s, 12);
    }
    if (berries || flowers) for (let i = 0; i < 26; i++) {
        const a = i * 2.4, t = i / 26, r = (6 + 19 * t) * size, y = (24 - 17 * t * t) * size;
        f.use(berries || flowers, 'plain', { jitter: 0.2 }).ball(Math.cos(a) * r, y + 2, Math.sin(a) * r, (berries ? 2.3 : 2) * size, { seg: 5, rings: 3 });
    }
    return swayBy(f, 120);
}

function boulders(seed, stone, { vein = null, crystal = null, size = 1, cut = false } = {}) {
    const f = new Form(seed);
    for (let i = 0; i < 8; i++) {
        const a = i * 2.2 + f.random() * 0.5, r = i ? (19 + f.random() * 17) * size : 0, s = (i ? 14 + f.random() * 9 : 27) * size;
        f.use(stone, 'rock', { jitter: 0.12 }).ball(Math.cos(a) * r, s * 0.42, Math.sin(a) * r * 0.9, s, { sy: 0.92, sz: 0.85, seg: 7, rings: 5, lump: 0.17, flat: true });
        if (vein) for (let k = 0; k < 3; k++) {
            const b = a + k * 2.1, e = 0.5 + f.random() * 0.7;
            f.use(vein, 'metal', { glow: 0.05, jitter: 0.12 }).ball(Math.cos(a) * r + Math.cos(b) * Math.cos(e) * s * 0.98, s * 0.42 + Math.sin(e) * s * 0.86,
                Math.sin(a) * r * 0.9 + Math.sin(b) * Math.cos(e) * s * 0.84, s * 0.2, { seg: 5, rings: 4, lump: 0.3, flat: true });
        }
        if (crystal && i % 2 === 0) for (let k = 0; k < 3; k++) {
            const b = a + k * 2;
            f.use(crystal, 'metal', { glow: 0.07, jitter: 0.1 }).at(Math.cos(a) * r, s * 0.8, Math.sin(a) * r, () => f.cyl(0, 0, 0, 4.4 * size, 17 * size, { r2: 1, seg: 5, smooth: false }),
                { ry: b, rx: 0.35 + f.random() * 0.4 });
        }
    }
    if (cut) for (let i = 0; i < 6; i++) f.use(stone, 'ashlar').at(-34 + i % 3 * 15, i > 2 ? 10 : 0, 34, () => f.box(0, 0, 0, 13, 10, 11), { ry: f.random() * 0.3 });
    return f.finish();
}

function grain(seed) {
    const f = new Form(seed);
    for (let i = 0; i < 150; i++) {
        const x = (i % 15 - 7) * 7.4 + (f.random() - 0.5) * 4, z = (Math.floor(i / 15) - 4.5) * 8.6 + (f.random() - 0.5) * 3, h = 24 + f.random() * 9, a = f.random() * 3;
        const dx = Math.cos(a) * 2.2, dz = Math.sin(a) * 2.2;
        f.use(0xb7963f, 'thatch', { jitter: 0.14 }).quad([x - dx, 0, z - dz], [x + dx, 0, z + dz], [x + dx * 0.6, h, z + dz * 0.6], [x - dx * 0.6, h, z - dz * 0.6], true);
        f.use(0xe0bd5c, 'thatch', { jitter: 0.14 }).cone(x, h - 2, z, 2.6, 10, { seg: 4 });
    }
    return swayBy(f, 62);
}

function mushrooms(seed) {
    const f = new Form(seed);
    for (let i = 0; i < 17; i++) {
        const a = i * 2.4, r = 6 + i * 2.5, h = 8 + f.random() * 12, w = 5 + f.random() * 7, x = Math.cos(a) * r, z = Math.sin(a) * r;
        f.use(0xe6dcc4, 'plain').cyl(x, 0, z, w * 0.3, h, { seg: 6 });
        f.use([0xa8412e, 0xc27a3c, 0x8d5a3a][i % 3], 'plain').ball(x, h - 1, z, w, { sy: 0.7, seg: 8, rings: 4, half: true });
    }
    return f.finish();
}

function melons(seed) {
    const f = new Form(seed);
    for (let i = 0; i < 12; i++) {
        const a = i * 2.4, r = 4 + i * 3.3, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 6 + f.random() * 4;
        f.use([0xd9822b, 0xc9752a, 0x7d8f36][i % 3], 'plain', { jitter: 0.12 }).ball(x, s * 0.6, z, s, { sy: 0.78, seg: 9, rings: 5 });
        f.use(0x55762f, 'leaf').ball(x + 8, 4, z + 4, 8, { sy: 0.45, seg: 6, rings: 4, lump: 0.2 });
    }
    return f.finish();
}

const GREEN = { temperate: [0x5c7c35, 0x6b8a3c, 0x4d6d2f], coast: [0x4f8236, 0x639a3e, 0x3f6f2d], alpine: [0x31503c, 0x3c5d45, 0x274535],
    canyon: [0x74853e, 0x87904a, 0x657636], desert: [0x7c8d42, 0x93994e, 0x6b7c38], moor: [0x3f5233, 0x4d5d38, 0x34462d] };
const AUTUMN = [0xb36a2c, 0xc8882f, 0x97532a];

// Which plant stands for each resource sprite in each climate.
const PLANTS = {
    temperate: { wood1: 'oak', wood2: 'pine', wood3: 'autumn', wood4: 'oak2', tree1: 'oak2', tree2: 'pine', tree3: 'oak' },
    coast: { wood1: 'palm', wood2: 'oak', wood3: 'palm2', wood4: 'oak2', tree1: 'palm', tree2: 'palm2', tree3: 'oak2' },
    alpine: { wood1: 'snowpine', wood2: 'pine', wood3: 'snowpine2', wood4: 'pine', tree1: 'snowpine', tree2: 'snowpine2', tree3: 'pine' },
    canyon: { wood1: 'acacia', wood2: 'pine', wood3: 'acacia2', wood4: 'acacia', tree1: 'acacia2', tree2: 'dead', tree3: 'acacia' },
    desert: { wood1: 'palm', wood2: 'palm2', wood3: 'acacia', wood4: 'palm', tree1: 'acacia2', tree2: 'dead', tree3: 'palm2' },
    moor: { wood1: 'pine', wood2: 'oak', wood3: 'dead', wood4: 'oak2', tree1: 'dead', tree2: 'pine', tree3: 'oak2' }
};

const STONE = { temperate: 0x9b978c, coast: 0xa59d8b, alpine: 0x8b929b, canyon: 0xa8623f, desert: 0xb78c60, moor: 0x84888a };

export function plantFor(sprite, climate) {
    if (PLANTS[climate][sprite]) return PLANTS[climate][sprite];
    return sprite.startsWith('bush') ? 'bush' + (Number(sprite.slice(4)) % 2) : sprite;
}

// [geometry factory, nominal height in world units]
export function natureModel(name, climate) {
    const green = GREEN[climate], stone = STONE[climate];
    const make = {
        oak: () => broadleaf(7, green), oak2: () => broadleaf(23, [green[1], green[0], green[1]], { spread: 1.12 }),
        autumn: () => broadleaf(41, AUTUMN), pine: () => pine(5, climate === 'temperate' ? [0x3e6139, 0x4a6d40, 0x345331] : climate === 'canyon' ? [0x55693c, 0x627544, 0x485b33] : green),
        snowpine: () => pine(9, green, { snow: true }), snowpine2: () => pine(17, green, { snow: true, height: 128 }),
        palm: () => palm(3), palm2: () => palm(19), acacia: () => acacia(5), acacia2: () => acacia(29), dead: () => deadTree(11),
        bush0: () => bush(5, green), bush1: () => bush(9, [green[1], green[2]], { flowers: climate === 'moor' ? 0x9a6bb0 : climate === 'desert' ? 0xd8a13e : 0xe9d9a0 }),
        food1: () => bush(13, green, { berries: 0xb3263a, size: 1.25 }), food2: () => melons(7), food3: () => broadleaf(61, green, { height: 92, spread: 1.15 }),
        food4: () => grain(5), food5: () => mushrooms(7),
        stone1: () => boulders(5, stone, { size: 1.2 }), stone2: () => boulders(9, stone, { size: 1.3, cut: true }),
        gold1: () => boulders(13, 0x77705f, { vein: 0xf2b92e, size: 1.1 }), gold2: () => boulders(21, 0x6d675a, { crystal: 0xf4c23a, vein: 0xe0a526, size: 1.25 })
    }[name];
    return make ? make() : boulders(3, stone);
}

export const plantHeight = { oak: 124, oak2: 124, autumn: 124, pine: 150, snowpine: 150, snowpine2: 130, palm: 138, palm2: 138, acacia: 100, acacia2: 100,
    dead: 130, food3: 98, bush0: 30, bush1: 30 };

// Ground cover, scattered by the renderer only.
export function coverModel(name, climate) {
    const f = new Form(name.length * 7 + 3), blades = (n, h, w, colours, lean = 0.4) => {
        for (let i = 0; i < n; i++) {
            const a = i * 2.4, r = 1.5 + i * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r, tall = h * (0.7 + f.random() * 0.5), b = a + 1.57;
            const dx = Math.cos(b) * w, dz = Math.sin(b) * w, ox = Math.cos(a) * tall * lean, oz = Math.sin(a) * tall * lean;
            f.use(colours[i % colours.length], 'plain', { jitter: 0.15 }).quad([x - dx, 0, z - dz], [x + dx, 0, z + dz], [x + dx * 0.6 + ox * 0.4, tall * 0.62, z + dz * 0.6 + oz * 0.4],
                [x - dx * 0.6 + ox * 0.4, tall * 0.62, z - dz * 0.6 + oz * 0.4], true);
            f.tri([x - dx * 0.6 + ox * 0.4, tall * 0.62, z - dz * 0.6 + oz * 0.4], [x + dx * 0.6 + ox * 0.4, tall * 0.62, z + dz * 0.6 + oz * 0.4], [x + ox, tall, z + oz]);
        }
    };
    const tones = { temperate: [0x6f8a3c, 0x83994a, 0x5d7a34], coast: [0x639b3d, 0x7cae4b, 0x4f8534], alpine: [0x8a9470, 0x9aa283, 0x75805f],
        canyon: [0xb39a55, 0x9c8a49, 0xc3ab68], desert: [0xb7a35a, 0xa09248, 0xc9b572], moor: [0x5f6a3a, 0x7b6f47, 0x515c34] }[climate];
    if (name === 'tuft') blades(9, 15, 1.5, tones);
    if (name === 'reed') blades(11, 34, 1.2, [tones[0], 0x8d8a4a, tones[2]], 0.16);
    if (name === 'flower') {
        blades(6, 11, 1.1, tones);
        const petals = { temperate: [0xf0e6c8, 0xd9b23c, 0x8f7fc0], coast: [0xe86a7a, 0xf4e3b0, 0xf0a23c], alpine: [0xdfe6f4, 0x8d9ad6], canyon: [0xd85f3c, 0xe6b24a], desert: [0xe6b24a, 0xd87c4a], moor: [0x9b6ab4, 0xb684c6] }[climate];
        for (let i = 0; i < 5; i++) f.use(petals[i % petals.length], 'plain').ball(Math.cos(i * 2.4) * 6, 11 + i % 3 * 2, Math.sin(i * 2.4) * 6, 1.9, { seg: 5, rings: 3, sy: 0.6 });
    }
    if (name === 'pebble') for (let i = 0; i < 4; i++) f.use(STONE[climate], 'rock', { jitter: 0.15 }).ball(Math.cos(i * 2.4) * i * 4, 1, Math.sin(i * 2.4) * i * 4, 3.4 + f.random() * 3.4, { sy: 0.6, seg: 6, rings: 4, lump: 0.16, flat: true });
    if (name === 'rock') for (let i = 0; i < 3; i++) f.use(STONE[climate], 'rock', { jitter: 0.12 }).ball(Math.cos(i * 2.2) * i * 13, 6, Math.sin(i * 2.2) * i * 13, 19 - i * 5, { sy: 0.8, seg: 7, rings: 5, lump: 0.18, flat: true });
    if (name === 'cactus') {
        f.use(0x5f7d45, 'cloth').cyl(0, -2, 0, 6, 42, { r2: 5, seg: 8 }).ball(0, 40, 0, 5, { seg: 8 });
        for (const s of [1, -1]) f.curve([[0, 17 + s * 3, 0], [s * 13, 19 + s * 3, 0], [s * 14, 34 + s * 3, 0]], 4, 3.4, 7).ball(s * 14, 34 + s * 3, 0, 3.5, { seg: 7 });
    }
    return swayBy(f, name === 'reed' ? 40 : 34);
}
