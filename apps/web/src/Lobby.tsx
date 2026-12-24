import { useState } from 'react'
import { ArrowLeft, Check, Copy, Crown, LockKeyhole, LogOut, Play, Radio, Skull, UserRound, UserRoundPlus } from 'lucide-react'
import { MIN_PLAYERS, MAX_PLAYERS, canStartMatch, messages, type Player } from '@nightfall/shared'
import { leave, send, useNetwork } from './network'

export function Lobby() {
  const { session } = useNetwork()
  const [copied, setCopied] = useState('')
  if (!session) return null
  const { id, code, lobby, reconnecting } = session
  const me = lobby.players[id]!
  const players = Object.values(lobby.players)
  const host = lobby.host === id
  const ready = players.filter(p => p.ready).length
  const canStart = canStartMatch(players)
  const leaveButton = <button className="back" onClick={leave}><LogOut size={17}/> Leave room</button>

  if (lobby.phase === 'briefing') {
    const killer = me.role === 'killer'
    return <section className="panel guide reveal" aria-label="Match briefing">
      <h2>The Abandoned Sanatorium</h2>
      <h3>{killer ? <Skull/> : <UserRound/>} You are the {killer ? 'killer' : 'survivor'}</h3>
      <p>{killer ? 'Track the survivors through the wards and keep them from reaching the service gate.'
        : 'Restore power to the sanatorium and escape through the service gate.'}</p>
      <h3>Killer</h3>
      <p>{players.find(p => p.role === 'killer')?.name}</p>
      <h3>{players.length === 2 ? 'Survivor' : 'Survivors'}</h3>
      <p>{players.filter(p => p.role === 'survivor').map(p => p.name).join(', ')}</p>
      <p className="subtle" role="status">{reconnecting ? 'Reconnecting…'
        : 'This preview ends at the briefing. The 3D map is still in development.'}</p>
      <div className="actions">
        {host && <button className="primary" disabled={reconnecting} onClick={() => send(messages.returnToLobby)}>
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

  return <section className="panel party reveal" aria-label="Private lobby">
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
}
