import {build} from 'esbuild'
import {createRequire} from 'node:module'
const data=await build({entryPoints:['src/drive.js'],bundle:true,write:false,format:'cjs',platform:'node',loader:{'.png':'empty','.webp':'empty','.jpg':'empty','.hdr':'empty'}})
const mod={exports:{}}
Function('module','exports','require',data.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url))
const {advance,initial}=mod.exports
const dt=1/180
// Coasting cannot overfill a tank or erase a banked drift bonus.
{
  const s=initial(),keys=new Set()
  for(let i=0;i<120;i++)advance(s,keys,dt)
  if(s.boost!==1)throw Error('Passive overcharge')
  s.forward=24;s.sideSpeed=9;s.speed=26
  advance(s,keys,dt)
  if(!(s.drifting&&s.boost>1))throw Error('Drift did not earn overcharge')
  const bank=s.boost
  const next=Object.assign(initial(),{boost:bank,forward:22,speed:22})
  advance(next,keys,dt)
  if(next.boost!==bank)throw Error('Banked nitro was lost')
  keys.add('ShiftLeft')
  advance(next,keys,dt)
  if(!next.boosting||next.boost>=bank)throw Error('Overcharge could not be spent')
  s.boost=2
  advance(s,new Set(),dt)
  if(s.boost!==2)throw Error('Overcharge exceeded second tank')
}
for(const pace of [15,40]){
 const s=initial(),keys=new Set(['KeyW'])
 s.pace=pace
 for(let i=0;i<6/dt;i++)advance(s,keys,dt)
 console.log('Pace',pace,s.speed*3.6)
 if(Math.abs(s.speed*3.6-pace)>2)throw Error('Incorrect driving pace')
}
for(const speed of [12,24,36,50]){
 for(const drift of [false,true]){
  const s=initial()
  s.forward=s.speed=speed;s.x-=1
  const keys=new Set(['KeyD','KeyW'])
  let peak=0
  for(let i=0;i<340;i++){
    if(i===42&&drift)keys.add('Space')
    if(i===90){keys.delete('KeyD');keys.delete('Space');keys.add('KeyA')}
    if(i===182)keys.delete('KeyA')
    advance(s,keys,dt)
    peak=Math.max(peak,Math.abs(s.slip))
    if(i===90||i===181)console.log(speed,drift?'skid':'turn',i,...[s.x,s.speed,s.yaw,s.omega,s.slip,s.lateral,s.hit].map(n=>n.toFixed(2)))
  }
  console.log('peak degrees',Math.round(peak*57.3),'drift meters',Math.round(s.driftTotal+s.driftMetres))
 }
}
