import * as THREE from '../../vendor/three/three.module.min.js';

// Every surface in the field is a layer of one of two texture arrays: one for
// buildings, figures and ships, one for the ground. The pictures come from real
// material scans (see scripts/bake-surfaces.mjs). Each has a colour whose average
// is neutral, so a model or a climate can tint it, and a height that becomes the
// relief. Until the files arrive the arrays hold a plain grey.

// name: [world units per repeat, relief strength, roughness, sheen on raised parts]
const MODELS = {
    plain: [70, 0.5, 0.82, 0], masonry: [82, 2.6, 0.95, 0.12], rubble: [104, 3.2, 0.97, 0.06], ashlar: [74, 1.7, 0.9, 0.12], sandstone: [78, 2.4, 0.95, 0.06], brick: [92, 2.2, 0.95, 0.05],
    plaster: [116, 1.4, 0.96, 0.02], adobe: [120, 1.8, 0.97, 0], planks: [46, 2.2, 0.84, 0.12], boards: [52, 2.2, 0.82, 0.14], logs: [34, 2.6, 0.94, 0.05], bark: [52, 3, 0.96, 0],
    tile: [64, 3.4, 0.8, 0.16], slate: [58, 2.6, 0.72, 0.2], shingle: [92, 2.6, 0.9, 0.06], thatch: [44, 3.2, 0.98, 0], cobble: [74, 3.2, 0.84, 0.2], flagstone: [92, 2.4, 0.82, 0.18],
    cloth: [15, 1.1, 0.96, 0], leather: [26, 1.2, 0.66, 0.16], fur: [30, 1.3, 0.86, 0.1], mail: [19, 2.4, 0.46, 0.2], plates: [30, 2.6, 0.42, 0.14], metal: [40, 0.7, 0.4, 0.1], iron: [44, 1, 0.62, 0.12],
    rock: [118, 3.4, 0.95, 0.05], turf: [70, 2.6, 1, 0], dirt: [110, 2.2, 1, 0], gravel: [74, 3, 0.9, 0.1], leaf: [40, 1.4, 0.8, 0.1],
    glass: [21, 1.5, 0.3, 0.1], glaze: [34, 1.5, 0.42, 0.12],
    // A short summer coat: fine hair lying flat, with a soft sheen.
    hide: [18, 1, 0.8, 0.1],
    // Keep baked figure layer numbers stable. The wheel window is fitted once to its opening.
    limestone: [100, 2.4, 0.87, 0.1], scales: [68, 2.2, 0.6, 0.17], damask: [24, 1.9, 0.78, 0.2],
    mosaic: [27, 1.5, 0.37, 0.14], rose: [1, 0.9, 0.29, 0.1], bronze: [29, 1.3, 0.52, 0.21],
    cedar: [55, 1.3, 0.64, 0.19], pantile: [76, 2.2, 0.48, 0.12], moon: [1, 0.9, 0.29, 0.1],
    logwall: [96, 2.1, 0.86, 0.11], ivory: [24, 1.7, 0.67, 0.18]
};
const GROUND = {
    grass: [210, 2.8, 0.97, 0], lush: [190, 2.8, 0.95, 0], meadow: [250, 2.6, 0.98, 0], heath: [270, 2.6, 0.97, 0], dirt: [240, 2.6, 0.98, 0], path: [215, 2.4, 0.95, 0.05], sand: [300, 2.2, 0.9, 0], beach: [280, 1.8, 0.92, 0],
    snow: [320, 2, 0.72, 0.1], thaw: [290, 2.4, 0.85, 0.1], gravel: [165, 3.2, 0.82, 0.16], litter: [175, 3, 0.95, 0.05], rock: [300, 5, 0.94, 0.06], cliff: [260, 5, 0.94, 0.05]
};

