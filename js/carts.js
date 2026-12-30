// How workers bring goods home: on their backs, then with a cart they pull, then with one their people's own beast pulls.
//   - Each step carries more and goes faster, but only on the trips to and from work.
//   - Wheels love a road: carts go faster still on one.
//   - Wheels cannot climb: whoever goes up a rock face or a lift leaves the cart below.
// Researched in js/upgrades.js, drawn by js/battlefield-3d.mjs.

const CARTS = [
    { carries: 0, pace: 1, road: 1 },
    { carries: 15, pace: 1.15, road: 1.15 },
    { carries: 45, pace: 1.35, road: 1.15 }
];
const CART_ROAD = 104;                          // half the width of a road

Object.assign(GAME_UPGRADES, {
    pull_cart: {
        name: 'Pull Cart',
        desc: 'Workers pull a two-wheeled cart: they carry 40 instead of 25 and bring goods home 15% faster, faster still on roads.',
        cost: { food: 140, wood: 90 },
        time: 40,
        researchedAt: 'town_center',
        requiredAge: 'banner',
        effect: state => { state.modifiers.cart = 1; state.modifiers.villagerCarry += CARTS[1].carries; }
    },
    beast_cart: {
        name: 'Beast Cart',
        desc: 'Your people\'s own riding beast pulls a bigger cart: workers carry 70 and bring goods home 35% faster, faster still on roads.',
        cost: { food: 240, wood: 200, gold: 60 },
        time: 55,
        researchedAt: 'town_center',
        requiredAge: 'tower',
        requires: 'pull_cart',
        effect: state => { state.modifiers.cart = 2; state.modifiers.villagerCarry += CARTS[2].carries - CARTS[1].carries; }
    }
});

const Carts = (() => {
    const levelOf = unit => unit.type !== 'villager' ? 0 : unit.cart ?? (isHumanFaction(unit) ? getModifiersForPlayer(unit.player).cart : 0);
    // On the way to work, at work or on the way home, and on ground that wheels can take
    const isOut = unit => !unit.leg && !unit.way && (unit.state === 'returning' || (unit.state === 'gathering' && (!!unit.targetResource || unit.farmId != null || !!unit.shore || unit.cart != null)));
    const inUse = unit => { const level = levelOf(unit); return level && isOut(unit) ? level : 0; };
    function paceOf(unit, config) {
        const level = inUse(unit);
        if (!level) return config;
        const { pace, road } = CARTS[level];
        return { ...config, speed: config.speed * pace * ((Terrain.active() && Terrain.roadDistance(unit.x, unit.y) < CART_ROAD) || Ways.at(unit.x, unit.y) >= WAY.firm ? road : 1) };
    }
    return { levelOf, inUse, paceOf };
})();
