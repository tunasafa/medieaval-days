// Makes the light meshes in assets/figures again from the full ones beside them, without
// sculpting anything anew: the full meshes stay as they are, byte for byte.
//   SHARP_FROM=<package.json next to meshoptimizer> node scripts/relight-figures.mjs [file,…] [--out=folder]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { bundle } from './figures/clay.mjs';
import { lighten } from './figures/lighten.mjs';
import { unpackArrays } from '../js/render/workshop.mjs';
import { describeFigure } from '../js/render/figures.mjs';

const from = 'assets/figures', out = process.argv.find(v => v.startsWith('--out='))?.slice(6) || from, only = process.argv.slice(2).find(v => !v.startsWith('--'))?.split(',');
mkdirSync(out, { recursive: true });
for (const file of readdirSync(from).filter(name => name.endsWith('.bin') && (!only || only.includes(name.slice(0, -4))))) {
    const people = file.slice(0, -4), bytes = new Uint8Array(gunzipSync(readFileSync(`${from}/${file}`))), size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))), figures = {}, notes = [];
    for (const [type, entry] of Object.entries(list)) {
        const m = unpackArrays(bytes, 4 + size + entry.at, entry), { inner } = describeFigure(type, people);
        const far = lighten({ ...m, near: Uint32Array.from(m.near), place: Float32Array.from(m.place, v => v / 64), inner: inner && (bone => inner.has(bone)) });
        notes.push(`${type} ${m.near.length / 3}: ${m.far.length / 3} → ${far.length / 3}`);
        figures[type] = { ...m, count: entry.count, near: Uint32Array.from(m.near), far };
    }
    const packed = gzipSync(bundle(figures), { level: 9 });
    writeFileSync(`${out}/${file}`, packed);
    console.log(`${file} ${(packed.length / 1024).toFixed(0)} KB  ${notes.join(', ')}`);
}
