import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AnimationMixer, Box3, Vector3 } from 'three'
import { AdaptiveScale, Playback } from '../apps/web/src/game/motion.ts'
import { killers } from '@nightfall/shared'

test('snapshot playback preserves walking speed under jitter and stops at a packet gap',()=>{
  const track=new Playback()
  const position={x:0,z:0}
  let f
  let previous=0
  let next=0
  for(let i=0;i<=120;i++){
    const now=i/60
    if(i===next){
      const tick=Math.round(i/4)*2
      f={tick,actors:[{id:'a',life:'healthy',x:tick/10,z:0,hidden:-1,moving:true}]}
      next=2*tick+4+(tick%6===0?1:0)
    }
    track.read(f,now)
    track.position(f.actors[0],true,position)
    if(i>12)assert.ok(Math.abs(position.x-previous-.05)<.013)
    previous=position.x
  }
  track.read(f,4)
  track.position(f.actors[0],true,position)
  assert.ok(position.x<=f.actors[0].x+.121)
  const jump={tick:122,actors:[{...f.actors[0],x:20}]}
  track.read(jump,4.1)
  track.position(jump.actors[0],false,position)
  assert.equal(position.x,20)
})

test('reappearing players never interpolate from a redacted location',()=>{
  const track=new Playback()
  const actor={id:'a',x:2,z:1,life:'healthy',moving:true,hidden:-1}
  const pose={x:0,z:0}
  track.read({tick:0,actors:[actor]},1)
  track.read({tick:2,actors:[{...actor,x:999,z:999,hidden:-2}]},1.065)
  track.read({tick:4,actors:[actor]},1.13)
  track.position(actor,false,pose)
  assert.deepEqual(pose,{x:2,z:1})
})

test('resolution adapts only to sustained pressure, respects bounds and returns to the preset',()=>{
  const scale=new AdaptiveScale(1)
  let dpr=scale.update(.13,true)
  assert.equal(dpr,1)
  for(let i=0;i<500;i++)dpr=scale.update(1/34,true)
  assert.equal(dpr,.73)
  for(let i=0;i<2400;i++)dpr=scale.update(1/60,true)
  assert.equal(dpr,1)
  for(let i=0;i<120;i++)dpr=scale.update(1/30,true)
  assert.ok(dpr<1)
  assert.equal(scale.update(1/30,false),1)
})

for(const name of ['survivor',...Object.keys(killers)])test('skinning, material channels and animation bounds / '+name,async()=>{
  const file=await readFile(new URL('../apps/web/public/models/'+name+'.glb',import.meta.url))
  const asset=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
  const mixer=new AnimationMixer(asset.scene)
  const body=asset.scene.getObjectByProperty('isSkinnedMesh',true)
  assert.ok(body)
  const geometry=body.geometry
  assert.equal(geometry.getAttribute('uv1').count,geometry.getAttribute('position').count)
  assert.ok(geometry.index.count/3<30000)
  const w=geometry.getAttribute('skinWeight')
  let blended=0
  for(let i=0;i<w.count;i++){
    assert.ok(Math.abs(w.getX(i)+w.getY(i)-1)<.006)
    if(w.getY(i)>0)blended++
  }
  assert.ok(blended>100)
  for(const key of ['Idle','Walk','Run','Crouch','CrouchIdle','Attack','Hit','Interact','Down','Escape']){
    const clip=asset.animations.find(c=>c.name===key)
    assert.ok(clip?.validate())
    const action=mixer.clipAction(clip).play()
    for(const phase of [0,.25,.5,.75]){
      mixer.setTime(clip.duration*phase)
      asset.scene.updateMatrixWorld(true)
      const b=new Box3().setFromObject(asset.scene,true)
      assert.ok(b.min.y>-.35&&b.max.y<2.5,key+' '+b.min.y+' to '+b.max.y)
      if(key==='CrouchIdle'){
        const vertex=new Vector3()
        const soles={FootL:Infinity,FootR:Infinity}
        for(let i=0;i<w.count;i++){
          const bone=body.skeleton.bones[geometry.attributes.skinIndex.getX(i)].name
          if(bone in soles)soles[bone]=Math.min(soles[bone],body.getVertexPosition(i,vertex).y)
        }
        for(const y of Object.values(soles))assert.ok(Math.abs(y)<.01,'Sole height '+y)
      }
    }
    action.stop()
  }
})
