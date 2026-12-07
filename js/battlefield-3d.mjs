import * as THREE from '../vendor/three/three.module.min.js';
import { bridgeModel, buildingModel, factionStyle, propModel, unitModel, wallModel } from './battlefield-models.mjs';

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 32000);
const scene = new THREE.Scene();
const raycaster = new THREE.Raycaster();
const pickPoint = new THREE.Vector2();
const probe = new THREE.Vector3();
const transform = new THREE.Object3D();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const surfaces = [];
const batches = new Map();
const chunks = new Map();
const visionTexture = { value: null };
const worldSize = new THREE.Vector2(16000, 16000);
const projected = new THREE.Vector3();
const elevations = [];
const viewSettings = GAME_CONFIG.battlefieldView;
const radians = THREE.MathUtils.degToRad;
const restingYaw = radians(viewSettings.heading);
const restingPitch = radians(viewSettings.elevation);
const minPitch = radians(viewSettings.minElevation);
const maxPitch = radians(viewSettings.maxElevation);
let yaw = restingYaw;
let pitch = restingPitch;
let renderer = null;
let permanentlyUnavailable = false;
let tiles = null;
let groundPlane;
let unitShadows;
let ghost;
let wallGhost;
let overlaySize = '';
let lastCamera = [];
let terrainVersion = -1;
let visionVersion = -1;
let visibilityPixels;
let focusX = 0;
let focusY = 0;
let terrainHalfWidth = 0;
let terrainHalfHeight = 0;
let groundHalfDepth = 0;
let hoverPoint = null;
let hoveredUnit = null;

function lighting(material) {
    material.onBeforeCompile = shader => {
        shader.uniforms.worldVision = visionTexture;
        shader.uniforms.worldDimensions = { value: worldSize };
        shader.vertexShader = `varying vec2 worldVisionCoordinate;\nuniform vec2 worldDimensions;\n${shader.vertexShader}`;
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            vec4 worldVisionPosition = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                worldVisionPosition = instanceMatrix * worldVisionPosition;
            #endif
            worldVisionCoordinate = (modelMatrix * worldVisionPosition).xz / worldDimensions;
        `);
        shader.fragmentShader = `varying vec2 worldVisionCoordinate;\nuniform sampler2D worldVision;\n${shader.fragmentShader}`;
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
            vec2 uvFog = clamp(worldVisionCoordinate, 0.0, 1.0);
            float visibility = texture2D(worldVision, uvFog).r;
            outgoingLight = mix(vec3(0.018, 0.022, 0.021), outgoingLight, visibility);
            #include <opaque_fragment>
        `);
    };
    return material;
}

const modelMaterial = lighting(new THREE.MeshLambertMaterial({ vertexColors: true }));

