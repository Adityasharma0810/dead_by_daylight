import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Crosshair, DoorOpen, LoaderCircle, Plus, Skull, UsersRound } from 'lucide-react'
import { MAX_NAME, PROTOCOL, defaultKeys, type Control, normalizeCode, normalizeName, validCode, validName, validPin } from '@nightfall/shared'
import { keyLabel } from './game/controls'
import { change, toggleMute, usePreferences } from './preferences'
import { enter, useNetwork } from './network'

export function Panel({ title, back, children }: { title: string, back: () => void, children: ReactNode }) {
  return <section className="panel reveal" aria-label={title}>
    <button className="back" onClick={back}><ArrowLeft size={18}/> Back</button>
    <h2>{title}</h2>
    {children}
  </section>
}

export function EntryForm({ join }: { join: boolean }) {
  const [name, setName] = useState(usePreferences.getState().name)
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [validation, setValidation] = useState('')
  const { busy, error } = useNetwork()
  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const player = normalizeName(name)
    if (!validName(player)) return setValidation('Enter a name starting with a letter or number.')
    const roomCode = normalizeCode(code)
    if (join && !validCode(roomCode)) return setValidation('Use the 8-character room code. It excludes I, O, 0 and 1.')
    if (!validPin(pin)) return setValidation('Use 4 to 8 digits for the PIN or leave it blank.')
    change({ name: player })
    setName(player)
    void enter({ entry: { name: player, pin, protocol: PROTOCOL }, code: join ? roomCode : undefined })
  }

  const Icon = join ? DoorOpen : Plus
  return <form onSubmit={submit} onChange={() => { setValidation(''); useNetwork.setState({ error: '' }) }}>
    <label>Display name
      <input autoFocus autoComplete="off" placeholder="Your name" value={name} maxLength={MAX_NAME} onChange={e => setName(e.target.value)} />
    </label>
    {join && <label>Room code
      <input className="room-input" spellCheck="false" autoComplete="off" placeholder="ABCD2345" maxLength={12} value={code} onChange={e => setCode(normalizeCode(e.target.value))} />
    </label>}
    <label>Room PIN <span>{join ? 'If required' : 'Optional'}</span>
      <input type="password" autoComplete="off" inputMode="numeric" placeholder="4–8 digits" maxLength={8} value={pin} onChange={e => setPin(e.target.value)} />
    </label>
    <p className="subtle">{join ? 'Ask the host for the code and PIN.' : 'Anyone with the code can join unless you set a PIN.'}</p>
    {(validation || error) && <p role="alert">{validation || error}</p>}
    <button className="primary" disabled={busy}>
      {busy ? <><LoaderCircle className="spin"/> Connecting…</> : <><Icon/>{join ? 'Join room' : 'Create room'}<ArrowRight className="end" /></>}
    </button>
  </form>
}

function Switch({ label, on, toggle }: { label: string, on: boolean, toggle: () => void }) {
  return <button role="switch" className="setting" aria-checked={on} onClick={toggle}>
    {label}<span className="switch"><i/></span>
  </button>
}

