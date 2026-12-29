import * as T from 'three'
import {fork} from './streets'
import {point,route} from './world'

// The gravel stays fixed in road coordinates between passes. Only pieces
// directly under a rolling tire are woken and given a short ballistic arc.
export function roadGrit(scene){
  const count=12288,span=54
  const geo=new T.OctahedronGeometry(1)
  const mat=new T.MeshStandardMaterial({roughness:.64,metalness:.11})
  const mesh=new T.InstancedMesh(geo,mat,count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  scene.add(mesh)
  const chips=[],transform=new T.Object3D(),color=new T.Color()
  let seed=812,oldRoute=-1,previous=0
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<count;i++){
    const t=rand()
    chips.push({at:rand()*span,u:rand()*2-1,side:rand()<.5?-1:1,size:.003+.013*t**4,angle:rand()*6.28,index:NaN})
    mesh.setColorAt(i,color.setHex([0x27272b,0x51514b,0x908982,0x373033,0x959ca0][Math.floor(rand()*5)]))
  }
  const tires=Array.from({length:4},()=>new T.Vector3())
  return (s,root,dt,quality)=>{
    const city=route===3
    const active=[5200,3100,1450,count][quality]
    const reset=oldRoute!==route||Math.abs(previous-s.d)>7
    const anchor=Math.floor(s.d/100)*100
    const rebase=anchor!==Math.floor(previous/100)*100
    mesh.position.z=s.d-anchor
    mesh.count=active
    const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw)
    s.wheels.forEach((w,i)=>tires[i].set(root.position.x+w.x*cs-w.z*sn,0,root.position.z+w.x*sn+w.z*cs))
    let change=false
    for(let i=0;i<active;i++){
      const p=chips[i],idx=Math.floor((s.d+39-p.at)/span)
      let dirty=rebase
      if(idx!==p.index||reset||p.anchor!==anchor){
        const lon=idx*span+p.at
        const x=city?p.u*11.21+p.side*fork(lon):p.u*4.06
        const v=point(lon,x,p.size*.42+.003)
        Object.assign(p,{index:idx,anchor,x:v.x,y:v.y,z:v.z+anchor,floor:v.y,kicked:false,age:0})
        dirty=true
      }
      if(!p.kicked&&s.speed>3&&Math.abs(p.z+mesh.position.z)<3.6){
        for(const tire of tires){
          if(Math.abs(tire.x-p.x)<.168&&Math.abs(tire.z-p.z-mesh.position.z)<.22+s.speed*dt*.52){
            p.kicked=true;p.age=.61;p.vy=.22+rand()*Math.min(2.4,s.speed*.053)
            p.vx=(p.x-tire.x)*10+sn*s.forward*.19
            p.vz=-cs*s.forward*.16
            break
          }
        }
      }
      if(p.age>0){
        p.age-=dt;p.vy-=dt*12
        p.y+=dt*p.vy;p.z+=dt*p.vz;p.x+=dt*p.vx
        if(p.y<p.floor||p.age<=0){
          p.y=p.floor;p.vy*=-.29;p.vx*=.52;p.vz*=.52
          if(p.vy<.25)p.age=0
        }
        dirty=true
      }
      if(!dirty)continue
      transform.position.set(p.x,p.y,p.z)
      transform.scale.set(p.size*1.21,p.size*.49,p.size*.8)
      transform.rotation.set(.25+p.age*14,p.angle,.22)
      transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix)
      change=true
    }
    mesh.instanceMatrix.needsUpdate=change
    previous=s.d;oldRoute=route
  }
}
