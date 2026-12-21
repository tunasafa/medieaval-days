import * as THREE from '../../vendor/three/three.module.min.js';

// The battlefield is drawn into a picture of its own, then brought to the screen:
//
//   smaller than the screen   AMD FidelityFX Super Resolution 1 (FSR 1): EASU enlarges along
//                             the edges instead of smearing them, then RCAS sharpens a little.
//   as large as the screen    copied as it is.
//   larger (Ultra)            shrunk, each screen pixel the mean of those under it.
//
// The picture holds what the screen would: tone-mapped colour in sRGB, 8 bits a channel. FSR 1
// expects exactly that. three.js tone-maps and encodes for the screen and for XR headset targets
// only, so the picture is flagged as one; in three r180 the flag changes nothing else (the tone
// mapping, the output colour space, and the format of a multisampled buffer). Its edge smoothing
// (multisampling) can change at any moment, unlike the screen's, which is fixed with the page.
//
// EASU and RCAS follow ffx_fsr1.h from AMD FidelityFX (MIT licence), Copyright (c) 2021
// Advanced Micro Devices, Inc., without the packed half-precision paths.

const vertexShader = /* glsl */`
    in vec3 position;
    void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const head = /* glsl */`
    precision highp float; precision highp int; precision highp sampler2D;
    uniform sampler2D source; uniform vec2 inSize, outSize;
    out vec4 colour;
    vec3 tap(ivec2 at) { return texelFetch(source, clamp(at, ivec2(0), ivec2(inSize) - 1), 0).rgb; }`;

// Edge Adaptive Spatial Upsampling: twelve neighbours, a filter shaped and turned along the
// local edge, clamped to the four nearest so it cannot ring.
const easu = head + /* glsl */`
    float luma(vec3 c) { return c.g + 0.5 * (c.r + c.b); }
    void edge(inout vec2 dir, inout float len, float w, float lA, float lB, float lC, float lD, float lE) {
        float dirX = lD - lB, dirY = lE - lA;
        float lenX = clamp(abs(dirX) / max(max(abs(lD - lC), abs(lC - lB)), 1e-5), 0.0, 1.0);
        float lenY = clamp(abs(dirY) / max(max(abs(lE - lC), abs(lC - lA)), 1e-5), 0.0, 1.0);
        dir += vec2(dirX, dirY) * w;
        len += (lenX * lenX + lenY * lenY) * w;
    }
    void lobe(inout vec3 sum, inout float weight, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
        vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len;
        float d2 = min(dot(v, v), clp);
        float wB = 0.4 * d2 - 1.0, wA = lob * d2 - 1.0;
        wB *= wB; wA *= wA;
        float w = (1.5625 * wB - 0.5625) * wA;
        sum += c * w; weight += w;
    }
    void main() {
        vec2 pp = gl_FragCoord.xy * (inSize / outSize) - 0.5, fp = floor(pp);
        pp -= fp;
        ivec2 o = ivec2(fp);
        //    b c
        //  e f g h
        //  i j k l
        //    n o
        vec3 bC = tap(o + ivec2(0, -1)), cC = tap(o + ivec2(1, -1));
        vec3 eC = tap(o + ivec2(-1, 0)), fC = tap(o), gC = tap(o + ivec2(1, 0)), hC = tap(o + ivec2(2, 0));
        vec3 iC = tap(o + ivec2(-1, 1)), jC = tap(o + ivec2(0, 1)), kC = tap(o + ivec2(1, 1)), lC = tap(o + ivec2(2, 1));
        vec3 nC = tap(o + ivec2(0, 2)), oC = tap(o + ivec2(1, 2));
        float bL = luma(bC), cL = luma(cC), eL = luma(eC), fL = luma(fC), gL = luma(gC), hL = luma(hC);
        float iL = luma(iC), jL = luma(jC), kL = luma(kC), lL = luma(lC), nL = luma(nC), oL = luma(oC);
        vec2 dir = vec2(0.0);
        float len = 0.0;
        edge(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL);
        edge(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL);
        edge(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL);
        edge(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);
        float dirR = dot(dir, dir);
        bool level = dirR < 1.0 / 32768.0;          // no edge to follow
        dir = level ? vec2(1.0, 0.0) : dir * inversesqrt(dirR);
        len *= 0.5;
        len *= len;
        float stretch = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
        vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
        float lob = 0.5 - 0.29 * len, clp = 1.0 / lob;
        vec3 sum = vec3(0.0);
        float weight = 0.0;
        lobe(sum, weight, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, bC);
        lobe(sum, weight, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, cC);
        lobe(sum, weight, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, iC);
        lobe(sum, weight, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, jC);
        lobe(sum, weight, vec2(0.0, 0.0) - pp, dir, len2, lob, clp, fC);
        lobe(sum, weight, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, eC);
        lobe(sum, weight, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, kC);
        lobe(sum, weight, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, lC);
        lobe(sum, weight, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, hC);
        lobe(sum, weight, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, gC);
        lobe(sum, weight, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, oC);
        lobe(sum, weight, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, nC);
        vec3 least = min(min(fC, gC), min(jC, kC)), most = max(max(fC, gC), max(jC, kC));
        colour = vec4(clamp(sum / weight, least, most), 1.0);
    }`;

// Robust Contrast Adaptive Sharpening: a cross of five, sharpened only as far as the
// neighbours allow, so it neither clips nor rings. `sharpness` is in stops: 0 is the most.
const rcas = head + /* glsl */`
    uniform float sharpness;
    void main() {
        ivec2 at = ivec2(gl_FragCoord.xy);
        vec3 b = tap(at + ivec2(0, 1)), d = tap(at - ivec2(1, 0)), e = tap(at), f = tap(at + ivec2(1, 0)), h = tap(at - ivec2(0, 1));
        vec3 least = min(min(b, d), min(f, h)), most = max(max(b, d), max(f, h));
        vec3 hitMin = least / max(4.0 * most, 1e-5);
        vec3 hitMax = (1.0 - most) / min(4.0 * least - 4.0, -1e-5);
        vec3 lobeRGB = max(-hitMin, hitMax);
        float lobe = max(-0.1875, min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.0)) * exp2(-sharpness);
        colour = vec4(clamp((lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0), 0.0, 1.0), 1.0);
    }`;

// Same size: one read at the screen pixel's middle. Larger: four filtered reads a quarter of a
// screen pixel from it, which together cover the area under that pixel (at exactly twice the
// size each lands on one pixel of the picture, and the result is their mean).
const fit = head + /* glsl */`
    void main() {
        vec2 at = gl_FragCoord.xy / outSize;
        if (inSize.x <= outSize.x * 1.01) { colour = vec4(texture(source, at).rgb, 1.0); return; }
        vec2 q = 0.25 / outSize;
        vec3 sum = texture(source, at + vec2(-q.x, -q.y)).rgb + texture(source, at + vec2(q.x, -q.y)).rgb
                 + texture(source, at + vec2(-q.x, q.y)).rgb + texture(source, at + vec2(q.x, q.y)).rgb;
        colour = vec4(sum * 0.25, 1.0);
    }`;

const pass = (fragmentShader, extra = {}) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { source: { value: null }, inSize: { value: new THREE.Vector2() }, outSize: { value: new THREE.Vector2() }, ...extra }
});

// A picture holding raw 8-bit sRGB, as the screen does.
function picture(samples, xr) {
    const target = new THREE.WebGLRenderTarget(4, 4, { samples, depthBuffer: xr, stencilBuffer: false, generateMipmaps: false,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    target.texture.internalFormat = 'RGBA8';
    if (xr) {
        target.texture.colorSpace = THREE.SRGBColorSpace;
        target.isXRRenderTarget = true;
    }
    return target;
}

export class Upscaler {
    constructor() {
        this.samples = 0;
        this.scene = picture(0, true);       // the battlefield, at the drawing resolution
        this.middle = picture(0, false);     // EASU's result, at the screen's
        this.easu = pass(easu);
        this.rcas = pass(rcas, { sharpness: { value: 0.25 } });
        this.fit = pass(fit);
        const triangle = new THREE.BufferGeometry();
        triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        this.sheet = new THREE.Mesh(triangle, this.fit);
        this.sheet.frustumCulled = false;
        this.stage = new THREE.Scene();
        this.stage.add(this.sheet);
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.size = new THREE.Vector2(4, 4);
        this.mode = 'copy';
    }

    // Edge smoothing: samples a pixel (multisampling), 0 for none.
    setSmoothing(samples) {
        if (samples === this.samples) return;
        this.samples = this.scene.samples = samples;
        this.scene.dispose();                // made again, with the new samples, at its next use
    }

    // `width` and `height` are the picture to draw, in pixels; the screen's are the renderer's.
    setSize(width, height) {
        this.size.set(width, height);
        this.scene.setSize(width, height);
    }

    // Draw the scene into the picture, then bring it to the screen.
    render(renderer, scene, camera) {
        const screen = renderer.getDrawingBufferSize(new THREE.Vector2()), size = this.size;
        renderer.setRenderTarget(this.scene);
        renderer.render(scene, camera);
        const step = (material, source, inSize, target) => {
            material.uniforms.source.value = source;
            material.uniforms.inSize.value.copy(inSize);
            material.uniforms.outSize.value.copy(screen);
            this.sheet.material = material;
            renderer.setRenderTarget(target);
            renderer.render(this.stage, this.camera);
        };
        // Within a hundredth of the screen counts as the same size: a copy, no sharpening.
        this.mode = size.x < screen.x * 0.99 ? 'fsr' : 'copy';
        if (this.mode === 'fsr') {
            if (this.middle.width !== screen.x || this.middle.height !== screen.y) this.middle.setSize(screen.x, screen.y);
            step(this.easu, this.scene.texture, size, this.middle);
            step(this.rcas, this.middle.texture, screen, null);
        } else step(this.fit, this.scene.texture, size, null);
        renderer.setRenderTarget(null);
    }

    dispose() {
        for (const thing of [this.scene, this.middle, this.easu, this.rcas, this.fit, this.sheet.geometry]) thing.dispose();
    }
}
