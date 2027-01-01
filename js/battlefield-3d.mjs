import * as THREE from '../vendor/three/three.module.min.js';
import { shared, prepareShading, modelMaterial, skyTable } from './render/shading.mjs';
import { Landscape, WEATHER } from './render/terrain.mjs';
import { Occlusion } from './render/occlusion.mjs';
import { Upscaler } from './render/upscale.mjs';
import { remakeWaves } from './render/water.mjs';
import { surfacesReady, forgetSurfaces, LAYER } from './render/surfaces.mjs';
import { natureModel, castingLightly, shadeLightly, haunchModel, plantFor, plantHeight, grownHeight } from './render/nature.mjs';
import { Effects, reloadFilms } from './render/effects.mjs';
import { Wakes } from './render/wakes.mjs';
import { stationModel, lineModel, carModel, ropeModel, hangsFrom } from './render/lifts.mjs';
import { TOOL_OF, GRIP, toolModel, seedBag, spreadNet, NET_TOP, ringRope, RING, FLOATS, netFloat, fishModel,
    TEAM, harness, HARNESS_RING, trace, ploughModel, ploughWheels, PLOUGH_AXLE, SWINGLETREE,
    siteModel, wallScaffold, scaffoldRise, HOIST, hoistTower, hoistWheel, hoistArm, hoistRope, hoistLoad } from './render/crafts.mjs';
import { cartBody, cartWheels, cartLoad, WHEEL, BED, SHAFT } from './render/carts.mjs';
import { witchHouse } from './render/witch.mjs';
import { villageModel, mootModel, mootStone } from './render/village.mjs';
import { buildingModel, wallModel, wallFooting, wallCorner, gateModel, bridgeModel, rubbleModel, buildingVents, buildingGuests, WALL_HEIGHT, GATE_CLEARANCE } from './render/architecture.mjs';
import { soilModel, cornerModel, scarecrowModel, farmPortrait, cropModel, layoutOf, cropOnTile, CROP_OF } from './render/farms.mjs';
import { figureModel, Performer } from './render/figures.mjs';

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 32000);
const scene = new THREE.Scene();
const raycaster = new THREE.Raycaster();
const pickPoint = new THREE.Vector2();
const dummy = new THREE.Object3D();
const shear = new THREE.Matrix4();
const projected = new THREE.Vector3();
const normal = new THREE.Vector3();
const colour = new THREE.Color(), normalHue = new THREE.Color();
const batches = new Map();
const viewSettings = GAME_CONFIG.battlefieldView;
const radians = THREE.MathUtils.degToRad;
const restingYaw = radians(viewSettings.heading), restingPitch = radians(viewSettings.elevation);
const minPitch = radians(viewSettings.minElevation), maxPitch = radians(viewSettings.maxElevation);
let yaw = restingYaw, pitch = restingPitch;
let occlusion = null, upscaler = null;
let renderer = null, unavailable = false;
let landscape = null, effects = null, wakes = null, sun = null, sunDirection = new THREE.Vector3();
let solidMaterial, siteMaterial, plantMaterial, ghostMaterial, rings;
let ghost = null, wallGhost = null;
let overlaySize = '', lastCamera = [], visionVersion = -1, visionMoving = false, visionGoal, visibilityPixels;
let focusX = 0, focusY = 0, focusHeight = null, reach = 0, groundHalfDepth = 0;
let hoverPoint = null, hoveredUnit = null, lastNow = 0, landRevision = -1;
let frameCost = 16, resolution = 1, resolutionAt = 0, slowChecks = 0, roof = Infinity, roofAt = 0;
let stirredAt = -Infinity;             // when something in view last moved

// Graphics levels. Auto starts where js/machine.js places this computer and steps down
// while even the coarsest resolution of a level cannot keep up. Normal is the floor.
// `finest` is drawn pixels per screen point: Ultra draws twice as finely as any screen and
// shrinks the picture (supersampling), High goes as fine as the screen, Normal one per point
// at most. A picture smaller than the screen is enlarged with FSR 1 (js/render/upscale.mjs),
// which wants smooth edges to start from, so every level smooths them: `samples` a pixel.
// Safari draws straight onto the screen instead (see `direct`), smoothed there where `smooth`.
// `shade` is the contact shading's resolution, `blur` the shadow edge.
const LEVELS = [
    { name: 'Ultra', pixels: 8.3e6, finest: 2, beyondScreen: true, lowest: 0.9, shadow: 4096, blur: 1.4, soft: true, shade: 1, samples: 4, smooth: true },
    { name: 'High', pixels: 3.7e6, finest: 1.5, lowest: 0.7, shadow: 2048, blur: 2.4, soft: true, shade: 0.5, samples: 4, smooth: true },
    { name: 'Normal', pixels: 2.1e6, finest: 1, lowest: 0.55, shadow: 1024, blur: 1, soft: false, shade: 0, samples: 4, smooth: false }
];
const NORMAL = LEVELS.length - 1;
const readGraphics = readGraphicsSetting, saveGraphics = saveGraphicsSetting;
let level = 0, graphicsChoice = readGraphics().choice, graphicsCard = '', smoothEdges = false;
let contextLost = false, recoveryMode = false, awaitingFrame = false, recoveryTimer = 0;
// Safari reports a generic GPU even on Retina displays. Avoid allocating both
// a 4x multisample target and a full Retina upscaling pass on Auto.
const webKit = navigator.vendor === 'Apple Computer, Inc.';
// Safari gives a page far less room on the graphics card than Chrome, Edge or Firefox do. FSR's
// pictures and passes (three to four times the memory and pixel work on a 5K screen) made it
// drop the 3D view at the start of every map, and the frames came unevenly. There the battlefield
// is drawn straight onto the screen, as before FSR; everywhere else it goes through FSR.
const direct = webKit;
const compactBuffers = () => recoveryMode || (webKit && graphicsChoice === 'auto');
const selectedLevel = () => graphicsChoice === 'auto' ? autoLevel() : GRAPHICS_LEVELS[graphicsChoice];

// The level Auto uses: what the machine suggests, or lower if this card already proved slower.
function autoLevel() {
    const saved = readGraphics(), suggested = suggestedGraphicsLevel(graphicsCard).level;
    return Math.min(NORMAL, Math.max(suggested, saved.card === graphicsCard ? saved.auto || 0 : 0));
}

function applyLevel(next) {
    level = next;
    const look = LEVELS[level];
    if (!renderer) return;
    const type = look.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (renderer.shadowMap.type !== type || sun.shadow.mapSize.x !== look.shadow) {
        renderer.shadowMap.type = type;
        sun.shadow.mapSize.setScalar(look.shadow);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        scene.traverse(mesh => { for (const material of [].concat(mesh.material || [])) material.needsUpdate = true; });
    }
    sun.shadow.radius = look.blur;
    occlusion.enabled = look.shade > 0;
    occlusion.scale = look.shade;
    upscaler?.setSmoothing(compactBuffers() ? 0 : look.samples);
    // A new level shows at once, sharper or softer; slow frames still pull it down from there.
    resolution = finestResolution();
    resolutionAt = performance.now();
    frameCost = 16;
    slowChecks = 0;
    overlaySize = '';
}

function setGraphics(choice) {
    graphicsChoice = choice;
    recoveryMode = false;
    saveGraphics({ choice, recoveryCard: null });
    applyLevel(selectedLevel());
}
const performers = new Map(), standing = new Map(), remains = [], corpses = [];
const gates = new WeakMap(), bars = [], settledWear = new Set();

function activate(inputCanvas) {
    if (renderer) return true;
    if (unavailable || !Terrain.active() || !tilemap?.isLoaded) return false;
    const layer = document.createElement('canvas');
    layer.className = 'battlefield-3d';
    layer.setAttribute('aria-hidden', 'true');
    // Through FSR the screen needs no edge smoothing: the picture brought to it has its own
    // (js/render/upscale.mjs). Drawn straight onto it (Safari), the screen smooths edges itself,
    // chosen with the drawing surface, once per page; after a graphics reset, without.
    graphicsCard = graphicsSupport().card || '';
    recoveryMode = readGraphics().recoveryCard === graphicsCard;
    const smooth = smoothEdges = direct && !recoveryMode && LEVELS[selectedLevel()].smooth;
    const graphics = layer.getContext('webgl2', { alpha: false, antialias: smooth, powerPreference: 'high-performance' });
    if (!graphics) {
        unavailable = true;
        showBattlefieldNotice(graphicsSupport().why || 'The graphics card refused to draw the battlefield. Restart the browser and try again.');
        return false;
    }
    graphicsCard = graphicsCardName(graphics);
    renderer = new THREE.WebGLRenderer({ canvas: layer, context: graphics, alpha: false, antialias: smooth });
    renderer.info.autoReset = false;            // count every pass of a picture, not just the last
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    inputCanvas.before(layer);
    inputCanvas.parentElement.classList.add('has-battlefield-3d');
    layer.addEventListener('webglcontextlost', losePictures);
    layer.addEventListener('webglcontextrestored', restoreLostPictures);

    setTimeout(() => window.dispatchEvent(new Event('battlefield-ready')));
    prepareShading(renderer);
    occlusion = new Occlusion();
    upscaler = direct ? null : new Upscaler();
    solidMaterial = modelMaterial();
    siteMaterial = modelMaterial({ cut: true });
    plantMaterial = modelMaterial({ plant: true });
    ghostMaterial = modelMaterial({ ghost: true });
    sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(LEVELS[level].shadow);
    sun.shadow.radius = LEVELS[level].blur;
    scene.add(sun, sun.target);
    const world = GAME_CONFIG.world;
    shared.worldSize.value.set(world.width, world.height);
    const width = Math.ceil(world.width / 64), height = Math.ceil(world.height / 64);
    visibilityPixels = new Uint8Array(width * height);
    visionGoal = new Uint8Array(width * height);
    shared.worldVision.value = new THREE.DataTexture(visibilityPixels, width, height, THREE.RedFormat);
    shared.worldVision.value.minFilter = shared.worldVision.value.magFilter = THREE.LinearFilter;
    effects = new Effects(scene);
    effects.takeOver(ParticleSystem);
    wakes = new Wakes(scene);
    rings = ringBatch();
    applyLevel(recoveryMode ? NORMAL : selectedLevel());
    raiseLandscape();
    preparePortraits();
    return true;
}

function losePictures(event) {
    event.preventDefault();
    contextLost = true;
    recoveryMode = true;
    awaitingFrame = true;
    saveGraphics({ recoveryCard: graphicsCard });
    console.warn('Battlefield WebGL context lost', event.statusMessage, graphicsCard, LEVELS[level].name, renderer.domElement.width, renderer.domElement.height);
    showBattlefieldNotice('The browser lost the 3D view. Restoring it at lower graphics settings…');
    clearTimeout(recoveryTimer);
    recoveryTimer = setTimeout(() => {
        if (contextLost) showBattlefieldNotice('The browser could not restore the 3D view. Reload to restart with lower graphics settings.');
    }, 12000);
}

// A driver reset loses everything on the graphics card. three.js uploads again what it still
// holds; what was made there once, or dropped from memory after upload, is made again here.
function restoreLostPictures() {
    clearTimeout(recoveryTimer);
    contextLost = false;
    lastNow = 0;
    applyLevel(NORMAL);
    forgetSurfaces();
    prepareShading(renderer);
    reloadFilms();
    remakeWaves();
    landRevision = -1;                       // the ground and the sky's light, made once per map
    studio.scene = null;                     // the portrait studio has a sky of its own
    preparePortraits();
}

function raiseLandscape() {
    if (landRevision === Terrain.revision) return;
    landRevision = Terrain.revision;
    if (landscape) { scene.remove(landscape.group); landscape.dispose(); }
    const weather = WEATHER[Terrain.data.climate];
    shared.mist.value.set(weather.mist);
    // Shade is lit by the whole sky, clouds included, so it stays softer than pure blue.
    shared.skyLight.value?.dispose();
    shared.skyLight.value = skyTable({ zenith: colour.set(weather.zenith).lerp(normalHue.set(weather.horizon), 0.55).getHex(), horizon: weather.horizon, ground: weather.earth });
    shared.skyPower.value = weather.ambient * 1.15;
    shared.airTone.value.set(weather.horizon).lerp(normalHue.set(weather.sun), 0.25).multiplyScalar(0.8);
    renderer.toneMappingExposure = weather.exposure * 0.95;
    // Backgrounds skip the tone mapping, so do it here: the land must fade into exactly this colour.
    const beyond = shared.mist.value.clone().multiplyScalar(renderer.toneMappingExposure), darkest = Math.min(beyond.r, beyond.g, beyond.b);
    const offset = darkest < 0.08 ? darkest - 6.25 * darkest * darkest : 0.04;
    scene.background = beyond.setRGB(beyond.r - offset, beyond.g - offset, beyond.b - offset, THREE.LinearSRGBColorSpace);
    sun.color.set(weather.sun);
    sun.intensity = weather.power;
    sunDirection.set(-0.42, weather.height, 0.72).normalize();
    shared.cloudShade.value = weather.cloud;
    effects.settle(Terrain.data.climate, weather);
    wakes.clear();
    Farms.keepGround();
    Terrain.settleBuildings();
    landscape = new Landscape(scene, Terrain.data, plantMaterial);
    landscape.waterUniforms.sunDirection.value.copy(sunDirection);
    prepareShaders();
    for (const key of [...batches.keys()]) if (key.startsWith('nature:')) { scene.remove(batches.get(key)); batches.delete(key); }
    settledWear.clear();
}

// Have every shader built before the first picture. A driver takes from a few hundredths of a
// second to whole seconds over one, and otherwise would do so in the middle of the first
// blast, the first building site or the first soldier.
function prepareShaders() {
    const stage = new THREE.Group(), shape = new THREE.BufferGeometry(), clips = modelMaterial({ clips: new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType) });
    for (const name of ['position', 'normal', 'color']) shape.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
    for (const material of [solidMaterial, siteMaterial, plantMaterial, ghostMaterial, clips]) stage.add(createBatch(shape, material, 1));
    const before = renderer.getRenderTarget(), shades = new THREE.Group();
    for (const material of [solidMaterial, siteMaterial, plantMaterial, clips]) shades.add(new THREE.InstancedMesh(shape, material.userData.depth, 1));
    const debris = new THREE.InstancedMesh(shape, solidMaterial.userData.depth, 1);      // flying pieces have a colour each
    debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
    shades.add(debris);
    renderer.setRenderTarget(upscaler?.scene || null);
    renderer.compile(scene, camera);
    renderer.compile(stage, camera, scene);
    renderer.setRenderTarget(occlusion.depth);       // the shadow map's kind of target: plain, no screen colours
    renderer.compile(shades, camera, scene);
    renderer.setRenderTarget(before);
    for (const batch of [...stage.children, ...shades.children]) batch.dispose();
    shape.dispose();
}

