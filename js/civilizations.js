// What sets the five peoples apart in play. Looks live in js/render; this file
// holds the numbers, names, tools and inventions. docs/civilizations.md explains
// the design. Every rule applies equally to a human or a computer owner.

// Twenty is the common rate for each job. Every people spends 100 points.
const CIVILIZATIONS = {
    kingdom: {
        jobs: { archery: 24, endurance: 20, march: 18, breach: 16, muster: 22 },
        creed: 'Longbows, armoured riders and great stone-hurlers. Holds a line better than anyone.',
        mount: 'horse',
        units: {
            villager: { name: 'Dawnhand' }, militia: { name: 'Lanewarden' }, warrior: { name: 'Tabard Guard' }, axeman: { name: 'Gatehewer' }, archer: { name: 'Yewman' }, crossbowman: { name: 'Crankbow' }, ballista: { name: 'Long Needle' }, transportSmall: { name: 'Oar Ferry' },
            cavalry: { name: 'Daybreak Rider', health: 130, attack: 13, speed: 2.2, charge: 2,
                note: 'Horseman in plate. The first blow of a charge hits twice as hard.' },
            elite: { name: 'Longwatch', health: 48, attack: 8, speed: 1, attackRange: 720, reloadMs: 1500, projectile: 'arrow', ranged: true,
                note: 'Longbow veterans with the greatest reach of any foot soldier.' },
            catapult: { name: 'Dawnhurler', health: 170, attack: 105, speed: 0.6, attackRange: 1100, reloadMs: 3000, vsUnits: 0.5,
                note: 'A counterweight giant. Outranges every wall and tower.' },
            vehicle: { name: 'March Tower', health: 270, attack: 7, speed: 0.8, attackRange: 620, reloadMs: 1500, volley: 3, projectile: 'arrow', crewHeight: 92,
                note: 'A rolling archers\' tower that looses three arrows at a time.' },
            priest: { name: 'Flamekeeper', note: 'Heals the wounded nearby and never fights. Right-click your shrine to have them pray, which gathers Faith faster.' },
            fishingBoat: { name: 'Gullboat' }, transportLarge: { name: 'Broadbeam', health: 230 }, warship: { name: 'Dawnkeel', attack: 20 }
        },
        buildings: {
            'town-center': 'Dawnflame Court', house: 'Hearthstead', farm: 'Sunfurrow', shrine: 'Dawn Chapel', barracks: 'Banner Loft',
            archeryRange: 'Yewgreen', stable: 'Larkmews', craftery: 'Slingwright Yard', blacksmith: 'Dawnforge', university: 'Compass Hall',
            navy: 'Gullhouse', defenseTower: 'Lantern Watch', cityWall: 'Dawnwall', lift: 'Treadwheel Crane'
        }
    },
    emirate: {
        jobs: { archery: 22, endurance: 16, march: 24, breach: 18, muster: 20 },
        creed: 'Camels, runners and war elephants. Always fighting on two fronts.',
        mount: 'camel',
        units: {
            villager: { name: 'Sandhand' }, militia: { name: 'Wellguard' }, warrior: { name: 'Sunblade' }, axeman: { name: 'Palmcutter' }, archer: { name: 'Falconbow' }, crossbowman: { name: 'Latchbow' }, ballista: { name: 'Sunlance' }, transportSmall: { name: 'Reed Ferry' },
            cavalry: { name: 'Dune Lancer', health: 98, attack: 10, speed: 2.7, attackRange: 46, vsMounted: 1.6,
                note: 'Fast, long lance, and horses shy from the smell of camel.' },
            elite: { name: 'Mirage Runner', health: 72, attack: 9, speed: 2, attackRange: 270, reloadMs: 1200, projectile: 'javelin', ranged: true,
                note: 'Throws javelins and is gone before the answer comes.' },
            catapult: { name: 'Walltusker', health: 540, attack: 42, speed: 0.95, attackRange: 48, reloadMs: 1500, vsBuildings: 1.6, sweep: 62, melee: true, projectile: null, separation: 80,
                note: 'Breaks walls and ranks alike with tusk and weight.' },
            vehicle: { name: 'Kite Chariot', health: 135, attack: 8, speed: 2.1, attackRange: 460, reloadMs: 900, projectile: 'arrow',
                note: 'Two archers behind a pair of racing camels.' },
            priest: { name: 'Lampbearer', note: 'Heals the wounded nearby and never fights. Right-click your shrine to have them pray, which gathers Faith faster.' },
            fishingBoat: { name: 'Pearl Skimmer', speed: 1.75 }, transportLarge: { name: 'Palm Carrier', speed: 1.8 }, warship: { name: 'Sunspear', speed: 1.65 }
        },
        buildings: {
            'town-center': 'Amberstone Court', house: 'Shadehouse', farm: 'Oasis Plot', shrine: 'Seven Lamps', barracks: 'Sunblade Court',
            archeryRange: 'Falcon Terrace', stable: 'Caravan Rest', craftery: 'Tusker Yard', blacksmith: 'Glasswind Forge', university: 'Question Garden',
            navy: 'Pearl Quay', defenseTower: 'Windcatcher', cityWall: 'Dunewall', lift: 'Basket Ropeway'
        }
    },
    'iron-host': {
        jobs: { archery: 18, endurance: 24, march: 20, breach: 22, muster: 16 },
        creed: 'Armoured boars, shield walls and a ram like a walking fortress.',
        mount: 'boar',
        units: {
            villager: { name: 'Stonehand' }, militia: { name: 'Gate Brother' }, warrior: { name: 'Rivetman' }, axeman: { name: 'Cleavehand' }, archer: { name: 'Ridgebow' }, crossbowman: { name: 'Boltwarden' }, ballista: { name: 'Ridge Nail' }, transportSmall: { name: 'Pole Ferry' },
            cavalry: { name: 'Tuskrider', health: 165, attack: 11, speed: 1.95, armor: 2, charge: 1.5,
                note: 'A plated war boar. Shrugs off arrows and light blades.' },
            elite: { name: 'Oathwall', health: 150, attack: 9, speed: 1.1, armor: 3,
                note: 'Tower shields and lamellar. The line that does not move.' },
            catapult: { name: 'Walking Keep', health: 640, attack: 32, speed: 0.85, attackRange: 50, reloadMs: 1500, vsBuildings: 2.8, vsUnits: 0.4, armor: 4, melee: true, projectile: null,
                note: 'An iron-shod ram under a tiled roof. Arrows barely scratch it.' },
            vehicle: { name: 'Turtleback Wagon', health: 350, attack: 8, speed: 1, attackRange: 420, reloadMs: 1300, projectile: 'bolt', armor: 2, guard: 0.25, aura: 230,
                note: 'Troops around it take a quarter less damage.' },
            priest: { name: 'Bellkeeper', note: 'Heals the wounded nearby and never fights. Right-click your shrine to have them pray, which gathers Faith faster.' },
            fishingBoat: { name: 'Reedfisher' }, transportLarge: { name: 'Ironbelly', health: 270 }, warship: { name: 'Ironback', health: 300, speed: 1.2, armor: 2, deckArchers: null }
        },
        buildings: {
            'town-center': 'Rootforge Hold', house: 'Stoneden', farm: 'Ledge Field', shrine: 'Deepbell Shrine', barracks: 'Oathhall',
            archeryRange: 'Boltcleft', stable: 'Boarhold', craftery: 'Ramworks', blacksmith: 'Slagheart', university: 'Starshaft',
            navy: 'Ironslip', defenseTower: 'Cragwatch', cityWall: 'Rivetwall', lift: 'Cliff Gallery'
        }
    },
    'night-court': {
        jobs: { archery: 16, endurance: 18, march: 22, breach: 20, muster: 24 },
        creed: 'Wolf riders, assassins and burning pitch. Never where you look.',
        mount: 'wolf',
        units: {
            villager: { name: 'Duskhand' }, militia: { name: 'Candle Page' }, warrior: { name: 'Masked Blade' }, axeman: { name: 'Moonhewer' }, archer: { name: 'Hushbow' }, crossbowman: { name: 'Thornbow' }, ballista: { name: 'Black Thorn' }, transportSmall: { name: 'Hush Ferry' },
            cavalry: { name: 'Pack Rider', health: 104, attack: 12, speed: 2.55, lifesteal: 0.3,
                note: 'Dire wolves that heal on the blood they draw.' },
            elite: { name: 'Vesper', health: 78, attack: 12, speed: 1.75, vsIsolated: 1.8,
                note: 'Deadly against anyone standing alone.' },
            catapult: { name: 'Midnight Bell', health: 150, attack: 44, speed: 0.75, attackRange: 840, reloadMs: 2600, projectile: 'pitch_pot', splash: 86, burn: 7, vsUnits: 0.6,
                note: 'Hurls pots of burning pitch that keep scorching the ground.' },
            vehicle: { name: 'Mirror Coach', health: 160, attack: 6, speed: 1.35, attackRange: 360, reloadMs: 1200, projectile: 'bolt', mend: 2.5, aura: 250, sight: 14,
                note: 'Slowly heals the troops around it and sees far.' },
            priest: { name: 'Veil Sister', note: 'Heals the wounded nearby and never fights. Right-click your shrine to have them pray, which gathers Faith faster.' },
            fishingBoat: { name: 'Lantern Skiff' }, transportLarge: { name: 'Black Barge' }, warship: { name: 'Gloomsail', attackRange: 700 }
        },
        buildings: {
            'town-center': 'Palace of Last Light', house: 'Duskgable', farm: 'Moonseed Patch', shrine: 'Veil Chapel', barracks: 'Hall of Masks',
            archeryRange: 'Blindfold Gallery', stable: 'Wolf Cloister', craftery: 'Bellcaster Yard', blacksmith: 'Coldsmithy', university: 'Moonglass Dome',
            navy: 'Ferrycrypt', defenseTower: 'Sleepless Spire', cityWall: 'Hushwall', lift: 'Night Gondola'
        }
    },
    'warlike-clan': {
        jobs: { archery: 20, endurance: 22, march: 16, breach: 24, muster: 18 },
        creed: 'Bear riders, longships and hammers. Walls are only a delay.',
        mount: 'bear',
        units: {
            villager: { name: 'Mudhand' }, militia: { name: 'Cub Brawler' }, warrior: { name: 'Loudblade' }, axeman: { name: 'Treefeller' }, archer: { name: 'Gutstring' }, crossbowman: { name: 'Kickbow' }, ballista: { name: 'Boarspit' }, transportSmall: { name: 'Log Ferry' },
            cavalry: { name: 'Bearback', health: 215, attack: 17, speed: 1.65, sweep: 48, reloadMs: 1200, separation: 56,
                note: 'Each swipe catches everyone in reach.' },
            elite: { name: 'Doorbreaker', health: 100, attack: 12, speed: 1.4, vsBuildings: 2,
                note: 'Two axes and no patience for doors.' },
            catapult: { name: 'Rubblemaw', health: 190, attack: 78, speed: 0.7, attackRange: 720, reloadMs: 2500, splash: 74, vsBuildings: 1.4, vsUnits: 0.6,
                note: 'A tar-black engine that throws a spread of rubble.' },
            vehicle: { name: 'Mending Wagon', health: 220, attack: 9, speed: 1.1, attackRange: 260, reloadMs: 1300, projectile: 'javelin', repair: 14, aura: 280,
                note: 'Repairs buildings and speeds up any site next to it.' },
            priest: { name: 'Elk Speaker', note: 'Heals the wounded nearby and never fights. Right-click your shrine to have them pray, which gathers Faith faster.' },
            fishingBoat: { name: 'Netkicker' }, transportLarge: { name: 'Herdboat', speed: 1.7 }, warship: { name: 'Beastprow', attack: 22, speed: 1.55 }
        },
        buildings: {
            'town-center': 'Great Beast Hall', house: 'Turfden', farm: 'Mudrow', shrine: 'Elk Stones', barracks: 'Brawlhall',
            archeryRange: 'Notchfield', stable: 'Bear Den', craftery: 'Hammer Yard', blacksmith: 'Sootpit', university: 'Tale Ring',
            navy: 'Keelbank', defenseTower: 'Crowperch', cityWall: 'Stakewall', lift: 'Log Incline'
        }
    }
};

