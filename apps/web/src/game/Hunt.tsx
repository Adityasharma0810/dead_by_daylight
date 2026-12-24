import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useGLTF, useProgress } from '@react-three/drei'
import { Activity, Eye, Flashlight, Map as MapIcon, Skull, Zap } from 'lucide-react'
import { area, blocks, gate, isOpen, killers, relays, type Actor, type Frame, type Killer } from '@nightfall/shared'
import { leave, send, useFrameData, useNetwork } from '../network'
import { usePreferences } from '../preferences'
import { SettingsPanel } from '../Panels'
import { Stage } from './Stage'
import { resolutions } from './motion'
import { audioFrame, stopAudio } from './sound'
import { keyLabel, setupControls, type Controls } from './controls'
import './hunt.css'

function Meter({value}:{value:number}){
  return <div className="meter"><i style={{width:Math.min(100,100*value)+'%'}}/></div>
}

function FloorPlan({me,frame}:{me:Actor;frame:Frame}){
  return <div className="floorplan">
    <h3><MapIcon/>Sanatorium · North ↑</h3>
    <svg viewBox="-34 -34 68 68" role="img" aria-label="Map of the sanatorium">
      <rect x="-32" y="-32" width="64" height="64" fill="#162127"/>
      <rect x="-20" y="-16" width="40" height="32" fill="#293238"/>
      {blocks.map(b=>isOpen(b,frame.open)?null:<rect key={b.id} x={b.x-b.w/2} y={b.z-b.d/2} width={b.w} height={b.d}
        fill={b.kind==='med'&&!frame.used.includes(b.id)?'#97db9c':b.kind==='door'?'#c8996a':
          ['wall','outer','fence'].includes(b.kind)?'#9facae':'#43535a'}/>)}
      {relays.map((p,i)=><circle key={i} cx={p.x} cy={p.z} r="1.12" fill={frame.relays[i]!>=1?'#6d8182':'#ffd87c'}/>)}
      <path d={'M'+(gate.x-2.5)+' '+gate.z+'h5'} stroke="white" strokeWidth="1.4"/>
      {frame.traps.map((p,i)=><circle key={i} cx={p.x} cy={p.z} r=".85" stroke="#c75848" strokeWidth=".3" fill="none"/>)}
      {frame.actors.map(a=>a!==me && a.hidden===-1 && a.role==='survivor' &&
        (me.role==='survivor'||a.reveal>0) && !['lost','escaped'].includes(a.life) &&
        <circle key={a.id} cx={a.x} cy={a.z} r=".8" fill={me.role==='killer'||a.life==='down'?'#fa5446':'#66deff'}/>)}
      <path transform={'translate('+me.x+','+me.z+') rotate('+me.yaw*180/Math.PI+')'} d="M0 -2.1L1.2 1.4 0 .8 -1.2 1.4Z" fill="white" stroke="#090f11" strokeWidth=".25"/>
    </svg>
    <p><b>● Relay</b> · <em>■ Medical</em> · South gate ▬</p>
  </div>
}

