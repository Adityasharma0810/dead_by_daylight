import type { Killer, Phase } from './match.js'
export * from './match.js'
export * from './world.js'

/** Public contract. Never place credentials or server code in this package. */
export const PROTOCOL = 3
export const ROOM = 'nightfall'
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const RECONNECT_SECONDS = 30
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 8
export const MAX_NAME = 18

export interface Health {
  service: typeof ROOM
  protocol: typeof PROTOCOL
  status: 'online'
}

export interface Entry {
  name: string
  pin?: string
  protocol: typeof PROTOCOL
}

export type Role = 'killer' | 'survivor'

export interface Player {
  id: string
  name: string
  role: Role
  connected: boolean
  ready: boolean
  loaded: boolean
}

export interface Lobby {
  host: string
  protected: boolean
  phase: Phase
  killer: Killer
  minutes: number
  layout: number
  results: string
  players: Record<string, Player>
}

export const messages = {
  ready: 'ready',
  assign: 'assign',
  start: 'start',
  returnToLobby: 'returnToLobby',
  configure: 'configure',
  loaded: 'loaded',
  move: 'move',
  action: 'action',
  frame: 'frame',
  sound: 'sound',
  result: 'result',
} as const

export function canStartMatch(players: readonly { connected: boolean, ready: boolean, role: string }[]) {
  return players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS
    && players.every(player => player.connected && player.ready)
    && players.filter(player => player.role === 'killer').length === 1
    && players.filter(player => player.role === 'survivor').length === players.length - 1
}

export function normalizeCode(input: string) {
  return input.replace(/[\s-]/g, '').toUpperCase()
}

export function validCode(code: string) {
  return code.length === CODE_LENGTH && [...code].every(char => CODE_ALPHABET.includes(char))
}

export function normalizeName(input: string) {
  return input.normalize('NFC').trim().replace(/ +/g, ' ')
}

export function validName(name: string) {
  return name.length <= MAX_NAME && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u.test(name)
}

export function validPin(pin: string) {
  return pin === '' || /^\d{4,8}$/.test(pin)
}
