import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, BookOpen, ChevronRight, DoorOpen, Play, Plus, Settings, UsersRound,
  type LucideIcon,
} from 'lucide-react'

export type Screen = 'home' | 'play' | 'settings' | 'guide' | 'credits' | 'create' | 'join'
type Item = [Screen, string, LucideIcon]
const main: Item[] = [
  ['play', 'Play', Play],
  ['guide', 'How to play', BookOpen],
  ['settings', 'Settings', Settings],
  ['credits', 'Credits', UsersRound],
]
const play: Item[] = [
  ['create', 'Create private room', Plus],
  ['join', 'Join private room', DoorOpen],
  ['home', 'Back', ArrowLeft],
]

export function Menu({ screen, go }: { screen: 'home' | 'play', go: (page: Screen) => void }) {
  const home = screen === 'home'
  const choices = home ? main : play
  const nav = useRef<HTMLElement>(null)
  const [highlight, setHighlight] = useState(0)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey) return
      const dir = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
      const items = nav.current?.querySelectorAll('button')
      if (!items) return
      if (dir) {
        event.preventDefault()
        items[(highlight + dir + items.length) % items.length]?.focus()
      } else if (event.key === 'Enter' && (document.activeElement === document.body || nav.current?.contains(document.activeElement))) {
        event.preventDefault()
        if (!event.repeat) items[highlight]?.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [highlight])

  return <section className="menu reveal">
    <h1><img className="title" src="/media/nightfall.svg" alt="Nightfall" draggable="false" /></h1>
    <div className="ornament" aria-hidden="true">
      <span/>
      <svg viewBox="0 0 72 44" fill="currentColor">
        <path d="M36 0 39 17 52 22 39 27 36 44 33 27 20 22 33 17Z"/>
        <path d="M36 8 44 22 36 36 28 22Z" fill="#08090a" stroke="currentColor" strokeWidth="1.4"/>
        <path d="m36 15 2 7-2 7-2-7ZM9 18l4 4-4 4-4-4Zm54 0 4 4-4 4-4-4Z"/>
      </svg>
      <span/>
    </div>
    <nav ref={nav} className={home ? 'main-menu' : 'play-menu'} aria-label={home ? 'Main menu' : 'Private multiplayer'}>
      {choices.map(([page, label, Icon], index) => <button
        className={'menu-item' + (highlight === index ? ' selected' : '')}
        key={page}
        onFocus={() => setHighlight(index)}
        onMouseEnter={() => setHighlight(index)}
        onClick={() => go(page)}>
        <Icon className="menu-icon" strokeWidth={1.65} fill={page === 'play' ? 'currentColor' : 'none'}/>
        {label}
        {highlight === index && <ChevronRight className="chevron" strokeWidth={1.6} />}
      </button>)}
    </nav>
    {!home && <p className="subtle">Private matches for 2–6 players. One killer hunts the survivors through the sanatorium.</p>}
  </section>
}
