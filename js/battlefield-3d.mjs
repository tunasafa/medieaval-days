import * as THREE from '../vendor/three/three.module.min.js';
import { architectureMaterial, bridgeModel, buildingModel, gateModel, wallModel, WALL_HEIGHT, GATE_CLEARANCE } from './battlefield-models.mjs';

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
let contactShadows;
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
    const customize = material.onBeforeCompile;
    material.customProgramCacheKey = () => 'vision:' + customize.toString();
    material.onBeforeCompile = shader => {
        customize.call(material,shader);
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

let modelMaterial;
const windTime = { value:0 };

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
    scene.add(new THREE.HemisphereLight(0xfff3e0, 0xadc4d4, 2.1));
    const sun = new THREE.DirectionalLight(0xffefd5, 1.9);
    sun.position.set(-600, 1250, 550);
    scene.add(sun);
    modelMaterial = lighting(architectureMaterial(atlas('architecture'),windTime));
    tiles = RiverValley.patternSet(terrainImage);
    groundPlane = new THREE.PlaneGeometry(RiverValley.chunkSize, RiverValley.chunkSize).rotateX(-Math.PI / 2);
    worldSize.set(GAME_CONFIG.world.width, GAME_CONFIG.world.height);
    const width = Math.ceil(worldSize.x / 64);
    const height = Math.ceil(worldSize.y / 64);
    visibilityPixels = new Uint8Array(width * height);
    visionTexture.value = new THREE.DataTexture(visibilityPixels, width, height, THREE.RedFormat);
    visionTexture.value.minFilter = visionTexture.value.magFilter = THREE.LinearFilter;
    visionTexture.value.needsUpdate = true;
    // One blended ground pass. Rounded shadows for actors, squared shoulders
    // under walls and roofs. No light-camera render or depth texture.
    const footprint = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    footprint.setAttribute('square',new THREE.InstancedBufferAttribute(new Float32Array(8192),1)
        .setUsage(THREE.DynamicDrawUsage));
    const shade = new THREE.MeshBasicMaterial({ color:0x191225, transparent:true, depthWrite:false });
    shade.onBeforeCompile = shader => {
        shader.vertexShader = 'attribute float square; varying vec3 footprint;\n'+shader.vertexShader
            .replace('#include <begin_vertex>','#include <begin_vertex>\n footprint = vec3(position.xz * 2.0, square);');
        shader.fragmentShader = 'varying vec3 footprint;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
                vec2 d = abs(footprint.xy);
                float radius = mix(length(d),max(d.x,d.y),footprint.z);
                diffuseColor.a = (1.0-smoothstep(0.39+0.29*footprint.z,1.0,radius))*0.48;
                #include <opaque_fragment>
            `);
    };
    contactShadows = new THREE.InstancedMesh(footprint,shade,8192);
    contactShadows.count = 0;
    contactShadows.frustumCulled = false;
    contactShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(contactShadows);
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
    texture.magFilter = THREE.LinearFilter;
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
    texture.magFilter = THREE.LinearFilter;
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

function onScreen(x, z, margin = 0) {
    const dx = x-focusX, dz = z-focusY;
    if (Math.abs(dx) > terrainHalfWidth+margin || Math.abs(dz) > terrainHalfHeight+margin) return false;
    const m = camera.matrixWorld.elements;
    return Math.abs(dx*m[0]+dz*m[2]) <= camera.right+margin+95 &&
        Math.abs(dx*m[8]+dz*m[10]) <= groundHalfDepth+margin+270;
}

function atlas(name) {
    const map = new THREE.Texture(KingdomArt.image('field/'+name));
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    return map;
}

function batchFor(key, geometry, material, capacity) {
    let batch = batches.get(key);
    if (!batch) {
        batch = new THREE.InstancedMesh(geometry(), material, capacity);
        batch.geometry.computeBoundingBox();
        batch.count = 0;
        batch.frustumCulled = false;
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        batch.userData.entities = [];
        batches.set(key,batch);
        scene.add(batch);
    }
    return batch;
}

function place(batch, entity) {
    transform.updateMatrix();
    batch.userData.entities[batch.count] = entity;
    batch.setMatrixAt(batch.count++,transform.matrix);
}

function submit(key, geometry, entity, x, y, z, direction=0, scale=[1,1,1]) {
    const batch = batchFor(key,geometry,modelMaterial,768);
    if (batch.count >= batch.instanceMatrix.count) return;
    transform.position.set(x,y,z);
    transform.rotation.set(0,direction,0);
    transform.scale.set(...scale);
    place(batch,entity);
    return batch.geometry.boundingBox.max.y*scale[1];
}

function cards(name) {
    const key = 'cards:'+name;
    if (batches.has(key)) return batches.get(key);
    const capacity = name==='grove' ? 4096 : 768;
    const map = atlas(name);
    const material = new THREE.MeshBasicMaterial({ map, alphaTest: .39 });
    material.onBeforeCompile = shader => {
        shader.vertexShader = 'attribute vec4 rect;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
            #include <uv_vertex>
            vMapUv = rect.xy + uv * rect.zw;
        `);
    };
    const batch = batchFor(key,()=>{
        const plane = new THREE.PlaneGeometry(1,1);
        const rect = new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
        plane.setAttribute('rect',rect.setUsage(THREE.DynamicDrawUsage));
        return plane;
    },lighting(material),capacity);
    batch.userData.rect = batch.geometry.attributes.rect;
    return batch;
}