const UNIT_AGES = {
    axeman: 'Banner Days', crossbowman: 'Banner Days', cavalry: 'Banner Days',
    elite: 'Tower Days', catapult: 'Tower Days', ballista: 'Tower Days', vehicle: 'Tower Days'
};

// Two workers' tools in the Banner Days and three inventions in the Tower Days. The last
// invention of each people is its way up a cliff; js/lifts.js holds what each can carry.
const CIVILIZATION_UPGRADES = {
    survey_chain: ['kingdom', 'tool', 'Knotted Chain', 'Workers build 35% faster.', { wood: 120, gold: 40 }, { buildSpeed: 0.35 }],
    timber_grading: ['kingdom', 'tool', 'Heartwood Eye', 'Workers fell wood 25% faster.', { food: 120, wood: 60 }, { gatherWood: 0.25 }],
    triangulation: ['kingdom', 'invention', 'Three-Peg Sighting', 'Dawnhurlers, March Towers and Longwatch reach 90 further.', { wood: 160, gold: 160 }, { engineRange: 90 }],
    stirrups: ['kingdom', 'invention', 'Daybreak Stirrups', 'Daybreak Riders deal +5 damage.', { food: 160, gold: 160 }, { mountAttack: 5 }],
    treadwheel_crane: ['kingdom', 'invention', 'Treadwheel Crane', 'Workers can build a crane on a cliff. It hoists troops, riders and even engines straight up.', { wood: 180, gold: 120 }, {}],

    panniers: ['emirate', 'tool', 'Camel Panniers', 'Workers carry 15 more.', { food: 100, wood: 80 }, { villagerCarry: 15 }],
    letters_of_credit: ['emirate', 'tool', 'Promise Scrolls', 'Workers mine gold 30% faster.', { food: 120, wood: 80 }, { gatherGold: 0.3 }],
    relay_schedules: ['emirate', 'invention', 'Way-Well Relays', 'All troops move 12% faster.', { food: 200, gold: 120 }, { troopSpeed: 0.12 }],
    watered_steel: ['emirate', 'invention', 'Rippled Steel', 'Foot and mounted melee troops deal +3 damage.', { wood: 120, gold: 200 }, { meleeAttack: 3, mountAttack: 3 }],
    basket_ropeway: ['emirate', 'invention', 'Basket Ropeway', 'Workers can string a ropeway up a cliff. Baskets carry foot troops over the longest distances.', { wood: 180, gold: 120 }, {}],

    quarry_sledge: ['iron-host', 'tool', 'Quarry Sledge', 'Workers cut stone 40% faster.', { food: 100, wood: 100 }, { gatherStone: 0.4 }],
    folding_cot: ['iron-host', 'tool', 'Folding Cot', 'Troops out of combat recover 1 HP a second.', { food: 140, wood: 80 }, { regeneration: 1 }],
    lamellar_plates: ['iron-host', 'invention', 'Doubled Rivets', 'Melee troops and Tuskriders gain 2 armour.', { wood: 80, gold: 220 }, { troopArmor: 2 }],
    field_medicine: ['iron-host', 'invention', 'Bitterroot Flask', 'Melee troops and Tuskriders gain 15% health.', { food: 220, gold: 100 }, { troopHealth: 0.15 }],
    cliff_gallery: ['iron-host', 'invention', 'Cliff Gallery', 'Workers can pin a plank road to a cliff. Foot troops and riders walk up it without waiting.', { wood: 200, gold: 100 }, {}],

    bell_rope: ['night-court', 'tool', 'Bell Rope', 'Units train 20% faster.', { food: 120, gold: 80 }, { trainingSpeedMult: 0.2 }],
    copper_kettle: ['night-court', 'tool', 'Copper Kettle', 'Workers gather food 25% faster.', { wood: 100, gold: 40 }, { gatherFood: 0.25 }],
    stage_machinery: ['night-court', 'invention', 'Stage Machinery', 'Midnight Bells and Black Thorns deal 30% more damage.', { wood: 200, gold: 140 }, { engineAttack: 0.3 }],
    coded_bells: ['night-court', 'invention', 'Coded Howls', 'Pack Riders move 12% faster and deal +3 damage.', { food: 180, gold: 140 }, { mountSpeed: 0.12, mountAttack: 3 }],
    night_gondola: ['night-court', 'invention', 'Night Gondola', 'Workers can hang a gondola line on a cliff. It is the fastest way up for foot troops.', { wood: 160, gold: 140 }, {}],

    log_tongs: ['warlike-clan', 'tool', 'Log Tongs', 'Workers fell wood 30% faster.', { food: 130, wood: 40 }, { gatherWood: 0.3 }],
    shipwrights_adze: ['warlike-clan', 'tool', 'Shipwright\'s Adze', 'Ships move 25% faster.', { wood: 160, gold: 40 }, { shipSpeed: 0.25 }],
    modular_frames: ['warlike-clan', 'invention', 'Peg-and-Wedge Frames', 'Workers build 50% faster and engines roll 20% faster.', { wood: 220, gold: 100 }, { buildSpeed: 0.5, engineSpeed: 0.2 }],
    war_drums: ['warlike-clan', 'invention', 'Thunder Drums', 'Melee troops and Bearbacks strike 20% more often.', { food: 200, gold: 150 }, { strikeRate: 0.2 }],
    log_incline: ['warlike-clan', 'invention', 'Log Incline', 'Workers can lay a log track up a cliff. Its sled hauls troops, riders and engines.', { wood: 220, gold: 80 }, {}]
};

