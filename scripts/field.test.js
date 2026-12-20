const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function world(extra = {}) {
    const scope = vm.createContext({ ...extra });
    for (const file of ['config','lan-rules','game-state','utilities','kingdom-art']) {
        vm.runInContext(fs.readFileSync('js/'+file+'.js','utf8'),scope,{filename:file});
    }
    return vm.runInContext(`gameState.waterLayout='river-valley';
        ({art:KingdomArt, cfg:GAME_CONFIG, state:gameState, plans:BUILDING_GROUND_PLANS,
          ground:getBuildingGroundParts, building:getBuildingConfig, civs:LAN_RULES.civilizations})`,scope);
}

test('all configured units have non-overlapping frames and all five factions have full sheets',()=>{
    const {art,cfg,civs,state} = world();
    assert.ok(art.types.every(type=>cfg.units[type]));
    for(const type of Object.keys(cfg.units)) assert.ok(art.cell(type,0,0),type+' has a painting for browsers without 3D');
    const occupied = new Set();
    for (const [i,type] of art.types.entries()) {
        const frames = i===0 ? 24 : i>=6 ? 5 : 12;
        for (let frame=0;frame<frames;frame++) for(let dir=0;dir<8;dir++) {
            const [x,y,w,h] = art.cell(type,frame,dir);
            assert.ok(x>=0 && x+w<=2048 && y>=0 && y+h<=2020);
            assert.ok(x%w===0 && (i>=6 ? y>=1344 && (y-1344)%h===0 : y+h<=1344 && y%h===0));
            assert.ok(!occupied.has(x+','+y));
            occupied.add(x+','+y);
        }
    }
    assert.equal(occupied.size,912);
    const styles = new Set();
    for(const id of Object.keys(civs)) {
        state.civilizations={player2:id};
        const style = art.styleFor('player2');
        styles.add(style);
        for(const [suffix,w,h] of [['',2048,2020],['-buildings',1152,1728]]) {
            const bytes = fs.readFileSync('assets/art/field/'+style+suffix+'.webp');
            assert.equal(bytes.toString('ascii',8,16),'WEBPVP8X');
            assert.equal(bytes.readUIntLE(24,3)+1,w);
            assert.equal(bytes.readUIntLE(27,3)+1,h);
        }
    }
    assert.equal(styles.size,5);
});

const peoples = Object.keys(require('../js/lan-rules').civilizations);

test('every civilization has its own model for every building, inside the triangle budget and the plot',async()=>{
    const { buildingModel, wallModel, gateModel, bridgeModel, rubbleModel, GATE_CLEARANCE } = await import('../js/render/architecture.mjs');
    await import('../js/render/lifts.mjs');
    const { plans, building } = world();
    const check=(geometry,limit,label)=>{
        const triangles=geometry.attributes.position.count/3;
        assert.ok(triangles>=40 && triangles<=limit,label+' has '+triangles);
        for(const name of ['position','normal','uv','color','make']) {
            assert.equal(geometry.attributes[name].count,geometry.attributes.position.count,label+' '+name);
            assert.ok(geometry.attributes[name].array.every(Number.isFinite),label+' '+name);
        }
        return triangles;
    };
    for(const type of Object.keys(plans)) {
        const shapes=new Set();
        for(const people of peoples) {
            const b={...building(type),type}, model=buildingModel(b,people), {min,max}=model.boundingBox;
            shapes.add(check(model,type==='town-center'?96000:13000,people+' '+type));
            const room=type==='navy'?40:24;
            assert.ok(min.x>=-b.width/2-room && max.x<=b.width/2+room && min.z>=-b.height/2-room && max.z<=b.height/2+room,
                `${people} ${type} leaves its ${b.width}x${b.height} plot: ${[min.x,max.x,min.z,max.z].map(Math.round)}`);
            assert.ok(max.y>30 && max.y<600,people+' '+type+' height '+max.y);
        }
        assert.equal(shapes.size,peoples.length,type+' differs between all peoples');
    }
    for(const people of peoples) {
        for(const length of [160,160*Math.SQRT2]) for(const opening of [0,84,120]) {
            const wall=wallModel(length,40,opening,people);
            check(wall,3000,people+' wall '+opening);
            if(!opening) continue;
            check(gateModel(people,opening),3600,people+' gate');
            // Nothing may hang inside the passage.
            const {position}=wall.attributes;
            for(let i=0;i<position.count;i++) assert.ok(Math.abs(position.getX(i))>opening/2-9 || position.getY(i)>GATE_CLEARANCE-18,people+' blocks its gate');
        }
        check(rubbleModel(200,150,people),5500,people+' rubble');
        check(bridgeModel(400,96,people),4000,people+' bridge');
    }
});

