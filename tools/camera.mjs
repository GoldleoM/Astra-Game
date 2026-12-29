import {build} from 'esbuild'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import * as T from 'three'
const bundle=await build({entryPoints:['src/drive.js'],bundle:true,write:false,platform:'node',format:'cjs',external:['three'],loader:{'.png':'empty','.jpg':'empty','.webp':'empty','.hdr':'empty'}})
const mod={exports:{}}
Function('module','exports','require',bundle.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url))
const {cameraRig,advance,initial}=mod.exports

// Project the body center through a fast left/right correction at 104 km/h.
// Look for a tight distance range, a level horizon and little lateral drift.
for(const hz of [30,60,144]){
  const car=new T.Group(),cam=new T.PerspectiveCamera(49,16/10,.075,900)
  const rig=cameraRig(cam,car,{value:new T.Vector4()})
  const s=initial(),keys=new Set(),dt=1/hz
  const view={yaw:0,pitch:0,zoom:0}
  let offset=0,bank=0,far=0,near=Infinity
  rig(s,0,dt,view)
  Object.assign(s,{forward:29,speed:29,gear:3})
  for(let frame=0;frame<2*hz;frame++){
    keys.clear()
    const t=frame*dt
    if(t<.42)keys.add('KeyD')
    else if(t<1.21)keys.add('KeyA')
    else if(t<1.62)keys.add('KeyD')
    const n=Math.ceil(dt*120)
    for(let i=0;i<n;i++)advance(s,keys,dt/n)
    rig(s,0,dt,view)
    cam.updateMatrixWorld()
    const screen=car.position.clone().add(new T.Vector3(0,.6,0)).project(cam)
    const radius=Math.hypot(cam.position.x-car.position.x,cam.position.z-car.position.z)
    near=Math.min(near,radius);far=Math.max(far,radius)
    offset=Math.max(offset,Math.abs(screen.x)*.5)
    bank=Math.max(bank,Math.abs(cam.rotation.z)*180/Math.PI)
  }
  console.log({hz,near,far,offset,bank})
  assert.ok(near>5.25&&far<6.1&&offset<.025&&bank<.5)
}
