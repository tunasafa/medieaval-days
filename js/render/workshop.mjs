import * as THREE from '../../vendor/three/three.module.min.js';

// Where figures get their shape. figures.mjs describes every figure as a rig, its
// clips and a body. The bodies are sculpted once by scripts/bake-figures.mjs, which
// puts real tools in here; the game reads the finished meshes from assets/figures
// and only needs the rigs, so its tools accept every stroke and draw nothing.

const blank = () => { const form = new Proxy({ state: {} }, { get: (own, name) => name in own ? own[name] : name === 'at' || name === 'faces' || name === 'ringOf' ? () => form : () => form }); return form; };

export const workshop = { form: blank, person() {}, weapon() {}, shield() {}, beast() {}, ship() {}, engine() {}, yard() {}, wild() {}, ready: false };

const files = new Map();

// Read the sculptures of one people.
export function sculptures(people) {
    if (!files.has(people)) files.set(people, open(people).catch(error => { files.delete(people); throw error; }));
    return files.get(people);
}

async function open(people) {
    const response = await fetch(new URL(`../../assets/figures/${people}.bin`, import.meta.url));
    if (!response.ok) throw new Error(`Could not load the ${people} figures (${response.status})`);
    const bytes = new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const size = new DataView(bytes.buffer).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size)));
    return new Map(Object.entries(list).map(([type, entry]) => [type, unpack(bytes, 4 + size + entry.at, entry)]));
}

// Undo the baker's byte planes and differences.
export function unpackArrays(bytes, at, { count, near, far }) {
    const read = (Type, step, n) => {
        const total = n * step, size = Type.BYTES_PER_ELEMENT, raw = new Uint8Array(total * size);
        for (let b = 0; b < size; b++) for (let i = 0, from = at + b * total; i < total; i++) raw[i * size + b] = bytes[from + i];
        at += total * size;
        const words = new Type(raw.buffer), out = new Type(total);
        for (let c = 0; c < step; c++) for (let i = 0, last = 0, from = c * n; i < n; i++) out[i * step + c] = last = last + words[from + i] << (32 - size * 8) >> (32 - size * 8);
        return out;
    };
    return { place: read(Int16Array, 3, count), tile: read(Int16Array, 2, count), facing: read(Int8Array, 3, count), hue: read(Uint8Array, 3, count), make: read(Uint8Array, 4, count), skin: read(Uint8Array, 4, count), near: read(Int32Array, 1, near), far: read(Int32Array, 1, far) };
}

function unpack(bytes, at, entry) {
    const { count } = entry, { place, tile, facing, hue, make, skin, near: faces, far: coarse } = unpackArrays(bytes, at, entry);
    const position = Float32Array.from(place, v => v / 64), uv = Float32Array.from(tile, v => v / 32), color = Uint16Array.from(hue, v => (v / 255) ** 2 * 65535);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(position, 3));
    shape.setAttribute('normal', new THREE.BufferAttribute(facing, 3, true));
    shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    shape.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
    shape.setAttribute('make', new THREE.BufferAttribute(make, 4));
    shape.setAttribute('skin', new THREE.BufferAttribute(skin, 4));
    shape.computeBoundingBox(); shape.computeBoundingSphere();
    const small = count < 65536, index = list => new THREE.BufferAttribute(small ? Uint16Array.from(list) : Uint32Array.from(list), 1), distant = shape.clone();
    shape.setIndex(index(faces)); distant.setIndex(index(coarse));
    return { near: shape, far: distant };
}
