import { waterMaterial } from './water.mjs';
import * as THREE from '../../vendor/three/three.module.min.js';
import { GROUND_LAYER, groundScale, TONE_LEVEL } from './surfaces.mjs';
import { shared, visionPars, dryPars, occlusionPars, occlusionFragment, skyPars, skyFragment, mistNoise, attachShared } from './shading.mjs';
import { coverModel, natureModel, castingLightly, shadeLightly, plantHeight } from './nature.mjs';
import { fallsMesh } from './falls.mjs';

const CHUNK = 512;
const srgb = hex => new THREE.Color(hex);

// How each climate paints the land. Three covers share the open ground in broad
// patches. Cliffs, paths, shores, woodland floor and high ground replace them.
const LAND = {
    temperate: { a: ['grass', 0x71873c], b: ['meadow', 0x8e8c4c], c: ['lush', 0x55742f], path: ['path', 0xa58c66], rock: ['rock', 0x8f8a7c, 0x746e60], shore: ['gravel', 0xa89a7c], peak: ['heath', 0x8a8458, 250], wood: ['litter', 0x6b5c3c],
        bed: 0x5f7a5c, cover: [['tuft', 1.9], ['straw', 0.3], ['flower', 0.4], ['fern', 0.14], ['pebble', 0.2]], bank: 'reed', wild: ['oak', 'pine', 'oak2'] },
    canyon: { a: ['dirt', 0xc48a5e], b: ['sand', 0xd09464], c: ['meadow', 0xa48c50], path: ['path', 0xcfa27a], rock: ['cliff', 0xbe6c44, 0xd8905e], shore: ['meadow', 0x86904c], peak: ['dirt', 0xd09a68, 190], wood: ['heath', 0x9a8448],
        bed: 0x8a6a4c, cover: [['tuft', 0.7], ['pebble', 0.6]], bank: 'reed', wild: ['juniper', 'dead'] },
    alpine: { a: ['thaw', 0xc3cbc4], b: ['snow', 0xe9eff6], c: ['meadow', 0x8c9870], path: ['path', 0x94836c], rock: ['rock', 0x9a9c9e, 0x7c8086], shore: ['gravel', 0x9b9e9a], peak: ['snow', 0xf2f7fd, 150], wood: ['litter', 0x6a6450],
        bed: 0x647a80, cover: [['tuft', 0.9], ['pebble', 0.6]], bank: 'pebble', wild: ['snowpine', 'snowpine2'] },
    coast: { a: ['lush', 0x5c7c38], b: ['grass', 0x7c9148], c: ['meadow', 0x979654], path: ['path', 0xc8ae84], rock: ['rock', 0x988e78, 0x7c735f], shore: ['beach', 0xead6a4], peak: ['lush', 0x53703a, 160], wood: ['litter', 0x645a34],
        bed: 0xc9b98a, cover: [['tuft', 1.9], ['fern', 0.2], ['flower', 0.55], ['pebble', 0.15]], bank: 'pebble', wild: ['palm', 'oak'] },
    desert: { a: ['sand', 0xe2bd82], b: ['beach', 0xd8aa6c], c: ['dirt', 0xcda068], path: ['path', 0xc4a074], rock: ['cliff', 0xb98a5c, 0xd2a474], shore: ['meadow', 0x7f9444], peak: ['sand', 0xefcf96, 150], wood: ['heath', 0xa8964e],
        bed: 0xa8935f, cover: [['tuft', 0.35], ['pebble', 0.28]], bank: 'reed', wild: ['dead', 'acacia'] },
    moor: { a: ['heath', 0x656a3c], b: ['grass', 0x5c6638], c: ['meadow', 0x7c6a50], path: ['path', 0x76654e], rock: ['rock', 0x73777a, 0x595d62], shore: ['litter', 0x5f563c], peak: ['heath', 0x75666f, 120], wood: ['litter', 0x4b432e],
        bed: 0x4c4c34, cover: [['tuft', 1.3], ['straw', 0.7], ['fern', 0.25], ['flower', 0.5], ['pebble', 0.3]], bank: 'reed', wild: ['pine', 'dead'] },
    highland: { a: ['grass', 0x6f8a44], b: ['heath', 0x7e7a48], c: ['meadow', 0x92925a], path: ['path', 0x9a8466], rock: ['rock', 0x8c8a86, 0x6e6c6a], shore: ['gravel', 0x9a9688], peak: ['heath', 0x8a8458, 240], wood: ['litter', 0x5e5236],
        bed: 0x5e7a6e, cover: [['tuft', 1.6], ['straw', 0.5], ['flower', 0.35], ['fern', 0.2], ['pebble', 0.3]], bank: 'pebble', wild: ['spruce', 'birch'] },
    volcanic: { a: ['dirt', 0x5e5650], b: ['gravel', 0x4a4440], c: ['heath', 0x6e6c48], path: ['path', 0x847462], rock: ['cliff', 0x423e3c, 0x5c4c42], shore: ['gravel', 0x3e3c3a], peak: ['gravel', 0x5a4842, 420], wood: ['litter', 0x423c32],
        bed: 0x3a3a36, cover: [['tuft', 0.5], ['pebble', 0.9]], bank: 'pebble', wild: ['charred', 'pine'] },
    ruins: { a: ['lush', 0x50702e], b: ['grass', 0x64823a], c: ['meadow', 0x8c8a4c], path: ['path', 0xb09a74], rock: ['rock', 0x8c8470, 0x6e6654], shore: ['beach', 0x9a8c6a], peak: ['lush', 0x4c6e2c, 220], wood: ['litter', 0x4e4a2c],
        bed: 0x6a7a5a, cover: [['tuft', 2], ['fern', 0.5], ['flower', 0.4], ['pebble', 0.1]], bank: 'reed', wild: ['fig', 'palm'], paving: 0xc4b494 },
    autumn: { a: ['litter', 0xb07a40], b: ['meadow', 0x9e8a48], c: ['grass', 0x7e8a3c], path: ['path', 0x9a7c5c], rock: ['rock', 0x8a8478, 0x6c665c], shore: ['gravel', 0x9a907a], peak: ['heath', 0x8c6a48, 220], wood: ['litter', 0x9a5a2e],
        bed: 0x5a6a50, cover: [['tuft', 1.2], ['straw', 0.8], ['fern', 0.4], ['flower', 0.2], ['pebble', 0.2]], bank: 'reed', wild: ['redmaple', 'goldoak'] },
    fjord: { a: ['grass', 0x5f7a40], b: ['heath', 0x6a6c44], c: ['meadow', 0x7e8a5a], path: ['path', 0x8a7a64], rock: ['rock', 0x7c8088, 0x5e626a], shore: ['gravel', 0x8a8a86], peak: ['snow', 0xf0f5fb, 300], wood: ['litter', 0x4e4a34],
        bed: 0x4c6670, cover: [['tuft', 1.4], ['straw', 0.4], ['fern', 0.3], ['flower', 0.3], ['pebble', 0.4]], bank: 'pebble', wild: ['spruce', 'birch'] },
    mediterranean: { a: ['meadow', 0xb2a560], b: ['dirt', 0xb47c52], c: ['heath', 0x6e7848], path: ['path', 0xd6be96], rock: ['rock', 0xd4ccb6, 0xb6ae98], shore: ['beach', 0xeedcae], peak: ['heath', 0x7c7a4e, 9999], wood: ['litter', 0x7c6a46],
        bed: 0xd8c89c, cover: [['tuft', 1.3], ['straw', 0.9], ['flower', 0.35], ['pebble', 0.45]], bank: 'pebble', wild: ['olive', 'cypress'] },
    farmland: { a: ['grass', 0x7a9040], b: ['meadow', 0x9a9450], c: ['lush', 0x5e7c34], path: ['path', 0xb09670], rock: ['rock', 0x9a9280, 0x7a7262], shore: ['gravel', 0xa89a7c], peak: ['grass', 0x7a9040, 9999], wood: ['litter', 0x6b5c3c],
        bed: 0x5f7a5c, cover: [['tuft', 1.8], ['flower', 0.6], ['straw', 0.4], ['pebble', 0.15]], bank: 'reed', wild: ['oak', 'poplar'], paving: 0xa49c8c }
};

