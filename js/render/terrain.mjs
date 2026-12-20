import { waterMaterial } from './water.mjs';
import * as THREE from '../../vendor/three/three.module.min.js';
import { GROUND_LAYER, groundScale, TONE_LEVEL } from './surfaces.mjs';
import { shared, visionPars, occlusionPars, occlusionFragment, attachShared } from './shading.mjs';
import { coverModel, natureModel, plantHeight } from './nature.mjs';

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
        bed: 0x4c4c34, cover: [['tuft', 1.3], ['straw', 0.7], ['fern', 0.25], ['flower', 0.5], ['pebble', 0.3]], bank: 'reed', wild: ['pine', 'dead'] }
};

// Sun, sky and water for each climate.
export const WEATHER = {
    temperate: { sun: 0xfff0d2, power: 3.1, sky: 0xc4dcf0, earth: 0x77704f, ambient: 1.15, zenith: 0x5f94c9, horizon: 0xdfe9ec, mist: 0x27343a, shallow: 0x6f9f8c, deep: 0x1c4a50, exposure: 1.0, cloud: 0.2, height: 0.84 },
    canyon: { sun: 0xffe2b4, power: 3.5, sky: 0xd5dcea, earth: 0xa86a42, ambient: 1.05, zenith: 0x5a92cf, horizon: 0xf0d9bd, mist: 0x3a2a24, shallow: 0x7fa386, deep: 0x2a5a55, exposure: 0.98, cloud: 0.12, height: 0.72 },
    alpine: { sun: 0xfff5e8, power: 2.7, sky: 0xcfe1f5, earth: 0xb9c0c8, ambient: 1.5, zenith: 0x5586c2, horizon: 0xe6eef6, mist: 0x2c3640, shallow: 0x7fb4bd, deep: 0x173f5c, exposure: 0.86, cloud: 0.2, height: 0.62 },
    coast: { sun: 0xfff2d4, power: 3.4, sky: 0xbfe0f4, earth: 0x8a7c55, ambient: 1.15, zenith: 0x3f8fd6, horizon: 0xd9eef2, mist: 0x16364a, shallow: 0x58c4b8, deep: 0x0b4a72, exposure: 0.98, cloud: 0.16, height: 0.95 },
    desert: { sun: 0xffe8bd, power: 3.6, sky: 0xd9e2ea, earth: 0xb98f5d, ambient: 1.05, zenith: 0x5b9bd4, horizon: 0xf3e3c4, mist: 0x3a3026, shallow: 0x6fac96, deep: 0x1f5d62, exposure: 0.9, cloud: 0.06, height: 0.78 },
    moor: { sun: 0xf0e4d0, power: 2.3, sky: 0xb4c4d0, earth: 0x55503f, ambient: 1.25, zenith: 0x6d8296, horizon: 0xc8d0d0, mist: 0x20272b, shallow: 0x4f6f66, deep: 0x14272e, exposure: 1.08, cloud: 0.34, height: 0.66 }
};

