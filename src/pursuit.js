import * as T from 'three'
import {center,clamp,radial} from './world'
import {fork,tangent,medianOpen} from './streets'
import {resolveContact,patrolContact,steerAcross} from './contact'

const required=3,escapeGap=800,escapeSeconds=10
// Reserve a buffer around the projected footprints. If another car cuts
// across the buffer, only the cruiser yields. Never push the civilian.
function keepClear(c,o){
  const x=c.x-o.x,z=c.d-o.d
  if(Math.abs(x)>6.5||Math.abs(z)>6.5)return
  const a=c.angle+c.rotation,b=o.angle+o.rotation
  const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b)
  let depth=Infinity,nx=0,nz=0
  for(const [i,j] of [[ca,-sa],[sa,ca],[cb,-sb],[sb,cb]]){
    const d=i*x+j*z
    const span=Math.abs(i*ca-j*sa)+Math.abs(i*cb-j*sb)+2.46*(Math.abs(i*sa+j*ca)+Math.abs(i*sb+j*cb))
    const overlap=span+.42-Math.abs(d)
    if(overlap<=0)return
    if(overlap<depth){depth=overlap;nx=i*Math.sign(d||1);nz=j*Math.sign(d||1)}
  }
  c.x+=nx*(depth+.01);c.d+=nz*(depth+.01)
  c.offset=c.x-center(c.d)-c.side*fork(c.d)
  if(z<0&&nz<-.45)c.speed=Math.min(c.speed,Math.max(0,o.dir*o.speed-1))
  c.crossSpeed=0;c.crossAccel=0;c.vx=0;c.vd=0;c.brake=1
  return true
}
function equipment(scene){
  const root=new T.Group()
  scene.add(root)
  const shell=new T.MeshBasicMaterial({color:0x080e19})
  const box=(w,h,d,material,y,z)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material)
    mesh.position.set(0,y,z);root.add(mesh);return mesh
  }
  box(1.34,.065,.31,shell,1.492,0)
  const label=document.createElement('canvas')
  label.width=512;label.height=104
  const g=label.getContext('2d')
  g.fillStyle='#061325';g.fillRect(0,0,512,104)
  g.fillStyle='#fff';g.textAlign='center';g.font='italic 900 96px Arial'
  g.fillText('P O L I C E',256,86)
  const mark=new T.Mesh(new T.PlaneGeometry(1.18,.24),new T.MeshBasicMaterial({map:new T.CanvasTexture(label)}))
  mark.rotation.y=Math.PI;mark.position.set(0,.49,-2.47);root.add(mark)
  const spot=radial(2.1)
  const lenses=[-1,1].map(side=>{
    const color=new T.Color(side<0?0x1264ff:0xff0d23)
    const lens=new T.MeshBasicMaterial()
    box(.62,.11,.27,lens,1.57,0).position.x=side*.333
    box(.26,.046,.06,lens,.65,-2.46).position.x=side*.42
    const glow=new T.Sprite(new T.SpriteMaterial({map:spot,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    glow.scale.set(3.7,2.4,1);glow.position.set(side*.46,1.64,0);root.add(glow)
    const pool=new T.Mesh(new T.PlaneGeometry(6,11),new T.MeshBasicMaterial({map:spot,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    pool.rotation.x=-Math.PI/2;pool.position.set(side*1.65,.07,-1.3);root.add(pool)
    return level=>{
      lens.color.copy(color).multiplyScalar(.19+level*8)
      glow.material.opacity=level;pool.material.opacity=level*.9
    }
  })
  root.visible=false
  return (unit,z,pulse)=>{
    root.visible=!!unit
    if(!unit)return
    root.position.set(unit.x,.015,z);root.rotation.y=-unit.angle-unit.rotation
    lenses[0](.14+.86*pulse);lenses[1](1-.86*pulse)
  }
}

export function pursuit(scene){
  const units=[],bars=[equipment(scene),equipment(scene)]
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const state={units,required,escapeGap,escapeSeconds,bustRadius:10,bustSeconds:10}
  function reset(){
    units.length=0
    Object.assign(state,{active:false,hits:0,time:0,escape:0,pinned:0,notice:0,result:'',distance:0,closing:0,pan:0})
  }
  reset()
  function hit(s,c){
    if(state.active||c.reported||state.result&&state.notice>0)return
    c.reported=true
    state.hits++;state.notice=2.7;state.result=''
    if(state.hits<required)return
    state.active=true
    const side=Math.sign(s.x)||-1
    for(let i=0;i<2;i++){
      const d=s.d-32-i*16
      const offset=clamp(s.x-side*fork(s.d)+(i?3.6:-1.8),-9,9)
      units.push({model:1,dir:1,color:new T.Color(0x080e17),mass:2110,d,side,offset,
        x:center(d)+side*fork(d)+offset,speed:clamp(s.forward+3,13,30),angle:tangent(d,side),
        rotation:0,yawRate:0,vx:0,vd:0,spin:0,brake:0,steer:0,dive:0,roll:0,contact:0,lane:2,crossSpeed:0,crossAccel:0})
    }
  }
  function step(s,dt,fleet){
    s.chase=state
    state.notice=Math.max(0,state.notice-dt)
    if(!state.active)return
    state.time+=dt
    state.distance=Infinity
    let gap=Infinity
    for(const [i,c] of units.entries()){
      c.contact=Math.max(0,c.contact-dt)
      c.scrape=Math.max(0,(c.scrape||0)-dt)
      if(medianOpen(c.d)&&s.x*c.side<0){
        c.offset+=2*c.side*fork(c.d)
        c.side*=-1
      }
      const behind=s.d-c.d
      let target=clamp(s.x-Math.sign(s.x)*fork(s.d)+(i?(s.x-c.side*fork(s.d)>0?-3.65:3.65):0),-9,9)
      const bend=Math.abs(tangent(c.d+22,c.side)-tangent(c.d,c.side))
      let desired=clamp(s.forward+(behind-7-i*4)*.55,0,36-i*1.8-Math.min(8,bend*16))
      // Check both the current corridor and the intended merge. Follow
      // slower cars until there is room to change lanes without forcing a gap.
      let nearest=Infinity,obstacle=null
      for(const o of fleet){
        const lead=o.d-c.d
        if(lead< -16||lead>105)continue
        const lane=o.x-center(o.d)-c.side*fork(o.d)
        const closing=c.speed-o.dir*o.speed
        const future=lane+o.dir*(o.crossSpeed||0)*.65
        if(Math.abs(lane-c.offset)>2.75&&Math.abs(future-c.offset)>2.65){
          if(lead<13+Math.max(0,closing)*1.6&&(target-lane)*(c.offset-lane)<=0)target=c.offset
          continue
        }
        if(lead<0||lead>nearest)continue
        nearest=lead;obstacle=o
      }
      if(obstacle){
        const ahead=obstacle.dir*obstacle.speed
        const room=Math.max(0,nearest-9-c.speed*.52)
        desired=Math.min(desired,Math.sqrt(Math.max(0,ahead)**2+12*room),Math.max(0,ahead+(nearest-9-c.speed*1.25)*.64))
        const lane=obstacle.x-center(obstacle.d)-c.side*fork(obstacle.d)
        target=c.offset
        for(const dir of [lane>0?-1:1,lane>0?1:-1]){
          const pass=lane+dir*3.65
          if(Math.abs(pass)>9||fleet.some(a=>{
            if(a===obstacle||Math.abs(a.d-c.d)>95)return false
            const dz=a.d-c.d,after=dz+(a.dir*a.speed-c.speed)*2
            return (Math.min(Math.abs(dz),Math.abs(after))<19||dz*after<0)&&
              Math.abs(a.x-center(a.d)-c.side*fork(a.d)-pass)<3
          }))continue
          target=pass;break
        }
      }
      const turn=steerAcross(c,target-c.offset,false,dt)
      const accel=clamp(((c.contact?0:desired)-c.speed)*1.65,-15,4.6)
      c.speed=Math.max(0,c.speed+accel*dt)
      c.brake=accel< -2?1:0;c.dive+=(-accel*.0015-c.dive)*dt*6
      c.angle=tangent(c.d,c.side)+Math.atan2(turn,Math.max(c.speed,14))
      c.steer=c.crossAccel*2.84/Math.max(80,c.speed*c.speed);c.roll=c.crossAccel*.004
      c.spin=(c.spin-dt*c.speed/.354)%(2*Math.PI)
      c.yawRate-=dt*(c.rotation*11+c.yawRate*5)
      c.rotation+=c.yawRate*dt
      c.vx*=Math.exp(-dt*3.8);c.vd*=Math.exp(-dt*3.8)
      c.offset+=(turn+c.vx)*dt
      c.d+=dt*(c.speed*Math.cos(c.angle)+c.vd)
      c.x=center(c.d)+c.side*fork(c.d)+c.offset
      if(i)patrolContact(c,units[0])
      resolveContact(s,c)
    }
    for(const c of units){
      for(let pass=0;pass<3;pass++){
        let blocked=false
        for(const o of fleet)if(keepClear(c,o))blocked=true
        if(!blocked)break
      }
      const behind=s.d-c.d
      const dx=c.x-center(s.d)-s.x,dist=Math.hypot(dx,s.d-c.d)
      gap=Math.min(gap,s.d-c.d)
      if(dist<state.distance){
        state.distance=dist;state.closing=c.speed-s.forward
        state.pan=clamp((dx*Math.cos(s.yaw)+behind*Math.sin(s.yaw))/Math.max(8,dist),-1,1)
      }
    }
    state.gap=gap
    state.escape=gap>=escapeGap?state.escape+dt:0
    state.pinned=state.distance<=state.bustRadius?state.pinned+dt:0
    if(state.escape+1e-8>=escapeSeconds||state.pinned+1e-8>=state.bustSeconds){
      const caught=state.pinned+1e-8>=state.bustSeconds
      reset()
      state.notice=3.4;state.result=caught?'BUSTED':'ESCAPED'
    }
  }
  function show(s){
    const pulse=state.pulse=reduced?.5:.5+.5*Math.sin(state.time*13)
    for(let i=0;i<bars.length;i++){
      const unit=units[i]
      bars[i](unit&&Math.abs(s.d-unit.d)<310?unit:null,unit?s.d-unit.d:0,i?1-pulse:pulse)
    }
  }
  return {units,reset,hit,step,show,state}
}