function Hud({id,kind,map}:{id:string;kind:Killer;map:boolean}){
  const frame=useFrameData(s=>s.frame)
  const session=useNetwork(s=>s.session)
  const keys=usePreferences(s=>s.keys)
  const me=frame?.actors.find(a=>a.id===id)
  const [aim,setAim]=useState(false)
  useEffect(()=>{
    const changed=()=>setAim(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange',changed)
    return ()=>document.removeEventListener('pointerlockchange',changed)
  },[])
  useEffect(()=>{if(frame&&me)audioFrame(frame,me)},[frame,me])
  if(!frame||!me||!session)return null
  const killer=me.role==='killer'
  const power=killers[kind]
  const total=frame.relays.filter(x=>x>=1).length
  const powered=total>=frame.required
  const time=String(Math.floor(frame.remaining/60)).padStart(2,'0')+':'+String(frame.remaining%60).padStart(2,'0')
  const watching=me.life==='escaped'||me.life==='lost'
  const hidden=me.hidden>=0
  return <div className="hud" data-testid="hud">
    <div className="danger" style={{opacity:me.hit>.6?1:Math.max(me.life==='injured'?.31:0,frame.terror*.63)}}/>
    {hidden&&<div className="shutter"/>}
    <section className="mission">
      <h3><Zap/>{powered?(killer?'Defend the south gate':'Escape at the south gate'):total+' / '+frame.required+' relays powered'}</h3>
      <p>{frame.escaped} / {frame.quota} needed to escape</p>
      {frame.actors.filter(a=>a.role==='survivor').map(a=><div key={a.id} className={'member '+a.life}>
        <Activity size={16}/>{session.lobby.players[a.id]?.name??'Departed'}{a.id===id?' · You':''}
        <span>{a.life==='down'?Math.ceil(a.bleed)+'s':a.life}</span>
      </div>)}
    </section>
    <div className="clockface"><time>{time}</time>{area(me)}</div>
    <div className="hud-keys"><kbd>{keyLabel(keys.map)}</kbd> Map <kbd>Esc</kbd> Options</div>
    <div className="reticle"/>
    {killer && frame.actors.map(a=>{
      if(!a.reveal||a.hidden!==-1||a.life==='lost'||a.life==='escaped')return null
      const bearing=Math.atan2(a.x-me.x,me.z-a.z)-me.yaw
      return <span key={a.id} className="trace" style={{left:50+Math.sin(bearing)*29+'%',top:50-Math.cos(bearing)*27+'%'}}>
        <Eye/>{Math.round(Math.hypot(a.x-me.x,a.z-me.z))} m</span>
    })}
    <div className="condition">
      <h3>{killer?<Skull/>:<Activity/>}{killer?power.name:me.life}</h3>
      <Meter value={me.stamina/100}/>
      <p>{me.snared>0?'Snared · '+Math.ceil(me.snared)+'s':me.reveal>0?'Exposed':frame.chase?'In pursuit':hidden?'In hiding':me.crouch?'Crouching':'Stamina'}</p>
    </div>
    <div className="equipment">
      {killer?<><div><kbd>{keyLabel(keys.attack)}</kbd>Strike {me.attack>0&&me.attack.toFixed(1)+'s'}</div>
        <div><kbd>{keyLabel(keys.skill)}</kbd>{power.skill} {me.power>0?' · Active '+Math.ceil(me.power)+'s':me.cooldown>0?Math.ceil(me.cooldown)+'s':'Ready'}</div>
        <Meter value={1-me.cooldown/power.cooldown}/></>:
        <><div><kbd>{keyLabel(keys.light)}</kbd><Flashlight size={17}/> {me.light?'On':'Off'}</div>
        <div><kbd>{keyLabel(keys.crouch)}</kbd>Crouch</div></>}
    </div>
    <div className="prompt">
      {watching?'Spectating · '+me.life:me.life==='down'?'Awaiting rescue · '+Math.ceil(me.bleed)+'s':
        me.prompt?<><kbd>{keyLabel(keys.use)}</kbd> {me.prompt}{me.doing&&<Meter value={me.progress}/>}</>:
        !aim?'Click to aim · Drag to look':null}
    </div>
    {map&&<FloorPlan me={me} frame={frame}/>}
    {(frame.countdown>0||frame.paused||session.reconnecting)&&<div className="veil">
      <h2>{session.reconnecting?'Reconnecting…':frame.paused?'Waiting for a player to reconnect':frame.countdown}</h2>
    </div>}
  </div>
}

function Loading({ready}:{ready:boolean}){
  const progress=useProgress(s=>s.progress)
  const session=useNetwork(s=>s.session)!
  const players=Object.values(session.lobby.players)
  return <div className="veil loading">
    <section className="panel">
      <h3>Nightfall · {killers[session.lobby.killer].name}</h3>
      <h2>The Abandoned Sanatorium</h2>
      <Meter value={ready?1:progress/100}/>
      <p>{ready?'Waiting for players · '+players.filter(p=>p.loaded).length+' / '+players.length:'Loading the grounds · '+Math.floor(progress)+'%'}</p>
      <div className="actions">
        {session.id===session.lobby.host && session.lobby.phase==='briefing'&&<button className="back" onClick={()=>send('returnToLobby')}>Back to lobby</button>}
        <button className="back" onClick={leave}>Leave room</button>
      </div>
    </section>
  </div>
}

export default function Hunt(){
  const session=useNetwork(s=>s.session)!
  const {lobby,id}=session
  const killer=lobby.players[id]!.role==='killer'
  // Start both rig fetches while the material set is loading.
  useEffect(()=>{
    useGLTF.preload('/models/survivor.glb')
    useGLTF.preload('/models/'+lobby.killer+'.glb')
  },[lobby.killer])
  const quality=usePreferences(s=>s.quality)
  const controls=useRef<Controls|null>(null)
  const surface=useRef<HTMLDivElement>(null)
  const [map,setMap]=useState(false)
  const [paused,setPaused]=useState(false)
  const [ready,setReady]=useState(false)
  const hasFrame=useFrameData(s=>!!s.frame)
  const playing=ready && hasFrame && lobby.phase!=='briefing'
  const loaded=useCallback(()=>setReady(true),[])
  useEffect(()=>{if(ready&&lobby.phase==='briefing')send('loaded')},[ready,lobby.phase])
  useLayoutEffect(()=>{
    if(!playing)return
    const c=setupControls(surface.current!,killer?Math.PI:0,(pause,show)=>{setPaused(pause);setMap(show)})
    controls.current=c
    return ()=>{c.dispose();controls.current=null;stopAudio()}
  },[playing,killer])
  return <div className="hunt">
    <div className="surface" ref={surface}>
      <Canvas dpr={resolutions[quality]} gl={{powerPreference:'high-performance',antialias:quality==='High'||quality==='Ultra'}}
        camera={{near:.035,far:100,fov:72}}>
        <Suspense fallback={null}><Stage id={id} kind={lobby.killer} controls={controls} loaded={loaded}/></Suspense>
      </Canvas>
    </div>
    {playing?<Hud map={map} kind={lobby.killer} id={id}/>:<Loading ready={ready}/>}
    {paused&&<div className="veil options"><section className="panel">
      <h3>Match still running</h3>
      <div className="actions">
        <button className="primary" onClick={()=>controls.current?.capture()}>Resume</button>
        <button className="back" onClick={leave}>Leave room</button>
      </div>
      <SettingsPanel/>
    </section></div>}
  </div>
}
