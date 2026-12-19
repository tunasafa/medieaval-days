import * as THREE from '../../vendor/three/three.module.min.js';
import { surfaceTextures, layerScale, LAYER } from './surfaces.mjs';

// Uniforms shared by every material on the battlefield.
export const shared = {
    worldVision: { value: null },
    worldSize: { value: new THREE.Vector2(16000, 16000) },
    worldRadius: { value: 8000 },
    mist: { value: new THREE.Color(0x1b2428) },
    time: { value: 0 },
    wind: { value: new THREE.Vector2(1, 0.35) },
    cloudShade: { value: 0.16 },
    toneMap: { value: null },
    reliefMap: { value: null },
    layerScale: { value: layerScale }
};

export function prepareShading(renderer) {
    const { tone, relief } = surfaceTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    shared.toneMap.value = tone;
    shared.reliefMap.value = relief;
}

export const visionPars = /* glsl */`
    uniform sampler2D worldVision;
    uniform vec2 worldSize;
    uniform float worldRadius;
    uniform vec3 mist;
    uniform float time;
    uniform float cloudShade;
    float mistNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)),
            dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + vec2(1, 1), vec2(127.1, 311.7)))) * 43758.5453);
        return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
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
        float grey = dot(light, vec3(0.3, 0.55, 0.15));
        light = mix(mix(vec3(grey), light, 0.45) * vec3(0.42, 0.46, 0.5), light, visible);
        vec3 fog = mist * (0.86 + curl * 0.5);
        float rim = smoothstep(worldRadius - 90.0, worldRadius + 420.0, distance(place.xz, worldSize * 0.5));
        return mix(mix(fog, light, explored), mist, rim);
    }
`;

const surfacePars = /* glsl */`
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
`;

const sway = /* glsl */`
    vec3 swayed(vec3 p, float amount, vec3 root) {
        float gust = sin(time * 1.3 + root.x * 0.011 + root.z * 0.014) * 0.6 + sin(time * 2.9 + root.x * 0.03 - root.z * 0.02) * 0.25 + 0.3;
        p.xz += wind * gust * amount * amount * 0.0011 + wind.yx * sin(time * 4.0 + p.x * 0.14 + p.y * 0.1 + root.x) * amount * 0.006;
        return p;
    }
`;

