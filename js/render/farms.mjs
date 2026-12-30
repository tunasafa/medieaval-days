import * as THREE from '../../vendor/three/three.module.min.js';
import { build, peoples } from './architecture.mjs';
import { farmCrop } from './nature.mjs';

// How a field looks (its rules are in js/farms.js). It is laid out in tiles, each tilted to the
// ground under it, so a field runs over a slope instead of cutting a step into it.

export const TILE_W = 40, TILE_D = 30;
const SOIL = { desert: 0x9a7248, canyon: 0x8a4e34, volcanic: 0x3e3632, mediterranean: 0x8a6444, ruins: 0x74583e };
const soilOf = climate => SOIL[climate] || 0x80634a;

// Ploughed earth: two ridges to a tile. Fallow earth lies flat until it is sown.
export const soilModel = (climate, ploughed, tool = 0) => build(`farm:soil:${climate}:${ploughed}:${tool}`, f => {
    f.use(soilOf(climate), 'dirt', { jitter: 0 }).box(0, -20, 0, TILE_W + 0.6, ploughed ? 20 : 21.5, TILE_D + 0.6);
    if (!ploughed) return;
    // Dug by hand it lies in small heaps, a light plough leaves low ridges, and a deep one throws up steep, dark ones.
    if (!tool) for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) f.use(soilOf(climate), 'dirt', { jitter: 0.12 }).ball(-15 + i * 10 + j * 3, 0.4, -7.5 + j * 15, 6.2, { sy: 0.62 + (i * 7 + j * 3) % 4 * 0.08, sz: 0.95, seg: 7, rings: 4, half: true, lump: 0.12 });
    else if (tool === 1) for (const z of [-7.5, 7.5]) f.use(soilOf(climate), 'dirt', { jitter: 0 }).box(0, -1, z, TILE_W + 0.6, 5.4, 12.5, { taper: 1, taperZ: 0.42 });
    else for (const z of [-10, 0, 10]) f.use(new THREE.Color(soilOf(climate)).multiplyScalar(0.78).getHex(), 'dirt', { jitter: 0 }).box(0, -1, z, TILE_W + 0.6, 7.6, 9.6, { taper: 1, taperZ: 0.3, dz: 1.4 });
});

// The corner of a fence, and a figure to keep the birds off, in the owner's colours
export const cornerModel = people => build(`farm:corner:${people}`, f => {
    const { timber = 0x6e5236 } = peoples[people].palette;
    f.use(timber, 'logs', { jitter: 0.12 }).cyl(0, -14, 0, 3.2, 42, { seg: 7 });
    for (const [x, z] of [[34, 0], [0, 34]]) {
        f.cyl(x, -16, z, 2.4, 36, { seg: 6 });
        for (const y of [8, 18]) f.beam([0, y, 0], [x * 1.16, y - 1.5, z * 1.16], 1.7, 1.3, 5);
    }
    f.use(0xffffff, 'cloth', { team: 1 }).box(5.5, 17, 5.5, 9, 9, 0.8, { bottom: true });
});
export const scarecrowModel = people => build(`farm:scarecrow:${people}`, f => {
    const { timber = 0x6e5236 } = peoples[people].palette;
    f.use(timber, 'logs').cyl(0, -14, 0, 1.9, 62, { seg: 6 }).beam([-19, 37, 0], [19, 38, 0], 1.6, 1.3, 5);
    // A ragged smock stuffed with straw, with a scarf in the owner's colour
    f.use(0x8c7a5e, 'cloth').cyl(0, 17, 0, 6.6, 21, { r2: 4.4, seg: 9 }).beam([-15, 36, 0], [0, 37.5, 0], 2.6, 3.4, 7).beam([15, 37, 0], [0, 37.5, 0], 2.6, 3.4, 7);
    f.use(0xb59a62, 'thatch').cone(0, 11, 0, 5.4, 9, { seg: 8 }).cyl(-18, 34.6, 0, 1.4, 3, { r2: 2.6, seg: 6 }).cyl(18, 35.6, 0, 1.4, 3, { r2: 2.6, seg: 6 });
    f.use(0xffffff, 'cloth', { team: 1 }).cyl(0, 38, 0, 4.9, 3.4, { r2: 3.8, seg: 9 }).box(2.4, 27, 4.6, 3.6, 12, 1.2, { bottom: true });
    f.use(0xc2a878, 'cloth').ball(0, 45, 0, 4.8, { seg: 9 });
    f.use(0xb59a62, 'thatch').cyl(0, 47, 0, 8.6, 1.6, { r2: 7.8, seg: 11 }).cone(0, 48, 0, 5, 7.5, { seg: 9 });
});

