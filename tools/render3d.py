import sys, base64, asyncio, json
from playwright.async_api import async_playwright
glb, out, ang = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv)>3 else 0
three=open('node_modules/three/build/three.module.js').read()
loader=open('node_modules/three/examples/jsm/loaders/GLTFLoader.js').read().replace("from 'three'","from 'three'")
utils=open('node_modules/three/examples/jsm/utils/BufferGeometryUtils.js').read()
html="""<html><body style="margin:0;background:transparent"><script type="importmap">{"imports":{"three":"/three.js","three/addons/":"/addons/"}}</script>
<script type="module">
import * as THREE from 'three'; import {GLTFLoader} from '/loader.js';
const S=1024; const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); r.setSize(S,S); r.setClearColor(0,0);
r.outputColorSpace=THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const sc=new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff,0x888888,2.2)); const d=new THREE.DirectionalLight(0xffffff,2.2); d.position.set(3,4,5); sc.add(d);
const cam=new THREE.PerspectiveCamera(30,1,0.01,1000);
new GLTFLoader().load('/m.glb', g=>{ const o=g.scene; o.rotation.y=ANG*Math.PI/180; sc.add(o);
 const b=new THREE.Box3().setFromObject(o), c=b.getCenter(new THREE.Vector3()), s=b.getSize(new THREE.Vector3()); const R=s.length()/2;
 const dist=R/Math.sin(15*Math.PI/180)*1.02; cam.position.set(c.x,c.y,c.z+dist); cam.lookAt(c); cam.near=dist/100; cam.far=dist*10; cam.updateProjectionMatrix();
 r.render(sc,cam); window.OUT=JSON.stringify({png:r.domElement.toDataURL('image/png'), size:[s.x,s.y,s.z], center:[c.x,c.y,c.z]}); }, undefined, e=>{window.OUT=JSON.stringify({err:String(e)})});
</script></body></html>""".replace('ANG',str(ang))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page()
        async def route(rt):
            u=rt.request.url.split('/',3)[3]
            if u=='three.js': await rt.fulfill(body=three, content_type='text/javascript')
            elif u=='loader.js': await rt.fulfill(body=loader.replace("'../utils/BufferGeometryUtils.js'","'/utils.js'"), content_type='text/javascript')
            elif u=='utils.js': await rt.fulfill(body=utils, content_type='text/javascript')
            elif u=='m.glb': await rt.fulfill(body=open(glb,'rb').read(), content_type='model/gltf-binary')
            else: await rt.fulfill(body=html, content_type='text/html')
        await pg.route('http://local/**', route)
        await pg.goto('http://local/index.html')
        await pg.wait_for_function('window.OUT', timeout=60000)
        o=json.loads(await pg.evaluate('window.OUT'))
        if 'err' in o: print('ERR',o['err']); return
        open(out,'wb').write(base64.b64decode(o['png'].split(',')[1])); print(json.dumps({'size':o['size'],'center':o['center']}))
        await b.close()
asyncio.run(main())
