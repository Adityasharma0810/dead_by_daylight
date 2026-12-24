import * as T from 'three'

// Solve a two-link leg from a planted foot, then lift and swing the ankle
// forward for the next heel strike. One phase is a complete left/right stride.
function leg(phase,height,mode){
  const run=mode==='Run', low=mode.startsWith('Crouch'), stationary=mode==='CrouchIdle'
  const contact=run?.29:low?.55:.42
  const extension=run?.46:low?.32:.422
  const planted=phase<contact
  const u=planted?phase/contact:(phase-contact)/(1-contact)
  const lift=planted?0:Math.sin(u*Math.PI)
  const forward=planted?1-2*u:-Math.cos(Math.PI*u)
  const horizontal=extension*forward
  const ankle=stationary?.129:.129+lift*(run?.32:low?.095:.166)+.047*Math.pow(Math.abs(forward),5)
  const drop=height-.01-ankle
  const a=.432,b=.35
  const span=T.MathUtils.clamp(Math.hypot(horizontal,drop),.2,a+b-.001)
  const thigh=Math.atan2(horizontal,drop)+Math.acos((a*a+span*span-b*b)/(2*a*span))
  const shin=Math.acos((a*a+b*b-span*span)/(2*a*b))-Math.PI
  const roll=stationary?0:(forward>0?.23:.52)*forward-.44*lift
  return [thigh,shin,roll-thigh-shin]
}

export function animations(bones,killer){
  const clips=[]
  for(const [name,duration] of Object.entries({Idle:3.8,Walk:.66,Run:.568,Crouch:.79,CrouchIdle:3.1,Attack:.62,Hit:.6,Interact:1.2,Down:2,Escape:1})){
    const times=Array.from({length:33},(_,i)=>i*duration/32)
    const tracks=[]
    const run=name==='Run',low=name.startsWith('Crouch'),down=name==='Down'
    const stride=run?.8:name==='Walk'?.53:name==='Crouch'?.34:0
    for(const bone of bones){
      const rotations=[],positions=[]
      for(let i=0;i<times.length;i++){
        const u=i/32,t=Math.PI*2*u
        const beat=Math.sin(Math.PI*u)
        const n=bone.name,s=n.endsWith('R')?1:-1
        const phase=(u+(s>0?0:.5))%1
        const wave=Math.cos(t), swing=Math.sin(t)
        const height=down?.227:name==='CrouchIdle'?.596+.005*swing:low?.59+.016*Math.sin(2*t):
          run?.888-.045*Math.cos(2*t-1.82):stride?.859+.037*Math.cos(2*t-2.65):.909+.004*swing
        let rx=0,ry=0,rz=0
        if(n==='Root'){
          positions.push(stride?.022*swing:.006*swing,height,0)
          rx=down?-1.45:0
          ry=-wave*stride*.185
          rz=swing*stride*.07
        }
        if(n==='Chest'){
          rx=low?-.54:run?-.31:killer?-.19:-.086
          rx+=.019*Math.cos(t*2)+swing*.018
          ry=wave*stride*.44
          rz=-swing*stride*.12
          if(name==='Hit'){rx+=beat*.49;ry-=beat*.29}
          if(name==='Attack'){ry-=beat*.92;rx-=beat*.48}
          if(name==='Interact')rx=-.39+wave*.059
        }
        if(n==='Skull'){
          rx=low?.44:run?.225:killer?.12:.036
          ry=-wave*stride*.26+swing*.043
          rz=swing*.026
        }
        if(n.startsWith('Thigh')||n.startsWith('Shin')||n.startsWith('Foot')){
          const index=n.startsWith('Thigh')?0:n.startsWith('Shin')?1:2
          rx=name==='CrouchIdle'?leg(s===1?.17:.405,height,name)[index]:
            stride?leg(phase,height,name)[index]:[.098,-.182,.084][index]
          if(!index){rz=s*.024;ry=-.085*s}
        }
        if(n.startsWith('Arm')){
          rz=s*(.102+.052*stride+.018*swing)
          rx=-s*Math.cos(t-.28)*stride*.91-(run?.61:low?.28:.14)+.024*swing
          if(name==='Interact')rx=.92+s*.18*wave
          if(name==='Attack'&&s>0){rx=2.65*Math.sin(Math.PI*Math.min(1,u*1.55));rz=.14+beat*.44}
          if(name==='Escape'){rx=beat*2;rz=s*beat*.6}
          if(down)rz=s*.77
        }
        if(n.startsWith('Elbow'))rx=down?-.6:run?1.35+.21*s*wave:low?1.17:name==='Interact'?.8-s*wave*.28:
          name==='Attack'?.44:killer?.25:.34+.13*stride*wave*s
        if(n==='Pack'){rx=.02*Math.sin(t*2-.6)+stride*.046*Math.sin(t*2);rz=-stride*.085*wave}
        if(n==='Tail'){rx=.09+.12*stride*Math.sin(2*t);rz=stride*.12*Math.sin(t-.4)}
        rotations.push(...new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)).toArray())
      }
      tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,rotations))
      if(positions.length)tracks.push(new T.VectorKeyframeTrack('Root.position',times,positions))
    }
    clips.push(new T.AnimationClip(name,duration,tracks).optimize())
  }
  return clips
}