function activate(inputCanvas) {
    if (renderer) return true;
    if (permanentlyUnavailable || typeof RiverValley === 'undefined' || !RiverValley.active()) return false;
    const terrainImage = KingdomArt.image('valley-ground');
    if (!terrainImage || !tilemap?.isLoaded) return false;
    const layer = document.createElement('canvas');
    layer.className = 'battlefield-3d';
    layer.setAttribute('aria-hidden', 'true');
    const graphics = layer.getContext('webgl2', { alpha: false, antialias: false });
    if (!graphics) {
        permanentlyUnavailable = true;
        return false;
    }
    renderer = new THREE.WebGLRenderer({ canvas: layer, context: graphics, alpha: false, antialias: false });
    renderer.setPixelRatio(1);
    inputCanvas.before(layer);
    inputCanvas.parentElement.classList.add('has-battlefield-3d');
    layer.addEventListener('webglcontextlost', () => {
        permanentlyUnavailable = true;
        renderer = null;
        inputCanvas.parentElement.classList.remove('has-battlefield-3d');
        layer.remove();
    }, { once: true });
    for (const unit of getAllUnits()) {
        if (unit._domGif) {
            unit._domGif.remove();
            unit._domGif = null;
        }
    }
    scene.background = new THREE.Color(0x293a36);
    scene.add(new THREE.HemisphereLight(0xffedcf, 0x7e8d90, 2.0));
    const sun = new THREE.DirectionalLight(0xffebcc, 1.75);
    sun.position.set(-600, 1250, 550);
    scene.add(sun);
    tiles = RiverValley.patternSet(terrainImage);
    groundPlane = new THREE.PlaneGeometry(RiverValley.chunkSize, RiverValley.chunkSize).rotateX(-Math.PI / 2);
    worldSize.set(GAME_CONFIG.world.width, GAME_CONFIG.world.height);
    const width = Math.ceil(worldSize.x / 64);
    const height = Math.ceil(worldSize.y / 64);
    visibilityPixels = new Uint8Array(width * height);
    visionTexture.value = new THREE.DataTexture(visibilityPixels, width, height, THREE.RedFormat);
    visionTexture.value.minFilter = visionTexture.value.magFilter = THREE.LinearFilter;
    visionTexture.value.needsUpdate = true;
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 32;
    const shadowCtx = shadowCanvas.getContext('2d');
    const fade = shadowCtx.createRadialGradient(16, 16, 1, 16, 16, 16);
    fade.addColorStop(0, 'rgba(25,28,21,0.46)');
    fade.addColorStop(1, 'rgba(25,28,21,0)');
    shadowCtx.fillStyle = fade;
    shadowCtx.fillRect(0, 0, 32, 32);
    unitShadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }), 768);
    unitShadows.count = 0;
    unitShadows.frustumCulled = false;
    unitShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(unitShadows);
    createElevations();
    return true;
}

function addTerrain(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
}

function createElevations() {
    const texture = new THREE.CanvasTexture(tiles[4]);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    const grass = lighting(new THREE.MeshLambertMaterial({ map: texture }));
    const rock = lighting(new THREE.MeshLambertMaterial({ color: 0x8b8170 }));
    const strata = lighting(new THREE.MeshLambertMaterial({ color: 0x766e5f }));
    const path = lighting(new THREE.MeshLambertMaterial({ color: 0xad956a, side: THREE.DoubleSide }));
    const height = RiverValley.terraceHeight;
    for (const hill of RiverValley.hills) {
        const x = hill.x + hill.w / 2;
        const z = hill.y + hill.h / 2;
        addTerrain(new THREE.BoxGeometry(hill.w, height, hill.h), rock, x, height / 2 - 0.3, z);
        addTerrain(new THREE.PlaneGeometry(hill.w, hill.h).rotateX(-Math.PI / 2), grass, x, height + 0.2, z);
        for (const [left, top, across, deep] of RiverValley.cliffRects(hill)) {
            const lipHeight = deep === 96 ? 25 : 16;
            addTerrain(new THREE.BoxGeometry(across, lipHeight, deep), strata,
                left + across / 2, lipHeight / 2, top + deep / 2);
        }
        const edge = hill.y + hill.h;
        const left = hill.x + hill.ramp;
        const right = left + hill.width;
        const length = RiverValley.rampLength;
        const end = edge + length;
        const slope = new THREE.BufferGeometry();
        slope.setAttribute('position', new THREE.Float32BufferAttribute([
            left, height, edge, left, 0.6, end, right, 0.6, end,
            left, height, edge, right, 0.6, end, right, height, edge
        ], 3));
        slope.computeVertexNormals();
        addTerrain(slope, path, 0, 0, 0);
        const slopeNormal = new THREE.Vector3(0, 1, height / length).normalize();
        elevations.push({ left: hill.x, right: hill.x + hill.w, top: hill.y, bottom: edge,
            plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -height) });
        elevations.push({ left, right, top: edge, bottom: end,
            plane: new THREE.Plane().setFromNormalAndCoplanarPoint(slopeNormal, new THREE.Vector3(left, height, edge)) });
    }
}

