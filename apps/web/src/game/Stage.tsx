import { useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useTexture } from '@react-three/drei'
import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import {
  active, blocks, direction, distance, elevation, entryFraction, isOpen, type Actor, type Killer,
} from '@nightfall/shared'
import { useFrameData } from '../network'
import { usePreferences } from '../preferences'
import { maps, scenery } from './scenery'
import { type Controls } from './controls'

type Asset = {scene:T.Group; animations:T.AnimationClip[]}

function makeFigure(source:Asset,killer:boolean,shade:number,grain:T.Texture,shadowMap:T.Texture) {
  const root=clone(source.scene)
  const contact=new T.Mesh(new T.PlaneGeometry(2.4,1.7),new T.MeshBasicMaterial({color:0x010506,map:shadowMap,transparent:true,opacity:.95,depthWrite:false}))
  contact.rotateX(-Math.PI/2)
  contact.position.y=.024
  root.add(contact)
  const mixer=new T.AnimationMixer(root)
  const actions=new Map(source.animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
  const scale=killer?1.11:1
  root.scale.set(scale,scale,scale)
  root.traverse(obj=>{
    if(obj instanceof T.SkinnedMesh){
      obj.castShadow=true
      obj.frustumCulled=false
      obj.material=obj.material.clone()
      obj.material.map=grain
      obj.material.normalScale?.set(.27,.27)
      if(!killer)obj.material.color.setHex([0xffffff,0x8dc7ed,0xffc0a9,0xbfd7b1,0xe6c4ff][(shade+5)%5]!)
      obj.material.color.multiplyScalar(2.8)
    }
  })
  let clip:T.AnimationAction|undefined
  let placed=false
  function update(a:Actor,dt:number,yaw:number){
    const pos=new T.Vector3(a.x,elevation(a.z),a.z)
    contact.visible=a.z>=-16||a.z<=-22
    if(!placed || root.position.distanceTo(pos)>2)root.position.copy(pos)
    else root.position.lerp(pos,1-Math.exp(-19*dt))
    const delta=-yaw-root.rotation.y
    root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(placed ? 1-Math.exp(-20*dt):1)
    placed=true
    const key = a.life==='down'||a.life==='lost'?'Down':a.life==='escaped'?'Escape':
      a.attack>.85?'Attack':a.hit>1?'Hit':a.doing==='Escape'&&a.progress>.6?'Escape':
      a.doing?'Interact':a.crouch?'Crouch':a.sprint?'Run':a.moving?'Walk':'Idle'
    const next=actions.get(key)!
    if(next!==clip){
      clip?.fadeOut(.125)
      next.reset().fadeIn(.125).play()
      clip=next
    }
    clip.timeScale=a.crouch&&!a.moving?.035:1
    mixer.update(dt)
  }
  return {root,update,dispose(){
    mixer.stopAllAction()
    contact.material.dispose()
    contact.geometry.dispose()
    root.traverse(obj=>{if(obj instanceof T.SkinnedMesh){obj.skeleton.dispose();obj.material.dispose()}})
  }}
}

function weapon(kind:Killer,texture:T.Texture){
  const root=new T.Group()
  const rust=new T.MeshStandardMaterial({map:texture,metalness:.46,roughness:.52,color:0x989ca2})
  const edge=new T.MeshStandardMaterial({color:0xc9c9b9,metalness:.45,roughness:.28})
  const grip=new T.MeshStandardMaterial({color:0x342622})
  const blood=new T.MeshStandardMaterial({color:0x640e07,roughness:.34})
  const length=kind==='veil'?.66:1
  const width=kind==='riven'?.22:kind==='veil'?.07:.142
  function part(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){
    const mesh=new T.Mesh(g,m)
    mesh.position.set(x,y,z)
    root.add(mesh)
    return mesh
  }
  part(new T.CylinderGeometry(.031,.04,.38,14),grip,0,-.17,0)
  part(new T.BoxGeometry(.068,.05,.29),rust,0,.004,.026)
  const blade=new T.BoxGeometry(.037,length,width)
  const uv=blade.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*width)
  part(blade,rust,0,.514*length,0)
  part(new T.BoxGeometry(.038,length,.015),edge,0,.514*length,-width*.5)
  part(new T.BoxGeometry(.039,length*.45,.018),blood,0,.78*length,width*.46)
  for(let i=0;i<4;i++)part(new T.CylinderGeometry(.011,.011,.054,8),edge,0,.045+i*.043,.015).rotateZ(Math.PI/2)
  if(kind!=='veil')for(let i=0;i<17;i++){
    part(new T.ConeGeometry(.023,.056,4),i%3?edge:blood,0,.22+i*.045,width*.54).rotateX(1.01)
  }
  if(kind==='trapper')part(new T.TorusGeometry(.125,.021,6,18,Math.PI),rust,0,.95,-.12).rotateY(Math.PI/2)
  root.rotation.set(-.7,0,-.16)
  root.position.set(.39,-.43,-.63)
  root.scale.setScalar(.8)
  return root
}

