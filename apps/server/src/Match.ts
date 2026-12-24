import {
  active, blocks, direction, distance, doors, inside, killers, killerSpawn, near, relays, spawns,
  stations, validInput, visible, type Actor, type Block, type Cue, type Frame, type Input,
  type Killer, type Point, type Result, type Role, type Winner,
} from '@nightfall/shared'
import { Physics } from './Physics.js'

interface Seat { id: string; name: string; role: Role }
interface Command { keys: Input; age: number }
type Interaction = { label: string; target?: Block; patient?: Actor; seconds: number }
const blank = (yaw: number): Input => ({ yaw, x:0, z:0, sprint:false, crouch:false, use:false })
const running = (a: Actor) => active(a) && a.hidden < 0
const round = (x: number) => Math.round(x * 1000) / 1000

export class Match {
  readonly actors = new Map<string,Actor>()
  readonly open: number[]
  readonly used: number[] = []
  readonly traps: Point[] = []
  readonly relays = relays.map(() => 0)
  readonly required: number
  readonly quota: number
  readonly hunter: Actor
  countdown = 3
  remaining: number
  paused = false
  result?: Result
  private physics = new Physics()
  private input = new Map<string, Command>()
  private exhaustion = new Set<string>()
  private actionDelay = new Map<string, number>()
  private work = new Map<string, string>()
  private doorsCooldown = 0

  constructor(
    private seats: Seat[], readonly killer: Killer, minutes: number, layout: number,
    private cue: (name: Cue, at: Point) => void = () => {},
  ) {
    this.remaining = minutes * 60
    this.required = 2 + Math.floor((seats.length - 2) / 2)
    this.quota = Math.ceil((seats.length - 1) / 2)
    this.open = layout === 1 ? [] : doors.filter((_,i) => i % 2 === 0).map(b => b.id)
    this.physics.sync(this.open)
    let spawn = 0
    for (const {id,role} of seats) {
      const killer = role === 'killer'
      const position = killer ? killerSpawn : spawns[spawn++]!
      this.actors.set(id, {
        ...position, id, role, yaw:killer ? Math.PI : 0, life:'healthy', stamina:100,
        moving:false, sprint:false, crouch:false, light:!killer, hidden:-1, reveal:0, snared:0,
        bleed:0, hit:0, attack:0, cooldown:0, power:0, doing:'', prompt:'', progress:0,
      })
    }
    this.hunter = [...this.actors.values()].find(a => a.role === 'killer')!
  }

  dispose() { this.physics.dispose() }

  disconnect(id: string) {
    this.input.delete(id)
    this.paused = true
  }

  depart(id: string) {
    const a = this.actors.get(id)
    if (!a || this.result) return
    if (a === this.hunter) this.end('survivors', 'The killer left the grounds.')
    else if (active(a) || a.life === 'down') {
      a.life = 'lost'
      a.hidden = -1
      a.light = false
    }
    this.checkEnd()
  }

  private get survivors() { return [...this.actors.values()].filter(a => a.role === 'survivor') }
  private get powered() { return this.relays.filter(v => v >= 1).length }
  private get escaped() { return this.survivors.filter(a => a.life === 'escaped').length }
  private get live() { return !this.result && !this.paused && this.countdown === 0 }

  move(id: string, data: unknown) {
    if (this.live && validInput(data) && this.actors.has(id)) this.input.set(id, { keys:data, age:0 })
  }