for (const [id, [civilization, kind, name, desc, cost, bonus]] of Object.entries(CIVILIZATION_UPGRADES)) {
    GAME_UPGRADES[id] = {
        name, desc, cost, civilization, kind,
        time: kind === 'tool' ? 30 : 50,
        researchedAt: kind === 'tool' ? 'blacksmith' : 'university',
        requiredAge: kind === 'tool' ? 'banner' : 'tower',
        effect: state => { for (const [key, value] of Object.entries(bonus)) state.modifiers[key] += value; }
    };
}

function getCivilizationId(owner = getLocalPlayerId()) {
    const player = typeof owner === 'string' ? owner : owner?.player || owner?.faction;
    const chosen = gameState.civilizations?.[player] || gameState.soloCivilizations?.[player];
    if (chosen && CIVILIZATIONS[chosen]) return chosen;
    const folder = getFactionConfig(player).assetFolder || '';
    return Object.keys(LAN_RULES.civilizations).find(id => LAN_RULES.civilizations[id].assetFolder === folder) || 'kingdom';
}

const MELEE_TROOPS = new Set(['militia', 'warrior', 'axeman', 'cavalry']);
const FOOT_ARCHERS = new Set(['archer', 'crossbowman']);
const ENGINES = new Set(['catapult', 'ballista', 'vehicle']);
const civilizationUnits = new Map();

