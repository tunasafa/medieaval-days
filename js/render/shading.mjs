import * as THREE from '../../vendor/three/three.module.min.js';
import { surfaceTextures, models, ground, foliage, layerScale, groundScale, TONE_LEVEL, LAYER, LEAVES, DETAIL } from './surfaces.mjs';
import { instrumentVertex, motionVertex, finishSurface, finishLight } from './finishes.mjs';

// Random numbers on a grid. One filtered read of it replaces four hashes of sines, which
// used to be most of the work in every ground pixel.
const grains = (() => {
    let seed = 99991;
    return Uint8Array.from({ length: 65536 }, () => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 >>> 0; return (seed ^ seed >>> 13) >>> 24; });
})();
// What mistNoise() gives in the shaders, worked out here: broad patterns that never move are
// written into a map once (terrain.mjs) instead of being worked out again in every pixel.
export function mistNoise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), ease = f => f * f * (3 - 2 * f), u = ease(x - i), v = ease(y - j), at = (a, b) => grains[(j + b & 255) * 256 + (i + a & 255)];
    return ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v) / 255;
}
function noisePicture() {
    const picture = new THREE.DataTexture(grains, 256, 256, THREE.RedFormat);
    Object.assign(picture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
    return picture;
}

// Uniforms shared by every material on the battlefield.
export const shared = {
    worldVision: { value: null },
    worldSize: { value: new THREE.Vector2(1, 1) },
    worldEdge: { value: 1 },
    wind: { value: new THREE.Vector2(1, 0.35) },              // carries smoke and dust
    mist: { value: new THREE.Color(0x1b2428) },
    time: { value: 0 },
    cloudShade: { value: 0.16 },
    air: { value: new THREE.Vector4(0, 0, 0, 0) },            // haze over the far side of the view: direction, start, strength
    airTone: { value: new THREE.Color(0xc8d8e4) },
    skyLight: { value: null },
    skyPower: { value: 1 },
    noiseMap: { value: noisePicture() },
    toneMap: { value: null },
    reliefMap: { value: null },
    layerScale: { value: layerScale },
    leafTones: { value: null },
    leafReliefs: { value: null },
    groundTones: { value: null },
    groundReliefs: { value: null },
    groundScale: { value: groundScale },
    dryMap: { value: null },                                 // where a drought lies (js/droughts.js), one value for each 64 units
    wayMap: { value: null }, ways: { value: new THREE.Vector3() },     // trodden and paved ways (js/ways.js): on or off, and one over the size of the map
    dryness: { value: 0 },                                   // 0 when there is none, so that nothing is read
    occlusionMap: { value: null },
    depthMap: { value: null },
    occlusionFrame: { value: new THREE.Vector3(1, 1, 0) }        // pixels across, pixels down, strength
};

export function prepareShading(renderer) {
    const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const show = () => {
        shared.toneMap.value = models.tone; shared.reliefMap.value = models.relief;
        shared.leafTones.value = foliage.tone; shared.leafReliefs.value = foliage.relief;
        shared.groundTones.value = ground.tone; shared.groundReliefs.value = ground.relief;
    };
    for (const set of [models, ground, foliage]) surfaceTextures(set, sharp, show);
    show();
}

// What applyVision() reads, for materials that list their uniforms themselves
export const VISION = ['worldVision', 'worldSize', 'worldEdge', 'mist', 'time', 'cloudShade', 'noiseMap', 'air', 'airTone'];
export const visionPars = /* glsl */`
    uniform vec4 air;
    uniform vec3 airTone;
    uniform sampler2D worldVision;
    uniform vec2 worldSize;
    uniform float worldEdge;          // 0 in the portrait studio, which lies outside every country
    uniform vec3 mist;
    uniform float time;
    uniform float cloudShade;
    uniform sampler2D noiseMap;
    float mistNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return texture2D(noiseMap, (i + f + 0.5) / 256.0).r;
    }
    float cloudCover(vec2 p) {
        vec2 q = p / 1500.0 + vec2(time * 0.012, time * 0.005);
        return smoothstep(0.52, 0.8, mistNoise(q) * 0.65 + mistNoise(q * 2.3 + 7.0) * 0.35);
    }
    // Unseen land is mist, remembered land is dim and grey, seen land is clear.
    vec3 applyVision(vec3 light, vec3 place) {
        float seen = texture2D(worldVision, clamp(place.xz / worldSize, 0.0, 1.0)).r;
        float curl = mistNoise(place.xz / 210.0 + time * 0.05) * 0.5 + mistNoise(place.xz / 83.0 - time * 0.04) * 0.25;
        float explored = smoothstep(0.10, 0.40, seen + (curl - 0.37) * 0.16 * step(0.02, seen));
        float visible = smoothstep(0.52, 0.96, seen);
        light *= 1.0 - cloudCover(place.xz) * cloudShade;
        // Air between here and there: it takes some of the light and adds the sky's. It lies
        // thickest in the valleys, so high ground stands out of it.
        light = mix(light, airTone, clamp((dot(place.xz, air.xy) + air.z) * exp(-max(place.y, 0.0) * 0.0035), 0.0, 1.0) * air.w);
        float grey = dot(light, vec3(0.3, 0.55, 0.15));
        light = mix(mix(vec3(grey), light, 0.45) * vec3(0.42, 0.46, 0.5), light, visible);
        vec3 fog = mist * (0.86 + curl * 0.5);
        vec2 beyond = abs(place.xz - worldSize * 0.5) - worldSize * 0.5;
        float rim = smoothstep(-90.0, 420.0, length(max(beyond, 0.0)) + min(max(beyond.x, beyond.y), 0.0)) * worldEdge;
        return mix(mix(fog, light, explored), mist, rim);
    }
`;

// Drought: green turns to straw, and darker things fade.
export const dryPars = /* glsl */`
    uniform sampler2D dryMap; uniform float dryness;
    float dryAt(vec2 spot) { return dryness > 0.0 ? smoothstep(0.15, 0.8, texture2D(dryMap, spot / worldSize).r + (mistNoise(spot / 46.0) - 0.5) * 0.5) * step(0.01, texture2D(dryMap, spot / worldSize).r) : 0.0; }
    vec3 parched(vec3 tone, float dry) { return mix(tone, vec3(1.32, 0.98, 0.5) * dot(tone, vec3(0.34, 0.56, 0.1)), dry * 0.85); }
`;

// Shade gathered where surfaces meet, from the pass in occlusion.mjs.
export const occlusionPars = /* glsl */`
    uniform sampler2D occlusionMap;
    uniform vec3 occlusionFrame;
    float contactShade() { return occlusionFrame.z > 0.0 ? mix(1.0, texture2D(occlusionMap, gl_FragCoord.xy / occlusionFrame.xy).r, occlusionFrame.z) : 1.0; }
`;
export const occlusionFragment = /* glsl */`
    float contact = contactShade();
    reflectedLight.indirectDiffuse *= contact;
    reflectedLight.indirectSpecular *= contact;
    reflectedLight.directDiffuse *= mix(1.0, contact, 0.5);
    reflectedLight.directSpecular *= contact;`;

// Light from the sky. Every sky here is a plain gradient from the ground up to the zenith, so all
// it can give depends on two numbers: how far up a surface looks and how rough it is. One read of
// a tiny table (skyTable) stands in for the cube map three.js would blur and sample many times.
export const skyPars = /* glsl */`
    uniform sampler2D skyLight;
    uniform float skyPower;
    vec3 skyAt(vec3 way, float rough) {
        float up = (way * mat3(viewMatrix)).y;
        return texture2D(skyLight, vec2((rough * 15.0 + 0.5) / 16.0, ((up * 0.5 + 0.5) * 63.0 + 0.5) / 64.0)).rgb * skyPower;
    }`;
export const skyFragment = /* glsl */`
    #if defined( RE_IndirectDiffuse )
        iblIrradiance += PI * skyAt(geometryNormal, 1.0);
    #endif
    #if defined( RE_IndirectSpecular )
        radiance += skyAt(normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, material.roughness * material.roughness)), material.roughness);
    #endif`;

// People are small: their cloth and mail are woven finer than awnings and roofs.
const surfacePars = /* glsl */`
    #define FIGURE_GRAIN 1.7
    precision highp sampler2DArray;
    uniform sampler2DArray toneMap;
    uniform sampler2DArray reliefMap;
    uniform float layerScale[${layerScale.length}];
`;

export function attachShared(shader, names = Object.keys(shared)) {
    for (const name of names) shader.uniforms[name] = shared[name];
}

const skinning = /* glsl */`
    uniform highp sampler2D clipMap;
    attribute vec4 pose;
    attribute vec4 skin;
    mat4 clipBone(float row, float bone) {
        int x = int(bone) * 3, y = int(row);
        vec4 a = texelFetch(clipMap, ivec2(x, y), 0), b = texelFetch(clipMap, ivec2(x + 1, y), 0), c = texelFetch(clipMap, ivec2(x + 2, y), 0);
        return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
    }
    mat4 clipAt(float row, float bone) {
        float f = fract(row);
        mat4 m = clipBone(row, bone);
        return f < 0.01 ? m : m * (1.0 - f) + clipBone(row + 1.0, bone) * f;
    }
    mat4 clipMatrix(float bone) {
        mat4 m = clipAt(pose.x, bone);
        return pose.z > 0.99 ? m : clipAt(pose.y, bone) * (1.0 - pose.z) + m * pose.z;
    }
    // skin = first bone, second bone, share of the first, 255 for clay without texture coordinates.
    mat4 skinMatrix() {
        mat4 m = clipMatrix(skin.x); float share = skin.z / 255.0;
        return share > 0.99 ? m : m * share + clipMatrix(skin.y) * (1.0 - share);
    }
`;

// Leaf cards. Distant mip levels would thin them out, so their cut-out is fattened there.
const leafPars = /* glsl */`
    precision highp sampler2DArray;
    uniform sampler2DArray leafTones;
    float leafFat(vec2 at) {
        vec2 texel = at * 512.0; float level = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
        return 1.0 + level * 0.28;
    }
`;

// Opaque material for buildings, props, plants and figures. Per vertex:
// color   the base colour
// make    surface layer, glow, team colour share, detail or figure shade
// Per instance: tint = team colour and a 0..1 wear value.
export function modelMaterial({ clips = null, plant = false, ghost = false, cut = false } = {}) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.75,
        side: plant ? THREE.DoubleSide : THREE.FrontSide, shadowSide: plant ? THREE.DoubleSide : THREE.FrontSide, transparent: ghost, depthWrite: !ghost, alphaToCoverage: plant });
    const variant = (clips ? 'clips' : plant ? 'plant' : 'solid') + (ghost ? 'ghost' : '') + (cut ? 'cut' : '');
    const solid = !clips && !plant, animate = solid && !ghost && !cut;
    const clipUniform = { value: clips };
    const ghostUniform = material.userData.ghost = { value: new THREE.Color(0xade396) };
    const deform = (shader, depthOnly) => {
        attachShared(shader);
        if (clips) shader.uniforms.clipMap = clipUniform;
        shader.vertexShader = `attribute vec4 make;\nattribute vec4 tint;\n${clips ? '' : 'attribute vec4 rim;'}\n${clips || plant ? '' : 'attribute float crack;'}\n${cut ? 'attribute vec4 pose; varying vec2 vCut;' : ''}\n${plant && depthOnly ? 'varying vec4 vMake; varying vec2 vTile;' : ''}${depthOnly ? '' : `${plant ? 'varying float vKin;' : ''}varying vec4 vMake; varying vec4 vTint; varying vec3 vPlace; varying vec2 vTile; varying vec4 vRim; varying float vLift; ${clips ? 'varying vec3 vRest; varying vec3 vRestFace; varying float vClay;' : ''}`}
            ${clips ? skinning : animate ? 'uniform float time; uniform vec2 wind;' : ''}\n` + shader.vertexShader
            .replace('#include <beginnormal_vertex>', clips
                ? 'mat4 bone = skinMatrix(); vec3 objectNormal = mat3(bone) * normal;'
                : 'vec3 objectNormal = normal;' + (animate && !depthOnly ? instrumentVertex + 'if (turning) objectNormal.xz = bearing * objectNormal.xz;' : ''))
            .replace('#include <begin_vertex>', `vec3 transformed = position;
                ${clips ? `${depthOnly ? 'mat4 bone = skinMatrix();' : ''} transformed = (bone * vec4(position, 1.0)).xyz;` : ''}
                ${plant && depthOnly ? 'vMake = make; vTile = uv;' : ''}
                ${animate && depthOnly ? instrumentVertex : ''}
                ${animate ? motionVertex : ''}
                ${solid ? `if (make.w == ${DETAIL.stream}.0${animate ? ' && tint.a > 0.6' : ''}) transformed = vec3(0.0);` : ''}
                ${clips || plant ? '' : 'if (crack > 0.0 && tint.a >= crack) transformed = vec3(0.0);       // this piece has broken off'}
                ${cut ? 'vCut = vec2(position.y + sin(position.x * 0.21) * 4.0 + sin(position.z * 0.17) * 4.0, pose.x);' : ''}`);
        if (cut) shader.fragmentShader = 'varying vec2 vCut;\n' + shader.fragmentShader.replace('void main() {', 'void main() { if (vCut.x > vCut.y) discard;');
        if (plant && depthOnly) shader.fragmentShader = `varying vec4 vMake; varying vec2 vTile;\n${leafPars}` + shader.fragmentShader.replace('void main() {', `void main() { if (vMake.x > ${LEAVES}.0 - 0.5 && texture(leafTones, vec3(vTile, floor(vMake.x + 0.5) - ${LEAVES}.0)).a * leafFat(vTile) < 0.5) discard;`);
        if (!depthOnly) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            vec4 placed = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                placed = instanceMatrix * placed;
            #endif
            vPlace = (modelMatrix * placed).xyz;
            vMake = make; vTint = tint; vTile = uv; vLift = position.y; ${plant ? `vKin = 0.5;
            #ifdef USE_INSTANCING
                vKin = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
            #endif
` : ''} ${clips ? 'vRest = position; vRestFace = normal; vClay = skin.w;' : 'vRim = rim / 16.0;'}
            ${solid ? `if (make.w == ${DETAIL.turntable}.0) vRim = vec4(0.0);` : ''}`);
    };
    material.onBeforeCompile = shader => {
        deform(shader, false);
        if (ghost) shader.uniforms.ghostColour = ghostUniform;
        shader.fragmentShader = `${plant ? `varying float vKin;${leafPars}uniform sampler2DArray leafReliefs;\n` : ''}varying vec4 vMake; varying vec4 vTint; varying vec3 vPlace; varying vec2 vTile; varying vec4 vRim; varying float vLift; ${clips ? 'varying vec3 vRest; varying vec3 vRestFace; varying float vClay;' : ''}\nuniform vec3 ghostColour;\n${surfacePars}${visionPars}${plant ? dryPars : ''}${occlusionPars}${skyPars}\n`
            + shader.fragmentShader
            .replace('#include <lights_fragment_maps>', skyFragment)
            .replace('#include <color_fragment>', `#include <color_fragment>
                int layer = int(vMake.x + 0.5);
                ${clips ? `
                // Sculpted parts are textured from the side they face in their resting pose.
                vec2 tileAt = vTile, tileX = dFdx(vTile), tileY = dFdy(vTile);
                if (vClay > 127.0) {
                    vec3 away = abs(vRestFace), restX = dFdx(vRest), restY = dFdy(vRest);
                    if (away.y > 0.8) { tileAt = vRest.xz; tileX = restX.xz; tileY = restY.xz; }
                    else if (away.x > away.z) { tileAt = vRest.zy; tileX = restX.zy; tileY = restY.zy; }
                    else { tileAt = vRest.xy; tileX = restX.xy; tileY = restY.xy; }
                }
                float tight = layerScale[layer] * FIGURE_GRAIN;
                vec4 surfaceTone = textureGrad(toneMap, vec3(tileAt * tight, float(layer)), tileX * tight, tileY * tight);
                vec4 surfaceRelief = textureGrad(reliefMap, vec3(tileAt * tight, float(layer)), tileX * tight, tileY * tight);` : `
                vec2 tileX = dFdx(vTile), tileY = dFdy(vTile), tile = vTile * layerScale[layer];
                ${plant ? `bool leafy = layer >= ${LEAVES}; float cover = 1.0, fat = leafFat(vTile); vec4 leaf = vec4(0.0);
                if (leafy) { layer -= ${LEAVES}; leaf = textureGrad(leafTones, vec3(vTile, float(layer)), tileX, tileY); cover = leaf.a * fat; cover = clamp((cover - 0.5) / max(fwidth(cover), 0.02) + 0.5, 0.0, 1.0); if (cover < 0.02) discard; }
                vec4 surfaceTone = leafy ? leaf : textureGrad(toneMap, vec3(tile, float(layer)), tileX * layerScale[layer], tileY * layerScale[layer]);
                vec4 surfaceRelief = leafy ? textureGrad(leafReliefs, vec3(vTile, float(layer)), tileX, tileY) : textureGrad(reliefMap, vec3(tile, float(layer)), tileX * layerScale[layer], tileY * layerScale[layer]);
                // No two plants are quite the same green.
                if (leafy) diffuseColor.rgb *= mix(vec3(0.84, 0.9, 0.86), vec3(1.14, 1.06, 0.92), vKin);` : `
                vec4 surfaceTone = texture(toneMap, vec3(tile, float(layer)));
                vec4 surfaceRelief = texture(reliefMap, vec3(tile, float(layer)));`}`}
                ${solid ? `float clock = ${animate ? 'time' : '0.0'};
                ${finishSurface}` : ''}
                diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb * (${clips ? '0.1 + dot(diffuseColor.rgb, vec3(0.36))' : solid ? '0.33 + dot(diffuseColor.rgb, vec3(0.28))' : '0.55 + dot(diffuseColor.rgb, vec3(0.6))'}), vMake.z / 255.0);
                diffuseColor.rgb *= surfaceTone.rgb * ${TONE_LEVEL.toFixed(4)} * mix(0.5, 1.0, surfaceRelief.a);
                vec2 rimEdge = vec2(0.0);
                ${clips || plant ? '' : `
                // Weather: broad stains, streaks down the walls, damp earth at the foot, worn edges.
                float stain = mistNoise(vTile * 0.013 + 3.7) * 0.6 + mistNoise(vec2(vTile.x * 0.09, vTile.y * 0.017)) * 0.4;
                diffuseColor.rgb *= 0.8 + stain * 0.4;
                bool stone = (layer >= ${LAYER.masonry} && layer <= ${LAYER.adobe}) || layer == ${LAYER.limestone};
                if (stone || layer == ${LAYER.slate} || layer == ${LAYER.scales} || layer == ${LAYER.tile}) {
                    // Weather gathers in the joints. Under a cornice the wall stays in shade.
                    float age = smoothstep(0.46, 0.82, stain + (0.53 - surfaceTone.a) * 0.27);
                    diffuseColor.rgb *= mix(vec3(1.0), stone ? vec3(0.68, 0.69, 0.59) : vec3(0.68, 0.76, 0.78), age);
                    if (stone && vRim.w > 24.0 && abs((vNormal * mat3(viewMatrix)).y) < 0.97) {
                        diffuseColor.rgb *= 0.66 + 0.34 * smoothstep(0.0, 14.0, vRim.w - vRim.y);
                    }
                }
                float damp = (1.0 - smoothstep(-2.0, 34.0, vLift + (mistNoise(vTile * 0.06) - 0.5) * 34.0)) * (1.0 - vMake.y / 255.0);
                diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.55, 0.42), damp * (0.45 + surfaceTone.a * 0.4));
                if (vRim.z <= 0.0 && layer == ${LAYER.gravel} && vLift < mistNoise(vPlace.xz / 9.0) * 6.5 + surfaceTone.a * 3.0 - 2.0) discard;       // heaps peter out
                if (vRim.z > 0.0 && !pane && !water) {
                    // Yards are laid by hand: their edges break up into the ground.
                    if (vLift < 4.5 && min(vRim.z, vRim.w) > 40.0 && (layer == ${LAYER.dirt} || layer == ${LAYER.gravel} || layer == ${LAYER.cobble} || layer == ${LAYER.turf})) {
                        float ragged = min(min(vRim.x, vRim.z - vRim.x), min(vRim.y, vRim.w - vRim.y));
                        if (ragged < mistNoise(vPlace.xz / 17.0) * 20.0 + surfaceTone.a * 9.0 - 5.0) discard;
                    }
                    vec2 near = min(vRim.xy, vRim.zw - vRim.xy), side = step(vRim.zw * 0.5, vRim.xy) * 2.0 - 1.0;
                    float width = min(1.7, 0.2 * min(vRim.z, vRim.w));
                    rimEdge = clamp(1.0 - near / width, 0.0, 1.0) * side;
                    float worn = max(abs(rimEdge.x), abs(rimEdge.y)) * smoothstep(0.3, 0.62, surfaceTone.a * 0.6 + mistNoise(vTile * 0.22) * 0.5);
                    diffuseColor.rgb *= 1.0 + worn * 0.42;
                }`}
                ${clips || plant ? '' : `
                // Damage: soot first, then charred patches that eat their way out with glowing edges.
                float embers = 0.0;
                if (vTint.a > 0.12) {
                    vec2 sootAt = vPlace.xz + vec2(vPlace.y * 0.8, -vPlace.y * 0.6);
                    float burnt = mistNoise(sootAt * 0.023 + 4.0) * 0.56 + mistNoise(sootAt * 0.075 - 9.0) * 0.28 + mistNoise(sootAt * 0.24) * 0.1 + surfaceTone.a * 0.12 + smoothstep(10.0, 130.0, vLift) * 0.12 - 0.07, front = 1.0 - vTint.a * 0.55;
                    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.31, 0.25), smoothstep(front - 0.2, front, burnt));
                    float charred = smoothstep(front, front + 0.05, burnt);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.01) + surfaceTone.a * 0.02, charred * 0.94);
                    embers = smoothstep(0.02, 0.0, abs(burnt - front - 0.03)) * smoothstep(0.3, 0.55, vTint.a) * smoothstep(0.56, 0.82, mistNoise(sootAt * 0.11 + time * 0.3)) * smoothstep(6.0, 22.0, vLift) * (1.0 - smoothstep(0.0, 0.1, vMake.y / 255.0));
                }`}
                ${plant ? 'diffuseColor.rgb = parched(diffuseColor.rgb, dryAt(vPlace.xz)); diffuseColor.a = cover;' : ''}`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * surfaceRelief.b;')
            .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${plant ? '!leafy && ' : ''}((layer >= ${LAYER.mail} && layer <= ${LAYER.iron}) || layer == ${LAYER.bronze}) ? 0.6 : 0.0;`)
            .replace('#include <normal_fragment_begin>', plant ? '#include <normal_fragment_begin>\nif (leafy) normal = normalize(vNormal);' : '#include <normal_fragment_begin>')
            .replace('#include <normal_fragment_maps>', `
                {
                    vec3 bump = surfaceRelief.xyz * 2.0 - 1.0; bump.z = sqrt(max(0.05, 1.0 - dot(bump.xy, bump.xy)));
                    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
                    ${animate ? 'if (cloth) normal = normalize(cross(q0, q1));  // follow the folds as the wind changes' : ''}
                    vec2 st0 = tileX, st1 = tileY;
                    vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
                    vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
                    float det = max(dot(T, T), dot(B, B)), scale = det == 0.0 ? 0.0 : inversesqrt(det);
                    vec3 flat0 = normal;
                    normal = normalize(T * (bump.x * scale) + B * (bump.y * scale) + normal * bump.z);
                    if (rimEdge != vec2(0.0)) {
                        vec2 r0 = dFdx(vRim.xy), r1 = dFdy(vRim.xy);
                        vec3 S = cross(q1, flat0) * r0.x + cross(flat0, q0) * r1.x, U = cross(q1, flat0) * r0.y + cross(flat0, q0) * r1.y;
                        normal = normalize(normal + (normalize(S + 1e-6) * rimEdge.x + normalize(U + 1e-6) * rimEdge.y) * 0.75);
                    }
                }`)
            .replace('#include <aomap_fragment>', clips ? occlusionFragment + `
                float tucked = vMake.w / 255.0;
                reflectedLight.indirectDiffuse *= tucked; reflectedLight.indirectSpecular *= tucked; reflectedLight.directDiffuse *= mix(0.55, 1.0, tucked); reflectedLight.directSpecular *= tucked;` : plant ? `if (leafy) {
                    // Light soaks through leaves; the crown shades itself gently.
                    #if NUM_DIR_LIGHTS > 0
                        float through = dot(normal, directionalLights[0].direction);
                        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.36, 0.34, 0.12) * RECIPROCAL_PI * smoothstep(-0.9, 0.7, through);
                    #endif
                    float contact = mix(1.0, contactShade(), 0.55); reflectedLight.indirectDiffuse *= contact; reflectedLight.directDiffuse *= mix(1.0, contact, 0.4); reflectedLight.indirectSpecular *= 0.35; reflectedLight.directSpecular *= 0.4;
                } else { ${occlusionFragment} }` : occlusionFragment)
            .replace('#include <emissivemap_fragment>', `
                float glow = ${solid && !animate ? '0.0' : 'vMake.y / 255.0'};
                ${solid ? finishLight : 'totalEmissiveRadiance += diffuseColor.rgb * glow * 2.6;'}
                ${clips || plant ? '' : 'totalEmissiveRadiance += vec3(1.1, 0.2, 0.02) * embers;'}${clips ? 'totalEmissiveRadiance += vec3(1.0, 0.42, 0.26) * vTint.a;      // the blink of a blow' : ''}`)
            .replace('#include <opaque_fragment>', ghost ? 'outgoingLight = mix(outgoingLight, ghostColour, 0.6); diffuseColor.a = 0.62;\n#include <opaque_fragment>' : `
                outgoingLight = applyVision(outgoingLight, vPlace);
                #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'model:' + variant;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: plant ? THREE.DoubleSide : THREE.FrontSide });
    depth.onBeforeCompile = shader => deform(shader, true);
    depth.customProgramCacheKey = () => 'modelDepth:' + variant;
    material.userData.depth = depth;
    return material;
}

// The sky as a table: across, how rough the surface; up, how high it looks. Every entry is the
// mean of the gradient over the directions such a surface gathers light from.
const ROUGH = 16, UP = 64;
export function skyTable({ zenith, horizon, ground }) {
    const [top, rim, low] = [zenith, horizon, ground].map(hex => new THREE.Color(hex)), half = THREE.DataUtils.toHalfFloat, data = new Uint16Array(ROUGH * UP * 4), tone = [0, 0, 0];
    const sky = (h, k) => { const to = h > 0 ? top : low, t = h > 0 ? h ** 0.55 : (-h) ** 0.35; tone[0] += (rim.r + (to.r - rim.r) * t) * k; tone[1] += (rim.g + (to.g - rim.g) * t) * k; tone[2] += (rim.b + (to.b - rim.b) * t) * k; };
    for (let r = 0; r < ROUGH; r++) {
        const a = Math.max(0.0005, (r / (ROUGH - 1)) ** 4), rays = [];
        // Directions a rough mirror (GGX) sends light to, each with its share; the roughest column is the plain cosine of matt surfaces.
        for (let i = 0; i < 24; i++) for (let k = 0; k < 8; k++) {
            const u = (i + 0.5) / 24, turn = (k + 0.5) / 8 * Math.PI;
            if (r === ROUGH - 1) { rays.push([Math.sqrt(1 - u), Math.sqrt(u) * Math.cos(turn), 1]); continue; }
            const c2 = (1 - u) / (1 + (a - 1) * u), z = 2 * c2 - 1;
            if (z > 0) rays.push([z, 2 * Math.sqrt(c2 * (1 - c2)) * Math.cos(turn), z]);
        }
        for (let y = 0; y < UP; y++) {
            const up = y / (UP - 1) * 2 - 1, side = Math.sqrt(1 - up * up); let all = 0; tone.fill(0);
            for (const [z, x, share] of rays) { sky(up * z + side * x, share); all += share; }
            const o = (y * ROUGH + r) * 4; for (let c = 0; c < 3; c++) data[o + c] = half(tone[c] / all); data[o + 3] = half(1);
        }
    }
    const table = new THREE.DataTexture(data, ROUGH, UP, THREE.RGBAFormat, THREE.HalfFloatType);
    return Object.assign(table, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
}
