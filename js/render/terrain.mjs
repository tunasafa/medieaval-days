import * as THREE from '../../vendor/three/three.module.min.js';
import { LAYER } from './surfaces.mjs';
import { shared, visionPars, attachShared } from './shading.mjs';
import { coverModel, natureModel, plantHeight } from './nature.mjs';

const CHUNK = 512;
const srgb = hex => new THREE.Color(hex);

// How each climate paints the land. Two base covers alternate in broad patches.
// Cliffs, paths, shores, woodland floor and high ground replace them.
const LAND = {
    temperate: { a: ['grass', 0x6f8446], b: ['meadow', 0x97935c], path: ['dirt', 0xa4845a], rock: ['rock', 0x8d8778, 0x77705f], shore: ['gravel', 0xb7a47c], peak: ['meadow', 0x98935f, 250], wood: ['litter', 0x5d5a32],
        bed: 0x5f7a5c, cover: [['tuft', 2.2], ['flower', 0.5], ['pebble', 0.25]], bank: 'reed', wild: ['oak', 'pine', 'oak2'] },
    canyon: { a: ['dirt', 0xc98a5c], b: ['gravel', 0xb8714a], path: ['sand', 0xdcae80], rock: ['rock', 0xbc6a44, 0xd99468], shore: ['meadow', 0x8c9450], peak: ['dirt', 0xd09a68, 190], wood: ['litter', 0x9a7a44],
        bed: 0x8a6a4c, cover: [['tuft', 0.7], ['pebble', 0.8], ['cactus', 0.05]], bank: 'reed', wild: ['acacia', 'dead'] },
    alpine: { a: ['meadow', 0x8e9a78], b: ['snow', 0xe9eff4], path: ['dirt', 0x9c8c74], rock: ['rock', 0x9a9c9e, 0x83868a], shore: ['gravel', 0xa5a69e], peak: ['snow', 0xf4f8fc, 150], wood: ['litter', 0x5f5f48],
        bed: 0x647a80, cover: [['tuft', 0.9], ['pebble', 0.6]], bank: 'pebble', wild: ['snowpine', 'snowpine2'] },
    coast: { a: ['grass', 0x6a9048], b: ['meadow', 0x8f9f56], path: ['sand', 0xcdb183], rock: ['rock', 0x988e78, 0x7c735f], shore: ['sand', 0xecd9a6], peak: ['grass', 0x587f3c, 160], wood: ['litter', 0x54602f],
        bed: 0xc9b98a, cover: [['tuft', 2], ['flower', 0.8], ['pebble', 0.2]], bank: 'pebble', wild: ['palm', 'oak'] },
    desert: { a: ['sand', 0xe6c286], b: ['sand', 0xd8a969], path: ['dirt', 0xbf9a6a], rock: ['rock', 0xb58456, 0xcf9f6c], shore: ['grass', 0x7f9444], peak: ['sand', 0xefcf96, 150], wood: ['meadow', 0xb09a54],
        bed: 0xa8935f, cover: [['tuft', 0.35], ['pebble', 0.3], ['cactus', 0.06]], bank: 'reed', wild: ['dead', 'acacia'] },
    moor: { a: ['grass', 0x59653a], b: ['meadow', 0x7c6a52], path: ['dirt', 0x7d6a50], rock: ['rock', 0x73777a, 0x5c6064], shore: ['litter', 0x6c6040], peak: ['meadow', 0x75666f, 120], wood: ['litter', 0x443f29],
        bed: 0x4c4c34, cover: [['tuft', 1.9], ['flower', 0.7], ['pebble', 0.35]], bank: 'reed', wild: ['pine', 'dead'] }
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
        const kinds = new Set([...this.look.cover.map(([kind]) => kind), this.look.bank, 'rock']);
        for (const kind of kinds) this.covers.set(kind, this.coverBatch(coverModel(kind, ground.climate), 9000));
        for (const kind of this.look.wild) this.covers.set('wild:' + kind, this.coverBatch(natureModel(kind, ground.climate), 1400, true));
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
        const { nodes } = Terrain, half = THREE.DataUtils.toHalfFloat;
        this.landPixels = new Uint16Array(nodes * nodes * 4);
        this.coverPixels = new Uint8Array(nodes * nodes * 4);
        this.landTexture = new THREE.DataTexture(this.landPixels, nodes, nodes, THREE.RGBAFormat, THREE.HalfFloatType);
        this.coverTexture = new THREE.DataTexture(this.coverPixels, nodes, nodes, THREE.RGBAFormat);
        for (const texture of [this.landTexture, this.coverTexture]) {
            texture.magFilter = texture.minFilter = THREE.LinearFilter;
            texture.generateMipmaps = false;
        }
        this.half = half;
        this.encode({ i0: 0, i1: nodes - 1, j0: 0, j1: nodes - 1 });
    }

    encode({ i0, i1, j0, j1 }) {
        const { nodes, cell } = Terrain, { height, shore, roadDistance, blocked } = this.ground, half = this.half, cells = nodes - 1;
        for (let j = Math.max(0, j0 - 1); j <= Math.min(cells, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(cells, i1 + 1); i++) {
            const k = j * nodes + i, o = k * 4;
            const left = height[k - (i > 0 ? 1 : 0)], right = height[k + (i < cells ? 1 : 0)], up = height[k - (j > 0 ? nodes : 0)], down = height[k + (j < cells ? nodes : 0)];
            this.landPixels[o] = half(height[k]);
            this.landPixels[o + 1] = half(Math.max(-4000, Math.min(4000, shore[k])));
            this.landPixels[o + 2] = half((right - left) / (2 * cell));
            this.landPixels[o + 3] = half((down - up) / (2 * cell));
            this.coverPixels[o] = Math.min(255, roadDistance[k]);
            this.coverPixels[o + 1] = Terrain.forest(i * cell, j * cell) * 255;
            this.coverPixels[o + 2] = i < cells && j < cells && blocked[j * cells + i] ? 255 : 0;
        }
        this.landTexture.needsUpdate = this.coverTexture.needsUpdate = true;
    }

    // Bare, trodden earth around every plot.
    wear(building) {
        const { nodes, cell } = Terrain, reach = 70;
        for (let j = Math.max(0, Math.floor((building.y - reach) / cell)); j <= Math.min(nodes - 1, (building.y + building.height + reach) / cell); j++) {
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
        const names = ['a', 'b', 'path', 'rock', 'shore', 'peak', 'wood'];
        for (const name of names) {
            uniforms[name + 'Layer'] = { value: LAYER[look[name][0]] };
            uniforms[name + 'Tint'] = { value: srgb(look[name][1]) };
        }
        const deform = shader => {
            attachShared(shader);
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = `attribute vec2 corner; uniform vec2 worldSize; ${landPars} varying vec3 vPlace;\n` + shader.vertexShader.replace('#include <begin_vertex>', `
                vec3 transformed = position;
                transformed.xz += corner;
                transformed.y = texture2D(landMap, (transformed.xz / ${Terrain.cell}.0 + 0.5) / ${Terrain.nodes}.0).r;
                vPlace = transformed;`);
        };
        const material = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.55 });
        material.customProgramCacheKey = () => 'ground';
        material.onBeforeCompile = shader => {
            deform(shader);
            shader.fragmentShader = `
                precision highp sampler2DArray;
                varying vec3 vPlace;
                uniform sampler2DArray toneMap, reliefMap;
                uniform float layerScale[${shared.layerScale.value.length}];
                uniform float peakLine, sunken; uniform vec3 rockBand, bedColour;
                ${names.map(n => `uniform int ${n}Layer; uniform vec3 ${n}Tint;`).join(' ')}
                ${landPars}${visionPars}
                vec3 groundTone; vec4 groundRelief; float groundHeight; vec3 groundNormal;
                void cover(int layer, vec3 tint, vec2 uv, float weight) {
                    if (weight < 0.004) return;
                    vec4 tone = texture(toneMap, vec3(uv * layerScale[layer], float(layer)));
                    vec4 relief = texture(reliefMap, vec3(uv * layerScale[layer], float(layer)));
                    float w = clamp((weight * 2.0 - 1.0 + (tone.a - groundHeight) * 0.9 * (1.0 - abs(weight * 2.0 - 1.0))) * 1.4 + 0.5 * step(1.0, weight) , 0.0, 1.0);
                    w = smoothstep(0.0, 1.0, mix(weight, w, 0.7));
                    groundTone = mix(groundTone, tint * tone.rgb * 2.0 * mix(0.72, 1.0, relief.a), w);
                    groundRelief = mix(groundRelief, relief, w);
                    groundHeight = mix(groundHeight, tone.a, w);
                }
            ` + shader.fragmentShader
                .replace('#include <color_fragment>', `
                vec2 at = vPlace.xz, landUv = (at / ${Terrain.cell}.0 + 0.5) / ${Terrain.nodes}.0;
                vec4 land = texture2D(landMap, landUv), mask = texture2D(coverMap, landUv);
                vec3 N = normalize(vec3(-land.b, 1.0, -land.a));
                float slope = length(land.ba), shoreline = land.g;
                float broad = mistNoise(at / 620.0) * 0.6 + mistNoise(at / 210.0 + 3.1) * 0.28 + mistNoise(at / 61.0) * 0.12;
                float fine = mistNoise(at / 38.0) - 0.5;
                groundTone = vec3(0.0); groundRelief = vec4(0.5, 0.5, 0.95, 1.0); groundHeight = 0.0;
                {
                    // A second, rotated scale hides the repeat.
                    vec2 turned = mat2(0.8, 0.6, -0.6, 0.8) * at * 0.37;
                    cover(aLayer, aTint, at, 1.0);
                    vec3 wide = texture(toneMap, vec3(turned * layerScale[aLayer], float(aLayer))).rgb * 2.0;
                    groundTone *= mix(vec3(1.0), wide, 0.55);
                }
                cover(bLayer, bTint, at * 0.94 + 37.0, smoothstep(0.44, 0.64, broad + fine * 0.1));
                groundTone *= 0.8 + broad * 0.42;
                cover(woodLayer, woodTint, at, smoothstep(0.62, 0.92, mask.g + fine * 0.2) * 0.85);
                cover(peakLayer, peakTint, at, smoothstep(peakLine - 40.0, peakLine + 70.0, vPlace.y + (broad - 0.5) * 150.0) * (1.0 - smoothstep(0.55, 1.05, slope)));
                cover(shoreLayer, shoreTint, at, 1.0 - smoothstep(26.0, 92.0, shoreline + fine * 44.0));
                cover(pathLayer, pathTint * 0.96, at, max(1.0 - smoothstep(34.0, 78.0, mask.r * 255.0 + fine * 34.0), smoothstep(0.35, 0.95, mask.a + fine * 0.35) * 0.9));
                float steep = smoothstep(0.46, 0.8, slope + fine * 0.16);
                if (steep > 0.004) {
                    vec3 side = pow(abs(N), vec3(3.0)); side /= side.x + side.y + side.z;
                    float lay = float(rockLayer), k = layerScale[rockLayer];
                    vec2 across = vec2(at.x, vPlace.y * 1.25) * k, along = vec2(at.y, vPlace.y * 1.25) * k;
                    vec4 tone = texture(toneMap, vec3(along, lay)) * side.x + texture(toneMap, vec3(at * k, lay)) * side.y + texture(toneMap, vec3(across, lay)) * side.z;
                    vec4 relief = texture(reliefMap, vec3(along, lay)) * side.x + texture(reliefMap, vec3(at * k, lay)) * side.y + texture(reliefMap, vec3(across, lay)) * side.z;
                    float band = mistNoise(vec2(vPlace.y / 19.0 + broad * 2.2, 3.0)) * 0.7 + mistNoise(vec2(vPlace.y / 6.0, broad * 3.0)) * 0.3;
                    vec3 stone = mix(rockTint, rockBand, smoothstep(0.3, 0.7, band)) * tone.rgb * 2.0 * mix(0.6, 1.0, relief.a);
                    groundTone = mix(groundTone, stone, steep);
                    groundRelief = mix(groundRelief, relief, steep);
                }
                // Wet banks, then the bed sinking out of sight.
                float wet = 1.0 - smoothstep(4.0, 30.0, shoreline + fine * 12.0);
                groundTone *= mix(1.0, 0.62, wet);
                if (vPlace.y < 0.0) {
                    float caustic = pow(1.0 - abs(mistNoise(at / 24.0 + time * 0.35) + mistNoise(at / 17.0 - time * 0.28) - 1.0), 7.0);
                    groundTone = mix(groundTone, bedColour * (0.75 + fine * 0.5), 0.6) * (1.0 + caustic * 0.9 * smoothstep(-46.0, -4.0, vPlace.y));
                }
                groundNormal = normalize(N + vec3(groundRelief.x * 2.0 - 1.0, 0.0, -(groundRelief.y * 2.0 - 1.0)) * mix(0.62, 0.95, steep));
                diffuseColor.rgb = groundTone;`)
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(groundRelief.b, 0.35, wet * 0.7);')
                .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);')
                .replace('#include <opaque_fragment>', 'outgoingLight = applyVision(outgoingLight, vPlace);\n#include <opaque_fragment>');
        };
        const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        depth.onBeforeCompile = deform;
        depth.customProgramCacheKey = () => 'groundDepth';
        this.landMesh = new THREE.Mesh(this.patch(32, 420), material);
        Object.assign(this.landMesh, { frustumCulled: false, receiveShadow: true, castShadow: true, customDepthMaterial: depth });
        this.group.add(this.landMesh);
    }

    makeWater() {
        const { weather } = this;
        const uniforms = { landMap: { value: this.landTexture }, coverMap: { value: this.coverTexture },
            shallow: { value: srgb(weather.shallow) }, deep: { value: srgb(weather.deep) }, sky: { value: srgb(weather.horizon) }, zenith: { value: srgb(weather.zenith) },
            sunColour: { value: srgb(weather.sun) }, sunDirection: { value: new THREE.Vector3(0, 1, 0) }, viewDirection: { value: new THREE.Vector3(0, 1, 0) },
            flow: { value: new THREE.Vector2(this.ground.sea ? 0.2 : 0.9, this.ground.sea ? 0.1 : 0.5) }, swell: { value: this.ground.sea ? 1 : 0.45 } };
        this.waterUniforms = uniforms;
        Object.assign(uniforms, Object.fromEntries(['worldVision', 'worldSize', 'worldRadius', 'mist', 'time', 'cloudShade'].map(name => [name, shared[name]])));
        const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
            vertexShader: `attribute vec2 corner; varying vec3 vPlace; uniform float time, swell;
                void main() { vec3 p = position; p.xz += corner;
                    p.y = 0.4 + sin(p.x * 0.021 + time * 1.1) * sin(p.z * 0.017 - time * 0.8) * 1.6 * swell;
                    vPlace = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
            fragmentShader: `varying vec3 vPlace; uniform vec3 shallow, deep, sky, zenith, sunColour, sunDirection, viewDirection; uniform vec2 flow; uniform float swell;
                ${landPars}${visionPars}
                // Each octave is turned a different way so the noise lattice never lines up.
                vec2 ripple(vec2 p, float s, float turn) {
                    float co = cos(turn), si = sin(turn), e = 0.6;
                    mat2 spin = mat2(co, -si, si, co);
                    p = spin * p;
                    float a = mistNoise(p), b = mistNoise(p + vec2(e, 0.0)), c = mistNoise(p + vec2(0.0, e));
                    return vec2(a - b, a - c) * s * spin;
                }
                void main() {
                    vec2 at = vPlace.xz;
                    vec4 land = texture2D(landMap, (at / ${Terrain.cell}.0 + 0.5) / ${Terrain.nodes}.0);
                    float depth = vPlace.y - land.r, shoreline = -land.g;
                    if (depth < -0.5) discard;
                    vec2 drift = flow * time * 26.0;
                    vec2 bend = ripple((at - drift) / 46.0, 0.55, 0.5) + ripple((at - drift * 1.6) / 19.0 + 11.0, 0.5, 1.9) + ripple((at + drift.yx * 0.5) / 130.0, 0.5 * (0.6 + swell), 2.7)
                        + ripple((at - drift * 2.1) / vec2(13.0, 6.0), 0.42, 0.9);
                    vec3 n = normalize(vec3(bend.x, 1.9, bend.y));
                    float sink = 1.0 - exp(-max(depth, 0.0) / 26.0);
                    vec3 body = mix(shallow, deep, smoothstep(0.1, 1.0, sink));
                    float facing = max(dot(n, viewDirection), 0.0);
                    float mirror = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
                    vec3 reflected = reflect(-viewDirection, n);
                    vec3 skyTone = mix(sky, zenith, clamp(reflected.y * 1.2 - 0.1, 0.0, 1.0));
                    float light = 0.55 + 0.6 * max(dot(n, sunDirection), 0.0);
                    vec3 colour = mix(body * light, skyTone, clamp(mirror * 1.3 + 0.02, 0.0, 0.6));
                    vec3 halfway = normalize(sunDirection + viewDirection);
                    float glint = pow(max(dot(n, halfway), 0.0), 240.0) * 2.2 * smoothstep(0.42, 0.8, mistNoise(mat2(0.8, -0.6, 0.6, 0.8) * at / vec2(7.0, 3.2) + time * 0.9)) + pow(max(dot(n, halfway), 0.0), 60.0) * 0.07;
                    colour += sunColour * glint;
                    // Foam hugs the bank and rolls in with the swell.
                    float froth = mistNoise(at / 13.0 + time * 0.22) * 0.6 + mistNoise(at / 5.5 - time * 0.3) * 0.4;
                    float lap = 0.5 + 0.5 * sin(shoreline * 0.16 + time * 1.25 + mistNoise(at / 70.0) * 5.0);
                    float edge = smoothstep(0.46, 0.72, froth + smoothstep(11.0, 0.0, shoreline) * 0.4 + lap * 0.24 * smoothstep(74.0, 10.0, shoreline) * (0.5 + swell * 0.6) - 0.22);
                    edge *= smoothstep(78.0, 22.0, shoreline);
                    float crest = smoothstep(0.74, 0.86, mistNoise((at - drift * 1.4) / vec2(54.0, 15.0)) * 0.62 + froth * 0.38) * smoothstep(0.6, 1.0, swell) * smoothstep(90.0, 320.0, shoreline);
                    colour = mix(colour, vec3(0.86, 0.91, 0.9), clamp(edge * (0.45 + swell * 0.35) + crest * 0.6, 0.0, 1.0));
                    float alpha = clamp(max(smoothstep(-0.5, 5.0, depth) * mix(0.5, 0.965, sink), edge * 0.85 * smoothstep(-0.5, 2.0, depth)), 0.0, 1.0);
                    colour = applyVision(colour, vPlace);
                    float seen = texture2D(worldVision, at / worldSize).r;
                    alpha = mix(1.0, alpha, smoothstep(0.02, 0.4, seen));
                    gl_FragColor = vec4(colour, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }` });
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
        const { cells, cell } = Terrain, { ground } = this;
        let seed = (cx * 73856093 ^ cy * 19349663 ^ 0x5bd1e995) >>> 0;
        const random = () => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 >>> 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
        const add = (kind, x, y, scale, wide = 1) => {
            const angle = random() * 6.283, c = Math.cos(angle) * scale * wide, s = Math.sin(angle) * scale * wide;
            lists.get(kind)?.push(c, 0, -s, 0, 0, scale * (0.85 + random() * 0.3), 0, 0, s, 0, c, 0, x, Terrain.sample(ground.height, x, y) - 0.6, y, 1);
        };
        for (let k = 0; k < 190; k++) {
            const x = (cx + random()) * CHUNK, y = (cy + random()) * CHUNK, pick = random();
            const i = Math.floor(x / cell), j = Math.floor(y / cell);
            if (i < 0 || j < 0 || i >= cells || j >= cells) continue;
            const shore = Terrain.sample(ground.shore, x, y), steep = ground.blocked[j * cells + i], o = (j * Terrain.nodes + i) * 4;
            if (shore < 6) { if (shore > -22 && this.look.bank === 'reed' && pick < 0.5) add('reed', x, y, 0.8 + random() * 0.5); continue; }
            const outside = Math.hypot(x - 8000, y - 8000) > 8000;
            if (steep || outside) {
                const height = Terrain.sample(ground.height, x, y);
                if (pick < (outside ? 0.10 : 0.07) && height < 420 && Terrain.forest(x, y) > 0.3) add('wild:' + this.look.wild[Math.floor(random() * this.look.wild.length)], x, y, 0.62 + random() * 0.4);
                else if (pick > 0.93) add('rock', x, y, 0.5 + random() * 0.9);
                continue;
            }
            if (this.coverPixels[o + 3] > 60 || this.coverPixels[o] < 70) continue;
            if (shore < 60) { if (pick < 0.45) add(this.look.bank, x, y, 0.8 + random() * 0.4); continue; }
            // Snow lies over the ground cover on high land and in broad drifts.
            if (this.ground.climate === 'alpine' && (Terrain.sample(ground.height, x, y) > 105 || this.drift(x, y) > 0.47)) { if (pick > 0.965) add('pebble', x, y, 0.8); continue; }
            let at = pick * 3.2;
            for (const [kind, share] of this.look.cover) {
                if (at < share) { add(kind, x, y, 0.6 + random() * 0.55); if (kind === 'tuft') { add(kind, x + 9 + random() * 14, y + random() * 18 - 9, 0.7 + random() * 0.5); } break; }
                at -= share;
            }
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
        const land = this.landMesh.geometry, water = this.waterMesh.geometry, last = Math.ceil(16000 / CHUNK) - 1;
        let lands = 0, waters = 0;
        for (const batch of this.covers.values()) batch.count = 0;
        for (let y = Math.max(0, y0); y <= Math.min(last, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(last, x1); x++) {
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
                const batch = this.covers.get(kind);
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
        for (const batch of this.covers.values()) {
            batch.visible = batch.count > 0;
            batch.instanceMatrix.clearUpdateRanges();
            batch.instanceMatrix.addUpdateRange(0, batch.count * 16);
            batch.instanceMatrix.needsUpdate = true;
        }
        if (this.chunkCovers.size > 600) this.chunkCovers.clear();
    }
}

export { plantHeight };
