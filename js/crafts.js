// Work that grows better in steps. Every craft starts with bare hands, and each step is one invention:
//   plough    digging sticks, a plough drawn by the people's own beast, then an iron one that turns the soil over (js/farms.js)
//   way       trodden paths, gravel, then paving, all of it where the workers walk anyway (js/ways.js)
//   building  a plain scaffold, a braced one with guard rails, then a hoist (below)
//   net       fishing spears, thrown nets, then a ring of net round a whole shoal (js/fishing.js)
// Only the next step of a craft is offered; js/upgrades.js does the research.

const PLOUGHS = [
    { yield: 1 },
    { yield: 1.2, passMs: 13000 },                 // how long one team takes over a field, with nobody helping
    { yield: 1.5, passMs: 10500 }
];
const SITES = [
    { speed: 0, mending: 1 },
    { speed: 0.3, mending: 1 },
    { speed: 0.4, mending: 0.5 }                   // what mending costs, against the usual price
];
const NETS = [
    { ashore: 0.55, afloat: 1 },                   // share of what the same hands bring in elsewhere
    { ashore: 0.85, afloat: 1.25 },
    { ashore: 0.85, afloat: 1.7 }
];

const craftStep = (craft, level, name, desc, cost, researchedAt, extra) => ({
    name, desc, cost, researchedAt, craft, time: level === 1 ? 40 : 55, requiredAge: level === 1 ? 'banner' : 'tower',
    effect: state => { state.modifiers[craft] = level; extra?.(state); }
});
Object.assign(GAME_UPGRADES, {
    beast_plough: craftStep('plough', 1, 'Beast Plough', 'Your people\'s own riding beast draws a plough. One worker ploughs a whole field, and it bears 20% more food.',
        { food: 120, wood: 140 }, 'town_center'),
    deep_plough: { ...craftStep('plough', 2, 'Deep Plough', 'An iron blade on wheels turns the soil right over. Ploughing is faster still, and fields bear 50% more food than dug ones.',
        { food: 180, wood: 160, gold: 80 }, 'town_center'), requires: 'beast_plough' },
    gravel_ways: craftStep('way', 1, 'Gravel Ways', 'Workers strew gravel on the paths they tread. Everyone walks 20% faster on it, and carts roll as on a road.',
        { wood: 60, stone: 120 }, 'town_center'),
    paved_ways: { ...craftStep('way', 2, 'Paved Ways', 'Workers pave the paths they use most. Everyone walks 30% faster on them. Beware: so do your enemies.',
        { stone: 240, gold: 60 }, 'town_center'), requires: 'gravel_ways' },
    timber_scaffold: craftStep('building', 1, 'Timber Scaffold', 'Braced scaffolds with guard rails stand round every site. Workers build and mend 30% faster.',
        { food: 80, wood: 160 }, 'blacksmith', state => { state.modifiers.buildSpeed += SITES[1].speed; }),
    site_hoist: { ...craftStep('building', 2, 'Site Hoist', 'A turning hoist lifts beams and stone. Workers build and mend another 40% faster, and mending costs half as much.',
        { wood: 220, stone: 120, gold: 60 }, 'blacksmith', state => { state.modifiers.buildSpeed += SITES[2].speed; }), requires: 'timber_scaffold' },
    cast_nets: craftStep('net', 1, 'Cast Nets', 'Workers on the shore throw nets instead of spears and catch half as much again. Fishing boats catch 25% more.',
        { food: 80, wood: 100 }, 'navy'),
    ring_nets: { ...craftStep('net', 2, 'Ring Nets', 'Fishing boats close a great ring of net round a whole shoal and catch 70% more than at first.',
        { wood: 220, gold: 60 }, 'navy'), requires: 'cast_nets' }
});

const Crafts = (() => {
    // Computers put up scaffolds from the start and learn the rest (js/wits.js). A guest is told how far its rival is.
    const levelOf = (craft, entity) => entity?.crafts ?? Math.max(getModifiersForPlayer(getFactionId(entity))[craft], craft === 'building' && isComputerFaction(entity) ? 1 : 0);
    // Of each chain of inventions, the panel shows one: the first that is still to come, or the last.
    const offered = (id, owner) => {
        const { requires } = GAME_UPGRADES[id], next = Object.keys(GAME_UPGRADES).find(other => GAME_UPGRADES[other].requires === id);
        return (!requires || isUpgradeResearched(requires, owner)) && !(next && isUpgradeResearched(id, owner));
    };
    return { levelOf, offered };
})();
