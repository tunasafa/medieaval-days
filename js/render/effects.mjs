import * as THREE from '../../vendor/three/three.module.min.js';
import { Form } from './shapes.mjs';
import { shared, visionPars, modelMaterial } from './shading.mjs';

// Pooled particles, flying debris and projectiles. Everything is instanced:
// soft sprites in one draw call, debris in another, one per projectile shape.

const SPRITES = 3600, CHIPS = 420;
const PUFF = 0, FLAME = 1, SPARK = 2, RING = 3, DROP = 4, MOTE = 5;

const vertexShader = /* glsl */`
    attribute vec4 spot; attribute vec4 look; attribute vec4 paint;
    varying vec2 vUvs; varying vec4 vPaint; varying float vKind; varying float vSeed; varying vec3 vPlace;
    void main() {
        vUvs = position.xy * 2.0; vPaint = paint; vKind = look.x; vSeed = look.y; vPlace = spot.xyz;
        float c = cos(look.z), s = sin(look.z);
        vec3 p = spot.xyz;
        if (look.x == 3.0) { p += vec3(position.x, 0.0, position.y) * spot.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); return; }
        vec2 q = mat2(c, s, -s, c) * (position.xy * vec2(look.w, 1.0)) * spot.w;
        vec4 view = viewMatrix * vec4(p, 1.0);
        view.xy += q; view.z += spot.w * 0.35;
        gl_Position = projectionMatrix * view;
    }`;
const fragmentShader = /* glsl */`
    varying vec2 vUvs; varying vec4 vPaint; varying float vKind; varying float vSeed; varying vec3 vPlace;
    ${visionPars}
    void main() {
        float d = length(vUvs), a; vec3 colour = vPaint.rgb;
        if (vKind < 0.5) {
            float n = mistNoise(vUvs * 2.1 + vSeed * 17.0 + time * 0.25) * 0.62 + mistNoise(vUvs * 4.6 - vSeed * 9.0) * 0.38;
            a = smoothstep(1.0, 0.12, d + (n - 0.5) * 0.95) * 0.85;
            colour *= 0.72 + 0.5 * smoothstep(-0.7, 0.8, vUvs.y - vUvs.x * 0.5 + (n - 0.5) * 1.2);
        } else if (vKind < 1.5) {
            float n = mistNoise(vec2(vUvs.x * 2.2 + vSeed * 13.0, vUvs.y * 1.7 - time * 3.2)) - 0.5;
            float body = 1.0 - smoothstep(0.1, 0.85, length(vec2(vUvs.x * (1.25 + vUvs.y * 0.6) + n * 0.6, vUvs.y * 0.82 + 0.12)));
            a = smoothstep(0.0, 0.5, body); colour = mix(colour, vec3(1.0, 0.66, 0.16) * 1.35, smoothstep(0.35, 1.0, body));
        } else if (vKind < 2.5) { a = smoothstep(1.0, 0.0, d); colour *= 1.0 + a * 2.0; }
        else if (vKind < 3.5) { a = smoothstep(0.12, 0.0, abs(d - 0.86)) * 0.9; }
        else if (vKind < 4.5) { a = smoothstep(1.0, 0.55, d); }
        else { a = smoothstep(1.0, 0.2, d); }
        a *= vPaint.a;
        if (a < 0.006) discard;
        bool bright = vKind > 0.5 && vKind < 2.5 || vKind > 4.5;
        vec3 lit = bright ? colour * step(0.5, texture2D(worldVision, vPlace.xz / worldSize).r) : applyVision(colour, vPlace);
        gl_FragColor = vec4(lit, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }`;

const random = (a, b) => a + Math.random() * (b - a);