// Common statistics with one people's overrides and job points applied. The
// result is shared and frozen, so treat it as read-only.
function getCivilizationUnit(type, civilization) {
    const key = civilization + '/' + type;
    if (civilizationUnits.has(key)) return civilizationUnits.get(key);
    const base = GAME_CONFIG.units[type];
    if (!base) return null;
    const people = CIVILIZATIONS[civilization];
    const config = { ...base, ...people?.units[type] };
    if (people) {
        const { archery, endurance, march } = people.jobs;
        if (config.health !== base.health) config.maxHealth = config.health;
        const foot = MELEE_TROOPS.has(type) && type !== 'cavalry' || type === 'elite' && !config.ranged;
        const archer = FOOT_ARCHERS.has(type);
        if (foot && type !== 'elite') config.health = config.maxHealth = Math.round(base.maxHealth * endurance / 20);
        if (archer) config.attack = base.attack * archery / 20;
        if (type !== 'elite' && (foot || archer)) config.speed = base.speed * march / 20;
    }
    civilizationUnits.set(key, Object.freeze(config));
    return config;
}

function getCivilizationModifiedUnit(type, owner) {
    if (!owner || owner === 'neutral' || typeof LAN_RULES === 'undefined') return GAME_CONFIG.units[type];
    return getCivilizationUnit(type, getCivilizationId(owner)) || GAME_CONFIG.units[type];
}

