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
    assert.deepEqual([...art.types].sort(),Object.keys(cfg.units).sort());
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
        for(const [suffix,w,h] of [['',2048,2020],['-buildings',1152,1344]]) {
            const bytes = fs.readFileSync('assets/art/field/'+style+suffix+'.webp');
            assert.equal(bytes.toString('ascii',8,16),'WEBPVP8X');
            assert.equal(bytes.readUIntLE(24,3)+1,w);
            assert.equal(bytes.readUIntLE(27,3)+1,h);
        }
    }
    assert.equal(styles.size,5);
});

test('roofs and masonry stay within the building budget for every civilization',async()=>{
    const models = await import('../js/battlefield-models.mjs');
    const {art,civs,state,ground,building,plans} = world();
    function check(geometry,limit,label) {
        const triangles = geometry.index.count/3;
        assert.ok(triangles>0 && triangles<=limit,label+' submitted '+triangles);
        const { position, uv, span, wind, pigment } = geometry.attributes;
        for(const attribute of [position,uv,span,wind,pigment]) {
            assert.equal(attribute.count,position.count);
            assert.ok(attribute.array.every(Number.isFinite));
        }
        assert.ok(uv.array.every(v=>v>=0 && v<=1));
        assert.ok(span.array.every(v=>v>0));
        for(let i=0;i<position.count;i++) {
            assert.ok(pigment.getW(i)>=0 && pigment.getW(i)<=41);
        }
        geometry.dispose();
    }
    for (const id of Object.keys(civs)) {
        state.civilizations={player:id};
        const style = art.styleFor('player');
        const closeLimits = {'town-center':1600,house:150,barracks:580,blacksmith:240,university:420,navy:270};
        for (const type of Object.keys(plans)) {
            const b = { ...building(type), x:3060, y:140, type };
            const limit = type==='town-center' ? 750 : type==='house' ? 90 : 200;
            check(models.buildingModel(b,ground(b),style,null,true),limit,id+' distant '+type);
            check(models.buildingModel(b,ground(b),style),closeLimits[type] || 200,id+' close '+type);
        }
        for(const length of [160,160*Math.SQRT2]) for(const gap of [0,84,120]) {
            check(models.wallModel(length,40,gap,style,null,true),110,id+' distant wall');
            check(models.wallModel(length,40,gap,style),215,id+' close wall');
            if(gap) check(models.gateModel(style,gap),10,id+' gate');
        }
    }
    check(models.bridgeModel(400,60),72,'bridge');
});

test('stone density stays constant along straight and diagonal walls and both gate widths',async()=>{
    const models=await import('../js/battlefield-models.mjs');
    let period;
    for (const distant of [false,true]) for (const length of [160,160*Math.SQRT2]) {
        for(const gap of [0,84,120]) {
            const mesh=models.wallModel(length,40,gap,'kingdom',null,distant);
            mesh.computeBoundingBox();
            if(!gap) assert.equal(mesh.boundingBox.max.y,109);
            const {position,uv,span,pigment}=mesh.attributes;
            // Compare world and UV edge lengths on every masonry triangle,
            // including the sloped foot and the narrow faces of the merlons.
            const edges=mesh.index.array;
            for(let i=0;i<edges.length;i++) {
                const a=edges[i], b=edges[i%3===2?i-2:i+1];
                if(pigment.getW(a)!==4) continue;
                const distance=Math.hypot(position.getX(b)-position.getX(a),position.getY(b)-position.getY(a),
                    position.getZ(b)-position.getZ(a));
                const tiles=Math.hypot((uv.getX(b)-uv.getX(a))*span.getX(a),(uv.getY(b)-uv.getY(a))*span.getY(a));
                period ??= distance/tiles;
                assert.ok(Math.abs(distance-period*tiles)<.001,'Masonry projection stretched');
            }
            mesh.dispose();
        }
    }
    assert.ok(period>0 && period<100);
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
