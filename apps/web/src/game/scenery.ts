import * as T from 'three'
import { halos, wetTile } from './lighting'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { blocks, elevation, relays, type Block, type Frame } from '@nightfall/shared'

const surfaces = ['blue_plaster_weathered','floor_tiles_04','forest_floor','rusty_metal_02','worn_brick_wall','damaged_plaster']
export const maps = surfaces.flatMap(name => ['Diffuse','nor_gl','arm'].map(type => '/materials/'+name+'-'+type+'.webp'))
const stone = 0x9daca9, dark = 0x333e43, steel = 0x819090, pale = 0xe2e1cc, crimson = 0x99241b
type Surface = 'wall'|'floor'|'soil'|'rust'|'brick'|'plaster'|'metal'|'paint'|'lit'|'shade'
const scale:Record<Surface,number> = {wall:3.4,floor:3.1,soil:5,rust:2,brick:4,plaster:5.3,metal:1,paint:1,lit:1,shade:1}
function rng(seed: number) {
  return () => { seed = Math.imul(seed,1664525)+1013904223|0; return (seed>>>0)/4294967296 }
}

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx=c.getContext('2d')!
  const g=ctx.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#fff')
  g.addColorStop(.19,'#ffffff80')
  g.addColorStop(.54,'#ffffff20')
  g.addColorStop(1,'#ffffff00')
  ctx.fillStyle=g
  ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}