function rain(count:number){
  const g=new T.BufferGeometry()
  const data=new Float32Array(count*6)
  for(let i=0;i<data.length;i+=6){
    data[i]=Math.random()*35-17.5
    data[i+1]=Math.random()*15
    data[i+2]=Math.random()*35-17.5
    data[i+3]=data[i]!+.025
    data[i+4]=data[i+1]!+.32
    data[i+5]=data[i+2]!
  }
  const p=new T.BufferAttribute(data,3)
  g.setAttribute('position',p)
  const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:0xa0c9e2,transparent:true,opacity:.24,depthWrite:false}))
  lines.frustumCulled=false
  return {lines,update(dt:number,x:number,z:number){
    lines.position.set(x,0,z)
    lines.visible=Math.abs(x)>20||z>16
    if(!lines.visible)return
    for(let i=0;i<data.length;i+=6){
      data[i+1]=(data[i+1]!+15-dt*13)%15
      data[i+4]=data[i+1]!+.32
    }
    p.needsUpdate=true
  }}
}

function cleanup(group:T.Object3D,preserve:T.Texture[]){
  const disposed=new Set<unknown>()
  group.traverse(obj=>{
    if(!(obj instanceof T.Mesh || obj instanceof T.LineSegments || obj instanceof T.Sprite))return
    if(!disposed.has(obj.geometry) && !(obj instanceof T.Sprite)){
      obj.geometry.dispose()
      disposed.add(obj.geometry)
    }
    const m=obj.material
    if(!disposed.has(m)){
      if(m.map && !preserve.includes(m.map))m.map.dispose()
      m.dispose()
      disposed.add(m)
    }
  })
}
interface Props {
  id:string
  kind:Killer
  controls:MutableRefObject<Controls | null>
  loaded:()=>void
}
export function Stage({id,kind,controls,loaded}:Props){
  const textures=useTexture(maps)
  const survivor=useGLTF('/models/survivor.glb')
  const killer=useGLTF('/models/'+kind+'.glb')
  const quality=usePreferences(s=>['Low','Medium','High','Ultra'].indexOf(s.quality))
  const motion=usePreferences(s=>s.motion)
  const shadows=usePreferences(s=>s.shadows)
  const {scene,camera,gl}=useThree()
  const draw=useRef<((dt:number,time:number)=>void)|null>(null)

  useLayoutEffect(()=>{
    const cam=camera as T.PerspectiveCamera
    const world=scenery(textures,quality)
    const {root}=world
    const environment = new T.HemisphereLight(0xd6eaff,0x819096,1.48)
    root.add(environment)
    const moon=new T.DirectionalLight(0xa7d5ff,2.12)
    moon.position.set(-20,35,-14)
    moon.castShadow=shadows&&quality>0
    const extent=34
    Object.assign(moon.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:90,near:.1})
    moon.shadow.camera.updateProjectionMatrix()
    moon.shadow.bias=-.00037
    moon.shadow.normalBias=.04
    // The architecture and moon are stationary. Reserve per-frame shadows for Ultra.
    moon.shadow.autoUpdate=quality===3
    moon.shadow.needsUpdate=true
    moon.shadow.mapSize.setScalar(quality>1?2048:1024)
    root.add(moon)
    gl.shadowMap.enabled=moon.castShadow
    gl.shadowMap.type=T.PCFShadowMap
    gl.toneMapping=T.ACESFilmicToneMapping
    gl.toneMappingExposure=1.24
    scene.background=new T.Color(0x274052)
    scene.fog=new T.FogExp2(0x253d4b,.037)
    const lamp=new T.SpotLight(0xffedcc,58,22,.47,.62,1.55)
    lamp.castShadow=shadows&&quality===3
    lamp.shadow.mapSize.setScalar(512)
    lamp.shadow.bias=-.0006
    root.add(lamp,lamp.target)
    const warning=new T.PointLight(0xff371c,9,8,1.7)
    warning.position.set(0,3.16,9)
    if(quality>0)root.add(warning)
    const blade=weapon(kind,textures[9]!)
    blade.visible=false
    cam.add(blade)
    const drops=rain([0,350,770,1300][quality]!)
    if(quality && motion)root.add(drops.lines)
    const figures=new Map<string,ReturnType<typeof makeFigure>>()
    const traps=Array.from({length:3},()=>{
      const wire=new T.Mesh(new T.TorusGeometry(.78,.038,6,24),new T.MeshStandardMaterial({color:0x4e3e35,emissive:0x47160c}))
      wire.rotateX(-Math.PI/2)
      root.add(wire)
      wire.visible=false
      return wire
    })
    scene.add(cam,root)
    loaded()
    draw.current=(dt,time)=>{
      const frame=useFrameData.getState().frame
      const view=controls.current?.view
      if(!frame||!view)return
      const user=frame.actors.find(p=>p.id===id)
      if(!user)return
      const observing=user.life==='escaped'||user.life==='lost'
      const me=(observing ? frame.actors.find(a=>a.role==='survivor'&&active(a)&&a.hidden===-1) : user)??user
      const first=me.role==='killer'
      const yaw=me===user?view.yaw:me.yaw
      const pitch=me===user?view.pitch:-.19
      for(const [i,actor] of frame.actors.entries()){
        let obj=figures.get(actor.id)
        if(!obj){
          obj=makeFigure(actor.role==='killer'?killer:survivor,actor.role==='killer',i-1,textures[15]!,world.glowMap)
          figures.set(actor.id,obj)
          root.add(obj.root)
        }
        obj.root.visible=actor.hidden===-1 && actor.life!=='escaped' && actor.life!=='lost' && !(actor===me&&first)
        if(actor.hidden!==-2)obj.update(actor,dt,actor===me?yaw:actor.yaw)
      }
      const avatar=figures.get(me.id)!.root
      const f=direction(yaw)
      const base=avatar.position
      const bob=motion && me.moving?Math.sin(time*(me.sprint?18:12))*.027:0
      const eye=first?1.81:me.life==='down'?.64:me.crouch?1.13:1.55
      const origin=new T.Vector3(base.x,base.y+eye+bob,base.z)
      const dir=new T.Vector3(f.x*Math.cos(pitch),Math.sin(pitch),f.z*Math.cos(pitch))
      const right=new T.Vector3(-f.z,0,f.x)
      cam.position.copy(origin)
      if(!first){
        const desired=origin.clone().addScaledVector(dir,-2.64).addScaledVector(right,.54)
        desired.y=Math.min(origin.y+1.32,Math.max(base.y+.36,desired.y+.28))
        desired.y=Math.min(elevation(desired.z)+3.26,Math.max(elevation(desired.z)+.34,desired.y))
        let fraction=1
        for(const b of blocks){
          if(isOpen(b,frame.open))continue
          const t=entryFraction(origin,desired,b,.18)
          if(t<fraction && origin.y+(desired.y-origin.y)*t<elevation(b.z)+b.h+.14)fraction=t
        }
        cam.position.lerp(desired,Math.max(0,fraction-.018))
        if(fraction<.31 || me.hidden>=0)avatar.visible=false
      }
      cam.rotation.set(pitch,-yaw,motion&&me.hit>1?Math.sin(time*24)*.035:0,'YXZ')
      const fov=usePreferences.getState().fov+(me.sprint&&motion?5:0)
      if(Math.abs(cam.fov-fov)>.01){
        cam.fov=T.MathUtils.damp(cam.fov,fov,10,dt)
        cam.updateProjectionMatrix()
      }
      lamp.visible=me.light&&me.hidden<0
      lamp.position.copy(origin).addScaledVector(right,.25)
      lamp.target.position.copy(cam.position).addScaledVector(dir,9)
      blade.visible=first
      if(first){
        const cut=Math.sin(Math.min(1,Math.max(0,(1.45-me.attack)/.56))*Math.PI)
        blade.position.set(.38-.68*cut,-.43+bob+.08*cut,-.61)
        blade.rotation.set(-.65-.93*cut,.22,-.19+1.6*cut)
      }
      traps.forEach((trap,i)=>{
        const p=frame.traps[i]
        trap.visible=!!p
        if(p)trap.position.set(p.x,elevation(p.z)+.054,p.z)
      })
      const outside=me.z>16||Math.abs(me.x)>20
      warning.intensity=16+Math.sin(time*7)*2+(Math.sin(time*23)>.96?-13:0)
      moon.intensity=T.MathUtils.damp(moon.intensity,outside?2.12:.48,4,dt)
      environment.intensity=T.MathUtils.damp(environment.intensity,first?1.05:outside?1.22:.72,4,dt)
      if(scene.fog instanceof T.FogExp2)scene.fog.density=T.MathUtils.damp(scene.fog.density,outside?.038:.026,3,dt)
      if(quality&&motion)drops.update(dt,me.x,me.z)
      world.update(frame,time)
      // Fade shadows at distance without keeping distant characters animated on screen.
      for(const actor of frame.actors){
        if(distance(actor,me)>32)figures.get(actor.id)!.root.visible=false
      }
    }
    return ()=>{
      draw.current=null
      for(const fig of figures.values()){root.remove(fig.root);fig.dispose()}
      cam.remove(blade)
      scene.remove(cam,root)
      cleanup(root,textures)
      cleanup(blade,textures)
      moon.shadow.dispose()
      lamp.shadow.dispose()
      world.glowMap.dispose()
    }
  },[scene,camera,gl,quality,motion,shadows,controls,id,kind,loaded,survivor,killer,textures])
  useFrame(({clock},delta)=>draw.current?.(Math.min(.12,delta),clock.elapsedTime))
  return null
}