// Leaves, fronds and blades with a cut-out (scripts/bake-foliage.mjs): one whole picture per card.
const FOLIAGE = Object.fromEntries(['oak', 'beech', 'maple', 'olive', 'willow', 'fir', 'snowfir', 'palm', 'grass', 'straw', 'wheat', 'reed', 'flower'].map(name => [name, [1, 1, 0.8, 0]]));

const catalogue = (list, folder, size) => {
    const names = Object.keys(list);
    return { folder, size, names, specs: Object.values(list), layer: Object.fromEntries(names.map((name, i) => [name, i])), scale: names.map(name => 1 / list[name][0]), tone: null, relief: null };
};
// Sizes fit the closest zoom: anything sharper would fill memory and never be seen.
export const models = catalogue(MODELS, 'models', 256);
export const ground = catalogue(GROUND, 'ground', 512);
export const foliage = catalogue(FOLIAGE, 'foliage', 256);
export const LEAVES = 64;                // `make.x` from here on counts foliage pictures
export const LAYER = models.layer;
// In a solid model the fourth byte of 'make' is free for details that share a
// texture but behave differently. Figurines and foliage have their own use for it.
export const DETAIL = { pennant: 1, banner: 2, pool: 3, stream: 4, lantern: 5, screen: 6, hearth: 7 };
export const GROUND_LAYER = ground.layer;
export const layerScale = models.scale;
export const groundScale = ground.scale;

// Colours are stored with a linear average of 0.3.
export const TONE_LEVEL = 1 / 0.3;

const array = (size, count, colour, anisotropy, flat, data = new Uint8Array(size * size * 4 * count)) => {
    const texture = new THREE.DataArrayTexture(data, size, size, count);
    if (flat) for (let i = 0; i < data.length; i += 4) data.set(flat, i);
    Object.assign(texture, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
        generateMipmaps: true, anisotropy, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace, needsUpdate: true });
    return texture;
};

const base = new URL('../../assets/surfaces/', import.meta.url);
const sheet = globalThis.document?.createElement('canvas').getContext('2d', { willReadFrequently: true });
// Fetching starts as soon as the module loads, while the menu is still up.
const queue = async (jobs, lanes) => { let next = 0; await Promise.all(Array.from({ length: lanes }, async () => { while (next < jobs.length) await jobs[next++](); })); };
const loaded = new Map();
// A busy or flaky connection can drop a request: try a picture a few times before giving up.
async function picture(url, tries = 5) {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url, attempt > 1 ? { cache: 'reload' } : undefined);
            if (!response.ok) throw new Error(`${url.pathname} ${response.status}`);
            return await createImageBitmap(await response.blob());
        } catch (error) {
            if (attempt >= tries) throw error;
            await new Promise(resolve => setTimeout(resolve, 400 * attempt * attempt));
        }
    }
}
function load(set) {
    if (!loaded.has(set)) {
        const { size, names, specs, folder } = set, count = names.length, tone = new Uint8Array(size * size * 4 * count), relief = new Uint8Array(size * size * 4 * count);
        loaded.set(set, queue(names.map((name, layer) => async () => {
            let colour, height;
            try {
                [colour, height] = await Promise.all([0, 1].map(i => picture(new URL(`${folder}/${name}${i ? set === foliage ? '-m' : '-h' : ''}.webp`, base))));
            } catch (error) {
                // One missing picture leaves its own layer plain, never the whole set.
                console.warn('Surface texture did not load', name, error);
                colour?.close?.(); height?.close?.();
                const start = layer * size * size * 4, end = start + size * size * 4;
                for (let i = start; i < end; i += 4) { tone.set([149, 149, 149, set === foliage ? 0 : 128], i); relief.set([128, 128, 230, 220], i); }
                return;
            }
            const read = (picture, wide = size) => { sheet.canvas.width = sheet.canvas.height = wide; sheet.drawImage(picture, 0, 0, wide, wide); picture.close(); return sheet.getImageData(0, 0, wide, wide).data; };
            if (set === foliage) cut(tone, relief, layer * size * size * 4, read(colour), read(height, size * 2), size);
            else fill(tone, relief, layer * size * size * 4, read(colour), read(height), size, specs[layer]);
        }), 5).then(() => ({ tone, relief })));
    }
    return loaded.get(set);
}