const landPars = /* glsl */`
    uniform sampler2D landMap;
    uniform sampler2D coverMap;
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
        this.covers = new Map();
        this.distant = new Map();               // lighter trees for wide views
        const kinds = new Set([...this.look.cover.map(([kind]) => kind), this.look.bank, 'rock']);
        for (const kind of kinds) this.covers.set(kind, this.coverBatch(coverModel(kind, ground.climate), 9000));
        for (const kind of new Set(ground.thorns.map(thorn => thorn.spriteName))) this.covers.set(kind, this.coverBatch(coverModel(kind, ground.climate), 900, true));
        for (const kind of this.look.wild) { this.covers.set('wild:' + kind, this.coverBatch(natureModel(kind, ground.climate), 1400, true)); this.distant.set('wild:' + kind, this.coverBatch(natureModel(kind, ground.climate, true), 1400, true)); }
    }

    coverBatch(geometry, capacity, shadows = false) {
        geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(4), 4, false, capacity));
        const batch = new THREE.InstancedMesh(geometry, this.plantMaterial, capacity);
        batch.count = 0;
        batch.frustumCulled = false;
        batch.castShadow = shadows;
        batch.receiveShadow = true;
        batch.customDepthMaterial = this.plantMaterial.userData.depth;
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
        this.half = half;
        this.encode({ i0: 0, i1: nodes - 1, j0: 0, j1: nodeRows - 1 });
        this.ground.footpath.forEach((d, k) => { if (d < 72) this.coverPixels[k * 4 + 3] = 46 * Math.min(1, (72 - d) / 48); });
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
        const { look } = this, uniforms = { landMap: { value: this.landTexture }, coverMap: { value: this.coverTexture },
            peakLine: { value: look.peak[2] }, rockBand: { value: srgb(look.rock[2]) }, bedColour: { value: srgb(look.bed) }, sunken: { value: this.ground.sea ? 1 : 0 } };
        const names = ['a', 'b', 'c', 'path', 'rock', 'shore', 'peak', 'wood'];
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
                uniform float peakLine, sunken; uniform vec3 rockBand, bedColour;
                ${names.map(n => `uniform int ${n}Layer; uniform vec3 ${n}Tint;`).join(' ')}
                ${landPars}${visionPars}${occlusionPars}
                vec3 groundTone; vec4 groundRelief; float groundHeight; vec3 groundNormal;
                // Two looks at the same picture, slid apart by slow noise, hide the repeat.
                void look(int layer, vec2 at, out vec4 tone, out vec4 relief) {
                    vec2 uv = at * groundScale[layer], dx = dFdx(uv), dy = dFdy(uv);
                    float slide = mistNoise(at / 290.0 + float(layer) * 7.3) * 7.0, i = floor(slide), f = fract(slide);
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
                vec4 land = texture2D(landMap, landUv), mask = texture2D(coverMap, landUv);
                vec3 N = normalize(vec3(-land.b, 1.0, -land.a));
                float slope = length(land.ba), shoreline = land.g;
                float broad = mask.b;                                      // the same drifts the plants follow, see drift()
                float fine = mistNoise(at / 38.0) - 0.5, speck = mistNoise(at / 11.0) - 0.5, third = mistNoise(at / 840.0 + 17.0) * 0.6 + mistNoise(at / 240.0 + 5.0) * 0.4;
                groundTone = vec3(0.0); groundRelief = vec4(0.5, 0.5, 0.95, 1.0); groundHeight = 0.0;
                float steep = smoothstep(0.46, 0.8, slope + fine * 0.16);
                float ofC = smoothstep(0.52, 0.72, third + fine * 0.12) * 0.92, ofB = smoothstep(0.46, 0.66, broad + fine * 0.14), ofWood = smoothstep(0.58, 0.9, mask.g + fine * 0.24) * 0.9;
                float ofPeak = smoothstep(peakLine - 40.0, peakLine + 70.0, vPlace.y + (broad - 0.5) * 150.0) * (1.0 - smoothstep(0.55, 1.05, slope)), damp = smoothstep(0.28, 0.74, mistNoise(at / 360.0 + 12.0) * 0.65 + mistNoise(at / 130.0 - 7.0) * 0.35), ofShore = 1.0 - smoothstep(0.0, 1.0, (shoreline + fine * 40.0 - mix(damp * 150.0 - 62.0, damp * 70.0 - 8.0, sunken)) / mix(30.0 + damp * 100.0, 56.0, sunken));
                // Covers that a later one hides completely are never read.
                float shoreOn = step(0.86, ofShore), peakOn = max(shoreOn, step(0.86, ofPeak)), woodOn = max(peakOn, step(0.86, ofWood)), bOn = max(woodOn, step(0.86, ofB)), cOn = max(bOn, step(0.86, ofC));
                if (steep < 0.97) {
                if (cOn < 0.5) cover(aLayer, aTint, at, 1.0);
                if (bOn < 0.5) cover(cLayer, cTint, at * 1.06 + 91.0, ofC);
                if (woodOn < 0.5) cover(bLayer, bTint, at * 0.94 + 37.0, ofB);
                // Hollows stay green and dark, crowns dry out.
                groundTone *= 0.78 + broad * 0.46;
                groundTone *= mix(vec3(1.0), vec3(1.1, 1.02, 0.84), smoothstep(0.45, 0.8, mistNoise(at / 1300.0 + 31.0)));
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
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(groundRelief.b, 0.35, wet * 0.7);')
                .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);')
                .replace('#include <aomap_fragment>', occlusionFragment)
                .replace('#include <opaque_fragment>', 'outgoingLight = applyVision(outgoingLight, vPlace);\n#include <opaque_fragment>');
        };
        const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        depth.onBeforeCompile = deform;
        depth.customProgramCacheKey = () => 'groundDepth';
        // One corner per height on the map: finer would only repeat what lies between them.
        this.landMesh = new THREE.Mesh(this.patch(16, 420), material);
        Object.assign(this.landMesh, { frustumCulled: false, receiveShadow: true, castShadow: true, customDepthMaterial: depth });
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
        let seed = (cx * 73856093 ^ cy * 19349663 ^ 0x5bd1e995) >>> 0;
        const random = () => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 >>> 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
        const snowy = ground.climate === 'alpine', add = (kind, x, y, scale, wide = 1) => {
            if (snowy && !kind.startsWith('wild') && kind !== 'rock' && kind !== 'pebble' && (Terrain.sample(ground.height, x, y) > 100 || this.drift(x, y) > 0.45)) return;
            const angle = random() * 6.283, c = Math.cos(angle) * scale * wide, s = Math.sin(angle) * scale * wide;
            lists.get(kind)?.push(c, 0, -s, 0, 0, scale * (0.85 + random() * 0.3), 0, 0, s, 0, c, 0, x, Terrain.sample(ground.height, x, y) - 0.6, y, 1);
        };
        for (let k = 0; k < 190; k++) {
            const x = (cx + random()) * CHUNK, y = (cy + random()) * CHUNK, pick = random();
            const i = Math.floor(x / cell), j = Math.floor(y / cell);
            if (i < 0 || j < 0 || i >= cells || j >= cellRows) continue;
            const shore = Terrain.sample(ground.shore, x, y), steep = ground.blocked[j * cells + i], o = (j * Terrain.nodes + i) * 4;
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
            const c = Math.cos(thorn.spin) * thorn.size, s = Math.sin(thorn.spin) * thorn.size;
            lists.get(thorn.spriteName).push(c, 0, -s, 0, 0, thorn.size, 0, 0, s, 0, c, 0, thorn.x, Terrain.sample(ground.height, thorn.x, thorn.y) - 0.6, thorn.y, 1);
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
