const LAN_RULES = Object.freeze({
    protocolVersion: 6,
    randomChoice: 'random',
    civilizations: Object.freeze({
        kingdom: Object.freeze({ name: 'Valmere', color: '#1fc4bd', assetFolder: '' }),
        emirate: Object.freeze({ name: 'Shamsar', color: '#3fa845', assetFolder: 'desert' }),
        'iron-host': Object.freeze({ name: 'Ferrgard', color: '#e35f44', assetFolder: 'enemy' }),
        'night-court': Object.freeze({ name: 'Noctharn', color: '#b45cff', assetFolder: 'gothic_vampiric' }),
        'warlike-clan': Object.freeze({ name: 'Skarnvik', color: '#f0a92e', assetFolder: 'jagged_warlike' })
    }),
    isCivilization(id) {
        return typeof id === 'string' && Object.hasOwn(LAN_RULES.civilizations, id);
    },
    isValidLineup(lineup) {
        return LAN_RULES.isCivilization(lineup?.player) && LAN_RULES.isCivilization(lineup.player2) &&
            lineup.player !== lineup.player2;
    },
    // How many computer kingdoms play along, and who stands together (`alliances`, js/config.js).
    matchRules(message) {
        const computers = Number.isInteger(message?.computers) ? Math.max(0, Math.min(3, message.computers)) : 0;
        return { computers, alliance: computers && ['friends', 'versus'].includes(message.alliance) ? message.alliance : 'none' };
    },
    // The peoples the computers lead: those neither player took.
    rivalsOf({ player, player2 }, count) {
        return ['iron-host', 'emirate', 'night-court', 'warlike-clan', 'kingdom'].filter(id => id !== player && id !== player2).slice(0, count);
    },
    sandboxResources: Object.freeze({ food: 999999, wood: 999999, stone: 999999, gold: 999999 })       // only when the host picks the sandbox
});

if (typeof module !== 'undefined') module.exports = LAN_RULES;
