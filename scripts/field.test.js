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

test('the landscape loads and each waterfall lane shares one brink vertex with the river', async () => {
    const { Landscape } = await import('../js/render/terrain.mjs');
    const { fallGeometry, fallsMesh } = await import('../js/render/falls.mjs');
    assert.equal(typeof Landscape, 'function');
    assert.equal(typeof fallsMesh, 'function');
    const points = [-180, -90, 0].map(y => ({ x: 0, y, r: 424 }));
    const fall = { x: 0, y: 0, dx: 0, dy: 1, width: 848, top: 400 };
    const geometry = fallGeometry({ map: 'great-waterfall', streams: [{ points, fall: 0 }], falls: [fall] }, (_, y) => y < 0 ? 391 : 0);
    const { position, flow } = geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    const joins = new Map(), indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
        const triangle = indices.subarray(i, i + 3);
        for (const k of triangle) {
            if (flow.getZ(k) !== 0 || flow.getY(k) !== 0) continue;
            const upstream = triangle.some(n => flow.getY(n) < 0);
            joins.set(k, (joins.get(k) || 0) | (upstream ? 1 : 2));
        }
    }
    assert.equal(joins.size, geometry.userData.impacts[0].landings.length);
    assert.ok([...joins.values()].every(sides => sides === 3));
    geometry.dispose();
});

test('moving craft parts fit their axles, lines and loads for every civilization', async () => {
    const craft = await import('../js/render/crafts.mjs');
    const { describeFigure } = await import('../js/render/figures.mjs');
    const { cartBody, cartLoad, cartWheels, WHEEL } = await import('../js/render/carts.mjs');
    const check = (model, limit) => {
        const { position, normal, uv } = model.attributes;
        assert.ok(position.count > 0 && position.count <= limit * 3);
        for (const attr of [position, normal, uv]) assert.ok(attr.array.every(Number.isFinite));
    };
    const wheels = (model, radius) => {
        check(model, 750);
        const { min, max } = model.boundingBox;
        for (const edge of [-min.y, max.y, -min.z, max.z]) assert.ok(Math.abs(edge - radius) < 0.01);
    };
    for (const people of peoples) {
        const { kind, body, rig } = describeFigure('mount', people);
        assert.equal(rig.bones[body].name, 'body');
        const harness = craft.harness(kind), [pin, height, forward] = craft.HARNESS_RING[kind];
        check(harness, 300);
        for (const x of [-pin, pin]) {
            const { position } = harness.attributes;
            let distance = Infinity;
            for (let i = 0; i < position.count; i++) distance = Math.min(distance, Math.hypot(position.getX(i) - x, position.getY(i) - height, position.getZ(i) - forward));
            assert.ok(distance < 0.1, kind + ' harness pin');
        }
        for (const level of [1, 2]) {
            check(craft.ploughModel(people, level), 900);
            check(cartBody(people, level), 600);
            wheels(cartWheels(people, level), WHEEL[level]);
        }
        wheels(craft.ploughWheels(people), craft.PLOUGH_AXLE.radius);
        check(craft.hoistArm(people), 600);
        for (const side of [-1, 1]) check(craft.hoistTower(people, 160, side), 1600);
    }
    for (const kind of ['stone', 'wood', 'hook']) {
        const load = craft.hoistLoad(kind);
        check(load, 750);
        assert.ok(load.boundingBox.max.y >= craft.HOIST.hook);
    }
    for (const kind of ['wood', 'stone', 'gold', 'food']) check(cartLoad(kind, 2), 1500);
    for (const tool of Object.values(craft.TOOL_OF)) check(craft.toolModel(tool), 600);
    check(craft.spreadNet(), 2200);
    assert.ok(craft.spreadNet().boundingBox.max.y >= craft.NET_TOP);
    check(craft.ringRope(), 1500);
    check(craft.fishModel(), 200);
});