// Anchor the feet at the projected ground point at any pitch. Offset along
// the view ray so the transparent margin cannot cut the feet off at ground level.
const restingTree = new THREE.Quaternion();
const landing = new THREE.Euler();
const lateral = new THREE.Vector3();
const vertical = new THREE.Vector3();
const viewRay = new THREE.Vector3();

function card(name,entity,rect,x,y,z,width,height,anchor,angle=0,tree=null) {
    const batch = cards(name);
    if (batch.count>=batch.instanceMatrix.count) return;
    const { width:w, height:h } = batch.material.map.image;
    const [left,top,rw,rh] = rect;
    batch.userData.rect.setXYZW(batch.count,(left+.6)/w,1-(top+rh-.6)/h,(rw-1.2)/w,(rh-1.2)/h);
    transform.position.set(x,y+.8,z);
    transform.quaternion.copy(camera.quaternion);
    if (tree?.fall != null) {
        // Rotate the rigid canopy about its root until it rests on the terrain.
        // The fall direction stays in world space if the camera turns mid-fall.
        const heading = tree.heading ?? tree.sign*Math.PI/2;
        restingTree.setFromEuler(landing.set(-Math.PI/2,heading+Math.PI,0,'YXZ'));
        transform.quaternion.slerp(restingTree,Math.min(1,Math.abs(angle)/(Math.PI*.49)));
    } else if (angle) transform.rotateZ(angle);
    transform.translateY((anchor-.5)*height);
    lateral.set(1,0,0).applyQuaternion(transform.quaternion);
    vertical.set(0,1,0).applyQuaternion(transform.quaternion);
    const margin = Math.abs(lateral.y)*width*.5+height*Math.max((1-anchor)*vertical.y,-anchor*vertical.y);
    transform.position.addScaledVector(viewRay,margin/viewRay.y);
    transform.scale.set(width,height,1);
    place(batch,entity);
}

function upload(attribute,count) {
    if (!count) return;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate = true;
}

function shadow(x,y,z,w,d,angle=0,square=0) {
    if (contactShadows.count>=contactShadows.instanceMatrix.count) return;
    transform.position.set(x,y+.55,z);
    transform.rotation.set(0,angle,0);
    transform.scale.set(w,1,d);
    transform.updateMatrix();
    contactShadows.geometry.attributes.square.setX(contactShadows.count,square);
    contactShadows.setMatrixAt(contactShadows.count++,transform.matrix);
}

function styleFor(entity) {
    return KingdomArt.styleFor(entity.player);
}