// For the build button: a small field in relief, all in the building material
export const farmPortrait = (people, climate = 'temperate') => build(`farm:portrait:${people}`, f => {
    f.use(soilOf(climate), 'dirt').box(0, -6, 0, 150, 7, 110);
    for (let row = 0; row < 7; row++) {
        const z = (row - 3) * 15;
        f.use(soilOf(climate), 'dirt').box(0, 0, z, 146, 5, 11, { taper: 1, taperZ: 0.5 });
        for (let i = 0; i < 17; i++) { const x = (i - 8) * 8.4 + (row % 2) * 3; f.use(row < 4 ? [0xd8b050, 0xc89c3c][i % 2] : [0x7f9a44, 0x6d8a3a][i % 2], 'plain', { jitter: 0.1 }).cyl(x, 3, z, 1.5, 13, { r2: 2.4, seg: 5 }).cone(x, 16, z, 3.1, 9, { seg: 5 }); }
    }
    f.at(0, 4, 0, () => { f.use(0x6e5236, 'logs').cyl(0, 0, 0, 2.4, 60, { seg: 6 }).beam([-21, 42, 0], [21, 43, 0], 2, 1.7, 5); f.use(0xffffff, 'cloth', { team: 0.85 }).box(0, 22, 0, 16, 23, 8, { taper: 0.8 }); f.use(0xd8bd84, 'thatch').ball(0, 52, 0, 7, { seg: 9 }).cone(0, 56, 0, 13, 11, { seg: 10 }); });
});

export const CROP_OF = { kingdom: 'wheat', emirate: 'melon', 'iron-host': 'rice', 'night-court': 'mushroom', 'warlike-clan': 'cabbage' };
export const cropModel = farmCrop;

// Tiles never change place, so the lie of each is worked out once.
const layouts = new Map();
export function layoutOf(farm) {
    // Building beside a field may level some of its ground.
    const known = layouts.get(farm.id), ground = Terrain.data, reshaped = Terrain.changes.length;
    if (known && known.x === farm.x && known.y === farm.y && known.ground === ground && known.reshaped === reshaped) return known;
    const across = Math.round(farm.width / TILE_W), deep = Math.round(farm.height / TILE_D), tiles = [], h = (x, y) => Terrain.elevation(x, y);
    for (let j = 0; j < deep; j++) for (let i = 0; i < across; i++) {
        const x = farm.x + (i + 0.5) * TILE_W, z = farm.y + (j + 0.5) * TILE_D, a = TILE_W / 2, b = TILE_D / 2;
        const nw = h(x - a, z - b), ne = h(x + a, z - b), sw = h(x - a, z + b), se = h(x + a, z + b), dx = (ne + se - nw - sw) / 2 / TILE_W, dz = (sw + se - nw - ne) / 2 / TILE_D;
        const y = Math.max((nw + ne + sw + se) / 4, h(x, z)) + 1.6, chance = (Math.sin(i * 127.1 + j * 311.7 + farm.id % 997) * 43758.5453 % 1 + 1) % 1;
        // The furrows run along x; the field is sown and reaped row by row, there and back.
        tiles.push({ x, z, y, chance, turn: chance > 0.5, furrow: Farms.furrowTo(farm, x, z), order: (j * across + (j % 2 ? across - 1 - i : i) + 0.5) / (across * deep),
            matrix: new THREE.Matrix4().set(1, 0, 0, x, dx, 1, dz, y, 0, 0, 1, z, 0, 0, 0, 1) });
    }
    const layout = { x: farm.x, y: farm.y, ground, reshaped, tiles };
    if (layouts.size > 300) layouts.clear();
    layouts.set(farm.id, layout);
    return layout;
}

// What stands on a tile: which stage of the crop, and how tall. Null is bare earth.
export function cropOnTile(crop, tile) {
    if (!crop || crop.phase === 'sow') return null;
    if (crop.phase === 'ripe') return tile.order < 1 - crop.food / Farms.harvestOf(crop) ? null : { stage: 2, size: 0.94 + tile.chance * 0.12 };
    const grown = crop.growth * 1.06 - tile.chance * 0.06;
    if (grown < 0.04) return null;
    if (grown < 0.3) return { stage: 0, size: 0.55 + grown * 1.5 };
    return grown < 0.88 ? { stage: 1, size: 0.42 + (grown - 0.3) * 0.96 } : { stage: 2, size: 0.92 + tile.chance * 0.1 };
}
