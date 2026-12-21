const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function world(extra = {}) {
    const scope = vm.createContext({ ...extra });
    for (const file of ['config','lan-rules','game-state','utilities','felling']) {
        vm.runInContext(fs.readFileSync('js/'+file+'.js','utf8'),scope,{filename:file});
    }
    return vm.runInContext(`gameState.waterLayout='river-valley';
        ({felling:Felling, cfg:GAME_CONFIG, state:gameState, plans:BUILDING_GROUND_PLANS,
          ground:getBuildingGroundParts, building:getBuildingConfig, civs:LAN_RULES.civilizations})`,scope);
}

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

test('wood shivers at each blow and falls once on depletion without changing the simulation',()=>{
    let landed=0;
    const {felling} = world({ParticleSystem:{emitDust(){landed++;}}});
    const tree={id:1,amount:6,resourceType:'wood',x:10,y:15,width:100,height:100};
    const snapshot=JSON.stringify(tree);
    felling.treePose(tree,0);
    felling.strikeTree(tree,330,Math.PI/2);
    assert.notEqual(felling.treePose(tree,380).angle,0);
    assert.equal(JSON.stringify(tree),snapshot);
    tree.amount=0;
    assert.equal(Math.abs(felling.treePose(tree,460).angle),0);
    assert.ok(Math.abs(felling.treePose(tree,1150).angle)>.7);
    felling.treePose(tree,1400);
    felling.treePose(tree,1500);
    assert.equal(landed,1);
    assert.equal(felling.treePose(tree,1800),null);
    assert.equal(felling.treePose({...tree},1900),null);
    assert.equal(tree.amount,0);
});