function updateCamera() {
    const { width, height } = GAME_CONFIG.canvas;
    const zoom = gameState.zoomLevel || 1;
    const parameters = [width, height, zoom, gameState.camera.x, gameState.camera.y, yaw, pitch];
    if (parameters.every((value, i) => value === lastCamera[i])) return;
    lastCamera = parameters;
    const halfWidth = width / (2 * zoom);
    const halfHeight = height / (2 * zoom);
    focusX = gameState.camera.x + halfWidth;
    focusY = gameState.camera.y + halfHeight;
    groundHalfDepth = halfHeight / Math.sin(pitch);
    const across = Math.abs(Math.cos(yaw));
    const along = Math.abs(Math.sin(yaw));
    terrainHalfWidth = across * halfWidth + along * groundHalfDepth + 250;
    terrainHalfHeight = along * halfWidth + across * groundHalfDepth + 250;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    const distance = 8500;
    camera.position.set(focusX + Math.sin(yaw) * Math.cos(pitch) * distance,
        Math.sin(pitch) * distance, focusY + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(focusX, 0, focusY);
    camera.updateMatrixWorld();
}

function addGroundChunk(x, y) {
    const chunk = RiverValley.groundTexture(tiles, x, y);
    const ctx = chunk.getContext('2d');
    const size = RiverValley.chunkSize;
    const scale = chunk.width / size;
    const origin = { x, y };
    const view = { width: size, height: size };
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (tilemap._hasWaterNear(origin, view)) tilemap._drawWater(ctx, origin, scale, view);
    tilemap._drawVoid(ctx, origin, view);
    const texture = new THREE.CanvasTexture(chunk);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    const mesh = new THREE.Mesh(groundPlane, lighting(new THREE.MeshLambertMaterial({ map: texture })));
    mesh.position.set(x + size / 2, 0, y + size / 2);
    scene.add(mesh);
    return mesh;
}

function removeChunk(mesh) {
    scene.remove(mesh);
    mesh.material.map.dispose();
    mesh.material.dispose();
}

function updateTerrain() {
    if (terrainVersion !== tilemap.version) {
        for (const mesh of chunks.values()) removeChunk(mesh);
        chunks.clear();
        terrainVersion = tilemap.version;
    }
    for (const mesh of chunks.values()) mesh.visible = false;
    const size = RiverValley.chunkSize;
    const startX = Math.max(0, Math.floor((focusX - terrainHalfWidth) / size) * size);
    const startY = Math.max(0, Math.floor((focusY - terrainHalfHeight) / size) * size);
    for (let y = startY; y <= Math.min(worldSize.y, focusY + terrainHalfHeight); y += size) {
        for (let x = startX; x <= Math.min(worldSize.x, focusX + terrainHalfWidth); x += size) {
            const key = `${x},${y}`;
            const mesh = chunks.get(key) || addGroundChunk(x, y);
            mesh.visible = true;
            chunks.delete(key);
            chunks.set(key, mesh);
        }
    }
    for (const [key, mesh] of chunks) {
        if (chunks.size <= 72) break;
        if (!mesh.visible) {
            removeChunk(mesh);
            chunks.delete(key);
        }
    }
}

function updateVision() {
    const revision = FogOfWar.getRevision();
    if (visionVersion === revision) return;
    visionVersion = revision;
    const { width, height } = visionTexture.value.image;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const state = FogOfWar.getState(x * 64 + 32, y * 64 + 32);
            visibilityPixels[y * width + x] = state === 2 ? 255 : state === 1 ? 122 : 0;
        }
    }
    visionTexture.value.needsUpdate = true;
}

function onScreen(x, y, margin = 0) {
    return Math.abs(x - focusX) <= terrainHalfWidth + margin && Math.abs(y - focusY) <= terrainHalfHeight + margin;
}

