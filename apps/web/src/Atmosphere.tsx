import { useEffect, useRef } from 'react'
import { usePreferences } from './preferences'
import { useNetwork } from './network'

/** One transparent layer, capped at 30 Hz. No WebGL context is needed for the menu. */
function Weather() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const quality = usePreferences(state => state.quality)
  const motion = usePreferences(state => state.motion)

  useEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx || !motion) return
    const count = { Low: 44, Medium: 100, High: 175, Ultra: 280 }[quality]
    const rain = Array.from({ length: count }, () => ({
      x: Math.random(), y: Math.random(), size: Math.random(),
    }))
    const sparks = Array.from({ length: Math.floor(count / 5) }, () => ({
      x: Math.random(), y: Math.random(), size: Math.random(), phase: Math.random() * 6,
    }))

    function resize() {
      if (!element) return
      element.width = window.innerWidth
      element.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)
    let last = performance.now()
    let frame = 0
    const render = (now: number) => {
      frame = requestAnimationFrame(render)
      if (now - last < 32) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const { width, height } = element
      ctx.clearRect(0, 0, width, height)
      ctx.beginPath()
      for (const drop of rain) {
        const speed = 0.5 + drop.size * 0.7
        drop.y = (drop.y + dt * speed) % 1.04
        drop.x = (drop.x + 1 - dt * 0.05 * speed) % 1
        const x = drop.x * width
        const y = drop.y * height
        ctx.moveTo(x, y)
        ctx.lineTo(x + 1.6 * speed, y - 20 * speed)
      }
      ctx.strokeStyle = 'rgba(183,219,236,0.09)'
      ctx.stroke()

      ctx.fillStyle = '#ff6838'
      ctx.shadowColor = '#ff2508'
      ctx.shadowBlur = 7
      for (const spark of sparks) {
        const t = now / 1200 + spark.phase
        spark.y = (spark.y + dt * (0.012 + spark.size * 0.014)) % 1
        spark.x = (spark.x + dt * (0.013 + Math.sin(t) * 0.009)) % 1
        ctx.globalAlpha = Math.sin(spark.y * Math.PI) * (0.48 + Math.sin(t * 2) * 0.32)
        ctx.beginPath()
        ctx.ellipse(spark.x * width, height * (1 - spark.y * 0.58), 0.5 + spark.size, 0.6 + spark.size * 1.8, 0.7, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.shadowBlur = 0
    }
    frame = requestAnimationFrame(render)
    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(frame)
      ctx.clearRect(0, 0, element.width, element.height)
    }
  }, [motion, quality])
  return <canvas aria-hidden="true" className="weather" ref={canvas} />
}

function Ambience() {
  const audio = useRef<HTMLAudioElement>(null)
  const volume = usePreferences(state => state.muted ? 0 : state.volume)
  useEffect(() => {
    const track = audio.current!
    track.volume = volume / 100
    function play() {
      if (volume && !document.hidden) void track.play().catch(() => { /* Wait for a user gesture. */ })
      else track.pause()
    }
    if (navigator.userActivation?.hasBeenActive) play()
    document.addEventListener('pointerdown', play)
    document.addEventListener('keydown', play)
    document.addEventListener('visibilitychange', play)
    return () => {
      document.removeEventListener('pointerdown', play)
      document.removeEventListener('keydown', play)
      document.removeEventListener('visibilitychange', play)
    }
  }, [volume])
  return <audio ref={audio} src="/media/storm.mp3" loop preload="none" />
}

export function Atmosphere() {
  const inMatch = useNetwork(s=>s.session?.lobby.phase==='playing'||s.session?.lobby.phase==='countdown')
  return <>
    <div className="scene" aria-hidden="true" />
    {!inMatch && <Weather />}
    <Ambience />
  </>
}