// Sun, sky and water for each climate.
export const WEATHER = {
    temperate: { sun: 0xfff0d2, power: 3.1, sky: 0xc4dcf0, earth: 0x77704f, ambient: 1.15, zenith: 0x5f94c9, horizon: 0xdfe9ec, mist: 0x27343a, shallow: 0x6f9f8c, deep: 0x1c4a50, exposure: 1.0, cloud: 0.2, height: 0.84 },
    canyon: { sun: 0xffe2b4, power: 3.5, sky: 0xd5dcea, earth: 0xa86a42, ambient: 1.05, zenith: 0x5a92cf, horizon: 0xf0d9bd, mist: 0x3a2a24, shallow: 0x7fa386, deep: 0x2a5a55, exposure: 0.98, cloud: 0.12, height: 0.72 },
    alpine: { sun: 0xfff5e8, power: 2.7, sky: 0xcfe1f5, earth: 0xb9c0c8, ambient: 1.5, zenith: 0x5586c2, horizon: 0xe6eef6, mist: 0x2c3640, shallow: 0x7fb4bd, deep: 0x173f5c, exposure: 0.86, cloud: 0.2, height: 0.62 },
    coast: { sun: 0xfff2d4, power: 3.4, sky: 0xbfe0f4, earth: 0x8a7c55, ambient: 1.15, zenith: 0x3f8fd6, horizon: 0xd9eef2, mist: 0x16364a, shallow: 0x58c4b8, deep: 0x0b4a72, exposure: 0.98, cloud: 0.16, height: 0.95 },
    desert: { sun: 0xffe8bd, power: 3.6, sky: 0xd9e2ea, earth: 0xb98f5d, ambient: 1.05, zenith: 0x5b9bd4, horizon: 0xf3e3c4, mist: 0x3a3026, shallow: 0x6fac96, deep: 0x1f5d62, exposure: 0.9, cloud: 0.06, height: 0.78 },
    moor: { sun: 0xf0e4d0, power: 2.3, sky: 0xb4c4d0, earth: 0x55503f, ambient: 1.25, zenith: 0x6d8296, horizon: 0xc8d0d0, mist: 0x20272b, shallow: 0x4f6f66, deep: 0x14272e, exposure: 1.08, cloud: 0.34, height: 0.66 },
    highland: { sun: 0xfff2dc, power: 3.0, sky: 0xc8dcee, earth: 0x7a7458, ambient: 1.2, zenith: 0x5a8ec6, horizon: 0xe2eaee, mist: 0x26323a, shallow: 0x6fa8a0, deep: 0x1a4a5a, exposure: 0.98, cloud: 0.24, height: 0.8 },
    volcanic: { sun: 0xffd8b0, power: 2.6, sky: 0xb8aea8, earth: 0x4a3c34, ambient: 1.1, zenith: 0x6a6a74, horizon: 0xc8b4a4, mist: 0x2a2220, shallow: 0x5a8a80, deep: 0x1a3a3c, exposure: 1.05, cloud: 0.38, height: 0.6 },
    ruins: { sun: 0xfff0cc, power: 3.3, sky: 0xc4e0e8, earth: 0x6e7a4a, ambient: 1.15, zenith: 0x4c96c8, horizon: 0xe4eee4, mist: 0x20342c, shallow: 0x5cb0a0, deep: 0x165656, exposure: 0.98, cloud: 0.22, height: 0.86 },
    autumn: { sun: 0xffe4bc, power: 2.9, sky: 0xd0d8e0, earth: 0x8a6a44, ambient: 1.15, zenith: 0x6a8eb4, horizon: 0xeee0cc, mist: 0x2e2a26, shallow: 0x6a9488, deep: 0x1e4448, exposure: 1.0, cloud: 0.26, height: 0.7 },
    fjord: { sun: 0xfff4e4, power: 2.6, sky: 0xc2d4e4, earth: 0x5a6050, ambient: 1.3, zenith: 0x5480b0, horizon: 0xdce6ee, mist: 0x1e2a34, shallow: 0x4e8c96, deep: 0x0a3450, exposure: 1.0, cloud: 0.3, height: 0.62 },
    mediterranean: { sun: 0xfff0cc, power: 3.6, sky: 0xc4e2f6, earth: 0x9a8458, ambient: 1.1, zenith: 0x3a88d6, horizon: 0xe6f0f2, mist: 0x163448, shallow: 0x44c6c0, deep: 0x0a3c7a, exposure: 0.96, cloud: 0.08, height: 0.9 },
    farmland: { sun: 0xfff0d0, power: 3.2, sky: 0xc6def2, earth: 0x80784e, ambient: 1.15, zenith: 0x5c96cc, horizon: 0xe2ecee, mist: 0x28343a, shallow: 0x6f9f8c, deep: 0x1c4a50, exposure: 1.0, cloud: 0.22, height: 0.88 }
};

const landPars = /* glsl */`
    uniform sampler2D landMap;
    uniform sampler2D coverMap;
    uniform sampler2D featureMap;
    uniform sampler2D lavaMap;
    uniform sampler2D broadMap;
`;

export class Landscape {
    constructor(scene, ground, plantMaterial) {
        this.scene = scene;
        this.ground = ground;
        this.plantMaterial = plantMaterial;
        this.look = LAND[ground.climate];
        this.weather = WEATHER[ground.climate];
        this.group = new THREE.Group();
        this.scene.add(this.group);
        this.applied = 0;
        this.visibleKey = '';
        this.chunkCovers = new Map();
        this.maps();
        this.makeGround();
        this.makeWater();
        if (ground.falls?.length) { this.falls = fallsMesh(ground, this.waterUniforms); this.group.add(this.falls); }
        this.covers = new Map();
        this.distant = new Map();               // lighter trees for wide views
        const kinds = new Set([...this.look.cover.map(([kind]) => kind), this.look.bank, 'rock']);
        for (const kind of kinds) this.covers.set(kind, this.coverBatch(coverModel(kind, ground.climate), 9000));
        for (const kind of new Set(ground.thorns.map(thorn => thorn.spriteName))) if (kind !== 'none') this.covers.set(kind, this.coverBatch(coverModel(kind, ground.climate), 2400, true));
        for (const kind of this.look.wild) { const light = natureModel(kind, ground.climate, true); this.covers.set('wild:' + kind, this.coverBatch(castingLightly(natureModel(kind, ground.climate), light), 1400, true)); this.distant.set('wild:' + kind, this.coverBatch(light, 1400, true)); }
    }