function submit(key, geometry, entity, x, y, z, direction = 0, scale = [1, 1, 1]) {
    let batch = batches.get(key);
    if (!batch) {
        batch = new THREE.InstancedMesh(geometry(), modelMaterial, 768);
        batch.geometry.computeBoundingBox();
        batch.count = 0;
        batch.frustumCulled = false;
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        batch.userData.entities = [];
        batches.set(key, batch);
        scene.add(batch);
    }
    if (batch.count >= batch.instanceMatrix.count) return;
    transform.position.set(x, y, z);
    transform.rotation.set(0, direction, 0);
    transform.scale.set(...scale);
    transform.updateMatrix();
    batch.userData.entities[batch.count] = entity;
    batch.setMatrixAt(batch.count++, transform.matrix);
    return batch.geometry.boundingBox.max.y * scale[1];
}

function styleFor(entity) {
    return factionStyle(getFactionConfig(entity.player)?.assetFolder);
}

function sceneryScale(object) {
    const name = object.spriteName;
    const variance = Math.sqrt(object.width / 124);
    if (name.startsWith('tree') || name.startsWith('wood') || name === 'food3') {
        return THREE.MathUtils.clamp(variance * 1.16, 1.04, 1.5);
    }
    if (name === 'food2' || name === 'food4') return variance * 1.22;
    return THREE.MathUtils.clamp(variance, 0.76, 1.22);
}

function getBuildingMesh(building, style, teamColor) {
    const groundPlan = getBuildingGroundParts(building) || [ { ...building, name: 'hall' } ];
    return buildingModel(building, groundPlan, style, teamColor);
}

function unitPose(unit, x, y, now) {
    const dx = x - (unit.__modelX ?? x);
    const dy = y - (unit.__modelY ?? y);
    unit.__modelX = x;
    unit.__modelY = y;
    const moving = dx * dx + dy * dy > 0.018;
    if (moving) unit.__modelTargetYaw = Math.atan2(dx, dy);
    const target = unit.state === 'attacking' ? unit.target : unit.targetResource ||
        (unit.buildTargetId && findBuildingById(unit.buildTargetId));
    const working = unit.state === 'attacking' || unit.state === 'gathering' || unit.state === 'building' || unit.state === 'fishing';
    if (target && working && !moving) {
        unit.__modelTargetYaw = Math.atan2(target.x + (target.width || 0) / 2 - x, target.y + (target.height || 0) / 2 - y);
    }
    const targetYaw = unit.__modelTargetYaw ?? 0;
    const previous = unit.__modelYaw ?? targetYaw;
    const difference = Math.atan2(Math.sin(targetYaw - previous), Math.cos(targetYaw - previous));
    unit.__modelYaw = previous + difference * 0.34;
    const phase = ((now + (Number(unit.id) % 500 || 0)) / 155) | 0;
    return moving ? 1 + phase % 2 : working ? 3 + phase % 2 : 0;
}

function bridgeGeometry() {
    const base = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const colors = [];
    const color = new THREE.Color(0x9d764d);
    for (let i = 0; i < base.attributes.position.count; i++) colors.push(color.r, color.g, color.b);
    base.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return base;
}