// Research that only some peoples can reach.
function applyCivilizationModifiers(config, type, modifiers) {
    const troop = MELEE_TROOPS.has(type) || (type === 'elite' && !config.ranged);
    const mounted = type === 'cavalry';
    const ranged = FOOT_ARCHERS.has(type) || (type === 'elite' && config.ranged);
    const engine = ENGINES.has(type);
    if (mounted) {
        config.attack += modifiers.mountAttack;
        config.speed *= 1 + modifiers.mountSpeed;
    }
    if (type === 'elite') {
        config.attack += config.ranged ? modifiers.rangedAttack : modifiers.meleeAttack;
        if (config.ranged) config.attackRange += modifiers.rangedRange * UPGRADE_RANGED_RANGE_STEP;
    }
    if (troop) {
        config.maxHealth = Math.round(config.maxHealth * (1 + modifiers.troopHealth));
        config.armor = (config.armor || 0) + modifiers.troopArmor;
        if (modifiers.strikeRate) config.reloadMs = (config.reloadMs || 1000) / (1 + modifiers.strikeRate);
    }
    if (troop || ranged) config.speed *= 1 + modifiers.troopSpeed;
    if (engine) {
        config.attack *= 1 + modifiers.engineAttack;
        config.speed *= 1 + modifiers.engineSpeed;
    }
    if (!config.melee && (engine && type !== 'ballista' || type === 'elite' && config.ranged)) config.attackRange += modifiers.engineRange;
    if (config.vessel) config.speed *= 1 + modifiers.shipSpeed;
    return config;
}

