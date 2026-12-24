// A complete 1v1 match on the public wire protocol. No position edits or test hooks.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ColyseusSDK } from '@colyseus/sdk'
import { createGameServer } from '../apps/server/dist/server.js'
import { PROTOCOL, ROOM } from '@nightfall/shared'

test('walk from spawn, restore two relays, escape, and play again', {timeout:75_000}, async t=>{
  const server=createGameServer(['https://nightfall.example'])
  await server.listen(0,'127.0.0.1')
  const sdk=new ColyseusSDK('http://127.0.0.1:'+server.transport.server.address().port)
  const killer=await sdk.create(ROOM,{name:'Hunter',protocol:PROTOCOL})
  const runner=await sdk.joinById(killer.roomId,{name:'Field Medic',protocol:PROTOCOL})
  t.after(async()=>{
    await Promise.all([killer.leave(),runner.leave()])
    await server.gracefullyShutdown(false)
  })
  let frame
  const me=()=>frame?.actors.find(a=>a.id===runner.sessionId)
  const group=[killer,runner]
  async function waitFor(done,ms=8000){
    const end=Date.now()+ms
    while (!done()){
      if(Date.now()>end)assert.fail('Timeout waiting for '+done+' at '+JSON.stringify(me()))
      await delay(45)
    }
  }
  for(const room of group){
    room.onMessage('frame',f=>{if(room===runner)frame=f})
    room.onMessage('sound',()=>{})
    room.send('ready',true)
  }
  await waitFor(()=>killer.state?.players?.size===2 && [...killer.state.players.values()].every(a=>a.ready))
  killer.send('start')
  await waitFor(()=>group.every(p=>p.state.phase==='briefing'))
  for(const p of group)p.send('loaded')
  await waitFor(()=>frame?.countdown===0)
  const send=(x=0,z=0,use=false)=>runner.send('move',{x,z,use,yaw:0,crouch:false,sprint:true})
  async function walk(x,z){
    await waitFor(()=>{
      const p=me()
      const d=Math.hypot(x-p.x,z-p.z)
      if(d<.44){send();return true}
      send((x-p.x)/d,(p.z-z)/d)
      return false
    },10000)
  }
  async function use(label,done){
    await waitFor(()=>me().prompt.includes(label),1200)
    await waitFor(()=>{
      if(done())return true
      send(0,0,true)
      return false
    })
    send()
  }

  await walk(0,13.8)
  await walk(6,13.8)
  await use('Restore relay',()=>frame.relays[1]===1)
  await walk(0,13.8)
  await walk(0,24)
  await walk(12,24)
  await walk(12,22)
  await walk(24,22)
  await walk(24,20.6)
  await use('Restore relay',()=>frame.relays[5]===1)
  await walk(24,30.7)
  await walk(0,30.7)
  await use('Escape',()=>group.every(p=>p.state.phase==='results'))
  for(const p of group) {
    const result=JSON.parse(p.state.results)
    assert.equal(result.winner,'survivors')
    assert.equal(result.powered,2)
    assert.equal(result.escaped,1)
  }
  killer.send('returnToLobby')
  await waitFor(()=>group.every(p=>p.state.phase==='lobby'))
  for(const p of group)p.send('ready',true)
  await waitFor(()=>[...killer.state.players.values()].every(a=>a.ready))
  killer.send('start')
  await waitFor(()=>group.every(p=>p.state.phase==='briefing'))
})