function drawEntities(now) {
    surfaces.length = 0;
    hoveredUnit = null;
    let hoverDistance = 22 ** 2;
    unitShadows.count = 0;
    for (const batch of batches.values()) {
        batch.count = 0;
        batch.userData.entities.length = 0;
    }
    for (const object of gameState.worldObjects) {
        const x = object.x + object.width / 2;
        const z = object.y + object.height / 2;
        if (!onScreen(x, z)) continue;
        if (object.type === 'bridge') {
            const vertical = object.orientation === 'vertical';
            const length = vertical ? object.height : object.width;
            const width = vertical ? object.width : object.height;
            submit(`bridge:${length}:${width}`, () => bridgeModel(length, width), null, x, 0, z, vertical ? Math.PI / 2 : 0);
        } else if (object.spriteName && (object.type === 'decoration' || (object.type === 'resource' && object.amount > 0))) {
            const size = sceneryScale(object);
            submit(`prop:${object.spriteName}`, () => propModel(object.spriteName), object, x,
                RiverValley.elevation(x, z), z, (Number(object.id) % 12 || 0) * 0.27, [size, size, size]);
        }
    }
    for (const building of getAllBuildings()) {
        if (building.health <= 0 || !canPlayerSeeEntity(building, false)) continue;
        const x = building.x + building.width / 2;
        const z = building.y + building.height / 2;
        if (!onScreen(x, z, Math.max(building.width, building.height))) continue;
        const style = styleFor(building);
        const teamColor = gameState.civilizations?.[building.player] && getFactionColor(building);
        const progress = building.underConstruction ? 0.19 + getConstructionProgressPct(building) / 125 : 1;
        const wall = building.wallFootprint;
        const opening = wall ? getWallOpening(building) : 0;
        const open = opening && !building.gateLocked && getNearbyUnits({ x, y: z }, 80).some(unit =>
            isUnitOnBattlefield(unit) && unitMayUseGate(unit, building) && (unit.x - x) ** 2 + (unit.y - z) ** 2 <= 80 ** 2);
        const key = wall
            ? `wall:${style}:${teamColor || ''}:${building.type}:${wall.length}:${!!open}`
            : `building:${style}:${teamColor || ''}:${building.type}:${building.width}:${building.height}`;
        const height = RiverValley.elevation(x, z);
        const geometry = () => wall
            ? wallModel(wall.length, wall.depth, opening, !open, style, teamColor)
            : getBuildingMesh(building, style, teamColor);
        const direction = wall ? -Math.atan2(wall.uy, wall.ux) : 0;
        const modelHeight = submit(key, geometry, building, x, height, z, direction, [1, progress, 1]);
        const research = getActiveResearchForBuilding(building);
        if (building.isSelected || (wall && isWallRunSelected(building)) ||
            building.underConstruction || building.health < building.maxHealth || research) {
            surfaces.push({ entity: building, x, z, height, modelHeight, building: true, research });
        }
    }
    for (const unit of getAllUnits()) {
        if (!isUnitOnBattlefield(unit) || !canPlayerSeeEntity(unit)) continue;
        const x = unit.__renderX ?? unit.x;
        const z = unit.__renderY ?? unit.y;
        if (!onScreen(x, z)) continue;
        const style = styleFor(unit);
        const teamColor = gameState.civilizations?.[unit.player] && getFactionColor(unit);
        const pose = unitPose(unit, x, z, now);
        const key = `unit:${style}:${teamColor || ''}:${unit.type}:${pose}`;
        const vessel = GAME_CONFIG.units[unit.type]?.vessel;
        const height = vessel ? Math.sin(now / 580 + x / 100) * 0.8 : RiverValley.elevation(x, z);
        const modelHeight = submit(key, () => unitModel(unit.type, style, pose, teamColor), unit, x, height, z, unit.__modelYaw);
        if (!vessel && unitShadows.count < unitShadows.instanceMatrix.count) {
            const size = unit.type === 'catapult' || unit.type === 'ballista' ? 77 : 37;
            transform.position.set(x, height + 0.7, z);
            transform.rotation.set(0, unit.__modelYaw, 0);
            transform.scale.set(size, 1, size * 0.86);
            transform.updateMatrix();
            unitShadows.setMatrixAt(unitShadows.count++, transform.matrix);
        }
        if (hoverPoint && !gameState.placingBuilding && !gameState.isSelecting) {
            const body = project(x, z, height + (modelHeight || 60) * 0.53);
            const distance = (body.x - hoverPoint.x) ** 2 + (body.y - hoverPoint.y) ** 2;
            if (distance < hoverDistance) {
                hoverDistance = distance;
                hoveredUnit = { unit, x, z, height: height + (modelHeight || 60) + 10 };
            }
        }
        if (unit.isSelected || unit.health < getEffectiveUnitConfig(unit).maxHealth) {
            surfaces.push({ entity: unit, x, z, height, modelHeight, building: false });
        }
    }
    for (const batch of batches.values()) {
        batch.visible = batch.count > 0;
        if (batch.visible) batch.instanceMatrix.needsUpdate = true;
    }
    unitShadows.instanceMatrix.needsUpdate = true;
}

