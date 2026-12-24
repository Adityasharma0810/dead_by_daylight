import { distance, type Point, type Actor, type Frame, type Cue } from '@nightfall/shared'
import { usePreferences } from '../preferences'

let audio: AudioContext | undefined
const buffers = new Map<string,AudioBuffer>()
const loops = new Map<string,{source:AudioBufferSourceNode; gain:GainNode}>()
const steps = new Map<string,number>()
const names = ['steps','strike','door','hurt','pulse','pursuit','power','relay','switch']
const volume = () => {
  const {muted,volume}=usePreferences.getState()
  return muted || document.hidden ? 0 : volume/100
}

export function startAudio(){
  if(!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    for(const name of names)void fetch('/media/'+name+'.mp3')
      .then(r=>r.arrayBuffer()).then(data=>audio!.decodeAudioData(data))
      .then(buffer=>buffers.set(name,buffer)).catch(()=>console.warn('Missing audio',name))
  }
  void audio.resume().catch(()=>{})
}

export function playCue(name:Cue|'steps',listener:Actor,from:Point){
  const buffer=buffers.get(name)
  const d=distance(listener,from)
  if (!audio || !buffer || !volume() || d>23) return
  const sound=audio.createBufferSource(), gain=audio.createGain(), pan=audio.createStereoPanner()
  sound.buffer=buffer
  const dx=from.x-listener.x,dz=from.z-listener.z
  pan.pan.value=(dx*Math.cos(listener.yaw)+dz*Math.sin(listener.yaw))/Math.max(1,d)
  gain.gain.value=volume()*Math.max(0,1-d/23)/(1+d*.17)*(name==='steps'?.69:.85)
  if(name==='steps')sound.playbackRate.value=.91+Math.random()*.18
  sound.connect(gain).connect(pan).connect(audio.destination)
  sound.start()
}
function loop(name:string,intensity:number){
  const buffer=buffers.get(name)
  if(!audio||!buffer)return
  let item=loops.get(name)
  if(!item && intensity>0){
    const source=audio.createBufferSource()
    const gain=audio.createGain()
    gain.gain.value=0
    source.loop=true;source.buffer=buffer
    source.connect(gain).connect(audio.destination)
    source.start()
    item={source,gain}
    loops.set(name,item)
  }
  if(item){
    item.gain.gain.setTargetAtTime(volume()*intensity,audio.currentTime,.17)
    if(name==='pulse')item.source.playbackRate.value=.95+intensity*.4
  }
}
export function audioFrame(frame:Frame,listener:Actor){
  const quiet=frame.paused || !!frame.countdown || listener.hidden>=0
  loop('pursuit',frame.chase&&!quiet?.56:0)
  loop('pulse',quiet?0:frame.terror*1.3)
  loop('relay',!quiet&&listener.doing==='Restore relay'?.61:0)
  if(quiet)return
  for(const a of frame.actors){
    if(!a.moving||a.crouch||performance.now()<(steps.get(a.id)??0))continue
    steps.set(a.id,performance.now()+(a.sprint?305:485))
    playCue('steps',listener,a)
  }
}
export function stopAudio(){
  for(const {source} of loops.values())source.stop()
  loops.clear()
  steps.clear()
}