// Flat rings and brackets on the ground under the selection.
function ringBatch() {
    const geometry = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2);
    geometry.setAttribute('mark', new THREE.InstancedBufferAttribute(new Float32Array(512 * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, uniforms: { time: shared.time },
        vertexShader: 'attribute vec4 mark; varying vec2 vAt; varying vec4 vMark; void main() { vAt = position.xz * 2.0; vMark = mark; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vAt; varying vec4 vMark; uniform float time;
            void main() { float square = step(1.0, vMark.a), d = mix(length(vAt), max(abs(vAt.x), abs(vAt.y)), square), w = fwidth(d) * 1.6 + 0.015;
                float line = smoothstep(w, w * 0.4, abs(d - 0.93)), angle = atan(vAt.y, vAt.x);
                float corner = square > 0.5 ? smoothstep(0.62, 0.66, min(abs(vAt.x), abs(vAt.y)) ) : 1.0;
                float a = line * corner + smoothstep(0.55, 1.0, d) * step(d, 0.95) * 0.2;
                if (a < 0.01) discard; gl_FragColor = vec4(vMark.rgb, a); }` });
    const mesh = new THREE.InstancedMesh(geometry, material, 512);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    scene.add(mesh);
    return mesh;
}

function ring(x, z, width, depth, hex, square = 0, angle = 0) {
    if (rings.count >= 512) return;
    const y = Terrain.elevation(x, z), e = 14;
    normal.set(Terrain.elevation(x - e, z) - Terrain.elevation(x + e, z), 2 * e, Terrain.elevation(x, z - e) - Terrain.elevation(x, z + e)).normalize();
    dummy.position.set(x, y + 1.5, z);
    dummy.quaternion.setFromUnitVectors(dummy.up, square ? dummy.up : normal);
    dummy.rotateY(angle);
    dummy.scale.set(width, 1, depth);
    dummy.updateMatrix();
    colour.set(hex);
    rings.geometry.attributes.mark.setXYZW(rings.count, colour.r, colour.g, colour.b, square);
    rings.setMatrixAt(rings.count++, dummy.matrix);
}

function updateCamera() {
    const { width, height } = GAME_CONFIG.canvas, zoom = gameState.zoomLevel || 1;
    const halfWidth = width / (2 * zoom), halfHeight = height / (2 * zoom);
    const wantX = gameState.camera.x + halfWidth, wantY = gameState.camera.y + halfHeight;
    const goal = Terrain.active() ? Terrain.elevation(wantX, wantY) : 0;
    const jumped = Math.hypot(wantX - focusX, wantY - focusY) > 900;
    if (focusHeight === null || jumped) focusHeight = goal;
    const parameters = [width, height, zoom, gameState.camera.x, gameState.camera.y, yaw, pitch, focusHeight];
    if (parameters.every((value, i) => value === lastCamera[i])) return;
    lastCamera = parameters;
    focusX = wantX;
    focusY = wantY;
    groundHalfDepth = halfHeight / Math.sin(pitch);
    reach = Math.hypot(halfWidth, groundHalfDepth) + 330;
    Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight });
    camera.updateProjectionMatrix();
    const distance = 8500;
    camera.position.set(focusX + Math.sin(yaw) * Math.cos(pitch) * distance, focusHeight + Math.sin(pitch) * distance, focusY + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(focusX, focusHeight, focusY);
    camera.updateMatrixWorld();
    // Haze gathers towards the far edge of the view, more of it the more land is in sight.
    const deep = 1 / (2 * groundHalfDepth), x = -Math.sin(yaw) * deep, z = -Math.cos(yaw) * deep;
    shared.air.value.set(x, z, 0.35 - focusX * x - focusY * z, 0.18 * THREE.MathUtils.smoothstep(groundHalfDepth, 350, 1900));
}

// The shadow map follows the view and moves in whole texels, so edges hold still.
function aimSun() {
    const extent = Math.min(3600, reach * 0.94), shadow = sun.shadow.camera;
    if (Math.abs(shadow.right - extent) > 1) {
        Object.assign(shadow, { left: -extent, right: extent, top: extent, bottom: -extent, near: 200, far: 9000 });
        shadow.updateProjectionMatrix();
        sun.shadow.bias = -0.00035;
        sun.shadow.normalBias = extent / 900;
    }
    const texel = extent * 2 / sun.shadow.mapSize.x, right = normal.set(sunDirection.z, 0, -sunDirection.x).normalize().clone(), up = right.clone().cross(sunDirection).negate().normalize();
    const point = new THREE.Vector3(focusX, focusHeight, focusY), u = point.dot(right), v = point.dot(up);
    point.addScaledVector(right, Math.round(u / texel) * texel - u).addScaledVector(up, Math.round(v / texel) * texel - v);
    sun.target.position.copy(point);
    sun.position.copy(point).addScaledVector(sunDirection, 4600);
    sun.target.updateMatrixWorld();
}

function updateVision(delta) {
    const revision = FogOfWar.getRevision(), { width, height } = shared.worldVision.value.image;
    if (visionVersion !== revision) {
        const mapped = FogOfWar.isLandMapped();
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const state = FogOfWar.getState(x * 64 + 32, y * 64 + 32);
            visionGoal[y * width + x] = state === 2 ? 255 : state === 1 || mapped ? 122 : 0;
        }
        if (visionVersion === -1) visibilityPixels.set(visionGoal);
        visionVersion = revision;
        visionMoving = true;
    }
    if (!visionMoving) return;
    const pace = Math.max(4, Math.round(delta * 620));
    visionMoving = false;
    for (let i = 0; i < visionGoal.length; i++) {
        const gap = visionGoal[i] - visibilityPixels[i];
        if (!gap) continue;
        visibilityPixels[i] += Math.max(-pace, Math.min(pace, gap));
        visionMoving = true;
    }
    shared.worldVision.value.needsUpdate = true;
}

function onScreen(x, z, margin = 0) {
    const dx = x - focusX, dz = z - focusY;
    if (dx * dx + dz * dz > (reach + margin) ** 2) return false;
    const m = camera.matrixWorld.elements;
    return Math.abs(dx * m[0] + dz * m[2]) <= camera.right + margin + 120 && Math.abs(dx * m[8] + dz * m[10]) <= groundHalfDepth + margin + 420;
}

function batchFor(key, geometry, material, capacity = 64) {
    let batch = batches.get(key);
    if (batch && batch.count >= batch.instanceMatrix.count) {
        // Grow by replacing the batch. Existing instances are copied across.
        const bigger = createBatch(batch.geometry, batch.material, batch.instanceMatrix.count * 2);
        bigger.count = batch.count;
        bigger.instanceMatrix.array.set(batch.instanceMatrix.array);
        for (const name of ['tint', 'pose']) bigger.userData[name].array.set(batch.userData[name].array);
        scene.remove(batch);
        batch.dispose();
        batches.set(key, batch = bigger);
        scene.add(batch);
    }
    if (!batch) {
        batch = createBatch(geometry(), material, capacity);
        batches.set(key, batch);
        scene.add(batch);
    }
    return batch;
}

function createBatch(source, material, capacity) {
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color', 'make', 'rim', 'skin', 'crack']) if (source.attributes[name]) geometry.setAttribute(name, source.attributes[name]);
    // Solid models read which pieces break off under damage; those that never break say so here.
    if (!geometry.attributes.crack && !source.attributes.skin) geometry.setAttribute('crack', new THREE.BufferAttribute(new Uint8Array(source.attributes.position.count), 1, true));
    if (source.index) geometry.setIndex(source.index);
    geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
    geometry.userData = source.userData;
    geometry.boundingBox = source.boundingBox;
    geometry.boundingSphere = source.boundingSphere;
    const batch = new THREE.InstancedMesh(geometry, material, capacity);
    for (const name of ['tint', 'pose']) {
        const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
        batch.userData[name] = attribute;
    }
    Object.assign(batch, { count: 0, frustumCulled: false, castShadow: true, receiveShadow: true, customDepthMaterial: material.userData.depth });
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return shadeLightly(batch);
}

const white = new THREE.Color(1, 1, 1);

function put(batch, matrix, tint = white, wear = 0, a = 0, b = 0, c = 1, d = 0) {
    const i = batch.count++;
    matrix.toArray(batch.instanceMatrix.array, i * 16);
    batch.userData.tint.setXYZW(i, tint.r, tint.g, tint.b, wear);
    batch.userData.pose.setXYZW(i, a, b, c, d);
}

// Lean a wall along the slope it stands on.
const lean = (grade, stretch = 1) => shear.set(stretch, 0, 0, 0, grade * stretch, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
// Sections have any length, but plain ones share a few models, drawn a touch longer or shorter to fit.
const wallLong = (wall, opening) => opening ? Math.round(wall.length) : Math.max(60, Math.round(wall.length / 20) * 20);
const wallKey = (people, type, wall, opening) => `wall:${people}:${type}:${wallLong(wall, opening)}:${wall.depth}:${opening}`;
// Where walls meet at an angle: one of them carries the post. Worked out anew only when walls come or go.
const corners = { stamp: '', of: new Map() };
function findCorners() {
    let stamp = '';
    const walls = getAllBuildings().filter(building => building.wallFootprint), ends = new Map();
    for (const wall of walls) stamp += wall.id + ',';
    if (stamp === corners.stamp) return;
    corners.stamp = stamp; corners.of.clear();
    for (const building of walls) for (const end of wallEnds(building.wallFootprint)) {
        const key = `${building.player}:${end.x.toFixed(1)}:${end.y.toFixed(1)}`, { cx, cy } = building.wallFootprint, away = Math.hypot(cx - end.x, cy - end.y);
        if (!ends.has(key)) ends.set(key, []);
        ends.get(key).push({ building, x: end.x, y: end.y, dx: (cx - end.x) / away, dy: (cy - end.y) / away });
    }
    for (const [first, ...others] of ends.values()) {
        if (!others.some(other => first.dx * other.dx + first.dy * other.dy > -0.998)) continue;
        if (!corners.of.has(first.building)) corners.of.set(first.building, []);
        corners.of.get(first.building).push(first);
    }
}
const wallLean = (wall, opening) => lean(wallGround(wall).grade, wall.length / wallLong(wall, opening));

function setPlace(x, y, z, angle = 0, scale = 1, rise = scale) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(scale, rise, scale);
    dummy.updateMatrix();
    return dummy.matrix;
}

const teamTones = new Map();
function teamTone(entity) {
    const hex = getFactionColor(entity);
    if (!teamTones.has(hex)) teamTones.set(hex, new THREE.Color(hex));
    return teamTones.get(hex);
}

// Chips and leaves fly when a resource visibly loses a piece.
const lastStage = new WeakMap(), CHIPS = { wood: { colour: 0x7c8a4c, stretch: 1.6 }, stone: { colour: 0xa09a8e, dusty: true }, gold: { colour: 0xd9a032, dusty: true }, food: { colour: 0x8f9a4a } };
function stageOf(object, x, z) {
    if (object.type !== 'resource') return 0;
    const stage = object.amount > 0 ? resourceStage(object) : 4, before = lastStage.get(object);
    if (stage !== before) {
        lastStage.set(object, stage);
        if (before !== undefined && stage > before) effects.debris(x, Terrain.elevation(x, z) + (object.resourceType === 'wood' ? 44 : 14), z, { count: stage === 4 ? 16 : 10, speed: 60, size: 3.2, spread: object.width * 0.2, wood: false, ...CHIPS[object.resourceType] });
    }
    return Math.min(3, stage);
}

// A plant for close views throws the shadow of its light version.
const plantIn = (name, climate, far, stage = 0) => far ? natureModel(name, climate, true, stage) : castingLightly(natureModel(name, climate, false, stage), natureModel(name, climate, true, stage));

function drawScenery(now) {
    const climate = Terrain.data.climate, wide = (gameState.zoomLevel || 1) * resolution < 0.5;
    // Nearest first: what a tree hides is then never painted.
    const inView = [], aheadX = Math.sin(yaw), aheadZ = Math.cos(yaw);
    for (const object of gameState.worldObjects) {
        const x = object.x + object.width / 2, z = object.y + object.height / 2;
        if (onScreen(x, z, object.width) && FogOfWar.isLandmarkKnown(object)) inView.push({ object, x, z, near: x * aheadX + z * aheadZ });
    }
    inView.sort((a, b) => b.near - a.near);
    for (const { object, x, z } of inView) {
        if (object.type === 'bridge') {
            const vertical = object.orientation === 'vertical', length = vertical ? object.height : object.width, width = vertical ? object.width : object.height;
            const people = object.player && object.player !== 'neutral' ? getCivilizationId(object.player) : 'stone';
            const batch = batchFor(`bridge:${people}:${length}:${width}`, () => bridgeModel(length, width, people), solidMaterial, 8);
            put(batch, setPlace(x, Terrain.elevation(x, z) - 13, z, vertical ? Math.PI / 2 : 0));
            continue;
        }
        if (!object.spriteName || (object.type !== 'decoration' && object.type !== 'resource')) continue;
        const felled = Felling.treePose(object, now), stage = stageOf(object, x, z);
        if (object.type === 'resource' && !(object.amount > 0) && !felled) continue;
        const plant = plantFor(object.spriteName, climate), tall = plantHeight[plant];
        const seed = (object.id * 0.6180339) % 1, scale = (grownHeight[plant] ? grownHeight[plant] * treeGrowth(object) / tall : tall ? object.height * (object.type === 'decoration' ? 0.31 : 0.41) / tall : object.width / 104) * (0.88 + seed * 0.24);
        const batch = batchFor((wide ? 'nature:far:' : 'nature:') + plant + (stage ? ':' + stage : ''), () => plantIn(plant, climate, wide, stage), plantMaterial, stage ? 16 : 256);
        dummy.position.set(x, Terrain.elevation(x, z) - 1, z);
        if (felled && felled.angle) {
            const heading = felled.heading ?? (felled.sign || 1) * Math.PI / 2;
            dummy.quaternion.setFromAxisAngle(normal.set(Math.cos(heading), 0, -Math.sin(heading)), Math.abs(felled.angle));
            dummy.rotateY(seed * 6.28);
        } else dummy.rotation.set(0, seed * 6.28, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        put(batch, dummy.matrix);
    }
}

// A dock stands level on its bank, with piles reaching down into the water.
const docks = new WeakMap();
function dockLevel(building) {
    if (!docks.has(building)) {
        let level = 12;
        for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) level = Math.max(level, Math.min(34, Terrain.elevation(building.x + building.width * u / 4, building.y + building.height * v / 4)));
        docks.set(building, level);
    }
    return docks.get(building);
}

// Where flames can catch on the outside of a model, highest parts first.
const burning = new WeakMap();
function fireSpots(building, geometry, height) {
    if (!geometry) {
        const { ux, uy } = building.wallFootprint || { ux: 1, uy: 0 };
        return [-50, 10, 45].map(along => [ux * along, WALL_HEIGHT * 0.96, uy * along]);
    }
    if (!burning.has(geometry)) {
        probe.geometry = geometry;
        probe.matrixWorld.identity();
        const caster = new THREE.Raycaster(), spots = [], from = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
        for (let i = 0; i < 70; i++) {
            const a = i * 2.4, r = Math.sqrt((i + 0.5) / 70) * 0.45;
            caster.set(from.set(Math.cos(a) * r * building.width, height + 60, Math.sin(a) * r * building.height), down);
            const hit = caster.intersectObject(probe, false)[0];
            if (hit && hit.point.y > 18) spots.push(hit.point.toArray());
        }
        // Start high up, then always take the place furthest from all fires so far.
        spots.sort((a, b) => b[1] - a[1]);
        const chosen = spots.splice(0, 1), most = Math.round(Math.min(15, 6 + building.width / 70));
        while (spots.length && chosen.length < most) { const far = spots.map(p => Math.min(...chosen.map(q => Math.hypot(p[0] - q[0], p[2] - q[2])))), k = far.indexOf(Math.max(...far)); chosen.push(...spots.splice(k, 1)); }
        burning.set(geometry, chosen.length ? chosen : [[0, height * 0.7, 0]]);
    }
    return burning.get(geometry);
}

// Damage comes in stages: threads of smoke, small fires that spread and grow, then a blaze that sheds masonry.
// Somebody is at the site with tools out, not just on the way. Opponents' builders do not
// say which site they work on, so anyone hard at work close by counts.
function atWork(building) {
    const x = building.x + building.width / 2, z = building.y + building.height / 2, reach = Math.hypot(building.width, building.height) / 2 + 50;
    return getNearbyUnits({ x, y: z }, reach).some(unit => unit.state === 'building' && unit.player === building.player && (!unit.buildTargetId || unit.buildTargetId === building.id));
}

// Pieces that just broke off fall in a spray of stones and dust; mended ones go back up in a puff.
function breakPieces(building, people, x, y, z, was, wear) {
    const wall = building.wallFootprint, model = wall ? wallModel(wallLong(wall, getWallOpening(building)), wall.depth, getWallOpening(building), people) : buildingModel(building, people);
    const angle = wall ? -Math.atan2(wall.uy, wall.ux) : 0, c = Math.cos(angle), s = Math.sin(angle);
    for (const piece of model.userData.pieces) {
        const broke = was < piece.at && wear >= piece.at, mended = was >= piece.at && wear < piece.at;
        if (!broke && !mended) continue;
        const px = x + piece.x * c + piece.z * s, pz = z - piece.x * s + piece.z * c, py = y + piece.y, size = Math.min(1.6, Math.max(0.5, piece.size / 30));
        if (broke) {
            effects.debris(px, py, pz, { count: Math.round(4 + size * 5), speed: 55, size: 2.5 + size * 2.5, spread: piece.size * 0.3, dusty: true, colour: piece.colour });
            effects.dust(px, pz, { count: Math.round(3 + size * 3), size: 12 + size * 8, spread: 6 + piece.size * 0.4, alpha: 0.45 });
        } else effects.dust(px, pz, { count: 2, size: 10 + size * 4, spread: 4 + piece.size * 0.3, alpha: 0.3 });
    }
}

function drawDamage(building, x, y, z, height, wear, wall, people, delta) {
    const spots = fireSpots(building, wall ? null : batches.get(`building:${people}:${building.type}:${building.width}:${building.height}`)?.geometry, height), base = wall ? 15 : 20 + Math.min(building.width, 700) * 0.04;
    spots.forEach(([fx, fy, fz], i) => {
        const begin = (wall ? 0.5 : 0.3) + 0.5 * i / spots.length, burning = Math.min(1, (wear - begin) / 0.2), seed = building.id * 1.7 + i * 5.3;
        if (burning > 0.05) effects.blaze(x + fx, y + fy - 2, z + fz, base * (0.35 + 0.65 * burning) * (0.75 + 0.45 * (seed * 0.618 % 1)), seed, delta);
        else if (i < 3 && wear > 0.16 + i * 0.05) for (let n = effects.often(1.7, delta); n--;) effects.smoke(x + fx, y + fy, z + fz, { size: wall ? 8 : 13, dark: 0.22, speed: 26, life: 4, alpha: 0.34 });
    });
    if (wear > 0.62 && !wall) for (let n = effects.often((wear - 0.5) * 3, delta); n--;) { const [fx, fy, fz] = spots[Math.floor(Math.random() * spots.length)]; effects.debris(x + fx, y + fy * 0.8, z + fz, { count: 2, speed: 45, size: 5, dusty: true, colour: 0x8f8676 }); }
}

// The sculpted parts of a figure have no UVs. Project the casting one triangle
// at a time in its final pose, preserving the original shade in the folds.
const statues = new Map();
function statueOf(type, people, light) {
    const key = people + type + light, figure = figureModel(type, people);
    if (!statues.has(key) && figure.geometry) {
        const shape = figure.posed(light), { position, normal, color, make, uv } = shape.attributes;
        const stone = people === 'night-court', base = new THREE.Color(stone ? 0xb7b2c4 : people === 'iron-host' ? 0x929e97 : 0xaca190);
        for (let i = 0; i < position.count; i += 3) {
            const axis = d => Math.abs(normal.array[i * 3 + d] + normal.array[i * 3 + d + 3] + normal.array[i * 3 + d + 6]);
            const x = axis(0), y = axis(1), z = axis(2), up = y > Math.max(x, z);
            for (let j = i; j < i + 3; j++) {
                const shade = 0.26 + 0.74 * make.getW(j) / 255, grain = stone ? 3.2 : 1;
                uv.setXY(j, grain * (up || z > x ? position.getX(j) : position.getZ(j)), grain * (up ? position.getZ(j) : position.getY(j)));
                color.setXYZ(j, base.r * shade, base.g * shade, base.b * shade);
                make.setXYZW(j, stone ? LAYER.rock : LAYER.bronze, 0, 0, 0);
            }
        }
        shape.setAttribute('rim', new THREE.BufferAttribute(new Uint16Array(position.count * 4), 4));
        statues.set(key, shape);
    }
    return statues.get(key);
}

function drawGuests(building, people, x, y, z, tone, wear, now, guests = buildingGuests(building, people)) {
    const climate = Terrain.data.climate, zoom = (gameState.zoomLevel || 1) * resolution;
    guests.forEach((guest, i) => {
        const [kind, name] = guest.kind.split(':'), place = () => setPlace(x + guest.x, y + guest.y, z + guest.z, guest.ry, guest.s);
        if (kind === 'plant') {
            if (name.startsWith('crop') && zoom < 0.3) return;
            const far = zoom < 0.5 && !name.startsWith('crop'); put(batchFor((far ? 'nature:far:' : 'nature:') + name, () => plantIn(name, climate, far), plantMaterial, 256), place());
        } else if (kind === 'statue') {
            const light = zoom < 1.4, shape = statueOf(name, people, light); if (shape) put(batchFor(`statue:${people}:${name}${light ? ':far' : ''}`, () => shape, solidMaterial, 16), place(), tone, wear);
        } else {
            // The only flock there is belongs to one people.
            const breed = name === 'sheep' ? 'warlike-clan' : people, figure = figureModel(name, breed);
            if (!figure.geometry || (wear > 0.55 && name !== 'engine' && name !== 'dummy')) return;       // the animals bolt when it burns
            const far = lightFigures(), batch = batchFor(`figure:${breed}:${name}${far ? ':far' : ''}`, () => far ? figure.aliveDistant : figure.alive, figure.material ||= modelMaterial({ clips: figure.clips }), 64);
            const [start, frames, seconds] = figure.rows.idle, phase = (now / 1000 / seconds + i * 0.37 + building.id * 0.13) % 1; dummy.position.set(x + guest.x, y + guest.y, z + guest.z); dummy.rotation.set(0, guest.ry, 0); dummy.scale.setScalar(guest.s * (figure.scale || 1)); dummy.updateMatrix();
            put(batch, dummy.matrix, tone, 0, start + phase * frames, start + phase * frames, 1, 0);
        }
    });
}

// A field: earth, furrows and crop, tile by tile, with a fence corner at each end.
function drawField(farm, now, delta, burnt = 0) {
    const climate = Terrain.data.climate, people = getCivilizationId(farm.player), tone = teamTone(farm), wide = (gameState.zoomLevel || 1) * resolution < 0.5, { tiles } = layoutOf(farm);
    const done = farm.underConstruction ? getConstructionProgressPct(farm) / 100 : 1, crop = !burnt && done === 1 ? farm.crop : null, wear = burnt ? 1 : done < 1 ? 0 : 1 - farm.health / (farm.maxHealth || farm.health);
    const tool = Farms.ploughOf(farm), team = !burnt && done === 1 && tool ? drawTeam(farm, tool, people, tone, now, delta) : null, soil = crop?.phase === 'sow' ? tool : farm.crop?.tool || 0;
    const sown = crop ? (crop.phase === 'sow' ? crop.sown : 1) : burnt ? 1 : 0, sunk = burnt > 22 ? (burnt - 22) * 0.6 : 0;
    for (const tile of tiles) {
        if (tile.order > done) continue;
        const ploughed = team && crop.phase === 'sow' ? tile.furrow <= team.along : tile.order <= sown;
        const place = sunk ? setPlace(tile.x, tile.y - sunk, tile.z) : tile.matrix;
        put(batchFor(`farm:soil:${climate}:${ploughed}:${soil}`, () => soilModel(climate, ploughed, soil), solidMaterial, 256), place, tone, burnt ? 0.8 : 0);
        const plant = cropOnTile(crop, tile);
        if (!plant || tile.chance < wear * 0.8) continue;
        const { stage, size } = plant, kind = CROP_OF[people] || 'wheat', flip = tile.turn ? -1 : 1;
        normal.set(flip, size * [1, 1.06, 1.14][crop.tool || 0], flip);
        put(batchFor(`farm:${kind}:${stage}${wide ? ':far' : ''}`, () => cropModel(kind, stage, wide), plantMaterial, 256), dummy.matrix.copy(tile.matrix).scale(normal));
    }
    if (burnt) return;
    const { x, y, width, height } = farm, corners = [[x + 4, y + 4, 0], [x + 4, y + height - 4, Math.PI / 2], [x + width - 4, y + height - 4, Math.PI], [x + width - 4, y + 4, -Math.PI / 2]];
    for (const [px, pz, turn] of corners) put(batchFor(`farm:corner:${people}`, () => cornerModel(people), solidMaterial, 32), setPlace(px, Terrain.elevation(px, pz), pz, turn), tone, 0);
    const mx = x + width / 2, mz = y + height / 2, my = Terrain.elevation(mx, mz);
    if (done === 1) put(batchFor(`farm:scarecrow:${people}`, () => scarecrowModel(people), solidMaterial, 16), setPlace(mx, my, mz, 0.4), tone, 0);
    if (!settledWear.has(farm.id)) { settledWear.add(farm.id); Farms.keepGround(); landscape.wear(farm); }
    const visible = FogOfWar.isVisible(mx, mz);
    standing.set(farm.id, { building: farm, x: mx, y: my, z: mz, height: 40, people, seen: now, visible, done, wear, studied: 0 });
    if (visible) {
        if (done < 1 && atWork(farm)) for (let n = effects.often(3.5, delta); n--;) effects.dust(mx + (Math.random() - 0.5) * width * 0.8, mz + (Math.random() - 0.5) * height * 0.8, { count: 2, size: 14 });
        // Battered, it burns from more and more places.
        for (let i = 0; i < Math.round(wear * 6); i++) { const tile = tiles[(i * 23 + farm.id % 17) % tiles.length]; effects.blaze(tile.x, tile.y + 6, tile.z, 11, farm.id * 1.7 + i * 5.3, delta); }
    }
    if (farm.isSelected) frameField(farm);
    if (farm.isSelected || farm.underConstruction || farm.health < farm.maxHealth) bars.push({ entity: farm, x: mx, z: mz, height: my, modelHeight: 46, building: true, research: null });
}

function drawBuilding(building, now, delta) {
    if (building.type === 'farm') return drawField(building, now, delta);
    const x = building.x + building.width / 2, z = building.y + building.height / 2;
    const people = getCivilizationId(building.player), tone = teamTone(building), wall = building.wallFootprint;
    const opening = wall ? getWallOpening(building) : 0, ground = wall && wallGround(wall);
    // Plain sections meet end to end along the slope; a gate stands on the ground of its passage.
    const y = building.type === 'navy' ? dockLevel(building) : wall && !opening ? ground.level : Terrain.elevation(x, z), done = building.underConstruction ? getConstructionProgressPct(building) / 100 : 1;
    const wear = done < 1 ? 0 : Math.max(0, 1 - building.health / (building.maxHealth || building.health));
    const before = standing.get(building.id);
    let height;
    if (wall) {
        const angle = -Math.atan2(wall.uy, wall.ux);
        const key = wallKey(people, building.type, wall, opening), long = wallLong(wall, opening);
        const place = setPlace(x, y - 2, z, angle).clone().multiply(wallLean(wall, opening));
        const batch = batchFor((done < 1 ? 'site:' : '') + key, () => wallModel(long, wall.depth, opening, people), done < 1 ? siteMaterial : solidMaterial, 32);
        height = batch.geometry.boundingBox.max.y;
        put(batch, place, tone, wear, height * (0.12 + done * 0.9));
        for (const post of corners.of.get(building) || []) put(batchFor((done < 1 ? 'site:' : '') + 'wallcorner:' + people, () => wallCorner(people), done < 1 ? siteMaterial : solidMaterial, 16), setPlace(post.x, Terrain.elevation(post.x, post.y) - 2, post.y, angle), tone, wear * 0.4, height * (0.12 + done * 1.3));
        // Only where work has begun: a long run waits its turn without scaffolds.
        if (done > 0 && done < 1) {
            const level = Crafts.levelOf('building', building) ? 1 : 0;
            put(batchFor(`site:wall:${long}:${wall.depth}:${level}`, () => wallScaffold(long, wall.depth, WALL_HEIGHT, level), siteMaterial, 16), place, tone, 0, scaffoldRise(WALL_HEIGHT, done));
        }
        if (ground.dip + y - ground.level > 24) put(batchFor(`footing:${people}:${long}:${wall.depth}:${opening}`, () => wallFooting(long, wall.depth, opening, people), solidMaterial, 16), place, tone);
        if (opening && done === 1) {
            const open = !building.gateLocked && getNearbyUnits({ x, y: z }, 80).some(unit => isUnitOnBattlefield(unit) && unitMayUseGate(unit, building) && (unit.x - x) ** 2 + (unit.y - z) ** 2 <= 6400);
            const gate = gates.get(building) || { lift: 0 };
            gate.lift = THREE.MathUtils.clamp(gate.lift + (open ? delta : -delta) / 0.42, 0, 1);
            gates.set(building, gate);
            const eased = gate.lift * gate.lift * (3 - 2 * gate.lift);
            if (eased < 1) put(batchFor(`door:${people}:${opening}`, () => gateModel(people, opening), solidMaterial, 8), setPlace(x, y + eased * GATE_CLEARANCE, z, angle, 1, 1 - eased * 0.96), tone);
        }
    } else {
        const { lift } = building, turn = lift ? stationTurn(lift) : 0;
        const key = `building:${people}:${building.type}${lift ? lift.end : ''}:${building.width}:${building.height}`;
        const batch = batchFor((done < 1 ? 'site:' : '') + key, () => lift ? stationModel(people, lift.end) : buildingModel(building, people), done < 1 ? siteMaterial : solidMaterial, 16);
        height = batch.geometry.boundingBox.max.y;
        put(batch, setPlace(x, y, z, turn), tone, wear, height * (0.05 + done * 0.97));
        if (done === 1 && !lift) drawGuests(building, people, x, y, z, tone, wear, now);
        if (done < 1) {
            const tall = Math.min(height, building.type === 'town-center' ? 260 : 96);
            const craft = Crafts.levelOf('building', building);
            put(batchFor(`site:${building.width}:${building.height}:${Math.round(tall)}:${craft ? 1 : 0}`, () => siteModel(building.width, building.height, tall, craft ? 1 : 0), siteMaterial, 8), setPlace(x, y, z), tone, 0, scaffoldRise(Math.round(tall), done));
            if (craft === 2) drawHoist(building, people, x, z, tall, tone, delta);
        }
        if (!settledWear.has(building.id)) {
            settledWear.add(building.id);
            Terrain.settle(building);
            landscape.wear(building);
        }
    }
    const visible = FogOfWar.isVisible(x, z), research = getActiveResearchForBuilding(building);
    if (visible && before?.visible && !wall) {
        if (done < 1 && Math.floor(done * 8) > Math.floor(before.done * 8)) effects.raise(x, y, z, building.width, building.height, height * done * 0.8);
        if (before.done < 1 && done === 1) effects.finish(x, y, z, building.width, building.height);
        if (before.studied > 88 && !research) effects.triumph(x, y, z, Math.min(building.width, building.height), height);
    }
    if (visible && before?.visible && done === 1 && wear !== before.wear && !building.lift) breakPieces(building, people, x, y, z, before.wear, wear);
    standing.set(building.id, { building, x, y, z, height, people, seen: now, visible, done, wear, studied: research ? getResearchProgressPct(research) : 0 });
    if (visible) {
        const busy = research || building.trainingQueue?.length;
        // Keep courtyard effects on the completed model. Workshops still light
        // their fires and send up chimney smoke only while they're working.
        for (const [i, [vx, vy, vz, kind, rate, breaksAt]] of (done === 1 && !wall && !building.lift ? buildingVents(building, people) : []).entries()) {
            if (breaksAt && wear >= breaksAt) continue;
            if (kind === 'spray' || kind === 'lantern' || kind === 'violet' || kind === 'brazier') {
                if (wear > 0.6 || !onScreen(x + vx, z + vz, 40)) continue;
                const seed = building.id * 3 + i;
                if (kind === 'spray') {
                    if (gameState.zoomLevel * resolution > 0.65 && effects.often(rate, delta))
                        effects.spray(x + vx, y + vy, z + vz);
                } else if (kind === 'brazier') effects.blaze(x + vx, y + vy, z + vz, rate, seed, delta, { smoke: false, glow: 0.85 });
                else effects.lamplight(x + vx, y + vy, z + vz, rate, seed, kind === 'violet');
                continue;
            }
            if (kind === 'smoke' && !busy && (building.type === 'house' || building.type === 'town-center')) {
                if (wear <= 0.6 && gameState.zoomLevel * resolution > 0.6 && onScreen(x + vx, z + vz, 80) && effects.often(rate * 0.65, delta))
                    effects.smoke(x + vx, y + vy, z + vz, { size: 10, speed: 17, dark: 0.7, alpha: 0.23, life: 3.8 });
                continue;
            }
            if (kind !== 'torch' && !busy) continue;
            if (kind !== 'smoke') effects.blaze(x + vx, y + vy + (kind === 'torch' ? 2 : -3), z + vz, 9, building.id * 3 + i, delta, { smoke: false, glow: 0.7 });
            else for (let n = effects.often(rate * 1.6, delta); n--;) effects.smoke(x + vx, y + vy, z + vz, { size: 9, dark: building.type === 'blacksmith' ? 0.1 : 0.5, alpha: 0.32, life: 4 });
        }
        if (done < 1 && atWork(building)) for (let n = effects.often(3.5, delta); n--;) effects.dust(x + (Math.random() - 0.5) * building.width * 0.8, z + (Math.random() - 0.5) * building.height * 0.8, { count: 2, size: 14 });
        if (wear > 0.16) drawDamage(building, x, y, z, height, wear, wall, people, delta);
    }
    if (building.isSelected && !wall) ring(x, z, building.width * 1.04, building.height * 1.04, 0xe9f5b4, 1);
    if (building.isSelected || (wall && isWallRunSelected(building)) || building.underConstruction || building.health < building.maxHealth || research) {
        bars.push({ entity: building, x, z, height: y, modelHeight: height, building: true, research });
    }
}

// Buildings and troops that just vanished leave a collapse or a body behind.
function settleLosses(now) {
    const client = Multiplayer.isClient;
    for (const [id, record] of standing) {
        if (record.seen === now) continue;
        standing.delete(id);
        const { building, x, y, z, height, people } = record, wall = building.wallFootprint;
        const fell = client ? !findBuildingById(id) && FogOfWar.isVisible(x, z) : !(building.health > 0);
        if (!fell || !record.visible) continue;
        if (building.type === 'farm') { remains.push({ building, x, z, at: now, farm: true }); continue; }
        effects.collapse(x, y, z, wall ? wall.length * 0.7 : building.width * 0.8, wall ? 40 : building.height * 0.8, height * 0.7, 0x9c9282, 0x6d4b30);
        remains.push({ building, people, x, y, z, height, at: now, fall: building.type === 'town-center' ? 2.8 : 1.5, tone: teamTone(building).clone(), spin: Math.random() - 0.5 });
        const palace = building.type === 'town-center';
        if (typeof SFX !== 'undefined') SFX.collapse(x, z, wall ? 0 : palace ? 2 : 1);
    }
    for (const [id, performer] of performers) {
        if (performer.seen === now) continue;
        const { unit } = performer;
        if (unit.player === 'wild') { performers.delete(id); continue; }          // drawn on as a carcass
        const away = unit.state === 'embarked' || unit.state === 'garrisoned';
        const died = client ? !findUnitById(id) && performer.hurt && FogOfWar.isVisible(performer.x, performer.z) : unit.health <= 0 && !away;
        if (died && performer.visible) corpses.push({ performer, at: now });
        performers.delete(id);
    }
    if (corpses.length > 90) corpses.splice(0, corpses.length - 90);
}

function drawRemains(now, delta) {
    for (let i = remains.length - 1; i >= 0; i--) {
        const r = remains[i], age = (now - r.at) / 1000, wall = r.building.wallFootprint;
        if (age > 30) { remains.splice(i, 1); continue; }
        if (!onScreen(r.x, r.z, 200)) continue;
        if (r.farm) {
            drawField(r.building, now, delta, Math.max(0.01, age));
            if (age < 12) for (const [i, tile] of layoutOf(r.building).tiles.entries()) if (i % 9 === 4) effects.blaze(tile.x, tile.y + 5, tile.z, 15 * Math.min(1, (12 - age) / 6), i * 3.1, delta);
            continue;
        }
        const key = wall ? wallKey(r.people, r.building.type, wall, getWallOpening(r.building)) : `building:${r.people}:${r.building.type}:${r.building.width}:${r.building.height}`;
        const angle = wall ? -Math.atan2(wall.uy, wall.ux) : 0;
        if (age < r.fall) effects.crumble(r.x, r.y, r.z, wall ? wall.length * 0.8 : r.building.width * 0.85, wall ? 40 : r.building.height * 0.8, r.height * (1 - (age / r.fall) ** 2), delta, 0x9c9282, 0x6d4b30);
        else if (!r.down) { r.down = true; if (!wall) effects.billow(r.x, r.z, r.building.width * 0.34, { count: 26, size: 20 + r.building.width * 0.03, speed: 150, alpha: 0.7, life: 2 }); }
        if (age < r.fall && batches.has(key)) {
            const t = age / r.fall, drop = t * t;
            dummy.position.set(r.x + Math.sin(age * 60) * (1 - t) * 2.4, r.y - drop * r.height * 0.96, r.z);
            dummy.rotation.set(drop * 0.13 * r.spin, angle, drop * 0.2 * r.spin);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            if (wall) dummy.matrix.multiply(wallLean(wall, getWallOpening(r.building)));
            put(batchFor(key, null, solidMaterial), dummy.matrix, r.tone, 1);
        }
        const w = wall ? wallLong(wall, 0) : r.building.width * 0.72, d = wall ? wall.depth * 1.7 : r.building.height * 0.66, fade = Math.min(1, age / 1.2) - Math.max(0, (age - 24) / 6);
        put(batchFor(`rubble:${r.people}:${Math.round(w)}:${Math.round(d)}`, () => rubbleModel(w, d, r.people), solidMaterial, 8), setPlace(r.x, r.y - (1 - fade) * 22, r.z, angle), r.tone, 0.7);
        if (age > 1 && age < 13) for (let k = 0; k < (wall ? 1 : r.fall > 2 ? 8 : 4); k++) { const a = k * 2.4 + r.spin * 9, burn = Math.min(1, (age - 1) * 2, (13 - age) / 5) * (1 - k * 0.14); effects.blaze(r.x + Math.cos(a) * w * 0.26, r.y + 9, r.z + Math.sin(a) * d * 0.26, (wall ? 12 : 22) * burn, r.building.id + k * 3.1, delta, { glow: 0.8 }); }
        else if (age < 22) for (let n = effects.often(1.4, delta); n--;) effects.smoke(r.x + (Math.random() - 0.5) * w * 0.6, r.y + 12, r.z + (Math.random() - 0.5) * d * 0.6, { size: 17, dark: 0.16, life: 4.5, alpha: 0.32 });
    }
}

// The finest sculptures are for a close look at a few people. At the usual height, and in
// any large battle, the light ones look the same at a fifth of the work.
let figuresInView = 0, figuresBefore = 0;
function lightFigures() {
    figuresInView++;
    return gameState.zoomLevel * resolution < (figuresBefore > 60 ? 9 : 1.4);
}

// Where a load rests on someone's right shoulder
function shoulder({ x, y, z, heading, phase }) {
    const s = Math.sin(heading), c = Math.cos(heading);
    dummy.position.set(x - c * 5.4 + s * 1.5, y + 37 + Math.cos(phase * 12.566) * 0.7, z + s * 5.4 + c * 1.5);
    dummy.rotation.set(0.2, heading + 0.25, 0, 'YXZ');
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    dummy.rotation.order = 'XYZ';
    return dummy.matrix;
}

// A worker's cart (js/carts.js) trails behind like anything on wheels, and stands where it was left
// while its owner works. At a field it waits outside the crop.
const carts = new Map();
const turned = new THREE.Quaternion(), rolled = new THREE.Quaternion(), upright = new THREE.Vector3(0, 1, 0), across = new THREE.Vector3(1, 0, 0);
function trail(part, ax, az, rope, most) {
    const dx = ax - part.x, dz = az - part.z, away = Math.hypot(dx, dz) || 1, step = Math.max(0, Math.min(away - rope, most));
    part.x += dx / away * step; part.z += dz / away * step;
    if (step > 0.01) part.heading += Math.atan2(Math.sin(Math.atan2(dx, dz) - part.heading), Math.cos(Math.atan2(dx, dz) - part.heading)) * Math.min(1, step / 14 + 0.06);
    return step;
}
function drawCart(performer, unit, delta, now) {
    const { x, z, heading, people } = performer, level = Carts.inUse(unit), behind = away => ({ x: x - Math.sin(heading) * away, z: z - Math.cos(heading) * away, heading });
    let cart = carts.get(unit.id);
    if (!cart || cart.level !== level || Math.hypot(cart.bed.x - x, cart.bed.z - z) > 700) carts.set(unit.id, cart = { level, bed: behind(level === 2 ? 122 : 33), beast: behind(44), roll: 0, phase: 0, speed: 0 });
    cart.seen = now;
    const field = unit.state === 'gathering' && !unit.targetResource && Farms.at(x, z), most = Math.max(60, performer.speed * 2.4) * delta;
    let gone = 0, beastGone = 0;
    if (!field) {
        if (level === 2) { beastGone = trail(cart.beast, x, z, 42, most); gone = trail(cart.bed, cart.beast.x, cart.beast.z, 74, most * 1.5); }
        else gone = trail(cart.bed, x, z, 31, most);
    }
    cart.roll += gone / WHEEL[level];
    const { bed } = cart, s = Math.sin(bed.heading), c = Math.cos(bed.heading), reach = 26, y = Terrain.elevation(bed.x, bed.z);
    const pitch = Math.atan2(Terrain.elevation(bed.x - s * reach, bed.z - c * reach) - Terrain.elevation(bed.x + s * reach, bed.z + c * reach), reach * 2);
    turned.setFromAxisAngle(upright, bed.heading).multiply(rolled.setFromAxisAngle(across, pitch));
    const place = (up, roll = 0, rise = 1) => { dummy.position.set(0, up, 0).applyQuaternion(turned); dummy.position.x += bed.x; dummy.position.y += y; dummy.position.z += bed.z; dummy.quaternion.copy(turned); if (roll) dummy.quaternion.multiply(rolled.setFromAxisAngle(across, roll)); dummy.scale.set(1, rise, 1); dummy.updateMatrix(); return dummy.matrix; };
    put(batchFor(`cart:${people}:${level}`, () => cartBody(people, level), solidMaterial, 16), place(0), teamTone(unit));
    if (level === 2) setHitch(dummy.matrix, SHAFT);
    put(batchFor(`cart:wheels:${people}:${level}`, () => cartWheels(people, level), solidMaterial, 16), place(WHEEL[level], cart.roll % (Math.PI * 2)));
    const share = unit.gatheredAmount > 0 ? Math.min(1, unit.gatheredAmount / getUnitCarryCapacity(unit)) : unit.state === 'returning' ? 1 : 0;
    const kind = performer.meat ? 'food' : unit.gatherType || performer.goods || 'food';
    if (share > 0.04) put(batchFor(`cart:load:${kind}:${level}`, () => cartLoad(kind, level), solidMaterial, 16), place(BED[level], 0, 0.3 + share * 0.7));
    if (level !== 2) return;
    drawDraught(cart, cart.beast, people, beastGone, delta, teamTone(unit));
}
// Interpolate the same pose as the figure shader for equipment attached to a bone.
const boneMatrix = new THREE.Matrix4(), ofUnit = new THREE.Matrix4();
function attachment(figure, frame, bone) {
    const { data, width } = figure.clips.image, row = Math.floor(frame), part = frame - row;
    const o = (row * width + bone * 3) * 4, next = o + width * 4, m = i => data[o + i] + ((data[next + i] ?? data[o + i]) - data[o + i]) * part;
    boneMatrix.set(m(0), m(1), m(2), m(3), m(4), m(5), m(6), m(7), m(8), m(9), m(10), m(11), 0, 0, 0, 1);
    return ofUnit.copy(dummy.matrix).multiply(boneMatrix);
}
const hitch = [new THREE.Vector3(), new THREE.Vector3()], coupling = new THREE.Vector3(), lineVector = new THREE.Vector3();
function setHitch(matrix, [x, y, z]) {
    hitch[0].set(-x, y, z).applyMatrix4(matrix);
    hitch[1].set(x, y, z).applyMatrix4(matrix);
}
// Stretch a unit length of leather or rope between its two fastenings.
function strand(start, end, width) {
    const length = lineVector.subVectors(end, start).length();
    if (length < 0.01) return false;
    dummy.position.copy(start);
    dummy.quaternion.setFromUnitVectors(upright, lineVector.normalize());
    dummy.scale.set(width, length, width);
    dummy.updateMatrix();
    return true;
}
// The beast that draws a cart or a plough. `team` keeps its step from frame to frame.
function drawDraught(team, beast, people, gone, delta, tone) {
    const figure = figureModel('mount', people);
    if (!figure.geometry) return;
    const walking = gone > delta * 4, clip = walking ? 'walk' : 'idle', [start, frames, seconds] = figure.rows[clip], far = lightFigures();
    if (team.clip !== clip) { team.clip = clip; if (!walking) team.phase = 0; }
    team.phase = (team.phase + (walking ? gone / (figure.stride * (figure.scale || 1)) : delta / seconds)) % 1;
    const row = start + team.phase * frames;
    dummy.position.set(beast.x, Terrain.elevation(beast.x, beast.z), beast.z); dummy.rotation.set(0, beast.heading, 0); dummy.scale.setScalar((figure.scale || 1) * 0.86); dummy.updateMatrix();
    put(batchFor(`figure:${people}:mount${far ? ':far' : ''}`, () => far ? figure.aliveDistant : figure.alive, figure.material ||= modelMaterial({ clips: figure.clips }), 64), dummy.matrix, tone, 0, row, row, 1, 0);
    const torso = attachment(figure, row, figure.body), [x, y, z] = HARNESS_RING[figure.kind];
    put(batchFor('craft:harness:' + figure.kind, () => harness(figure.kind), solidMaterial, 16), torso, tone);
    for (let i = 0; i < 2; i++) {
        coupling.set(i ? x : -x, y, z).applyMatrix4(torso);
        if (strand(hitch[i], coupling, 1)) put(batchFor('craft:trace', trace, solidMaterial, 32), dummy.matrix);
    }
}

// The plough of a field and its beast. At work both keep to the furrow just ahead of whoever steers;
// otherwise the beast stands beside the field with the plough behind it.
const { PI } = Math, teams = new Map();
function besideField(farm) {
    const spots = [[farm.x + farm.width + 52, farm.y + farm.height * 0.62, PI], [farm.x - 52, farm.y + farm.height * 0.62, PI], [farm.x + farm.width * 0.62, farm.y + farm.height + 48, PI / 2], [farm.x + farm.width * 0.62, farm.y - 48, PI / 2]];
    const others = getAllBuildings().filter(other => other !== farm && Math.abs(other.x + other.width / 2 - farm.x - farm.width / 2) < (other.width + farm.width) / 2 + 200 && Math.abs(other.y + other.height / 2 - farm.y - farm.height / 2) < (other.height + farm.height) / 2 + 200);
    for (const [x, z, heading] of spots) {
        const s = Math.sin(heading), c = Math.cos(heading), clear = [-96, -48, 0, 28].every(d => { const px = x + s * d, pz = z + c * d;
            return Terrain.isReachable(px, pz) && !isPointInWater(px, pz) && !others.some(other => px > other.x - 26 && px < other.x + other.width + 26 && pz > other.y - 26 && pz < other.y + other.height + 26); });
        if (clear) return { x, z, heading };
    }
    return null;
}
function drawTeam(farm, tool, people, tone, now, delta) {
    let team = teams.get(farm.id);
    const crop = farm.crop || {}, { length } = Farms.furrow(farm), lead = crop.phase === 'sow' && crop.lead != null ? performers.get(crop.lead) : null, new_ = !team || now - team.seen > 1500;
    if (new_) teams.set(farm.id, team = { along: (crop.sown || 0) * length, phase: 0, roll: 0, lookAt: 0, plough: null, beast: null });
    team.seen = now;
    if (now > team.lookAt) { team.lookAt = now + 2000; team.rest = besideField(farm); }
    const told = (crop.sown || 0) * length, working = crop.phase === 'sow' && lead && now - lead.seen < 200;
    let atPlough = false;
    if (crop.phase === 'sow') {
        // The figure behind the plough moves smoothly even when news comes in jerks: read the way from where it is.
        let best = told, nearest = Infinity;
        if (working) for (let along = Math.max(0, told - 60); along <= Math.min(length, told + 60); along += 6) { const { x, y } = Farms.furrowAt(farm, along - FARM.behind), away = Math.hypot(x - lead.x, y - lead.z); if (away < nearest) { nearest = away; best = along; } }
        atPlough = nearest < 34;
        const goal = atPlough ? best : told;
        team.along = goal < team.along - 90 ? goal : team.along + Math.max(0, Math.min(goal - team.along, 260 * delta));
    } else team.along = length;
    let blade, beast;
    if (atPlough || (crop.phase === 'sow' && crop.sown > 0.002)) {
        const at = Farms.furrowAt(farm, team.along), ahead = Farms.furrowAt(farm, team.along + TEAM);
        blade = { x: at.x, z: at.y }; beast = { x: ahead.x, z: ahead.y, heading: Math.atan2(ahead.dx, ahead.dy) };
    } else if (team.rest) { beast = team.rest; blade = { x: beast.x - Math.sin(beast.heading) * TEAM, z: beast.z - Math.cos(beast.heading) * TEAM }; }
    else { teams.delete(farm.id); return team; }
    if (!team.beast) { team.beast = { ...beast }; team.plough = { ...blade, heading: beast.heading }; }
    const dx = beast.x - team.beast.x, dz = beast.z - team.beast.z, away = Math.hypot(dx, dz), stride = Math.min(away, (atPlough ? 300 : 105) * delta);
    if (away > 0.01) { team.beast.x += dx / away * stride; team.beast.z += dz / away * stride; }
    const facing = away > 14 ? Math.atan2(dx, dz) : beast.heading, turn = Math.atan2(Math.sin(facing - team.beast.heading), Math.cos(facing - team.beast.heading));
    team.beast.heading += turn * Math.min(1, delta * 6);
    const { plough } = team, before = { x: plough.x, z: plough.z };
    if (atPlough && away < 20) { const k = Math.min(1, delta * 14); plough.x += (blade.x - plough.x) * k; plough.z += (blade.z - plough.z) * k; plough.heading = Math.atan2(team.beast.x - plough.x, team.beast.z - plough.z); }
    else trail(plough, team.beast.x, team.beast.z, TEAM, 400 * delta);
    if (!onScreen(team.beast.x, team.beast.z, 60)) return team;
    const s = Math.sin(plough.heading), c = Math.cos(plough.heading), moved = (plough.x - before.x) * s + (plough.z - before.z) * c;
    const y = Terrain.elevation(plough.x, plough.z), front = Terrain.elevation(plough.x + s * 40, plough.z + c * 40);
    // Lift the share for travel by tilting about the axle. Both wheels stay on the ground.
    const lift = atPlough ? 1.4 : 4, tilt = tool === 2 ? Math.atan2(lift + PLOUGH_AXLE.y - PLOUGH_AXLE.radius, PLOUGH_AXLE.z) : 0;
    dummy.position.set(plough.x, y + lift, plough.z); dummy.scale.setScalar(1);
    dummy.quaternion.setFromAxisAngle(upright, plough.heading).multiply(rolled.setFromAxisAngle(across, tilt - Math.atan2(front - y, 40)));
    dummy.updateMatrix();
    put(batchFor(`craft:plough:${people}:${tool}`, () => ploughModel(people, tool), solidMaterial, 8), dummy.matrix, tone);
    setHitch(dummy.matrix, SWINGLETREE);
    if (tool === 2) {
        team.roll = (team.roll + moved / PLOUGH_AXLE.radius) % (2 * PI);
        dummy.translateY(PLOUGH_AXLE.y).translateZ(PLOUGH_AXLE.z).rotateX(team.roll);
        dummy.updateMatrix();
        put(batchFor('craft:plough:wheels:' + people, () => ploughWheels(people), solidMaterial, 8), dummy.matrix);
    }
    drawDraught(team, team.beast, people, stride, delta, tone);
    // The earth it turns over
    if (atPlough && Math.hypot(plough.x - before.x, plough.z - before.z) > delta * 20 && gameState.zoomLevel * resolution > 0.6)
        for (let n = effects.often(tool === 2 ? 16 : 9, delta); n--;) effects.debris(plough.x + Math.cos(plough.heading) * 5, y + 4, plough.z - Math.sin(plough.heading) * 5, { count: 1, size: tool === 2 ? 2.6 : 1.9, speed: 26, spread: 5, colour: 0x5e4630 });
    return team;
}

// A hoist at the back corner of a site (Site Hoist, js/crafts.js). It runs while somebody builds: down with
// the rope, up with a load, round to the wall, down again and back. The load leaves when it is set down.
const hoists = new Map(), HOIST_ROUND = 9;
function drawHoist(building, people, x, z, tall, tone, delta) {
    let hoist = hoists.get(building.id);
    if (!hoist) {
        // On whichever side has room for it
        const free = side => { const px = x + side * (building.width * 0.45 + 34), pz = z - building.height * 0.24; return !isPointInWater(px, pz) && !getAllBuildings().some(other => other !== building && px > other.x - 44 && px < other.x + other.width + 44 && pz > other.y - 30 && pz < other.y + other.height + 30); };
        hoists.set(building.id, hoist = { clock: (building.id * 0.37) % 1, wheel: 0, rope: 40, side: free(-1) || !free(1) ? -1 : 1 });
    }
    const { side } = hoist, hx = x + side * (building.width * 0.45 + 34), hz = z - building.height * 0.24, base = Terrain.elevation(hx, hz), h = Math.round((tall + 62) / 20) * 20, top = base + h + 5;
    if (atWork(building)) hoist.clock = (hoist.clock + delta / HOIST_ROUND) % 1;
    const t = hoist.clock, ease = (a, b) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
    // Down to the pile (0 to 0.2), up (0.45), round (0.62), onto the wall (0.72), free and back round (1)
    const swing = ease(0.45, 0.62) - ease(0.8, 1), low = h + 25 - 24, high = Math.max(34, h - tall - 6 + 20), wall = Math.max(high, h + 25 - tall * 0.92), rope = high + (low - high) * (ease(0, 0.2) - ease(0.24, 0.45)) + (wall - high) * (ease(0.62, 0.71) - ease(0.74, 0.8));
    hoist.wheel += (rope - hoist.rope) * 0.03; hoist.rope = rope;
    const turned = -PI * 0.62 + swing * PI * 0.62, angle = side < 0 ? turned : PI - turned, tip = { x: hx + Math.cos(angle) * (HOIST.arm - 1), z: hz - Math.sin(angle) * (HOIST.arm - 1), y: top + 21 };
    put(batchFor(`craft:hoist:${people}:${h}:${side}`, () => hoistTower(people, h, side), solidMaterial, 4), setPlace(hx, base, hz), tone);
    dummy.position.set(hx + side * 29, base + 24, hz); dummy.rotation.set(hoist.wheel, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    put(batchFor(`craft:hoist:wheel:${people}`, () => hoistWheel(people), solidMaterial, 4), dummy.matrix, tone);
    put(batchFor(`craft:hoist:arm:${people}`, () => hoistArm(people), solidMaterial, 4), setPlace(hx, top, hz, angle), tone);
    dummy.position.set(tip.x, tip.y - rope + HOIST.hook, tip.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, rope - HOIST.hook + 3, 1); dummy.updateMatrix();
    put(batchFor('craft:hoist:rope', hoistRope, solidMaterial, 4), dummy.matrix);
    const kind = t > 0.22 && t < 0.73 ? (Math.floor(building.id) % 2 ? 'stone' : 'wood') : 'hook';
    put(batchFor('craft:hoist:load:' + kind, () => hoistLoad(kind), solidMaterial, 4), setPlace(tip.x, tip.y - rope, tip.z, angle + (t - 0.4) * 0.5));
}

// What a worker holds that is no part of the figure: it follows the bone of the right hand.
function drawHandTool(performer, delta) {
    const { clip, unit, people } = performer, figure = figureModel(unit.type, people), casting = clip === 'cast';
    const thrown = casting && performer.phase > 0.18 && performer.phase < 0.93;
    if (clip === 'scatter') {
        put(batchFor('craft:seedbag', seedBag, solidMaterial, 16), dummy.matrix);
        if (performer.phase > 0.45 && performer.phase < 0.75 && gameState.zoomLevel * resolution > 0.9) for (let n = effects.often(22, delta); n--;) effects.debris(performer.x + Math.sin(performer.heading) * 14, performer.y + 22, performer.z + Math.cos(performer.heading) * 14, { count: 1, size: 0.9, speed: 34, spread: 9, colour: 0xe0c070 });
        return;
    }
    const grip = attachment(figure, performer.row, figure.grip);
    if (!thrown) put(batchFor('craft:tool:' + TOOL_OF[clip], () => toolModel(TOOL_OF[clip]), solidMaterial, 32), grip);
    const spot = performer.fishing;
    if (!spot || spot.x === undefined) return;
    if (clip === 'spear') { if (performer.struck !== (performer.phase > 0.67)) { performer.struck = performer.phase > 0.67; if (performer.struck) { const s = Math.sin(performer.heading), c = Math.cos(performer.heading); dip(performer.x + s * 44, performer.z + c * 44, 6); } } }
    else if (thrown) {
        const hand = lineVector.fromArray(GRIP).applyMatrix4(grip);
        castOut(performer, performer.phase, hand.x, hand.y, hand.z, spot.x, spot.y);
    }
}
// Share the instanced hoist rope. Slack pays out in flight and pulls taut on the return.
const lineStart = new THREE.Vector3(), lineEnd = new THREE.Vector3();
function haulLine(x, y, z, endX, endY, endZ, slack) {
    lineStart.set(x, y, z);
    for (let i = 1; i <= 3; i++) {
        const t = i / 3, nx = x + (endX - x) * t, ny = y + (endY - y) * t - slack * t * (1 - t), nz = z + (endZ - z) * t;
        lineEnd.set(nx, ny, nz);
        if (strand(lineStart, lineEnd, 0.62)) put(batchFor('craft:hoist:rope', hoistRope, solidMaterial, 4), dummy.matrix);
        lineStart.copy(lineEnd);
    }
}
// Something light goes into the water: a few drops and a ring, no foam to hide it.
function dip(x, z, wide) { effects.drops(x, 2, z, { count: 6 + wide / 4, speed: 20 + wide, up: 70, size: 1.3 }); effects.ripple(x, z, wide, 26 + wide, 0.7); }
// A thrown net: it opens in the air, lies on the water, sinks, and is hauled back closing.
function castOut(performer, t, x, y, z, wx, wz) {
    const flight = Math.min(1, (t - 0.18) / 0.12), back = Math.max(0, (t - 0.58) / 0.35), reach = flight * (1 - back);
    const open = (0.18 + flight * 0.82) * (1 - back * 0.82), level = Math.max(Terrain.elevation(wx, wz), 0);
    // Let the mesh settle after impact, then draw its centre back to the hand as the hem closes.
    const rise = 1 - THREE.MathUtils.smoothstep(t, 0.28, 0.33) * 0.84 + back * 1.35;
    const sink = THREE.MathUtils.smoothstep(t, 0.34, 0.46) * (1 - Math.min(1, back * 3));
    const water = level + 1.4 - sink * 1.1, held = y - NET_TOP * rise;
    const py = back ? water + back * back * (held - water) : held * (1 - flight) + flight * water + Math.sin(flight * PI) * 16;
    const nx = x + (wx - x) * reach, nz = z + (wz - z) * reach;
    put(batchFor('craft:net:spread', spreadNet, solidMaterial, 16), setPlace(nx, py, nz, t * 2.4, open, rise));
    haulLine(x, y, z, nx, py + NET_TOP * rise, nz, reach * 14);
    const landed = t > 0.3 && t < 0.58, lifted = back > 0.72;
    if (landed && performer.netAt !== 1) { performer.netAt = 1; dip(wx, wz, 24); }
    else if (lifted && performer.netAt !== 2) { performer.netAt = 2; leapingFish(nx, py + 4, nz, 3); }
    else if (!landed && !lifted) performer.netAt = 0;
}

// Fish that jump out of a net, on little arcs. A handful at a time, and gone within a second.
const leaps = [];
function leapingFish(x, y, z, count, spread = 8) {
    for (let i = 0; i < count && leaps.length < 60; i++) { const a = Math.random() * PI * 2, v = 14 + Math.random() * 26; leaps.push({ x: x + Math.cos(a) * spread * Math.random(), y, z: z + Math.sin(a) * spread * Math.random(), vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 46 + Math.random() * 38, age: -Math.random() * 0.35, turn: a }); }
}
function drawLeaps(delta) {
    for (let i = leaps.length - 1; i >= 0; i--) {
        const fish = leaps[i]; fish.age += delta; if (fish.age < 0) continue;
        const { age } = fish, y = fish.y + fish.vy * age - 95 * age * age;
        if (y < 0.5 || age > 1.4) { if (y < 0.5) effects.ripple(fish.x + fish.vx * age, fish.z + fish.vz * age, 5, 16, 0.5); leaps.splice(i, 1); continue; }
        dummy.position.set(fish.x + fish.vx * age, y, fish.z + fish.vz * age); dummy.rotation.set(-Math.atan2(fish.vy - 190 * age, 34), Math.atan2(fish.vx, fish.vz), 0, 'YXZ'); dummy.scale.setScalar(1); dummy.updateMatrix(); dummy.rotation.order = 'XYZ';
        put(batchFor('craft:fish', fishModel, solidMaterial, 32), dummy.matrix);
    }
}

// Fishing boats: a thrown net at first light of the craft, then a ring of floats that closes as the hold fills.
function drawBoatNets(performer, unit, delta, now) {
    const { level } = performer.fishing, { x, z, heading, people } = performer, side = { x: Math.cos(heading), z: -Math.sin(heading) };
    if (level === 1) {
        performer.castClock = ((performer.castClock ?? (unit.id * 0.37) % 1) + delta / 5.2) % 1;
        const wx = x + side.x * 66, wz = z + side.z * 66;
        if (performer.castClock > 0.18 && performer.castClock < 0.93 && isPointInWater(wx, wz)) castOut(performer, performer.castClock, x + side.x * 14, 24, z + side.z * 14, wx, wz);
        return;
    }
    const own = isLocalPlayerEntity(unit), share = own || !Multiplayer.isClient ? Math.min(1, (unit.gatheredAmount || 0) / getUnitCarryCapacity(unit)) : (now / 6000 + unit.id * 0.37) % 1;
    const last = performer.hold ?? share; performer.hold = share;
    const open = 1 - share * share * 0.72, r = RING * open, cx = x + side.x * (r + 22), cz = z + side.z * (r + 22);
    if (share < last - 0.3) { effects.splash(x + side.x * 40, z + side.z * 40, 0.7); leapingFish(x + side.x * 38, 5, z + side.z * 38, 12, 14); }
    if (!isPointInWater(cx, cz) || !isPointInWater(cx + side.x * r, cz + side.z * r)) return;             // no room between boat and bank
    put(batchFor('craft:net:ring', ringRope, solidMaterial, 8), setPlace(cx, 0.6, cz, 0, open, 1));
    haulLine(x + side.x * 12, 14, z + side.z * 12, cx - side.x * r, 1.5, cz - side.z * r, 6);
    for (let i = 0; i < FLOATS; i++) {
        const a = i / FLOATS * PI * 2;
        put(batchFor('craft:net:float:' + people, () => netFloat(people), solidMaterial, 64), setPlace(cx + Math.cos(a) * r, 0.4 + Math.sin(now / 520 + i * 1.7) * 0.5, cz + Math.sin(a) * r, a), teamTone(unit));
    }
    if (share > 0.55 && effects.often(1.6 * share, delta)) leapingFish(cx, 1, cz, 1, r * 0.7);
}

// Fallen game: it goes down, is cut up as the meat is carried off, and the bones stay.
const carcasses = new Map();
function drawCarcasses(now, delta, draw, hoverDistance) {
    for (const object of gameState.worldObjects) {
        if (!object.species || object.amount === undefined) continue;
        const x = object.x + object.width / 2, z = object.y + object.height / 2;
        if (!onScreen(x, z) || !FogOfWar.isExplored(x, z)) continue;
        const figure = figureModel(object.species, 'wild-' + object.species), age = ((gameState.gameTime || 0) - object.diedAt) / 1000;
        let body = carcasses.get(object.id);
        if (!body) {
            const last = performers.get(object.animalId), heading = last ? last.heading : Math.PI / 2 - object.heading;
            body = { people: 'wild-' + object.species, unit: { id: object.animalId, type: object.species, player: 'wild' }, x, z, y: Terrain.elevation(x, z), heading, tiltX: last?.tiltX || 0, tiltZ: last?.tiltZ || 0, jolt: 0, row: 0, before: last?.row || 0, blend: 0, cut: 1 - object.amount / object.fullAmount, fresh: age < 1.2 };
            carcasses.set(object.id, body);
        }
        const hen = figure.females && object.animalId % 3 !== 0 ? 'f.' : '', cut = 1 - object.amount / object.fullAmount;
        body.cut += Math.min(cut - body.cut, delta * 0.25);
        const [start, frames, seconds] = figure.rows[hen + (body.cut > 0 ? 'cut' : 'die')], size = figure.scale || 1;
        if (body.fresh && age > seconds * 0.6) { body.fresh = false; effects.billow(x, z, 9, { count: 8, size: 10 * size, speed: 55, alpha: 0.5, life: 1 }); }
        if (cut > 0.05 && cut < 1 && !body.stained) { body.stained = true; effects.mark(5, x, z, 64 * size, { life: 60, strength: 0.8 }); }
        body.blend = body.cut > 0 ? 1 : Math.min(1, Math.max(0, age) / 0.12);
        body.row = start + Math.min(0.9999, body.cut > 0 ? body.cut : Math.max(0, age) / seconds) * frames;
        draw(body, body.unit, 0);
        if (!hoverPoint || gameState.placingBuilding || gameState.isSelecting) continue;
        const spot = project(x, z, body.y + 8), distance = (spot.x - hoverPoint.x) ** 2 + (spot.y - hoverPoint.y) ** 2;
        if (distance < hoverDistance) { hoverDistance = distance; hoveredUnit = { text: Wildlife.label(object), x, z, height: body.y + 34 }; }
    }
    if (carcasses.size > 200) carcasses.clear();
}

// ---- Lifts: the line between two finished stations and the cars on it ----------------
const riders = new Map(), resting = new Map();
const stationTurn = lift => -Math.atan2(lift.high[1] - lift.low[1], lift.high[0] - lift.low[0]) + (lift.end === 'high' ? Math.PI : 0);
function passenger({ lift, cabin }, at) {
    if (!cabin) return;
    if (!riders.has(lift)) riders.set(lift, new Map());
    riders.get(lift).set(cabin, at);
}

function drawLifts(now, delta) {
    for (const station of getAllBuildings()) {
        const { lift } = station;
        if (lift?.end !== 'low' || !canPlayerSeeEntity(station, false) || !Lifts.isReady(lift)) continue;
        const course = Lifts.course(lift), [lx, lz] = lift.low, [hx, hz] = lift.high;
        if (!onScreen((lx + hx) / 2, (lz + hz) / 2, course.span + 300)) continue;
        const { people } = lift, base = Terrain.elevation(lx, lz), angle = -Math.atan2(course.uy, course.ux), tone = teamTone(station);
        put(batchFor(`line:${lift.id}:${course.revision}`, () => lineModel(lift.id, people, course, d => Terrain.elevation(lx + course.ux * d, lz + course.uy * d), base), solidMaterial, 1), setPlace(lx, base, lz, angle), tone);
        const { seats, speed, gap } = LIFT_KINDS[people];
        if (!seats) continue;
        // One car goes up as another comes down, and each station has one waiting.
        const onSide = (side, at) => ({ side, at }), middle = course.from + course.to;
        const cars = [...(riders.get(lift.id) || [])].map(([cabin, at]) => onSide(Lifts.sideOf(people, cabin), THREE.MathUtils.clamp(at, course.from, course.to)));
        const free = (side, at) => !cars.some(car => car.side === side && Math.abs(car.at - at) < 60);
        for (const { side, at } of [...cars]) if (free(-side, middle - at)) cars.push(onSide(-side, middle - at));
        if (gap) for (const [side, at] of [[1, course.from], [-1, course.to]]) if (free(side, at)) cars.push(onSide(side, at));
        if (!gap) {
            let rest = resting.get(lift.id) ?? course.from;
            const goal = cars.find(car => car.side === 1)?.at ?? (rest * 2 > middle ? course.to : course.from);
            rest += THREE.MathUtils.clamp(goal - rest, -delta * speed * 150, delta * speed * 150);
            resting.set(lift.id, rest);
            if (Math.abs(goal - rest) > 3 || !cars.length) cars.splice(0, cars.length, onSide(1, rest), onSide(-1, middle - rest));
        }
        const batch = batchFor(`car:${people}`, () => carModel(people), solidMaterial, 8), rope = hangsFrom(people), steep = people === 'warlike-clan';
        for (const { side, at } of cars) {
            const { x, y, h, slope } = Lifts.place(lift, at), off = side * Lifts.LANE, cx = x - course.uy * off, cz = y + course.ux * off;
            dummy.position.set(cx, h, cz); dummy.rotation.set(0, angle, steep ? Math.atan(THREE.MathUtils.clamp(slope, -2, 2)) : 0, 'YXZ'); dummy.scale.setScalar(1); dummy.updateMatrix(); dummy.rotation.order = 'XYZ';
            put(batch, dummy.matrix, tone);
            if (rope) { const top = course.points[3].h + rope; if (top > h + 64) put(batchFor('lift:rope', ropeModel, solidMaterial, 16), setPlace(cx, h + 62, cz, 0, 1, top - h - 62)); }
        }
    }
    riders.clear();
}

// Blessings as they are spoken (js/faith.js), each shown once
let lastMiracle = -1e9;
const HOLY = { mending: 0xffe2a0, harvest: 0xb8e070, kingdom: 0xffb350, emirate: 0x6fe0d8, 'iron-host': 0xe8c888, 'night-court': 0xc3a4ff, 'warlike-clan': 0xff7a4a, blunt: 0xd2643c, sleep: 0x8a72ff, worm: 0xa6c24a };
function drawMiracles() {
    for (const { time, x, y, blessing } of gameState.miracles || []) {
        if (time <= lastMiracle - 1e4) lastMiracle = -1e9;                       // a new match starts its clock again
    }
    const fresh = (gameState.miracles || []).filter(sign => sign.time > lastMiracle);
    for (const { x, y, blessing } of fresh) if (onScreen(x, y, 300)) { effects.miracle(x, Terrain.elevation(x, y), y, HOLY[blessing]); SFX.omen(blessing, x, y); }
    if (fresh.length) lastMiracle = Math.max(...fresh.map(sign => sign.time));
}

// Where a drought lies, painted for the ground and the plants from the same rules the game goes by.
const parched = { map: null, columns: 0, rows: 0, due: 0 };
function drawDroughts(now) {
    const droughts = gameState.droughts || [], { width, height } = GAME_CONFIG.world, columns = Math.ceil(width / 64), rows = Math.ceil(height / 64);
    shared.dryness.value = droughts.length ? 1 : 0;
    if (!droughts.length || now < parched.due) return;
    parched.due = now + 350;
    if (parched.columns !== columns || parched.rows !== rows) {
        parched.map?.dispose();
        Object.assign(parched, { columns, rows, map: new THREE.DataTexture(new Uint8Array(columns * rows), columns, rows, THREE.RedFormat) });
        Object.assign(parched.map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1 });
        shared.dryMap.value = parched.map;
    }
    const cells = parched.map.image.data.fill(0);
    for (const drought of droughts) {
        const radius = Droughts.radiusOf(drought), clamp = (value, most) => Math.max(0, Math.min(most, value));
        for (let j = clamp(Math.floor((drought.y - radius) / 64), rows); j < clamp(Math.ceil((drought.y + radius) / 64), rows); j++)
            for (let i = clamp(Math.floor((drought.x - radius) / 64), columns); i < clamp(Math.ceil((drought.x + radius) / 64), columns); i++) cells[j * columns + i] = Droughts.at(i * 64 + 32, j * 64 + 32) * 255;
    }
    parched.map.needsUpdate = true;
}

// Ways worn, strewn and paved by the workers (js/ways.js): the ground follows them while they are in sight.
// Only squares that changed are written, a few times a second, and grass gives way where a path begins.
const trodden = { map: null, wear: null, due: 0 };
const BARE = 45;
function drawWays(now) {
    if (now < trodden.due) return;
    trodden.due = now + 500;
    const { columns, rows, wear, fresh } = Ways.field();
    if (!columns) return;
    if (trodden.wear !== wear) {
        trodden.map?.dispose();
        trodden.wear = wear; trodden.any = false;
        trodden.map = Object.assign(new THREE.DataTexture(new Uint8Array(columns * rows), columns, rows, THREE.RedFormat), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1 });
        trodden.map.needsUpdate = true;
        shared.wayMap.value = trodden.map; shared.ways.value.set(0, 1 / (columns * WAY.cell), 1 / (rows * WAY.cell));
    }
    if (!fresh.size) return;
    const pixels = trodden.map.image.data, moved = new Set(), told = Multiplayer.isClient; let written = false;
    for (const k of fresh) {
        const x = (k % columns + 0.5) * WAY.cell, z = (Math.floor(k / columns) + 0.5) * WAY.cell;
        if (!told && !FogOfWar.isVisible(x, z)) continue;                      // seen when somebody goes there
        fresh.delete(k);
        const value = Math.round(wear[k]);
        if (pixels[k] >= BARE !== value >= BARE) moved.add(k);
        pixels[k] = value; written = true;
    }
    if (!written) return;
    shared.ways.value.x = 1; trodden.map.needsUpdate = true;
    for (const k of moved) { const x = (k % columns) * WAY.cell, z = Math.floor(k / columns) * WAY.cell; landscape.forget(x, z, x + WAY.cell, z + WAY.cell); }
}

// The witch's house, the free villages, and a ring in the colour of each curse under whoever lies beneath it (js/witch.js)
const UNCLAIMED = new THREE.Color(0xb9ab8c);
function drawHearths(model, x, y, z, scale, seed, delta) {
    if (!FogOfWar.isVisible(x, z) || gameState.zoomLevel * resolution < 0.6) return;
    for (const [vx, vy, vz, kind, rate] of model.userData.vents) {
        const px = x + vx * scale, py = y + vy * scale, pz = z + vz * scale;
        if (kind === 'brazier') effects.blaze(px, py, pz, rate * scale, seed, delta, { smoke: false, glow: 0.85 });
        else if (effects.often(rate * 0.65, delta)) effects.smoke(px, py, pz, { size: 10, speed: 17, dark: 0.7, alpha: 0.23, life: 3.8 });
    }
}
// The Moot Hill (js/goals.js): the pole in the holder's colours, and while a flag goes up, a ring that shows whose.
function drawMoot() {
    const goal = gameState.goal, site = goal?.site;
    if (!site || !onScreen(site.x, site.y, 480)) return;
    const { x, y: z } = site, y = Terrain.elevation(x, z), object = gameState.worldObjects.find(({ moot }) => moot);
    if (object && !FogOfWar.isLandmarkKnown(object)) return;
    const flag = side => teamTone({ player: Goals.membersOf(side)[0] || side });
    put(batchFor('moot:pole', mootModel, solidMaterial, 2), setPlace(x, y, z, 0), goal.holder ? flag(goal.holder) : UNCLAIMED);
    const stones = batchFor('moot:stone', mootStone, solidMaterial, 24);
    for (let i = 0; i < 18; i++) {
        const a = i * Math.PI / 9 + 0.1, r = 196 + (i * 7 % 5) * 3, sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r, size = 0.75 + (i * 5 % 7) * 0.07;
        put(stones, setPlace(sx, Terrain.elevation(sx, sz), sz, -a + Math.PI / 2, size, size), UNCLAIMED);
    }
    if (goal.taker) { const reach = 860 * Math.min(1, 0.25 + goal.taking / 8000); ring(x, z, reach, reach, new THREE.Color(Goals.colourOf(goal.taker)).getHex()); }
    const spot = hoverPoint && !hoveredUnit && !gameState.isSelecting && project(x, z, y + 60);
    if (spot && Math.hypot(spot.x - hoverPoint.x, spot.y - hoverPoint.y) < 90 * gameState.zoomLevel) hoveredUnit = { text: goal.holder ? `The Moot Hill · held by ${goal.holder === 'friends' ? 'you and your friend' : goal.holder === 'rivals' ? 'the computers' : getFactionName(goal.holder)}` : 'The Moot Hill · nobody holds it', x, z, height: y + 290 };
}
function drawWitch(now, delta) {
    for (const hut of Witch.huts()) {
        const x = hut.x + hut.width / 2, z = hut.y + hut.height / 2;
        if (!onScreen(x, z, 220) || !FogOfWar.isLandmarkKnown(hut)) continue;
        const y = Terrain.elevation(x, z);
        put(batchFor('witch:house', witchHouse, solidMaterial, 4), setPlace(x, y, z, 0, 1.4, 1.4));
        drawHearths(witchHouse(), x, y, z, 1.4, hut.id, delta);
        const spot = hoverPoint && !hoveredUnit && !gameState.isSelecting && project(x, z, y + 50);
        if (spot && Math.hypot(spot.x - hoverPoint.x, spot.y - hoverPoint.y) < 85 * gameState.zoomLevel) hoveredUnit = { text: 'The Witch under the Ship', x, z, height: y + 215 };
    }
    for (const village of Villages.all()) {
        const { x, y: z, friend, name } = village, object = Villages.objectOf(village);
        if (!object || !onScreen(x, z, 300) || !FogOfWar.isLandmarkKnown(object)) continue;
        const y = Terrain.elevation(x, z), model = villageModel();
        put(batchFor('village:free', villageModel, solidMaterial, 8), setPlace(x, y, z, 0), friend ? teamTone({ player: friend }) : UNCLAIMED);
        drawGuests(village, 'kingdom', x, y, z, UNCLAIMED, 0, now, model.userData.guests);
        drawHearths(model, x, y, z, 1, village.id, delta);
        const spot = hoverPoint && !hoveredUnit && !gameState.isSelecting && project(x, z, y + 40);
        if (spot && Math.hypot(spot.x - hoverPoint.x, spot.y - hoverPoint.y) < 150 * gameState.zoomLevel) hoveredUnit = { text: friend ? `${name} · friend of ${getFactionName(friend)}` : `${name} · free village`, x, z, height: y + 150 };
    }
    drawMoot();
    for (const entity of [...getAllUnits(), ...getAllBuildings()]) {
        if (!entity.curse || !(entity.health > 0) || (!entity.width && !isUnitOnBattlefield(entity)) || !canPlayerSeeEntity(entity)) continue;
        const x = entity.width ? entity.x + entity.width / 2 : entity.__renderX ?? entity.x, z = entity.width ? entity.y + entity.height / 2 : entity.__renderY ?? entity.y;
        if (!onScreen(x, z, entity.width || 0)) continue;
        const wide = entity.width ? Math.max(entity.width, entity.height) * 1.15 : 40;
        Witch.marks(entity).split(' ').forEach((id, i) => { if (id) ring(x, z, wide + i * 12, wide + i * 12, HOLY[id]); });
    }
}

// The ring under the mouse while a place is chosen: red over land nobody has seen
function aimRing(reach) {
    const spot = hoverPoint && screenToWorld(hoverPoint.x, hoverPoint.y);
    if (spot) ring(spot.x, spot.y, reach * 2, reach * 2, Aiming.hindrance(getLocalPlayerId(), spot) ? 0xd05040 : 0x9fb8ff);
}

// Storms (js/storms.js): each keeps its own place between snapshots, so that a guest sees it glide.
let lastBolt = -1e9;
const skies = new Map();
function drawStorms(delta) {
    const time = gameState.gameTime || 0;
    if (time < lastBolt - 1e4) lastBolt = -1e9;
    for (const storm of gameState.storms || []) {
        let sky = skies.get(storm.id);
        if (!sky) skies.set(storm.id, sky = { x: storm.x, y: storm.y });
        const follow = 1 - Math.exp(-delta * 9);
        sky.x += (storm.x - sky.x) * follow;
        sky.y += (storm.y - sky.y) * follow;
        const breaking = Storms.isBreaking(storm), left = storm.broke == null ? 1 : 1 - (time - storm.broke - STORM.breaks) / STORM.fades;
        if (!onScreen(sky.x, sky.y, STORM.reach * 2)) continue;
        effects.storm(storm.id, sky.x, sky.y, STORM.reach, Math.min(1, (time - storm.born) / 2500, Math.max(0, left)), breaking, delta);
        if (breaking) ring(sky.x, sky.y, STORM.reach * 2, STORM.reach * 2, storm.held ? 0xffe2a0 : 0x9fb8ff);
    }
    for (const id of skies.keys()) if (!gameState.storms?.some(storm => storm.id === id)) skies.delete(id);
    const fresh = (gameState.bolts || []).filter(bolt => bolt.time > lastBolt);
    for (const { x, y, tall } of fresh) if (onScreen(x, y, 500)) { effects.bolt(x, Terrain.elevation(x, y) + tall * 0.9, y); SFX.thunder(x, y); }
    if (fresh.length) lastBolt = Math.max(...fresh.map(bolt => bolt.time));
}

function drawUnits(now, delta) {
    let hoverDistance = 26 ** 2;
    const draw = (performer, unit, dead) => {
        const people = performer.people, figure = figureModel(unit.type, people);
        if (!figure.geometry) return figure.height * (figure.scale || 1);
        const distant = lightFigures();
        // Only game that is being cut up shows what is inside.
        const batch = batchFor(`figure:${people}:${unit.type}${performer.cut > 0 ? ':cut' : ''}${distant ? ':far' : ''}`, () => performer.cut > 0 ? distant ? figure.distant : figure.geometry : distant ? figure.aliveDistant : figure.alive, figure.material ||= modelMaterial({ clips: figure.clips }), 64);
        const { x, y, z, heading } = performer;
        dummy.position.set(x + (performer.outX || 0), y + (performer.outY || 0) - (dead ? Math.max(0, dead - 7) * 4 : 0), z + (performer.outZ || 0));
        dummy.rotation.set(performer.tiltX - performer.jolt * 0.2, heading, performer.tiltZ, 'YXZ');
        dummy.scale.setScalar(figure.scale || 1);
        dummy.updateMatrix();
        dummy.rotation.order = 'XYZ';
        put(batch, dummy.matrix, teamTone(unit), dead ? 0 : performer.jolt ** 2 * 0.2, performer.row, performer.before, performer.blend, 0);
        return figure.height * (figure.scale || 1);
    };
    for (const unit of [...getAllUnits(), ...(gameState.wildlife || [])]) {
        const wild = unit.player === 'wild';
        if ((!wild && !isUnitOnBattlefield(unit)) || !canPlayerSeeEntity(unit)) continue;
        const x = unit.__renderX ?? unit.x, z = unit.__renderY ?? unit.y, shown = onScreen(x, z);
        let performer = performers.get(unit.id);
        if (!performer) performers.set(unit.id, performer = new Performer(unit, wild ? 'wild-' + unit.type : getCivilizationId(unit.player)));
        performer.unit = unit;
        performer.seen = now;
        performer.visible = shown;
        // Someone at work or on the way: the view is not at rest (see `stirring`).
        if (shown && unit.state && unit.state !== 'idle') stirredAt = now;
        performer.step(now, delta, x, z, shown ? effects : null);
        if (performer.line) passenger(unit.way, performer.line.at);
        if (!shown) continue;
        const vessel = figureModel(unit.type, performer.people);
        if (vessel.vessel) wakes.sail(unit.id, x, z, performer.heading, performer.speed, vessel.length * vessel.scale, vessel.beam * vessel.scale, effects, delta);
        if (unit.type === 'villager' && Carts.inUse(unit)) drawCart(performer, unit, delta, now);
        const height = draw(performer, unit, 0), { y } = performer;
        if (unit.type === 'villager' && (TOOL_OF[performer.clip] || performer.clip === 'scatter') && vessel.geometry) drawHandTool(performer, delta);
        else if (unit.type === 'fishingBoat' && performer.fishing?.level && !performer.walking) drawBoatNets(performer, unit, delta, now);
        const radius = Math.max(19, (vessel.radius || 19) * (vessel.vessel ? vessel.scale : 1));
        if (unit.isSelected) ring(x, z, radius * 2.5, radius * 2.5, 0xe2f7a0);
        if (hoverPoint && !gameState.placingBuilding && !gameState.isSelecting) {
            const body = project(x, z, y + height * 0.5), distance = (body.x - hoverPoint.x) ** 2 + (body.y - hoverPoint.y) ** 2;
            if (distance < hoverDistance) { hoverDistance = distance; hoveredUnit = { text: wild ? Wildlife.label(unit) : `${getFactionName(unit)} · ${unitName(unit.type, unit.player)}`, x, z, height: y + height + 10 }; }
        }
        if (performer.hauling) put(batchFor('haunch', haunchModel, solidMaterial, 32), shoulder(performer));
        if (unit.isSelected || unit.health < (wild ? unit.maxHealth : getEffectiveUnitConfig(unit).maxHealth) - 0.5) bars.push({ entity: unit, x, z, height: y, modelHeight: height, building: false });
        if (unit.type === 'vehicle' && unit.isSelected) { const { aura } = getEffectiveUnitConfig(unit); if (aura) ring(x, z, aura * 2, aura * 2, 0x9fd8e8); }
    }
    drawLifts(now, delta);
    drawCarcasses(now, delta, draw, hoverDistance);
    for (let i = corpses.length - 1; i >= 0; i--) {
        const { performer, at } = corpses[i], age = (now - at) / 1000;
        if (age > 11) { corpses.splice(i, 1); continue; }
        if (!onScreen(performer.x, performer.z)) continue;
        performer.fall(age, effects);
        draw(performer, performer.unit, age);
    }
}

function drawEntities(now, delta) {
    bars.length = 0;
    hoveredUnit = null;
    rings.count = 0;
    figuresBefore = figuresInView;
    figuresInView = 0;
    for (const batch of batches.values()) batch.count = 0;
    drawScenery(now);
    if (fieldFrame) fieldFrame.visible = false;
    findCorners();
    for (const building of getAllBuildings()) {
        if (building.health <= 0 || !canPlayerSeeEntity(building, false)) continue;
        if (onScreen(building.x + building.width / 2, building.y + building.height / 2, Math.max(building.width, building.height))) drawBuilding(building, now, delta);
    }
    drawUnits(now, delta);
    for (const [id, cart] of carts) if (cart.seen !== now) carts.delete(id);
    for (const id of hoists.keys()) if (!findBuildingById(id)?.underConstruction) hoists.delete(id);
    for (const [id, team] of teams) if (now - team.seen > 20000) teams.delete(id);
    drawLeaps(delta);
    drawWitch(now, delta);
    settleLosses(now);
    drawRemains(now, delta);
    for (const building of getAllBuildings()) {
        if (!building.isSelected || !building.rallyPoint) continue;
        ring(building.rallyPoint.x, building.rallyPoint.y, 40, 40, 0xffd76a);
    }
    for (const batch of batches.values()) {
        batch.visible = batch.count > 0;
        if (!batch.visible) continue;
        for (const attribute of [batch.instanceMatrix, batch.userData.tint, batch.userData.pose]) {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, batch.count * attribute.itemSize);
            attribute.needsUpdate = true;
        }
    }
    rings.visible = rings.count > 0;
    rings.instanceMatrix.needsUpdate = rings.geometry.attributes.mark.needsUpdate = true;
}

// Both stations and the line between them, before any of it is built.
let liftGhost = null;
function drawLiftGhost(people) {
    const { x, y } = gameState.placingBuildingPosition, plan = Lifts.plan(getLocalPlayerId(), x, y);
    if (liftGhost?.userData.people !== people) {
        if (liftGhost) scene.remove(liftGhost, liftGhost.userData.line);
        liftGhost = createBatch(stationModel(people, 'high'), ghostMaterial, 2);
        liftGhost.userData.people = people;
        liftGhost.userData.line = createBatch(ropeModel(), ghostMaterial, 2);
        for (const mesh of [liftGhost, liftGhost.userData.line]) { mesh.castShadow = false; scene.add(mesh); }
    }
    const { line } = liftGhost.userData;
    liftGhost.count = line.count = 0;
    liftGhost.visible = true;
    line.visible = !plan.reason;
    ghostMaterial.userData.ghost.value.setHex(plan.reason ? 0xf25a44 : 0x9fe070);
    if (plan.reason) put(liftGhost, setPlace(x, Terrain.elevation(x, y) + 2, y));
    else {
        for (const end of ['low', 'high']) put(liftGhost, setPlace(plan[end][0], Terrain.elevation(...plan[end]) + 2, plan[end][1], stationTurn({ ...plan, end })));
        const a = new THREE.Vector3(plan.low[0], Terrain.elevation(...plan.low) + 75, plan.low[1]), b = new THREE.Vector3(plan.high[0], Terrain.elevation(...plan.high) + 75, plan.high[1]);
        dummy.position.copy(a); dummy.quaternion.setFromUnitVectors(normal.set(0, 1, 0), b.clone().sub(a).normalize()); dummy.scale.set(2.4, a.distanceTo(b), 2.4); dummy.updateMatrix();
        put(line, dummy.matrix);
    }
    for (const mesh of [liftGhost, line]) for (const attribute of [mesh.instanceMatrix, mesh.userData.tint, mesh.userData.pose]) attribute.needsUpdate = true;
}

// The selection brackets of a field, laid over the slope just outside its crop
let fieldFrame = null;
function frameField(farm) {
    if (!fieldFrame) {
        const geometry = new THREE.PlaneGeometry(1, 1, 16, 12).rotateX(-Math.PI / 2);
        geometry.setAttribute('mark', new THREE.InstancedBufferAttribute(new Float32Array([...colour.set(0xe9f5b4).toArray(), 1]), 4));
        fieldFrame = new THREE.InstancedMesh(geometry, rings.material, 1);
        fieldFrame.frustumCulled = false;
        fieldFrame.renderOrder = 3;
        scene.add(fieldFrame);
    }
    fieldFrame.visible = true;
    const x = farm.x + farm.width / 2, z = farm.y + farm.height / 2, wide = farm.width * 1.13, deep = farm.height * 1.15, points = fieldFrame.geometry.attributes.position;
    const laid = [farm.id, Terrain.changes.length, Terrain.revision].join();
    if (fieldFrame.userData.laid === laid) return;
    fieldFrame.userData.laid = laid;
    for (let i = 0; i < points.count; i++) points.setY(i, Terrain.elevation(x + points.getX(i) * wide, z + points.getZ(i) * deep) + 3);
    points.needsUpdate = true;
    fieldFrame.setMatrixAt(0, dummy.matrix.makeScale(wide, 1, deep).setPosition(x, 0, z));
    fieldFrame.instanceMatrix.needsUpdate = true;
}

// The field as it will lie on the slope
let fieldGhost = null;
function drawFieldGhost() {
    const { width, height } = getBuildingConfig('farm'), { x, y } = gameState.placingBuildingPosition;
    if (!fieldGhost) {
        fieldGhost = createBatch(soilModel('temperate', true), ghostMaterial, 80);
        fieldGhost.castShadow = false;
        scene.add(fieldGhost);
    }
    fieldGhost.count = 0;
    fieldGhost.visible = true;
    ghostMaterial.userData.ghost.value.setHex(Farms.canPlace(x, y) ? 0x9fe070 : 0xf25a44);
    const at = { id: 'ghost', x: x - width / 2, y: y - height / 2, width, height };
    for (const tile of layoutOf(at).tiles) put(fieldGhost, tile.matrix);
    for (const attribute of [fieldGhost.instanceMatrix, fieldGhost.userData.tint, fieldGhost.userData.pose]) attribute.needsUpdate = true;
}

function drawGhost() {
    const type = gameState.placingBuilding;
    if (ghost) ghost.visible = false;
    if (liftGhost) liftGhost.visible = liftGhost.userData.line.visible = false;
    if (wallGhost) wallGhost.count = 0;
    if (fieldGhost) fieldGhost.visible = false;
    if (!type) return;
    const people = getCivilizationId(getLocalPlayerId());
    if (type === 'cityWall') return drawWallGhost(people);
    if (type === 'lift') return drawLiftGhost(people);
    if (type === 'farm') return drawFieldGhost();
    const { x, y } = gameState.placingBuildingPosition, config = getBuildingConfig(type);
    if (!config) return;
    const bridge = type === 'bridge' ? computeBridgeBlockAt(x, y) : null;
    const key = bridge ? `bridge:${bridge.width}:${bridge.height}` : type + people;
    if (ghost?.userData.key !== key) {
        if (ghost) scene.remove(ghost);
        const vertical = bridge?.orientation === 'vertical';
        ghost = createBatch(bridge ? bridgeModel(vertical ? bridge.height : bridge.width, vertical ? bridge.width : bridge.height, people)
            : buildingModel({ type, x: 0, y: 0, width: config.width, height: config.height }, people), ghostMaterial, 1);
        ghost.castShadow = false;
        ghost.userData.key = key;
        scene.add(ghost);
    }
    const last = ghost.userData;
    if (last.x !== x || last.y !== y || last.version !== pathfindingGrid?.version || gameState.gameTime - last.at > 400) {
        Object.assign(last, { x, y, version: pathfindingGrid?.version, at: gameState.gameTime, valid: canPlaceBuilding(type, x, y, getLocalPlayerId()) });
    }
    ghostMaterial.userData.ghost.value.setHex(last.valid ? 0x9fe070 : 0xf25a44);
    ghost.visible = true;
    ghost.count = 0;
    if (bridge) put(ghost, setPlace(bridge.x + bridge.width / 2, 14, bridge.y + bridge.height / 2, bridge.orientation === 'vertical' ? Math.PI / 2 : 0));
    else put(ghost, setPlace(x, Terrain.elevation(x, y) + 2, y));
    for (const attribute of [ghost.instanceMatrix, ghost.userData.tint, ghost.userData.pose]) attribute.needsUpdate = true;
}

function drawWallGhost(people) {
    const preview = gameState.wallPreview;
    if (!preview) return;
    if (!wallGhost) {
        wallGhost = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), WALL_LIMIT);
        wallGhost.frustumCulled = false;
        scene.add(wallGhost);
    }
    const sections = preview.sections.length ? [...preview.sections, ...preview.blocked || []] : [{ footprint: wallBox(preview.end.x, preview.end.y, WALL_DEPTH, WALL_DEPTH, 1, 0) }];
    sections.forEach(({ footprint: part }, index) => {
        const { level, grade } = wallGround(part);
        const matrix = setPlace(part.cx, level + WALL_HEIGHT / 2, part.cy, -Math.atan2(part.uy, part.ux)).clone()
            .multiply(lean(grade)).scale(normal.set(part.length, WALL_HEIGHT, part.depth));
        wallGhost.setMatrixAt(index, matrix);
        // Green is what will be built; red is what stands beyond the obstacle.
        wallGhost.setColorAt(index, colour.setHex(preview.reason || preview.sections.length && index >= preview.sections.length ? 0xf27666 : 0xade396));
    });
    wallGhost.count = sections.length;
    wallGhost.instanceMatrix.needsUpdate = wallGhost.instanceColor.needsUpdate = true;
}

function project(x, y, height = Terrain.elevation(x, y)) {
    projected.set(x, height, y).project(camera);
    return { x: (projected.x + 1) * GAME_CONFIG.canvas.width / 2, y: (1 - projected.y) * GAME_CONFIG.canvas.height / 2 };
}

function drawOverlay(ctx) {
    const zoom = gameState.zoomLevel || 1;
    for (const { entity, x, z, height, modelHeight, building, research } of bars) {
        if (building && entity.isSelected && entity.rallyPoint) {
            const from = project(x, z), to = project(entity.rallyPoint.x, entity.rallyPoint.y);
            ctx.save();
            ctx.strokeStyle = '#ffd76a';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 6]);
            ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
            ctx.restore();
        }
        const marker = project(x, z, height + (modelHeight || 60) + 10);
        const width = entity.wallFootprint ? THREE.MathUtils.clamp(WALL_SPACING * zoom * Math.sin(pitch) - 6, 14, 50) : building ? 52 : 30;
        const max = entity.player === 'wild' ? entity.maxHealth : building ? entity.maxHealth || getBuildingConfig(entity.type).maxHealth : getEffectiveUnitConfig(entity).maxHealth;
        const value = entity.underConstruction && !entity.wallFootprint ? getConstructionProgressPct(entity) / 100 : THREE.MathUtils.clamp(entity.health / max, 0, 1);
        ctx.fillStyle = 'rgba(20, 22, 18, 0.82)';
        ctx.fillRect(marker.x - width / 2, marker.y, width, 5);
        ctx.fillStyle = entity.underConstruction ? '#e2c46a' : value > 0.58 ? '#a5d46b' : value > 0.28 ? '#e6b25c' : '#e0654a';
        ctx.fillRect(marker.x - width / 2 + 1, marker.y + 1, (width - 2) * value, 3);
        if (entity.wallFootprint && entity.isSelected) {
            ctx.strokeStyle = '#f2e6ae';
            ctx.lineWidth = 1;
            ctx.strokeRect(marker.x - width / 2, marker.y, width, 5);
        }
        if (research) {
            ctx.fillStyle = 'rgba(20, 22, 18, 0.82)';
            ctx.fillRect(marker.x - width / 2, marker.y - 7, width, 5);
            ctx.fillStyle = '#8ed3dc';
            ctx.fillRect(marker.x - width / 2 + 1, marker.y - 6, (width - 2) * getResearchProgressPct(research) / 100, 3);
        }
    }
    ParticleSystem.draw(ctx, null, (x, y) => onScreen(x, y) && FogOfWar.isVisible(x, y) ? project(x, y, Terrain.elevation(x, y) + 52) : null);
    if (hoveredUnit) {
        const { x, z, height } = hoveredUnit, text = Language.translate(hoveredUnit.text), marker = project(x, z, height);
        ctx.save();
        ctx.font = '12px system-ui';
        const width = Math.ceil(ctx.measureText(text).width) + 18;
        ctx.fillStyle = 'rgba(32, 38, 33, 0.92)';
        ctx.fillRect(marker.x - width / 2, marker.y - 22, width, 20);
        ctx.fillStyle = '#f3e7c3';
        ctx.textAlign = 'center';
        ctx.fillText(text, marker.x, marker.y - 8);
        ctx.restore();
    }
}

// A big screen can ask for ten million pixels. Three million look nearly as sharp and
// leave the graphics card, and its fan, at rest.
function finestResolution() {
    const { width, height } = GAME_CONFIG.canvas, look = LEVELS[level];
    if (direct) {
        // Straight onto the screen: no sharper than it, except Ultra; within the level's pixels.
        const budget = Math.sqrt(look.pixels / (width * height)), screen = Math.min(2, window.devicePixelRatio || 1);
        return Math.min(look.beyondScreen ? look.finest : Math.min(screen, look.finest), compactBuffers() ? budget : Math.max(look.lowest + 0.1, budget));
    }
    return Math.min(look.beyondScreen ? look.finest : Math.min(screenSharpness(width, height), look.finest), Math.sqrt(look.pixels / (width * height)));
}

// Pixels per point on the screen: its own, up to two, and no more than a 4K screen holds.
function screenSharpness(width, height) {
    const limit = compactBuffers() ? LEVELS[level].pixels : LEVELS[0].pixels;
    return Math.min(2, window.devicePixelRatio || 1, Math.sqrt(limit / (width * height)));
}

// Trade resolution for frame rate on slow graphics hardware. What counts
// is how late a picture is for the pace that was asked for (see framePace).
function tuneResolution(now, elapsed) {
    const best = finestResolution(), was = resolution;
    resolution = Math.min(resolution, best);
    // Loading a model stalls a single frame: that is no reason to blur the picture, so one
    // late picture counts little. Pictures that are always late still add up.
    const late = elapsed - framePace();
    frameCost += (16.7 + Math.min(60, Math.max(0, late - 2)) - frameCost) * 0.04;
    if (now - resolutionAt >= 2500) {
        const lowest = Math.min(LEVELS[level].lowest, best);
        // Already as coarse as this level goes and still late, twice running: drop a level.
        slowChecks = frameCost > 25 && resolution <= lowest + 0.01 ? slowChecks + 1 : 0;
        if (slowChecks >= 2 && graphicsChoice === 'auto' && level < LEVELS.length - 1) {
            saveGraphics({ auto: level + 1, card: graphicsCard });
            applyLevel(level + 1);
        } else if (frameCost > 20.5 && resolution > lowest) {
            // Now and then a picture misses its turn: an uneven pace shows far more than a shade
            // less sharpness does. What proved too fine is not tried again for a while.
            roof = resolution - 0.05; roofAt = now;
            // On Normal, half the edge smoothing goes before any sharpness does.
            if (level === NORMAL && upscaler?.samples > 2) upscaler.setSmoothing(2);
            else resolution = Math.max(lowest, resolution - (frameCost > 25 ? 0.2 : 0.08));
            frameCost = Math.min(frameCost, 18);
        }
        else if (frameCost < 17.6 && resolution < Math.min(best, now - roofAt < 60000 ? roof : best)) resolution = Math.min(best, resolution + 0.06);
        if (frameCost > 34 && resolution <= 0.9) occlusion.enabled = false;
        resolutionAt = now;
    }
    if (was !== resolution) overlaySize = '';
}

function render(inputCanvas, ctx, now) {
    if (!activate(inputCanvas) || contextLost || renderer.getContext().isContextLost()) return false;
    raiseLandscape();
    const elapsed = now - (lastNow || now - 16), delta = Math.min(0.1, Math.max(0, elapsed / 1000));
    lastNow = now;
    const { width, height } = GAME_CONFIG.canvas;
    if (!resolutionAt) { resolution = finestResolution(); resolutionAt = now; }
    tuneResolution(now, elapsed);
    // The screen gets its own sharpness; the battlefield is drawn at `resolution` and brought to it.
    const sharpness = direct ? resolution : screenSharpness(width, height), size = `${width},${height},${resolution},${sharpness}`;
    if (size !== overlaySize) {
        overlaySize = size;
        renderer.setDrawingBufferSize(width, height, sharpness);
        upscaler?.setSize(Math.max(1, Math.round(width * resolution)), Math.max(1, Math.round(height * resolution)));
    }
    shared.time.value = now * 0.001 % 10000;
    if (focusHeight !== null) {
        const goal = Terrain.elevation(focusX, focusY), gap = goal - focusHeight;
        focusHeight = Math.abs(gap) < 0.4 ? goal : focusHeight + gap * Math.min(1, delta * 5);
    }
    updateCamera();
    landscape.waterUniforms.viewDirection.value.setFromMatrixColumn(camera.matrixWorld, 2);
    landscape.update(focusX, focusY, reach, gameState.zoomLevel > 0.42);
    aimSun();
    updateVision(delta);
    drawEntities(now, delta);
    drawGhost();
    effects.projectiles(onScreen, p => isHumanFaction(p.fromPlayer) && getModifiersForPlayer(p.fromPlayer).projectileFire);
    drawMiracles();
    drawStorms(delta);
    drawDroughts(now);
    drawWays(now);
    if (Aiming.chosen()) aimRing(AIMED[Aiming.chosen()].reach);
    effects.view.setFromMatrixColumn(camera.matrixWorld, 2);
    if (gameState.zoomLevel > 0.45) effects.weather(focusX, focusY, reach, delta);
    if (gameState.zoomLevel > 0.3) effects.landmarks(focusX, focusY, reach, delta, landscape.falls?.geometry.userData.impacts);
    effects.update(now / 1000, delta);
    wakes.update(delta);
    renderer.info.reset();
    if (direct) {
        occlusion.render(renderer, scene, camera);
        renderer.render(scene, camera);
    } else {
        occlusion.render(renderer, scene, camera, 1, upscaler.size);
        upscaler.render(renderer, scene, camera);
    }
    drawOverlay(ctx);
    if (awaitingFrame && !renderer.getContext().isContextLost()) {
        awaitingFrame = false;
        showBattlefieldNotice('');
    }
    return true;
}

function setRay(x, y) {
    updateCamera();
    pickPoint.set(x / GAME_CONFIG.canvas.width * 2 - 1, 1 - y / GAME_CONFIG.canvas.height * 2);
    raycaster.setFromCamera(pickPoint, camera);
    return raycaster.ray;
}

// March the view ray down to the first ground it meets.
function screenToWorld(x, y) {
    const { origin, direction } = setRay(x, y);
    if (direction.y > -0.01) return null;
    const at = t => ({ x: origin.x + direction.x * t, y: origin.z + direction.z * t, h: origin.y + direction.y * t });
    const first = (origin.y - 1100) / -direction.y, last = (origin.y + 2) / -direction.y, steps = 170;
    let before = first;
    for (let i = 1; i <= steps; i++) {
        const t = first + (last - first) * i / steps, p = at(t);
        if (p.h > Terrain.elevation(p.x, p.y) && i < steps) { before = t; continue; }
        let low = before, high = t;
        for (let k = 0; k < 14; k++) { const mid = (low + high) / 2, q = at(mid); if (q.h > Terrain.elevation(q.x, q.y)) low = mid; else high = mid; }
        const hit = at(high);
        return { x: hit.x, y: hit.y };
    }
    return null;
}

const probe = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

function entityAt(x, y) {
    const ray = setRay(x, y);
    let best = null, nearest = Infinity;
    const offer = (entity, distance) => { if (distance < nearest) { nearest = distance; best = entity; } };
    const near = (a, b, radius) => {
        const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy, t = length ? THREE.MathUtils.clamp(((x - a.x) * dx + (y - a.y) * dy) / length, 0, 1) : 0;
        return Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < radius;
    };
    const zoom = gameState.zoomLevel, depth = (px, py, pz) => (px - ray.origin.x) * ray.direction.x + (py - ray.origin.y) * ray.direction.y + (pz - ray.origin.z) * ray.direction.z;
    for (const performer of performers.values()) {
        if (!performer.visible) continue;
        const { unit, x: ux, y: uy, z: uz } = performer, figure = figureModel(unit.type, performer.people);
        if (near(project(ux, uz, uy), project(ux, uz, uy + figure.height * (figure.scale || 1) * 0.85), Math.max(8, (figure.radius || 15) * (figure.scale || 1) * zoom))) offer(unit, depth(ux, uy, uz) - 40);
    }
    for (const { building, x: bx, y: by, z: bz } of standing.values()) {
        const wall = building.wallFootprint, people = getCivilizationId(building.player);
        const batch = batches.get(wall ? wallKey(people, building.type, wall, getWallOpening(building)) : `building:${people}:${building.type}:${building.width}:${building.height}`)
            || batches.get(`site:building:${people}:${building.type}:${building.width}:${building.height}`);
        if (!batch) continue;
        probe.geometry = batch.geometry;
        probe.matrixWorld.copy(setPlace(bx, by, bz, wall ? -Math.atan2(wall.uy, wall.ux) : 0));
        if (wall) probe.matrixWorld.multiply(wallLean(wall, getWallOpening(building)));
        const hits = raycaster.intersectObject(probe, false);
        if (hits.length) offer(building, hits[0].distance);
    }
    for (const object of gameState.worldObjects) {
        if (object.type !== 'resource' || !(object.amount > 0)) continue;
        const ox = object.x + object.width / 2, oz = object.y + object.height / 2;
        if (!onScreen(ox, oz) || !FogOfWar.isLandmarkKnown(object)) continue;
        const ground = Terrain.elevation(ox, oz), tall = object.species ? 16 : grownHeight[plantFor(object.spriteName, Terrain.data.climate)] * 0.75 || object.height * 0.32;
        if (near(project(ox, oz, ground + 8), project(ox, oz, ground + tall), Math.max(9, object.width * 0.3 * zoom))) offer(object, depth(ox, ground + 10, oz));
    }
    for (const hut of Witch.huts()) {
        const hx = hut.x + hut.width / 2, hz = hut.y + hut.height / 2;
        if (!onScreen(hx, hz, 200) || !FogOfWar.isLandmarkKnown(hut)) continue;
        probe.geometry = witchHouse();
        probe.matrixWorld.copy(setPlace(hx, Terrain.elevation(hx, hz), hz, 0, 1.4, 1.4));
        const hits = raycaster.intersectObject(probe, false);
        if (hits.length) offer(hut, hits[0].distance);
    }
    for (const village of Villages.all()) {
        const object = Villages.objectOf(village);
        if (!object || !onScreen(village.x, village.y, 300) || !FogOfWar.isLandmarkKnown(object)) continue;
        probe.geometry = villageModel();
        probe.matrixWorld.copy(setPlace(village.x, Terrain.elevation(village.x, village.y), village.y, 0));
        const hits = raycaster.intersectObject(probe, false);
        if (hits.length) offer(object, hits[0].distance);
    }
    // A field lies flat: whatever stands in front of it comes first.
    if (!best) { const spot = screenToWorld(x, y), farm = spot && Farms.at(spot.x, spot.y); if (farm && canPlayerSeeEntity(farm, false)) return farm; }
    return best;
}

function rotate(horizontal, vertical = 0) {
    yaw = (yaw + horizontal) % (2 * Math.PI);
    pitch = Math.max(minPitch, Math.min(maxPitch, pitch + vertical));
}

function panVector(x, y) {
    return { x: x * Math.cos(yaw) + y * Math.sin(yaw), y: -x * Math.sin(yaw) + y * Math.cos(yaw) };
}

function zoomAt(screenX, screenY, zoom) {
    const previous = gameState.zoomLevel;
    if (zoom === previous) return;
    const halfWidth = GAME_CONFIG.canvas.width / 2, halfHeight = GAME_CONFIG.canvas.height / 2, delta = 1 / previous - 1 / zoom;
    const shift = panVector((screenX - halfWidth) * delta, (screenY - halfHeight) * delta / Math.sin(pitch));
    gameState.zoomLevel = zoom;
    gameState.camera.x += halfWidth * delta + shift.x;
    gameState.camera.y += halfHeight * delta + shift.y;
    clampCameraToBounds();
}

function resetView() {
    updateCamera();
    yaw = restingYaw;
    pitch = restingPitch;
    gameState.zoomLevel = getBattlefieldZoomRange().min;
    gameState.camera.x = focusX - GAME_CONFIG.canvas.width / (2 * gameState.zoomLevel);
    gameState.camera.y = focusY - GAME_CONFIG.canvas.height / (2 * gameState.zoomLevel);
    clampCameraToBounds();
}

function screenPanVector(x, y) {
    const zoom = gameState.zoomLevel;
    return panVector(x / zoom, y / (zoom * Math.sin(pitch)));
}

// The four corners of the screen on the level ground, for the map.
function groundView() {
    const { width, height } = GAME_CONFIG.canvas;
    return [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => {
        const { origin, direction } = setRay(x, y), t = origin.y / -direction.y;
        return { x: origin.x + direction.x * t, y: origin.z + direction.z * t };
    });
}

// Render one model on its own, for the command panel.
const studio = { scene: null, portraits: new Map(), pending: new WeakSet() };
function preparePortraits() {
    // Reuse finished 2D portraits after a reset. Only portraits taken with
    // the placeholder surfaces need another GPU readback.
    surfacesReady().then(() => {
        if (contextLost) return;
        if (studio.placeholder) {
            studio.portraits.clear();
            studio.placeholder = false;
        }
        drawUIIcons();
        if (gameState.selectedBuilding) showBuildingActions(gameState.selectedBuilding);
    }, () => {});
}
// Photograph one mesh against nothing. The camera looks down by `lift` and sees `half` either way.
function photograph(mesh, half, tall, lift, size, middle = tall * 0.45) {
    if (!studio.scene) {
        studio.scene = new THREE.Scene();
        studio.sky = skyTable({ zenith: 0x8fb0d0, horizon: 0xfaf2e0, ground: 0x8a7a60 });
        const key = new THREE.DirectionalLight(0xfff0d8, 2.8);
        key.position.set(-0.5, 0.9, 0.9);
        studio.scene.add(key);
        studio.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
        studio.target = new THREE.WebGLRenderTarget(size * 2, size * 2, { samples: compactBuffers() ? 0 : 4, colorSpace: THREE.SRGBColorSpace });
        studio.clear = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
        studio.clear.needsUpdate = true;
    }
    studio.target.setSize(size * 2, size * 2);
    studio.scene.add(mesh);
    Object.assign(studio.camera, { left: -half, right: half, top: half, bottom: -half });
    studio.camera.updateProjectionMatrix();
    studio.camera.position.set(Math.sin(0.72) * Math.cos(lift) * 1500, Math.sin(lift) * 1500 + middle, Math.cos(0.72) * Math.cos(lift) * 1500);
    studio.camera.lookAt(0, middle, 0);
    const vision = shared.worldVision.value, cloud = shared.cloudShade.value, shade = shared.occlusionFrame.value.z, sky = shared.skyLight.value, power = shared.skyPower.value, haze = shared.air.value.w;
    shared.skyLight.value = studio.sky;
    shared.skyPower.value = 1;
    shared.air.value.w = 0;
    shared.occlusionFrame.value.z = 0;
    shared.worldVision.value = studio.clear;
    shared.cloudShade.value = 0;
    shared.worldEdge.value = 0;
    const shadows = renderer.shadowMap.autoUpdate, clear = renderer.getClearAlpha(), exposure = renderer.toneMappingExposure;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(studio.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(studio.scene, studio.camera);
    const n = studio.target.width, pixels = new Uint8Array(n * n * 4);
    renderer.readRenderTargetPixels(studio.target, 0, 0, n, n, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, clear);
    renderer.shadowMap.autoUpdate = shadows;
    renderer.toneMappingExposure = exposure;
    shared.worldVision.value = vision;
    shared.cloudShade.value = cloud;
    shared.occlusionFrame.value.z = shade;
    shared.skyLight.value = sky;
    shared.skyPower.value = power;
    shared.air.value.w = haze;
    shared.worldEdge.value = 1;
    studio.scene.remove(mesh);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(n, n);
    // Rows come bottom up, with colour premultiplied by the antialiased edges.
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const from = ((n - 1 - y) * n + x) * 4, to = (y * n + x) * 4, alpha = Math.max(1, pixels[from + 3]) / 255;
        for (let c = 0; c < 3; c++) image.data[to + c] = pixels[from + c] / alpha;
        image.data[to + 3] = pixels[from + 3];
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
}

// Cut the empty margins off, so that a card can be filled with its subject.
function trimmed(canvas) {
    const { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    let left = width, top = height, right = 0, bottom = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 40) {
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y;
    }
    if (right <= left) return canvas;
    const cut = document.createElement('canvas');
    cut.width = right - left + 1;
    cut.height = bottom - top + 1;
    cut.getContext('2d').drawImage(canvas, -left, -top);
    return cut;
}

function portrait(kind, type, owner, size = 200) {
    if (!renderer || contextLost || renderer.getContext().isContextLost()) return null;
    const people = getCivilizationId(owner), hex = getFactionColor(owner), key = [kind, type, people, hex, size].join();
    if (studio.portraits.has(key)) return studio.portraits.get(key);
    const config = getBuildingConfig(type), figure = kind === 'unit' ? figureModel(type, people) : null;
    if (figure && !figure.geometry) {
        if (!studio.pending.has(figure)) {
            studio.pending.add(figure);
            figure.ready.then(() => drawUIIcons(), () => {});
        }
        return null;
    }
    if (shared.toneMap.value.image.width === 4) studio.placeholder = true;
    const source = figure ? figure.geometry : type === 'cityWall' || getWallOpening({ type }) ? wallModel(160, 40, getWallOpening({ type }), people) : type === 'farm' ? farmPortrait(people) : buildingModel({ type, x: 0, y: 0, width: config.width, height: config.height }, people);
    const mesh = createBatch(source, figure ? figure.material ||= modelMaterial({ clips: figure.clips }) : solidMaterial, 1);
    put(mesh, setPlace(0, 0, 0, figure ? 0.5 : 0), colour.set(hex), 0, figure ? figure.rows.idle[0] : 0, 0, 1);
    const box = source.boundingBox, tall = figure ? figure.height : box.max.y, wide = figure ? Math.max(figure.height, (figure.radius || 18) * 2.3) : Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    const lift = figure ? 0.3 : 0.62, half = figure ? wide * 0.63 : Math.max((wide + tall * 0.5) * 0.49, tall * 0.43 + wide * 0.46);
    const canvas = trimmed(photograph(mesh, half, tall, lift, size));
    studio.portraits.set(key, canvas);
    return canvas;
}

window.Battlefield3D = { render, project: (x, y, height) => { updateCamera(); return project(x, y, height); },
    screenToWorld, entityAt, rotate, zoomAt, resetView, screenPanVector, groundView, portrait,
    stats: () => renderer && ({ ...renderer.info.render, resolution, frameCost, upscale: direct ? 'direct' : upscaler.mode, particles: effects.sprites.length,
        // Each model drawn: how many, and the triangles in one.
        batches: Object.fromEntries([...batches].filter(([, b]) => b.visible).map(([key, b]) => [key, [b.count, (Math.min(b.geometry.drawRange.count, (b.geometry.index || b.geometry.attributes.position).count) / 3) | 0]])) }),
    viewKey: () => `${yaw},${pitch}`,
    // Is anything in view on the move? The game loop draws such a view at full pace.
    stirring: now => now - stirredAt < 400 || ProjectileSystem.getCount() > 0 || !!gameState.storms?.length,
    active: () => !!renderer && !contextLost, failed: () => unavailable, contextLost: () => contextLost,
    graphics: () => ({ choice: graphicsChoice, level: renderer ? LEVELS[level].name : '', card: graphicsCard, live: !!renderer, recoveryMode,
        // Drawn straight onto the screen (Safari), edge smoothing belongs to the drawing surface: a change waits for a reload.
        reloadForEdges: direct && !!renderer && !recoveryMode && LEVELS[level].smooth !== smoothEdges }),
    setGraphics,
    setHoverPoint: point => { hoverPoint = point; } };