function getBuildingMesh(building, style, teamColor, distant=false) {
    const groundPlan = getBuildingGroundParts(building) || [{ ...building, name:'hall' }];
    return buildingModel(building, groundPlan, style, teamColor, distant);
}

function drawScenery(now) {
    for (const object of gameState.worldObjects) {
        const x = object.x+object.width/2, z = object.y+object.height/2;
        if (!onScreen(x,z,object.height) || !FogOfWar.isExplored(x,z)) continue;
        if (object.type === 'bridge') {
            const vertical = object.orientation === 'vertical';
            const length = vertical ? object.height : object.width;
            const width = vertical ? object.width : object.height;
            submit(`bridge:${length}:${width}`,()=>bridgeModel(length,width),null,x,0,z,vertical?Math.PI/2:0);
            continue;
        }
        const rect = KingdomArt.scenery[object.spriteName];
        if (!rect || (object.type!=='decoration' && object.type!=='resource')) continue;
        const tree = KingdomArt.treePose(object,now);
        if (object.type==='resource' && !(object.amount>0) && !tree) continue;
        const tall = /^(wood|tree|food3)/.test(object.spriteName);
        const height = object.height*(tall ? (object.type==='decoration' ? .74 : 1) : .64);
        const width = height*rect[2]/rect[3];
        const groundY = RiverValley.elevation(x,z);
        const fall = tree?.angle || 0;
        card('grove',object.amount>0?object:null,rect,x,groundY,z,width,height,tall ? .94 : .8,fall,tree);
        const along = Math.sin(Math.abs(fall))*height*.4;
        const heading = tree?.heading ?? (tree?.sign || 1)*Math.PI/2;
        shadow(x+width*.17+along*Math.sin(heading),groundY,z-width*.12+along*Math.cos(heading),
            width*1.2,width*.94);
    }
}

const gates = new WeakMap();
const effects = [];

