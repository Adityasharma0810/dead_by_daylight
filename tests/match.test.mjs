import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../apps/server/dist/Match.js'
import {blocks,doors,relays,gate,killers} from '@nightfall/shared'

function game(t,killer='warden',count=2) {
  const seats = Array.from({length:count},(_,i)=>({name:'Player'+i,id:String(i),role:i?'survivor':'killer'}))
  const game = new Match(seats,killer,6,1)
  t.after(()=>game.dispose())
  advance(game,3.1)
  return game
}
function advance(g,secs,hold=false) {
  for(let i=0;i<Math.round(secs*30);i++){
    if(hold) g.move('1',{yaw:0,x:0,z:0,sprint:false,crouch:false,use:true})
    g.step(1/30)
  }
}
function at(actor,target,dx=0,dz=0){
  Object.assign(actor,{x:target.x+dx,z:target.z+dz})
}
test('movement respects collision and expires without new inputs',t=>{
  const g=game(t)
  const p=g.actors.get('1')
  const walk={x:0,z:1,yaw:0,sprint:true,crouch:false,use:false}
  g.move('1',{...walk,z:200})
  advance(g,1)
  assert.equal(p.z,23)
  g.move('1',walk)
  advance(g,1)
  assert.ok(p.z>20 && p.z<22)
  for(let i=0;i<40;i++){g.move('1',walk); advance(g,.15)}
  assert.ok(p.z>=6.89 && p.z<7.1)
})
test('relay work persists, gate requires power, survivor escapes',t=>{
  const g=game(t)
  const p=g.actors.get('1')
  at(p,gate,0,-1)
  advance(g,3,true)
  assert.equal(g.result,undefined)
  for (const relay of relays.slice(0,2)){
    at(p,relay,0,1.2)
    advance(g,2,true)
    advance(g,1)
    advance(g,3.1,true)
  }
  assert.equal(g.relays[0],1)
  assert.equal(g.relays[1],1)
  at(p,gate,0,-1)
  advance(g,3,true)
  assert.equal(g.result.winner,'survivors')
})
test('closed door blocks hits, attack recovery and last down end a duel',t=>{
  const g=game(t)
  const p=g.actors.get('1')
  const d=doors[0]
  at(p,d,0,.83)
  at(g.hunter,d,0,-.83)
  g.action('0','attack')
  assert.equal(p.life,'healthy')
  advance(g,1.6)
  g.action('0','use')
  assert.ok(g.open.includes(d.id))
  advance(g,.2)
  g.action('0','attack')
  assert.equal(p.life,'injured')
  advance(g,.3)
  g.action('0','attack')
  assert.equal(p.life,'injured')
  advance(g,1.5)
  g.action('0','attack')
  assert.equal(g.result.winner,'killer')
})
test('team rescue, finite treatment and timer',t=>{
  const g=game(t,'warden',3)
  const p=g.actors.get('1'), ally=g.actors.get('2')
  at(ally,p,1)
  ally.life='down'; ally.bleed=8
  advance(g,3.1,true)
  assert.equal(ally.life,'injured')
  const med=blocks.find(b=>b.kind==='med')
  at(p,med,0,1)
  p.life='injured'
  advance(g,3.1,true)
  assert.equal(p.life,'healthy')
  assert.ok(g.used.includes(med.id))
  g.remaining=.5
  advance(g,1)
  assert.equal(g.result.winner,'killer')
})
for(const killer of Object.keys(killers))test('ability and cooldown / '+killer,t=>{
  const g=game(t,killer)
  const p=g.actors.get('1')
  at(g.hunter,p,0,-7)
  g.action('0','skill')
  assert.equal(g.hunter.cooldown,killers[killer].cooldown)
  if(killer==='warden')assert.equal(p.reveal,5)
  if(killer==='veil'){
    assert.equal(g.frame('1').terror,0)
    assert.equal(g.frame('1').actors[0].hidden,-2)
  }
  if(killer==='trapper'){
    assert.equal(g.traps.length,1)
    at(p,g.hunter)
    advance(g,.1)
    assert.ok(p.snared>5)
  }
  if(killer==='riven'){
    g.move('0',{yaw:Math.PI,x:0,z:1,sprint:false,crouch:false,use:false})
    advance(g,.3)
    assert.ok(g.hunter.z>18)
  }
  advance(g,.3)
  g.action('0','skill')
  assert.ok(g.hunter.cooldown<killers[killer].cooldown)
})
test('hiding suppresses tracking until the killer searches',t=>{
  const g=game(t)
  const p=g.actors.get('1')
  const locker=blocks.find(b=>b.kind==='locker')
  at(p,locker,0,1.2)
  at(g.hunter,p,.5)
  g.action('1','use')
  g.action('0','skill')
  assert.equal(p.hidden,locker.id)
  assert.equal(p.reveal,0)
  assert.equal(g.frame('0').actors[1].x,999)
  advance(g,.2)
  g.action('0','use')
  assert.equal(p.hidden,-1)
  assert.equal(p.life,'injured')
})

test('search respects strike cooldown, breaks hush and releases an abandoned locker',t=>{
  const g=game(t,'veil',3)
  const p=g.actors.get('1')
  const locker=blocks.find(b=>b.kind==='locker')
  at(p,locker,0,1.2)
  at(g.hunter,p,.5)
  g.action('1','use')
  g.action('0','attack')
  advance(g,.2)
  g.action('0','use')
  assert.equal(p.hidden,locker.id)
  advance(g,1.5)
  g.action('0','skill')
  advance(g,.2)
  g.action('0','use')
  assert.equal(p.life,'injured')
  assert.equal(g.hunter.power,0)
  advance(g,1.8)
  g.action('1','use')
  g.depart('1')
  assert.equal(p.hidden,-1)
  at(g.actors.get('2'),p)
  g.action('2','use')
  assert.equal(g.actors.get('2').hidden,locker.id)
})