export function scenery(textures:T.Texture[], quality:number) {
  const root = new T.Group()
  const random=rng(274)
  const glowMap=glowTexture()
  const batches=new Map<Surface,T.BufferGeometry[]>()
  const lamps: { x:number; y:number; z:number; color:T.Color }[] = []
  const updates: ((frame:Frame,time:number)=>void)[]=[]
  const surfaceMaterials = new Map<Surface,T.Material>()
  const lighting=halos()
  const {glow}=lighting
  const upper=new T.Group()
  root.add(upper)
  const highBatches=new Map<Surface,T.BufferGeometry[]>()
  let above=false
  for(const [i,name] of (['wall','floor','soil','rust','brick','plaster'] as const).entries()){
    const [map,normal,arm]=textures.slice(i*3,i*3+3) as [T.Texture,T.Texture,T.Texture]
    map.colorSpace=T.SRGBColorSpace
    for (const t of [map,normal,arm]){
      t.wrapS=t.wrapT=T.RepeatWrapping
      t.anisotropy=Math.min(8,2**quality)
      t.needsUpdate=true
    }
    surfaceMaterials.set(name,new T.MeshStandardMaterial({
      map,normalMap:quality?normal:null,roughnessMap:arm,aoMap:arm,metalnessMap:name==='rust'?arm:null,
      normalScale:new T.Vector2(.65,.65),roughness:name==='floor'?.5:.93,metalness:name==='rust'?.52:.02,vertexColors:true,
    }))
  }
  if(quality>0)wetTile(surfaceMaterials.get('floor') as T.MeshStandardMaterial,textures[15]!)
  surfaceMaterials.set('metal',new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.42}))
  surfaceMaterials.set('paint',new T.MeshStandardMaterial({vertexColors:true,roughness:.8}))
  surfaceMaterials.set('lit',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  surfaceMaterials.set('shade',new T.MeshBasicMaterial({color:0x030807,transparent:true,opacity:.82,map:glowMap,depthWrite:false}))

  function batch(g:T.BufferGeometry,material:Surface,color:number){
    const p=g.getAttribute('position'), n=g.getAttribute('normal'), uv=g.getAttribute('uv')
    const colors=[],c=new T.Color(color)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(['wall','floor','brick','plaster','rust','soil'].includes(material)){
        const u=Math.abs(n.getX(i))>.65?z:x
        const v=Math.abs(n.getY(i))>.65?-z:y
        uv.setXY(i,u/scale[material],v/scale[material])
      }
      const shade=material==='lit' ? 1 : .64 + .36*Math.min(1,Math.max(0,y-elevation(z)))
      colors.push(c.r*shade,c.g*shade,c.b*shade)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const bin=above?highBatches:batches
    if(!bin.has(material)) bin.set(material,[])
    bin.get(material)!.push(g)
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,m:Surface='metal',c=steel,ry=0,rz=0,rx=0) {
    const sub=['wall','plaster','brick','soil','floor'].includes(m)
    const g=new T.BoxGeometry(w,h,d,sub?Math.ceil(w):1,sub?Math.ceil(h):1,sub?Math.ceil(d):1)
    batch(g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z),m,c)
  }
  function cyl(x:number,y:number,z:number,r:number,h:number,c=steel,axis:'x'|'y'|'z'='y',m:Surface='metal',r2=r){
    const g=new T.CylinderGeometry(r2,r,h,r<.07?5:12,1,r<.07&&h>1)
    if(axis==='x')g.rotateZ(Math.PI/2)
    if(axis==='z')g.rotateX(Math.PI/2)
    batch(g.translate(x,y,z),m,c)
  }
  function lamp(x:number,y:number,z:number,color:number,larger=false) {
    const shade=new T.Color(color)
    lamps.push({x,y,z,color:shade.multiplyScalar(larger?3.3:2.1)})
    box(x,y+.09,z,larger?1.65:.38,.12,.38,'metal',dark)
    box(x,y,z,larger?1.51:.29,.1,.24,'lit',color)
    const pool=glow(x,y-.09,z,color,larger?4.3:2.05)
    if(larger)pool.scale.y=2.25
    if(quality>=2&&larger){
      const mist=glow(x,y-1.47,z,color,4.7)
      mist.scale.y=2.84
      mist.scale.z=-1
    }
  }
  function sign(text:string,x:number,y:number,z:number,w:number,h:number,flip=false){
    const canvas=document.createElement('canvas')
    canvas.width=768;canvas.height=Math.ceil(768*h/w)
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#1c2627';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.strokeStyle='#94866b';ctx.lineWidth=4
    ctx.strokeRect(8,8,752,canvas.height-16)
    ctx.fillStyle='#ede0c5';ctx.font='bold '+canvas.height*.55+'px Georgia';ctx.textAlign='center'
    ctx.fillText(text,384,canvas.height*.7,720)
    for(let i=0;i<2800;i++){ctx.fillStyle='rgba(2,6,5,.23)';ctx.fillRect(random()*768,random()*canvas.height,1,random()*4)}
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const obj=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,color:0xccc7bc}))
    obj.position.set(x,y,z)
    if(flip)obj.rotateY(Math.PI)
    root.add(obj)
  }
  function shadow(x:number,z:number,w:number,d:number){
    batch(new T.PlaneGeometry(w*2.6,d*2.6).rotateX(-Math.PI/2).translate(x,elevation(z)+.014,z),'shade',0)
  }
  function architecture(b:Block){
    const {kind,x,z,w,h,d}=b
    const ramp=z===-19
    const y=ramp?-3.3:elevation(z)
    const height=ramp?7.2:h
    box(x,y+height/2,z,w,height,d,kind==='outer'?'brick':'plaster',kind==='outer'?0x999b9d:0xcac9c2)
    if(!ramp){
      shadow(x,z,w+1,d+.65)
      box(x,y+.69,z,w+.03,1.38,d+.03,'wall',0x829795)
      for (const v of [.11,1.41,3.65])box(x,y+v,z,w+.068,v===.11?.21:.072,d+.068,'rust',0x736c5c)
    }
  }
  function plane(w:number,d:number,y:number,z:number,step:number,material:Surface,color:number,ceiling=false){
    const geo=new T.PlaneGeometry(w,d,Math.ceil(w/step),Math.ceil(d/step))
    geo.rotateX(ceiling?Math.PI/2:-Math.PI/2).translate(0,y,z)
    batch(geo,material,color)
  }
  plane(85,49,-.04,8.5,1.7,'soil',0x89938c)
  plane(40,32,-.001,0,.46,'floor',0x99aaa9)
  plane(40,32,3.85,0,1,'plaster',0x777e7a,true)
  box(0,-3.401,-26.5,22,.2,9,'floor',stone)
  box(0,.56,-26.5,22,.2,9,'plaster',stone)
  for(const side of [-1,1]) {
    for(let i=0;i<24;i++)box(side*7,-.145-i*.1375,-16.125-i*.25,3,.15,.25,'plaster',stone)
    box(side*7,2.13,-19,3,.18,6.86,'plaster',0x777975,0,0,-Math.atan(.55))
    lamp(side*7,1.45,-19,0xff4625)
    lamp(side*6,-.06,-25.6,0xff4a28,true)
  }
  // Upper storeys, parapets and a central clock tower.
  above=true
  box(0,7,0,40.2,6.4,32.1,'brick',0x827e79)
  box(0,10.5,0,41,.84,33,'rust',dark)
  for(const y of [3.96,7.05,10.1])box(0,y,0,40.9,.27,32.8,'plaster',0x8f9594)
  box(0,9,13,6.1,10.5,7.3,'brick',0x968f85)
  box(0,14.3,13,6.6,.37,7.8,'rust',dark)
  cyl(0,16.7,13,5,5,dark,'y','rust',.12)
  cyl(0,19.75,13,.07,2.3,0x53524b)
  cyl(0,11.8,16.69,1.59,.22,0x382c21,'z')
  cyl(0,11.8,16.83,1.32,.07,0xb19068,'z','lit')
  for(let i=0;i<12;i++)box(Math.sin(i*Math.PI/6)*1.12,11.8+Math.cos(i*Math.PI/6)*1.12,16.89,.075,.23,.045,'metal',dark,0,-i*Math.PI/6)
  box(0,12.28,16.91,.09,1.1,.05,'metal',dark)
  box(.26,12.06,16.91,.09,.84,.06,'metal',dark,0,-.8)
  function windowBay(x:number,y:number) {
    const warm=random()>.65
    box(x,y,16.18,1.63,2.32,.29,'rust',dark)
    for(const s of [-1,1])for(const r of [-1,1]){
      const lit=warm && random()>.22
      box(x+s*.354,y+r*.5,16.335,.63,.91,.05,lit?'lit':'metal',lit?0xba6737:0x0c171b)
      if(!lit && random()>.62)box(x,y+r*.53,16.41,1.65,.145,.06,'rust',0x9f7b58,0,random()-.5)
    }
    box(x,y-1.16,16.33,1.97,.14,.47,'plaster',stone)
    if(warm)glow(x,y,16.56,0xfe7231,2)
  }
  for(const s of [-1,1]){
    above=true
    for(const x of [4.3,7,9.8,12.6,15.4,18.2]){
      windowBay(s*x,5.56);windowBay(s*x,8.64)
      above=false
      if(x<12 || x>16)windowBay(s*x,1.96)
      above=true
    }
    above=false
    for(const x of [2.46,11.1,16.8,19.65]){
      box(s*x,2,16.36,.63,4,.68,'brick',stone)
      box(s*x,.33,16.36,.84,.66,.83,'plaster',dark)
    }
    for(const x of [2.18,11.7,16.12])lamp(s*x,2.6,16.88,0xff351b)
  }
  box(0,3.75,16.99,6.8,.36,2.14,'rust',dark)
  sign('GREYMOOR   SANATORIUM',0,3.55,18.09,5.9,.68)
  for(const s of [-1,1]){
    for(const x of [1.95,2.8])cyl(s*x,1.76,17.6,.144,3.6,stone,'y','plaster')
    for(const x of [1.45,1.63])cyl(s*x,3.53,0,.055,31,0x964b32,'z','rust')
    for(const z of [-1.91,1.91])cyl(0,3.47,z,.058,39,0xbc9977,'x','rust')
  }
  for(const z of [-12,-5,2,9,14])lamp(0,3.43,z,z===-5||z===9?0xff5032:0xc3efff,true)
  for(const x of [-16,-7,7,16])for(const z of [-9,0,9])lamp(x,3.39,z,random()>.4?0x9ecde2:0xff7847,true)
  sign('RECEPTION',-1,1.4,6.51,2.48,.45)
  for(const [i,x] of [-15,-7,7,15].entries()){
    box(x,3.25,-2.5,2.46,1.21,.38,'plaster',stone)
    sign(['TREATMENT','WARD   A','WARD   B','SURGERY'][i]!,x,3.15,-2.296,2.08,.49)
  }
  for(const x of [-7,7]){
    box(x,3.38,-16,3.1,1.02,.34,'plaster',stone)
    sign('↓  BASEMENT',x,3.32,-15.8,2.34,.48)
  }
  sign('SERVICE   EXIT',0,3.42,31.61,4,.54,true)
  const exitLight=new T.Mesh(new T.BoxGeometry(3.85,.085,.14),new T.MeshBasicMaterial({color:0xe1281a}))
  exitLight.position.set(0,3.08,31.67)
  root.add(exitLight)
  const signal=glow(0,3.08,31.6,0x45ffc2,4.8)
  updates.push(frame=>{
    signal.visible=frame.relays.filter(value=>value>=1).length>=frame.required
    exitLight.material.color.setHex(signal.visible?0x58ffc6:0xe1281a)
  })
  for(const x of [-2.6,2.6]){cyl(x,1.9,31.75,.163,3.85,dark);lamp(x,3.88,31.75,0xdc3123)}
  for(let i=0;i<2;i++) {
    box(i?1.22:-1.22,1.6,32,2.42,3.2,.16,'rust',0x784f37)
    for(let k=0;k<6;k++)box((i?0:-2.44)+k*.41,1.6,31.9,.047,3.2,.08,'metal',dark)
  }

  for(const b of blocks){
    const {x,z,w,h,d,kind}=b
    const y=elevation(z)
    if(kind==='wall'||kind==='outer') {architecture(b);continue}
    if(kind==='gate') continue
    if(kind==='fence'){
      const count=Math.ceil((w+d)/.43)
      for(let i=0;i<count;i++)cyl(x+(i/count-.5)*w,h/2,z+(i/count-.5)*d,.043,h+.16*random(),dark)
      for(const v of [.45,2.55,2.82])box(x,v,z,w,.073,d,'rust',dark)
      continue
    }
    if(kind==='door'){
      const horizontal=w>d
      const group=new T.Group()
      group.position.set(x,y,z)
      if(!horizontal)group.rotation.y=Math.PI/2
      const door=new T.Mesh(new T.BoxGeometry(2.38,2.8,.14),new T.MeshStandardMaterial({color:0x9a9389,map:textures[9],roughness:.68}))
      door.position.y=1.4
      group.add(door)
      for(const side of [-1,1]){
        const bar=new T.Mesh(new T.BoxGeometry(1.46,.086,.15),new T.MeshStandardMaterial({color:0xaba897,metalness:.28}))
        bar.position.set(0,-.29,side*.124)
        door.add(bar)
        const slit=new T.Mesh(new T.BoxGeometry(1.1,.43,.028),new T.MeshBasicMaterial({color:0x142026}))
        slit.position.set(0,.49,side*.08)
        door.add(slit)
      }
      root.add(group)
      let previous=0
      updates.push((frame,t)=>{
        const open=frame.open.includes(b.id)
        const speed=previous?Math.min(1,(t-previous)*9):1
        previous=t
        door.position.x+=((open?2.4:0)-door.position.x)*speed
        group.visible=door.position.x<2.38
      })
      continue
    }
    shadow(x,z,w+1,d+.8)
    if(kind==='locker'){
      box(x,y+1.15,z,w,2.3,d,'rust',0x58665f)
      for(const s of [-1,1])for(const r of [-1,1]){
        box(x+s*.33,y+1.13,z+r*.56,.627,2.19,.04,'wall',0x657d79)
        box(x+s*.33,y+1.58,z+r*.59,.216,.085,.019,'metal',steel)
        box(x+s*.33,y+1.58,z+r*.602,.18,.058,.011,'paint',0x998f78)
        for(let i=0;i<7;i++)box(x+s*.33,y+2-i*.048,z+r*.594,.391,.022,.042,'metal',black())
        box(x+s*.12,y+1.03,z+r*.605,.035,.255,.08,'metal',pale)
      }
    }
    if(kind==='desk'||kind==='rack'){
      const desk=kind==='desk'
      box(x,y+h-.04,z,w,.093,d,'rust',0x885d38)
      if(desk){
        box(x,y+h/2,z,w-.18,h-.07,d-.1,'wall',0x615247)
        // Deep-backed CRT with a recessed lens, vent slots and raised keyboard rows.
        const px=x-.6,py=y+h
        box(px,py+.035,z,.34,.07,.29,'metal',dark)
        box(px,py+.257,z-.091,.427,.318,.494,'plaster',0x9d9583)
        box(px,py+.265,z+.103,.545,.407,.154,'plaster',pale)
        box(px,py+.283,z+.181,.463,.313,.022,'metal',dark)
        box(px,py+.283,z+.194,.432,.283,.01,'metal',0x121b19)
        for(let j=0;j<7;j++){
          box(px,py+.284+j*.014,z-.155,.43,.005,.172,'metal',black())
          box(px-.091+j*.032,py+.084,z+.186,.016,.012,.023,'paint',dark)
        }
        box(px+.207,py+.091,z+.188,.018,.012,.011,'lit',0xff5823)
        box(px+.048,py+.019,z+.377,.527,.031,.173,'metal',dark)
        for(let row=0;row<4;row++)for(let col=0;col<12;col++){
          box(px-.17+col*.04,py+.04,z+.321+row*.037,.036,.013,.032,'paint',row===0?steel:pale)
        }
        for(let i=0;i<9;i++)box(x+random(),y+h+.01+i*.003,z+random()*.5-.2,.28,.004,.37,'paint',pale,random())
      }else{
        for(const s of [-1,1])for(const r of [-1,1])box(x+s*w*.48,y+h/2,z+r*d*.48,.047,h,.047,'rust',0x988e7e)
        for(let i=0;i<4;i++){
          box(x,y+.18+i*.51,z,w,.06,d,'rust',0xb5b2a3)
          for(const s of [-1,1]){
            box(x,y+.18+i*.51,z+s*d*.51,w,.045,.018,'metal',dark)
            box(x+w*.31,y+.18+i*.51,z+s*(d*.51+.014),.18,.038,.014,'paint',0xb5ae94)
          }
          for(let n=0;n<7;n++){
            const px=x+(random()-.5)*w*.77,pz=z+(random()-.5)*d*.8,py=y+.21+i*.51
            if(n%2){
              const h=.14+random()*.14
              cyl(px,py+h/2,pz,.076,h,0x3c4038)
              cyl(px,py+h*.54,pz,.077,.071,0xb8aa8c,'y','plaster')
              cyl(px,py+h*.63,pz,.078,.009,crimson)
              cyl(px,py+h,pz,.048,.057,dark)
            }else{
              const angle=(random()-.5)*.54
              box(px,py+.15,pz,.21,.29,.18,'rust',0xa79378,angle)
              box(px,py+.215,pz,.14,.072,.184,'plaster',0xb1a38e,angle)
              box(px,py+.14,pz,.017,.282,.183,'paint',0x7f6b48,angle)
            }
          }
        }
      }
    }
    if(kind==='bed'||kind==='slab'){
      box(x,y+.62,z,w,.14,d,'metal',dark)
      box(x,y+.768,z,w-.03,.2,d,'wall',kind==='slab'?0x453b33:pale)
      box(x,y+.917,z-.75,.85,.16,.44,'plaster',pale)
      box(x,y+.904,z+.38,w+.02,.105,1.23,'wall',kind==='slab'?0x87392a:0x718285)
      for(const s of [-1,1]){
        for(const r of [-1,1]){
          cyl(x+s*.54,y+.596,z+r*1.11,.036,1.03,stone)
          cyl(x+s*.54,y+.112,z+r*1.11,.104,.076,dark,'x')
        }
        for(let i=0;i<3;i++)cyl(x,y+1.09-.15*i,z+s*1.11,.032,1.14,stone,'x')
      }
      if(kind==='slab'){
        cyl(x,3,z,.048,1.7)
        cyl(x,2.265,z,.51,.28,steel,'y','metal',.22)
        cyl(x,2.11,z,.438,.035,0xdce6c7,'y','lit')
      }
    }
    if(kind==='crate'){
      box(x,y+h/2,z,w,h,d,'rust',0x947457)
      for(const s of [-1,1]){
        for(const r of [-1,1])box(x+s*w*.43,y+h/2,z+r*d*.5,.185,h,.09,'rust',leather())
        for(const v of [.1,h-.1])box(x,y+v,z+s*d*.5,w,.17,.125,'rust',leather())
      }
    }
    if(kind==='tank'){
      cyl(x,y+h/2,z,w/2,h,dark,'y','rust')
      for(let j=0;j<4;j++)cyl(x,y+.2+j*(h-.4)/3,z,w/2+.05,.12,steel)
    }
    if(kind==='med'){
      box(x,y+.64,z,1.21,1.28,.78,'wall',0xb6c6bd)
      for(const s of [-1,1]){
        box(x+.54,y+.83,z+s*.443,.04,.31,.043,'metal',steel)
        box(x,y+1.25,z+s*.418,1.19,.038,.055,'metal',dark)
        box(x,y+.505,z+s*.408,1.2,.04,.048,'metal',dark)
        box(x,y+.86,z+.404*s,.38,.105,.03,'paint',crimson)
        box(x,y+.86,z+.404*s,.105,.38,.03,'paint',crimson)
        for(let j=0;j<3;j++)box(x,y+.14+j*.13,z+.404*s,.95,.024,.02)
      }
      const halo=glow(x,y+1.44,z,0x67f1bc,.98)
      updates.push(f=>{halo.visible=!f.used.includes(b.id)})
    }
    if(kind==='relay'){
      box(x,y+.77,z,w,1.5,d,'rust',0x675439)
      for(const s of [-1,1]){
        for(let i=0;i<7;i++)box(x,y+.23+i*.071,z+s*.66,1.17,.032,.042,'metal',black())
        box(x,y+1.13,z+s*.65,1.15,.53,.1,'metal',dark)
        for(let i=0;i<4;i++)box(x-.37+i*.25,y+1.13,z+s*.76,.105,.22,.14,'paint',i%2?crimson:pale)
        cyl(x+s*.64,y+1.01,z,.086,2.1,steel)
      }
      cyl(x,y+1.69,z,.395,.34,steel,'y','rust')
      const index=relays.indexOf(b)
      const lens=new T.Mesh(new T.CylinderGeometry(.16,.17,.25,12),new T.MeshBasicMaterial({color:0xff9c3c}))
      lens.position.set(x,y+1.98,z)
      root.add(lens)
      const halo=glow(x,y+1.98,z,0xff7b20,2.5)
      updates.push((f,time)=>{
        const live=f.relays[index]!>=1
        lens.material.color.setHex(live?0x74ffd3:0xff9c3c)
        halo.visible=!live
        halo.scale.setScalar(2+.38*Math.cos(time*3.3))
      })
    }
    if(kind==='rock'){
      const rock=new T.DodecahedronGeometry(.96,1)
      rock.setIndex(Array.from({length:rock.getAttribute('position').count},(_,i)=>i))
      batch(rock.scale(1,.82,1).rotateY(random()*3).translate(x,.19,z),'plaster',dark)
    }
  }
  function black(){return 0x141c20}
  function leather(){return 0x564735}
  // Scattered records, broken tiles and a rust-coloured trail from the operating room.
  for(const [cx,cz] of [[-1,7.5],[1,-6],[5,11],[14,-8],[-16,-3],[2,15],[-5,-6]] as const){
    for(let i=0;i<26;i++){
      const x=cx+(random()-.5)*4,z=cz+(random()-.5)*3
      const size=i%4===0?.18:.05*random()+.025
      box(x,.007+i*.0004,z,size,.004,size*1.37,'plaster',i%4?0x545759:0xaba28b,random()*6)
    }
  }
  for(let i=0;i<75;i++){
    const z=-12+random()*25
    const x=z<-2.5?14.8+(random()-.5)*1.8:Math.sin(z*.55)+(random()-.5)*.9
    const size=.009+random()**5*.133
    const spot = new T.CircleGeometry(size,9).scale(1,.53+random(),1).rotateX(-Math.PI/2).rotateY(i).translate(x,.005+i*.00004,z)
    batch(spot,'rust',0x48110d)
  }
  for(const x of [-2.72,2.7]){
    for(let i=0;i<3;i++){
      const z=-10+i*8.7+x*.5
      const curve=new T.CatmullRomCurve3([new T.Vector3(x,3.8,z),new T.Vector3(x*.92,2.83,z+1.3),new T.Vector3(x*.73,3.45,z+3.8)])
      batch(new T.TubeGeometry(curve,15,.019,5,false),'metal',black())
    }
  }
  // Bake local lamp falloff into subdivided surfaces once, leaving a single live point light.
  const floorObstacles=blocks.filter(b=>b.kind!=='door'&&b.z>=-16&&b.z<=16)
  for(const bin of [batches,highBatches])for(const [key,parts] of bin){
    const geo=mergeGeometries(parts)
    if(['wall','floor','brick','plaster','soil'].includes(key)){
      const pos=geo.getAttribute('position'),c=geo.getAttribute('color')
      const light=new T.Color()
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        light.setRGB(.33,.4,.47)
        for(const p of lamps){
          const d=(x-p.x)**2+(z-p.z)**2+(y-p.y)**2
          if(d<36){
            const k=3.85/(1+d)-.103
            light.r+=p.color.r*k
            light.g+=p.color.g*k
            light.b+=p.color.b*k
          }
        }
        if(key==='floor'&&z>=-16){
          let nearest=1.12
          for(const b of floorObstacles){
            const dx=Math.abs(x-b.x)-b.w*.5
            if(dx>=nearest)continue
            const dz=Math.abs(z-b.z)-b.d*.5
            if(dz<nearest)nearest=Math.min(nearest,Math.hypot(Math.max(0,dx),Math.max(0,dz)))
          }
          light.multiplyScalar(.34+.66*T.MathUtils.smoothstep(nearest,0,1.12))
        }
        c.setXYZ(i,c.getX(i)*light.r,c.getY(i)*light.g,c.getZ(i)*light.b)
      }
    }
    const mesh=new T.Mesh(geo,surfaceMaterials.get(key))
    mesh.receiveShadow=key!=='shade'
    mesh.castShadow=['wall','rust','brick','paint','metal'].includes(key)
    const group=bin===highBatches?upper:root
    group.add(mesh)
    for(const part of parts)part.dispose()
  }
  const flicker=new T.PointLight(0xff3b1c,7,7)
  flicker.position.set(-2.2,2.37,17.5)
  root.add(flicker)
  updates.push((_,t)=>{flicker.intensity=6+Math.sin(t*9)*1.2+(Math.sin(t*15)>.93?-4:0)})
  addForest(root,random,quality)
  const sync=lighting.build(root)
  sync()
  function cull(camera:T.Camera){
    const {x,y,z}=camera.position
    // The opaque ceiling hides the upper floors from inside the hospital.
    upper.visible=y>3.8||z>15.7||Math.abs(x)>19.7
  }
  function update(frame:Frame,time:number){
    for(const fn of updates)fn(frame,time)
    sync()
  }
  return {root,update,cull,glowMap}
}

