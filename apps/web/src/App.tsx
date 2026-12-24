import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Maximize, Minimize, Volume2, VolumeX, X } from 'lucide-react'
import { Atmosphere } from './Atmosphere'
import { Menu, type Screen } from './Menu'
import { Credits, EntryForm, Guide, Panel, SettingsPanel } from './Panels'
import { Lobby } from './Lobby'
import { usePreferences, toggleMute } from './preferences'
import { checkServer, leave, useNetwork } from './network'

const statusText = { checking: 'Connecting', online: 'Server online', offline: 'Server offline', incompatible: 'Update required' }
const titles = {
  create: 'Create private room', join: 'Join private room',
  settings: 'Settings', guide: 'How to play', credits: 'Credits',
}

function Tools() {
  const { status, session } = useNetwork()
  const silent = usePreferences(state => state.muted || state.volume === 0)
  const [full, setFull] = useState(Boolean(document.fullscreenElement))
  const [message, setMessage] = useState('')
  useEffect(() => {
    const changed = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', changed)
    const timer = setInterval(() => {
      if (!document.hidden && !useNetwork.getState().session) void checkServer()
    }, 15_000)
    return () => {
      clearInterval(timer)
      document.removeEventListener('fullscreenchange', changed)
    }
  }, [])

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setMessage('Fullscreen unavailable in this browser window.')
      setTimeout(() => setMessage(''), 3000)
    }
  }
  const state = session?.reconnecting ? 'checking' : status
  return <header>
    <div className={'status ' + state} role="status"><i/>{statusText[state]}</div>
    <div className="tools">
      <button aria-label={silent ? 'Unmute' : 'Mute'} onClick={toggleMute} title={silent ? 'Unmute' : 'Mute'}>
        {silent ? <VolumeX/> : <Volume2/>}
      </button>
      {document.fullscreenEnabled && <button onClick={fullscreen} aria-label={full ? 'Exit fullscreen' : 'Fullscreen'} title={full ? 'Exit fullscreen' : 'Fullscreen'}>
        {full ? <Minimize/> : <Maximize/>}
      </button>}
      {message && <span role="alert">{message}</span>}
    </div>
  </header>
}

export function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const { session, error, busy } = useNetwork()
  const motion = usePreferences(state => state.motion)
  const form = screen === 'create' || screen === 'join'
  const menu = screen === 'home' || screen === 'play'
  function go(page: Screen) {
    useNetwork.setState({ error: '' })
    setScreen(page)
  }

  useEffect(() => {
    if (session) setScreen('home')
  }, [session])

  function back() {
    if (busy) leave()
    go(form ? 'play' : 'home')
  }

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.repeat || session) return
      if (busy) leave()
      useNetwork.setState({ error: '' })
      setScreen(form ? 'play' : 'home')
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [busy, form, session])

  return <div className={'game' + (motion ? '' : ' still') + (session || !menu ? ' detail' : '')}>
    <Atmosphere/>
    <Tools/>
    <main>
      {session ? <Lobby/> : busy && !form ? <div className="panel">
        <h2>Reconnecting…</h2><button className="back" onClick={leave}>Cancel</button>
      </div> : menu ? <Menu key={screen} screen={screen} go={go}/> :
        <Panel key={screen} title={titles[screen]} back={back}>
          {form && <EntryForm join={screen === 'join'}/>}
          {screen === 'settings' && <SettingsPanel/>}
          {screen === 'guide' && <Guide/>}
          {screen === 'credits' && <Credits/>}
        </Panel>}
      {!form && error && <button className="notice" onClick={() => go(screen)}><span role="alert">{error}</span><X/></button>}
    </main>
    <footer>
      <div className="shortcuts">
        {!session && menu && !busy ? <>
          <kbd><ArrowUp/></kbd><kbd><ArrowDown/></kbd> Navigate
          <kbd>Enter</kbd> Select
        </> : !session ? <><kbd>Esc</kbd> Back</> : <><i/> Private session</>}
      </div>
      <span className="version">Pre-alpha <b/> v0.1.0</span>
    </footer>
  </div>
}