test('every civilization has its own animated figure for every unit',async()=>{
    // The sculpted figures are files next to the game; Node's own fetch does not read files.
    const online=globalThis.fetch;
    globalThis.fetch=async url=>String(url).startsWith('file:') ? new Response(fs.readFileSync(new URL(url))) : online(url);
    const { figureModel } = await import('../js/render/figures.mjs');
    const { cfg } = world();
    for(const type of Object.keys(cfg.units)) {
        const shapes=new Set();
        for(const people of peoples) {
            const figure=await figureModel(type,people).ready, label=people+' '+type, {geometry,distant,rows,clips}=figure;
            // The fine shape is for close looks. Battles are fought with the light one.
            const triangles=geometry.index.count/3, light=distant.index.count/3, large=['cavalry','vehicle','ballista','catapult','fishingBoat','transportSmall','transportLarge','warship'].includes(type);
            assert.ok(triangles>=300 && triangles<=(large?56000:16000),label+' has '+triangles);
            assert.ok(light>=300 && light<=(large?13000:3500),label+' has a light shape of '+light);
            for(const clip of ['idle','walk','attack','die']) assert.ok(rows[clip],label+' '+clip);
            assert.ok(clips.image.data.every(Number.isFinite),label);
            const bones=clips.image.width/3, {skin}=geometry.attributes;
            for(let i=0;i<skin.count;i++) assert.ok(skin.getX(i)<bones && skin.getY(i)<bones,label+' bone');
            const last=Math.max(...Object.values(rows).map(([start,count])=>start+count));
            assert.equal(clips.image.height,last+1,label+' rows');
            shapes.add(triangles+':'+figure.height);
        }
        assert.equal(shapes.size,peoples.length,type+' differs between all peoples');
    }
    for(const people of peoples) for(const clip of ['chop','mine','hammer','reap','carry']) assert.ok(figureModel('villager',people).rows[clip]);
    globalThis.fetch=online;
});

test('enlarged field art preserves the original units and their gameplay data',()=>{
    const {art}=world();
    const previous=[75,76,81,81,76,76,123,118,97,119,150,178];
    for(const [i,type] of art.types.entries()) {
        const unit={type,x:100,y:220,id:18,health:25,state:'idle'};
        const {size}=art.pose(unit,0);
        assert.ok(size>previous[i]*1.07 && size<=previous[i]*1.17);
        assert.deepEqual(unit,{type,x:100,y:220,id:18,health:25,state:'idle'});
    }
});

test('movement, work, hauling, combat and naval actions select the intended clips',()=>{
    const {art,state} = world();
    const u={id:10,x:0,y:0,type:'villager',health:50,state:'idle'};
    const frames = (unit,state,times) => {
        unit.state=state;
        return times.map(t=>art.pose(unit,t).frame);
    };
    assert.deepEqual(frames(u,'idle',[0,800]),[0,1]);
    assert.deepEqual(frames(u,'gathering',[900,1060,1220,1380]),[8,9,10,11]);
    assert.deepEqual(frames(u,'building',[1500,1660,1820,1980]),[12,13,14,15]);
    u.gatherType='food';
    assert.deepEqual(frames(u,'gathering',[2100,2260,2420,2580]),[16,17,18,19]);
    u.x=8;
    assert.ok(frames(u,'returning',[2800])[0]>=20);
    assert.equal(art.pose(u,2800,Math.PI/2).direction,0);
    for(const type of art.types) {
        const unit = { ...u,type, state:'moving' };
        art.pose(unit,0);
        const poses = new Set();
        for(let i=1;i<=16;i++) {
            unit.x++;
            poses.add(art.pose(unit,i*70).frame);
        }
        assert.ok(poses.size>=4,type+' moves');
        if(['transportLarge','transportSmall'].includes(type)) {
            unit.cargo=[u];
            assert.equal(art.pose(unit,1500).frame,4);
        } else if (type==='fishingBoat') {
            assert.equal(frames(unit,'fishing',[1700,2020])[1],4);
        } else {
            const action = frames(unit,'attacking',[1700,2100,2500,2900,3300]);
            assert.ok(new Set(action).size>1,type+' attacks');
        }
    }
    state.gameTime=2000;
    assert.equal(art.pose({...u,type:'catapult',state:'attacking',lastAttack:2000},2100).frame,4);
});

test('wood reacts to work and falls once on depletion without changing the simulation',()=>{
    let landed=0;
    const {art} = world({ParticleSystem:{emitGatherSparkle(){},emitDust(){landed++;}}});
    const tree={id:1,amount:6,resourceType:'wood',x:10,y:15,width:100,height:100};
    const worker={id:2,x:0,y:0,type:'villager',state:'gathering',targetResource:tree};
    const snapshot=JSON.stringify(tree);
    art.treePose(tree,0);
    art.pose(worker,0);
    art.pose(worker,330);
    assert.notEqual(art.treePose(tree,380).angle,0);
    assert.equal(JSON.stringify(tree),snapshot);
    tree.amount=0;
    assert.equal(Math.abs(art.treePose(tree,460).angle),0);
    assert.ok(Math.abs(art.treePose(tree,1150).angle)>.7);
    art.treePose(tree,1400);
    art.treePose(tree,1500);
    assert.equal(landed,1);
    assert.equal(art.treePose(tree,1800),null);
    assert.equal(art.treePose({...tree},1900),null);
    assert.equal(tree.amount,0);
});
