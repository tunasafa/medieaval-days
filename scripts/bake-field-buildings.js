const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

async function bake() {
    const THREE = await import('/vendor/three/three.module.min.js');
    const { buildingModel, wallModel, architectureMaterial, atlasGrid } = await import('/js/battlefield-models.mjs');
    const scene = new THREE.Scene();
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(384,384);
    const camera = new THREE.OrthographicCamera(-1,1,1,-1,1,5000);
    // Measure the painted seams once, away from the render loop. Extend each
    // edge into its gutter so that the mip levels don't pick up a neighbour.
    const {cols, rows, pitch, inset} = atlasGrid;
    const packed = document.createElement('canvas');
    packed.width = cols*pitch;
    packed.height = rows*pitch;
    const paint = packed.getContext('2d');
    paint.imageSmoothingQuality = 'high';
    const n = pitch-2*inset;
    let panel = 0;
    async function pack(file,xs,ys) {
        const img = new Image();
        img.src = 'assets/art/field/'+file;
        await img.decode();
        for (let j=1; j<ys.length; j++) for (let i=1; i<xs.length; i++,panel++) {
            const x = panel%cols*pitch+inset, y = Math.floor(panel/cols)*pitch+inset;
            const w = xs[i]-xs[i-1]-12, h = ys[j]-ys[j-1]-12;
            paint.drawImage(img,xs[i-1]+6,ys[j-1]+6,w,h,x,y,n,n);
            for (const before of [true,false]) {
                paint.drawImage(packed,before?x:x+n-1,y,1,n,before?x-inset:x+n,y,inset,n);
            }
            for (const before of [true,false]) {
                paint.drawImage(packed,x-inset,before?y:y+n-1,pitch,1,x-inset,before?y-inset:y+n,pitch,inset);
            }
        }
    }
    await pack('facades.png',[0,309,538,764,1010,1254],[0,259,503,750,990,1254]);
    const seams = [0,313,627,941,1254];
    await pack('details.png',seams,seams);
    const architecture = packed.toDataURL('image/webp',.94);
    const texture = await new THREE.TextureLoader().loadAsync(architecture);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = architectureMaterial(texture);
    const sun = new THREE.DirectionalLight(0xffefd5,1.9);
    sun.position.set(-600,1250,550);
    scene.add(sun,new THREE.HemisphereLight(0xfff3e0,0xadc4d4,2.1));
    gameState.waterLayout = 'river-valley';
    const atlas = document.createElement('canvas');
    atlas.width = 1152;
    atlas.height = 1152+192;
    const ctx = atlas.getContext('2d');
    const sheets = { architecture:architecture.split(',')[1] };
    for (const style of ['kingdom','desert','host','gothic','clan']) {
        ctx.clearRect(0,0,atlas.width,atlas.height);
        Object.keys(BUILDING_GROUND_PLANS).forEach((type, i) => {
            const b = { ...getBuildingConfig(type), type, x:0, y:0 };
            const geometry = buildingModel(b,getBuildingGroundParts(b),style);
            const mesh = new THREE.Mesh(geometry,material);
            scene.add(mesh);
            camera.position.set(1050,1240,1580);
            camera.lookAt(0,0,0);
            camera.updateMatrixWorld();
            const p = new THREE.Vector3();
            const bounds = new THREE.Box3();
            const positions = geometry.attributes.position;
            for(let j=0;j<positions.count;j++) {
                bounds.expandByPoint(p.fromBufferAttribute(positions,j).applyMatrix4(camera.matrixWorldInverse));
            }
            const mid = bounds.getCenter(p);
            const extent = Math.max(bounds.max.x-mid.x,bounds.max.y-mid.y)*1.055;
            camera.left = mid.x-extent; camera.right = mid.x+extent;
            camera.bottom = mid.y-extent; camera.top = mid.y+extent;
            camera.updateProjectionMatrix();
            renderer.render(scene,camera);
            ctx.drawImage(renderer.domElement,i%3*384,Math.floor(i/3)*384);
            scene.remove(mesh);
            geometry.dispose();
        });
        // The small last row is calibrated to ground coordinates. Separate
        // diagonal sections preserve the stone scale in the Canvas fallback.
        camera.position.set(0,1800,1270);
        camera.lookAt(0,0,0);
        camera.left=-120; camera.right=120; camera.top=180; camera.bottom=-60;
        camera.updateProjectionMatrix();
        for(const [i,type] of ['cityWall','smallGate','largeGate'].entries()) {
            for(const diagonal of [false,true]) {
                const length=WALL_SPACING*(diagonal?Math.SQRT2:1);
                const mesh=new THREE.Mesh(wallModel(length,WALL_DEPTH,getWallOpening({type}),style),material);
                scene.add(mesh);
                renderer.render(scene,camera);
                ctx.drawImage(renderer.domElement,(i+(diagonal?3:0))*192,1152,192,192);
                scene.remove(mesh);
                mesh.geometry.dispose();
            }
        }
        sheets[style+'-buildings'] = atlas.toDataURL('image/webp',.94).split(',')[1];
    }
    renderer.dispose();
    return sheets;
}

fieldBrowser(async (client, run) => {
    const port = process.env.FIELD_PORT || 9143;
    const server = spawn(process.execPath,['server.js','--lan'],{env:{...process.env,PORT:port,HOST:'127.0.0.1'},stdio:'ignore'});
    try {
        const url='http://127.0.0.1:'+port+'/';
        await fetchJson(url+'healthz');
        const loaded = new Promise(resolve=>client.on('Page.loadEventFired',resolve));
        await client.send('Page.navigate',{url});
        await loaded;
        const sheets = await run('('+bake.toString()+')()');
        for(const [style,sheet] of Object.entries(sheets)) {
            const data = Buffer.from(sheet,'base64');
            fs.writeFileSync('assets/art/field/'+style+'.webp',data);
            console.log(style,data.length);
        }
    } finally {server.kill();}
}).catch(e=>{ console.error(e); process.exitCode=1; });
