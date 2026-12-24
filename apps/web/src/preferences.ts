import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaultKeys } from '@nightfall/shared'

interface Preferences {
  name: string
  volume: number
  muted: boolean
  quality: 'Low' | 'Medium' | 'High' | 'Ultra'
  motion: boolean
  sensitivity: number
  fov: number
  shadows: boolean
  adaptive:boolean
  keys: typeof defaultKeys
}

export const usePreferences = create<Preferences>()(persist<Preferences>(() => ({
  name: '',
  volume: 55,
  muted: false,
  quality: 'High',
  sensitivity: 1,
  fov: 72,
  shadows: true,
  adaptive:true,
  keys: defaultKeys,
  motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
}), { name: 'nightfall.preferences' }))

export const change = usePreferences.setState

export function toggleMute() {
  const { muted, volume } = usePreferences.getState()
  change({ muted: !(muted || volume === 0), volume: volume || 55 })
}