function drawGhost() {
    const type = gameState.placingBuilding;
    if (ghost) ghost.visible = false;
    if (wallGhost) wallGhost.visible = false;
    if (!type) return;
    if (type === 'cityWall') {
        drawWallGhost();
        return;
    }
    const { x, y } = gameState.placingBuildingPosition;
    const config = getBuildingConfig(type);
    if (!config) return;
    if (ghost?.userData.type !== type) {
        if (ghost) {
            scene.remove(ghost);
            ghost.geometry.dispose();
            ghost.material.dispose();
        }
        const model = { type, x: 0, y: 0, width: config.width, height: config.height };
        ghost = new THREE.Mesh(type === 'bridge' ? bridgeGeometry() : getBuildingMesh(model, styleFor({ player: getLocalPlayerId() })),
            new THREE.MeshBasicMaterial({ color: 0xade396, transparent: true, opacity: 0.48, depthWrite: false }));
        ghost.userData.type = type;
        scene.add(ghost);
    }
    const last = ghost.userData;
    if (last.x !== x || last.y !== y || last.version !== tilemap.version) {
        last.x = x; last.y = y; last.version = tilemap.version;
        last.valid = canPlaceBuilding(type, x, y);
    }
    ghost.visible = true;
    ghost.material.color.setHex(last.valid ? 0xade396 : 0xf27666);
    ghost.position.set(x, RiverValley.elevation(x, y) + 2, y);
    if (type === 'bridge') {
        const bridge = computeBridgeBlockAt(x, y);
        ghost.scale.set(bridge.width || 32, 13, bridge.height || 32);
        ghost.position.set(bridge.x + bridge.width / 2, 8, bridge.y + bridge.height / 2);
    }
}

function drawWallGhost() {
    const preview = gameState.wallPreview;
    if (!preview) return;
    if (!wallGhost) {
        const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false });
        wallGhost = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, WALL_LIMIT);
        wallGhost.frustumCulled = false;
        wallGhost.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(wallGhost);
    }
    const sections = preview.sections.length ? preview.sections :
        [{ footprint: wallBox(preview.end.x, preview.end.y, WALL_DEPTH, WALL_DEPTH, 1, 0) }];
    sections.forEach(({ footprint: part }, index) => {
        transform.position.set(part.cx, RiverValley.elevation(part.cx, part.cy) + 10, part.cy);
        transform.rotation.set(0, -Math.atan2(part.uy, part.ux), 0);
        transform.scale.set(part.length, 20, part.depth);
        transform.updateMatrix();
        wallGhost.setMatrixAt(index, transform.matrix);
    });
    wallGhost.count = sections.length;
    wallGhost.instanceMatrix.needsUpdate = true;
    wallGhost.material.color.setHex(preview.reason ? 0xf27666 : 0xade396);
    wallGhost.visible = true;
}

function project(x, y, height = RiverValley.elevation(x, y)) {
    projected.set(x, height, y).project(camera);
    return { x: (projected.x + 1) * GAME_CONFIG.canvas.width / 2,
        y: (1 - projected.y) * GAME_CONFIG.canvas.height / 2 };
}