function drawEntities(now) {
    surfaces.length = 0;
    effects.length = 0;
    viewRay.setFromMatrixColumn(camera.matrixWorld,2);
    windTime.value = now*.001;
    hoveredUnit = null;
    let hoverDistance = 22**2;
    contactShadows.count = 0;
    for (const batch of batches.values()) {
        batch.count = 0;
        batch.userData.entities.length = 0;
    }
    drawScenery(now);
    // Orthographic zoom applies to the whole battlefield. Switching all
    // instances together keeps each building type in a single visible batch.
    const distant = gameState.zoomLevel < .64;
    for (const building of getAllBuildings()) {
        if (building.health <= 0 || !canPlayerSeeEntity(building, false)) continue;
        const x = building.x+building.width/2;
        const z = building.y+building.height/2;
        if (!onScreen(x,z,Math.max(building.width,building.height))) continue;
        const style = styleFor(building);
        const team = gameState.civilizations?.[building.player] && getFactionColor(building);
        const progress = building.underConstruction ? .19+getConstructionProgressPct(building)/125 : 1;
        const wall = building.wallFootprint;
        const opening = wall ? getWallOpening(building) : 0;
        const key = wall
            ? `wall:${style}:${team||''}:${building.type}:${wall.length}:${wall.depth}:${opening}:${distant}`
            : `building:${style}:${team||''}:${building.type}:${building.width}:${building.height}:${distant}`;
        const height = RiverValley.elevation(x,z);
        const geometry = () => wall ? wallModel(wall.length,wall.depth,opening,style,team,distant)
            : getBuildingMesh(building,style,team,distant);
        const direction = wall ? -Math.atan2(wall.uy,wall.ux) : 0;
        const modelHeight = submit(key,geometry,building,x,height,z,direction,[1,progress,1]);
        if (opening) {
            const open = !building.gateLocked && getNearbyUnits({x,y:z},80).some(unit=>
                isUnitOnBattlefield(unit) && unitMayUseGate(unit,building) && (unit.x-x)**2+(unit.y-z)**2<=80**2);
            const gate = gates.get(building) || { lift:0, now };
            const delta = Math.max(0,now-gate.now)/420;
            gate.lift = THREE.MathUtils.clamp(gate.lift+(open?delta:-delta),0,1);
            gate.now = now;
            gates.set(building,gate);
            if (gate.lift<1) submit('door:'+style+':'+opening,()=>gateModel(style,opening),building,
                x,height+gate.lift*GATE_CLEARANCE*progress,z,direction,[1,(1-gate.lift)*progress,1]);
        }
        if (wall) shadow(x+17*progress,height,z-12*progress,wall.length*1.29,wall.depth*2.15,direction,1);
        else for (const part of getBuildingGroundParts(building) || [building]) {
            const drift = Math.min(part.width,part.height)*.25*progress;
            if (part.name==='targets') {
                for(let i=-1;i<=1;i++) shadow(part.x+part.width*(.5+.36*i)+6,height,part.y,47,24,0);
                continue;
            }
            shadow(part.x+part.width/2+drift,height,part.y+part.height/2-drift*.6,
                part.width*1.32+drift,part.height*1.3+drift*.5,0,part.name==='tower' && style!=='host' ? .22:1);
        }
        const research = getActiveResearchForBuilding(building);
        if (building.isSelected || (wall && isWallRunSelected(building)) ||
            building.underConstruction || building.health<building.maxHealth || research) {
            surfaces.push({ entity:building, x,z,height,modelHeight,building:true,research });
        }
        if ((research || building.trainingQueue?.length || building.underConstruction) && FogOfWar.isVisible(x,z)) {
            effects.push({x,z,y:height+modelHeight*.8,kind:'work',phase:(now%1300)/1300});
        }
    }
    for (const unit of getAllUnits()) {
        if (!isUnitOnBattlefield(unit) || !canPlayerSeeEntity(unit)) continue;
        const x = unit.__renderX ?? unit.x;
        const z = unit.__renderY ?? unit.y;
        if (!onScreen(x,z)) continue;
        const style = styleFor(unit);
        const actor = KingdomArt.pose(unit,now,yaw);
        const vessel = GAME_CONFIG.units[unit.type]?.vessel;
        const height = vessel ? 1.4+Math.sin(now/580+x/100)*1.25 : RiverValley.elevation(x,z);
        const size = actor.size;
        const modelHeight = size*actor.anchor/Math.cos(pitch);
        card(style,unit,actor.rect,x,height+actor.recoil*4,z,size,size,actor.anchor,actor.recoil*.19);
        shadow(x+size*.12,Math.max(0,height),z-size*.07,size*(vessel ? .72 : .84),size*(vessel ? 1.04 : .56),
            vessel ? actor.angle : .55);
        if (vessel && (actor.moving || unit.state==='fishing')) {
            effects.push({x,z,y:1,kind:'wake',phase:(now%1050)/1050});
        }
        if (gameState.civilizations) effects.push({x,z,y:height,kind:'team',color:getFactionColor(unit)});
        if (hoverPoint && !gameState.placingBuilding && !gameState.isSelecting) {
            const body = project(x,z,height+modelHeight*.53);
            const distance = (body.x-hoverPoint.x)**2+(body.y-hoverPoint.y)**2;
            if (distance<hoverDistance) {
                hoverDistance = distance;
                hoveredUnit = {unit,x,z,height:height+modelHeight+10};
            }
        }
        if (unit.isSelected || unit.health<getEffectiveUnitConfig(unit).maxHealth) {
            surfaces.push({entity:unit,x,z,height,modelHeight,building:false});
        }
    }
    for (const batch of batches.values()) {
        batch.visible = batch.count>0;
        upload(batch.instanceMatrix,batch.count);
        if (batch.userData.rect) upload(batch.userData.rect,batch.count);
    }
    upload(contactShadows.instanceMatrix,contactShadows.count);
    upload(contactShadows.geometry.attributes.square,contactShadows.count);
}

