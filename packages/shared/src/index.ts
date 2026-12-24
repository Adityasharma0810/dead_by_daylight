/** Public contract. Never place credentials or server code in this package. */
export const PROTOCOL = 1
export const ROOM = 'nightfall'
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
}

export interface Lobby {
  host: string
  protected: boolean
  players: Record<string, Player>
}

export const messages = {
  ready: 'ready',
  assign: 'assign',
} as const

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
