export interface Point { x: number; z: number }
export type Prop = 'wall' | 'outer' | 'fence' | 'door' | 'locker' | 'relay' | 'med' | 'gate' | 'desk' | 'bed' | 'crate' | 'tree' | 'tank' | 'slab' | 'rack' | 'rock'
export interface Block extends Point {
  kind: Prop
  w: number
  d: number
  h: number
  id: number
}

export const blocks: Block[] = []
const add = (kind: Prop, x: number, z: number, w: number, d: number, h: number) => {
  const block = { kind, x, z, w, d, h, id: blocks.length }
  blocks.push(block)
  return block
}

// Two ramps lead down to the basement under the north wing.
export const elevation = (z: number) => Math.max(-3.3, Math.min(0, (z + 16) * 0.55))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const inside = (p: Point, b: Block, pad = 0) =>
  Math.abs(p.x - b.x) <= b.w / 2 + pad && Math.abs(p.z - b.z) <= b.d / 2 + pad
export const near = (a: Point, b: Block) =>
  Math.hypot(Math.max(0, Math.abs(a.x - b.x) - b.w / 2), Math.max(0, Math.abs(a.z - b.z) - b.d / 2))

// Segments are generated around doorways, never across them.
function partition(axis: 'x' | 'z', at: number, from: number, to: number, cuts: number[], kind: Prop = 'wall', gap = 2.4) {
  let edge = from
  for (const hole of [...cuts, to + gap / 2]) {
    const end = hole - gap / 2
    if (end > edge) {
      const mid = (end + edge) / 2
      const span = end - edge
      const height = kind === 'fence' ? 3.2 : 3.9
      if (axis === 'x') add(kind, mid, at, span, .32, height)
      else add(kind, at, mid, .32, span, height)
    }
    edge = hole + gap / 2
  }
}

partition('x', 32, -32, 32, [0], 'fence', 5)
export const gate = add('gate', 0, 32, 5, .42, 3.2)
partition('x', -16, -32, 32, [-7, 7], 'outer', 3)
partition('x', 16, -20, 20, [-14, 0, 14], 'outer', 3.6)
partition('x', -22, -11, 11, [-7, 7], 'wall', 3)
partition('x', -31, -11, 11, [], 'outer')
for (const side of [-1, 1]) {
  partition('z', side * 32, -16, 32, [], 'fence')
  partition('z', side * 20, -16, 16, [0], 'outer', 3)
  partition('z', side * 11, -31, -22, [], 'outer')
  for (const edge of [5.5, 8.5]) partition('z', side * edge, -22, -16, [])
  partition('z', side * 3, -16, 8, [-11, 0, 5])
  partition('z', side * 11, -16, 16, [-8, 0, 11])
  const [lo, hi] = side > 0 ? [3, 20] : [-20, -3]
  for (const z of [-2.5, 2.5]) partition('x', z, lo!, hi!, [side * 7, side * 15].sort((a,b) => a - b))
  add('door', side * 7, -2.5, 2.4, .18, 2.8)
  add('door', side * 15, 2.5, 2.4, .18, 2.8)
  add('door', side * 11, -8, .18, 2.4, 2.8)
  add('locker', side * 18.8, -4.6, 1.35, 1.1, 2.35)
  add('locker', side * 9.8, 4, 1.3, 1.1, 2.35)
  add('locker', side * 9, 17.1, 1.35, 1, 2.35)
  add('med', side * 5, -14.85, 1.25, .8, 1.35)
  add('bed', side * 4.8, -6.8, 1.25, 2.35, 1.05)
  add('bed', side * 9.1, -10, 1.25, 2.35, 1.05)
  add('slab', side * 15.4, -9, 1.1, 2.5, 1.2)
  add('rack', side * 12.1, 6, .65, 3, 2.25)
  add('bed', side * 17.6, 8, 1.25, 2.35, 1.05)
  add('desk', side * 6.5, 10, 3.9, 1.15, 1.16)
  add('crate', side * 7.8, 21.5, 2.5, 2.6, 1.85)
  add('crate', side * 16, 25, 4.5, 1.5, 2.1)
  add('tank', side * 24, 8.5, 2.7, 2.7, 3.3)
  add('crate', side * 25.5, -1.5, 2.1, 3.6, 2.2)
  add('tank', side * 3.5, -26.5, 2.1, 2.1, 2.7)
  add('tree', side * 13, 19.8, .88, .88, 9)
  add('tree', side * 4.2, 27.8, .9, .9, 10)
  for (let i = 0; i < 6; i++) {
    add('tree', side * (28 + i % 2 * 1.5), -13 + i * 8, .8, .8, 11)
    add('rock', side * (23 + i % 3 * 2.6), -11 + i * 8, 1.45, 1.5, 1.4)
  }
}
add('locker', -9.5, -28, 1.35, 1, 2.35)
add('med', 1.8, 9.5, 1.25, .8, 1.35)
add('rack', 0, -7.5, 2, .85, 2.4)
add('desk', -1, 6, 3.2, 1.1, 1.12)
add('slab', 7, 6.5, 1.1, 2.5, 1.2)
add('crate', -15, 9, 1.8, 2.2, 1.65)
add('rack', -18.7, 6.1, .65, 3.6, 2.3)
add('crate', -4, 13.7, 1.65, 1.7, 1.6)
add('crate', 8, -28.4, 1.7, 1.8, 1.7)

export const relays = [[-16, 5], [7.7, 13.8], [16, -13], [-8.6, -13.5], [0, -29], [24, 19]].map(
  ([x,z]) => add('relay',x!,z!,1.5,1.3,1.8)
)
export const doors = blocks.filter(b => b.kind === 'door')
export const stations = blocks.filter(b => ['door','relay','med','locker','gate'].includes(b.kind))
export const spawns = [{x:0,z:23},{x:4,z:20},{x:-4,z:20},{x:-12,z:27},{x:12,z:27}]
export const killerSpawn = { x: 0, z: -13 }
export const isOpen = (b: Block, open: number[]) => b.kind === 'door' && open.includes(b.id)

// Segment entry fraction, also used to stop the shoulder camera before a wall.
export function entryFraction(a: Point, b: Point, wall: Block, pad = 0) {
  let low = 0, high = 1
  for (const axis of ['x','z'] as const) {
    const delta = b[axis] - a[axis]
    const half = (axis === 'x' ? wall.w : wall.d) / 2 + pad
    const mid = wall[axis] - a[axis]
    if (Math.abs(delta) < .00001) {
      if (Math.abs(mid) > half) return Infinity
    } else {
      const first = (mid - half) / delta, last = (mid + half) / delta
      low = Math.max(low, Math.min(first, last))
      high = Math.min(high, Math.max(first, last))
      if (high < low) return Infinity
    }
  }
  return low
}
export function visible(a: Point, b: Point, open: number[], ignore = -1) {
  return !blocks.some(w => w.id !== ignore && w.h >= 1.3 && !isOpen(w,open) && entryFraction(a,b,w) <= 1)
}

export function area(p: Point) {
  if (p.z < -16) return 'Basement'
  if (p.z > 16 || Math.abs(p.x) > 20) return 'Courtyard'
  if (Math.abs(p.z) < 2.5 || (Math.abs(p.x) < 3 && p.z < 6)) return 'Central hall'
  if (p.z > 0) return p.x < -11 ? 'Storage' : p.x > 11 ? 'East ward' : 'Reception'
  return p.x < -11 ? 'Treatment' : p.x > 11 ? 'Operating room' : 'Patient rooms'
}
