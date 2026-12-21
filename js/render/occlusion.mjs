import * as THREE from '../../vendor/three/three.module.min.js';
import { shared } from './shading.mjs';

// Contact shade: corners, eaves, feet and tree roots gather soft shade. The
// solid scene is drawn once (at full size on Ultra, half on High) for its depth, the shade is gathered
// around every point, and the materials read the result while they are lit.

const vertexShader = 'varying vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const gather = /* glsl */`
    precision highp float; precision highp sampler2D;
    varying vec2 vAt;
    uniform sampler2D depthMap; uniform vec2 texel; uniform vec2 span; uniform float far, reach;
    vec3 placeAt(vec2 at) { return vec3((at - 0.5) * span, -texture2D(depthMap, at).r * far); }
    void main() {
        vec3 p = placeAt(vAt);
        if (p.z < -far * 0.99) { gl_FragColor = vec4(1.0); return; }
        vec3 l = p - placeAt(vAt - vec2(texel.x, 0.0)), r = placeAt(vAt + vec2(texel.x, 0.0)) - p, d = p - placeAt(vAt - vec2(0.0, texel.y)), u = placeAt(vAt + vec2(0.0, texel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, shade = 0.0;
        for (int i = 0; i < 14; i++) {
            float t = (float(i) + 0.5) / 14.0, a = turn + float(i) * 2.39996;
            vec2 at = vAt + vec2(cos(a), sin(a)) * t * t * reach / span;
            vec3 v = placeAt(at) - p;
            float most = reach * (0.35 + t * 0.65), close = max(0.0, 1.0 - dot(v, v) / (most * most * 2.0));
            shade += max(0.0, dot(v, n) - 0.9) / (length(v) + 2.5) * close;
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - shade / 14.0 * 3.1, 0.0, 1.0)), 1.0);
    }`;
const smooth = /* glsl */`
    precision highp float; precision highp sampler2D;
    varying vec2 vAt;
    uniform sampler2D shadeMap, depthMap; uniform vec2 along; uniform float far;
    void main() {
        float here = texture2D(depthMap, vAt).r * far, sum = 0.0, total = 0.0;
        for (int i = -3; i <= 3; i++) {
            vec2 at = vAt + along * float(i);
            float w = exp(-abs(texture2D(depthMap, at).r * far - here) * 0.09) * (1.0 - abs(float(i)) * 0.2) + 1e-4;
            sum += texture2D(shadeMap, at).r * w; total += w;
        }
        gl_FragColor = vec4(vec3(sum / total), 1.0);
    }`;

export class Occlusion {
    constructor() {
        this.depth = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
        this.shade = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false }));
        const make = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])) });
        const depthMap = this.depth.depthTexture;
        this.gather = make(gather, { depthMap, texel: new THREE.Vector2(), span: new THREE.Vector2(), far: 1, reach: 62 });
        this.smooth = make(smooth, { shadeMap: null, depthMap, along: new THREE.Vector2(), far: 1 });
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.scene = new THREE.Scene();
        this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.gather);
        this.sheet.frustumCulled = false;
        this.scene.add(this.sheet);
        this.enabled = true;
        this.scale = 0.5;                   // of the drawn picture: full at Ultra, half at High
        shared.occlusionMap.value = this.shade[0].texture;
        shared.depthMap.value = this.depth.depthTexture;
    }

    // `size` is the picture the scene is drawn into, in pixels (js/render/upscale.mjs).
    render(renderer, scene, camera, strength = 1, size = renderer.getDrawingBufferSize(new THREE.Vector2())) {
        const frame = shared.occlusionFrame.value;
        if (!this.enabled) { frame.z = 0; return; }
        const w = Math.ceil(size.x * this.scale), h = Math.ceil(size.y * this.scale);
        if (this.depth.width !== w || this.depth.height !== h) for (const target of [this.depth, ...this.shade]) target.setSize(w, h);
        frame.set(size.x, size.y, 0);
        // Borrow the depth materials the shadow pass already uses.
        const swapped = [], hidden = [];
        scene.traverseVisible(mesh => {
            if (!mesh.isMesh) return;
            if (mesh.castShadow && mesh.customDepthMaterial) swapped.push([mesh, mesh.material]); else hidden.push(mesh);
        });
        for (const [mesh] of swapped) mesh.material = mesh.customDepthMaterial;
        for (const mesh of hidden) mesh.visible = false;
        const shadows = renderer.shadowMap.autoUpdate, background = scene.background;
        renderer.shadowMap.autoUpdate = false;
        scene.background = null;
        renderer.setRenderTarget(this.depth);
        renderer.clear();
        renderer.render(scene, camera);
        for (const [mesh, material] of swapped) mesh.material = material;
        for (const mesh of hidden) mesh.visible = true;
        scene.background = background;
        const far = camera.far - camera.near, { gather, smooth } = this;
        gather.uniforms.texel.value.set(1 / w, 1 / h);
        gather.uniforms.span.value.set((camera.right - camera.left) / camera.zoom, (camera.top - camera.bottom) / camera.zoom);
        gather.uniforms.far.value = smooth.uniforms.far.value = far;
        const pass = (material, target) => { this.sheet.material = material; renderer.setRenderTarget(target); renderer.render(this.scene, this.camera); };
        pass(gather, this.shade[0]);
        smooth.uniforms.shadeMap.value = this.shade[0].texture;
        smooth.uniforms.along.value.set(1 / w, 0);
        pass(smooth, this.shade[1]);
        smooth.uniforms.shadeMap.value = this.shade[1].texture;
        smooth.uniforms.along.value.set(0, 1 / h);
        pass(smooth, this.shade[0]);
        renderer.setRenderTarget(null);
        renderer.shadowMap.autoUpdate = shadows;
        frame.z = strength;
    }
}
