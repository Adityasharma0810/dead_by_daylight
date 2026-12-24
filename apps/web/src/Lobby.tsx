import { useState } from 'react'
import { Check, Copy, Crown, LockKeyhole, LogOut, Radio, Skull, UserRound, UserRoundPlus } from 'lucide-react'
import { MAX_PLAYERS, messages, type Player } from '@nightfall/shared'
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
      : <> {ready} of {players.length} ready. This build ends in the lobby.</>}</p>
    <div className="actions">
      <button className="primary" disabled={reconnecting} onClick={() => send(messages.ready, !me.ready)}>
        <Check/>{me.ready ? 'Unready' : 'Ready'}
      </button>
      <button className="back" onClick={leave}><LogOut size={17}/> Leave room</button>
    </div>
  </section>
}
