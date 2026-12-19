const LAN_RULES = Object.freeze({
    protocolVersion: 5,
    randomChoice: 'random',
    civilizations: Object.freeze({
        kingdom: Object.freeze({ name: 'Crown Kingdom', assetFolder: '' }),
        emirate: Object.freeze({ name: 'Sun Emirate', assetFolder: 'desert' }),
        'iron-host': Object.freeze({ name: 'Iron Host', assetFolder: 'enemy' }),
        'night-court': Object.freeze({ name: 'Night Court', assetFolder: 'gothic_vampiric' }),
        'warlike-clan': Object.freeze({ name: 'Warlike Clan', assetFolder: 'jagged_warlike' })
    }),
    isCivilization(id) {
        return typeof id === 'string' && Object.hasOwn(LAN_RULES.civilizations, id);
    },
    isValidLineup(lineup) {
        return LAN_RULES.isCivilization(lineup?.player) && LAN_RULES.isCivilization(lineup.player2) &&
            lineup.player !== lineup.player2;
    },
    startingResources: Object.freeze({ food: 300, wood: 250, stone: 125, gold: 100 })
});

if (typeof module !== 'undefined') module.exports = LAN_RULES;
