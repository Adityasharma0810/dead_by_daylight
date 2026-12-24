import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { active, elevation, type Actor } from '@nightfall/shared'
import type { Playback } from './motion'

type Asset = {scene:T.Group; animations:T.AnimationClip[]}

// One material and one draw per rig. The second UV set stores metalness and
// surface roughness per vertex, so metal hardware and clothing react differently.
export function dress(material:T.MeshStandardMaterial,grain:T.Texture,shade:number){
  material.map=grain
  material.color.setHex([0xffffff,0xb5dbf2,0xffc3a7,0xc4dfb0,0xdbcafa][shade]??0xffffff)
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 fieldSurface; varying vec2 gear;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\n gear=fieldSurface;')
    shader.fragmentShader='varying vec2 gear;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 fibers=texture2D(map,vMapUv).rgb;
        float grain=dot(fibers,vec3(.30,.55,.15));
        diffuseColor.rgb*=clamp(.74+grain*1.36,.67,1.48);
      `)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(gear.y+.14*(grain-.35),.16,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=gear.x;')
      .replace('#include <opaque_fragment>',`
        float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
        outgoingLight+=vec3(.18,.28,.35)*rim*(.12+gear.x)*(.25+.75*max(normal.y,0.));
        #include <opaque_fragment>
      `)
  }
}

export function makeFigure(source:Asset,killer:boolean,shade:number,grain:T.Texture,shadowMap:T.Texture,dynamicShadow:boolean) {
  const root=clone(source.scene)
  const contact=new T.Mesh(new T.PlaneGeometry(2.15,1.62),new T.MeshBasicMaterial({
    color:0x010506,map:shadowMap,transparent:true,opacity:.97,depthWrite:false,
  }))
  contact.rotateX(-Math.PI/2)
  contact.position.y=.024
  root.add(contact)
  const mixer=new T.AnimationMixer(root)
  const actions=new Map(source.animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
  root.scale.setScalar(killer?1.11:1)
  root.traverse(obj=>{
    if(obj instanceof T.SkinnedMesh){
      obj.castShadow=dynamicShadow
      // Covers the crouched and prone poses too. Avoid recomputing the skinned
      // mesh bounds (a full CPU vertex skin) on the first frame.
      obj.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1.85)
      obj.material=obj.material.clone()
      const surface=obj.geometry.getAttribute('uv1')
      if(surface){
        obj.geometry.setAttribute('fieldSurface',surface)
        dress(obj.material,grain,killer?0:(shade+5)%5)
      }
    }
  })
  let clip:T.AnimationAction|undefined
  let lastKey=''
  let placed=false
  let pace=0
  const sample={x:0,z:0}
  function update(a:Actor,dt:number,yaw:number,track:Playback,local:boolean){
    track.position(a,local,sample)
    const dx=sample.x-root.position.x,dz=sample.z-root.position.z
    const step=Math.hypot(dx,dz)
    const snap=!placed||step>1.5
    const factor=snap?1:1-Math.exp(-dt*46)
    root.position.x+=dx*factor
    root.position.z+=dz*factor
    root.position.y=elevation(root.position.z)
    contact.visible=a.z>=-16||a.z<=-22
    const delta=-yaw-root.rotation.y
    root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(snap?1:1-Math.exp(-dt*19))
    placed=true
    if(!root.visible)return
    const speed=snap||dt===0?0:Math.min(8,step*factor/dt)
    pace=T.MathUtils.damp(pace,speed,17,dt)
    const walking=active(a)&&pace>.38
    const key=a.life==='down'||a.life==='lost'?'Down':a.life==='escaped'?'Escape':
      a.attack>.85?'Attack':a.hit>1?'Hit':a.doing==='Escape'&&a.progress>.6?'Escape':
      a.doing?'Interact':a.crouch?(walking?'Crouch':'CrouchIdle'):walking?(a.sprint?'Run':'Walk'):'Idle'
    const next=actions.get(key)!
    if(next!==clip){
      const transition=key==='Hit'||key==='Attack'?.06:.16
      const stride=(k:string)=>k==='Walk'||k==='Run'||k==='Crouch'
      next.reset()
      if(clip&&stride(lastKey)&&stride(key))next.time=clip.time/clip.getClip().duration*next.getClip().duration
      if(clip)next.crossFadeFrom(clip,transition,false)
      next.play()
      clip=next
      lastKey=key
    }
    const target=key==='Run'?5.5:key==='Walk'?3.45:key==='Crouch'?1.65:0
    next.timeScale=target?T.MathUtils.clamp(pace/target,.5,1.48):1
    mixer.update(dt)
  }
  return {root,update,hide(){root.visible=false;placed=false},dispose(){
    mixer.stopAllAction()
    mixer.uncacheRoot(root)
    contact.material.dispose()
    contact.geometry.dispose()
    root.traverse(obj=>{if(obj instanceof T.SkinnedMesh){obj.skeleton.dispose();obj.material.dispose()}})
  }}
}