function addForest(root:T.Group,random:()=>number,quality:number){
  const trunks=blocks.filter(b=>b.kind==='tree').map(b=>new T.Vector3(b.x,0,b.z))
  const distant:T.Vector3[]=[]
  for(let i=0;i<74+quality*20;i++){
    const a=random()*Math.PI*2
    const r=(34+random()*19)/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))
    distant.push(new T.Vector3(Math.cos(a)*r,-.5,Math.sin(a)*r))
  }
  const parts=[new T.CylinderGeometry(.085,.49,14,8).translate(0,7,0)]
  for(let i=0;i<30;i++){
    const y=3.2+i*.36,angle=i*2.39,len=(15-y)*.245+random()*.42
    parts.push(new T.CylinderGeometry(.02,.094,len,5,1,true).rotateZ(1.82).translate(-len*.48,y,0).rotateY(angle))
    if(i>3)parts.push(new T.CylinderGeometry(.02,.62,len,6,1,true).scale(1,1,.67).rotateZ(-1.38).translate(-len*.45,y+.17,0).rotateY(angle))
  }
  const far=[new T.CylinderGeometry(.08,.45,14,6,1,true).translate(0,7,0)]
  for(let j=0;j<5;j++)far.push(new T.ConeGeometry(2.9-j*.37,6-j*.3,8,1,true).translate(0,6+j*1.84,0))
  const temp=new T.Object3D()
  for(const [points,shape] of [[distant,far],[trunks,parts]] as const){
    const pine = new T.InstancedMesh(mergeGeometries(shape),new T.MeshStandardMaterial({color:0x172725,roughness:.95}),points.length)
    points.forEach((p,i)=>{
      temp.position.copy(p)
      temp.rotation.y=random()*6.28
      temp.scale.set(1,.73+random()*.8,1)
      temp.updateMatrix()
      pine.setMatrixAt(i,temp.matrix)
    })
    root.add(pine)
  }
}
