// Render the shipped rigs directly into small WebP lobby portraits, offline.
// Run "node apps/web/tools/portraits.mjs" with Chromium installed for Playwright.
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root=fileURLToPath(new URL('..',import.meta.url))
const server=await createServer({root,configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:5191,hmr:false},
  plugins:[{
    name:'cast-review',
    resolveId:id=>id==='/portraits.js'?root+'/portraits.js':null,
    load:id=>id.endsWith('/portraits.js')?`
      import * as T from 'three'
      import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
      import {dress} from '/src/game/figure.ts'
      window.studio={T,GLTFLoader,dress}
    `:null,
  }]})
let browser
try{
  await server.listen()
  browser=await chromium.launch({args:['--enable-gpu','--enable-unsafe-swiftshader'],channel:process.env.TEST_BROWSER||undefined})
  const page=await browser.newPage()
  page.on('pageerror',err=>console.error(err.message))
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())})
  await page.route('**/cast-view',route=>route.fulfill({contentType:'text/html',body:'<script type="module" src="/portraits.js"></script>'}))
  await page.goto(server.resolvedUrls.local[0]+'cast-view')
  await page.waitForFunction(()=>window.studio)
  const images=await page.evaluate(async()=>{
    const {T,GLTFLoader,dress}=window.studio
    const gl=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
    gl.toneMapping=T.ACESFilmicToneMapping
    gl.setSize(440,440)
    gl.shadowMap.enabled=true
    gl.shadowMap.type=T.PCFShadowMap
    const scene=new T.Scene()
    const camera=new T.PerspectiveCamera(24,1,.1,5)
    function key(color,intensity,x,y,z,shadow=false){
      const light=new T.DirectionalLight(color,intensity)
      light.position.set(x,y+1.58,z)
      light.target.position.set(0,1.58,0)
      light.castShadow=shadow
      if(shadow){
        Object.assign(light.shadow.camera,{left:-.65,right:.65,top:.65,bottom:-.65,near:.01,far:9})
        light.shadow.camera.updateProjectionMatrix()
        light.shadow.mapSize.setScalar(1024)
        light.shadow.normalBias=.0015
      }
      scene.add(light,light.target)
    }
    key(0xb5e7ff,4.2,2,3,-2.7,true)
    key(0xff3519,6.7,-2,.55,2.1)
    key(0x91ccff,6,1,2,2)
    scene.add(new T.HemisphereLight(0xd8ecef,0x8f3228,.52))
    const map=await new T.TextureLoader().loadAsync('/materials/damaged_plaster-Diffuse.webp')
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.colorSpace=T.SRGBColorSpace
    const result={}
    for(const name of ['warden','riven','veil','trapper']){
      const asset=await new GLTFLoader().loadAsync('/models/'+name+'.glb')
      const model=asset.scene
      model.traverse(o=>{
        if(!o.isSkinnedMesh)return
        o.castShadow=o.receiveShadow=true
        o.geometry.setAttribute('fieldSurface',o.geometry.getAttribute('uv1'))
        dress(o.material,map,0)
      })
      scene.add(model)
      const mixer=new T.AnimationMixer(model)
      mixer.clipAction(asset.animations.find(c=>c.name==='Idle')).play()
      mixer.update(.16)
      const y=name==='trapper'?1.714:1.575
      camera.position.set(-.53,y-.083,name==='trapper'?-2.12:-1.45)
      camera.lookAt(0,y,-.1)
      gl.render(scene,camera)
      result[name]=gl.domElement.toDataURL('image/webp',.93).split(',')[1]
      scene.remove(model)
    }
    gl.dispose()
    return result
  })
  for(const [name,data] of Object.entries(images)){
    await writeFile(new URL('../public/models/'+name+'.webp',import.meta.url),Buffer.from(data,'base64'))
    console.log(name)
  }
}finally{
  await browser?.close()
  await server.close()
}