  action(id: string, action: unknown) {
    const a = this.actors.get(id)
    if (!this.live || !a || !active(a) || (this.actionDelay.get(id) ?? 0) > 0) return
    this.actionDelay.set(id, .12)
    if (action === 'use') {
      const item = this.interaction(a)?.target
      if (item?.kind === 'door' && this.doorsCooldown <= 0) {
        const index = this.open.indexOf(item.id)
        if (index < 0) this.open.push(item.id)
        else {
          if ([...this.actors.values()].some(p => inside(p,item,.39))) return
          this.open.splice(index,1)
        }
        this.doorsCooldown = .45
        this.physics.sync(this.open)
        this.cue('door',item)
      }
      if (item?.kind === 'locker') {
        const occupant = this.survivors.find(p => p.hidden === item.id)
        if (a === this.hunter) {
          if (a.attack > 0) return
          if (occupant) {
            if (this.killer === 'veil') a.power = 0
            occupant.hidden = -1
            this.harm(occupant)
            a.attack = 1.45
          }
        } else if (occupant === a) a.hidden = -1
        else if (!occupant) {
          a.hidden = item.id
          a.reveal = 0
          a.light = false
        }
        this.cue('door',item)
      }
    }
    if (a.hidden >= 0) return
    if (action === 'light' && a !== this.hunter) {
      a.light = !a.light
      this.cue('switch',a)
    }
    if (a !== this.hunter) return
    if (action === 'skill' && a.cooldown <= 0) {
      const skill = killers[this.killer]
      a.cooldown = skill.cooldown
      a.power = skill.duration
      this.cue('power',a)
      if (this.killer === 'warden') {
        for (const p of this.survivors) {
          if (running(p) && distance(a,p) <= 28) p.reveal = Math.max(p.reveal,skill.duration)
        }
      }
      if (this.killer === 'trapper') {
        if (this.traps.length === 3) this.traps.shift()
        this.traps.push({x:a.x,z:a.z})
      }
    }
    if (action === 'attack' && a.attack <= 0) {
      a.attack = 1.45
      if (this.killer === 'veil') a.power = 0
      this.cue('strike', a)
      const dir = direction(this.input.get(id)?.keys.yaw ?? a.yaw)
      const victim = this.survivors.filter(p => {
        const range = distance(a,p)
        const forward = dir.x * (p.x - a.x) + dir.z * (p.z - a.z)
        return running(p) && range <= 2.45 && (range < .46 || forward > .48 * range)
          && visible(a,p,this.open)
      }).sort((p,q) => distance(a,p) - distance(a,q))[0]
      if (victim) this.harm(victim)
    }
  }

  private harm(p: Actor) {
    if (p.hit > 0) return
    p.hit = 1.6
    this.cue('hurt',p)
    p.progress = 0
    if (p.life === 'healthy') p.life = 'injured'
    else {
      p.life = 'down'
      p.bleed = 28
      p.light = false
      p.doing = ''
      p.prompt = ''
    }
    this.checkEnd()
  }

  private interaction(a: Actor): Interaction | undefined {
    if (a.hidden >= 0) return {label:'Leave locker',target:blocks[a.hidden],seconds:0}
    if (a !== this.hunter) {
      const patient = this.survivors.find(p => p.life === 'down' && distance(a,p) < 2.2 && visible(a,p,this.open))
      if (patient) return {label:'Rescue teammate',patient,seconds:3}
    }
    let best: Interaction | undefined
    let nearest = 1.75
    for (const b of stations) {
      const dist = near(a,b)
      if (dist > nearest || !visible(a,b,this.open,b.id)) continue
      let action: Interaction | undefined
      if (b.kind === 'door') action = {label:this.open.includes(b.id) ? 'Close door' : 'Open door',seconds:0}
      if (b.kind === 'locker') action = {label:a === this.hunter ? 'Search locker' : 'Hide in locker',seconds:0}
      if (a !== this.hunter) {
        if (b.kind === 'relay' && this.relays[relays.indexOf(b)]! < 1 && this.powered < this.required) {
          action = {label:'Restore relay',seconds:this.seats.length === 2 ? 5 : 8}
        }
        if (b.kind === 'med' && a.life === 'injured' && !this.used.includes(b.id)) action = {label:'Treat injury',seconds:3}
        if (b.kind === 'gate' && this.powered >= this.required) action = {label:'Escape',seconds:2.5}
      }
      if (action) { nearest = dist; best = {...action,target:b} }
    }
    return best
  }

  private interact(a: Actor, use: boolean, dt: number, working: Set<number>) {
    const task = this.interaction(a)
    const key = task?.patient?.id ?? String(task?.target?.id)
    a.prompt = task ? (task.seconds ? 'Hold · ' : '') + task.label : ''
    if (!task?.seconds || !use || a.hit > 0) {
      this.work.delete(a.id)
      a.doing = ''
      a.progress = 0
      return
    }
    if (this.work.get(a.id) !== key) {
      this.work.set(a.id,key)
      a.progress = 0
    }
    a.doing = task.label
    const target = task.target
    if (target?.kind === 'relay') {
      const index = relays.indexOf(target)
      if (!working.has(index)) {
        if (!this.relays[index]) this.cue('relay',target)
        this.relays[index] = Math.min(1,this.relays[index]! + dt / task.seconds)
        working.add(index)
      }
      a.progress = this.relays[index]!
    } else a.progress += dt / task.seconds
    if (a.progress < 1) return
    if (task.patient) {
      task.patient.life = 'injured'
      task.patient.bleed = 0
      task.patient.hit = 2
    } else if (target?.kind === 'med') {
      this.used.push(target.id)
      a.life = 'healthy'
    } else if (target?.kind === 'gate') {
      a.life = 'escaped'
      a.light = false
      a.prompt = ''
    }
    this.cue('power',a)
    a.doing = ''
    a.progress = 0
    this.work.delete(a.id)
  }

