import { defaultKeys, type Control, type Input } from '@nightfall/shared'
import { usePreferences } from '../preferences'
import { send } from '../network'
import { startAudio } from './sound'

export const keyLabel=(key:string)=>key.replace('Key','').replace('Digit','').replace('Mouse0','LMB')
  .replace('Mouse2','RMB').replace('ControlLeft','Ctrl').replace('ShiftLeft','Shift')

export function setupControls(element:HTMLElement,initialYaw:number,change:(paused:boolean,map:boolean)=>void){
  const view={yaw:initialYaw,pitch:-.12,paused:false,map:false}
  const keys=new Set<Control>()
  let captured=false
  let last=''
  let lastAt=0
  let drag=false
  let crouched=false
  function update(force=false){
    const input:Input={
      x:Number(keys.has('right'))-Number(keys.has('left')),
      z:Number(keys.has('forward'))-Number(keys.has('back')),
      yaw:view.yaw,sprint:keys.has('sprint'),use:keys.has('use'),crouch:crouched
    }
    const state=JSON.stringify(input),now=performance.now()
    if(!force && state===last && now-lastAt<190)return
    last=state;lastAt=now
    send('move',input)
  }
  function pause(paused:boolean){
    keys.clear()
    crouched=false
    view.paused=paused;view.map=false
    update(true)
    change(paused,false)
    if(paused && document.pointerLockElement===element)document.exitPointerLock()
  }
  function capture(){
    startAudio()
    if(view.paused)pause(false)
    if(document.pointerLockElement===element || !element.requestPointerLock)return
    try{void element.requestPointerLock()?.catch(()=>{})}catch{ /* Drag-to-look remains available. */ }
  }
  function press(code:string,on:boolean){
    if(view.paused)return
    const bindings=usePreferences.getState().keys
    const control=(Object.keys(defaultKeys) as Control[]).find(k=>bindings[k]===code)
    if(!control)return
    if(on===keys.has(control))return
    if(on)keys.add(control)
    else keys.delete(control)
    // Tap Ctrl so normal movement never requires holding a browser shortcut like Ctrl+W.
    if(control==='crouch'&&on)crouched=!crouched
    if(control==='sprint'&&on)crouched=false
    if(control==='map'){view.map=on;change(false,on)}
    update(true)
    if(on && (control==='attack'||control==='skill'||control==='light'||control==='use'))send('action',control)
  }
  function key(e:KeyboardEvent){
    if(e.repeat)return
    if(e.code==='Escape' && e.type==='keydown') {pause(true);return}
    if(view.paused)return
    if(Object.values(usePreferences.getState().keys).includes(e.code))e.preventDefault()
    press(e.code,e.type==='keydown')
  }
  function mouseMove(e:MouseEvent){
    if(view.paused||(!captured&&!drag))return
    const speed=usePreferences.getState().sensitivity*.0021
    const yaw=view.yaw+e.movementX*speed
    view.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    view.pitch=Math.max(-1.12,Math.min(.98,view.pitch-e.movementY*speed))
  }
  function down(e:MouseEvent){
    if(view.paused)return
    drag=true
    if(!captured)capture()
    press('Mouse'+e.button,true)
  }
  function up(e:MouseEvent){drag=false;press('Mouse'+e.button,false)}
  function lock(){
    const was=captured
    captured=document.pointerLockElement===element
    if(was&&!captured)pause(true)
  }
  function blur(){pause(true)}
  const menu=(e:Event)=>e.preventDefault()
  window.addEventListener('keydown',key)
  window.addEventListener('keyup',key)
  document.addEventListener('pointerlockchange',lock)
  window.addEventListener('mousemove',mouseMove)
  element.addEventListener('mousedown',down)
  window.addEventListener('mouseup',up)
  element.addEventListener('contextmenu',menu)
  window.addEventListener('blur',blur)
  const timer=window.setInterval(()=>{if(!view.paused)update()},50)
  return {view,capture,pause,dispose(){
    clearInterval(timer)
    window.removeEventListener('keydown',key)
    window.removeEventListener('keyup',key)
    document.removeEventListener('pointerlockchange',lock)
    window.removeEventListener('mousemove',mouseMove)
    element.removeEventListener('mousedown',down)
    window.removeEventListener('mouseup',up)
    element.removeEventListener('contextmenu',menu)
    window.removeEventListener('blur',blur)
    if(document.pointerLockElement===element)document.exitPointerLock()
  }}
}
export type Controls=ReturnType<typeof setupControls>
