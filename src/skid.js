import * as T from 'three'
import {clamp,radial} from './world'
import {curb,spine} from './streets'

// Contact ribbons are written in track coordinates and moved as one batch.
export function skidEffects(scene){
  const limit=2048,marks=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(limit*18),3).setUsage(T.DynamicDrawUsage)
  marks.setAttribute('position',pos)
  const trail=new T.Mesh(marks,new T.MeshBasicMaterial({color:0x04050a,transparent:true,opacity:.72,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}))
  trail.frustumCulled=false;trail.renderOrder=1;scene.add(trail)
  const count=240,particles=Array.from({length:count},()=>({life:0}))
  const smoke=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    color:0xb9c7de,map:radial(2.7),transparent:true,opacity:.29,depthWrite:false
  }),count)
  scene.add(smoke);smoke.frustumCulled=false;smoke.renderOrder=2
  const quad=new T.Object3D(),last=[],corners=[0,1,2,1,3,2]
  let next=0,emit=0,previous=0,budget=0
  function update(s,camera,dt){
    if(!s.d||Math.abs(s.d-previous)>22){
      last.length=next=0
      for(const p of particles)p.life=0
    }
    previous=s.d
    const a=Math.sin(s.yaw),b=Math.cos(s.yaw)
    const amount=clamp(Math.max(Math.abs(s.slip)*4,s.grip<.4?1:0,s.braking*.84)-.23,0,1)*clamp((s.speed-2)/7,0,1)
    trail.position.z=s.d
    budget+=dt*amount*102
    for(let i=0;i<4;i++){
      const w=s.wheels[i],x=spine(s.d)+s.x+w.x*b-w.z*a,d=s.d-w.x*a-w.z*b
      const on=amount>.045&&(!w.front||s.braking>.4)&&w.load>150&&curb(d,x-spine(d))<.01
      if(!on){last[i]=null;continue}
      const old=last[i],width=w.front?.113:.158
      const p=[[x-b*width,.013,-d-a*width],[x+b*width,.013,-d+a*width]]
      if(!old)last[i]=p
      else if(Math.hypot(p[0][0]-old[0][0],p[0][2]-old[0][2])>.082){
        const q=old.concat(p)
        const start=(next++%limit)*6
        corners.forEach((k,j)=>pos.setXYZ(start+j,...q[k]))
        pos.needsUpdate=true;last[i]=p
      }
      if(!w.front)while(budget>=1&&emit%2===i-2){
        const parts=particles[emit++%count]
        budget--
        const r=Math.random
        Object.assign(parts,{x:x+(r()-.5)*.2,y:.11,d,life:1,rate:.75+r()*.55,vx:1.2*(r()-.5)+s.sideSpeed*.23,vy:.39+r()*.72,vd:s.forward*.13-r()*2,scale:.75+r()*.7})
      }
    }
    budget=Math.min(2,budget)
    marks.setDrawRange(0,6*Math.min(next,limit))
    trail.visible=next>0
    smoke.count=0
    for(const p of particles){
      if(p.life<=0)continue
      p.life-=p.rate*dt
      if(p.life<=0)continue
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.d+=p.vd*dt
      quad.position.set(p.x,p.y,s.d-p.d)
      quad.quaternion.copy(camera.quaternion)
      quad.scale.setScalar(p.scale*(.38+2.4*(1-p.life))*Math.min(1,p.life*3))
      quad.updateMatrix();smoke.setMatrixAt(smoke.count++,quad.matrix)
    }
    smoke.visible=!!smoke.count;smoke.instanceMatrix.needsUpdate=true
  }
  return {update,smoke,marks}
}
