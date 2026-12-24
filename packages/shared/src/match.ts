import type { Point } from './world.js'
import type { Role } from './index.js'

export const killers = {
  warden: { name: 'The Warden', skill: 'Death knell', description: 'Reveal exposed survivors within 28 m for 5 seconds.', cooldown: 22, duration: 5 },
  riven: { name: 'The Riven', skill: 'Blood rush', description: 'Surge forward at high speed for 4 seconds without spending stamina.', cooldown: 19, duration: 4 },
  trapper: { name: 'The Groundskeeper', skill: 'Briar wire', description: 'Place a snare at your feet. Keep up to three. A catch slows and reveals for 6 seconds.', cooldown: 13, duration: 0 },
  veil: { name: 'The Veil', skill: 'Hush', description: 'Silence your presence and vanish beyond 4 m for 8 seconds. Attacking breaks the veil.', cooldown: 26, duration: 8 },
} as const

export type Killer = keyof typeof killers
export const durations = [6,9,12]
export const layouts = ['Night shift','Lockdown'] as const
export type Phase = 'lobby' | 'briefing' | 'countdown' | 'playing' | 'results'
export type Life = 'healthy' | 'injured' | 'down' | 'lost' | 'escaped'
export type Control = 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'crouch' | 'use' | 'light' | 'attack' | 'skill' | 'map'
export const defaultKeys: Record<Control,string> = {
  forward:'KeyW', back:'KeyS', left:'KeyA', right:'KeyD', sprint:'ShiftLeft', crouch:'ControlLeft',
  use:'KeyE', light:'KeyF', attack:'Mouse0', skill:'Mouse2', map:'Tab'
}
export interface Input {
  x: number; z: number; yaw: number
  sprint: boolean; crouch: boolean; use: boolean
}
export type Action = 'attack' | 'skill' | 'light' | 'use'
export type Cue = 'strike' | 'hurt' | 'door' | 'switch' | 'relay' | 'power'
export interface Actor extends Point {
  id: string; role: Role; yaw: number; life: Life; stamina: number
  moving: boolean; sprint: boolean; crouch: boolean; light: boolean
  hidden: number; reveal: number; snared: number; bleed: number; hit: number
  attack: number; cooldown: number; power: number
  doing: string; progress: number; prompt: string
}
export type Winner = 'killer' | 'survivors'
export interface Frame {
  tick?: number
  actors: Actor[]; relays: number[]; used: number[]; open: number[]; traps: Point[]
  required: number; quota: number; remaining: number; countdown: number
  paused: boolean; terror: number; chase: boolean; escaped: number
}
export interface Result {
  winner: Winner; reason: string; escaped: number; powered: number; required: number
  players: { name: string; role: Role; life: Life }[]
}
export function active(a: Actor) { return a.life === 'healthy' || a.life === 'injured' }
export function direction(yaw: number) { return { x: Math.sin(yaw), z: -Math.cos(yaw) } }
export function validInput(input: unknown): input is Input {
  if (!input || typeof input !== 'object') return false
  const i = input as Input
  return [i.x,i.z,i.yaw].every(Number.isFinite) && Math.abs(i.x) <= 1 && Math.abs(i.z) <= 1
    && Math.abs(i.yaw) <= Math.PI * 2 && [i.sprint,i.crouch,i.use].every(v => typeof v === 'boolean')
}