test('every civilization has its own model for every building, inside the triangle budget and the plot',async()=>{
    const { buildingModel, wallModel, wallCorner, wallFooting, gateModel, bridgeModel, rubbleModel, GATE_CLEARANCE } = await import('../js/render/architecture.mjs');
    await import('../js/render/lifts.mjs');
    const { plans, building } = world();
    const check=(geometry,limit,label)=>{
        const triangles=geometry.attributes.position.count/3;
        assert.ok(triangles>=40 && triangles<=limit,label+' has '+triangles);
        for(const name of ['position','normal','uv','color','make','rim']) {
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
        check(wallCorner(people),1500,people+' wall corner');
        for(const length of [160,160*Math.SQRT2]) for(const opening of [0,84,120]) {
            const wall=wallModel(length,40,opening,people);
            check(wall,3000,people+' wall '+opening);
            assert.ok(wallFooting(length,40,opening,people).boundingBox.max.y>-30,people+' wall footing reaches the wall');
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

test('landmarks and farm props retain their moving cloth and suspended fittings',async()=>{
    const { villageModel, mootModel, mootStone } = await import('../js/render/village.mjs');
    const { witchHouse } = await import('../js/render/witch.mjs');
    const { cornerModel, scarecrowModel, farmPortrait } = await import('../js/render/farms.mjs');
    const { DETAIL } = await import('../js/render/surfaces.mjs');
    function check(model,limit,...effects) {
        const { position,make,rim }=model.attributes;
        assert.ok(position.count>0 && position.count<=limit*3);
        for(const attr of [position,model.attributes.normal,model.attributes.uv]) assert.ok(attr.array.every(Number.isFinite));
        for(const effect of effects) {
            const detail=DETAIL[effect], weights=new Set();
            for(let i=0;i<make.count;i++) if(make.getW(i)===detail) {
                assert.ok(rim.getW(i)>0,effect+' has no length');
                weights.add(effect==='banner'?rim.getY(i):rim.getX(i));
            }
            assert.ok(weights.size>1,effect+' has no variation');
        }
    }
    check(villageModel(),13000,'banner');
    check(mootModel(),5000,'pennant','banner');
    check(mootStone(),300);
    check(witchHouse(),13000,'banner','pendant');
    for (const people of peoples) {
        check(cornerModel(people),500,'pennant');
        check(scarecrowModel(people),1500,'pennant');
        check(farmPortrait(people),8000,'pennant');
    }
});

test('model surfaces ship with both colour and height textures',async()=>{
    const { models, LEAVES } = await import('../js/render/surfaces.mjs');
    assert.ok(models.names.length<=LEAVES,'model layers overlap foliage');
    for (const name of models.names) for (const suffix of ['', '-h']) {
        const path='assets/surfaces/models/'+name+suffix+'.webp', bytes=fs.readFileSync(path);
        assert.equal(bytes.toString('ascii',0,4),'RIFF',path);
        assert.equal(bytes.toString('ascii',8,12),'WEBP',path);
        assert.equal(bytes.readUInt32LE(4)+8,bytes.length,path);
    }
});

test('palaces carry lit and shaded panes, anchored cloth and working courtyard effects',async()=>{
    const { buildingModel } = await import('../js/render/architecture.mjs');
    const { DETAIL, LAYER } = await import('../js/render/surfaces.mjs');
    const { building } = world(), type='town-center';
    const materials={
        kingdom:['limestone','scales','rose'], emirate:['mosaic','glaze'],
        'iron-host':['cedar','plates'], 'night-court':['moon','scales'], 'warlike-clan':['logwall','shingle']
    };
    for (const people of peoples) {
        const model=buildingModel({...building(type),type},people);
        const { make,rim,uv }=model.attributes, layers=new Set(), lights=new Set(), cloth=new Map(), details=new Set();
        const suspension=new Set();
        for (let i=0;i<make.count;i++) {
            const layer=make.getX(i), detail=make.getW(i);
            layers.add(layer);
            details.add(detail);
            if ((layer===LAYER.glass && detail!==DETAIL.lantern) || detail===DETAIL.screen) {
                assert.ok(rim.getZ(i)>0 && rim.getW(i)>0,people+' window has no local frame');
                lights.add(make.getY(i));
            }
            if (layer===LAYER.rose || layer===LAYER.moon) {
                assert.ok(uv.getX(i)>=0 && uv.getX(i)<=1 && uv.getY(i)>=0 && uv.getY(i)<=1,people+' wheel repeats');
            }
            if (detail===DETAIL.pennant || detail===DETAIL.banner || detail===DETAIL.hanging) {
                if (!cloth.has(detail)) cloth.set(detail,new Set());
                cloth.get(detail).add(detail===DETAIL.pennant?rim.getX(i):rim.getY(i));
            }
            if (detail===DETAIL.pendant) {
                assert.ok(rim.getW(i)>rim.getX(i),'lantern drop must exceed cord length');
                suspension.add(rim.getX(i));
            }
        }
        for (const name of materials[people]) assert.ok(layers.has(LAYER[name]),people+' lacks '+name);
        assert.ok(Math.max(...lights)-Math.min(...lights)>50,people+' has uniform windows');
        assert.ok(cloth.has(DETAIL.banner),people+' has no banner');
        for (const [kind,weights] of cloth) {
            assert.ok(weights.has(0) && weights.has(1024) && weights.size>2,people+' cloth '+kind+' needs a fixed edge, folds and a free edge');
        }
        const vents=new Set(model.userData.vents.map(v=>v[3]));
        if (people==='iron-host') {
            assert.ok(suspension.has(0) && suspension.size>1,'lanterns need fixed hooks and moving bodies');
            assert.ok(vents.has('lantern') && details.has(DETAIL.lantern),'standing lamps stay mounted');
        }
        if (people==='iron-host' || people==='warlike-clan') {
            assert.ok(vents.has('brazier') && details.has(DETAIL.hearth),people+' lacks fire');
        } else {
            assert.ok(vents.has('spray') && details.has(DETAIL.stream) && details.has(DETAIL.pool),people+' lacks running water');
        }
    }
});

test('all buildings have fitted panes and workshops also face the rear yard',async()=>{
    const { buildingModel } = await import('../js/render/architecture.mjs');
    const { stationModel } = await import('../js/render/lifts.mjs');
    const { DETAIL, LAYER } = await import('../js/render/surfaces.mjs');
    const { building, plans } = world();
    const glass=new Set([LAYER.glass,LAYER.rose,LAYER.moon]);
    function checkPanes(model,label,checkRear=false) {
        const { make,rim,normal }=model.attributes;
        let lit=false, rear=false;
        for (let i=0;i<make.count;i++) {
            const detail=make.getW(i);
            // A hanging lamp stores the swing of its cord in rim instead of a window frame.
            if (detail===DETAIL.lantern || detail===DETAIL.pendant || detail===DETAIL.turntable) continue;
            if (detail!==DETAIL.screen && !glass.has(make.getX(i))) continue;
            assert.ok(rim.getZ(i)>0 && rim.getW(i)>0,label+' pane has no frame');
            assert.ok(rim.getX(i)<=rim.getZ(i) && rim.getY(i)<=rim.getW(i),label+' pane outside frame');
            if (make.getY(i)>0) lit=true;
            if (normal.getZ(i)<-0.8) rear=true;
        }
        assert.ok(lit,label+' has no lit panes');
        if (checkRear) assert.ok(rear,label+' has a blank rear wall');
    }
    const { villageModel } = await import('../js/render/village.mjs');
    const { witchHouse } = await import('../js/render/witch.mjs');
    checkPanes(villageModel(),'village');
    checkPanes(witchHouse(),'witch house',true);
    for (const people of peoples) for (const type of Object.keys(plans)) {
        if (type==='lift') {
            for (const end of ['low','high']) checkPanes(stationModel(people,end),people+' '+end+' station');
        } else checkPanes(buildingModel({...building(type),type},people),people+' '+type,type==='craftery');
    }
});

test('lamps and chimney effects disappear with their mounts',async()=>{
    const { buildingModel } = await import('../js/render/architecture.mjs');
    const { LAYER } = await import('../js/render/surfaces.mjs');
    const { building } = world(), type='defenseTower';
    const tower=buildingModel({...building(type),type},'warlike-clan');
    const { make,crack }=tower.attributes;
    const light=tower.userData.vents.find(v=>v[3]==='lantern');
    const marks=new Set();
    for (let i=0;i<make.count;i++) if (make.getX(i)===LAYER.glass) marks.add(crack.getX(i));
    assert.ok(light[5]>0 && light[5]<1);
    assert.deepEqual(marks,new Set([light[5]]));
    const palace=buildingModel({...building('town-center'),type:'town-center'},'kingdom');
    const stacks=palace.userData.vents.filter(v=>v[3]==='smoke');
    assert.ok(stacks.length>0);
    for (const [x,,z,,,at] of stacks)
        assert.ok(palace.userData.pieces.some(p=>p.at===at && Math.abs(p.x-x)<1 && Math.abs(p.z-z)<1));
});

test('rooftop instruments turn about their mounts and break off as a unit',async()=>{
    const { buildingModel } = await import('../js/render/architecture.mjs');
    const { DETAIL, LAYER } = await import('../js/render/surfaces.mjs');
    const { building } = world(), type='university', plot=building(type);
    for (const [people,x,z,sweep] of [['kingdom',96,-60,false],['night-court',0,16,true]]) {
        const model=buildingModel({...plot,type},people);
        const { make,rim,crack }=model.attributes, layers=new Set(), marks=new Set();
        const smaller=buildingModel({type,width:plot.width*0.75,height:plot.height*0.5},people);
        const scaled=smaller.attributes.rim;
        for (let i=0;i<make.count;i++) {
            if (make.getW(i)!==DETAIL.turntable) continue;
            marks.add(crack.getX(i));
            layers.add(make.getX(i));
            assert.equal((rim.getX(i)-32768)/16,x);
            assert.equal((rim.getY(i)-32768)/16,z);
            assert.equal((scaled.getX(i)-32768)/16,x*0.75);
            assert.equal((scaled.getY(i)-32768)/16,z*0.5);
            assert.equal(rim.getZ(i)>0,sweep);
            assert.ok(rim.getW(i)>0,people+' instrument is stationary');
        }
        assert.ok(layers.has(LAYER.metal) && layers.has(sweep?LAYER.glass:LAYER.glaze));
        assert.equal(marks.size,1,people+' has detachable moving parts');
        assert.ok(model.userData.pieces.some(piece=>marks.has(piece.at)),people+' has no break event');
    }
});

test('lights, statues and debris stay on the building when a saved plot has different proportions',async()=>{
    const { buildingModel } = await import('../js/render/architecture.mjs');
    const { DETAIL } = await import('../js/render/surfaces.mjs');
    const { building } = world(), type='town-center', plot=building(type);
    const original=buildingModel({...plot,type},'iron-host');
    const narrow=buildingModel({type,width:plot.width*0.75,height:plot.height*0.5},'iron-host');
    const sy=0.625;
    for (const [i,[x,y,z,...effect]] of original.userData.vents.entries())
        assert.deepEqual(narrow.userData.vents[i],[x*0.75,y*sy,z*0.5,...effect]);
    for (const list of ['guests','pieces']) {
        assert.ok(original.userData[list].some(p=>p.y>0));
        original.userData[list].forEach((p,i)=>assert.equal(narrow.userData[list][i].y,p.y*sy));
    }
    const { make,rim }=original.attributes, scaled=narrow.attributes.rim;
    for (let i=0;i<make.count;i++) {
        if (make.getW(i)!==DETAIL.pendant) continue;
        assert.equal(scaled.getX(i),Math.round(rim.getX(i)*sy));
        assert.equal(scaled.getW(i),Math.round(rim.getW(i)*sy));
        assert.equal(scaled.getY(i),rim.getY(i),'swing phase changes with plot size');
    }
});

test('every civilization has its own animated figure for every unit',async()=>{
    // The sculpted figures are files next to the game; Node's own fetch does not read files.
    const online=globalThis.fetch;
    globalThis.fetch=async url=>String(url).startsWith('file:') ? new Response(fs.readFileSync(new URL(url))) : online(url);
    const { figureModel } = await import('../js/render/figures.mjs');
    const { LAYER } = await import('../js/render/surfaces.mjs');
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
            if(type==='priest') {
                for(const clip of ['pray','heal']) assert.ok(rows[clip],label+' '+clip);
                for(const {attributes:{make}} of [geometry,distant]) {
                    const layers=new Set();
                    for(let i=0;i<make.count;i++) layers.add(make.getX(i));
                    assert.ok(layers.has(LAYER.damask) && layers.has(LAYER.metal),label+' vestments');
                }
            }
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

test('archers of every people hold the bow still in the left hand and draw with the right',async()=>{
    const { describeFigure } = await import('../js/render/figures.mjs');
    for(const people of peoples) {
        const { rig, clips }=describeFigure('archer',people), { texture, rows }=rig.bake(clips), { data, width }=texture.image, [start,count]=rows.attack;
        // Where a bone's own joint is in a frame of the shot
        const at=(name,t)=>{ const i=rig.index[name], b=rig.bones[i], o=((start+Math.round(t*count))*width+i*3)*4; return [0,1,2].map(r=>data[o+r*4]*b.x+data[o+r*4+1]*b.y+data[o+r*4+2]*b.z+data[o+r*4+3]); };
        const apart=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])), size=(name,t)=>{ const o=((start+Math.round(t*count))*width+rig.index[name]*3)*4; return Math.hypot(data[o],data[o+4],data[o+8]); };
        assert.equal(rig.bones[rig.bones[rig.index.nock].parent].name,'gripL',people+' holds the bow in the left hand');
        const bow=apart(at('gripL',0.7),at('gripL',0.95)), pull=apart(at('gripR',0.55),at('gripR',0.95));
        assert.ok(at('gripL',0.95)[2]>16,people+' stretches the bow arm out');
        assert.ok(bow<2.5,`${people} moves the bow by ${bow}`);
        assert.ok(pull>4 && at('gripR',0.95)[2]<at('gripR',0.55)[2]-3,people+' pulls the string back');
        for(const t of [0.55,0.65,0.8,0.95]) assert.ok(apart(at('nock',t),at('arrow',t))<1.2,`${people}: the fingers are ${apart(at('nock',t),at('arrow',t))} off the string at ${t}`);
        assert.ok(size('arrow',0.95)>0.9 && size('arrow',0)<0.01,people+' looses the arrow');
    }
});

test('hands and feet reach where every blow, shot and job puts them',async()=>{
    const moves=await import('../js/render/moves.mjs'), { personAttack, personWork, personIdle }=await import('../js/render/rig.mjs');
    const worst=(name,limit,pose)=>{ for(let i=0;i<=40;i++) { moves.restStrain(); const made=pose(i/40); assert.ok(moves.strain<limit,`${name} falls ${moves.strain} short at ${i/40}`); for(const bone in made) assert.ok(made[bone].every(Number.isFinite),name+' '+bone); } };
    for(const [kind,gear] of [['swing','sword'],['slam','halberd'],['thrust','spear'],['throw','javelin'],['pair','mace'],['shoot','bow'],['shoot','longbow'],['shoot','recurve'],['shoot','hornbow'],['crank','crossbow']]) worst(kind+' '+gear,1.3,t=>personAttack(kind,t,moves.gearOf(gear)));
    for(const kind of ['swing','slam','thrust']) worst('mounted '+kind,1.3,t=>personAttack(kind,t,moves.gearOf('glaive'),true));
    for(const kind of ['chop','mine','hammer','reap','butcher','winch']) worst(kind,1.3,t=>personWork(kind,t,moves.gearOf('')));
    for(const hold of ['shield','spear','couch','two','crossbow','pair']) worst('holding '+hold,0.6,t=>personIdle(hold,t,moves.gearOf('')));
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
