// Turns public-domain material scans into the battlefield's surface textures.
//
//   npm install --no-save sharp
//   node scripts/bake-surfaces.mjs <folder with ph/ and acg/ downloads> [natural|painted] [output folder]
//
// Sources: polyhaven.com (ph) and ambientcg.com (acg), both CC0. See docs/field-art.md.
// Every surface becomes two small pictures: <name>.webp holds the colour, levelled so
// that its average is neutral and the models can tint it, <name>-h.webp the height.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(process.env.SHARP_FROM || import.meta.url);
const sharp = require('sharp');
const [, , from, style = 'natural', to = 'assets/surfaces'] = process.argv;
const painted = style === 'painted';

// name: [source, { chroma: how much of the scan's own colour stays, even: how far broad light patches are levelled }]
const GROUND = {
    grass: ['acg/Grass004', { chroma: 0.55 }], lush: ['acg/Grass001', { chroma: 0.6 }], meadow: ['acg/Ground037', { chroma: 0.9 }], heath: ['acg/Ground068', { chroma: 0.8 }],
    dirt: ['acg/Ground103', { chroma: 0.8 }], path: ['acg/Ground085', { chroma: 0.75 }], sand: ['acg/Ground097', { chroma: 0.7, even: 0.4 }], beach: ['acg/Ground080', { chroma: 0.7, even: 0.4 }],
    snow: ['acg/Snow014', { chroma: 0.5, even: 0.4 }], thaw: ['acg/Snow015', { chroma: 0.9, even: 0.3 }], gravel: ['ph/ganges_river_pebbles', { chroma: 0.75 }], litter: ['ph/forest_leaves_04', { chroma: 0.8 }],
    rock: ['ph/rock_face_03', { chroma: 0.8 }], cliff: ['ph/cliff_side', { chroma: 0.7 }]
};
const MODELS = {
    masonry: ['ph/japanese_stone_wall', { chroma: 1 }], rubble: ['ph/castle_wall_slates', { chroma: 1 }], ashlar: ['ph/medieval_blocks_03', { chroma: 0.9, joints: 0.7 }], sandstone: ['ph/seaworn_sandstone_brick', { chroma: 0.9, even: 0.8 }],
    brick: ['ph/medieval_red_brick', { chroma: 0.45 }], plaster: ['ph/worn_mossy_plasterwall', { chroma: 0.8, even: 0.4 }], adobe: ['ph/clay_plaster', { chroma: 0.8 }], planks: ['ph/weathered_planks', { chroma: 0.9 }],
    boards: ['ph/weathered_brown_planks', { chroma: 0.4 }], logs: ['ph/bark_brown_02', { chroma: 0.35, even: 0.9 }], bark: ['ph/pine_bark', { chroma: 0.4 }], tile: ['ph/clay_roof_tiles_02', { chroma: 0.3 }],
    slate: ['ph/grey_roof_tiles_02', { chroma: 0.6 }], shingle: ['ph/roof_slates_02', { chroma: 0.9 }], thatch: ['ph/thatch_roof_angled', { chroma: 0.6 }], cobble: ['ph/cobblestone_floor_08', { chroma: 1 }],
    flagstone: ['ph/monastery_stone_floor', { chroma: 0.9 }], cloth: ['ph/rough_linen', { chroma: 0.4 }], leather: ['ph/brown_leather', { chroma: 0.6 }],
    rock: ['ph/rock_face_03', { chroma: 0.8 }], turf: ['acg/Grass001', { chroma: 0.6 }], dirt: ['acg/Ground103', { chroma: 0.8 }], gravel: ['ph/ganges_river_pebbles', { chroma: 0.7 }],
    iron: ['ph/rusty_metal_02', { chroma: 0.35, even: 0.5 }]
};

