import { useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useTexture } from '@react-three/drei'
import * as T from 'three'
import { makeFigure } from './figure'
import { weapon } from './weapon'
import { Playback, AdaptiveScale, resolutions } from './motion'
import {
  active, blocks, direction, distance, elevation, entryFraction, isOpen, type Killer,
} from '@nightfall/shared'
import { useFrameData } from '../network'
import { usePreferences } from '../preferences'
import { maps, scenery } from './scenery'
import { type Controls } from './controls'

function rain(count:number){
  const g=new T.BufferGeometry()
  const data=new Float32Array(count*6)
  for(let i=0;i<data.length;i+=6){
    data[i]=Math.random()*35-17.5
    data[i+1]=Math.random()*15
    data[i+2]=Math.random()*35-17.5
    data[i+3]=data[i]!
    data[i+4]=data[i+1]!
    data[i+5]=data[i+2]!
  }
  g.setAttribute('position',new T.BufferAttribute(data,3))
  const material=new T.LineBasicMaterial({color:0xa0c9e2,transparent:true,opacity:.27,depthWrite:false})
  const clock={value:0}
  material.onBeforeCompile=shader=>{
    shader.uniforms.fall=clock
    shader.vertexShader='uniform float fall;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      vec2 anchor=modelMatrix[3].xz;
      transformed.xz=mod(transformed.xz-anchor+17.5,35.)-17.5;
      transformed.y=mod(transformed.y-fall,15.);
      vec2 world=transformed.xz+anchor;
      float outside=max(step(20.,abs(world.x)),step(16.,world.y));
      transformed.xy+=vec2(.03,.27)*float(gl_VertexID%2)*outside;
    `)
  }
  const lines=new T.LineSegments(g,material)
  lines.frustumCulled=false
  return {lines,update(time:number,x:number,z:number){
    lines.position.set(x,0,z)
    lines.visible=Math.abs(x)>20||z>16
    clock.value=time*13%15
  }}
}

function cleanup(group:T.Object3D,preserve:T.Texture[]){
  const disposed=new Set<unknown>()
  group.traverse(obj=>{
    if(!(obj instanceof T.Mesh || obj instanceof T.LineSegments || obj instanceof T.Sprite))return
    if(obj instanceof T.InstancedMesh)obj.dispose()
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
  const {scene,camera,gl,setDpr}=useThree()
  const draw=useRef<((dt:number,time:number)=>void)|null>(null)

  useLayoutEffect(()=>{
    const cam=camera as T.PerspectiveCamera
    const world=scenery(textures,quality)
    const track=new Playback()
    const scale=new AdaptiveScale(resolutions[usePreferences.getState().quality])
    const origin=new T.Vector3(),dir=new T.Vector3(),right=new T.Vector3(),desired=new T.Vector3()
    let arm=1,eyeHeight=0,stride=0,swing=0,tilt=0,lastYaw=0
    let playerId=''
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
    const blade=weapon(kind,textures[9]!,textures[10]!)
    blade.visible=false
    cam.add(blade)
    const drops=quality && motion?rain([0,350,770,1300][quality]!):null
    if(drops)root.add(drops.lines)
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
      const now=performance.now()/1000
      track.read(frame,now)
      const settings=usePreferences.getState()
      const dpr=scale.update(dt,settings.adaptive&&!document.hidden)
      if(Math.abs(gl.getPixelRatio()-dpr)>.001)setDpr(dpr)
      const observing=user.life==='escaped'||user.life==='lost'
      const me=(observing ? frame.actors.find(a=>a.role==='survivor'&&active(a)&&a.hidden===-1) : user)??user
      const first=me.role==='killer'
      const yaw=me===user?view.yaw:me.yaw
      const pitch=me===user?view.pitch:-.19
      for(const [i,actor] of frame.actors.entries()){
        let obj=figures.get(actor.id)
        if(!obj){
          obj=makeFigure(actor.role==='killer'?killer:survivor,actor.role==='killer',i-1,textures[15]!,world.glowMap,moon.castShadow&&quality===3)
          figures.set(actor.id,obj)
          root.add(obj.root)
        }
        const visible=actor.hidden===-1 && actor.life!=='escaped' && actor.life!=='lost' && distance(actor,me)<36
        if(actor!==me&&!visible){obj.hide();continue}
        obj.root.visible=visible && !(actor===me&&first)
        obj.update(actor,frame.paused?0:dt,actor===me?yaw:actor.yaw,track,actor===user)
      }
      const avatar=figures.get(me.id)!.root
      const f=direction(yaw)
      const base=avatar.position
      const change=playerId!==me.id
      playerId=me.id
      if(change){lastYaw=yaw;arm=1}
      const walking=motion&&!frame.paused&&me.moving
      stride+=dt*(me.sprint?17.8:me.crouch?7:11)
      swing=T.MathUtils.damp(swing,walking?me.sprint?1:.56:0,12,dt)
      const bob=Math.sin(stride)*.021*swing
      const eye=first?1.81:me.life==='down'?.64:me.crouch?1.08:1.55
      eyeHeight=change?eye:T.MathUtils.damp(eyeHeight,eye,14,dt)
      origin.set(base.x,base.y+eyeHeight+bob,base.z)
      dir.set(f.x*Math.cos(pitch),Math.sin(pitch),f.z*Math.cos(pitch))
      right.set(-f.z,0,f.x)
      cam.position.copy(origin)
      if(!first){
        desired.copy(origin).addScaledVector(dir,-2.45).addScaledVector(right,.53)
        desired.y=Math.min(origin.y+1.32,Math.max(base.y+.36,desired.y+.32))
        desired.y=Math.min(elevation(desired.z)+3.26,Math.max(elevation(desired.z)+.34,desired.y))
        let fraction=1
        for(const b of blocks){
          if(Math.abs(origin.x-b.x)>b.w*.5+3 || Math.abs(origin.z-b.z)>b.d*.5+3 || isOpen(b,frame.open))continue
          const t=entryFraction(origin,desired,b,.18)
          if(t<fraction && origin.y+(desired.y-origin.y)*t<elevation(b.z)+b.h+.14)fraction=t
        }
        arm=Math.min(fraction,T.MathUtils.damp(arm,fraction,9,dt))
        cam.position.lerp(desired,Math.max(0,arm-.018))
        if(arm<.31 || me.hidden>=0)avatar.visible=false
      }
      cam.rotation.set(pitch,-yaw,motion&&me.hit>1?Math.sin(time*24)*.035:0,'YXZ')
      const fov=settings.fov+(me.sprint&&motion?5:0)
      if(Math.abs(cam.fov-fov)>.01){
        cam.fov=T.MathUtils.damp(cam.fov,fov,10,dt)
        cam.updateProjectionMatrix()
      }
      // Keep the shader light count constant when toggling the flashlight.
      lamp.intensity=me.light&&me.hidden<0?62:0
      lamp.position.copy(origin).addScaledVector(right,.24).addScaledVector(dir,me.crouch?.38:.19)
      lamp.target.position.copy(cam.position).addScaledVector(dir,9)
      blade.visible=first
      if(first){
        const age=1.45-me.attack+track.age(now)
        const cut=Math.sin(T.MathUtils.clamp(age/.59,0,1)*Math.PI)
        const turn=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw))
        tilt=T.MathUtils.damp(tilt,motion?T.MathUtils.clamp(turn/Math.max(.005,dt)*.019,-.09,.09):0,12,dt)
        lastYaw=yaw
        blade.position.set(.38-.68*cut-tilt*.44+Math.cos(stride*.5)*swing*.021,-.43+bob+.08*cut,-.61)
        blade.rotation.set(-.65-.93*cut+bob,.34+tilt,-.19+1.6*cut-tilt)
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
      drops?.update(time,me.x,me.z)
      world.update(frame,time)
      world.cull(cam)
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
  },[scene,camera,gl,setDpr,quality,motion,shadows,controls,id,kind,loaded,survivor,killer,textures])
  useFrame(({clock},delta)=>draw.current?.(Math.min(.12,delta),clock.elapsedTime))
  return null
}
