import { active, distance, type Actor, type Frame, type Point } from '@nightfall/shared'

// Map the 30 Hz server clock onto the render clock. Nudge the offset gradually so
// a late packet doesn't slow one frame down and accelerate the following frame.
export class Playback {
  private offset=NaN
  private tick=-1
  private arrival=0
  private latest?: Frame
  private previous?: Frame
  private older?: Frame
  private time=0
  private renderTime=0

  read(frame:Frame,now:number) {
    if(this.latest!==frame){
      const tick=frame.tick??this.tick+2
      const sample=tick/30
      const drift=sample-now-this.offset
      const reset=!Number.isFinite(drift)||Math.abs(drift)>.25||tick<=this.tick||tick-this.tick>6||
        frame.paused||this.latest?.paused
      this.offset=reset?sample-now:this.offset+Math.max(-.002,Math.min(.002,drift*.08))
      this.older=reset?undefined:this.previous
      this.previous=reset?undefined:this.latest
      this.tick=tick
      this.time=sample
      this.latest=frame
      this.arrival=now
    }
    this.renderTime=now+this.offset
  }

  // Interpolate others just behind real time. For the local camera only, allow a
  // short velocity projection. The simulation and collision decisions stay on the server.
  position(a:Actor,local:boolean,out:Point) {
    out.x=a.x
    out.z=a.z
    if(!this.previous || !active(a)||a.hidden!==-1)return
    let end=a
    let from=this.previous
    let stop=this.time
    const sample=this.renderTime-(local?.036:.084)
    if(!local && this.older && sample<(from.tick??this.tick-2)/30){
      const prior=from.actors.find(p=>p.id===a.id)
      if(!prior||prior.hidden!==-1)return
      stop=(from.tick??this.tick-2)/30
      from=this.older
      end=prior
    }
    const start=from.tick!==undefined?from.tick/30:stop-2/30
    const b=from.actors.find(p=>p.id===a.id)
    if(!b||b.hidden!==-1||!active(b)||stop<=start||distance(a,b)>1.8)return
    const extra=local&&a.moving&&b.moving?.04:0
    const t=Math.max(0,Math.min(stop+extra,sample)-start)/(stop-start)
    out.x=b.x+(end.x-b.x)*t
    out.z=b.z+(end.z-b.z)*t
  }

  age(now:number) {return this.latest?.paused?0:Math.min(.1,Math.max(0,now-this.arrival))}
}

export const resolutions={Low:.68,Medium:.84,High:1,Ultra:1.35} as const

// Change resolution only after sustained GPU pressure. Leave the DOM HUD sharp.
export class AdaptiveScale {
  private elapsed=0
  private frames=0
  private slow=0
  private fast=0
  private current:number
  private readonly ceiling:number
  constructor(ceiling:number){
    this.ceiling=ceiling
    this.current=ceiling
  }

  update(dt:number,enabled:boolean){
    if(!enabled){
      this.current=this.ceiling
      this.elapsed=this.frames=this.slow=this.fast=0
    }else if(dt>0&&dt<.15){
      this.elapsed+=dt
      this.frames++
      if(this.elapsed>=1.25){
        const fps=this.frames/this.elapsed
        this.slow=fps<50?this.slow+1:0
        this.fast=fps>57?this.fast+1:0
        if(this.slow>=2){
          this.current=Math.max(this.ceiling*.73,this.current-.095)
          this.slow=0
        }
        if(this.fast>=5){
          this.current=Math.min(this.ceiling,this.current+.05)
          this.fast=0
        }
        this.elapsed=this.frames=0
      }
    }
    return this.current
  }
}