const linear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const encode = v => { v = Math.min(1, Math.max(0, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
const find = (dir, names) => fs.readdirSync(dir).find(file => names.some(name => file === name || file.endsWith(name)));
const read = async (file, size, channels) => sharp(file).resize(size, size, { kernel: 'lanczos3' }).toColourspace(channels === 1 ? 'b-w' : 'srgb').removeAlpha().raw().toBuffer();

// Box blur that wraps round the edges, three passes for a smooth falloff.
function blur(source, size, reach) {
    let a = Float32Array.from(source), b = new Float32Array(size * size);
    for (let pass = 0; pass < 6; pass++) {
        const across = pass % 2 === 0, span = reach * 2 + 1;
        for (let j = 0; j < size; j++) {
            const at = i => across ? j * size + (i + size * 4) % size : ((i + size * 4) % size) * size + j;
            let sum = 0;
            for (let i = -reach; i <= reach; i++) sum += a[at(i)];
            for (let i = 0; i < size; i++) { b[at(i)] = sum / span; sum += a[at(i + reach + 1)] - a[at(i - reach)]; }
        }
        [a, b] = [b, a];
    }
    return a;
}

// Kuwahara filter: flat strokes with firm edges, like gouache over a photograph.
function brush(rgb, size, reach) {
    const out = new Uint8ClampedArray(rgb.length), span = reach + 1, pad = reach + 1, wide = size + pad * 2, at = (x, y) => ((y + size) % size * size + (x + size) % size) * 3;
    const tables = [0, 1, 2, 3].map(() => new Float64Array((wide + 1) * (wide + 1)));
    for (let y = 0; y < wide; y++) {
        const row = [0, 0, 0, 0];
        for (let x = 0; x < wide; x++) {
            const o = at(x - pad, y - pad), r = rgb[o], g = rgb[o + 1], b = rgb[o + 2], l = r * 0.3 + g * 0.6 + b * 0.1;
            [r, g, b, l * l].forEach((v, c) => { row[c] += v; tables[c][(y + 1) * (wide + 1) + x + 1] = tables[c][y * (wide + 1) + x + 1] + row[c]; });
        }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let total = 0, red = 0, green = 0, blue = 0;
        for (const [sx, sy] of [[-reach, -reach], [0, -reach], [-reach, 0], [0, 0]]) {
            const x0 = x + pad + sx, y0 = y + pad + sy, n = span * span, sum = t => t[(y0 + span) * (wide + 1) + x0 + span] - t[y0 * (wide + 1) + x0 + span] - t[(y0 + span) * (wide + 1) + x0] + t[y0 * (wide + 1) + x0];
            const r = sum(tables[0]) / n, g = sum(tables[1]) / n, b = sum(tables[2]) / n, l = r * 0.3 + g * 0.6 + b * 0.1, weight = 1 / (1 + Math.max(0, sum(tables[3]) / n - l * l)) ** 4;
            total += weight; red += r * weight; green += g * weight; blue += b * weight;
        }
        const o = (y * size + x) * 3;
        out[o] = red / total; out[o + 1] = green / total; out[o + 2] = blue / total;
    }
    return out;
}

async function surface(set, name, [source, { chroma = 0.8, even = 0.65, joints = 0 }], size) {
    const dir = path.join(from, source), pick = (...names) => path.join(dir, find(dir, names)), pixels = size * size;
    let rgb = await read(pick('tone.jpg', '_Color.jpg'), size, 3);
    const high = await read(pick('height.jpg', '_Displacement.jpg'), size, 1), shadeFile = find(dir, ['arm.jpg', '_AmbientOcclusion.jpg']);
    const shade = shadeFile ? await sharp(path.join(dir, shadeFile)).resize(size, size).extractChannel(0).raw().toBuffer() : null;
    if (painted) rgb = brush(rgb, size, Math.round(size / 150));

    const light = new Float32Array(pixels), channels = [0, 1, 2].map(() => new Float32Array(pixels)), mean = [0, 0, 0];
    for (let k = 0; k < pixels; k++) { for (let c = 0; c < 3; c++) { channels[c][k] = linear(rgb[k * 3 + c]); mean[c] += channels[c][k] / pixels; } light[k] = channels[0][k] * 0.25 + channels[1][k] * 0.65 + channels[2][k] * 0.1; }
    const middle = mean[0] * 0.25 + mean[1] * 0.65 + mean[2] * 0.1, broad = blur(light, size, size >> 3), fine = blur(light, size, Math.max(2, size >> 8));

    // Stretch the height to its full range and add the grain the scan's height lacks.
    const sorted = Float32Array.from(high).sort(), low = sorted[pixels * 0.01 | 0], top = Math.max(low + 4, sorted[pixels * 0.99 | 0]), height = new Float32Array(pixels);
    for (let k = 0; k < pixels; k++) height[k] = Math.min(1, Math.max(0, (high[k] - low) / (top - low) * 0.86 + 0.07 + (light[k] - fine[k]) / middle * (painted ? 0.04 : 0.1)));
    // Some scans come without real depth. Dark joints stand in for it.
    if (joints) { const near = blur(light, size, size >> 5); for (let k = 0; k < pixels; k++) height[k] = Math.min(1, Math.max(0, 0.78 + Math.min(0.12, fine[k] / near[k] - 1) * 1.1 * joints - (shade ? (1 - shade[k] / 255) * 1.2 : 0))); }
    const ridge = blur(height, size, Math.max(1, size >> 8));

    const tone = Buffer.alloc(pixels * 3), lift = Buffer.alloc(pixels);
    for (let k = 0; k < pixels; k++) {
        const level = (middle / broad[k]) ** even, hollow = shade ? (0.25 + 0.75 * shade[k] / 255) : 1, edge = height[k] - ridge[k];
        const l = light[k] / middle * level * hollow * (1 + edge * (painted ? 5 : 1.6));
        for (let c = 0; c < 3; c++) {
            const own = channels[c][k] / mean[c] / Math.max(0.02, light[k] / middle);              // colour apart from its brightness
            tone[k * 3 + c] = encode(0.3 * l * (own * chroma + 1 - chroma) ** (painted ? 1.5 : 1));
        }
        lift[k] = height[k] * 255;
    }
    await save(set, name, tone, lift, size);
}

async function save(set, name, tone, lift, size) {
    const dir = path.join(to, set);
    fs.mkdirSync(dir, { recursive: true });
    await sharp(tone, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(path.join(dir, name + '.webp'));
    await sharp(lift, { raw: { width: size, height: size, channels: 1 } }).webp({ quality: 72, effort: 6 }).toFile(path.join(dir, name + '-h.webp'));
}

// Armour and other patterns no scan covers.
const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const noise = (u, v, n, s) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = (x - i) ** 2 * (3 - 2 * (x - i)), b = (y - j) ** 2 * (3 - 2 * (y - j)), h = (p, q) => hash((p + n) % n, (q + n) % n, s); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
const cloud = (u, v, n, s) => noise(u, v, n, s) * 0.5 + noise(u, v, n * 2, s + 1) * 0.28 + noise(u, v, n * 4, s + 2) * 0.22;
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DRAWN = {
    // Interlocking rings, every other row leaning the other way.
    mail: (u, v) => {
        let best = 0;
        for (const row of [0, 1]) {
            const y = v * 16 + row * 0.5, j = Math.floor(y), x = u * 16 + (row ? 0.5 : 0), i = Math.floor(x), d = Math.hypot((x - i - 0.5) * 1.0, (y - j - 0.5) * 0.86);
            best = Math.max(best, soft(0.17, 0.02, Math.abs(d - 0.4)) * (0.72 + 0.28 * Math.sin(Math.atan2(y - j - 0.5, x - i - 0.5) + row * 3.14)));
        }
        return [best, 0.22 + best * 1.15 + cloud(u, v, 6, 3) * 0.2];
    },
    // Laced plates in overlapping rows.
    plates: (u, v) => {
        const y = v * 8, j = Math.floor(y), f = y - j, x = u * 12 + (j % 2) * 0.5, i = Math.floor(x), g = x - i, body = soft(0, 0.09, g) * soft(1, 0.91, g) * soft(0, 0.06, f) * soft(1.02, 0.9, f), lace = soft(0.09, 0.04, Math.hypot(g - 0.5, (f - 0.82) * 1.5));
        return [body * (0.5 + f * 0.4) - lace * 0.3, (0.35 + body * (0.55 + f * 0.28) - lace * 0.5) * (0.88 + hash(i % 12, j, 5) * 0.24)];
    },
    metal: (u, v) => { const n = cloud(u, v, 7, 11), dent = cloud(u, v, 18, 17), long = noise(u, v * 0.999, 4, 23) * noise((u * 3 + v * 11) % 1, v, 64, 29); return [0.5 + (dent - 0.5) * 0.5, 0.82 + n * 0.3 + (dent - 0.5) * 0.14 - (long > 0.62 ? 0.22 : 0)]; },
    plain: (u, v) => { const n = cloud(u, v, 14, 41); return [n, 0.88 + n * 0.24]; },
    // Diamond panes in lead, no two quite alike or quite flat.
    glass: (u, v) => {
        const a = u * 4 + v * 3, b = u * 4 - v * 3, i = Math.floor(a), j = Math.floor(b), p = (i + j + 80) % 8, q = (i - j + 60) % 6, f = a - i, g = b - j, pane = Math.min(soft(0.03, 0.1, f), soft(0.97, 0.9, f), soft(0.03, 0.1, g), soft(0.97, 0.9, g)), lean = (hash(p, q, 7) - 0.5) * (f - 0.5) + (hash(p, q, 8) - 0.5) * (g - 0.5), wave = cloud(u, v, 9, 71);
        return [pane ? 0.4 + lean * 0.5 + (wave - 0.5) * 0.12 : 0.9, 0.1 + pane * (0.62 + hash(p, q, 5) * 0.75 + (wave - 0.5) * 0.5)];
    },
    // Small glazed bricks laid in courses, a darker lattice woven through them.
    glaze: (u, v) => {
        const y = v * 8, j = Math.floor(y), g = y - j, x = u * 8 + (j % 2) * 0.5, i = Math.floor(x), f = x - i, body = soft(0, 0.1, f) * soft(1, 0.9, f) * soft(0, 0.12, g) * soft(1, 0.88, g), k = x - 0.5 * (j % 2), band = Math.min(Math.abs(((k + j * 0.5) % 4 + 4) % 4 - 2), Math.abs(((k - j * 0.5) % 4 + 4) % 4 - 2)), chip = cloud(u, v, 16, 81);
        return [0.2 + body * (0.62 + hash(i % 8, j, 3) * 0.14), 0.36 + body * (0.5 + hash(i % 8, j, 4) * 0.42 - (band < 0.5 ? 0.34 : 0)) + (chip > 0.68 ? 0.3 : 0)];
    },
    leaf: (u, v) => { const n = cloud(u, v, 20, 51), big = cloud(u, v, 6, 57); return [n * 0.6 + big * 0.4, 0.55 + n * 0.55 + big * 0.35]; }
};
// Fur is drawn lock by lock, so it lies over itself like a real coat.
// Hair lies in one direction, overlapping like shingles: `strands` of `length` (a share of the
// picture), each a little darker at the root, leaning with a slow drift. The coat of a bear;
// the hide of a horse is the same, only far shorter, finer and flatter.
function hair(size, { strands, length, wide, drift, lean = 0, relief, contrast }) {
    const lift = new Float32Array(size * size).fill(0.35 + relief * 0.3), tone = new Float32Array(size * size).fill(0.9);
    for (let n = 0; n < strands; n++) {
        const r = k => hash(n, k, 9), long = size * (length[0] + r(1) * (length[1] - length[0])), half0 = size * (wide[0] + r(2) * (wide[1] - wide[0])), x = r(3) * size, y = r(4) * size;
        const angle = lean + (cloud(x / size, y / size, 2, 61) - 0.5) * drift + (r(5) - 0.5) * drift * 0.25, shade = 1 + (r(6) - 0.5) * contrast, top = n / strands;
        for (let i = 0; i < long; i++) {
            const t = i / long, half = half0 * (1 - t * 0.6), cx = x + Math.sin(angle) * i, cy = y + Math.cos(angle) * i;
            for (let d = -Math.ceil(half); d <= half; d++) {
                const k = (Math.round(cy) + size * 2) % size * size + (Math.round(cx + d) + size * 2) % size, body = 1 - Math.abs(d) / (half + 0.7); if (body <= 0) continue;
                lift[k] = 0.35 + relief * (top * 0.35 + body * 0.4 + (1 - t) * 0.25); tone[k] = shade * (0.82 + body * 0.1 + t * 0.14);
            }
        }
    }
    return (u, v) => { const k = Math.floor(v * size) * size + Math.floor(u * size); return [lift[k], tone[k] * 0.9]; };
}
const coat = size => hair(size, { strands: 16000, length: [0.025, 0.055], wide: [0.0025, 0.004], drift: 1.1, relief: 0.8, contrast: 0.38 });
const hide = size => hair(size, { strands: 42000, length: [0.014, 0.03], wide: [0.0014, 0.0024], drift: 0.6, lean: 0.25, relief: 0.6, contrast: 0.34 });
async function drawn(name, shade, size) {
    const tone = Buffer.alloc(size * size * 3), lift = Buffer.alloc(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const [h, t] = shade((x + 0.5) / size, (y + 0.5) / size), k = y * size + x; tone.fill(encode(0.3 * t), k * 3, k * 3 + 3); lift[k] = Math.min(1, Math.max(0, h)) * 255; }
    await save('models', name, tone, lift, size);
}

// ONLY=glass,glaze bakes just a few.
const only = process.env.ONLY?.split(','), wanted = ([name]) => !only || only.includes(name);
for (const [name, spec] of Object.entries(GROUND).filter(wanted)) await surface('ground', name, spec, 1024);
for (const [name, spec] of Object.entries(MODELS).filter(wanted)) await surface('models', name, spec, 512);
for (const [name, shade] of Object.entries({ ...DRAWN, fur: coat(512), hide: hide(512) }).filter(wanted)) await drawn(name, shade, 512);
const bytes = ['ground', 'models'].map(set => fs.readdirSync(path.join(to, set)).reduce((sum, file) => sum + fs.statSync(path.join(to, set, file)).size, 0));
console.log(`${style}: ground ${(bytes[0] / 1e6).toFixed(1)} MB, models ${(bytes[1] / 1e6).toFixed(1)} MB`);