  step(dt: number) {
    if (this.result || this.paused) return
    if (this.countdown > 0) {
      this.countdown = Math.max(0,this.countdown-dt)
      return
    }
    this.remaining = Math.max(0,this.remaining-dt)
    this.doorsCooldown -= dt
    const working = new Set<number>()
    for (const a of this.actors.values()) {
      this.actionDelay.set(a.id, (this.actionDelay.get(a.id) ?? 0) - dt)
      for (const k of ['attack','cooldown','power','reveal','hit','snared'] as const) a[k] = Math.max(0,a[k]-dt)
      a.moving = a.sprint = false
      if (a.life === 'down') {
        a.bleed = Math.max(0,a.bleed-dt)
        if (!a.bleed) a.life = 'lost'
      }
      if (!active(a)) continue
      const command = this.input.get(a.id)
      const key = command && (command.age += dt) < .45 ? command.keys : blank(a.yaw)
      a.yaw = key.yaw
      const killer = a === this.hunter
      a.crouch = !killer && key.crouch
      const length = Math.hypot(key.x,key.z)
      const rush = killer && this.killer === 'riven' && a.power > 0
      a.moving = !!length && a.hidden < 0
      a.sprint = a.moving && !a.crouch && (rush || key.sprint && !this.exhaustion.has(a.id))
      a.stamina = Math.max(0, Math.min(100, a.stamina + (a.sprint && !rush ? -18 : 11)*dt))
      if (a.stamina === 0) this.exhaustion.add(a.id)
      if (a.stamina >= 24) this.exhaustion.delete(a.id)
      if (a.moving) {
        const dir = direction(a.yaw)
        let speed = a.crouch ? 1.65 : rush ? 7.6 : a.sprint ? (killer ? 5.8 : 5.5) : (killer ? 4.05 : 3.45)
        if (a.snared > 0) speed *= .55
        if (a.hit > 0) speed *= 1.35
        if (a.attack > .85) speed *= .54
        const k = speed * dt / Math.max(1,length)
        this.physics.move(a, (key.z*dir.x - key.x*dir.z)*k, (key.z*dir.z + key.x*dir.x)*k)
      }
      if (!killer && a.hidden < 0) {
        const index = this.traps.findIndex(p => distance(p,a) < 1 && visible(p,a,this.open))
        if (index >= 0) {
          this.traps.splice(index,1)
          a.snared = a.reveal = 6
          this.cue('power',a)
        }
      }
      this.interact(a,key.use,dt,working)
    }
    this.checkEnd()
  }

  private checkEnd() {
    if (this.result) return
    const survivors = this.survivors
    if (this.remaining <= 0 || !survivors.some(active)) {
      for (const a of survivors) if (a.life !== 'escaped') a.life = 'lost'
      this.end(this.escaped >= this.quota ? 'survivors' : 'killer',
        this.remaining <= 0 ? 'Time ran out.' : this.escaped >= this.quota ? 'The escape quota was met.' : 'The wards fell silent.')
    }
  }

  private end(winner: Winner, reason: string) {
    this.result = {
      winner,reason,escaped:this.escaped,powered:this.powered,required:this.required,
      players:this.seats.map(s => ({name:s.name,role:s.role,life:this.actors.get(s.id)!.life})),
    }
  }

  frame(id: string): Frame {
    const me = this.actors.get(id)!
    const killer = me === this.hunter
    const hushed = this.killer === 'veil' && this.hunter.power > 0
    const range = distance(me,this.hunter)
    const chase = this.survivors.some(p => (killer || p === me) && running(p)
      && distance(this.hunter,p) < 13 && visible(this.hunter,p,this.open))
    const actors = [...this.actors.values()].map(actor => {
      const obscured = actor !== me && (actor.hidden >= 0 ||
        (actor === this.hunter && hushed && range > 4) ||
        (killer && !actor.reveal && !visible(me,actor,this.open)))
      const a = {...actor}
      if (obscured) {
        a.x = a.z = 999
        a.moving = a.light = false
        a.prompt = a.doing = ''
        a.hidden = -2
      }
      for (const k of ['x','z','yaw','stamina','progress','hit','bleed','attack','power','cooldown','snared','reveal'] as const) a[k] = round(a[k])
      return a
    })
    return {
      actors, open:this.open, used:this.used, relays:this.relays.map(round), quota:this.quota,
      required:this.required, escaped:this.escaped, traps:killer ? this.traps : this.traps.filter(p => distance(me,p) < 4),
      remaining:Math.ceil(this.remaining), countdown:Math.ceil(this.countdown), paused:this.paused,
      terror:killer || hushed ? 0 : round(Math.max(0,1-range/23)), chase:chase && !hushed,
    }
  }
}