function unitName(type, owner = getLocalPlayerId()) {
    return getCivilizationModifiedUnit(type, owner)?.name || (type === 'villager' ? 'Worker' : displayName(type));
}

function buildingName(type, owner = getLocalPlayerId()) {
    return CIVILIZATIONS[getCivilizationId(owner)]?.buildings[type] || displayName(type);
}

function getTrainingMultiplier(type, owner) {
    const people = CIVILIZATIONS[getCivilizationId(owner)];
    return MELEE_TROOPS.has(type) || FOOT_ARCHERS.has(type) || type === 'elite' ? people.jobs.muster / 20 : 1;
}

function getGatherMultiplier(unit, resource) {
    if (!isHumanFaction(unit)) return 1;
    const key = 'gather' + String(resource).charAt(0).toUpperCase() + String(resource).slice(1);
    return 1 + (getModifiersForPlayer(unit.player)[key] || 0);
}

function getBuildMultiplier(owner) {
    return isHumanFaction(owner) ? 1 + getModifiersForPlayer(owner).buildSpeed : 1;
}

// ---- Combat -----------------------------------------------------------------

function strikeDamage(attacker, target, attack, config = getEffectiveUnitConfig(attacker)) {
    let damage = attack;
    if (target.width) {
        damage *= config.vsBuildings || 1;
        const people = CIVILIZATIONS[getCivilizationId(attacker)];
        const breaches = MELEE_TROOPS.has(attacker.type) || attacker.type === 'elite' || attacker.type === 'catapult';
        if (breaches && people && target.type !== 'town-center') damage *= people.jobs.breach / 20;
        return damage;
    }
    damage *= config.vsUnits || 1;
    const defence = getEffectiveUnitConfig(target);
    if (config.vsMounted && target.type === 'cavalry') damage *= config.vsMounted;
    if (config.vsIsolated && !getNearbyUnits(target, 170).some(ally =>
        ally !== target && isUnitOnBattlefield(ally) && ally.player === target.player)) damage *= config.vsIsolated;
    if (defence.armor) damage = Math.max(1, damage - defence.armor);
    if (target.guardedUntil > (gameState.gameTime || 0)) damage *= 1 - target.guardedBy;
    return damage;
}

function wound(target, damage, attacker) {
    if (!(target.health > 0)) return;
    if (target.player === 'wild') { Wildlife.hurt(target, damage, attacker); return; }
    if (typeof Faith !== 'undefined') damage = Faith.temper(target, damage, attacker);
    target.health -= damage;
    target.lastHurt = gameState.gameTime || 0;
    if (damage > 0 && typeof SFX !== 'undefined') SFX.underAttack(target);
    if (target.health <= 0) {
        if (target.width && target.height) handleBuildingDestruction(target);
        else handleUnitDeath(target);
    }
}

// One melee blow, including the things only some peoples can do.
function strikeInMelee(unit, target, config) {
    const now = gameState.gameTime || 0;
    let attack = config.attack;
    const charging = config.charge && now - (unit.lastStruck ?? -1e9) > 3000;
    if (charging && !target.width) attack *= config.charge;
    unit.lastStruck = now;
    const damage = strikeDamage(unit, target, attack, config);
    wound(target, damage, unit);
    if (config.lifesteal && !target.width) unit.health = Math.min(config.maxHealth, unit.health + damage * config.lifesteal);
    if (config.sweep) {
        const centre = getCombatCenter(target.width ? closestBuildingGroundPoint(unit.x, unit.y, target) : target);
        for (const other of getNearbyUnits(centre, config.sweep)) {
            if (other === target || !isUnitOnBattlefield(other) || !areHostile(unit, other) ||
                GAME_CONFIG.units[other.type]?.vessel) continue;
            wound(other, strikeDamage(unit, other, attack * 0.5, config), unit);
        }
    }
    return damage;
}

