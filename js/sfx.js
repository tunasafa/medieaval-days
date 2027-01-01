// One Web Audio mixer per browser. The simulation owns events, each player's
// browser owns the mix, the active speaker and the response to local orders.
// Sounds of the world (blows, tools, animals, collapses) are placed where they
// happen: loud in the middle of the view, fading past its edges, panned left or right.
const SFX = (() => {
    const defaults = { effects:55, alerts:72, voices:82, ambience:50 };
    const storageKey = 'medieval-days.sound.v1';
    const levels = { ...defaults };
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        for (const bus of Object.keys(defaults)) {
            if (Number.isFinite(saved?.[bus])) levels[bus] = Math.max(0, Math.min(100, saved[bus]));
        }
    } catch { /* Storage is optional in private windows. */ }

    let ctx, output, enabled = true;
    const mixers = {};
    const banks = new Map();
    const families = new Map();
    const cooldowns = new Map();
    const turns = new Map();
    const active = { voices:null, alerts:null };
    const pending = { voices:null, alerts:null };
    const foley = ['battle','work','wild','omens'];
    const ready = {
        villager:'worker', priest:'priest', militia:'infantry', warrior:'infantry', axeman:'infantry',
        archer:'ranged', crossbowman:'ranged', catapult:'catapult', ballista:'ballista',
        cavalry:'rider', elite:'infantry', vehicle:'ballista', warship:'warship', transportSmall:'transport', transportLarge:'transport', fishingBoat:'fishing'
    };
    const priorities = {
        victory:5, defeat:5, base:4, attack:3, wave:2, loss:2, age:2, research:2, warship:2,
        storm:3, curse:3, drought:2, blessing:1,
        catapult:2, ballista:2, transport:1, fishing:1, worker:1, infantry:1, ranged:1, rider:1, priest:1, complete:1
    };
    // Calls each people sounds on instruments of its own (scripts/audio/calls.py), and how many
    // ways its herald has of saying what happened. The rest of the cues are shared.
    const calls = { attack:2, base:2, wave:2, loss:1, research:1, age:1, victory:1, defeat:1, storm:1, drought:1, curse:1, complete:0, blessing:0 };
    const notices = { attack:'Your forces are under attack!', base:'Your settlement is under attack!' };
    // How many takes each line has; a line with one take has no number.
    const takes = { select:4, move:3, attack:3, annoyed:3, wood:2, stone:2, gold:2, food:2, build:2 };
    const riderTakes = { select:2, move:2, attack:2 };
    const priestTakes = { select:3, move:2, attack:1, pray:1 };
    let nextEvent = 0, lastReceived = 0;
    const guestEvents = [];
    let blockedUntil = 0, lastFight = -1e9;
    let clicks = { id:null, at:0, count:0 };
    let playing = 0;
    const counts = {};

    function ensureContext() {
        try {
            if (!ctx) {
                const Audio = window.AudioContext || window.webkitAudioContext;
                if (!Audio) return false;
                // Every clip is recorded at 24 kHz: a matching context keeps decoded
                // sound at half the memory of the usual 48 kHz.
                try { ctx = new Audio({ sampleRate:24000, latencyHint:'interactive' }); }
                catch { ctx = new Audio(); }
                output = ctx.createGain();
                output.gain.value = enabled ? .83 : 0;
                output.connect(ctx.destination);
                for (const [bus,value] of Object.entries(levels)) {
                    const gain = ctx.createGain();
                    gain.gain.value = value/100;
                    gain.connect(output);
                    mixers[bus] = gain;
                }
            }
            if (ctx.state === 'suspended' && window.navigator?.userActivation?.isActive) {
                ctx.resume().catch(()=>{});
            }
            return true;
        } catch { return false; }
    }

    function localArmy() {
        const owner = getLocalPlayerId();
        const army = gameState.civilizations?.[owner] || gameState.soloCivilizations?.[owner];
        if (typeof LAN_RULES !== 'undefined' && LAN_RULES.isCivilization(army)) return army;
        return owner === 'player2' ? 'emirate' : 'kingdom';
    }

    async function fetchAudio(path) {
        const response = await fetch(path);
        if (!response.ok) throw new Error('Audio request failed ('+response.status+')');
        return ctx.decodeAudioData(await response.arrayBuffer());
    }

    function load(name) {
        if (banks.has(name)) return banks.get(name);
        if (!ensureContext() || typeof fetch === 'undefined') return Promise.resolve(null);
        const json = async () => {
            const response = await fetch('assets/audio/'+name+'.json');
            if (!response.ok) throw new Error('Audio request failed ('+response.status+')');
            return response.json();
        };
        const job = Promise.all([fetchAudio('assets/audio/'+name+'.mp3'),json()]).then(([buffer,cues])=>{
            if (foley.includes(name)) {
                // 'clash.0' ... 'clash.7' become one family; a sound picks among its takes.
                for (const key of Object.keys(cues)) {
                    const family = key.replace(/\.\d+$/,'');
                    if (!families.has(family)) families.set(family,{ bank:{buffer,cues}, keys:[], last:-1, playing:0 });
                    families.get(family).keys.push(key);
                }
            }
            return {buffer,cues};
        }).catch(error=>{
            console.warn('Could not load game audio',name,error);
            return null;
        });
        banks.set(name,job);
        return job;
    }

    function prepare() {
        cooldowns.clear();
        turns.clear();
        guestEvents.length = 0;
        nextEvent = lastReceived = blockedUntil = 0;
        clicks = { id:null, at:0, count:0 };
        for (const bus of Object.keys(active)) stop(bus);
        for (const name of foley) load(name);
        return Promise.all([load('signals'),load(localArmy()),load(localArmy()+'-calls')]);
    }

    function allow(key, ms) {
        const now = performance.now();
        if (now < (cooldowns.get(key) ?? 0)) return false;
        cooldowns.set(key,now+ms);
        return true;
    }

    function stop(bus) {
        pending[bus] = null;
        const old = active[bus];
        active[bus] = null;
        if (old?.node) {
            old.gain.gain.setTargetAtTime(0,ctx.currentTime,.008);
            old.node.stop(ctx.currentTime+.035);
        }
    }

    function finish(request) {
        const bus = request.bus;
        if (active[bus] !== request) return;
        active[bus] = null;
        if (request.then && performance.now()<request.expires+4000) submit({ ...request.then, urgent:true, expires:performance.now()+900 });
        const next = pending[bus];
        pending[bus] = null;
        if (!next || performance.now()>=next.expires) return;
        if (next.gap) setTimeout(()=>submit(next),next.gap);
        else submit(next);
    }

    async function start(request) {
        const { bus, name, bank, volume } = request;
        const audio = await load(bank);
        if (bus!=='effects' && active[bus]!==request) return;
        const clip = audio?.cues[name];
        if (!clip || !enabled || !levels[bus] || ctx.state!=='running' || performance.now()>request.expires) {
            finish(request);
            return;
        }
        const node = ctx.createBufferSource();
        const gain = ctx.createGain();
        request.node = node;
        request.gain = gain;
        node.buffer = audio.buffer;
        gain.gain.value = volume;
        node.connect(gain);
        gain.connect(mixers[bus]);
        node.onended = () => {
            node.disconnect();
            gain.disconnect();
            finish(request);
        };
        node.start(ctx.currentTime,clip[0],clip[1]);
    }

    // One speaker and one notification at a time. Only one follow-up can wait
    // on each channel, so an old order can never turn into a long speech queue.
    function submit(request) {
        const { bus, priority } = request;
        if (!enabled || !levels[bus] || !ensureContext() || ctx.state!=='running') return;
        if (bus==='voices' && !request.urgent && performance.now()<blockedUntil) return;
        if (bus!=='effects') {
            if (active[bus]) {
                if (priority>=3 && priority>active[bus].priority) stop(bus);
                else {
                    if (priority>=(pending[bus]?.priority || 0)) pending[bus]=request;
                    return;
                }
            }
            active[bus]=request;
        }
        start(request);
    }

    function effect(name, volume=.45, interval=110) {
        if (!allow('fx/'+name,interval)) return;
        submit({bus:'effects',bank:'signals',name,volume,expires:performance.now()+350});
    }

    // Where a point sits in the view: 1 in the middle, 0 well past the edge.
    function hearing(x, y) {
        const camera = gameState.camera;
        if (!camera || !Number.isFinite(x) || !Number.isFinite(y) || typeof GAME_CONFIG === 'undefined') return { gain:1, pan:0 };
        const zoom = gameState.zoomLevel || 1, view = GAME_CONFIG.battlefieldView || {};
        const halfWidth = GAME_CONFIG.canvas.width/(2*zoom), halfHeight = GAME_CONFIG.canvas.height/(2*zoom);
        const dx = x-(camera.x+halfWidth), dy = y-(camera.y+halfHeight);
        const yaw = (view.heading ?? 45)*Math.PI/180, pitch = (view.elevation ?? 42)*Math.PI/180;
        const across = dx*Math.cos(yaw)-dy*Math.sin(yaw), along = dx*Math.sin(yaw)+dy*Math.cos(yaw);
        const out = Math.max(Math.abs(across)/halfWidth, Math.abs(along)/(halfHeight/Math.sin(pitch)));
        return { gain: out<.8 ? 1 : Math.max(0,1-(out-.8)/.9), pan: Math.max(-1,Math.min(1,across/halfWidth))*.7 };
    }

    const fights = { clash:1, flesh:1.2, bow:.6, crossbow:.6, launch:1.5, smash:1.5, death:1 };

    // A sound of the world at (x, y). Busy scenes keep to a few voices per sound.
    function at(name, x, y, volume=.5, { gap=45, voices=3, spread=.1, skip=0, take=null, hunt=false, rate=1 } = {}) {
        if (!enabled || !levels.effects || !ensureContext() || ctx.state!=='running') return false;
        const family = families.get(name);
        if (!family) return false;
        const place = hearing(x,y);
        if (place.gain<.04) return false;
        if (fights[name] && !hunt && place.gain>.3) {
            lastFight = performance.now();
            if (typeof Music !== 'undefined') Music.combat(fights[name]);
        }
        if (playing>=18 || family.playing>=voices || !allow('at/'+name,gap)) return false;
        const { keys, bank } = family;
        let pick = take!==null ? Math.max(0,keys.indexOf(name+'.'+take)) : Math.floor(Math.random()*keys.length);
        if (take===null && keys.length>1 && pick===family.last) pick = (pick+1)%keys.length;
        family.last = pick;
        const clip = bank.cues[keys[pick]];
        const node = ctx.createBufferSource(), gain = ctx.createGain();
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        node.buffer = bank.buffer;
        node.playbackRate.value = rate*(1+(Math.random()-.5)*spread);
        gain.gain.value = volume*place.gain;
        node.connect(gain);
        if (pan) { pan.pan.value = place.pan; gain.connect(pan); pan.connect(mixers.effects); }
        else gain.connect(mixers.effects);
        playing++; family.playing++;
        counts[name] = (counts[name] || 0)+1;
        node.onended = () => {
            playing--; family.playing--;
            node.disconnect(); gain.disconnect(); pan?.disconnect();
        };
        node.start(ctx.currentTime,clip[0]+skip,clip[1]-skip);
        return true;
    }

    const centre = thing => thing ? [thing.x+(thing.width || 0)/2, thing.y+(thing.height || 0)/2] : [NaN,NaN];
    // What each kind of game sounds like: a family of real recordings and how fast
    // to play it, so a chamois sounds lighter than an ibex and a muskox deeper than a bison.
    const voiceOf = {
        snowBear:['bear',.92], brownBear:['bear',1], boar:['boar',1],
        bison:['bison',1], aurochs:['bison',1.06], buffalo:['bison',1.14], muskox:['bison',.9],
        deer:['stag',1], wapiti:['bugle',1], moose:['moose',1], reindeer:['reindeer',1],
        goat:['goat',1], ibex:['goat',.88], chamois:['goat',1.12], bighorn:['sheep',.86], mouflon:['sheep',.96],
        peafowl:['peafowl',1], junglefowl:['junglefowl',1], capercaillie:['capercaillie',1], ostrich:['ostrich',1],
        gazelle:['gazelle',1], tortoise:['tortoise',1], wildHorse:['horse',1], pheasant:['pheasant',1]
    };
    const cry = (species,x,y,volume,options) => {
        const [name,rate] = voiceOf[species] || ['goat',1];
        return at(name,x,y,volume,{ ...options, rate });
    };
    const isGame = unit => !!unit && (unit.player==='wild' || (typeof GAME_CONFIG!=='undefined' && !!GAME_CONFIG.wildlife?.[unit.type]));

    function announce(name) {
        if (!Object.hasOwn(priorities,name)) return;
        const priority = priorities[name];
        if (notices[name] && typeof showNotification === 'function') showNotification(notices[name],true);
        if (priority>=3 && enabled && levels.alerts) {
            stop('voices');
            blockedUntil = performance.now()+(priority===5 ? 2800 : 1350);
        }
        call(name,localArmy(),priority);
    }

    // The call itself, and then the herald's word on it in the people's own way of speaking.
    function call(name, army, priority=priorities[name]) {
        const own = Object.hasOwn(calls,name), ways = own ? calls[name] : 0;
        const turn = turns.get('herald.'+name) ?? 0;
        if (ways) turns.set('herald.'+name,(turn+1)%ways);
        const herald = 'herald.'+name+(ways>1 ? '.'+turn : '');
        submit({bus:'alerts',bank:own ? army+'-calls' : 'signals',name,priority,volume:priority>=3 ? .95 : .72,
            expires:performance.now()+2600, then:ways ? {bus:'voices',bank:army,name:herald,priority:Math.max(2,priority),volume:.96} : null});
    }

    // Player two receives only short cue IDs about their own events. A small
    // replay window survives dropped/coalesced snapshots without replaying audio.
    function signal(owner,name) {
        if (!Object.hasOwn(priorities,name)) return;
        const local = owner===getLocalPlayerId();
        if (!local && !(owner==='player2' && typeof Multiplayer!=='undefined' && Multiplayer.isHost)) return;
        const delay = name==='base' ? 10000 : name==='attack' ? 12000 : name==='storm' || name==='curse' || name==='drought' ? 4000 : name==='loss' ? 2500 : 950;
        if (!allow(owner+'/'+name,delay)) return;
        if (name==='base') {
            const key = owner+'/attack';
            cooldowns.set(key,Math.max(cooldowns.get(key) || 0,performance.now()+6000));
        }
        if (name==='attack' || name==='base') lastFight = performance.now();
        if (local) announce(name);
        else {
            guestEvents.push({id:++nextEvent,name,time:performance.now()});
            if (guestEvents.length>12) guestEvents.shift();
        }
    }

    function guestSounds() {
        const cutoff = performance.now()-1800;
        while (guestEvents.length && guestEvents[0].time<cutoff) guestEvents.shift();
        return guestEvents.length ? guestEvents.map(({id,name})=>[id,name]) : undefined;
    }

    function receive(sounds) {
        if (!Array.isArray(sounds)) return;
        for (const event of sounds) {
            if (!Array.isArray(event)) continue;
            const [id,name] = event;
            if (!Number.isSafeInteger(id) || id<=lastReceived || !Object.hasOwn(priorities,name)) continue;
            lastReceived = id;
            announce(name);
        }
    }

    // Lines are taken in turn, so the same reply never comes twice running.
    function line(role, action) {
        const count = (role==='rider' ? riderTakes : role==='priest' ? priestTakes : takes)[action];
        if (role==='crew' || !(count>1) || (role!=='worker' && ['wood','stone','gold','food','build'].includes(action))) return role+'.'+action;
        const key = role+'.'+action, turn = turns.get(key) ?? 0;
        turns.set(key,(turn+1)%count);
        return key+'.'+turn;
    }

    function roleOf(unit) {
        const role = ready[unit.type];
        return role==='catapult' || role==='ballista' ? 'crew' : role;
    }

    function speak(action, units=gameState.selectedUnits) {
        const owned = units.filter(unit=>unit.player===getLocalPlayerId() && unit.health>0 &&
            unit.state!=='embarked' && unit.state!=='garrisoned');
        const worker = owned.find(unit=>unit.type==='villager');
        const work = ['wood','stone','gold','food','build','hunt'].includes(action);
        const soldier = owned.find(unit=>['infantry','ranged','catapult','ballista','rider'].includes(ready[unit.type]));
        const priest = owned.find(unit=>unit.type==='priest');
        const unit = work && worker ? worker : action==='pray' ? priest : soldier || worker || priest;
        if (!unit) {
            if (owned.length) effect('ship',.53,400);
            return;
        }
        if (work && !worker) action = action==='hunt' ? 'attack' : 'move';
        const role = roleOf(unit);
        if (role==='crew' && !['select','move','attack'].includes(action)) action='move';
        if (role==='rider' && !riderTakes[action] || role==='priest' && !priestTakes[action]) action='move';
        if (action==='select') {
            // Clicking the same unit over and over wears its patience.
            const now = performance.now();
            clicks = clicks.id===unit.id && now-clicks.at<1600 ? { id:unit.id, at:now, count:clicks.count+1 } : { id:unit.id, at:now, count:1 };
            if (clicks.count>=5 && takes.annoyed && !['crew','rider','priest'].includes(role)) {
                clicks.count = 0;
                action = 'annoyed';
            }
        }
        if (!allow('voice/'+action,action==='select' ? 630 : 500)) return;
        submit({bus:'voices',bank:localArmy(),name:line(role,action),priority:action==='select' ? 1 : 2,
            volume:.94,expires:performance.now()+(action==='select' ? 520 : action==='annoyed' ? 900 : 1650)});
    }

    // A unit says a line of its own accord: when trained, or when a job is done.
    function remark(unit, action) {
        if (!unit || unit.player!==getLocalPlayerId() || !levels.voices) return false;
        const role = roleOf(unit);
        if (!role || !['worker','infantry','ranged','rider','priest'].includes(role)) return false;
        if (!allow('remark/'+role+'/'+action,action==='trained' ? 2500 : 4000)) return true;
        submit({bus:'voices',bank:localArmy(),name:role+'.'+action,priority:1,volume:.86,expires:performance.now()+2500});
        return true;
    }

    // Now and then, while nothing is fighting, two of your people pass the time.
    let lastChat = 0, chatTurn = Math.floor(Math.random()*4);
    function chatter(now=performance.now()) {
        if (!enabled || !levels.voices || !ctx || ctx.state!=='running' || gameState.gameOver) return;
        if (now-lastChat<55000 || now-lastFight<25000 || active.voices || active.alerts) return;
        const all = typeof getAllUnits==='function' ? getAllUnits() : gameState.units || [];
        const own = all.filter(unit=>unit.player===getLocalPlayerId() && unit.health>0 && hearing(unit.x,unit.y).gain>.6);
        if (!own.some(unit=>unit.type==='villager') || own.length<2) return;
        lastChat = now;
        counts.chat = (counts.chat || 0)+1;
        const n = chatTurn++%4, bank = localArmy();
        submit({bus:'voices',bank,name:'chat.'+n+'.a',priority:1,volume:.8,expires:now+2000});
        if (active.voices?.name==='chat.'+n+'.a') pending.voices = {bus:'voices',bank,name:'chat.'+n+'.b',priority:1,volume:.8,expires:now+9000,gap:350};
    }

    // Ambience: a bed of looping recordings for each map. Layers marked `near` follow
    // the view: water rises as rivers, lakes or sea fill the screen, wind in the
    // branches over woods, the roar by the waterfall and the steam by the crater.
    const scenes = {
        // Green pastures: birdsong, the river and leaves in the woods.
        'river-valley': { meadow:.45, river:{ base:.03, near:'water', top:.55 }, trees:{ base:0, near:'trees', top:.3 } },
        // Hot dry wind ringing off the canyon walls; the river far down the gorge.
        'red-canyon': { canyon:.55, river:{ base:0, near:'water', top:.35 } },
        // A gale over snow, whistling over the ridges.
        'frost-peaks': { blizzard:.6, river:{ base:0, near:'water', top:.2 } },
        // Waves on the beaches and a sea breeze over the grass.
        'emerald-isles': { surf:{ base:.16, near:'water', top:.6 }, breeze:.2 },
        // Wind and blowing sand, and nothing else.
        'dune-sea': { sand:.55 },
        // Rain, dripping trees and frogs by the water.
        'blackwood-moor': { rain:.4, trees:{ base:.08, near:'trees', top:.38 }, frogs:{ base:.06, near:'water', top:.45 } },
        // A mountain stream on the plateau, and the roar of the fall when it is near.
        'great-waterfall': { brook:.32, meadow:.12, river:{ base:.03, near:'water', top:.35 }, falls:{ base:.08, near:'falls', top:1 } },
        // Heavy ashen wind, the mountain's rumble, and steam, mud and fire by the crater.
        volcano: { ash:.3, lava:{ base:.14, near:'vents', top:.85 }, steam:{ base:.04, near:'vents', top:.5 },
            mud:{ base:0, near:'vents', top:.4 }, fire:{ base:0, near:'vents', top:.38 } },
        // Water welling up through old stone, birds in the warm air, still canals.
        'sunken-ruins': { springs:.45, river:{ base:.02, near:'water', top:.22 } },
        // Fallen leaves stirring, the river, and wind high in the trees.
        'autumn-forest': { autumn:.42, trees:{ base:.06, near:'trees', top:.4 }, river:{ base:.02, near:'water', top:.4 } },
        // Swell breaking under the cliffs and a cold wind off the sea.
        fjords: { cliffs:{ base:.1, near:'water', top:.55 }, gale:.3, trees:{ base:0, near:'trees', top:.25 } },
        mediterranean: { shore:{ base:.16, near:'water', top:.62 }, trees:{ base:0, near:'trees', top:.18 } }
    };
    // Wild voices and weather heard now and then from somewhere in the view.
    const wilds = {
        'river-valley': ['geese','crane'], 'red-canyon': ['coyote','raven','rattle'], 'frost-peaks': ['wolf','raven'],
        'emerald-isles': ['gull','gull','geese'], 'dune-sea': ['rattle'], 'blackwood-moor': ['raven','wolf','fox','thunder'],
        'great-waterfall': ['crane','raven'], volcano: ['thunder','raven','tremor','tremor'], 'sunken-ruins': ['crane'],
        'autumn-forest': ['woodpecker','raven','geese'], fjords: ['loon','gull','raven'], mediterranean: ['gull','donkey','gull']
    };
    let bed = [], sceneName = null, beat = null, nextCall = 0, nextAnimal = 0, loopIndex = null;

    function quiet() {
        for (const layer of bed) {
            try {
                layer.gain.gain.setTargetAtTime(0,ctx.currentTime,.4);
                layer.node.stop(ctx.currentTime+2);
            } catch { /* already stopped */ }
        }
        bed = [];
        for (const spec of Object.values(passing)) spec.asked = null;
        if (beat) clearInterval(beat);
        beat = null;
    }

    async function fetchLayer(name, spec, index) {
        const buffer = await fetchAudio('assets/audio/ambience/'+name+'.mp3');
        return { name, spec: typeof spec==='number' ? { base:spec } : spec, buffer, loop:index[name] };
    }

    function lay(layer, bus) {
        const node = ctx.createBufferSource(), gain = ctx.createGain();
        node.buffer = layer.buffer;
        node.loop = true;
        node.loopStart = layer.loop[0];
        node.loopEnd = layer.loop[0]+layer.loop[1];
        gain.gain.value = 0;
        node.connect(gain);
        gain.connect(mixers[bus]);
        node.start(ctx.currentTime,layer.loop[0]+Math.random()*layer.loop[1]*.9);
        bed.push({ ...layer, node, gain });
    }

    // Beds that come and go with a disaster, fetched the first time one is in sight.
    const passing = { rain:{ near:'storm', top:.75 }, gale:{ near:'storm', top:.6 }, parched:{ near:'drought', top:.5 }, fire:{ near:'blaze', top:.6 } };
    async function pass(name, map) {
        const spec = passing[name];
        spec.asked = map;
        try {
            const index = await loopIndex, layer = await fetchLayer(name,{ base:0, near:spec.near, top:spec.top },index);
            if (sceneName===map && spec.asked===map) lay({ ...layer, passing:true },'effects');
        } catch (error) { console.warn('Could not load a sound',name,error); }
    }

    async function scene(map) {
        if (map===sceneName) return;
        sceneName = map;
        if (!ensureContext() || typeof fetch === 'undefined') return;
        quiet();
        const plan = scenes[map];
        if (!plan) return;
        try {
            loopIndex ??= fetch('assets/audio/ambience/index.json').then(response=>response.json());
            const index = await loopIndex;
            const layers = await Promise.all(Object.entries(plan).map(([name,spec])=>fetchLayer(name,spec,index)));
            if (sceneName!==map) return;
            for (const layer of layers) lay(layer,'ambience');
            mix(true);
            beat = setInterval(mix,300);
        } catch (error) {
            console.warn('Could not load ambience',map,error);
        }
    }

    // How much of the view is water, or wooded: a coarse grid of samples across it.
    function cover(kind) {
        const view = gameState.camera;
        if (!view || typeof GAME_CONFIG==='undefined') return 0;
        const zoom = gameState.zoomLevel || 1, width = GAME_CONFIG.canvas.width/zoom, height = GAME_CONFIG.canvas.height/zoom;
        if (kind==='water') {
            if (typeof tilemap==='undefined' || !tilemap?.isWater) return 0;
            let wet = 0;
            for (let i = 0; i<6; i++) for (let j = 0; j<4; j++) if (tilemap.isWater(view.x+width*(i+.5)/6,view.y+height*(j+.5)/4)) wet++;
            return Math.min(1,wet/24*2.2);
        }
        let trees = 0;
        for (const thing of gameState.worldObjects || []) {
            if (thing.resourceType==='wood' && thing.amount>0 && thing.x>view.x && thing.x<view.x+width && thing.y>view.y && thing.y<view.y+height) trees++;
        }
        return Math.min(1,trees/14);
    }

    // The disasters in view, from 0 to 1.
    const people = () => typeof getAllUnits==='function' ? getAllUnits() : [];
    const isFlesh = unit => unit.health>0 && ready[unit.type] && !['catapult','ballista','warship','transport','fishing'].includes(ready[unit.type]) &&
        (typeof isUnitOnBattlefield==='undefined' || isUnitOnBattlefield(unit)) && (typeof canPlayerSeeEntity==='undefined' || canPlayerSeeEntity(unit));
    const disasters = {
        storm: ()=>Math.max(0,...(gameState.storms || []).map(storm=>hearing(storm.x,storm.y).gain*(storm.broke==null ? .5 : Storms.isBreaking(storm) ? 1 : .25))),
        drought: ()=>{
            const view = gameState.camera;
            if (!gameState.droughts?.length || !view) return 0;
            const width = GAME_CONFIG.canvas.width/(gameState.zoomLevel || 1), height = GAME_CONFIG.canvas.height/(gameState.zoomLevel || 1);
            let dry = 0;
            for (let i = 0; i<4; i++) for (let j = 0; j<3; j++) dry += Droughts.at(view.x+width*(i+.5)/4,view.y+height*(j+.5)/3);
            return Math.min(1,dry/12*1.5);
        },
        // Buildings so battered that they burn.
        blaze: ()=>{
            if (typeof getAllBuildings==='undefined') return 0;
            let heat = 0;
            for (const building of getAllBuildings()) {
                if (!(building.health>0) || building.underConstruction || building.type==='farm') continue;
                const wear = 1-building.health/(building.maxHealth || building.health);
                if (wear<.35) continue;
                const near = hearing(...centre(building)).gain;
                if (near && (typeof canPlayerSeeEntity==='undefined' || canPlayerSeeEntity(building,false))) heat += near*wear;
            }
            return Math.min(1,heat*.7);
        }
    };

    // What a disaster does to the living: people cry out round a bolt, cough on dry land,
    // snore under the Leaden Sleep; worms gnaw in cursed timber and the parched ground splits.
    const pick = list => list[Math.floor(Math.random()*list.length)];
    let nextCough = 0, nextSnore = 0, nextGnaw = 0, nextSplit = 0;
    function suffer(time) {
        if (typeof GAME_CONFIG==='undefined') return;
        const near = thing => hearing(...(thing.width ? centre(thing) : [thing.x,thing.y])).gain>.5;
        if (gameState.droughts?.length && time>nextCough) {
            nextCough = time+1800+Math.random()*3200;
            const dry = people().filter(unit=>isFlesh(unit) && near(unit) && getCivilizationId(unit.player)!=='emirate' && Droughts.at(unit.x,unit.y)>.3);
            if (dry.length) { const one = pick(dry); at('cough',one.x,one.y,.3,{ gap:900, voices:2 }); }
        }
        if (gameState.droughts?.length && time>nextSplit) {
            nextSplit = time+3500+Math.random()*5000;
            const view = gameState.camera, zoom = gameState.zoomLevel || 1;
            const x = view.x+GAME_CONFIG.canvas.width/zoom*Math.random(), y = view.y+GAME_CONFIG.canvas.height/zoom*Math.random();
            if (Droughts.at(x,y)>.3) at('parch',x,y,.26,{ gap:1500, voices:1 });
        }
        if (typeof Witch==='undefined') return;
        if (time>nextSnore) {
            nextSnore = time+900;
            const asleep = people().filter(unit=>unit.curse && isFlesh(unit) && Witch.isAsleep(unit) && near(unit));
            if (asleep.length) { const one = pick(asleep); at('snore',one.x,one.y,.34,{ gap:900, voices:3, spread:.3 }); }
        }
        if (time>nextGnaw) {
            nextGnaw = time+2600;
            const eaten = (typeof getAllBuildings==='function' ? getAllBuildings() : []).filter(building=>building.curse && building.health>0 && Witch.marks(building).includes('worm') && near(building));
            if (eaten.length) at('gnaw',...centre(pick(eaten)),.36,{ gap:2000, voices:2 });
        }
    }

    // Everyone close to a bolt cries out, a moment after the flash; so do beasts.
    function startle(x, y) {
        if (typeof getNearbyUnits!=='function') return;
        const crowd = getNearbyUnits({x,y},300).filter(isFlesh).length;
        if (crowd) setTimeout(()=>at('panic',x,y,Math.min(.5,.2+crowd*.04),{ gap:1500, voices:2 }),260);
        const beast = (gameState.wildlife || []).find(animal=>animal.health>0 && Math.hypot(animal.x-x,animal.y-y)<420);
        if (beast) setTimeout(()=>cry(beast.type,beast.x,beast.y,.45,{ gap:1200, voices:2 }),340);
    }

    function nearness(kind) {
        if (disasters[kind]) return disasters[kind]();
        if (kind==='water' || kind==='trees') return cover(kind);
        const points = typeof Terrain!=='undefined' && Terrain.active?.() ? Terrain.data?.[kind] : null;
        let best = 0;
        for (const point of points || []) best = Math.max(best,hearing(point.x,point.y).gain);
        return best;
    }

    function mix(now) {
        if (!ctx || !bed.length) return;
        const near = {};
        for (const layer of bed) {
            const { base, near:kind, top } = layer.spec;
            let level = base;
            if (kind) level = base+(top-base)*(near[kind] ??= nearness(kind));
            layer.gain.gain.setTargetAtTime(level*.9,ctx.currentTime,now===true ? 1.5 : .5);
        }
        const time = performance.now();
        for (const [name,spec] of Object.entries(passing)) if (spec.asked!==sceneName && (near[spec.near] ??= nearness(spec.near))>.02) pass(name,sceneName);
        suffer(time);
        const view = gameState.camera, zoom = gameState.zoomLevel || 1;
        if (wilds[sceneName] && time>nextCall && view && typeof GAME_CONFIG!=='undefined') {
            nextCall = time+14000+Math.random()*24000;
            const list = wilds[sceneName], name = list[Math.floor(Math.random()*list.length)];
            const x = view.x+GAME_CONFIG.canvas.width/(2*zoom)*(Math.random()*1.6+.2), y = view.y+GAME_CONFIG.canvas.height/(2*zoom)*(Math.random()*1.6+.2);
            at(name,x,y,.2,{ gap:4000, voices:1 });
        }
        // Now and then a beast in sight calls out.
        if (time>nextAnimal && view && typeof GAME_CONFIG!=='undefined') {
            nextAnimal = time+7000+Math.random()*13000;
            const width = GAME_CONFIG.canvas.width/zoom, height = GAME_CONFIG.canvas.height/zoom;
            const seen = (gameState.wildlife || []).filter(animal=>animal.health>0 && animal.x>view.x && animal.x<view.x+width && animal.y>view.y && animal.y<view.y+height
                && (typeof FogOfWar==='undefined' || !FogOfWar.isVisible || FogOfWar.isVisible(animal.x,animal.y)));
            const animal = seen[Math.floor(Math.random()*seen.length)];
            if (animal) cry(animal.type,animal.x,animal.y,.3,{ gap:3000, voices:1 });
        }
        chatter(time);
    }

    function setLevel(bus,value) {
        if (!Object.hasOwn(levels,bus) || !Number.isFinite(value)) return;
        levels[bus] = Math.max(0,Math.min(100,value));
        if (mixers[bus]) mixers[bus].gain.setTargetAtTime(levels[bus]/100,ctx.currentTime,.01);
        if (levels[bus]===0 && (bus==='voices' || bus==='alerts')) stop(bus);
        try { localStorage.setItem(storageKey,JSON.stringify(levels)); } catch {}
    }

    let previewIndex = 0, previewWorld = 0, previewCall = 0;
    function preview(bus, army) {
        if (!ensureContext()) return;
        const play = () => {
            if (bus==='effects') {
                for (const name of foley) load(name);
                const sounds = ['clash','chop','hammer','mine','collapse','bow'];
                if (!at(sounds[previewWorld++ % sounds.length],NaN,NaN,.8,{gap:0,voices:4})) effect('foundation',.85);
            }
            else if (bus==='alerts') {
                const names = ['attack','age','base','storm','research','victory'];
                stop('alerts'); stop('voices');
                call(names[previewCall++ % names.length],LAN_RULES.isCivilization(army) ? army : localArmy());
            }
            else if (bus==='ambience') {
                const map = gameState.waterLayout || 'river-valley';
                if (sceneName===map) { sceneName=null; quiet(); }
                else scene(map);
            }
            else if (bus==='voices') {
                const bank = LAN_RULES.isCivilization(army) ? army : localArmy();
                const names = ['infantry.attack.0','worker.select.0','ranged.move.1','crew.select','rider.attack.0','priest.select.0','herald.attack.0','chat.0.a','worker.annoyed.1'];
                const name = names[previewIndex++ % names.length];
                stop('voices');
                submit({bus,bank,name,priority:1,volume:.94,expires:performance.now()+2400});
            }
        };
        if (ctx.state==='running') play();
        else ctx.resume().then(play).catch(()=>{});
    }

    if (typeof document !== 'undefined') {
        const unlock = () => { if (ensureContext()) load('signals'); };
        document.addEventListener('pointerdown',unlock,{capture:true});
        document.addEventListener('keydown',unlock,{capture:true});
        document.addEventListener('click',event=>{
            if (event.target.closest?.('button, .building, .unit-card, .menu-option') &&
                !event.target.closest('[data-sound-preview]')) effect('click',.34);
        });
        document.addEventListener('DOMContentLoaded',()=>{
            const army = document.getElementById('voice-preview');
            if (army) {
                for (const [id,civ] of Object.entries(LAN_RULES.civilizations)) {
                    army.add(new Option(civ.name,id));
                }
                army.addEventListener('change',()=>{ previewIndex=previewCall=0; });
            }
            for (const bus of Object.keys(levels)) {
                const slider = document.getElementById('sound-'+bus);
                const button = document.querySelector('[data-sound-preview="'+bus+'"]');
                if (!slider || !button) continue;
                slider.value = levels[bus];
                button.disabled = !levels[bus];
                slider.addEventListener('input',()=>{
                    setLevel(bus,slider.valueAsNumber);
                    button.disabled = !levels[bus];
                });
                button.addEventListener('click',()=>preview(bus,army?.value));
            }
        });
    }

    return {
        ensureContext,prepare,signal,guestSounds,receive,speak,setLevel,preview,at,scene,chatter,suffer,
        // For checks and the console: what is loaded and playing.
        state: ()=>({ context:ctx?.state, rate:ctx?.sampleRate, banks:[...banks.keys()], families:families.size,
            ambience:bed.map(layer=>layer.name+' '+layer.gain.gain.value.toFixed(2)), playing, scene:sceneName, counts:{...counts} }),
        setEnabled(value) {
            enabled=!!value;
            if (output) output.gain.setTargetAtTime(enabled ? .83 : 0,ctx.currentTime,.01);
            if (!enabled) { stop('voices'); stop('alerts'); }
        },
        play: name=>effect(name,.33),
        // Blows and shots, heard where they land.
        swordHit: (unit,target)=>{
            const [x,y] = centre(target || unit);
            if (!at(target?.width ? 'smash' : Math.random()<.6 ? 'clash' : 'flesh',x,y,.5,{gap:60})) effect('sword',.32,160);
        },
        arrowFire: unit=>{
            const [x,y] = centre(unit);
            if (!at(unit?.type==='crossbowman' ? 'crossbow' : 'bow',x,y,.42,{gap:70})) effect('arrowFire',.3,145);
        },
        arrowHit: (x,y)=>{ if (!at('arrowHit',x,y,.3,{gap:70})) effect('arrow',.28,110); },
        siegeFire: unit=>{ const [x,y] = centre(unit); if (!at('launch',x,y,.62,{gap:250})) effect('siegeFire',.49,280); },
        // The same field recording near and far: whole and slow for the roll, quick for the crack.
        thunder: (x,y)=>{ at('thunder',x,y,.95,{gap:380,voices:3,rate:1.12}); at('smash',x,y,.4,{gap:200,voices:2,rate:1.5}); startle(x,y); },
        // A prayer or a bargain taking hold, heard where it falls.
        omen: (kind,x,y)=>{
            const name = { storm:'gather', drought:'parch', worm:'gnaw', blunt:'blunt', sleep:'sleep' }[kind];
            if (name) at(name,x,y,.6,{gap:900,voices:1,spread:0});
        },
        siegeHit: (x,y)=>{ if (!at('smash',x,y,.62,{gap:120})) effect('impact',.33,110); },
        resourceDeposit: (unit)=>{
            const [x,y] = centre(unit), goods = unit?.gatherType;
            if (!(goods && at('deposit.'+goods,x,y,.42,{gap:250,voices:2}))) effect('deposit',.28,680);
        },
        unitDeath: unit=>{
            const [x,y] = centre(unit);
            if (isGame(unit)) return cry(unit.type,x,y,.55,{gap:90});
            const sound = unit && /warship|transport|fishing/i.test(unit.type) ? 'sink' : 'death';
            if (!at(sound,x,y,.5,{gap:90})) effect('death',.33,300);
        },
        // A figure was hurt: a blow landing on a body, on timber, or a beast crying out.
        wound: (unit,x,y,kind)=>{
            if (kind==='wild') return cry(unit?.type,x,y,.45,{gap:700,voices:2});
            if (kind==='wood') return at('smash',x,y,.3,{gap:140,voices:2});
            at('flesh',x,y,.34,{gap:90});
            if (Math.random()<.3) at('hurt',x,y,.3,{gap:450,voices:1});
        },
        call: (species,x,y,volume=.4)=>cry(species,x,y,volume,{gap:900,voices:2}),
        // The strike of a tool or blade at the moment the animation lands it.
        strike: (kind,x,y,target)=>{
            if (kind==='swing') {
                at('swing',x,y,.26,{gap:70});
                if (!target || !Number.isFinite(target.x)) return;
                if (isGame(target)) at('flesh',x,y,.4,{gap:80,hunt:true});
                else at(target.width ? 'smash' : 'clash',x,y,.48,{gap:55});
                return;
            }
            if (kind==='stomp') return at('smash',x,y,.32,{gap:200,voices:2});
            if (kind==='mine' && target?.resourceType==='gold') kind='gold';
            const volume = { chop:.42, mine:.4, gold:.42, hammer:.4, reap:.28, butcher:.36, swing:.3 }[kind] ?? .35;
            at(kind,x,y,volume,{gap:kind==='swing' ? 80 : 110});
        },
        treeFall: (x,y)=>at('treeFall',x,y,.55,{gap:300,voices:2,skip:.4,spread:0}),
        collapse: (x,y,size=1)=>at('collapse',x,y,[.55,.75,.95][size] ?? .75,{gap:200,voices:2,take:size}),
        splash: (x,y)=>at('splash',x,y,.4,{gap:200,voices:2}),
        unitSelected: ()=>speak('select'),
        unitCommanded: ()=>effect('order',.48),
        buildingPlace: (building)=>{ const [x,y] = centre(building); if (!at('foundation',x,y,.62,{gap:280})) effect('foundation',.68,280); },
        unitTrained: unit=>{
            if (unit?.player===getLocalPlayerId() && enabled && remark(unit,'trained')) return;
            signal(unit.player,ready[unit.type]);
        },
        buildingDone: (owner,workers=[])=>{
            signal(owner,'complete');
            const worker = workers.find(unit=>unit?.type==='villager' && unit.player===getLocalPlayerId());
            if (worker) remark(worker,'done');
        },
        underAttack: target=>signal(target.player,target.width ? 'base' : 'attack')
    };
})();
if (typeof window !== 'undefined') window.SFX = SFX;
