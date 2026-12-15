const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

async function bake() {
    const THREE = await import('/vendor/three/three.module.min.js');
    const { buildingModel, architectureMaterial } = await import('/js/battlefield-models.mjs');
    const scene = new THREE.Scene();
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(384,384);
    const camera = new THREE.OrthographicCamera(-1,1,1,-1,1,5000);
    const texture = await new THREE.TextureLoader().loadAsync('assets/art/field/facades.png');
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = architectureMaterial(texture);
    const sun = new THREE.DirectionalLight(0xffefd5,1.9);
    sun.position.set(-600,1250,550);
    scene.add(sun,new THREE.HemisphereLight(0xfff3e0,0xadc4d4,2.1));
    gameState.waterLayout = 'river-valley';
    const atlas = document.createElement('canvas');
    atlas.width = atlas.height = 1152;
    const ctx = atlas.getContext('2d');
    const sheets = {};
    for (const style of ['kingdom','desert','host','gothic','clan']) {
        ctx.clearRect(0,0,1152,1152);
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
        sheets[style] = atlas.toDataURL('image/webp',.94).split(',')[1];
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
            fs.writeFileSync('assets/art/field/'+style+'-buildings.webp',data);
            console.log(style,data.length);
        }
    } finally {server.kill();}
}).catch(e=>{ console.error(e); process.exitCode=1; });