// Blasts and burning ground hurt whoever stands there, friend or foe, so siege and ships must be
// aimed with care. Only neutral things are spared. (A melee sweep is a swing at the enemy, not a blast.)
function caughtInBlast(entity) {
    return getFactionId(entity) !== 'neutral';
}

// Game animals are not units, so the unit searches above never find them. A blast or a fire
// reaches an animal whose body is within range, and it hurts it as it would a soldier: a hunter
// may bring game down with a ship's guns or a catapult. `from` is the shooter, or the spot the
// shot came down on, so the animal flees the right way and the meat goes to the shooter's side.
function animalsWithin(centre, radius) {
    if (!gameState.wildlife?.length) return [];
    return gameState.wildlife.filter(animal => animal.health > 0 &&
        Math.hypot(animal.x - centre.x, animal.y - centre.y) <= radius + (Wildlife.speciesOf(animal.type)?.radius || 0));
}

const burningGround = [];

function splashDamage(shot) {
    const { splash, burn } = shot.blast;
    const centre = { x: shot.targetX, y: shot.targetY };
    const source = { type: shot.attackerType, player: shot.fromPlayer };
    for (const unit of getNearbyUnits(centre, splash)) {
        if (unit === shot.target || !isUnitOnBattlefield(unit) || !caughtInBlast(unit)) continue;
        if (getCombatDistance(centre, unit) <= splash) wound(unit, strikeDamage(source, unit, shot.damage * 0.5), source);
    }
    for (const animal of animalsWithin(centre, splash)) {
        if (animal !== shot.target) wound(animal, shot.damage * 0.5, shot.shooter || { ...centre, player: shot.fromPlayer });
    }
    if (burn) burningGround.push({ ...centre, player: shot.fromPlayer, radius: splash, burn, until: (gameState.gameTime || 0) + 5000 });
}

let supportClock = 0;

// Support wagons, burning pitch and recovery, twice a second.
function updateSupportEffects(deltaTime) {
    supportClock += deltaTime;
    if (supportClock < 500) return;
    const step = supportClock / 1000, now = gameState.gameTime || 0;
    supportClock = 0;
    for (let i = burningGround.length - 1; i >= 0; i--) {
        const fire = burningGround[i];
        if (fire.until < now) { burningGround.splice(i, 1); continue; }
        for (const unit of getNearbyUnits(fire, fire.radius)) {
            if (isUnitOnBattlefield(unit) && caughtInBlast(unit) && getCombatDistance(fire, unit) <= fire.radius &&
                !GAME_CONFIG.units[unit.type]?.vessel) wound(unit, fire.burn * step);
        }
        for (const animal of animalsWithin(fire, fire.radius)) wound(animal, fire.burn * step, fire);
    }
    for (const unit of getAllUnits()) {
        if (!isUnitOnBattlefield(unit)) continue;
        if (isHumanFaction(unit)) {
            const rate = getModifiersForPlayer(unit.player).regeneration;
            if (rate && unit.state !== 'attacking' && now - (unit.lastHurt ?? -1e9) > 6000) {
                unit.health = Math.min(getEffectiveUnitConfig(unit).maxHealth, unit.health + rate * step);
            }
        }
        if (unit.type !== 'vehicle') continue;
        const config = getEffectiveUnitConfig(unit);
        if (config.mend || config.guard) {
            for (const ally of getNearbyUnits(unit, config.aura)) {
                if (!isUnitOnBattlefield(ally) || ally.player !== unit.player || getCombatDistance(unit, ally) > config.aura) continue;
                if (config.mend) ally.health = Math.min(getEffectiveUnitConfig(ally).maxHealth, ally.health + config.mend * step);
                if (config.guard) { ally.guardedBy = config.guard; ally.guardedUntil = now + 900; }
            }
        }
        if (config.repair) {
            for (const building of getBuildingsForPlayer(unit.player)) {
                if (getBuildingBoundaryDistance(unit.x, unit.y, building) > config.aura) continue;
                if (building.underConstruction) building.construction.timeRemaining = Math.max(1, building.construction.timeRemaining - 500 * step);
                else if (building.health < building.maxHealth) building.health = Math.min(building.maxHealth, building.health + config.repair * step);
            }
        }
    }
}

if (typeof module !== 'undefined') module.exports = { CIVILIZATIONS, CIVILIZATION_UPGRADES };