    coverBatch(geometry, capacity, shadows = false) {
        geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(4), 4, false, capacity));
        const batch = new THREE.InstancedMesh(geometry, this.plantMaterial, capacity);
        batch.count = 0;
        batch.frustumCulled = false;
        batch.castShadow = shadows;
        batch.receiveShadow = true;
        batch.customDepthMaterial = this.plantMaterial.userData.depth;
        shadeLightly(batch);
        this.group.add(batch);
        return batch;
    }

    maps() {
        const { nodes, nodeRows } = Terrain, half = THREE.DataUtils.toHalfFloat;
        this.landPixels = new Uint16Array(nodes * nodeRows * 4);
        this.coverPixels = new Uint8Array(nodes * nodeRows * 4);
        this.landTexture = new THREE.DataTexture(this.landPixels, nodes, nodeRows, THREE.RGBAFormat, THREE.HalfFloatType);
        this.coverTexture = new THREE.DataTexture(this.coverPixels, nodes, nodeRows, THREE.RGBAFormat);
        for (const texture of [this.landTexture, this.coverTexture]) {
            texture.magFilter = texture.minFilter = THREE.LinearFilter;
            texture.generateMipmaps = false;
        }
        // Lava, mountain streams, paving and fields, from the land itself: they never change.
        const features = this.featurePixels = new Uint8Array(nodes * nodeRows * 4), { lava, brook, paved, farm } = this.ground;
        [lava, brook, paved, farm].forEach((mask, c) => { if (mask) for (let k = 0; k < mask.length; k++) features[k * 4 + c] = mask[k]; });
        this.featureTexture = new THREE.DataTexture(features, nodes, nodeRows, THREE.RGBAFormat);
        Object.assign(this.featureTexture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
        // Patterns too broad to be worked out in every pixel: where the third cover lies, damp
        // hollows, warm and cool country, and the slide that hides each picture's repeat.
        const broad = new Uint8Array(nodes * nodeRows * 4), { cell } = Terrain;
        for (let j = 0, o = 0; j < nodeRows; j++) for (let i = 0; i < nodes; i++, o += 4) {
            const x = i * cell, y = j * cell;
            broad[o] = 255 * (mistNoise(x / 840 + 17, y / 840 + 17) * 0.6 + mistNoise(x / 240 + 5, y / 240 + 5) * 0.4);
            broad[o + 1] = 255 * (mistNoise(x / 360 + 12, y / 360 + 12) * 0.65 + mistNoise(x / 130 - 7, y / 130 - 7) * 0.35);
            broad[o + 2] = 255 * (mistNoise(x / 1300 + 31, y / 1300 + 31) * 0.72 + mistNoise(x / 410 - 23, y / 410 - 23) * 0.28);
            broad[o + 3] = 255 * mistNoise(x / 290 + 7.3, y / 290 + 7.3);
        }
        this.broadTexture = new THREE.DataTexture(broad, nodes, nodeRows, THREE.RGBAFormat);
        Object.assign(this.broadTexture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
        // Lava fields: heat, the flows old and new, and when the lava reached each spot.
        const { basalt, lavaArrival } = this.ground;
        if (basalt) {
            const pixels = new Uint8Array(nodes * nodeRows * 4);
            for (let k = 0; k < basalt.length; k++) { pixels[k * 4] = lava[k]; pixels[k * 4 + 1] = basalt[k]; pixels[k * 4 + 2] = lavaArrival[k]; }
            this.lavaTexture = new THREE.DataTexture(pixels, nodes, nodeRows, THREE.RGBAFormat);
        } else this.lavaTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
        Object.assign(this.lavaTexture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
        this.half = half;
        this.encode({ i0: 0, i1: nodes - 1, j0: 0, j1: nodeRows - 1 });
        this.ground.footpath.forEach((d, k) => { if (d < 72) this.coverPixels[k * 4 + 3] = 46 * Math.min(1, (72 - d) / 48); });
    }

    // The next map brings its own
    dispose() {
        for (const texture of [this.landTexture, this.coverTexture, this.featureTexture, this.lavaTexture, this.broadTexture]) texture.dispose();
        this.group.traverse(mesh => { mesh.geometry?.dispose(); mesh.dispose?.(); });
    }

    encode({ i0, i1, j0, j1 }) {
        const { nodes, cell, cellRows } = Terrain, { height, shore, roadDistance } = this.ground, half = this.half, cells = nodes - 1;
        for (let j = Math.max(0, j0 - 1); j <= Math.min(cellRows, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(cells, i1 + 1); i++) {
            const k = j * nodes + i, o = k * 4;
            const left = height[k - (i > 0 ? 1 : 0)], right = height[k + (i < cells ? 1 : 0)], up = height[k - (j > 0 ? nodes : 0)], down = height[k + (j < cellRows ? nodes : 0)];
            this.landPixels[o] = half(height[k]);
            this.landPixels[o + 1] = half(Math.max(-4000, Math.min(4000, shore[k])));
            this.landPixels[o + 2] = half((right - left) / (2 * cell));
            this.landPixels[o + 3] = half((down - up) / (2 * cell));
            this.coverPixels[o] = Math.min(255, roadDistance[k]);
            this.coverPixels[o + 1] = Terrain.forest(i * cell, j * cell) * 255;
            this.coverPixels[o + 2] = this.drift(i * cell, j * cell) * 255;
        }
        this.landTexture.needsUpdate = this.coverTexture.needsUpdate = true;
    }

    // Bare, trodden earth around every plot.
    wear(building) {
        const { nodes, nodeRows, cell } = Terrain, reach = 96;
        for (let j = Math.max(0, Math.floor((building.y - reach) / cell)); j <= Math.min(nodeRows - 1, (building.y + building.height + reach) / cell); j++) {
            for (let i = Math.max(0, Math.floor((building.x - reach) / cell)); i <= Math.min(nodes - 1, (building.x + building.width + reach) / cell); i++) {
                const dx = Math.max(building.x - i * cell, 0, i * cell - building.x - building.width), dy = Math.max(building.y - j * cell, 0, j * cell - building.y - building.height);
                const value = 235 * Math.max(0, 1 - Math.hypot(dx, dy) / reach), o = (j * nodes + i) * 4 + 3;
                this.coverPixels[o] = Math.max(this.coverPixels[o], value);
            }
        }
        this.coverTexture.needsUpdate = true;
        this.forget(building.x - reach, building.y - reach, building.x + building.width + reach, building.y + building.height + reach);
    }

    forget(x0, y0, x1, y1) {
        for (let y = Math.floor(y0 / CHUNK); y <= Math.floor(y1 / CHUNK); y++) for (let x = Math.floor(x0 / CHUNK); x <= Math.floor(x1 / CHUNK); x++) this.chunkCovers.delete(x + ',' + y);
        this.visibleKey = '';
    }

    patch(segments, capacity) {
        const plane = new THREE.PlaneGeometry(CHUNK, CHUNK, segments, segments).rotateX(-Math.PI / 2).translate(CHUNK / 2, 0, CHUNK / 2);
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.index = plane.index;
        geometry.setAttribute('position', plane.attributes.position);
        geometry.setAttribute('normal', plane.attributes.normal);
        geometry.setAttribute('corner', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(THREE.DynamicDrawUsage));
        geometry.instanceCount = 0;
        return geometry;
    }

    makeGround() {
        const { look } = this, P = Terrain.PARCEL, uniforms = { landMap: { value: this.landTexture }, coverMap: { value: this.coverTexture }, featureMap: { value: this.featureTexture }, lavaMap: { value: this.lavaTexture }, broadMap: { value: this.broadTexture },
            pavingTint: { value: srgb(look.paving || look.path[1]) }, shallowTint: { value: srgb(this.weather.shallow) },
            peakLine: { value: look.peak[2] }, rockBand: { value: srgb(look.rock[2]) }, bedColour: { value: srgb(look.bed) }, sunken: { value: this.ground.sea ? 1 : 0 } };
        const names = ['a', 'b', 'c', 'path', 'rock', 'shore', 'peak', 'wood'];
        uniforms.strewnLayer = { value: GROUND_LAYER.gravel };
        for (const name of names) {
            uniforms[name + 'Layer'] = { value: GROUND_LAYER[look[name][0]] };
            uniforms[name + 'Tint'] = { value: srgb(look[name][1]) };
        }
        const deform = shader => {
            attachShared(shader);
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = `attribute vec2 corner; uniform vec2 worldSize; ${landPars} varying vec3 vPlace;\n` + shader.vertexShader.replace('#include <begin_vertex>', `
                vec3 transformed = position;
                transformed.xz += corner;
                transformed.y = texture2D(landMap, (transformed.xz / ${Terrain.cell}.0 + 0.5) / vec2(${Terrain.nodes}, ${Terrain.nodeRows})).r;
                vPlace = transformed;`);
        };
        const material = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.55 });
        material.customProgramCacheKey = () => 'ground';
        material.onBeforeCompile = shader => {
            deform(shader);
            shader.fragmentShader = `
                precision highp sampler2DArray;
                varying vec3 vPlace;
                uniform sampler2DArray groundTones, groundReliefs;
                uniform float groundScale[${groundScale.length}];
                uniform sampler2D wayMap; uniform vec3 ways; uniform int strewnLayer;
                uniform float peakLine, sunken; uniform vec3 rockBand, bedColour, pavingTint, shallowTint;
                const vec3 CROPS[6] = vec3[6](vec3(0.56, 0.42, 0.14), vec3(0.44, 0.39, 0.16), vec3(0.2, 0.29, 0.08), vec3(0.22, 0.14, 0.08), vec3(0.6, 0.5, 0.08), vec3(0.24, 0.29, 0.1));
                ${names.map(n => `uniform int ${n}Layer; uniform vec3 ${n}Tint;`).join(' ')}
                ${landPars}${visionPars}${dryPars}${occlusionPars}${skyPars}
                float slideHere; vec3 groundTone; vec4 groundRelief; float groundHeight; vec3 groundNormal;
                // Plates of lava crust: how far inside its plate a point lies (0 on the crack between
                // two), which way the border is (the plate rises away from it), and a number for the plate.
                float lavaPlates(vec2 p, out vec2 border, out float plate) {
                    vec2 cellId = floor(p), inCell = fract(p), dn = vec2(0.0), dm = vec2(0.0);
                    float near = 8.0, next = 8.0; plate = 0.0;
                    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
                        vec2 g = vec2(float(x), float(y));
                        vec3 h3 = fract(vec3(mod(cellId + g, 1024.0).xyx) * vec3(0.1031, 0.103, 0.0973)); h3 += dot(h3, h3.yzx + 33.33);
                        vec2 o = fract((h3.xx + h3.yz) * h3.zy) * 0.85 + 0.075;
                        vec2 d = g + o - inCell; float dd = dot(d, d);
                        if (dd < near) { next = near; dm = dn; near = dd; dn = d; plate = fract(h3.z); } else if (dd < next) { next = dd; dm = d; }
                    }
                    border = normalize(dm - dn + 1e-5);
                    return dot(0.5 * (dn + dm), border);
                }
                // Two looks at the same picture, slid apart by slow noise, hide the repeat.
                void look(int layer, vec2 at, out vec4 tone, out vec4 relief) {
                    vec2 uv = at * groundScale[layer], dx = dFdx(uv), dy = dFdy(uv);
                    float slide = slideHere * 7.0 + float(layer) * 0.37, i = floor(slide), f = fract(slide);
                    vec2 one = sin(vec2(3.0, 7.0) * i), two = sin(vec2(3.0, 7.0) * (i + 1.0));
                    // Over most of the ground one look has already won, so only it is read.
                    if (f < 0.3 || f > 0.7) {
                        vec3 spot = vec3(uv + (f < 0.5 ? one : two), float(layer));
                        tone = textureGrad(groundTones, spot, dx, dy); relief = textureGrad(groundReliefs, spot, dx, dy);
                        return;
                    }
                    vec4 a = textureGrad(groundTones, vec3(uv + one, float(layer)), dx, dy), b = textureGrad(groundTones, vec3(uv + two, float(layer)), dx, dy);
                    float w = smoothstep(0.0, 1.0, clamp((f - 0.3) * 2.5 + (b.a - a.a) * 0.5 * (1.0 - abs(f * 5.0 - 2.5)), 0.0, 1.0));
                    tone = mix(a, b, w);
                    relief = mix(textureGrad(groundReliefs, vec3(uv + one, float(layer)), dx, dy), textureGrad(groundReliefs, vec3(uv + two, float(layer)), dx, dy), w);
                }
                // Covers meet where the taller grain wins: gravel through grass, not a soft fade.
                void cover(int layer, vec3 tint, vec2 at, float weight) {
                    if (weight < 0.15) return;           // too thin to win against any grain
                    vec4 tone, relief;
                    look(layer, at, tone, relief);
                    float w = weight >= 1.0 ? 1.0 : smoothstep(0.0, 1.0, clamp((weight * 2.0 - 1.0) * 1.35 + (tone.a - groundHeight) * 1.1 * (1.0 - abs(weight * 2.0 - 1.0)) + 0.5, 0.0, 1.0));
                    groundTone = mix(groundTone, tint * tone.rgb * ${TONE_LEVEL.toFixed(4)} * mix(0.55, 1.0, relief.a), w);
                    groundRelief = mix(groundRelief, relief, w);
                    groundHeight = mix(groundHeight, tone.a, w);
                }
            ` + shader.fragmentShader
                .replace('#include <color_fragment>', `
                vec2 at = vPlace.xz, landUv = (at / ${Terrain.cell}.0 + 0.5) / vec2(${Terrain.nodes}, ${Terrain.nodeRows});
                vec4 land = texture2D(landMap, landUv), mask = texture2D(coverMap, landUv), feature = texture2D(featureMap, landUv), wide = texture2D(broadMap, landUv);
                slideHere = wide.a;
                vec3 lavaGlow = vec3(0.0); float glaze = 0.0;
                vec3 N = normalize(vec3(-land.b, 1.0, -land.a));
                float slope = length(land.ba), shoreline = land.g;
                float broad = mask.b;                                      // the same drifts the plants follow, see drift()
                float fine = mistNoise(at / 38.0) - 0.5, speck = mistNoise(at / 11.0) - 0.5, third = wide.r;
                groundTone = vec3(0.0); groundRelief = vec4(0.5, 0.5, 0.95, 1.0); groundHeight = 0.0;
                float steep = smoothstep(0.46, 0.8, slope + fine * 0.16);
                float ofC = smoothstep(0.52, 0.72, third + fine * 0.12) * 0.92, ofB = smoothstep(0.46, 0.66, broad + fine * 0.14), ofWood = smoothstep(0.58, 0.9, mask.g + fine * 0.24) * 0.9;
                float ofPeak = smoothstep(peakLine - 40.0, peakLine + 70.0, vPlace.y + (broad - 0.5) * 150.0) * (1.0 - smoothstep(0.55, 1.05, slope)), damp = smoothstep(0.28, 0.74, wide.g), ofShore = 1.0 - smoothstep(0.0, 1.0, (shoreline + fine * 40.0 - mix(damp * 150.0 - 62.0, damp * 70.0 - 8.0, sunken)) / mix(30.0 + damp * 100.0, 56.0, sunken));
                // Covers that a later one hides completely are never read.
                float shoreOn = step(0.86, ofShore), peakOn = max(shoreOn, step(0.86, ofPeak)), woodOn = max(peakOn, step(0.86, ofWood)), bOn = max(woodOn, step(0.86, ofB)), cOn = max(bOn, step(0.86, ofC));
                if (steep < 0.97) {
                if (cOn < 0.5) cover(aLayer, aTint, at, 1.0);
                if (bOn < 0.5) cover(cLayer, cTint, at * 1.06 + 91.0, ofC);
                if (woodOn < 0.5) cover(bLayer, bTint, at * 0.94 + 37.0, ofB);
                // Hollows stay green and dark, crowns dry out.
                groundTone *= 0.78 + broad * 0.46;
                // Whole districts lean warm and dry or cool and fresh, and small patches differ within them.
                groundTone *= mix(vec3(0.93, 1.0, 0.98), vec3(1.13, 1.03, 0.82), smoothstep(0.3, 0.78, wide.b + fine * 0.1));
                groundTone *= 1.0 + vec3(0.09, 0.03, -0.06) * (fine + speck * 0.5);
                if (peakOn < 0.5) cover(woodLayer, woodTint, at, ofWood);
                if (shoreOn < 0.5) cover(peakLayer, peakTint, at, ofPeak);
                cover(shoreLayer, shoreTint, at, ofShore);
                if (mask.r * 255.0 < 106.0 || mask.a > 0.02) {
                    // Roads: two wheel ruts, a grassy crown between them, ragged verges.
                    float road = mask.r * 255.0 + fine * 30.0 + speck * 12.0;
                    float trodden = smoothstep(0.3, 0.86, mask.a * 1.12 + fine * 0.3 + (mistNoise(at / 74.0 + 5.0) - 0.5) * 0.75) * 0.96, way = 1.0 - smoothstep(40.0, 84.0, road);
                    float crown = (1.0 - smoothstep(4.0, 15.0, road)) * smoothstep(0.35, 0.65, mistNoise(at / 90.0 + 8.0)) * (1.0 - trodden);
                    float foot = smoothstep(0.02, 0.17, mask.a + fine * 0.07) * (1.0 - way);
                    groundTone = mix(groundTone, groundTone * 0.45 + pathTint * 0.3, foot * (0.48 + 0.4 * mistNoise(at / 52.0 + 3.0)));       // a track of many feet
                    groundRelief.xy = mix(groundRelief.xy, vec2(0.5), foot * 0.4);
                    vec3 before = groundTone;
                    float bare = max(way * (1.0 - crown * 0.75), trodden);
                    cover(pathLayer, pathTint, at, bare);
                    // Feet press the stones flat: worn ground is calmer than a river bed.
                    float worn = smoothstep(0.35, 0.9, bare) * (0.42 + 0.3 * mistNoise(at / 57.0 + 2.0));
                    groundTone = mix(groundTone, pathTint * (0.78 + 0.3 * mistNoise(at / 31.0) + 0.12 * speck), worn);
                    groundRelief.xy = mix(groundRelief.xy, vec2(0.5), worn * 0.8);
                    // The odd survivor of the turf that was here
                    groundTone = mix(groundTone, before, trodden * smoothstep(0.66, 0.86, mistNoise(at / 58.0 + 61.0) * 0.7 + mistNoise(at / 9.0 + 7.0) * 0.36 * smoothstep(0.45, 0.7, mistNoise(at / 58.0 + 61.0))) * 0.42);
                    float rut = exp(-pow((road - 24.0) / 7.5, 2.0)) * way * (1.0 - trodden) * (0.55 + 0.45 * mistNoise(at / 46.0));
                    groundTone *= 1.0 - rut * 0.34;
                    groundTone *= 1.0 + (exp(-pow((road - 37.0) / 7.0, 2.0)) * 0.12) * way;
                    groundRelief.b -= rut * 0.12;
                    groundTone *= 1.0 - trodden * 0.1 * (0.5 + broad);
                }
                if (feature.a > 0.02) {
                    // Fields in strips: the same parcels as Terrain.parcel, ploughed one way or the other.
                    vec2 uv = vec2(at.x * ${Math.cos(P.angle).toFixed(6)} + at.y * ${Math.sin(P.angle).toFixed(6)}, -at.x * ${Math.sin(P.angle).toFixed(6)} + at.y * ${Math.cos(P.angle).toFixed(6)});
                    float row = floor(uv.y / ${P.depth}.0), shifted = uv.x + mod(row, 2.0) * ${P.width / 2}.0 + row * 137.0, col = floor(shifted / ${P.width}.0);
                    float h = fract(col * 0.6180339 + row * 0.7548777 + fract(col * row * 0.1234567));
                    int kind = int(h * 6.0); bool along = fract(h * 7.13) > 0.5;
                    vec2 inside = vec2(shifted - col * ${P.width}.0, uv.y - row * ${P.depth}.0);
                    float furrow = sin((along ? inside.x : inside.y) * 0.62), ripe = 0.85 + 0.3 * mistNoise(at / 70.0 + col);
                    // Stalks and clods: the grain of the ground under it, and a finer one of its own.
                    float grain = 0.72 + 0.34 * mistNoise(at / 2.2 + float(kind) * 3.0) + 0.18 * speck + 0.14 * fine;
                    vec3 crop = CROPS[kind] * ripe * grain * (kind == 3 ? 0.8 + 0.35 * furrow : 0.88 + 0.2 * furrow);
                    crop = mix(crop, groundTone * dot(crop, vec3(0.33)) / max(0.02, dot(groundTone, vec3(0.33))), 0.18);
                    float w = smoothstep(0.08, 0.6, feature.a + fine * 0.2);
                    groundTone = mix(groundTone, crop, w);
                    groundRelief.xy = mix(groundRelief.xy, vec2(0.5) + (along ? vec2(furrow, 0.0) : vec2(0.0, furrow)) * 0.12, w);
                }
                // Ways made by the workers: worn earth, then gravel, then paving. The verge of each is the one before it.
                float worked = ways.x > 0.5 ? texture2D(wayMap, at * ways.yz).r * 3.0 : 0.0;
                if (worked > 0.12) {
                    float ragged = fine * 0.55 + speck * 0.35, earth = smoothstep(0.3, 0.95, worked + ragged * 0.8);
                    groundTone = mix(groundTone, groundTone * 0.6 + pathTint * 0.22, smoothstep(0.12, 0.6, worked + ragged * 0.4) * 0.6);
                    cover(pathLayer, pathTint, at, earth);
                    groundTone = mix(groundTone, pathTint * (0.76 + 0.28 * mistNoise(at / 31.0) + 0.12 * speck), earth * 0.45);
                    groundRelief.xy = mix(groundRelief.xy, vec2(0.5), earth * 0.55);
                    float strewn = smoothstep(1.2, 1.75, worked + ragged * 0.7);
                    if (strewn > 0.02) {
                        // Broken stone, rolled in, paler where feet keep it clean
                        float dust = mistNoise(at / 25.0);
                        cover(strewnLayer, mix(rockTint, vec3(0.44, 0.36, 0.26), 0.75) * (0.72 + 0.35 * dust), at * 4.5, strewn * (0.92 - 0.25 * dust));
                    }
                    float laid = smoothstep(2.12, 2.4, worked + (ragged - 0.45) * 0.24);
                    if (laid > 0.02) {
                        // Stagger the courses, round the corners and soften the joints at a distance.
                        vec2 p = (at + vec2(fine + speck, fine - speck) * 2.4) / vec2(9.0, 6.0);
                        float detail = 1.0 - smoothstep(0.22, 0.68, length(fwidth(p)));
                        p.x += floor(p.y) * 0.5;
                        float sett = mistNoise(floor(p) * 2.37);
                        vec2 local = (fract(p) - 0.5) * vec2(1.5, 1.0);
                        vec2 corner = abs(local) - vec2(0.57, 0.32);
                        float edge = 0.18 - length(max(corner, 0.0)) - min(0.0, max(corner.x, corner.y)) + 0.04 * (sett - 0.5);
                        vec2 side = normalize(max(corner, 0.001)) * sign(local);
                        float joint = mix(0.84, smoothstep(0.015, 0.1, edge), detail), dome = (1.0 - smoothstep(0.03, 0.24, edge)) * detail;
                        vec3 stone = mix(mix(rockTint, pavingTint, 0.5), vec3(0.42, 0.4, 0.37), 0.5) * (0.74 + 0.42 * sett) * (0.94 + speck * 0.22);
                        vec4 grain, bumps; look(rockLayer, at * 3.0, grain, bumps);
                        stone *= mix(vec3(1.0), grain.rgb * ${TONE_LEVEL.toFixed(4)}, 0.75) * (1.0 - 0.24 * dome);
                        vec3 seam = mix(pathTint * 0.42, vec3(0.12, 0.15, 0.06), smoothstep(0.5, 0.75, mistNoise(at / 36.0 + 11.0)) * 0.7);
                        groundTone = mix(groundTone, mix(seam, stone, joint), laid);
                        groundRelief = mix(groundRelief, vec4(mix(bumps.xy, vec2(0.5), 0.35) - side * dome * 0.24, 0.8 + 0.2 * (1.0 - joint), 1.0), laid);
                    }
                }
                if (feature.b > 0.02) {
                    // Flagstones, worn and broken at the edges, with grass in the joints.
                    vec2 q = at / vec2(34.0, 24.0); q.x += floor(q.y) * 0.5;
                    vec2 slab = fract(q), id = floor(q);
                    float joint = smoothstep(0.0, 0.07, min(min(slab.x, 1.0 - slab.x) * 1.4, min(slab.y, 1.0 - slab.y)));
                    float shade = 0.8 + 0.32 * fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
                    float w = smoothstep(0.1, 0.55, feature.b + fine * 0.35 + (mistNoise(at / 46.0) - 0.5) * 0.5);
                    groundTone = mix(groundTone, mix(groundTone * 0.7, pavingTint * shade * (0.92 + speck * 0.2), joint), w);
                    groundRelief = mix(groundRelief, vec4(0.5, 0.5, 0.8, 1.0), w * 0.75);
                }
                }
                if (feature.g > 0.02) {
                    // A mountain stream's bed: wet stones and gravel. The water over it, and its movement,
                    // belong to the river mesh (falls.mjs), which knows which way it runs.
                    float w = smoothstep(0.05, 0.6, feature.g + fine * 0.3);
                    float stones = mistNoise(at / 9.0) * 0.6 + mistNoise(at / 3.5 + 5.0) * 0.4;
                    vec3 bed = mix(vec3(0.16, 0.15, 0.13), vec3(0.34, 0.32, 0.28), smoothstep(0.35, 0.75, stones));
                    groundTone = mix(groundTone, mix(bed, shallowTint * 0.5, smoothstep(0.3, 0.9, feature.g) * 0.45), w);
                    groundRelief = mix(groundRelief, vec4(0.5 + (stones - 0.5) * 0.3, 0.5 - (stones - 0.5) * 0.3, 0.85, 1.0), w * 0.7);
                    glaze = w;
                }
                vec4 melt = texture2D(lavaMap, landUv);
                if (melt.g > 0.01 || feature.r > 0.01) {
                    // Lava: lumps of black crust with glowing cracks between them. Where it is hottest the
                    // cracks open wide into pools of melt, yellow in the middle, orange to red at the
                    // edges, and their light spills over the rims of the crust; as it cools they close to
                    // thin red seams, and cold flows are only lumpy black rock. On a slope the plates
                    // ride downhill; in the pit they drift slowly round.
                    float heat = feature.r, rock = max(melt.g, smoothstep(0.0, 0.1, heat)), arrival = melt.b;
                    float t = clamp(heat, 0.0, 1.0), live = smoothstep(0.02, 0.25, heat);
                    vec2 warp = (vec2(mistNoise(at / 80.0 + 3.0), mistNoise(at / 80.0 - 8.0)) - 0.5) * 0.9;
                    vec2 down = -land.ba; float fall = length(down); vec2 dir = down / max(fall, 1e-4);
                    float running = live * smoothstep(0.03, 0.1, fall);
                    float edge = 0.0, plate = 0.0; vec2 border = vec2(1.0, 0.0);
                    if (running < 0.99) {
                        vec2 drift = vec2(time * 0.6, time * 0.35) * live;
                        edge = lavaPlates((at + drift) / 54.0 + warp, border, plate);
                    }
                    if (running > 0.01) {
                        // Two layers slide downstream in turn, each fading out as it has gone far enough (a flow map).
                        float pace = mix(4.0, 12.0, smoothstep(0.05, 0.4, fall)) * (0.4 + 0.6 * t);
                        float cycle = time * 0.2 + mistNoise(at / 300.0) * 0.5, p0 = fract(cycle), p1 = fract(cycle + 0.5), blend = abs(p0 - 0.5) * 2.0;
                        vec2 b0, b1; float q0, q1;
                        float e0 = lavaPlates((at - dir * p0 * pace * 5.0) / 46.0 + warp, b0, q0);
                        float e1 = lavaPlates((at - dir * p1 * pace * 5.0) / 46.0 + warp + 17.3, b1, q1);
                        float e = mix(e0, e1, blend);
                        border = normalize(mix(mix(b0, b1, blend), border, 1.0 - running) + 1e-5);
                        edge = mix(edge, e, running);
                        plate = mix(plate, blend < 0.5 ? q0 : q1, running);
                    }
                    // Small cracks across the plates, and a rough, glassy skin.
                    float split = mistNoise(at / 13.0 + 13.0) * 0.7 + mistNoise(at / 4.5 - 4.0) * 0.3;
                    float fineCrack = (1.0 - smoothstep(0.0, 0.025, abs(split - 0.5))) * smoothstep(0.06, 0.2, edge);
                    float b0 = mistNoise(at / 6.0), bx = mistNoise((at + vec2(1.5, 0.0)) / 6.0), bz = mistNoise((at + vec2(0.0, 1.5)) / 6.0);
                    // The crust: rounded at the rims, rising from the cracks.
                    float rim = 1.0 - smoothstep(0.0, 0.3, edge);
                    vec2 tilt = -border * rim * 1.3 + vec2(bx - b0, bz - b0) * 2.2;
                    float shade = 0.75 + 0.5 * plate + (b0 - 0.5) * 0.5;
                    vec3 crustTone = mix(vec3(0.062, 0.062, 0.066), vec3(0.032, 0.032, 0.036), live) * shade * (1.0 - fineCrack * 0.5);
                    groundTone = mix(groundTone, crustTone, smoothstep(0.05, 0.4, rock));
                    groundRelief = mix(groundRelief, vec4(0.5 - tilt.x * 0.5, 0.5 + tilt.y * 0.5, mix(0.92, 0.78, live), 1.0), smoothstep(0.1, 0.5, rock));
                    if (heat > 0.01) {
                        // How wide the cracks stand open, varying along them.
                        float open = smoothstep(0.5, 1.0, t);
                        float width = mix(0.018, 0.13, open * open) * (0.5 + 0.9 * mistNoise(at / 55.0 + 1.0));
                        // Here and there, where it runs hottest, the crust has foundered into a pool of melt.
                        width += open * smoothstep(0.62, 0.85, mistNoise(at / 110.0 + 6.0)) * 0.35;
                        float inCrack = 1.0 - smoothstep(width * 0.45, width, edge);
                        float core = 1.0 - smoothstep(0.0, width * 0.6, edge);
                        float halo = exp(-edge / (width * 0.7 + 0.02));
                        float lit = max(inCrack, fineCrack * smoothstep(0.35, 0.75, t) * 0.7) * smoothstep(0.15, 0.45, t);
                        // The melt: frothy, brighter down the middle of each crack and where it runs hottest.
                        float froth = mistNoise(at / 7.0 + time * 0.05) * 0.6 + mistNoise(at / 2.5) * 0.4;
                        float temp = clamp(core * 0.5 + t * 0.38 + (froth - 0.5) * 0.35, 0.0, 1.0);
                        vec3 red = vec3(0.45, 0.04, 0.004), orange = vec3(1.0, 0.25, 0.02), yellow = vec3(1.0, 0.66, 0.18);
                        vec3 meltTone = mix(mix(red, orange, smoothstep(0.2, 0.6, temp)), yellow, smoothstep(0.7, 1.0, temp));
                        // Brighter pulses run down the flow, by palette cycling through the time the lava arrived.
                        float cycle = fract(arrival * 14.0 + warp.x * 0.3 - time * 0.07), surge = 0.85 + 0.3 * smoothstep(0.0, 0.25, cycle) * (1.0 - smoothstep(0.35, 0.9, cycle));
                        groundTone = mix(groundTone, meltTone * 0.12, lit * live);
                        groundRelief = mix(groundRelief, vec4(0.5, 0.5, 0.9, 1.0), lit * live);
                        lavaGlow = meltTone * lit * (0.3 + 0.35 * core) * surge * live;
                        // The light of the cracks on the rims of the crust beside them.
                        lavaGlow += mix(red, orange, t) * halo * (1.0 - lit) * 0.1 * smoothstep(0.3, 0.8, t) * live;
                    }
                    steep *= 1.0 - smoothstep(0.1, 0.5, rock);
                }
                if (steep > 0.004) {
                    vec3 side = pow(abs(N), vec3(3.0)); side /= side.x + side.y + side.z;
                    float lay = float(rockLayer), k = groundScale[rockLayer];
                    vec2 across = vec2(at.x, vPlace.y * 1.15) * k, along = vec2(at.y, vPlace.y * 1.15) * k;
                    vec4 tone = texture(groundTones, vec3(along, lay)) * side.x + texture(groundTones, vec3(at * k, lay)) * side.y + texture(groundTones, vec3(across, lay)) * side.z;
                    vec4 relief = texture(groundReliefs, vec3(along, lay)) * side.x + texture(groundReliefs, vec3(at * k, lay)) * side.y + texture(groundReliefs, vec3(across, lay)) * side.z;
                    float band = mistNoise(vec2(vPlace.y / 19.0 + broad * 2.2, 3.0)) * 0.7 + mistNoise(vec2(vPlace.y / 6.0, broad * 3.0)) * 0.3;
                    vec3 stone = mix(rockTint, rockBand, smoothstep(0.3, 0.7, band)) * tone.rgb * ${TONE_LEVEL.toFixed(4)} * mix(0.45, 1.0, relief.a);
                    steep = smoothstep(0.0, 1.0, clamp(steep * 1.5 - 0.5 + (tone.a - 0.4) * (1.0 - steep) * 1.5 + 0.25 * steep, 0.0, 1.0));
                    groundTone = mix(groundTone, stone, steep);
                    groundRelief = mix(groundRelief, relief, steep);
                }
                float dry = dryAt(at) * (1.0 - steep);
                if (dry > 0.0) {
                    // The soil shrinks into plates, wide cracks among finer ones.
                    vec2 rimWay; float plateId, gape = lavaPlates(at / 74.0 + (mistNoise(at / 30.0) - 0.5) * 0.35, rimWay, plateId);
                    vec2 fineWay; float fineId, fineGape = lavaPlates(at / 27.0 + 9.0, fineWay, fineId);
                    float crackLine = max(1.0 - smoothstep(0.012, 0.05, gape), (1.0 - smoothstep(0.01, 0.06, fineGape)) * 0.5) * smoothstep(0.45, 0.95, dry);
                    groundTone = parched(groundTone, dry);
                    groundTone = mix(groundTone, vec3(0.5, 0.36, 0.2) * (0.62 + 0.3 * plateId + 0.25 * fine), smoothstep(0.35, 0.75, broad * 0.5 + fine * 0.5 + (dry - 0.75) * 0.5) * dry * 0.8);
                    groundTone *= 1.0 - crackLine * 0.62;
                }
                // Wet banks, then the bed sinking out of sight.
                float wet = 1.0 - smoothstep(1.0, 9.0 + sunken * 5.0, vPlace.y + fine * 3.0);
                // The edge of a cut bank is bare earth.
                groundTone = mix(groundTone, mix(pathTint, rockTint, 0.4) * (0.42 + 0.4 * mistNoise(vec2(vPlace.y / 3.0, 2.0) + at / 40.0)), smoothstep(0.34, 0.52, slope + speck * 0.12) * (1.0 - smoothstep(40.0, 90.0, shoreline)) * (1.0 - steep) * 0.8);
                groundTone *= mix(1.0, 0.5, wet);
                if (vPlace.y < 0.0) {
                    float caustic = pow(1.0 - abs(mistNoise(at / 24.0 + time * 0.35) + mistNoise(at / 17.0 - time * 0.28) - 1.0), 7.0);
                    groundTone = mix(groundTone, bedColour * (0.8 + fine * 0.7 + speck * 0.35), smoothstep(0.0, -14.0, vPlace.y) * 0.72) * (1.0 + caustic * 0.5 * smoothstep(-46.0, -4.0, vPlace.y));
                }
                groundNormal = normalize(N + vec3(groundRelief.x * 2.0 - 1.0, 0.0, -(groundRelief.y * 2.0 - 1.0)) * mix(0.95, 1.35, steep));
                diffuseColor.rgb = groundTone;`)
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(groundRelief.b, 0.35, wet * 0.7), 0.12, glaze);')
                .replace('#include <lights_fragment_maps>', skyFragment)
                .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lavaGlow * 1.5;')
                .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);')
                .replace('#include <aomap_fragment>', occlusionFragment)
                .replace('#include <opaque_fragment>', 'outgoingLight = applyVision(outgoingLight, vPlace);\n#include <opaque_fragment>');
        };
        const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        depth.onBeforeCompile = deform;
        depth.customProgramCacheKey = () => 'groundDepth';
        // One corner per height on the map: finer would only repeat what lies between them.
        this.landMesh = new THREE.Mesh(this.patch(16, 420), material);
        Object.assign(this.landMesh, { frustumCulled: false, receiveShadow: true, castShadow: true, customDepthMaterial: depth,
            renderOrder: 1 });               // the dearest pixels last: what stands on the ground hides it, unpainted
        this.group.add(this.landMesh);
    }

    makeWater() {
        const { weather } = this;
        const uniforms = { landMap: { value: this.landTexture },
            shallow: { value: srgb(weather.shallow) }, deep: { value: srgb(weather.deep) }, sky: { value: srgb(weather.horizon) }, zenith: { value: srgb(weather.zenith) },
            sunColour: { value: srgb(weather.sun) }, sunDirection: { value: new THREE.Vector3(0, 1, 0) }, viewDirection: { value: new THREE.Vector3(0, 1, 0) },
            bankTone: { value: srgb(this.look.shore[1]).lerp(srgb(this.look.rock[1]), 0.4).multiplyScalar(0.34) }, swell: { value: this.ground.sea ? 1 : 0.22 } };
        this.waterUniforms = uniforms;
        const material = waterMaterial(uniforms);
        this.waterMesh = new THREE.Mesh(this.patch(8, 420), material);
        this.waterMesh.frustumCulled = false;
        this.waterMesh.renderOrder = 2;
        this.group.add(this.waterMesh);
    }

    // The same broad noise the ground shader uses to alternate its two covers.
    drift(x, y) {
        const fract = v => v - Math.floor(v), hash = (i, j) => fract(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
        const noise = (px, py) => { const i = Math.floor(px), j = Math.floor(py); let u = px - i, v = py - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
            return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
        return noise(x / 620, y / 620) * 0.6 + noise(x / 210 + 3.1, y / 210 + 3.1) * 0.28 + noise(x / 61, y / 61) * 0.12;
    }

    // Deterministic plants for one chunk: the same on every machine and visit.
    scatter(cx, cy) {
        const lists = new Map([...this.covers.keys()].map(kind => [kind, []]));
        const { cells, cellRows, cell } = Terrain, { ground } = this;
        const fall = ground.map === 'great-waterfall' && ground.falls[0];
        const upper = fall && Math.hypot((cx + 0.5) * CHUNK - fall.x, (cy + 0.5) * CHUNK - fall.y) < 4600;
        let seed = (cx * 73856093 ^ cy * 19349663 ^ 0x5bd1e995) >>> 0;
        const random = () => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 >>> 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
        const snowy = ground.climate === 'alpine', add = (kind, x, y, scale, wide = 1) => {
            if (snowy && !kind.startsWith('wild') && kind !== 'rock' && kind !== 'pebble' && (Terrain.sample(ground.height, x, y) > 100 || this.drift(x, y) > 0.45)) return;
            const angle = random() * 6.283, c = Math.cos(angle) * scale * wide, s = Math.sin(angle) * scale * wide;
            const rise = scale * (0.85 + random() * 0.3);
            if (!kind.startsWith('wild') && kind !== 'rock' && Ways.at(x, y) >= 45) return;                    // trodden down
            lists.get(kind)?.push(c, 0, -s, 0, 0, rise, 0, 0, s, 0, c, 0, x, Terrain.sample(ground.height, x, y) - 0.6, y, 1);
        };
        for (let k = 0; k < 190; k++) {
            const x = (cx + random()) * CHUNK, y = (cy + random()) * CHUNK, pick = random();
            const i = Math.floor(x / cell), j = Math.floor(y / cell);
            if (i < 0 || j < 0 || i >= cells || j >= cellRows) continue;
            const shore = Terrain.sample(ground.shore, x, y), steep = ground.blocked[j * cells + i], o = (j * Terrain.nodes + i) * 4;
            const feature = this.featurePixels;
            // Broken ledges, wet boulders and ferns along the high river.
            // Probe across the channel so the clusters follow its bends.
            if (upper) {
                const { dx, dy } = fall;
                const along = (x - fall.x) * dx + (y - fall.y) * dy;
                // A rock cluster can overhang the drop by a whole boulder.
                if (along > -95 && along < 360 && Math.abs((x - fall.x) * dy - (y - fall.y) * dx) < fall.width / 2 + 65) continue;
                const bank = d => Terrain.sample(ground.brook, x - dy * d, y + dx * d);
                const wet = bank(0);
                if (wet > 24 && ground.slopes[j * cells + i] < 0.4 && Math.min(bank(-96), bank(96)) < 100) {
                    if (pick < 0.36) add('rock', x, y, 0.55 + random() ** 2 * 1.65, 1 + random() * 0.35);
                    else if (pick < 0.7) add('pebble', x, y, 1.1 + random() * 0.9);
                } else if (wet < 15 && !steep && this.coverPixels[o] > 130 && Math.max(bank(-90), bank(90)) > 200) {
                    if (pick < 0.1) add('wild:spruce', x, y, 0.52 + random() * 0.49);
                    else if (pick < 0.55) add('fern', x, y, 0.8 + random() * 0.6);
                }
            }
            if (feature[o] > 8 || feature[o + 1] > 40 || feature[o + 3] > 90 || (feature[o + 2] > 120 && pick > 0.12)) continue;      // nothing grows on lava, in a stream or a sown field
            if (shore < 6) { if (shore > -22 && this.look.bank === 'reed' && pick < 0.5) add('reed', x, y, 0.8 + random() * 0.5); continue; }
            if (steep) {
                const height = Terrain.sample(ground.height, x, y);
                if (pick < 0.07 && height < 420 && Terrain.forest(x, y) > 0.3) add('wild:' + this.look.wild[Math.floor(random() * this.look.wild.length)], x, y, 0.62 + random() * 0.4);
                else if (pick > 0.93) add('rock', x, y, 0.5 + random() * 0.9);
                continue;
            }
            if (this.coverPixels[o + 3] > 60 || this.coverPixels[o] < 70) continue;
            if (shore < 60) { if (pick < 0.45) add(this.look.bank, x, y, 0.8 + random() * 0.4); continue; }
            // Snow lies over the ground cover on high land and in broad drifts.
            if (this.ground.climate === 'alpine' && (Terrain.sample(ground.height, x, y) > 105 || this.drift(x, y) > 0.47)) { if (pick > 0.965) add('pebble', x, y, 0.8); continue; }
            // Plants keep company: thick drifts in some places, almost nothing in others.
            const thick = this.drift(x * 3.1 + 900, y * 3.1 + 300), wood = Terrain.forest(x, y) > 0.62;
            let at = pick * 3.2;
            for (let [kind, share] of this.look.cover) {
                if (at < share) {
                    const grows = kind !== 'pebble'; if (grows && thick < 0.36 + random() * 0.16) break;
                    if (wood && kind === 'tuft' && this.covers.has('fern')) kind = random() < 0.4 ? 'fern' : random() < 0.5 ? 'straw' : kind;
                    add(kind, x, y, 0.55 + random() * 0.5);
                    if (grows && kind !== 'fern') for (let i = 0; i < 3 + thick * 5; i++) { const a = random() * 6.283, r = 8 + random() * 30; add(i === 1 && kind === 'flower' ? 'tuft' : kind, x + Math.cos(a) * r, y + Math.sin(a) * r, (0.5 + random() * 0.55) * (1 - r / 90)); }
                    break;
                }
                at -= share;
            }
        }
        // Cacti are solid, so the simulation decides where they stand.
        for (const thorn of ground.thorns) if (Math.floor(thorn.x / CHUNK) === cx && Math.floor(thorn.y / CHUNK) === cy) {
            if (thorn.spriteName === 'none') continue;
            const c = Math.cos(thorn.spin) * thorn.size, s = Math.sin(thorn.spin) * thorn.size;
            lists.get(thorn.spriteName).push(c, 0, s, 0, 0, thorn.size, 0, 0, -s, 0, c, 0, thorn.x, Terrain.sample(ground.height, thorn.x, thorn.y) - 0.6, thorn.y, 1);
        }
        return new Map([...lists].map(([kind, list]) => [kind, new Float32Array(list)]));
    }

    // Draw the chunks inside the view circle around the camera focus.
    update(focusX, focusY, reach, detailed) {
        while (this.applied < Terrain.changes.length) {
            const change = Terrain.changes[this.applied++], { cell } = Terrain;
            this.encode(change);
            this.forget(change.i0 * cell, change.j0 * cell, change.i1 * cell, change.j1 * cell);
        }
        const x0 = Math.floor((focusX - reach) / CHUNK), x1 = Math.floor((focusX + reach) / CHUNK);
        const y0 = Math.floor((focusY - reach) / CHUNK), y1 = Math.floor((focusY + reach) / CHUNK);
        const key = [x0, x1, y0, y1, detailed, Math.round(focusX / 256), Math.round(focusY / 256)].join();
        if (key === this.visibleKey) return;
        this.visibleKey = key;
        const land = this.landMesh.geometry, water = this.waterMesh.geometry, { width, height } = GAME_CONFIG.world, lastX = Math.ceil(width / CHUNK), lastY = Math.ceil(height / CHUNK);      // one row of chunks beyond each edge, fading into mist
        let lands = 0, waters = 0;
        for (const set of [this.covers, this.distant]) for (const batch of set.values()) batch.count = 0;
        for (let y = Math.max(-1, y0); y <= Math.min(lastY, y1); y++) for (let x = Math.max(-1, x0); x <= Math.min(lastX, x1); x++) {
            const mx = (x + 0.5) * CHUNK, my = (y + 0.5) * CHUNK;
            if (Math.hypot(mx - focusX, my - focusY) > reach + CHUNK * 0.72 || lands >= 420) continue;
            land.attributes.corner.setXY(lands++, x * CHUNK, y * CHUNK);
            let wet = false;
            for (let v = 0; v <= 4 && !wet; v++) for (let u = 0; u <= 4; u++) if (Terrain.sample(this.ground.shore, (x + u / 4) * CHUNK, (y + v / 4) * CHUNK) < 100) { wet = true; break; }
            if (wet) water.attributes.corner.setXY(waters++, x * CHUNK, y * CHUNK);
            const id = x + ',' + y;
            let lists = this.chunkCovers.get(id);
            if (!lists) this.chunkCovers.set(id, lists = this.scatter(x, y));
            for (const [kind, list] of lists) {
                const batch = (!detailed && this.distant.get(kind)) || this.covers.get(kind);
                if (!detailed && !kind.startsWith('wild') && kind !== 'rock') continue;
                const room = batch.instanceMatrix.count - batch.count, n = Math.min(room, list.length / 16);
                batch.instanceMatrix.array.set(n * 16 === list.length ? list : list.subarray(0, n * 16), batch.count * 16);
                batch.count += n;
            }
        }
        land.instanceCount = lands;
        water.instanceCount = waters;
        this.waterMesh.visible = waters > 0;
        land.attributes.corner.needsUpdate = water.attributes.corner.needsUpdate = true;
        for (const set of [this.covers, this.distant]) for (const batch of set.values()) {
            batch.visible = batch.count > 0;
            batch.instanceMatrix.clearUpdateRanges();
            batch.instanceMatrix.addUpdateRange(0, batch.count * 16);
            batch.instanceMatrix.needsUpdate = true;
        }
        if (this.chunkCovers.size > 600) this.chunkCovers.clear();
    }
}

export { plantHeight };