function drawOverlay(ctx) {
    const zoom = gameState.zoomLevel || 1;
    for (const { entity, x, z, height, modelHeight, building, research } of surfaces) {
        if (entity.isSelected && !building) {
            const marker = project(x, z, height + 2);
            ctx.beginPath();
            ctx.ellipse(marker.x, marker.y, Math.max(5, 21 * zoom), Math.max(3, 21 * zoom * Math.sin(pitch)), 0, 0, Math.PI * 2);
            ctx.strokeStyle = '#d7eaa1';
            ctx.lineWidth = 1.8;
            ctx.stroke();
        }
        if (building && entity.isSelected && entity.rallyPoint) {
            const from = project(x, z);
            const to = project(entity.rallyPoint.x, entity.rallyPoint.y);
            ctx.save();
            ctx.strokeStyle = '#d7eaa1';
            ctx.setLineDash([5, 6]);
            ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
            ctx.restore();
            ctx.fillStyle = '#d7eaa1';
            ctx.fillRect(to.x - 2, to.y - 7, 5, 9);
        }
        const h = (modelHeight || 60) + 10;
        const marker = project(x, z, height + h);
        const width = entity.wallFootprint ? THREE.MathUtils.clamp(WALL_SPACING * zoom * Math.sin(pitch) - 6, 14, 50)
            : building ? 52 : 30;
        const max = entity.maxHealth || (building ? getBuildingConfig(entity.type).maxHealth : getEffectiveUnitConfig(entity).maxHealth);
        const value = entity.underConstruction && !entity.wallFootprint
            ? getConstructionProgressPct(entity) / 100 : Math.max(0, Math.min(1, entity.health / max));
        ctx.fillStyle = '#242822';
        ctx.fillRect(marker.x - width / 2, marker.y, width, 5);
        ctx.fillStyle = value > 0.58 ? '#a9cf7a' : value > 0.28 ? '#dcb26e' : '#dc7058';
        ctx.fillRect(marker.x - width / 2 + 1, marker.y + 1, (width - 2) * value, 3);
        if (entity.wallFootprint && entity.isSelected) {
            ctx.strokeStyle = '#f2e6ae';
            ctx.lineWidth = 1;
            ctx.strokeRect(marker.x - width / 2, marker.y, width, 5);
        }
        if (research) {
            ctx.fillStyle = '#242822';
            ctx.fillRect(marker.x - width / 2, marker.y - 7, width, 5);
            ctx.fillStyle = '#8ed3dc';
            ctx.fillRect(marker.x - width / 2 + 1, marker.y - 6, (width - 2) * getResearchProgressPct(research) / 100, 3);
        }
    }
    if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.forEachActive(p => {
        if (!onScreen(p.x, p.y) || !FogOfWar.isVisible(p.x, p.y)) return;
        const t = p.totalDist ? Math.min(1, p.traveled / p.totalDist) : 0;
        const groundY = p.config.arc ? p.startY + (p.targetY - p.startY) * t : p.y;
        const height = RiverValley.elevation(p.x, groundY) + (p.height ?? (22 + ((p.firingHeight || 22) - 22) * (1 - t))) +
            (p.config.arc ? 180 * t * (1 - t) : 0);
        const head = project(p.x, groundY, height);
        const tail = project(p.x - p.vx * 0.022, groundY - p.vy * 0.022, height);
        ctx.strokeStyle = p.config.tipColor;
        ctx.lineWidth = p.config.arc ? 3 : 1.6;
        ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); ctx.stroke();
    });
    if (typeof ParticleSystem !== 'undefined') ParticleSystem.draw(ctx, null, (x, y) =>
        onScreen(x, y) && FogOfWar.isVisible(x, y) ? project(x, y, RiverValley.elevation(x, y) + 22) : null);
    if (hoveredUnit) {
        const { unit, x, z, height } = hoveredUnit;
        const marker = project(x, z, height);
        const role = unit.type === 'villager' ? 'Worker' : displayName(unit.type);
        const text = `${getFactionName(unit)} · ${role}`;
        ctx.save();
        ctx.font = '12px system-ui';
        const width = Math.ceil(ctx.measureText(text).width) + 18;
        ctx.fillStyle = '#28312b';
        ctx.fillRect(marker.x - width / 2, marker.y - 20, width, 20);
        ctx.fillStyle = '#efe3bf';
        ctx.textAlign = 'center';
        ctx.fillText(text, marker.x, marker.y - 6);
        ctx.restore();
    }
}

