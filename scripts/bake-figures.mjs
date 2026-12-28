// Sculpts every unit and writes assets/figures/<people>.bin.
//   SHARP_FROM=<package.json next to meshoptimizer> node scripts/bake-figures.mjs [people,…] [type,…] [--style=name] [--out=folder]
// Priests have files of their own as well, loaded when the first shrine trains one: `all priest`.
// Game animals have a file each, so that a match loads only its own two: `wild [species,…]`.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { serialize, deserialize } from 'node:v8';
import { workshop } from '../js/render/workshop.mjs';
import { Clay, bundle } from './figures/clay.mjs';
import { person, weapon, shield, look } from './figures/people.mjs';
import { beast } from './figures/beasts.mjs';
import { yardThing } from './figures/yard.mjs';
import { ship } from './figures/ships.mjs';
import { engine } from './figures/engines.mjs';
import { wild } from './figures/wild.mjs';

Object.assign(workshop, { form: seed => new Clay(seed), person, weapon, shield, beast, ship, engine, yard: yardThing, wild, ready: true });
const { describeFigure, YARD } = await import('../js/render/figures.mjs'), { GAME } = await import('../js/render/wild.mjs');

const PEOPLES = ['kingdom', 'emirate', 'iron-host', 'night-court', 'warlike-clan'];
const TYPES = ['villager', 'militia', 'warrior', 'axeman', 'archer', 'crossbowman', 'elite', 'cavalry', 'vehicle', 'ballista', 'catapult', 'fishingBoat', 'transportSmall', 'transportLarge', 'warship', 'mount', 'tusker', 'engine', 'dummy', 'sheep', 'hen'];
const STYLES = { heroic: {}, natural: { head: 0.84, hand: 0.95, limb: 0.92, gear: 0.88 }, bold: { head: 1.16, hand: 1.4, limb: 1.12, gear: 1.3 } };
const option = name => process.argv.find(v => v.startsWith(`--${name}=`))?.split('=')[1], plain = process.argv.slice(2).filter(v => !v.startsWith('--')), game = plain[0] === 'wild';
const species = game ? plain[1]?.split(',') || Object.keys(GAME) : []; if (game) plain[1] = undefined;
Object.assign(look, STYLES[option('style') || 'heroic']);
const out = option('out') || 'assets/figures', peoples = game ? species.map(type => 'wild-' + type) : plain[0] && plain[0] !== 'all' ? plain[0].split(',') : PEOPLES, types = plain[1] ? plain[1].split(',') : TYPES;
mkdirSync(out, { recursive: true });

if (process.env.FIGURE_WORKER) {
    process.on('message', ({ people, type }) => {
        const started = Date.now(), { f, inner } = describeFigure(type, people);
        f.shade(); const packed = f.pack(inner && (bone => inner.has(bone)));
        process.send({ people, type, packed, ms: Date.now() - started });
    });
    process.send({ ready: true });
} else {
    const jobs = game ? species.map(type => ({ people: 'wild-' + type, type })) : peoples.flatMap(people => types.filter(type => TYPES.indexOf(type) < 15 || YARD[people].includes(type)).map(type => ({ people, type }))), done = Object.fromEntries(peoples.map(p => [p, {}])), total = jobs.length; let finished = 0;
    jobs.sort((a, b) => (b.type === 'cavalry' || b.type === 'catapult' ? 1 : 0) - (a.type === 'cavalry' || a.type === 'catapult' ? 1 : 0));
    // FIGURE_CACHE=<folder> keeps every figure, so that a later run can bake just a few.
    const cache = process.env.FIGURE_CACHE, kept = people => cache && existsSync(`${cache}/${people}.figures`) ? deserialize(readFileSync(`${cache}/${people}.figures`)) : {};
    const save = () => {
        for (const people of peoples) {
            const all = { ...(plain[1] ? kept(people) : {}), ...done[people] }, ordered = game || types[0] === 'priest' ? all : Object.fromEntries(TYPES.filter(t => all[t]).map(t => [t, all[t]])), file = gzipSync(bundle(ordered), { level: 9 });
            if (cache) { mkdirSync(cache, { recursive: true }); writeFileSync(`${cache}/${people}.figures`, serialize(ordered)); }
            const name = types[0] === 'priest' ? `priest-${people}` : people; writeFileSync(`${out}/${name}.bin`, file); console.log(`${name}.bin ${(file.length / 1024).toFixed(0)} KB, ${Object.keys(ordered).length} figures`);
        }
    };
    for (let i = 0; i < Math.min(cpus().length - 1, total); i++) {
        const worker = fork(new URL(import.meta.url).pathname, process.argv.slice(2), { env: { ...process.env, FIGURE_WORKER: '1' }, serialization: 'advanced' });
        worker.on('message', message => {
            if (message.packed) { done[message.people][message.type] = message.packed; console.log(`${++finished}/${total} ${message.people} ${message.type}: ${message.packed.near.length / 3} + ${message.packed.far.length / 3} faces, ${message.packed.count} points, ${(message.ms / 1000).toFixed(1)} s`); }
            if (jobs.length) worker.send(jobs.shift()); else worker.disconnect();
            if (finished === total) { finished++; save(); }
        });
        worker.on('exit', code => { if (code) { console.error('A figure failed'); process.exit(1); } });
    }
}