// Texture rows run upwards, picture rows downwards.
function fill(tone, relief, start, colour, height, size, [repeat, strength, rough, sheen]) {
    const wrap = size - 1, k = strength * size / 256, h = (x, y) => height[((y & wrap) * size + (x & wrap)) * 4];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const from = (y * size + x) * 4, o = start + ((size - 1 - y) * size + x) * 4, here = height[from];
        tone[o] = colour[from]; tone[o + 1] = colour[from + 1]; tone[o + 2] = colour[from + 2]; tone[o + 3] = here;
        const left = h(x - 1, y), right = h(x + 1, y), above = h(x, y - 1), below = h(x, y + 1);
        const nx = (left - right) / 255 * k, ny = (below - above) / 255 * k, l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        relief[o] = (nx * l * 0.5 + 0.5) * 255;
        relief[o + 1] = (ny * l * 0.5 + 0.5) * 255;
        relief[o + 2] = Math.max(0.05, rough - sheen * (here / 255 - 0.4)) * 255;
        relief[o + 3] = Math.min(255, Math.max(0, 178 + (here - (h(x - 3, y) + h(x + 3, y) + h(x, y - 3) + h(x, y + 3)) / 4) * 1.5 + (here - 128) * 0.35));      // hollows gather shade
    }
}

// Foliage: colour with its cut-out, the way each leaf faces, and how deep it lies.
function cut(tone, relief, start, colour, tiles, size) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const from = (y * size + x) * 4, o = start + ((size - 1 - y) * size + x) * 4, tile = (i, j) => tiles[((y + j * size) * size * 2 + x + i * size) * 4];
        tone[o] = colour[from]; tone[o + 1] = colour[from + 1]; tone[o + 2] = colour[from + 2]; tone[o + 3] = tile(0, 0);
        relief[o] = tile(1, 0); relief[o + 1] = tile(0, 1); relief[o + 2] = 200; relief[o + 3] = tile(1, 1);
    }
}

// Once a picture is on the graphics card, the copy in ordinary memory is dead weight.
export function forgetAfterUpload(texture) {
    texture.onUpdate = () => { texture.image.data = null; texture.onUpdate = null; };
}

// Arrays are made once; the real pictures replace the grey as they arrive.
export function surfaceTextures(set, anisotropy = 4, ready = () => {}) {
    if (!set.tone) {
        set.tone = array(4, set.names.length, true, anisotropy, [149, 149, 149, set === foliage ? 255 : 128]);
        set.relief = array(4, set.names.length, false, anisotropy, [128, 128, 230, 220]);
        const request = load(set);
        request.then(pictures => {
            if (loaded.get(set) !== request) return; // replaced during context recovery
            for (const name of ['tone', 'relief']) {
                const old = set[name];
                set[name] = array(set.size, set.names.length, name === 'tone', anisotropy, null, pictures[name]);
                forgetAfterUpload(set[name]);
                pictures[name] = null;
                if (set === foliage) set[name].wrapS = set[name].wrapT = THREE.ClampToEdgeWrapping;
                old.dispose();
            }
            ready(set);
        }).catch(error => console.warn('Surface textures did not load', error));
    }
    return set;
}

if (globalThis.document && location.protocol !== 'file:') for (const set of [models, ground, foliage]) load(set).catch(() => {});
export const surfacesReady = () => Promise.all([load(models), load(ground), load(foliage)]);

// After the graphics card was reset the uploaded pictures are gone, and so are their copies
// here: fetch them again (the browser keeps the files) with the next surfaceTextures().
export function forgetSurfaces() {
    for (const set of [models, ground, foliage]) {
        set.tone = set.relief = null;
        loaded.delete(set);
    }
}