// Opaque material for buildings, props, plants and figures. Per vertex:
// color   the base colour
// make    surface layer, glow, team colour share, bone or sway weight
// Per instance: tint = team colour and a 0..1 wear value.
export function modelMaterial({ clips = null, plant = false, ghost = false, cut = false } = {}) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.75,
        side: plant ? THREE.DoubleSide : THREE.FrontSide, transparent: ghost, depthWrite: !ghost });
    const variant = (clips ? 'clips' : plant ? 'plant' : 'solid') + (ghost ? 'ghost' : '') + (cut ? 'cut' : '');
    const clipUniform = { value: clips };
    const ghostUniform = material.userData.ghost = { value: new THREE.Color(0xade396) };
    const deform = (shader, depthOnly) => {
        attachShared(shader);
        if (clips) shader.uniforms.clipMap = clipUniform;
        shader.vertexShader = `attribute vec4 make;\nattribute vec4 tint;\n${cut ? 'attribute vec4 pose; varying vec2 vCut;' : ''}\n${depthOnly ? '' : `varying vec4 vMake; varying vec4 vTint; varying vec3 vPlace; varying vec2 vTile;`}
            uniform float time; uniform vec2 wind;\n${clips ? skinning : ''}${sway}\n` + shader.vertexShader
            .replace('#include <beginnormal_vertex>', clips
                ? 'mat4 bone = clipMatrix(make.w); vec3 objectNormal = mat3(bone) * normal;' : 'vec3 objectNormal = normal;')
            .replace('#include <begin_vertex>', `vec3 transformed = position;
                ${clips ? `${depthOnly ? 'mat4 bone = clipMatrix(make.w);' : ''} transformed = (bone * vec4(position, 1.0)).xyz;` : ''}
                ${plant ? `#ifdef USE_INSTANCING
                    transformed = swayed(transformed, make.w, instanceMatrix[3].xyz);
                #endif` : ''}
                ${cut ? 'vCut = vec2(position.y + sin(position.x * 0.21) * 4.0 + sin(position.z * 0.17) * 4.0, pose.x);' : ''}`);
        if (cut) shader.fragmentShader = 'varying vec2 vCut;\n' + shader.fragmentShader.replace('void main() {', 'void main() { if (vCut.x > vCut.y) discard;');
        if (!depthOnly) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            vec4 placed = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                placed = instanceMatrix * placed;
            #endif
            vPlace = (modelMatrix * placed).xyz;
            vMake = make; vTint = tint; vTile = uv;`);
    };
    material.onBeforeCompile = shader => {
        deform(shader, false);
        if (ghost) shader.uniforms.ghostColour = ghostUniform;
        shader.fragmentShader = `varying vec4 vMake; varying vec4 vTint; varying vec3 vPlace; varying vec2 vTile;\nuniform vec3 ghostColour;\n${surfacePars}${visionPars}\n`
            + shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
                float layer = floor(vMake.x + 0.5);
                vec2 tile = vTile * layerScale[int(layer)];
                vec4 surfaceTone = texture(toneMap, vec3(tile, layer));
                vec4 surfaceRelief = texture(reliefMap, vec3(tile, layer));
                diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb * (0.55 + dot(diffuseColor.rgb, vec3(0.6))), vMake.z / 255.0);
                diffuseColor.rgb *= surfaceTone.rgb * 2.0 * mix(0.62, 1.0, surfaceRelief.a);
                diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.38, 0.36), vTint.a * smoothstep(0.35, 0.75, surfaceTone.a + mistNoise(vPlace.xz * 0.05 + vPlace.y * 0.04) * 0.5));`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * surfaceRelief.b;')
            .replace('#include <metalnessmap_fragment>', `float metalnessFactor = layer == ${LAYER.metal}.0 || layer == ${LAYER.scale}.0 ? 0.55 : 0.0;`)
            .replace('#include <normal_fragment_maps>', `
                {
                    vec3 bump = surfaceRelief.xyz * 2.0 - 1.0; bump.z = sqrt(max(0.05, 1.0 - dot(bump.xy, bump.xy)));
                    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
                    vec2 st0 = dFdx(vTile), st1 = dFdy(vTile);
                    vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
                    vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
                    float det = max(dot(T, T), dot(B, B)), scale = det == 0.0 ? 0.0 : inversesqrt(det);
                    normal = normalize(T * (bump.x * scale) + B * (bump.y * scale) + normal * bump.z);
                }`)
            .replace('#include <emissivemap_fragment>', `
                float glow = vMake.y / 255.0;
                totalEmissiveRadiance += diffuseColor.rgb * glow * (2.6 + 0.7 * sin(time * 7.0 + vPlace.x * 0.3) * sin(time * 4.3 + vPlace.z * 0.21));`)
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

// A small painted sky gives metal, water and shaded walls something to reflect.
export function skyEnvironment(renderer, { zenith, horizon, ground }) {
    const sky = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { zenith: { value: new THREE.Color(zenith) }, horizon: { value: new THREE.Color(horizon) }, earth: { value: new THREE.Color(ground) } },
        vertexShader: 'varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 zenith, horizon, earth; varying vec3 vDirection;
            void main() { float h = normalize(vDirection).y;
                gl_FragColor = vec4(h > 0.0 ? mix(horizon, zenith, pow(h, 0.55)) : mix(horizon, earth, pow(-h, 0.35)), 1.0); }`
    }));
    sky.add(dome);
    const generator = new THREE.PMREMGenerator(renderer);
    const { texture } = generator.fromScene(sky, 0.04);
    generator.dispose();
    dome.geometry.dispose();
    dome.material.dispose();
    return texture;
}
