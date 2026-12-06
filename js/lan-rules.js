const LAN_RULES = Object.freeze({
    protocolVersion: 2,
    civilizations: Object.freeze({
        kingdom: Object.freeze({ name: 'Crown Kingdom', assetFolder: '' }),
        emirate: Object.freeze({ name: 'Sun Emirate', assetFolder: 'desert' })
    }),
    startingResources: Object.freeze({ food: 300, wood: 250, stone: 125, gold: 100 })
});

if (typeof module !== 'undefined') module.exports = LAN_RULES;