export function SettingsPanel() {
  const { muted, volume, motion, quality, keys, fov, sensitivity, shadows, adaptive } = usePreferences()
  const [binding,setBinding]=useState<Control>()
  function assign(code:string){
    if(!binding)return
    const swap=(Object.keys(keys) as Control[]).find(k=>keys[k]===code)
    const updated={...keys,[binding]:code}
    if(swap && swap!==binding)updated[swap]=keys[binding]
    change({keys:updated})
    setBinding(undefined)
  }
  return <>
    <h3>Sound</h3>
    <Switch label="Game audio" on={!muted && volume > 0} toggle={toggleMute} />
    <label className="setting">Volume
      <input type="range" aria-label="Volume" min="0" max="100" value={volume}
        onChange={e => change({ volume: Number(e.target.value), muted: false })} />
      <output>{volume}%</output>
    </label>
    <h3>Display</h3>
    <Switch label="Menu motion" on={motion} toggle={() => change({ motion: !motion })} />
    <Switch label="Dynamic shadows" on={shadows} toggle={() => change({shadows:!shadows})}/>
    <Switch label="Adaptive resolution" on={adaptive} toggle={()=>change({adaptive:!adaptive})}/>
    <div className="setting quality">
      <span>Effects quality</span>
      <div role="group" aria-label="Effects quality">
        {(['Low', 'Medium', 'High', 'Ultra'] as const).map(level => <button key={level}
          aria-pressed={quality === level} onClick={() => change({ quality: level })}>{level}</button>)}
      </div>
    </div>
    <label className="setting">Field of view<input type="range" min="55" max="95" value={fov}
      onChange={e=>change({fov:Number(e.target.value)})}/><output>{fov}°</output></label>
    <label className="setting">Sensitivity<input type="range" min=".2" max="3" step=".1" value={sensitivity}
      onChange={e=>change({sensitivity:Number(e.target.value)})}/><output>{sensitivity.toFixed(1)}</output></label>
    <details className="bindings"><summary>Customize controls</summary>
      <p>Select a control, then press a key or mouse button. Duplicate assignments swap.</p>
      {(Object.keys(defaultKeys) as Control[]).map(k=><button className="setting" key={k}
        onClick={()=>{if(binding)assign('Mouse0');else setBinding(k)}}
        onContextMenu={e=>e.preventDefault()}
        onMouseDown={e=>{if(binding&&e.button!==0){e.preventDefault();assign('Mouse'+e.button)}}}
        onKeyDown={e=>{if(binding){e.preventDefault();e.stopPropagation();if(e.code==='Escape')setBinding(undefined);else assign(e.code)}}}>
        {k}<kbd>{binding===k?'Press a key':keyLabel(keys[k])}</kbd></button>)}
      <button className="back" onClick={()=>{change({keys:defaultKeys});setBinding(undefined)}}>Reset controls</button>
    </details>
    <p className="subtle">Adaptive resolution adjusts 3D detail to keep motion smooth. Low disables shadows and rain.</p>
  </>
}

export function Guide() {
  return <div className="guide">
    <h3><UsersRound/> Gather your party</h3>
    <p>Choose Play, create a private room and send the code to up to five friends. Share the PIN separately if you set one.</p>
    <h3><Check/> Ready up</h3>
    <p>Choose Ready. The host can start with 2–6 players once everyone is ready. Changing the killer clears everyone’s ready status.</p>
    <h3><Crosshair/> Survivors</h3>
    <p>Hold E by a relay to restore power, at a medical cabinet to heal, or by a downed teammate to rescue them. Tap E for doors and lockers. Press F for your light. Hold E at the powered south gate to escape.</p>
    <h3><Skull/> Killer</h3>
    <p>Left-click to strike and right-click for your chosen ability. Search lockers with E. Two hits down a survivor. Keep the group below its escape quota until time runs out.</p>
    <p className="subtle">Enter the grounds after the briefing. Click to capture the mouse. Move with WASD, hold Shift to sprint, tap Ctrl to toggle crouch, hold Tab for the map and press Esc for options. A network match keeps running.</p>
  </div>
}

export function Credits() {
  return <div className="guide">
    <h3>Nightfall</h3>
    <p>Original multiplayer survival horror<br/>The Abandoned Sanatorium</p>
    <h3>Artwork &amp; sound</h3>
    <p>Title artwork created with OpenAI Image Generation. Music and effects by Sound. Original character rigs. CC0 surfaces by Poly Haven.</p>
    <h3>Typography &amp; icons</h3>
    <p>Barlow Condensed by Jeremy Tribby<br/>Inter by Rasmus Andersson<br/>Icons by Lucide contributors</p>
    <h3>Built with</h3>
    <p>React, Three.js, React Three Fiber, Drei, TypeScript, Vite, Zustand, Rapier and Colyseus</p>
  </div>
}