export class Effects {
    constructor(scene) {
        this.scene = scene;
        this.sprites = [];
        this.chips = [];
        const quad = new THREE.InstancedBufferGeometry();
        quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        quad.setIndex([0, 1, 2, 0, 2, 3]);
        for (const name of ['spot', 'look', 'paint']) quad.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4), 4).setUsage(THREE.DynamicDrawUsage));
        const uniforms = Object.fromEntries(['worldVision', 'worldSize', 'worldRadius', 'mist', 'time', 'cloudShade'].map(name => [name, shared[name]]));
        this.mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 5;
        scene.add(this.mesh);

        this.solid = modelMaterial();
        const chip = new Form(3);
        chip.use(0xffffff, 'plain').ball(0, 0, 0, 0.62, { seg: 5, rings: 3, lump: 0.25, flat: true });
        this.chipMesh = this.batch(chip.finish(), CHIPS);
        this.chipMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHIPS * 3), 3);
        this.shots = {};
        for (const kind of ['arrow', 'bolt', 'ballista_bolt', 'javelin', 'catapult_stone', 'pitch_pot', 'naval_bomb']) this.shots[kind] = this.batch(shotModel(kind), 420);
        this.dummy = new THREE.Object3D();
        this.ahead = new THREE.Vector3(0, 0, 1);
        this.direction = new THREE.Vector3();
        this.colour = new THREE.Color();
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

    sprite(kind, x, y, z, options) {
        if (this.sprites.length >= SPRITES) this.sprites.splice(0, 60);
        const { vx = 0, vy = 0, vz = 0, life = 1, size = 10, grow = 0, colour = 0xffffff, alpha = 1, gravity = 0, drag = 0.6, spin = 0, wide = 1, fadeIn = 0.1, boost = 1 } = options;
        this.colour.set(colour);
        this.sprites.push({ kind, x, y, z, vx, vy, vz, life, age: 0, size, grow, r: this.colour.r * boost, g: this.colour.g * boost, b: this.colour.b * boost, alpha, gravity, drag,
            angle: kind === FLAME || kind === RING ? 0 : random(0, 6.28), spin, wide, fadeIn, seed: Math.random() });
    }

    chip(x, y, z, options) {
        if (this.chips.length >= CHIPS) this.chips.shift();
        const { vx = 0, vy = 0, vz = 0, life = 2.2, size = 4, colour = 0x9a9080, stretch = 1 } = options;
        this.colour.set(colour);
        this.chips.push({ x, y, z, vx, vy, vz, life, age: 0, size, stretch, r: this.colour.r, g: this.colour.g, b: this.colour.b, ax: random(0, 6), ay: random(0, 6), sx: random(-9, 9), sy: random(-9, 9) });
    }

    ground(x, z) { return Terrain.elevation(x, z); }

    smoke(x, y, z, { size = 13, dark = 0.5, speed = 22, life = 3.4, alpha = 0.34 } = {}) {
        const tone = new THREE.Color(dark, dark * 0.97, dark * 0.93);
        this.sprite(PUFF, x, y, z, { vx: 9 + random(-4, 4), vy: speed * random(0.8, 1.25), vz: 4 + random(-4, 4), life: life * random(0.8, 1.2), size: size * random(0.7, 1.1), grow: size * 0.85,
            colour: tone, alpha, drag: 0.15, spin: random(-0.4, 0.4), fadeIn: 0.18 });
    }

    flame(x, y, z, size = 16) {
        this.sprite(FLAME, x + random(-0.2, 0.2) * size, y, z + random(-0.2, 0.2) * size, { vy: size * random(1.1, 1.9), life: random(0.4, 0.75), size: size * random(0.7, 1.2), grow: -size * 0.7, colour: 0xf2480c, alpha: 0.95, boost: 1.15, wide: 0.75 });
        if (Math.random() < 0.3) this.ember(x, y + size * 0.4, z);
    }

    ember(x, y, z) {
        this.sprite(MOTE, x, y, z, { vx: random(-14, 22), vy: random(24, 60), vz: random(-14, 18), life: random(0.7, 1.5), size: random(1.6, 2.8), colour: 0xffa040, boost: 3, drag: 0.5 });
    }

    dust(x, z, { count = 4, size = 10, colour = 0xb7a27c, spread = 12, alpha = 0.4, lift = 12, life = 1 } = {}) {
        const y = this.ground(x, z);
        for (let i = 0; i < count; i++) this.sprite(PUFF, x + random(-spread, spread), y + 3, z + random(-spread, spread), { vx: random(-spread, spread) * 1.4, vy: random(0.4, 1.2) * lift, vz: random(-spread, spread) * 1.4,
            life: life * random(0.7, 1.4), size: size * random(0.7, 1.2), grow: size * 1.1 / life, colour, alpha, drag: 1.6, spin: random(-0.6, 0.6) });
    }

    sparks(x, y, z, { count = 7, colour = 0xffd27a, speed = 90 } = {}) {
        for (let i = 0; i < count; i++) this.sprite(SPARK, x, y, z, { vx: random(-speed, speed), vy: random(0.1, 1) * speed, vz: random(-speed, speed), life: random(0.16, 0.4), size: random(2.4, 4.6), colour, boost: 3, gravity: 260, drag: 1 });
        this.sprite(SPARK, x, y, z, { life: 0.12, size: 17, colour, boost: 1.6, alpha: 0.8 });
    }

    debris(x, y, z, { count = 8, colour = 0x9a9080, speed = 100, size = 4, spread = 8, stretch = 1 } = {}) {
        for (let i = 0; i < count; i++) this.chip(x + random(-spread, spread), y + random(0, spread), z + random(-spread, spread), { vx: random(-speed, speed), vy: random(0.4, 1.5) * speed, vz: random(-speed, speed),
            size: size * random(0.5, 1.4), colour, stretch: random(1, stretch), life: random(1.4, 2.6) });
    }

    splash(x, z, size = 1) {
        for (let i = 0; i < 16 * size; i++) { const a = random(0, 6.28), s = random(20, 75) * size; this.sprite(DROP, x, 2, z, { vx: Math.cos(a) * s, vy: random(60, 170) * size, vz: Math.sin(a) * s, life: random(0.5, 1), size: random(2.5, 5.5), colour: 0xdff2f4, alpha: 0.9, gravity: 280, drag: 0.2 }); }
        for (let i = 0; i < 5 * size; i++) this.sprite(PUFF, x + random(-8, 8), 6, z + random(-8, 8), { vy: random(20, 60), life: random(0.5, 0.9), size: 18 * size, grow: 26, colour: 0xe8f4f4, alpha: 0.5 });
        for (let i = 0; i < 2; i++) this.ripple(x, z, 26 + i * 20, 70 * size);
    }

    ripple(x, z, size = 20, grow = 40, alpha = 0.6) { this.sprite(RING, x, 1.8, z, { life: 1.5, size, grow, colour: 0xeaf6f6, alpha, fadeIn: 0.05 }); }

    boulder(x, z) {
        const y = this.ground(x, z);
        if (Terrain.data.shore && Terrain.sample(Terrain.data.shore, x, z) < -10) return this.splash(x, z, 1.1);
        this.dust(x, z, { count: 12, size: 24, spread: 22, lift: 34, alpha: 0.6 });
        this.debris(x, y + 4, z, { count: 12, speed: 120, size: 5, colour: 0x8a7a62 });
        this.sprite(RING, x, y + 3, z, { life: 0.5, size: 20, grow: 170, colour: 0xd8c39a, alpha: 0.5 });
    }

    fireburst(x, z) {
        const y = this.ground(x, z);
        for (let i = 0; i < 16; i++) { const a = random(0, 6.28), r = random(0, 46); this.flame(x + Math.cos(a) * r, y + 8, z + Math.sin(a) * r, random(20, 38)); }
        for (let i = 0; i < 12; i++) this.ember(x + random(-30, 30), y + 10, z + random(-30, 30));
        for (let i = 0; i < 6; i++) this.smoke(x + random(-26, 26), y + 24, z + random(-26, 26), { size: 26, dark: 0.12, speed: 40, alpha: 0.5 });
        this.fires = (this.fires || []).filter(fire => fire.until > this.now);
        this.fires.push({ x, z, until: this.now + 5 });
    }

    collapse(x, y, z, w, d, h, colour, wood) {
        for (let i = 0; i < 60; i++) this.dust(x + random(-w, w) * 0.55, z + random(-d, d) * 0.55, { count: 1, size: 62, spread: 26, lift: 46, alpha: 0.85, life: 2.1, colour: i % 3 ? 0xcfc3aa : 0xa8987c });
        for (let i = 0; i < 44; i++) this.debris(x + random(-w, w) * 0.4, y + random(0.1, 0.9) * h, z + random(-d, d) * 0.4, { count: 1, speed: 80, size: 8, stretch: 2.6, colour: i % 3 ? colour : wood });
        for (let i = 0; i < 10; i++) this.smoke(x + random(-w, w) * 0.35, y + 20, z + random(-d, d) * 0.35, { size: 46, dark: 0.16, speed: 38, life: 5, alpha: 0.6 });
    }

    update(now, deltaSeconds) {
        this.now = now;
        if (this.fires) for (const fire of this.fires) {
            if (fire.until < now) continue;
            for (let i = 0; i < 2; i++) if (Math.random() < deltaSeconds * 34) {
                const a = random(0, 6.28), r = random(0, 58), px = fire.x + Math.cos(a) * r, pz = fire.z + Math.sin(a) * r;
                this.flame(px, this.ground(px, pz) + 5, pz, random(11, 22));
            }
        }
        const { spot, look, paint } = this.mesh.geometry.attributes;
        let count = 0;
        for (let i = this.sprites.length - 1; i >= 0; i--) {
            const p = this.sprites[i];
            p.age += deltaSeconds;
            if (p.age >= p.life) { this.sprites[i] = this.sprites[this.sprites.length - 1]; this.sprites.pop(); continue; }
            const slow = Math.exp(-p.drag * deltaSeconds);
            p.vx *= slow; p.vz *= slow; p.vy = (p.vy - p.gravity * deltaSeconds) * (p.gravity ? 1 : slow);
            p.x += p.vx * deltaSeconds; p.y += p.vy * deltaSeconds; p.z += p.vz * deltaSeconds;
            p.angle += p.spin * deltaSeconds;
        }
        for (const p of this.sprites) {
            const t = p.age / p.life, fade = Math.min(1, t / p.fadeIn) * (1 - t * t);
            spot.setXYZW(count, p.x, p.y, p.z, Math.max(0.1, p.size + p.grow * t) * (p.kind === RING ? 2 : 1));
            look.setXYZW(count, p.kind, p.seed, p.angle, p.wide);
            paint.setXYZW(count++, p.r, p.g, p.b, p.alpha * fade);
        }
        this.mesh.geometry.instanceCount = count;
        this.mesh.visible = count > 0;
        for (const attribute of [spot, look, paint]) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, count * 4); attribute.needsUpdate = true; }

        const { dummy, chipMesh } = this;
        let chips = 0;
        for (let i = this.chips.length - 1; i >= 0; i--) {
            const c = this.chips[i];
            c.age += deltaSeconds;
            if (c.age >= c.life) { this.chips.splice(i, 1); continue; }
            c.vy -= 420 * deltaSeconds;
            c.x += c.vx * deltaSeconds; c.y += c.vy * deltaSeconds; c.z += c.vz * deltaSeconds;
            const floor = this.ground(c.x, c.z) + c.size * 0.3;
            if (c.y < floor) { c.y = floor; c.vy = Math.abs(c.vy) * 0.3; c.vx *= 0.5; c.vz *= 0.5; c.sx *= 0.4; c.sy *= 0.4; }
            c.ax += c.sx * deltaSeconds; c.ay += c.sy * deltaSeconds;
            dummy.position.set(c.x, c.y, c.z);
            dummy.rotation.set(c.ax, c.ay, 0);
            const shrink = Math.min(1, (c.life - c.age) * 3);
            dummy.scale.set(c.size * c.stretch * shrink, c.size * shrink, c.size * shrink);
            dummy.updateMatrix();
            chipMesh.setMatrixAt(chips, dummy.matrix);
            chipMesh.instanceColor.setXYZ(chips++, c.r, c.g, c.b);
        }
        chipMesh.count = chips;
        chipMesh.visible = chips > 0;
        chipMesh.instanceMatrix.needsUpdate = chipMesh.instanceColor.needsUpdate = true;
    }

    projectiles(onScreen, fiery) {
        for (const mesh of Object.values(this.shots)) mesh.count = 0;
        ProjectileSystem.forEachActive(p => {
            if (!onScreen(p.x, p.y) || !FogOfWar.isVisible(p.x, p.y)) return;
            const mesh = this.shots[p.type];
            if (!mesh || mesh.count >= 420) return;
            const t = p.totalDist ? Math.min(1, p.traveled / p.totalDist) : 0;
            const base = p.totalDist ? Terrain.elevation(p.startX, p.startY) * (1 - t) + Terrain.elevation(p.targetX, p.targetY) * t : Terrain.elevation(p.x, p.y);
            const y = base + p.height, climb = p.seenHeight === undefined ? 0 : y - p.seenHeight, { dummy } = this;
            const moved = p.seenX === undefined ? 0 : Math.hypot(p.x - p.seenX, p.y - p.seenY);
            if (moved > 0.5) p.climb = climb / moved;
            if (moved > 0.5 || p.seenX === undefined) { p.seenHeight = y; p.seenX = p.x; p.seenY = p.y; }
            dummy.position.set(p.x, y, p.y);
            this.direction.set(Math.cos(p.angle), p.climb || 0, Math.sin(p.angle)).normalize();
            dummy.quaternion.setFromUnitVectors(this.ahead, this.direction);
            if (p.config.arcHeight) dummy.rotateX((p.traveled || 0) * 0.03);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            mesh.setMatrixAt(mesh.count++, dummy.matrix);
            if (p.type === 'pitch_pot') { this.flame(p.x, y, p.y, 11); if (Math.random() < 0.6) this.smoke(p.x, y, p.y, { size: 8, dark: 0.12, speed: 8, life: 1, alpha: 0.4 }); }
            else if (p.type === 'naval_bomb' || p.type === 'catapult_stone') { if (Math.random() < 0.6) this.smoke(p.x, y, p.y, { size: 6, dark: 0.6, speed: 3, life: 0.8, alpha: 0.28 }); }
            else if ((p.type === 'arrow' || p.type === 'bolt') && fiery(p)) this.flame(p.x, y, p.y, 6);
        });
        for (const mesh of Object.values(this.shots)) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
    }

    // Replace the flat canvas effects while the 3D field is showing.
    takeOver(system) {
        const high = (x, z) => this.ground(x, z) + 28;
        Object.assign(system, {
            emitHitSpark: (x, z) => this.sparks(x, high(x, z), z),
            emitBlood: (x, z) => { this.sparks(x, high(x, z), z, { count: 3 }); this.dust(x, z, { count: 2, size: 7 }); },
            emitDust: (x, z) => this.dust(x, z, { count: 7, size: 14, spread: 18 }),
            emitBuildingRubble: () => {},
            emitGatherSparkle: (x, z, type) => this.debris(x, high(x, z), z, { count: 3, speed: 46, size: 1.9, stretch: 2,
                colour: { wood: 0xb98a55, stone: 0xa9a498, gold: 0xf0c040, food: 0x86a848 }[type] || 0xb98a55 }),
            emitArrowImpact: (x, z) => this.dust(x, z, { count: 2, size: 5, spread: 3, alpha: 0.5 }),
            emitSiegeImpact: (x, z) => this.boulder(x, z),
            emitMasonryChips: (x, z) => { this.debris(x, high(x, z), z, { count: 6, speed: 80, size: 3.6 }); this.dust(x, z, { count: 2, size: 11, spread: 8 }); },
            emitFireburst: (x, z) => this.fireburst(x, z),
            emitNavalImpact: (x, z) => Terrain.sample(Terrain.data.shore, x, z) < 0 ? this.splash(x, z, 1.4) : (this.boulder(x, z), this.fireburst(x, z)),
            emitUnitTrainEffect: (x, z) => this.dust(x, z, { count: 8, size: 12, spread: 16, alpha: 0.5 })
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
    if (kind === 'catapult_stone') f.use(0x8d8778, 'rock').ball(0, 0, 0, 8.5, { seg: 7, rings: 5, lump: 0.16, flat: true });
    if (kind === 'pitch_pot') { f.use(0x4a3428, 'plain').ball(0, 0, 0, 7, { seg: 8 }).use(0xff8030, 'plain', { glow: 1 }).cyl(0, 6, 0, 2.6, 3, { seg: 6 }); }
    if (kind === 'naval_bomb') f.use(0x2d2a28, 'metal').ball(0, 0, 0, 6, { seg: 9 }).use(0xffa040, 'plain', { glow: 1 }).cyl(0, 5, 0, 1.2, 4, { seg: 5 });
    return f.finish();
}
