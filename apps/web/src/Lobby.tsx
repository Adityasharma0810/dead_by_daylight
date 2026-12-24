import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, Copy, Crown, LockKeyhole, LogOut, Play, Radio, Skull, UserRound, UserRoundPlus, Eye, Zap, Ghost, Crosshair } from 'lucide-react'
import { MIN_PLAYERS, MAX_PLAYERS, canStartMatch, messages, killers, durations, layouts, type Killer, type Player, type Result } from '@nightfall/shared'
import { leave, send, useNetwork } from './network'
import { startAudio } from './game/sound'

const Hunt = lazy(() => import('./game/Hunt'))
const symbols = {warden:Eye, riven:Zap, trapper:Crosshair, veil:Ghost}

class GameBoundary extends Component<{children:ReactNode}> {
  override state = {failed:false}
  static getDerivedStateFromError(){ return {failed:true} }
  override render(){
    if(!this.state.failed)return this.props.children
    return <section className="panel"><h2>Unable to load the grounds</h2>
      <p>Check your connection and WebGL 2 support, then refresh to retry.</p>
      <button className="back" onClick={leave}>Leave room</button>
    </section>
  }
}

export function Lobby() {
  const { session } = useNetwork()
  const [copied, setCopied] = useState('')
  const [entered, setEntered] = useState(false)
  useEffect(()=>{if(session?.lobby.phase==='lobby')setEntered(false)},[session?.lobby.phase])
  if (!session) return null
  const { id, code, lobby, reconnecting } = session
  const me = lobby.players[id]!
  const players = Object.values(lobby.players)
  const host = lobby.host === id
  const ready = players.filter(p => p.ready).length
  const canStart = canStartMatch(players)
  const leaveButton = <button className="back" onClick={leave}><LogOut size={17}/> Leave room</button>
  const type=killers[lobby.killer]
  if(lobby.phase==='results'){
    const result:Result=JSON.parse(lobby.results)
    const wasKiller=result.players.some(p=>p.name===me.name && p.role==='killer')
    const won=wasKiller?result.winner==='killer':result.winner==='survivors'
    return <section className="panel party reveal">
      <h3>{won?'Victory':'Defeat'} · {type.name}</h3>
      <h2>{result.winner==='killer'?'Killer wins':'Survivors win'}</h2>
      <p>{result.reason} {result.escaped} escaped · {result.powered} / {result.required} relays</p>
      <ul className="scores">{result.players.map(p=><li key={p.name}>
        {p.role==='killer'?<Skull/>:<UserRound/>}{p.name}
        <span>{p.role==='killer'?'Killer':p.life}</span></li>)}</ul>
      <div className="actions">{host ? <button className="primary" onClick={()=>send('returnToLobby')}>Back to lobby</button>
        : <p>Waiting for the host to return to the lobby.</p>}{leaveButton}</div>
    </section>
  }
  if (lobby.phase==='countdown' || lobby.phase==='playing' || (entered && lobby.phase==='briefing')) {
    return <GameBoundary><Suspense fallback={<h2>Loading the grounds…</h2>}>
      <Hunt/>
    </Suspense></GameBoundary>
  }

  if (lobby.phase === 'briefing') {
    const killer = me.role === 'killer'
    return <section className="panel guide reveal" aria-label="Match briefing">
      <h2>The Abandoned Sanatorium</h2>
      <h3>{killer ? <Skull/> : <UserRound/>} You are the {killer ? 'killer' : 'survivor'}</h3>
      <p>{killer ? 'Track the survivors through the wards and keep them from reaching the service gate.'
        : 'Restore power to the sanatorium and escape through the service gate.'}</p>
      <h3>{type.name} · {type.skill}</h3>
      <p>{players.find(p => p.role === 'killer')?.name} · {type.description}</p>
      <h3>{players.length === 2 ? 'Survivor' : 'Survivors'}</h3>
      <p>{players.filter(p => p.role === 'survivor').map(p => p.name).join(', ')}</p>
      <p className="subtle" role="status">{reconnecting ? 'Reconnecting…'
        : `Restore ${2+Math.floor((players.length-2)/2)} relays. At least ${Math.ceil((players.length-1)/2)} must escape. The countdown begins when everyone enters.`}</p>
      <div className="actions">
        <button className="primary" disabled={reconnecting} onClick={()=>{startAudio();setEntered(true)}}><Play/>Enter grounds</button>
        {host && <button className="back" disabled={reconnecting} onClick={() => send(messages.returnToLobby)}>
          <ArrowLeft/> Back to lobby
        </button>}
        {leaveButton}
      </div>
    </section>
  }

  const hint = players.length < MIN_PLAYERS ? `At least ${MIN_PLAYERS} players required.`
    : players.some(p => !p.connected) ? 'Waiting for a player to reconnect.'
    : !canStart ? 'Everyone must be ready.'
    : host ? 'You can start the match.' : 'Waiting for the host to start.'
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('Copied')
    } catch {
      setCopied('Select the code to copy it manually')
    }
    setTimeout(() => setCopied(''), 2500)
  }

  function slot(player: Player | undefined, index: number) {
    if (!player) return <li className="empty" key={index}><UserRoundPlus/> Open slot</li>
    const killer = player.role === 'killer'
    const Icon = killer ? Skull : UserRound
    return <li key={player.id} className={killer ? 'killer' : ''}>
      <Icon/>
      <div className="identity">
        <div><strong>{player.name}</strong>
          {player.id === id && <small>You</small>}
          {lobby.host === player.id && <Crown size={15} aria-label="Host" />}</div>
        <span>{player.role}</span>
      </div>
      <span className={player.ready ? 'ready' : ''}>
        {player.ready && <Check size={15}/>}
        {!player.connected ? 'Reconnecting' : player.ready ? 'Ready' : 'Waiting'}
      </span>
    </li>
  }

  return <div className="lobby-wrap"><section className="panel party reveal" aria-label="Private lobby">
    <div className="party-header"><h2>Private lobby</h2><span>{players.length} / {MAX_PLAYERS}</span></div>
    <div className="invitation">
      <div><small>{lobby.protected && <LockKeyhole size={13}/>} Room code</small><strong data-testid="code">{code}</strong></div>
      <button onClick={copy} aria-label="Copy room code">{copied === 'Copied' ? <Check/> : <Copy/>}{copied || 'Copy code'}</button>
    </div>
    <ul>{Array.from({ length: MAX_PLAYERS }, (_, i) => slot(players[i], i))}</ul>
    {host && <label className="role-select">Killer
      <select aria-label="Killer" disabled={reconnecting} value={players.find(p => p.role === 'killer')?.id}
        onChange={event => send(messages.assign, event.target.value)}>
        {players.map(p => <option key={p.id} disabled={!p.connected} value={p.id}>{p.name}</option>)}
      </select>
    </label>}
    <p className="subtle" role="status">{reconnecting ? <><Radio size={14}/> Reconnecting to the room…</>
      : <>{ready} of {players.length} ready. {hint}</>}</p>
    <div className="actions lobby-actions">
      <button className={host && me.ready ? 'secondary' : 'primary'} disabled={reconnecting} onClick={() => send(messages.ready, !me.ready)}>
        <Check/>{me.ready ? 'Unready' : 'Ready'}
      </button>
      {host && <button className="primary" disabled={reconnecting || !canStart} onClick={() => send(messages.start)}>
        <Play/> Start match
      </button>}
      {leaveButton}
    </div>
  </section>
  <aside className="loadout reveal">
    <h3>Killer ability</h3>
    <div className="hunter-options">{(Object.keys(killers) as Killer[]).map(k=>{
      const Icon=symbols[k]
      return <button key={k} aria-pressed={lobby.killer===k} disabled={reconnecting||(!host&&me.role!=='killer')}
        onClick={()=>{if(lobby.killer!==k)send('configure',{killer:k})}}>
        <Icon size={19}/>{killers[k].name}</button>
    })}</div>
    <h4>{type.skill}<span>{type.cooldown}s cooldown</span></h4>
    <p>{type.description}</p>
    <h3>The Abandoned Sanatorium</h3>
    <div className="variants">{layouts.map((name,i)=><button key={name} aria-pressed={lobby.layout===i}
      disabled={!host||reconnecting} onClick={()=>{if(lobby.layout!==i)send('configure',{layout:i})}}>{name}</button>)}</div>
    <p>{lobby.layout?'All ward doors start closed.':'Alternate ward doors start open.'}</p>
    <h3>Match length</h3>
    <div className="variants">{durations.map(minutes=><button key={minutes} aria-pressed={lobby.minutes===minutes}
      disabled={!host||reconnecting} onClick={()=>{if(lobby.minutes!==minutes)send('configure',{minutes})}}>{minutes} min</button>)}</div>
    <p>{host?'Changing a setting clears everyone’s readiness.':me.role==='killer'?'You can choose your killer.':'The host and killer select the loadout.'}</p>
  </aside></div>
}