function bridgeGeometry() {
    const base = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const colors = [];
    const color = new THREE.Color(0x9d764d);
    for (let i = 0; i < base.attributes.position.count; i++) colors.push(color.r, color.g, color.b);
    base.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return base;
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
    const style = styleFor({player:getLocalPlayerId()});
    if (ghost?.userData.type !== type || ghost?.userData.style !== style) {
        if (ghost) {
            scene.remove(ghost);
            ghost.geometry.dispose();
            ghost.material.dispose();
        }
        const model = { type, x: 0, y: 0, width: config.width, height: config.height };
        ghost = new THREE.Mesh(type === 'bridge' ? bridgeGeometry() : getBuildingMesh(model,style),
            new THREE.MeshBasicMaterial({ color: 0xade396, transparent: true, opacity: 0.48, depthWrite: false }));
        ghost.userData.type = type;
        ghost.userData.style = style;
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
        transform.position.set(part.cx, RiverValley.elevation(part.cx, part.cy) + WALL_HEIGHT/2, part.cy);
        transform.rotation.set(0, -Math.atan2(part.uy, part.ux), 0);
        transform.scale.set(part.length, WALL_HEIGHT, part.depth);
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
    ctx.save();
    for (const {x,z,y,kind,phase,color} of effects) {
        const p = project(x,z,y);
        const size = kind==='team' ? 13 : kind==='wake' ? 14+phase*31 : 6+phase*17;
        ctx.globalAlpha = kind==='team' ? .92 : (1-phase)*.82;
        ctx.strokeStyle = color || (kind==='wake' ? '#fffdeb' : '#ffce67');
        ctx.lineWidth = kind==='team' ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.ellipse(p.x,p.y,size*zoom,size*zoom*.56,0,kind==='team'?0:phase*6,kind==='team'?Math.PI:phase*6+5.25);
        ctx.stroke();
    }
    ctx.restore();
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
        const height = RiverValley.elevation(p.x, p.y) + p.height;
        const head = project(p.x, p.y, height);
        const tail = project(p.x - p.vx * 0.022, p.y - p.vy * 0.022, height);
        ctx.strokeStyle = p.config.tipColor;
        ctx.lineWidth = p.config.arcHeight ? 3 : 1.6;
        ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); ctx.stroke();
        if (p.type === 'naval_bomb') {
            ctx.fillStyle = p.config.color;
            ctx.beginPath(); ctx.arc(head.x, head.y, 3, 0, Math.PI * 2); ctx.fill();
        }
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

const pickPixel = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
pickPixel.canvas.width = pickPixel.canvas.height = 1;

function entityAt(x, y) {
    setRay(x, y);
    const candidates = [...batches.values()].filter(batch => batch.visible && batch.userData.entities.some(Boolean));
    for (const batch of candidates) batch.computeBoundingSphere();
    const hits = raycaster.intersectObjects(candidates, false);
    for (const {object,instanceId,uv} of hits) {
        const entity = object.userData.entities[instanceId];
        if (!entity) continue;
        const rect = object.userData.rect;
        if (rect) {
            const map = object.material.map.image;
            const px = (rect.getX(instanceId)+uv.x*rect.getZ(instanceId))*map.width;
            const py = (1-rect.getY(instanceId)-uv.y*rect.getW(instanceId))*map.height;
            pickPixel.clearRect(0,0,1,1);
            pickPixel.drawImage(map,Math.floor(px),Math.floor(py),1,1,0,0,1,1);
            if (pickPixel.getImageData(0,0,1,1).data[3]<90) continue;
        }
        return entity;
    }
    return null;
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

function groundViewRadius() {
    updateCamera();
    return Math.max(camera.right, groundHalfDepth);
}

window.Battlefield3D = { render, project: (x, y, height) => { updateCamera(); return project(x, y, height); },
    screenToWorld, entityAt, rotate, zoomAt, resetView, screenPanVector, groundViewRadius,
    stats: () => renderer && ({ ...renderer.info.render, shadows:contactShadows.count,
        batches:Object.fromEntries([...batches].filter(([,b])=>b.visible).map(([key,b])=>[key,b.count])) }),
    active: () => !!renderer, setHoverPoint: point => { hoverPoint = point; } };