function render(inputCanvas, ctx, now) {
    if (!activate(inputCanvas)) return false;
    const { width, height } = GAME_CONFIG.canvas;
    const size = `${width},${height}`;
    if (size !== overlaySize) {
        overlaySize = size;
        renderer.setSize(width, height, false);
    }
    updateCamera();
    updateTerrain();
    updateVision();
    drawEntities(now);
    drawGhost();
    renderer.render(scene, camera);
    drawOverlay(ctx);
    return true;
}

function setRay(x, y) {
    updateCamera();
    pickPoint.set(x / GAME_CONFIG.canvas.width * 2 - 1, 1 - y / GAME_CONFIG.canvas.height * 2);
    raycaster.setFromCamera(pickPoint, camera);
    return raycaster.ray;
}

function screenToWorld(x, y) {
    const ray = setRay(x, y);
    const hit = ray.intersectPlane(ground, new THREE.Vector3());
    if (!hit) return null;
    let best = hit;
    for (const surface of elevations) {
        const candidate = ray.intersectPlane(surface.plane, probe);
        if (candidate && candidate.x >= surface.left && candidate.x <= surface.right && candidate.z >= surface.top &&
            candidate.z <= surface.bottom && ray.origin.distanceToSquared(candidate) < ray.origin.distanceToSquared(best)) {
            best = candidate.clone();
        }
    }
    return { x: best.x, y: best.z };
}

function entityAt(x, y) {
    setRay(x, y);
    const candidates = [...batches.values()].filter(batch => batch.visible && batch.userData.entities.some(Boolean));
    for (const batch of candidates) batch.computeBoundingSphere();
    const hits = raycaster.intersectObjects(candidates, false);
    return hits.map(hit => hit.object.userData.entities[hit.instanceId]).find(Boolean) || null;
}

function rotate(horizontal, vertical = 0) {
    yaw = (yaw + horizontal) % (2 * Math.PI);
    pitch = Math.max(minPitch, Math.min(maxPitch, pitch + vertical));
}

function zoomAt(screenX, screenY, zoom) {
    const previous = gameState.zoomLevel;
    if (zoom === previous) return;
    const halfWidth = GAME_CONFIG.canvas.width / 2;
    const halfHeight = GAME_CONFIG.canvas.height / 2;
    const delta = 1 / previous - 1 / zoom;
    // At a fixed orthographic angle this offset holds at every terrain height.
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

function panVector(x, y) {
    return { x: x * Math.cos(yaw) + y * Math.sin(yaw), y: -x * Math.sin(yaw) + y * Math.cos(yaw) };
}

function screenPanVector(x, y) {
    const zoom = gameState.zoomLevel;
    return panVector(x / zoom, y / (zoom * Math.sin(pitch)));
}

function groundViewCorners() {
    updateCamera();
    return [[camera.left, -groundHalfDepth], [camera.right, -groundHalfDepth],
        [camera.right, groundHalfDepth], [camera.left, groundHalfDepth]].map(([x, y]) => {
        const offset = panVector(x, y);
        return { x: focusX + offset.x, y: focusY + offset.y };
    });
}

window.Battlefield3D = { render, project: (x, y, height) => { updateCamera(); return project(x, y, height); },
    screenToWorld, entityAt, rotate, zoomAt, resetView, screenPanVector, groundViewCorners,
    active: () => !!renderer, setHoverPoint: point => { hoverPoint = point; } };
