const LAN_RULES = Object.freeze({
    protocolVersion: 5,
    randomChoice: 'random',
    civilizations: Object.freeze({
        kingdom: Object.freeze({ name: 'Crown Kingdom', color: '#1fc4bd', assetFolder: '' }),
        emirate: Object.freeze({ name: 'Sun Emirate', color: '#3fa845', assetFolder: 'desert' }),
        'iron-host': Object.freeze({ name: 'Iron Host', color: '#e35f44', assetFolder: 'enemy' }),
        'night-court': Object.freeze({ name: 'Night Court', color: '#b45cff', assetFolder: 'gothic_vampiric' }),
        'warlike-clan': Object.freeze({ name: 'Warlike Clan', color: '#f0a92e', assetFolder: 'jagged_warlike' })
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
