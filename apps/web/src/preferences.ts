import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface Preferences {
  name: string
  volume: number
  muted: boolean
  quality: 'Low' | 'Medium' | 'High' | 'Ultra'
  motion: boolean
}

export const usePreferences = create<Preferences>()(persist<Preferences>(() => ({
  name: '',
  volume: 55,
  muted: false,
  quality: 'High',
  motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
}), { name: 'nightfall.preferences' }))

export const change = usePreferences.setState

export function toggleMute() {
  const { muted, volume } = usePreferences.getState()
  change({ muted: !(muted || volume === 0), volume: volume || 55 })
}
