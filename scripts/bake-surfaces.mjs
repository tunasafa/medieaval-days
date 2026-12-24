// Bake the battlefield's material scans and procedural patterns.
//
//   npm install --no-save sharp
//   ONLY=architecture node scripts/bake-surfaces.mjs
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
const { abs, sin, cos, PI, hypot, min, max, floor } = Math;
const fract = x => x - floor(x);
const seam = x => abs(fract(x + 0.5) - 0.5);

// Building patterns. Most return a height and a single value for the model to dye.
// The enamels and rose have their own colours, expressed in linear light.
const architecture = {
    // Hewn logs, stacked with moss and mud packed into the narrow joints.
    logwall: (u, v) => {
        const grain = cloud(u, v * 8, 14, 280), bark = cloud(u, v, 14, 281);
        const y = v * 8 + (noise(u, v, 5, 283) - 0.5) * 0.12 + (grain - 0.5) * 0.052;
        const d = seam(y), row = (floor(y) + 8) % 8, age = hash(row, 0, 284);
        const arc = Math.sqrt(max(0, 1 - (1 - 2 * d) ** 2)), face = soft(0.018, 0.067, d);
        const fibres = 0.63 * (grain - 0.5) + 0.45 * (bark - 0.5) + 0.11 * sin(168 * PI * v + 3.2 * grain + 10 * bark);
        const split = soft(0.019, 0.003, abs(fract(y) - 0.21 - 0.25 * age - 0.07 * bark)) * soft(0.36, 0.6, bark);
        return [0.18 + face * (0.53 * arc + 0.43 * fibres - 0.26 * split),
            0.18 + face * (0.12 + arc * 0.68 + age * 0.34 + fibres - 0.6 * split)];
    },
    // A fine porous surface and hairline cracks on bone and horn.
    ivory: (u, v) => {
        const stain = cloud(u, v, 5, 290), pores = cloud(u, v, 57, 293), streak = noise(u * 7, v, 12, 294);
        const crack = soft(0.033, 0.003, seam(u * 3 + stain + 0.08 * pores)) * soft(0.48, 0.68, streak);
        const grain = (pores - 0.5) * 0.18 + (streak - 0.5) * 0.12 - 0.55 * crack - 0.37 * soft(0.69, 0.89, pores);
        return [0.57 + 0.55 * grain, 0.72 + 0.46 * stain + grain];
    },
    // Narrow grain along the length of a post. The growth rings wander past
    // knots and darken where they are exposed through worn lacquer.
    cedar: (u, v) => {
        const w = cloud(u, v, 4, 213), fine = noise(u * 7, v, 28, 215), nick = cloud(u, v, 38, 216);
        const x = seam(u - 0.26), y = seam(v - 0.63), knot = hypot(x * 2.8, y * 1.65);
        const bend = 0.82 * soft(0.39, 0, knot), lines = u * 19 + w * 1.6 + bend * 2.1 + 0.14 * fine;
        const grain = 0.15 * sin(lines * PI * 2) - 0.22 * soft(0.1, 0.02, seam(lines * 2.0));
        const scar = soft(0.14, 0, knot) * (0.6 + 0.35 * sin(knot * 145));
        const relief = grain + (fine - 0.5) * 0.45 + (nick - 0.5) * 0.22 - scar;
        return [0.56 + 0.27 * relief, 0.83 + w * 0.38 + relief * 0.79];
    },
    // Glazed pan tiles with cylindrical covers over the joints. The row below
    // casts a small shadow and the lip of each cover catches a line of sky.
    pantile: (u, v) => {
        const x = u * 9, y = v * 8, s = seam(x), edge = Math.sqrt(max(0, 1 - (s / 0.18) ** 2));
        const chip = cloud(u, v, 47, 226), line = y + edge * 0.084 + 0.03 * chip;
        const tile = hash(floor(x + 0.5) % 9, floor(line) % 8, 225), join = soft(0.008, 0.055, seam(line));
        const wave = cos(x * PI * 2) * 0.14, cap = soft(0.185, 0.14, s);
        const relief = 0.26 + 0.26 * edge + wave + 0.14 * fract(line) + chip * 0.08;
        const tone = 0.6 + 0.22 * tile + 0.19 * chip + 0.2 * cap + wave + 0.32 * fract(line);
        return [0.09 + relief * join, 0.31 + join * (tone - 0.25 + 0.24 * soft(0.045, 0, abs(fract(line) - 0.93)))];
    },
    // Cast bronze. Copper shows through the cool patina on the raised metal.
    bronze: (u, v) => {
        const pit = cloud(u, v, 45, 196), cast = cloud(u, v, 9, 198), streaks = noise(u * 3, v, 8, 201);
        const worn = 0.44 * cast + 0.24 * streaks + 0.17 * pit + 0.15 * cloud(u, v, 3, 202);
        const oxide = soft(0.52, 0.28, worn), shine = soft(0.52, 0.76, worn);
        const value = (0.61 + 0.45 * cast + 0.36 * pit + 0.35 * shine) * (0.47 + 0.53 * soft(0.12, 0.33, pit));
        return [0.2 + 0.38 * worn + 0.29 * pit,
            [1.18 - 0.88 * oxide, 0.75 + 0.07 * oxide, 0.43 + 0.38 * oxide].map(c => value * c)];
    },
    // Dressed limestone. Chiselled edges, fossils and veins in the bedding planes.
    limestone: (u, v) => {
        const stone = cloud(u, v, 5, 147), grit = cloud(u, v, 46, 151), grain = hash(floor(u * 512), floor(v * 512), 152);
        const y = v * 8 + (grit - 0.5) * 0.039, j = floor(y), x = u * 4 + (j & 1) * 0.5 + (grit - 0.5) * 0.024;
        const block = hash((floor(x) % 4 + 4) % 4, (j + 8) % 8, 148);
        const d = min(seam(y), seam(x) * 2), face = soft(0.005, 0.058, d + min(0, grit - 0.38) * 0.09);
        const vein = soft(0.11, 0, seam(v * 12 + sin(u * PI * 4) * 0.16 + stone * 2.4 + grit * 0.3));
        const pores = soft(0.65, 0.89, grit * 0.7 + grain * 0.3);
        const patina = (stone - 0.5) * 0.28 + (grit - 0.5) * 0.21 + (grain - 0.5) * 0.12 - 0.25 * pores - 0.06 * vein;
        return [0.23 + face * 0.43 + patina * 0.61, 0.36 + face * (0.54 + 0.2 * block + patina) + 0.09 * soft(0.035, 0, abs(d - 0.06))];
    },
    // Scalloped slates. The tail of each course comes down over the joint below.
    scales: (u, v) => {
        const chip = cloud(u, v, 36, 155), y = v * 8 + (chip - 0.5) * 0.052;
        let j = floor(y), x = u * 8 + (j & 1) * 0.5;
        const curve = x => Math.sqrt(max(0, 0.25 - (fract(x) - 0.5) ** 2));
        if (fract(y) < curve(x - 0.5)) { j--; x = u * 8 + (j & 1) * 0.5; }
        const tail = 1 + curve(x) - (y - j), d = min(seam(x), tail), face = soft(0.009, 0.054, d);
        const shade = hash((floor(x) + 8) % 8, (j + 8) % 8, 157);
        const slate = 0.66 + 0.39 * shade + chip * 0.28 - 0.31 * soft(0.22, 0, y - j - curve(x - 0.5));
        return [0.11 + face * (0.37 + 0.29 * (y - j) + 0.12 * chip), 0.14 + face * (slate + 0.34 * soft(0.06, 0, abs(tail - 0.065)))];
    },
    // A diamond trellis with a four-petalled flower in each opening. Fine silk threads
    // alternate over and under the weft. The larger pattern survives even at town scale.
    damask: (u, v) => {
        const x = seam(u), y = seam(v), a = min(x, 0.5 - x), b = min(y, 0.5 - y);
        const ring = abs(x + y - 0.5), thread = sin(PI * 128 * u) * sin(PI * 128 * v);
        const petal = abs(hypot(a, b) - 0.135 * (1 + 0.55 * cos(4 * Math.atan2(b, a))));
        const stitch = max(soft(0.038, 0.016, ring), soft(0.018, 0.005, abs(ring - 0.076)), soft(0.029, 0.012, petal));
        const dye = cloud(u, v, 4, 90);
        return [0.37 + stitch * 0.28 + 0.14 * thread + 0.12 * dye, 0.59 + stitch * 0.68 + 0.12 * thread + 0.28 * dye];
    },
    // Eight-pointed stars in a net of ivory and brass, made of tiny uneven tiles.
    mosaic: (u, v) => {
        const x = seam(u + 0.5), y = seam(v + 0.5), p = min(x, y), q = max(x, y);
        const star = min(q, (x + y) * Math.SQRT1_2), knot = min(0.5 - p, (1 - x - y) * Math.SQRT1_2);
        const band = min(abs(star - 0.297), abs(knot - 0.143)), edge = min(band, abs(star - 0.16), abs(star - 0.075));
        const chip = hash(floor(u * 24), floor(v * 24), 43), glaze = cloud(u, v, 14, 87);
        const grout = min(soft(0, 0.074, min(seam(u * 24), seam(v * 24))), soft(0, 0.012, edge));
        const colour = star < 0.075 || knot < 0.143 || band < 0.018 ? [2, 1.17, 0.29]
            : star < 0.16 || band < 0.047 ? [2.4, 2.35, 1.74] : star < 0.297 ? [0.04, 0.31, 0.9]
            : q - p < 0.25 ? [0.04, 1.11, 1.16] : [0.025, 0.52, 0.77];
        const light = (0.55 + 0.42 * chip + 0.38 * glaze) * (0.23 + 0.77 * grout);
        return [0.2 + grout * (0.34 + 0.07 * chip + 0.12 * glaze + 0.13 * soft(0.032, 0.014, band)), colour.map(c => c * light)];
    },
    // Indigo, amethyst and pale moonlight. Twelve pointed lights radiate from a
    // star. The little roundels around the outside sit between the stone ribs.
    moon: (u, v) => {
        const x = 2 * u - 1, y = 2 * v - 1, r = hypot(x, y), angle = Math.atan2(y, x);
        const arc = angle * 6 / PI + 6, t = abs(fract(arc) - 0.5), light = t * r * 0.56;
        const lancet = light + abs(r - 0.51) * 0.53, bead = hypot(light, r - 0.797);
        const star = r - 0.17 - 0.09 * cos(6 * angle), band = abs(r - 0.924);
        const edge = min(abs(r - 0.315), abs(star), abs(lancet - 0.117), abs(lancet - 0.062),
            abs(bead - 0.064), abs(band - 0.037), seam(arc) * r * 0.52);
        const glass = soft(0.005, 0.021, edge), seed = hash(floor(arc), floor(r * 3), 250);
        const ripple = cloud(u, v, 17, 253), sparkle = 0.65 + 0.39 * seed + 0.9 * (ripple - 0.5);
        const pearl = [1.32, 1.65, 2.33], purple = [0.65, 0.16, 1.73], indigo = [0.11, 0.11, 0.51];
        const colour = r < 0.315 ? star < 0 ? pearl : purple : bead < 0.064 ? [2, 1.2, 0.55]
            : band < 0.037 ? [0.54, 0.73, 1.67] : lancet < 0.062 ? pearl : lancet < 0.117 ? purple
            : r < 0.68 || r > 0.96 ? indigo : [0.29, 0.19, 0.86];
        return [0.84 - glass * (0.32 + ripple * 0.2), colour.map(c => c * (0.035 + glass * sparkle))];
    },
    // A wheel of blown glass. Each petal is a group of coloured pieces set in lead.
    rose: (u, v) => {
        const x = 2 * u - 1, y = 2 * v - 1, r = hypot(x, y), angle = Math.atan2(y, x) * 6 / PI + 6;
        const i = floor(angle), a = abs(fract(angle) - 0.5) * r;
        const petal = hypot(a * 2.65, (r - 0.58) * 0.94);
        const d = min(abs(r - 0.2), abs(r - 0.86), abs(r - 0.935), abs(petal - 0.24), abs(petal - 0.135), seam(angle) * r * 0.52);
        const lead = soft(0.01, 0.026, d), seed = hash(i, floor(petal * 7), 96), bubble = cloud(u, v, 15, 91);
        const blue = [0.05, 0.24, 1.18], red = [1.03, 0.058, 0.17], gold = [2.1, 1.17, 0.27], sky = [0.28, 1.17, 1.65];
        const colour = r < 0.2 || r > 0.86 && r < 0.935 ? gold : petal < 0.135 ? i % 2 ? red : sky
            : petal < 0.24 ? i % 2 ? sky : blue : r > 0.72 ? red : blue;
        const light = (0.66 + 0.4 * seed + 0.58 * (bubble - 0.5)) * (0.045 + 0.955 * lead);
        return [0.86 - lead * (0.45 + 0.19 * (bubble - 0.5) + 0.1 * (seed - 0.5)), colour.map(c => c * light)];
    }
};
const DRAWN = {
    ...architecture,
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
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const [h, t] = shade((x + 0.5) / size, (y + 0.5) / size), k = y * size + x;
        if (Array.isArray(t)) for (let c = 0; c < 3; c++) tone[k * 3 + c] = encode(0.3 * t[c]);
        else tone.fill(encode(0.3 * t), k * 3, k * 3 + 3);
        lift[k] = Math.min(1, Math.max(0, h)) * 255;
    }
    await save('models', name, tone, lift, size);
}

// ONLY=architecture needs no scans. ONLY=glass,glaze bakes just a few.
const only = process.env.ONLY === 'architecture' ? Object.keys(architecture) : process.env.ONLY?.split(','), wanted = ([name]) => !only || only.includes(name);
for (const [name, spec] of Object.entries(GROUND).filter(wanted)) await surface('ground', name, spec, 1024);
for (const [name, spec] of Object.entries(MODELS).filter(wanted)) await surface('models', name, spec, 512);
for (const [name, shade] of Object.entries({ ...DRAWN, fur: coat(512), hide: hide(512) }).filter(wanted)) await drawn(name, shade, 512);
const bytes = ['ground', 'models'].map(set => fs.readdirSync(path.join(to, set)).reduce((sum, file) => sum + fs.statSync(path.join(to, set, file)).size, 0));
console.log(`${style}: ground ${(bytes[0] / 1e6).toFixed(1)} MB, models ${(bytes[1] / 1e6).toFixed(1)} MB`);
