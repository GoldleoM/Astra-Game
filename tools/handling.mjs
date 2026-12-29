import {build} from 'esbuild'
import {createRequire} from 'node:module'
const data=await build({entryPoints:['src/drive.js'],bundle:true,write:false,format:'cjs',platform:'node',loader:{'.png':'empty','.webp':'empty','.jpg':'empty','.hdr':'empty'}})
const mod={exports:{}}
Function('module','exports','require',data.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url))
const {advance,initial}=mod.exports
const dt=1/180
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
