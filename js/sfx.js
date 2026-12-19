// One Web Audio mixer per browser. The simulation owns events, each player's
// browser owns the mix, the active speaker and the response to local orders.
const SFX = (() => {
    const defaults = { effects:45, alerts:72, voices:82 };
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
    const cooldowns = new Map();
    const lastVariant = new Map();
    const active = { voices:null, alerts:null };
    const pending = { voices:null, alerts:null };
    const ready = {
        villager:'worker', militia:'infantry', warrior:'infantry', axeman:'infantry',
        archer:'ranged', crossbowman:'ranged', catapult:'catapult', ballista:'ballista',
        cavalry:'infantry', elite:'infantry', vehicle:'ballista', warship:'warship', transportSmall:'transport', transportLarge:'transport', fishingBoat:'fishing'
    };
    const priorities = {
        victory:5, defeat:5, base:4, attack:3, wave:2, loss:2, age:2, research:2, warship:2,
        catapult:2, ballista:2, transport:1, fishing:1, worker:1, infantry:1, ranged:1, complete:1
    };
    const notices = { attack:'Your forces are under attack!', base:'Your settlement is under attack!' };
    let nextEvent = 0, lastReceived = 0;
    const guestEvents = [];
    let blockedUntil = 0;

    function ensureContext() {
        try {
            if (!ctx) {
                const Audio = window.AudioContext || window.webkitAudioContext;
                if (!Audio) return false;
                ctx = new Audio();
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

    function load(name) {
        if (banks.has(name)) return banks.get(name);
        if (!ensureContext() || typeof fetch === 'undefined') return Promise.resolve(null);
        const get = async ext => {
            const response = await fetch('assets/audio/'+name+'.'+ext);
            if (!response.ok) throw new Error('Audio request failed ('+response.status+')');
            return ext==='json' ? response.json() : ctx.decodeAudioData(await response.arrayBuffer());
        };
        const job = Promise.all([get('mp3'),get('json')]).then(([buffer,cues])=>({buffer,cues}))
            .catch(error=>{
                console.warn('Could not load game audio',name,error);
                return null;
            });
        banks.set(name,job);
        return job;
    }

    function prepare() {
        cooldowns.clear();
        lastVariant.clear();
        guestEvents.length = 0;
        nextEvent = lastReceived = blockedUntil = 0;
        for (const bus of Object.keys(active)) stop(bus);
        return Promise.all([load('signals'),load(localArmy())]);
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
        const next = pending[bus];
        pending[bus] = null;
        if (next && performance.now()<next.expires) submit(next);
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
        if (bus==='voices' && performance.now()<blockedUntil) return;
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

    function announce(name) {
        if (!Object.hasOwn(priorities,name)) return;
        const priority = priorities[name];
        if (notices[name] && typeof showNotification === 'function') showNotification(notices[name],true);
        if (priority>=3 && enabled && levels.alerts) {
            stop('voices');
            blockedUntil = performance.now()+(priority===5 ? 2800 : 1350);
        }
        submit({bus:'alerts',bank:'signals',name,priority,volume:priority>=3 ? .95 : .72,
            expires:performance.now()+2600});
    }

    // Player two receives only short cue IDs about their own events. A small
    // replay window survives dropped/coalesced snapshots without replaying audio.
    function signal(owner,name) {
        if (!Object.hasOwn(priorities,name)) return;
        const local = owner===getLocalPlayerId();
        if (!local && !(owner==='player2' && typeof Multiplayer!=='undefined' && Multiplayer.isHost)) return;
        const delay = name==='base' ? 10000 : name==='attack' ? 12000 : name==='loss' ? 2500 : 950;
        if (!allow(owner+'/'+name,delay)) return;
        if (name==='base') {
            const key = owner+'/attack';
            cooldowns.set(key,Math.max(cooldowns.get(key) || 0,performance.now()+6000));
        }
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

    function speak(action, units=gameState.selectedUnits) {
        const owned = units.filter(unit=>unit.player===getLocalPlayerId() && unit.health>0 &&
            unit.state!=='embarked' && unit.state!=='garrisoned');
        const worker = owned.find(unit=>unit.type==='villager');
        const work = ['wood','stone','gold','food','build'].includes(action);
        const soldier = owned.find(unit=>['infantry','ranged','catapult','ballista'].includes(ready[unit.type]));
        const unit = work && worker ? worker : soldier || worker;
        if (!unit) {
            if (owned.length) effect('ship',.53,400);
            return;
        }
        if (work && !worker) action='move';
        if (!allow('voice/'+action,action==='select' ? 630 : 500)) return;
        const role = ready[unit.type]==='catapult' || ready[unit.type]==='ballista' ? 'crew' : ready[unit.type];
        const key = role+'.'+action;
        let name = key;
        if (role!=='crew' && ['select','move','attack','build'].includes(action)) {
            const variant = 1-(lastVariant.get(key) ?? 1);
            lastVariant.set(key,variant);
            name+='.'+variant;
        }
        submit({bus:'voices',bank:localArmy(),name,priority:action==='select' ? 1 : 2,
            volume:.94,expires:performance.now()+(action==='select' ? 520 : 1650)});
    }

    function setLevel(bus,value) {
        if (!Object.hasOwn(levels,bus) || !Number.isFinite(value)) return;
        levels[bus] = Math.max(0,Math.min(100,value));
        if (mixers[bus]) mixers[bus].gain.setTargetAtTime(levels[bus]/100,ctx.currentTime,.01);
        if (levels[bus]===0 && bus!=='effects') stop(bus);
        try { localStorage.setItem(storageKey,JSON.stringify(levels)); } catch {}
    }

    let previewIndex = 0;
    function preview(bus, army) {
        if (!ensureContext()) return;
        const play = () => {
            if (bus==='effects') effect('foundation',.85);
            else if (bus==='alerts') announce('warship');
            else if (bus==='voices') {
                const bank = LAN_RULES.isCivilization(army) ? army : localArmy();
                const names = ['infantry.attack.0','worker.select.0','ranged.move.1','crew.select'];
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
                army.addEventListener('change',()=>{ previewIndex=0; });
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
        ensureContext,prepare,signal,guestSounds,receive,speak,setLevel,preview,
        setEnabled(value) {
            enabled=!!value;
            if (output) output.gain.setTargetAtTime(enabled ? .83 : 0,ctx.currentTime,.01);
            if (!enabled) { stop('voices'); stop('alerts'); }
        },
        play: name=>effect(name,.33),
        swordHit: ()=>effect('sword',.32,160),
        arrowFire: ()=>effect('arrowFire',.3,145),
        siegeFire: ()=>effect('siegeFire',.49,280),
        resourceDeposit: ()=>effect('deposit',.28,680),
        unitDeath: ()=>effect('death',.33,300),
        unitSelected: ()=>speak('select'),
        unitCommanded: ()=>effect('order',.48),
        buildingPlace: ()=>effect('foundation',.68,280),
        unitTrained: unit=>signal(unit.player,ready[unit.type]),
        underAttack: target=>signal(target.player,target.width ? 'base' : 'attack')
    };
})();
if (typeof window !== 'undefined') window.SFX = SFX;
