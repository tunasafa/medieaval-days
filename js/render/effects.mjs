import * as THREE from '../../vendor/three/three.module.min.js';
import { Form } from './shapes.mjs';
import { shared, visionPars, VISION, modelMaterial } from './shading.mjs';
import { forgetAfterUpload } from './surfaces.mjs';

// Fire, smoke, dust, spray, sparks, flying debris, shots and the marks they leave.
// Fire and explosions play film strips of a simulated gas, smoke is a set of clouds
// lit by the sun (scripts/bake-effects.mjs). All sprites share one draw call.

const SPRITES = 4600, CHIPS = 460, MARKS = 220, STUCK = 180;
const PUFF = 0, FIRE = 1, BURST = 2, SPARK = 3, DROP = 4, GLOW = 5, MOTE = 6, STREAK = 7;
const SCORCH = 0, CRATER = 1, FOAM = 2, RIPPLE = 3, HALO = 4, STAIN = 5;
// Dust has the colour of the soil it comes from.
const SOIL = { temperate: 0xa8936d, canyon: 0xc58e5e, alpine: 0xdde5ee, coast: 0xcbb98c, desert: 0xdcc08c, moor: 0x8d8068, highland: 0x9c8e6c, volcanic: 0x5a524c, ruins: 0xa89470, autumn: 0x9a7a52, fjord: 0x8a8270, mediterranean: 0xc8a878, farmland: 0xa8936d };
const { sin, cos, PI, min, max, random: chance, hypot, exp, floor } = Math;
const random = (a, b) => a + chance() * (b - a), smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------- film strips
const strips = [['fire', 0, 0], ['burst-heat', 0, 1], ['burst-smoke', 0, 2], ['puff-thick', 1, 0], ['puff-light', 1, 1]];
const films = { value: null };
async function loadFilms() {
    const size = 1024, data = new Uint8Array(size * size * 8), sheet = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); sheet.canvas.width = sheet.canvas.height = size;
    const pictures = await Promise.all(strips.map(([name]) => fetch(new URL(`../../assets/effects/${name}.webp`, import.meta.url)).then(r => r.ok ? r.blob() : Promise.reject(new Error(name))).then(createImageBitmap)));
    pictures.forEach((picture, i) => { sheet.drawImage(picture, 0, 0, size, size); picture.close(); const from = sheet.getImageData(0, 0, size, size).data, [, layer, channel] = strips[i]; for (let k = 0; k < from.length; k += 4) data[layer * size * size * 4 + k + channel] = from[k]; });
    const texture = new THREE.DataArrayTexture(data, size, size, 2);
    Object.assign(texture, { format: THREE.RGBAFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
    forgetAfterUpload(texture);
    films.value = texture;
}
if (globalThis.document && location.protocol !== 'file:') loadFilms().catch(error => console.warn('Effect films did not load', error));
// After a graphics card reset: the films were dropped from memory once uploaded, so fetch them again.
export const reloadFilms = () => loadFilms().catch(error => console.warn('Effect films did not load', error));

const vertexShader = /* glsl */`
    attribute vec4 spot, look, paint, aim;
    varying vec2 vUvs; varying vec4 vPaint, vLook, vAim; varying vec3 vPlace;
    void main() {
        vUvs = position.xy * 2.0; vPaint = paint; vLook = look; vAim = aim; vPlace = spot.xyz;
        vec4 view = viewMatrix * vec4(spot.xyz, 1.0);
        if (look.x > 2.5 && look.x < 4.5 || look.x > 6.5) {
            // Drawn out along its flight
            vec4 tail = viewMatrix * vec4(spot.xyz - aim.xyz, 1.0);
            vec2 along = view.xy - tail.xy; float l = length(along); along = l > 0.001 ? along / l : vec2(0.0, 1.0);
            view = mix(tail, view, position.y + 0.5);
            view.xy += (along * position.y + vec2(-along.y, along.x) * position.x) * spot.w; view.z += 4.0;
        } else {
            float c = cos(look.z), s = sin(look.z);
            vec2 at = position.xy; if (look.x > 0.5 && look.x < 1.5) at.y += 0.4;       // a fire stands on its foot
            view.xy += mat2(c, s, -s, c) * (at * vec2(look.w, 1.0)) * spot.w; view.z += spot.w * 0.3;
        }
        gl_Position = projectionMatrix * view;
    }`;
const fragmentShader = /* glsl */`
    precision highp sampler2DArray;
    varying vec2 vUvs; varying vec4 vPaint, vLook, vAim; varying vec3 vPlace;
    uniform sampler2DArray films; uniform sampler2D depthMap; uniform vec3 occlusionFrame, sunTone, shadeTone;
    ${visionPars}
    vec2 cell(vec2 at, float i, float n) { return (vec2(mod(i, n), floor(i / n)) + vec2(at.x, 1.0 - at.y)) / n; }
    vec3 flameTone(float h) {
        vec3 c = mix(vec3(0.42, 0.03, 0.005), vec3(1.0, 0.2, 0.02), smoothstep(0.06, 0.34, h));
        c = mix(c, vec3(1.15, 0.55, 0.1), smoothstep(0.3, 0.62, h));
        return mix(c, vec3(1.3, 1.05, 0.55), smoothstep(0.6, 0.95, h));
    }
    void main() {
        float kind = vLook.x, seed = vLook.y, d = length(vUvs), a = 0.0, cover = 1.0; vec3 colour = vPaint.rgb; vec2 at = vUvs * 0.5 + 0.5; bool bright = true;
        if (kind < 0.5) {
            at += (vec2(mistNoise(at * 3.0 + seed * 31.0 + time * 0.35), mistNoise(at * 3.0 - seed * 17.0 - time * 0.3)) - 0.5) * 0.07;
            vec4 cloud = texture(films, vec3(cell(at, floor(seed * 15.99), 4.0), 1.0));
            a = smoothstep(vAim.x, vAim.x + 0.62, cloud.r); bright = false;
            colour *= mix(shadeTone, sunTone, cloud.g);
            // Fire inside the cloud: yellow folds while it is fresh, then a red glow from below
            float hot = vAim.y * (0.3 + cloud.r * 0.45) * (0.55 + (1.0 - cloud.g) * 0.75 + mistNoise(vUvs * 2.4 + seed * 40.0) * 0.3);
            colour = mix(colour, flameTone(clamp(hot, 0.0, 1.0)) * 1.25, smoothstep(0.1, 0.55, hot)) + vec3(1.0, 0.3, 0.05) * min(vAim.y, 0.6) * (0.2 + smoothstep(0.4, -0.7, vUvs.y)) * cloud.r * 0.8;
        } else if (kind < 1.5) {
            float frame = mod(time * 27.0 + seed * 64.0, 64.0);
            float h = mix(texture(films, vec3(cell(at, floor(frame), 8.0), 0.0)).r, texture(films, vec3(cell(at, mod(floor(frame) + 1.0, 64.0), 8.0), 0.0)).r, fract(frame)) * vAim.x;
            a = smoothstep(0.03, 0.42, h); colour *= flameTone(h * 1.08); cover = 0.62;
        } else if (kind < 2.5) {
            float frame = min(vAim.w * 63.0, 62.0), f = floor(frame);
            vec4 now = mix(texture(films, vec3(cell(at, f, 8.0), 0.0)), texture(films, vec3(cell(at, f + 1.0, 8.0), 0.0)), frame - f);
            float behind = texture(films, vec3(cell(clamp(at + vec2(-0.035, 0.04), 0.0, 1.0), f, 8.0), 0.0)).b;
            float lit = clamp(0.55 + (now.b - behind) * 1.6 + vUvs.y * 0.2, 0.0, 1.0), heat = now.g * vAim.x * (0.5 + lit * 0.4 + mistNoise(vUvs * 5.0 + seed * 20.0) * 0.4) * (1.0 - smoothstep(0.12, 0.6, vAim.w) * 0.75);
            a = max(smoothstep(0.02, 0.5, now.b), smoothstep(0.04, 0.35, heat)); a *= 1.0 - smoothstep(0.7, 1.0, vAim.w);
            colour = colour * mix(shadeTone, sunTone, lit) + flameTone(heat) * smoothstep(0.03, 0.3, heat) * 1.5; cover = 0.9;
        } else if (kind < 3.5) { float edge = 1.0 - vUvs.x * vUvs.x; a = edge * edge * smoothstep(-1.0, 0.7, vUvs.y) * smoothstep(1.0, 0.8, vUvs.y); cover = 0.15; }
        else if (kind < 4.5) { float body = 0.35 + 0.65 * smoothstep(-1.0, 0.6, vUvs.y); a = smoothstep(body, body * 0.35, abs(vUvs.x)) * smoothstep(-1.0, 0.0, vUvs.y) * smoothstep(1.0, 0.75, vUvs.y); bright = false; }
        else if (kind < 5.5) { a = exp(-d * d * 3.6) - 0.027; cover = 0.0; }
        else if (kind < 6.5) { a = smoothstep(1.0, 0.25, d); cover = vAim.x; bright = cover < 0.5; }
        else { a = smoothstep(1.0, 0.1, abs(vUvs.x)) * (vUvs.y * 0.5 + 0.5); bright = false; cover = 0.5; }
        a *= vPaint.a;
        if (occlusionFrame.z > 0.0 && (kind < 2.5 || kind > 4.5 && kind < 5.5)) {
            // Clouds melt into walls and ground instead of being cut by them.
            float gap = (texture2D(depthMap, gl_FragCoord.xy / occlusionFrame.xy).r - gl_FragCoord.z) * 31999.0;
            a *= clamp(gap / vAim.z, 0.0, 1.0);
        }
        if (a < 0.004) discard;
        gl_FragColor = vec4(bright ? colour * smoothstep(0.5, 0.7, texture2D(worldVision, vPlace.xz / worldSize).r) : applyVision(colour, vPlace), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
    }`;

// Flat marks on the ground and on the water
const markVertex = /* glsl */`
    attribute vec4 mark; varying vec2 vUvs; varying vec4 vMark; varying vec3 vPlace;
    void main() { vUvs = position.xz * 2.0; vMark = mark; vec4 p = instanceMatrix * vec4(position, 1.0); vPlace = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const markFragment = /* glsl */`
    varying vec2 vUvs; varying vec4 vMark; varying vec3 vPlace; uniform vec3 soil;
    ${visionPars}
    void main() {
        float kind = vMark.x, age = vMark.y, seed = vMark.z * 40.0, d = length(vUvs), a = 0.0, angle = atan(vUvs.y, vUvs.x); vec3 colour = vec3(0.0);
        float n = mistNoise(vUvs * 3.0 + seed) * 0.6 + mistNoise(vUvs * 8.0 - seed) * 0.4, rays = mistNoise(vec2(angle * 4.0 + seed, d * 1.3)) * 0.6 + mistNoise(vec2(angle * 9.0 - seed, d * 2.0)) * 0.4;
        if (kind < 0.5) {
            a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.7 + (rays - 0.5) * 0.7) * 0.86;
            colour = mix(vec3(0.016, 0.014, 0.013), vec3(0.06, 0.055, 0.05), smoothstep(0.45, 0.8, n));
            float ember = smoothstep(0.7, 0.86, mistNoise(vUvs * 34.0 + seed + time * 0.15) * 0.8 + mistNoise(vUvs * 11.0) * 0.2) * smoothstep(0.22, 0.02, age) * smoothstep(0.7, 0.1, d);
            colour += vec3(1.3, 0.28, 0.03) * ember; a *= 1.0 - smoothstep(0.6, 1.0, age);
        } else if (kind < 1.5) {
            float hole = smoothstep(0.42, 0.12, d + (n - 0.5) * 0.25), thrown = smoothstep(1.0, 0.3, d + (rays - 0.5) * 1.1);
            a = max(hole * 0.8, thrown * 0.6) * (1.0 - smoothstep(0.6, 1.0, age)); colour = soil * mix(0.34 + n * 0.3, 0.1, hole);
        } else if (kind < 2.5) {
            float lace = mistNoise(vUvs * 5.0 + seed + time * 0.2) * 0.55 + mistNoise(vUvs * 13.0 - time * 0.25) * 0.45;
            a = smoothstep(0.36 + age * 0.45, 0.68 + age * 0.42, lace + (1.0 - d) * 0.42) * smoothstep(1.0, 0.7, d) * (1.0 - age) * 0.9; colour = vec3(0.8, 0.87, 0.87);
        } else if (kind < 3.5) {
            float ring = 0.0; for (int i = 0; i < 3; i++) { float r = 0.95 - float(i) * 0.2; ring += smoothstep(0.085, 0.0, abs(d + (n - 0.5) * 0.11 - r)) * (1.0 - float(i) * 0.28); }
            a = ring * smoothstep(0.34, 0.66, mistNoise(vUvs * 9.0 + seed) * 0.6 + n * 0.4) * pow(1.0 - age, 1.6) * 0.42; colour = vec3(0.8, 0.88, 0.88);
        } else if (kind > 4.5) {
            a = smoothstep(0.75, 0.35, d + (n - 0.5) * 0.8 + (rays - 0.5) * 0.5) * (1.0 - smoothstep(0.5, 1.0, age)) * 0.7; colour = mix(vec3(0.07, 0.008, 0.006), soil * 0.16, 0.45);
        } else {
            a = (smoothstep(0.12, 0.0, abs(d - 0.86)) + smoothstep(0.86, 0.2, d) * 0.12) * (1.0 - age); colour = vec3(1.1, 0.78, 0.28);
        }
        a *= vMark.w; if (a < 0.006) discard;
        gl_FragColor = vec4(applyVision(colour, vPlace), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }`;

export class Effects {
    constructor(scene) {
        Object.assign(this, { scene, sprites: [], still: [], chips: [], marks: [], stuck: [], bolts: [], tint: new THREE.Color(), flying: new Map(), now: 0, soil: new THREE.Color(SOIL.temperate), climate: 'temperate', view: new THREE.Vector3(0, 1, 0) });
        const world = VISION, common = () => Object.fromEntries(world.map(name => [name, shared[name]]));
        const quad = new THREE.InstancedBufferGeometry();
        quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        quad.setIndex([0, 1, 2, 0, 2, 3]);
        for (const name of ['spot', 'look', 'paint', 'aim']) quad.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4), 4).setUsage(THREE.DynamicDrawUsage));
        // Premultiplied colour lets glowing and solid sprites mix in one batch.
        this.mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { ...common(), films, depthMap: shared.depthMap, occlusionFrame: shared.occlusionFrame, sunTone: { value: new THREE.Color(1.2, 1.14, 1.02) }, shadeTone: { value: new THREE.Color(0.4, 0.44, 0.52) } },
            vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 5;
        scene.add(this.mesh);

        const flat = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
        flat.setAttribute('mark', new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4).setUsage(THREE.DynamicDrawUsage));
        this.markMesh = new THREE.InstancedMesh(flat, new THREE.ShaderMaterial({ uniforms: { ...common(), soil: { value: this.soil } }, vertexShader: markVertex, fragmentShader: markFragment, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -40 }), MARKS);
        Object.assign(this.markMesh, { count: 0, frustumCulled: false, renderOrder: 2.4 });
        scene.add(this.markMesh);

        this.solid = modelMaterial();
        // Broken masonry and splintered beams
        const lump = new Form(3); lump.use(0xffffff, 'rock').ball(0, 0, 0, 0.62, { seg: 6, rings: 4, lump: 0.3, flat: true });
        const splinter = new Form(4); splinter.use(0xffffff, 'planks').box(0, -0.17, 0, 1.3, 0.34, 0.42, { taper: 0.7 });
        this.chipMeshes = [lump, splinter].map(form => { const mesh = this.batch(form.finish(), CHIPS); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHIPS * 3), 3); return mesh; });
        this.shots = {};
        for (const kind of ['arrow', 'bolt', 'ballista_bolt', 'javelin', 'catapult_stone', 'pitch_pot', 'naval_bomb']) this.shots[kind] = this.batch(shotModel(kind), 420);
        this.dummy = new THREE.Object3D();
        this.ahead = new THREE.Vector3(0, 0, 1);
        this.direction = new THREE.Vector3();
        this.colour = new THREE.Color();
    }

    // Light and dust of the map that is being played
    settle(climate, weather) {
        Object.assign(this, { climate, marks: [], stuck: [], sprites: [], chips: [] }); this.soil.set(SOIL[climate] || SOIL.temperate);
        const sun = this.colour.set(weather.sun), { sunTone, shadeTone } = this.mesh.material.uniforms; sunTone.value.setRGB(sun.r, sun.g, sun.b).multiplyScalar(0.55 + weather.power * 0.2);
        const sky = this.colour.set(weather.sky); shadeTone.value.setRGB(sky.r, sky.g, sky.b).multiplyScalar(0.44 + weather.ambient * 0.1);
    }

    batch(geometry, capacity) {
        geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(4), 4, false, capacity));
        const mesh = new THREE.InstancedMesh(geometry, this.solid, capacity);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.customDepthMaterial = this.solid.userData.depth;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(mesh);
        return mesh;
    }

    // ------------------------------------------------------------- building blocks
    make(kind, x, y, z, { vx = 0, vy = 0, vz = 0, life = 1, size = 10, grow = 0, colour = 0xffffff, alpha = 1, gravity = 0, drag = 0.6, spin = 0, wide = 1, fadeIn = 0.1, boost = 1, erode = 0, glow = 0, trail = 0, angle = null, seed = chance(), wind = 0, floor = false, front = 0 }) {
        const c = colour.isColor ? colour : this.colour.set(colour);
        return { kind, x, y, z, vx, vy, vz, life, age: 0, size, grow, r: c.r * boost, g: c.g * boost, b: c.b * boost, alpha, gravity, drag, angle: angle ?? (kind === PUFF ? random(-0.5, 0.5) : 0), spin, wide, fadeIn, erode, glow, trail, seed, wind, floor, front, k: 0 };
    }
    sprite(kind, x, y, z, options) { if (this.sprites.length >= SPRITES - 600) this.sprites.splice(0, 80); this.sprites.push(this.make(kind, x, y, z, options)); }
    // Shown for this frame only: the caller asks again for as long as it lasts.
    hold(kind, x, y, z, options) { if (this.still.length < 600) this.still.push(this.make(kind, x, y, z, { ...options, fadeIn: 0 })); }
    often(perSecond, delta) { const n = perSecond * delta; return floor(n) + (chance() < n % 1 ? 1 : 0); }

    chip(x, y, z, options) {
        if (this.chips.length >= CHIPS) this.chips.shift();
        const { vx = 0, vy = 0, vz = 0, life = 2.2, size = 4, colour = 0x9a9080, stretch = 1, wood = false, dusty = false } = options;
        this.colour.set(colour);
        this.chips.push({ x, y, z, vx, vy, vz, life, age: 0, size, stretch, wood, dusty, r: this.colour.r, g: this.colour.g, b: this.colour.b, ax: random(0, 6), ay: random(0, 6), sx: random(-9, 9), sy: random(-9, 9) });
    }

    mark(kind, x, z, size, { life = 20, strength = 1, grow = 0, y = null, angle = random(0, 6.28) } = {}) {
        if (this.marks.length >= MARKS) this.marks.shift();
        this.marks.push({ kind, x, z, y, size, grow, life, strength, age: 0, seed: chance(), angle });
    }

    ground(x, z) { return Terrain.elevation(x, z); }
    wet(x, z) { return !!Terrain.data.shore && Terrain.sample(Terrain.data.shore, x, z) < -6; }

    // ------------------------------------------------------------- smoke, fire, dust
    smoke(x, y, z, { size = 13, dark = 0.5, speed = 22, life = 3.4, alpha = 0.4, glow = 0, warm = 0.04 } = {}) {
        const tone = new THREE.Color(dark * (1 + warm), dark, dark * (1 - warm));
        this.sprite(PUFF, x, y, z, { vx: random(-4, 4), vy: speed * random(0.8, 1.25), vz: random(-4, 4), life: life * random(0.8, 1.25), size: size * random(1.1, 1.6), grow: size * 2.6, colour: tone, alpha: min(1, alpha * 1.5), drag: 0.12, spin: random(-0.16, 0.16), fadeIn: 0.16, erode: 0.62, glow, wind: 15 });
    }

    // Soft light caught in the air immediately about a lantern.
    lamplight(x, y, z, size, seed, violet) {
        const flicker = 0.86 + 0.08 * sin(this.now * 4.3 + seed) + 0.06 * sin(this.now * 7.4 - seed);
        this.hold(GLOW, x, y, z, { size, colour: violet ? 0xb374ff : 0xff9d42, alpha: 0.24 * flicker });
    }

    spray(x, y, z) {
        // Leave room for combat effects in a crowded scene.
        if (this.sprites.length >= SPRITES * 0.8 || this.marks.length >= MARKS * 0.8) return;
        this.drops(x, y, z, { count: 2, speed: 15, up: 60, size: 1.7 });
        this.mark(FOAM, x, z, 4, { life: 0.38, grow: 3.5, strength: 0.85, y: y + 0.32 });
        this.mark(RIPPLE, x, z, 4, { life: 0.52, grow: 8, strength: 1, y: y + 0.36 });
    }

    // A fire that keeps burning: call it every frame with the same seed.
    blaze(x, y, z, size, seed, delta, { smoke = true, glow = 1 } = {}) {
        const s = seed * 7.31 % 1, flicker = 0.86 + 0.14 * sin(this.now * 11 + seed * 9) * sin(this.now * 7.3 + seed * 5);
        this.hold(FIRE, x, y, z, { size: size * 2.5, wide: 0.92, erode: 1.05, seed: s, alpha: 1 });
        if (size > 10) this.hold(FIRE, x + (s - 0.5) * size * 0.9, y - size * 0.06, z + (0.5 - seed * 3.17 % 1) * size * 0.9, { size: size * 1.7, wide: 1.1, erode: 0.95, seed: (s + 0.43) % 1 });
        this.hold(GLOW, x, y + size * 0.3, z, { size: size * 4.6 * flicker, colour: 0xff6a1c, alpha: 0.3 * glow });
        for (let i = this.often(size * 0.1, delta); i--;) this.ember(x + random(-0.3, 0.3) * size, y + size * 0.5, z + random(-0.3, 0.3) * size);
        if (smoke) for (let i = this.often(2.4 + size * 0.05, delta); i--;) this.smoke(x + random(-0.35, 0.35) * size, y + size * 0.9, z + random(-0.35, 0.35) * size, { size: size * random(0.5, 0.85), dark: 0.05, speed: 40 + size * 0.5, life: 3.4, alpha: 0.4, glow: 0.4 });
    }

    // One lick of flame, for burning arrows and pots in flight
    flame(x, y, z, size = 16) { this.sprite(FIRE, x, y, z, { vy: size * 0.5, life: random(0.22, 0.4), size: size * 2.1, grow: -size * 1.1, erode: 1, wide: 0.9, fadeIn: 0.05 }); if (chance() < 0.25) this.ember(x, y, z); }

    ember(x, y, z) { this.sprite(SPARK, x, y, z, { vx: random(-12, 26), vy: random(30, 84), vz: random(-14, 16), life: random(0.7, 1.7), size: random(1.1, 2), colour: 0xff8a2c, boost: 2.4, drag: 0.5, trail: 0.05, wind: 18 }); }

    dust(x, z, { count = 4, size = 10, colour = this.soil, spread = 12, alpha = 0.4, lift = 12, life = 1 } = {}) {
        const y = this.ground(x, z);
        for (let i = 0; i < count; i++) this.sprite(PUFF, x + random(-spread, spread), y + size * 0.25, z + random(-spread, spread), { vx: random(-spread, spread) * 1.4, vy: random(0.4, 1.2) * lift, vz: random(-spread, spread) * 1.4, life: life * random(0.8, 1.5), size: size * random(1, 1.6), grow: size * 1.7, colour, alpha: min(1, alpha * 1.5), drag: 1.6, spin: random(-0.3, 0.3), erode: 0.66, wind: 9 });
    }

    // A wall of dust rolling out over the ground
    billow(x, z, radius, { count = 18, size = 26, colour = this.soil, speed = 120, alpha = 0.8, life = 1.7, late = 0.06 } = {}) {
        for (let i = 0; i < count; i++) { const a = (i + chance()) / count * 2 * PI, px = x + cos(a) * radius, pz = z + sin(a) * radius, s = speed * random(0.7, 1.25); this.sprite(PUFF, px, this.ground(px, pz) + size * 0.3, pz, { vx: cos(a) * s, vy: random(4, 18), vz: sin(a) * s, life: life * random(0.8, 1.3), size: size * random(0.9, 1.5), grow: size * 2.2, colour, alpha, drag: 2.6, spin: random(-0.3, 0.3), erode: 0.66, fadeIn: late, wind: 8 }); }
    }

    sparks(x, y, z, { count = 7, colour = 0xffc36a, speed = 100, flash = 15 } = {}) {
        for (let i = 0; i < count; i++) this.sprite(SPARK, x, y, z, { vx: random(-speed, speed), vy: random(0.1, 1.1) * speed, vz: random(-speed, speed), life: random(0.18, 0.46), size: random(1, 1.9), colour, boost: 3, gravity: 300, drag: 1, trail: 0.045, fadeIn: 0.01 });
        if (flash) this.sprite(GLOW, x, y, z, { life: 0.11, size: flash * 1.8, colour, boost: 1.2, alpha: 0.9, fadeIn: 0.01 });
    }

    debris(x, y, z, { count = 8, colour = 0x9a9080, speed = 100, size = 4, spread = 8, stretch = 1, wood = stretch > 1.3, dusty = false } = {}) {
        for (let i = 0; i < count; i++) this.chip(x + random(-spread, spread), y + random(0, spread), z + random(-spread, spread), { vx: random(-speed, speed), vy: random(0.4, 1.5) * speed, vz: random(-speed, speed), size: size * random(0.5, 1.4), colour, wood, dusty, stretch: random(1, stretch), life: random(1.4, 2.6) });
    }

    drops(x, y, z, { count = 8, speed = 60, up = 90, colour = 0xdfeeee, size = 2, alpha = 0.85, dx = 0, dz = 0 } = {}) {
        for (let i = 0; i < count; i++) { const a = random(0, 6.28), s = random(0.2, 1) * speed; this.sprite(DROP, x, y, z, { vx: cos(a) * s + dx, vy: random(0.4, 1.1) * up, vz: sin(a) * s + dz, life: random(0.4, 0.9), size: size * random(0.6, 1.3), colour, alpha, gravity: 320, drag: 0.2, trail: 0.05, fadeIn: 0.02, floor: true }); }
    }

    // ------------------------------------------------------------- water
    splash(x, z, size = 1) {
        this.drops(x, 2, z, { count: 34 * size, speed: 78 * size, up: 190 * size, size: 1.9 * size });
        for (let i = 0; i < 7 * size; i++) this.sprite(PUFF, x + random(-7, 7) * size, 4, z + random(-7, 7) * size, { vx: random(-16, 16), vy: random(40, 120) * size, vz: random(-16, 16), gravity: 150, life: random(0.6, 1), size: 15 * size, grow: 34 * size, colour: 0xe6f1f2, alpha: 0.85, erode: 0.7, drag: 0.8 });
        this.mark(FOAM, x, z, 60 * size, { life: 2.8, grow: 60 * size, y: 1.7 });
        this.ripple(x, z, 40 * size, 170 * size, 0.9);
    }
    ripple(x, z, size = 20, grow = 60, alpha = 0.6) { this.mark(RIPPLE, x, z, size * 1.4, { life: 2, grow, strength: alpha * 1.3, y: 1.7 }); }

    // ------------------------------------------------------------- blows and blasts
    // The bright arc of a blade
    swing(x, y, z, heading, reach = 24) {
        for (let i = 0; i < 9; i++) { const a = heading - 1 + i * 0.25; this.sprite(STREAK, x + sin(a) * reach, y + 8 - i * 1.6, z + cos(a) * reach, { life: 0.07 + i * 0.016, size: 4.4, colour: 0xfff6e2, alpha: 0.75, trail: 1, vx: cos(a) * 11, vy: -2, vz: -sin(a) * 11, drag: 0, fadeIn: 0.01 }); }
    }
    // Someone is hit: steel rings, dust jumps. Engines and ships lose splinters instead.
    struck(x, y, z, machine = false) {
        this.sparks(x, y, z, { count: 9, speed: 130, flash: 13 });
        if (machine) { this.debris(x, y, z, { count: 6, speed: 85, size: 3, stretch: 2.8, colour: 0x8a6440 }); this.strikePuff(x, y, z, 0xb9a98c, 11); return; }
        this.drops(x, y, z, { count: 7, speed: 52, up: 64, colour: 0x7a1712, size: 1.6, alpha: 0.85 });
        this.dust(x, z, { count: 3, size: 7, spread: 8, alpha: 0.5 });
    }
    // Someone falls: the weapon breaks, the body raises dust and leaves a dark patch.
    felled(x, y, z, heading, size = 1) {
        this.drops(x, y + 22, z, { count: 14, speed: 62, up: 90, colour: 0x7a1712, size: 1.8, alpha: 0.85 });
        this.debris(x, y + 22, z, { count: 3, speed: 75, size: 3.2, stretch: 3.4, colour: 0x7a5836, spread: 4 }); this.debris(x, y + 24, z, { count: 3, speed: 80, size: 2.2, colour: 0xb8bec6, spread: 4 });
        this.billow(x, z, 9 * size, { count: 8, size: 10 * size, speed: 55, alpha: 0.6, life: 1 }); this.mark(STAIN, x - sin(heading) * 20 * size, z - cos(heading) * 20 * size, 70 * size, { life: 22 });
    }
    // A load handed over: pieces of it jump into the store with a glint.
    deliver(x, y, z, type) {
        const colour = { wood: 0xb98a55, stone: 0xb4afa4, gold: 0xf5c542, food: 0x9ab04a }[type] || 0xb98a55;
        this.debris(x, y + 26, z, { count: 9, speed: 52, size: 3.4, stretch: type === 'wood' ? 3 : 1, colour, spread: 6 });
        for (let i = 0; i < 12; i++) this.sprite(MOTE, x + random(-12, 12), y + random(14, 34), z + random(-12, 12), { vx: random(-10, 10), vy: random(34, 74), vz: random(-10, 10), life: random(0.5, 1), size: random(1.4, 2.6), colour: type === 'gold' ? 0xffd45a : 0xffe6a8, boost: 1.7, drag: 1 });
        this.mark(HALO, x, z, 26, { life: 0.6, grow: 34, strength: 0.6 });
    }
    // Another course of the building goes up.
    raise(x, y, z, w, d, high) {
        this.billow(x, z, hypot(w, d) * 0.3, { count: 14, size: 15, speed: 46, alpha: 0.6, life: 1.2 });
        for (let i = 0; i < 12; i++) { const side = chance() < 0.5, u = random(-0.45, 0.45), v = chance() < 0.5 ? -0.42 : 0.42; this.debris(x + (side ? u : v) * w, y + high, z + (side ? v : u) * d, { count: 1, speed: 55, size: i % 3 ? 4 : 7, stretch: i % 3 ? 1 : 3, colour: i % 3 ? 0xa9a08e : 0x9a7446 }); }
    }
    // While a wreck comes down, every moment breaks more of it loose.
    crumble(x, y, z, w, d, h, delta, colour, wood) {
        const size = min(2.2, hypot(w, d) / 420);
        for (let i = this.often(26 * size, delta); i--;) { const a = random(0, 6.28), px = x + cos(a) * w * 0.46, pz = z + sin(a) * d * 0.46; this.sprite(PUFF, px, y + random(4, 40), pz, { vx: cos(a) * random(60, 170), vy: random(6, 46), vz: sin(a) * random(60, 170), life: random(1.4, 2.6), size: random(26, 44) * size, grow: 80 * size, colour: i % 2 ? 0xb0a48c : 0x8a7d66, alpha: 0.75, erode: 0.62, drag: 1.7, spin: random(-0.3, 0.3), wind: 12 }); }
        for (let i = this.often(34 * size, delta); i--;) { const timber = chance() < 0.3; this.debris(x + random(-0.4, 0.4) * w, y + random(0.2, 1) * h, z + random(-0.4, 0.4) * d, { count: 1, speed: 80, size: timber ? 13 : 9, stretch: timber ? 2.6 : 1, wood: timber, dusty: !timber, colour: timber ? wood : colour }); }
    }
    strikePuff(x, y, z, colour, size) { for (let i = 0; i < 3; i++) this.sprite(PUFF, x + random(-3, 3), y, z + random(-3, 3), { vx: random(-18, 18), vy: random(4, 22), vz: random(-18, 18), life: random(0.5, 0.9), size, grow: size * 1.8, colour, alpha: 0.6, drag: 2, erode: 0.66 }); }

    boulder(x, z) {
        if (this.wet(x, z)) return this.splash(x, z, 1.2);
        const y = this.ground(x, z);
        this.billow(x, z, 12, { count: 12, size: 17, speed: 105, alpha: 0.75, life: 1.3 });
        for (let i = 0; i < 7; i++) this.sprite(PUFF, x + random(-8, 8), y + 6, z + random(-8, 8), { vx: random(-24, 24), vy: random(60, 150), vz: random(-24, 24), gravity: 90, life: random(0.8, 1.4), size: 18, grow: 40, colour: this.soil, alpha: 0.9, erode: 0.68, drag: 1.4 });
        this.debris(x, y + 4, z, { count: 15, speed: 130, size: 4.6, colour: this.soil.getHex(), dusty: true });
        this.mark(CRATER, x, z, 74, { life: 26 });
    }

    // Fire, a cloud of smoke, glowing bits, a burnt patch
    explosion(x, y, z, size = 1, { pool = false, scorch = true, dirt = 1 } = {}) {
        this.sprite(BURST, x, y + 20 * size, z, { life: 0.95, size: 128 * size, colour: 0x2e2925, erode: 1.25, fadeIn: 0.01, angle: random(-0.5, 0.5), wide: random(0.95, 1.2), vy: 22 });
        for (let i = 0; i < 13 * size + 3; i++) { const a = i * 2.4 + random(0, 1), out = random(0.3, 1), up = 1 - out * 0.6; this.sprite(PUFF, x + cos(a) * 14 * out * size, y + (8 + up * 22) * size, z + sin(a) * 14 * out * size, { vx: cos(a) * 150 * out * size, vy: (45 + 130 * up * random(0.6, 1)) * size, vz: sin(a) * 150 * out * size, life: random(1.3, 2.5), size: random(30, 46) * size, grow: 62 * size, colour: 0x2b2724, alpha: 0.95, glow: random(1.1, 1.9), erode: 0.64, drag: 3.2, fadeIn: 0.02, spin: random(-0.4, 0.4), wind: 10 }); }
        this.sprite(GLOW, x, y + 14, z, { life: 0.34, size: 280 * size, colour: 0xff9a3c, alpha: 0.75, fadeIn: 0.01 });
        this.sparks(x, y + 12, z, { count: 18 * size, speed: 210 * size, flash: 0 }); for (let i = 0; i < 9 * size; i++) this.ember(x + random(-22, 22), y + 14, z + random(-22, 22));
        for (let i = 0; i < 4 * size; i++) this.smoke(x + random(-20, 20) * size, y + 26 * size, z + random(-20, 20) * size, { size: 24 * size, dark: 0.07, speed: 36, life: 4.2, alpha: 0.5, glow: 1 });
        if (dirt) { this.billow(x, z, 14 * size, { count: 13, size: 15 * size, speed: 170 * size, alpha: 0.6, life: 1.2, late: 0.35 }); this.debris(x, y + 6, z, { count: 12 * size, speed: 160 * size, size: 4, colour: this.soil.getHex(), dusty: true }); }
        if (scorch) this.mark(SCORCH, x, z, 128 * size, { life: 34 });
        if (pool) { this.fires = (this.fires || []).filter(fire => fire.until > this.now); this.fires.push({ x, z, from: this.now, until: this.now + 5, seed: chance() * 50, size }); }
    }
    fireburst(x, z) { this.explosion(x, this.ground(x, z), z, 0.92, { pool: true }); }

    // Powder smoke in front of a ship's bombard
    muzzle(x, y, z, dx, dz) {
        this.sprite(BURST, x + dx * 12, y, z + dz * 12, { life: 0.8, size: 58, colour: 0xb9b4a8, erode: 1.1, fadeIn: 0.01, angle: random(-1, 1), vx: dx * 60, vz: dz * 60, drag: 3 });
        this.sprite(GLOW, x + dx * 14, y, z + dz * 14, { life: 0.16, size: 110, colour: 0xffa040, fadeIn: 0.01 });
        for (let i = 0; i < 9; i++) { const s = random(30, 150); this.sprite(PUFF, x + dx * 10, y, z + dz * 10, { vx: dx * s + random(-16, 16), vy: random(2, 20), vz: dz * s + random(-16, 16), life: random(1.1, 2.1), size: random(12, 20), grow: 40, colour: 0xcfcac0, alpha: 0.75, drag: 2.4, erode: 0.66, wind: 12 }); }
        this.sparks(x + dx * 14, y, z + dz * 14, { count: 8, speed: 90, flash: 0 });
    }

    collapse(x, y, z, w, d, h, colour, wood) {
        const size = min(2.2, max(0.45, hypot(w, d) / 320));
        for (let i = 0; i < 46 * size + 10; i++) { const px = x + random(-0.5, 0.5) * w, pz = z + random(-0.5, 0.5) * d; this.sprite(PUFF, px, y + random(0.05, 0.7) * h, pz, { vx: (px - x) * random(0.3, 1.1), vy: random(-10, 40), vz: (pz - z) * random(0.3, 1.1), life: random(1.8, 3.4), size: 54 * size + 14, grow: 110 * size, colour: i % 3 ? 0xa99c84 : 0x7d715c, alpha: 0.78, erode: 0.6, drag: 1.1, spin: random(-0.2, 0.2), wind: 14 }); }
        for (let ring = 0; ring < 2; ring++) this.billow(x, z, max(w, d) * 0.36, { count: 22 * size + 8, size: 44 * size, speed: 190 * size - ring * 70, alpha: 0.72, life: 2.4, colour: new THREE.Color(0xa79a80) });
        for (let i = 0; i < 64 * size + 10; i++) { const timber = i % 3 === 0; this.debris(x + random(-0.45, 0.45) * w, y + random(0.1, 0.95) * h, z + random(-0.45, 0.45) * d, { count: 1, speed: 105, size: timber ? 12 : 8, stretch: timber ? 2.4 : 1, wood: timber, dusty: !timber, colour: timber ? wood : colour }); }
        for (let i = 0; i < 10 * size; i++) this.smoke(x + random(-0.35, 0.35) * w, y + 24, z + random(-0.35, 0.35) * d, { size: 40 * size, dark: 0.1, speed: 38, life: 5.5, alpha: 0.6 });
        this.mark(SCORCH, x, z, max(w, d) * 1.5, { life: 40, strength: 0.75 });
    }

    // ------------------------------------------------------------- good news
    finish(x, y, z, w, d) {
        this.billow(x, z, hypot(w, d) * 0.32, { count: 20, size: 18, speed: 70, alpha: 0.55, life: 1.3 });
        for (let i = 0; i < 34; i++) this.sprite(MOTE, x + random(-0.5, 0.5) * w, y + random(4, 70), z + random(-0.5, 0.5) * d, { vx: random(-8, 8), vy: random(22, 64), vz: random(-8, 8), life: random(0.9, 1.9), size: random(1.8, 3.4), colour: 0xffd88a, boost: 1.7, drag: 0.8 });
        this.mark(HALO, x, z, max(w, d) * 0.9, { life: 1.1, grow: max(w, d) * 0.7, strength: 0.8 });
    }
    triumph(x, y, z, w, h) {
        for (let i = 0; i < 3; i++) this.sprite(GLOW, x, y + h * (0.3 + i * 0.25), z, { life: 1.5 + i * 0.2, size: w * 1.5, colour: 0xffcf70, alpha: 0.5, fadeIn: 0.2, vy: 12 });
        for (let i = 0; i < 60; i++) { const a = random(0, 6.28), r = w * random(0.3, 0.6); this.sprite(SPARK, x + cos(a) * r, y + random(0, h * 0.5), z + sin(a) * r, { vy: random(50, 130), life: random(0.9, 1.9), size: random(1.4, 2.4), colour: 0xffdf95, boost: 2, trail: 0.12, drag: 0.5 }); }
        this.mark(HALO, x, z, w * 0.8, { life: 1.6, grow: w });
    }

    // A priest at work: a few motes rise about the one being healed.
    mend(x, y, z, delta) {
        for (let i = this.often(9, delta); i > 0; i--) { const a = random(0, 6.28), r = random(4, 13); this.sprite(MOTE, x + cos(a) * r, y + random(3, 20), z + sin(a) * r, { vy: random(12, 26), life: random(0.7, 1.3), size: random(1.5, 2.6), colour: 0xffe2a0, boost: 1.6, drag: 0.5 }); }
    }
    // A blessing: light comes down in the colour of the faith and runs out along the ground.
    miracle(x, y, z, colour) {
        for (let i = 0; i < 4; i++) this.sprite(GLOW, x, y + 16 + i * 42, z, { life: 1.3 + i * 0.12, size: 74 - i * 9, colour, alpha: 0.42, fadeIn: 0.18, vy: 8 });
        for (let i = 0; i < 46; i++) { const a = random(0, 6.28), r = random(6, 90); this.sprite(MOTE, x + cos(a) * r, y + random(2, 50), z + sin(a) * r, { vx: cos(a) * 14, vy: random(20, 66), vz: sin(a) * 14, life: random(0.9, 1.9), size: random(1.7, 3.3), colour, boost: 1.8, drag: 0.7 }); }
        this.mark(HALO, x, z, 90, { life: 1.3, grow: 260, strength: 0.7 });
    }

    // A storm: a broad dark deck turning slowly over its own shadow, rain beneath, a glow inside once it breaks.
    storm(seed, x, z, reach, strength, breaking, delta) {
        const base = this.ground(x, z) + 430, n = 34;          // high enough to leave the fight beneath in view
        for (let i = 0; i < 26; i++) {
            const r = Math.sqrt((i + 0.5) / 26) * reach * 0.9, a = i * 2.4, px = x + cos(a) * r, pz = z + sin(a) * r;
            this.hold(MOTE, px, this.ground(px, pz) + 24, pz, { size: reach * 0.62, wide: 1.5, colour: 0x05070d, alpha: 0.3 * strength, erode: 1 });
        }
        for (let i = 0; i < n; i++) {
            const own = (i * 0.618 + seed % 97 * 0.37) % 1, out = Math.sqrt((i + 0.5) / n), r = out * reach * 1.05, a = i * 2.4 + this.now * 0.06, dark = 0.07 + own * 0.1 + (1 - out) * 0.02;
            this.hold(PUFF, x + cos(a) * r, base + (1 - out) * 60 + own * 34, z + sin(a) * r, { size: reach * (0.42 + own * 0.2), wide: 2.1, angle: (own - 0.5) * 0.3, seed: own, colour: this.tint.setRGB(dark * 0.8, dark * 0.95, dark * 1.45), alpha: strength * (0.4 + out * 0.4), erode: 0.04 });
        }
        if (breaking) for (let i = 0; i < 3; i++) { const flicker = max(0, sin(this.now * (7 + i * 3.1) + i * 2) * sin(this.now * 2.3 + i)) ** 2; if (flicker > 0.05) this.hold(GLOW, x + cos(i * 2.1) * reach * 0.6, base + 40, z + sin(i * 2.1) * reach * 0.6, { size: reach * 1.2, colour: 0x86a6ff, alpha: flicker * 0.6 * strength }); }
        for (let i = this.often(900 * strength, delta); i--;) {
            const a = random(0, 6.28), r = Math.sqrt(chance()) * reach, px = x + cos(a) * r, pz = z + sin(a) * r;
            this.sprite(DROP, px, this.ground(px, pz) + random(200, 420), pz, { vx: 60, vy: -760, vz: 16, life: 0.55, size: 2.6, colour: 0xc6d6ea, alpha: 0.6, trail: 0.075, drag: 0, fadeIn: 0.02, floor: true });
        }
    }
    // One stroke of lightning: a crooked line with a few branches, seen for a blink, and what it does below.
    bolt(x, y, z) {
        const stroke = (from, to, bend, size) => {
            const steps = max(3, floor(hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 34));
            let last = from;
            for (let i = 1; i <= steps; i++) {
                const t = i / steps, loose = i === steps ? 0 : bend, next = [0, 1, 2].map(k => from[k] + (to[k] - from[k]) * t + (k === 1 ? 0 : random(-loose, loose)));
                this.bolts.push({ from: last, to: next, size, until: this.now + 0.34 });
                if (size > 6 && i > 2 && i < steps - 1 && chance() < 0.4) stroke(next, [next[0] + random(-90, 90), next[1] - random(50, 110), next[2] + random(-90, 90)], 12, size * 0.45);
                last = next;
            }
        };
        stroke([x + random(-60, 60), max(y + 190, this.ground(x, z) + 440), z + random(-60, 60)], [x, y, z], 26, 15);
        this.sprite(GLOW, x, y + 10, z, { life: 0.3, size: 330, colour: 0xa9c4ff, alpha: 0.75, fadeIn: 0.01 });
        this.sparks(x, y + 4, z, { count: 16, colour: 0xcfe0ff, speed: 150, flash: 26 });
        if (this.wet(x, z)) { this.splash(x, z, 1.6); return; }
        if (y - this.ground(x, z) < 30) this.mark(SCORCH, x, z, 60, { life: 24, strength: 0.8 });
        this.smoke(x, y + 6, z, { size: 16, dark: 0.3, speed: 30 });
    }
    drawBolts() {
        this.bolts = this.bolts.filter(bolt => bolt.until > this.now);
        for (const { from, to, size, until } of this.bolts) {
            const alpha = min(1, (until - this.now) / 0.2), way = { vx: to[0] - from[0], vy: to[1] - from[1], vz: to[2] - from[2], trail: 1.5, front: 1e5 };
            this.hold(SPARK, ...to, { ...way, size: size * 3.4, colour: 0x5f86ff, alpha: alpha * 0.6 });
            this.hold(SPARK, ...to, { ...way, size, colour: 0xe6eeff, boost: 2.6, alpha });
        }
    }

    // Leaves shaken loose by the axe, or thrown up when the tree comes down
    leaves(x, y, z, { count = 4, spread = 24, colour = 0x6f8a3c, speed = 18 } = {}) {
        for (let i = 0; i < count; i++) this.chip(x + random(-spread, spread), y + random(-0.4, 0.4) * spread, z + random(-spread, spread), { vx: random(-speed, speed), vy: random(-4, speed), vz: random(-speed, speed), size: random(1.4, 2.6), colour, stretch: 1.3, wood: true, life: random(1.6, 3) });
    }

    // Snow, blown sand, drifting mist or pollen over the part of the map in view
    weather(x, z, reach, delta) {
        const near = min(reach, 1500), at = () => [x + random(-near, near), z + random(-near, near)], area = min(1, (near / 900) ** 2);
        if (this.climate === 'alpine') for (let i = this.often(95 * area, delta); i--;) { const [px, pz] = at(); this.sprite(MOTE, px, this.ground(px, pz) + random(120, 260), pz, { vx: random(6, 30), vy: random(-56, -34), vz: random(0, 16), life: random(2.6, 4.4), size: random(2, 4.4), colour: 0xf4f8fc, alpha: 0.85, erode: 1, drag: 0, fadeIn: 0.1, floor: true }); }
        else if (this.climate === 'desert' || this.climate === 'canyon') for (let i = this.often((this.climate === 'desert' ? 5 : 2.4) * area, delta); i--;) { const [px, pz] = at(); if (!this.wet(px, pz)) this.sprite(PUFF, px, this.ground(px, pz) + 10, pz, { vx: random(60, 110), vy: random(0, 5), vz: random(18, 40), life: random(2.4, 4), size: random(34, 64), grow: 90, wide: 2.2, colour: this.soil, alpha: 0.2, erode: 0.5, drag: 0.05, fadeIn: 0.3 }); }
        else if (this.climate === 'volcanic') for (let i = this.often(9 * area, delta); i--;) { const [px, pz] = at(); this.sprite(MOTE, px, this.ground(px, pz) + random(60, 200), pz, { vx: random(4, 16), vy: random(-14, -6), vz: random(-4, 8), life: random(4, 7), size: random(1.4, 2.6), colour: 0x7a7470, alpha: 0.6, erode: 0.8, drag: 0, fadeIn: 0.2, floor: true }); }
        else if (this.climate === 'autumn') for (let i = this.often(4 * area, delta); i--;) { const [px, pz] = at(); if (Terrain.forest(px, pz) > 0.45) this.sprite(MOTE, px, this.ground(px, pz) + random(70, 130), pz, { vx: random(6, 22), vy: random(-20, -11), vz: random(-6, 10), life: random(4, 7), size: random(2.2, 3.4), colour: [0xc0582a, 0xd09038, 0xa8402a][i % 3], alpha: 0.9, erode: 0, drag: 0, fadeIn: 0.15, floor: true }); }
        else if (this.climate === 'fjord') for (let i = this.often(1.4 * area, delta); i--;) { const [px, pz] = at(); if (this.wet(px, pz)) this.sprite(PUFF, px, 12, pz, { vx: random(6, 16), vz: random(2, 7), life: random(8, 12), size: random(150, 240), grow: 80, wide: 2.1, colour: 0xc4ccd2, alpha: 0.14, erode: 0.4, drag: 0, fadeIn: 0.35 }); }
        else if (this.climate === 'moor') for (let i = this.often(1.6 * area, delta); i--;) { const [px, pz] = at(); this.sprite(PUFF, px, this.ground(px, pz) + 14, pz, { vx: random(6, 16), vz: random(2, 7), life: random(7, 11), size: random(130, 210), grow: 70, wide: 1.9, colour: 0xb4bfc0, alpha: 0.16, erode: 0.4, drag: 0, fadeIn: 0.35 }); }
        else for (let i = this.often(5 * area, delta); i--;) { const [px, pz] = at(); if (!this.wet(px, pz)) this.sprite(MOTE, px, this.ground(px, pz) + random(10, 70), pz, { vx: random(4, 18), vy: random(-3, 6), vz: random(-5, 9), life: random(3, 6), size: random(1.1, 2), colour: 0xfff3c4, alpha: 0.6, erode: 0.7, drag: 0, fadeIn: 0.3 }); }
    }

    // What the land itself gives off: smoke and sparks over the vents and lava, spray where
    // the falls come down. Only what is in view, and sparingly.
    landmarks(x, z, reach, delta, impacts = []) {
        const ground = Terrain.data, near = min(reach, 1800) + 400;
        for (const vent of ground?.vents || []) {
            if (hypot(vent.x - x, vent.y - z) > near) continue;
            const size = vent.size, top = this.ground(vent.x, vent.y);
            for (let i = this.often(2.4 * size, delta); i--;) this.sprite(PUFF, vent.x + random(-40, 40) * size, top + 20 + random(0, 40), vent.y + random(-40, 40) * size, { vx: random(6, 18), vy: random(40, 70), vz: random(-3, 6), life: random(7, 10), size: random(50, 90) * size, grow: 120 * size, colour: [0x6e6660, 0x5a524c, 0x847a72][i % 3], alpha: 0.22, erode: 0.45, drag: 0.08, fadeIn: 0.3 });
            for (let i = this.often(3 * size, delta); i--;) this.sprite(SPARK, vent.x + random(-60, 60) * size, top + 6, vent.y + random(-60, 60) * size, { vx: random(-14, 14), vy: random(40, 110), vz: random(-14, 14), life: random(0.9, 1.8), size: random(1.2, 2.2), colour: 0xff8a3a, boost: 2.2, trail: 0.1, drag: 0.4 });
        }
        for (const { landings, dx, dy, width, top } of impacts) {
            const middle = landings[landings.length >> 1];
            if (hypot(middle.x - x, middle.z - z) > near + width / 2 || this.sprites.length >= SPRITES * 0.8) continue;
            // Spray follows the curved line where the curtain meets the pool.
            const big = min(3, width / 160) * (0.6 + min(1, top / 300) * 0.4);
            for (let i = this.often(2.2 + 6 * big, delta); i--;) {
                const hit = landings[floor(random(0.03, 0.97) * landings.length)], out = random(0, 42);
                const px = hit.x + dx * out, pz = hit.z + dy * out;
                this.sprite(PUFF, px, random(2, 20), pz, { vx: dx * random(8, 30) + random(-6, 6), vy: random(22, 52), vz: dy * random(8, 30) + random(-6, 6), life: random(2.4, 3.8), size: random(40, 70) * (0.8 + big * 0.35), grow: 60 + 40 * big, colour: 0xeefaff, alpha: 0.29, erode: 0.5, drag: 0.25, fadeIn: 0.15 });
                this.drops(px, 6, pz, { count: 6, speed: 58, up: 90 + 40 * big, dx: dx * 38, dz: dy * 38 });
            }
        }
    }

    // ------------------------------------------------------------- every frame
    update(now, deltaSeconds) {
        this.now = now;
        if (this.fires) for (const fire of this.fires) {
            if (fire.until < now) continue;
            const strength = min(1, (now - fire.from) * 3, (fire.until - now) / 1.6);
            for (let i = 0; i < 6; i++) { const a = i * 2.4 + fire.seed, r = 13 * Math.sqrt(i) * fire.size * 1.4, px = fire.x + cos(a) * r, pz = fire.z + sin(a) * r; this.blaze(px, this.ground(px, pz) + 1, pz, (17 - i * 1.3) * strength * fire.size, fire.seed + i, deltaSeconds, { smoke: i < 2, glow: 0.5 }); }
        }
        this.drawBolts();
        const { spot, look, paint, aim } = this.mesh.geometry.attributes, { view } = this, wind = shared.wind.value;
        let kept = 0;
        for (const p of this.sprites) {
            p.age += deltaSeconds;
            if (p.age >= p.life) continue;
            this.sprites[kept++] = p;
            const slow = exp(-p.drag * deltaSeconds);
            p.vx *= slow; p.vz *= slow; p.vy = (p.vy - p.gravity * deltaSeconds) * (p.gravity ? 1 : slow);
            p.x += (p.vx + wind.x * p.wind) * deltaSeconds; p.y += p.vy * deltaSeconds; p.z += (p.vz + wind.y * p.wind) * deltaSeconds;
            p.angle += p.spin * deltaSeconds;
            if (p.floor && p.vy < 0 && p.y < this.ground(p.x, p.z)) p.age = p.life;
            p.k = p.x * view.x + p.y * view.y + p.z * view.z;
        }
        this.sprites.length = kept;
        this.sprites.sort((a, b) => a.k - b.k);          // far ones first; hardly changes from frame to frame
        for (const p of this.still) p.k = p.x * view.x + p.y * view.y + p.z * view.z + p.front;
        this.still.sort((a, b) => a.k - b.k);
        let count = 0, i = 0, j = 0;
        const { sprites, still } = this;
        while ((i < sprites.length || j < still.length) && count < SPRITES) {
            const held = i >= sprites.length || j < still.length && still[j].k < sprites[i].k, p = held ? still[j++] : sprites[i++];
            const t = held ? 0 : p.age / p.life, fade = (p.fadeIn ? min(1, t / p.fadeIn) : 1) * (p.kind === PUFF ? 1 - t ** 3 : p.kind === BURST ? 1 : 1 - t * t), size = max(0.1, p.size + p.grow * (p.kind === PUFF ? 1 - (1 - t) ** 2 : t));
            spot.setXYZW(count, p.x, p.y, p.z, size);
            look.setXYZW(count, p.kind, p.seed, p.angle, p.wide);
            paint.setXYZW(count, p.r, p.g, p.b, p.alpha * fade);
            if (p.trail) aim.setXYZW(count++, p.vx * p.trail, p.vy * p.trail, p.vz * p.trail, t); else aim.setXYZW(count++, p.kind === PUFF ? p.erode * smooth(0.1, 1, t) : p.erode, p.glow * max(0, 1 - t * 2.6) ** 1.4, max(4, size * 0.35), t);
        }
        this.still.length = 0;
        this.mesh.geometry.instanceCount = count;
        this.mesh.visible = count > 0 && !!films.value;
        for (const attribute of [spot, look, paint, aim]) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, count * 4); attribute.needsUpdate = true; }
        this.drawMarks(deltaSeconds);
        this.drawChips(deltaSeconds);
    }

    drawMarks(delta) {
        const { markMesh, dummy } = this, { mark } = markMesh.geometry.attributes; let count = 0;
        this.marks = this.marks.filter(m => (m.age += delta) < m.life);
        for (const m of this.marks) {
            const t = m.age / m.life, e = 14, size = m.size + m.grow * (1 - (1 - t) ** 2);
            dummy.position.set(m.x, m.y ?? this.ground(m.x, m.z) + 1, m.z);
            dummy.quaternion.identity(); if (m.y === null) dummy.quaternion.setFromUnitVectors(dummy.up, this.direction.set(this.ground(m.x - e, m.z) - this.ground(m.x + e, m.z), 2 * e, this.ground(m.x, m.z - e) - this.ground(m.x, m.z + e)).normalize());
            dummy.rotateY(m.angle); dummy.scale.set(size, 1, size); dummy.updateMatrix(); markMesh.setMatrixAt(count, dummy.matrix); mark.setXYZW(count++, m.kind, t, m.seed, m.strength);
        }
        markMesh.count = count; markMesh.visible = count > 0; markMesh.instanceMatrix.needsUpdate = mark.needsUpdate = true;
    }

    drawChips(deltaSeconds) {
        const { dummy, chipMeshes } = this, counts = [0, 0];
        this.chips = this.chips.filter(c => (c.age += deltaSeconds) < c.life);
        for (const c of this.chips) {
            c.vy -= 420 * deltaSeconds;
            c.x += c.vx * deltaSeconds; c.y += c.vy * deltaSeconds; c.z += c.vz * deltaSeconds;
            const floor = this.ground(c.x, c.z) + c.size * 0.3;
            if (c.y < floor) {
                if (c.dusty && c.vy < -90 && c.size > 5) this.dust(c.x, c.z, { count: 1, size: c.size * 1.1, spread: 3, alpha: 0.5 });
                c.y = floor; c.vy = Math.abs(c.vy) * 0.3; c.vx *= 0.5; c.vz *= 0.5; c.sx *= 0.4; c.sy *= 0.4;
            }
            c.ax += c.sx * deltaSeconds; c.ay += c.sy * deltaSeconds;
            dummy.position.set(c.x, c.y, c.z);
            dummy.rotation.set(c.ax, c.ay, 0);
            const shrink = min(1, (c.life - c.age) * 3), mesh = chipMeshes[+c.wood], i = counts[+c.wood]++;
            dummy.scale.set(c.size * c.stretch * shrink, c.size * shrink, c.size * shrink);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            mesh.instanceColor.setXYZ(i, c.r, c.g, c.b);
        }
        chipMeshes.forEach((mesh, i) => { mesh.count = counts[i]; mesh.visible = counts[i] > 0; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; });
    }

    projectiles(onScreen, fiery) {
        const { dummy, flying } = this, present = new Set();
        for (const mesh of Object.values(this.shots)) mesh.count = 0;
        ProjectileSystem.forEachActive(p => {
            if (!onScreen(p.x, p.y) || !FogOfWar.isVisible(p.x, p.y)) return;
            const mesh = this.shots[p.type];
            if (!mesh || mesh.count >= 420) return;
            const t = p.totalDist ? min(1, p.traveled / p.totalDist) : 0;
            const base = p.totalDist ? Terrain.elevation(p.startX, p.startY) * (1 - t) + Terrain.elevation(p.targetX, p.targetY) * t : Terrain.elevation(p.x, p.y);
            const y = base + p.height, climb = p.seenHeight === undefined ? 0 : y - p.seenHeight;
            const moved = p.seenX === undefined ? 0 : hypot(p.x - p.seenX, p.y - p.seenY), slim = p.type !== 'catapult_stone' && p.type !== 'pitch_pot' && p.type !== 'naval_bomb';
            if (p.seenX === undefined) {
                if (p.type === 'naval_bomb') this.muzzle(p.x, y + 4, p.y, cos(p.angle), sin(p.angle));
                else if (!slim) this.dust(p.x, p.y, { count: 4, size: 12, spread: 14, alpha: 0.45 });
            }
            if (moved > 0.5) p.climb = climb / moved;
            if (moved > 0.5 || p.seenX === undefined) { p.seenHeight = y; p.seenX = p.x; p.seenY = p.y; }
            dummy.position.set(p.x, y, p.y);
            this.direction.set(cos(p.angle), p.climb || 0, sin(p.angle)).normalize();
            dummy.quaternion.setFromUnitVectors(this.ahead, this.direction);
            if (slim) { present.add(p); flying.set(p, { type: p.type, x: p.targetX ?? p.x, z: p.targetY ?? p.y, angle: p.angle, building: !!p.target?.width }); }
            const { x: dx, y: dy, z: dz } = this.direction, length = slim ? p.type === 'ballista_bolt' ? 90 : 62 : 0;
            if (slim && !this.water) { this.hold(STREAK, p.x, y, p.y, { size: p.type === 'ballista_bolt' ? 3.4 : 1.7, colour: 0xf3ead6, alpha: 0.34, trail: 1, vx: dx * length, vy: dy * length, vz: dz * length }); }
            if (p.config.arcHeight) dummy.rotateX((p.traveled || 0) * 0.03);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            mesh.setMatrixAt(mesh.count++, dummy.matrix);
            if (p.type === 'pitch_pot') { this.hold(FIRE, p.x, y - 3, p.y, { size: 34, erode: 1, seed: (p.startX * 0.37) % 1 }); this.hold(GLOW, p.x, y, p.y, { size: 64, colour: 0xff7a24, alpha: 0.5 }); this.smoke(p.x, y, p.y, { size: 6, dark: 0.06, speed: 6, life: 1.4, alpha: 0.5, glow: 0.4 }); if (chance() < 0.4) this.ember(p.x, y, p.y); }
            else if (p.type === 'naval_bomb') { this.smoke(p.x, y, p.y, { size: 4.6, dark: 0.55, speed: 3, life: 1.1, alpha: 0.4 }); if (chance() < 0.5) this.ember(p.x, y, p.y); }
            else if (p.type === 'catapult_stone') { if (chance() < 0.5) this.smoke(p.x, y, p.y, { size: 4, dark: 0.5, speed: 2, life: 0.8, alpha: 0.22 }); }
            else if ((p.type === 'arrow' || p.type === 'bolt') && fiery(p)) { this.hold(FIRE, p.x, y - 2, p.y, { size: 17, erode: 1, seed: (p.startX * 0.37) % 1 }); this.hold(GLOW, p.x, y, p.y, { size: 30, colour: 0xff7a24, alpha: 0.45 }); }
        });
        // Spent arrows stay in the ground for a while.
        for (const [p, shot] of flying) if (!present.has(p)) { flying.delete(p); if (!shot.building && chance() < 0.55 && !this.wet(shot.x, shot.z)) { if (this.stuck.length >= STUCK) this.stuck.shift(); this.stuck.push({ ...shot, x: shot.x + random(-15, 15), z: shot.z + random(-15, 15), lean: random(0.6, 1.15), until: this.now + random(7, 12) }); } }
        this.stuck = this.stuck.filter(shot => shot.until > this.now);
        for (const shot of this.stuck) {
            const mesh = this.shots[shot.type]; if (mesh.count >= 420 || !onScreen(shot.x, shot.z)) continue;
            this.direction.set(cos(shot.angle) * cos(shot.lean), -sin(shot.lean), sin(shot.angle) * cos(shot.lean)); dummy.quaternion.setFromUnitVectors(this.ahead, this.direction);
            dummy.position.set(shot.x, this.ground(shot.x, shot.z) + 6 - max(0, 1 - (shot.until - this.now)) * 16, shot.z); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(mesh.count++, dummy.matrix);
        }
        for (const mesh of Object.values(this.shots)) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
    }

    // Replace the flat canvas effects while the 3D field is showing.
    takeOver(system) {
        const high = (x, z) => this.ground(x, z) + 28;
        Object.assign(system, {
            emitHitSpark: () => {}, emitBlood: () => {},          // figures.mjs shows blows and deaths, for guests of a match too
            emitDust: (x, z) => this.dust(x, z, { count: 8, size: 15, spread: 20, alpha: 0.5 }),
            emitBuildingRubble: () => {},
            emitGatherSparkle: (x, z, type) => this.debris(x, high(x, z), z, { count: 3, speed: 46, size: 1.9, stretch: 2,
                colour: { wood: 0xb98a55, stone: 0xa9a498, gold: 0xf0c040, food: 0x86a848 }[type] || 0xb98a55 }),
            emitArrowImpact: (x, z) => this.wet(x, z) ? (this.drops(x, 2, z, { count: 4, speed: 18, up: 60, size: 1.4 }), this.ripple(x, z, 8, 30, 0.6)) : this.dust(x, z, { count: 2, size: 4.5, spread: 3, alpha: 0.5 }),
            emitSiegeImpact: (x, z) => this.boulder(x, z),
            emitMasonryChips: (x, z) => { const y = high(x, z); this.debris(x, y, z, { count: 11, speed: 105, size: 4, dusty: true }); this.sparks(x, y, z, { count: 5, speed: 90, flash: 18 }); this.strikePuff(x, y, z, 0xc3b79e, 15); },
            emitFireburst: (x, z) => this.wet(x, z) ? (this.splash(x, z, 1), this.explosion(x, 4, z, 0.6, { scorch: false, dirt: 0 })) : this.fireburst(x, z),
            emitNavalImpact: (x, z) => this.wet(x, z) ? (this.splash(x, z, 1.8), this.explosion(x, 4, z, 0.55, { scorch: false, dirt: 0 })) : this.explosion(x, this.ground(x, z), z, 1.15),
            emitUnitTrainEffect: (x, z) => { this.dust(x, z, { count: 7, size: 11, spread: 16, alpha: 0.4 }); this.mark(HALO, x, z, 34, { life: 0.8, grow: 40, strength: 0.7 }); }
        });
    }
}

function shotModel(kind) {
    const f = new Form(3);
    const shaft = (length, r, head, fletch) => {
        f.use(0x9a7446, 'planks').beam([0, 0, -length / 2], [0, 0, length / 2], r, r, 5);
        f.use(0xd8dde2, 'metal').beam([0, 0, length / 2 - 1], [0, 0, length / 2 + head], r * 2.4, 0.1, 5);
        if (fletch) { f.use(fletch, 'plain'); for (const a of [0, 1.57]) f.at(0, 0, -length / 2, () => f.quad([-r * 3.2, 0, 0], [r * 3.2, 0, 0], [r * 3.2, 0, length * 0.2], [-r * 3.2, 0, length * 0.2], true), { rz: a }); }
    };
    if (kind === 'arrow') shaft(24, 0.55, 4, 0xf0e8d4);
    if (kind === 'bolt') shaft(17, 0.8, 5, 0xa83c34);
    if (kind === 'ballista_bolt') shaft(46, 1.5, 12, 0xa83c34);
    if (kind === 'javelin') shaft(38, 0.8, 8, null);
    if (kind === 'catapult_stone') f.use(0x8d8778, 'rock').ball(0, 0, 0, 8.5, { seg: 12, rings: 8, lump: 0.16 });
    if (kind === 'pitch_pot') { f.use(0x4a3428, 'plain').lathe(0, -7, 0, [[2.5, 0], [6, 3], [7, 7], [5.4, 11], [3, 13], [3.6, 14.5]], { seg: 12 }).use(0x2a1d16, 'cloth').cyl(0, 6, 0, 2.8, 4, { seg: 8 }); }
    if (kind === 'naval_bomb') f.use(0x2d2a28, 'metal').ball(0, 0, 0, 6, { seg: 14 }).use(0xffa040, 'plain', { glow: 1 }).cyl(0, 5, 0, 1.2, 4, { seg: 6 });
    return f.finish();
}
