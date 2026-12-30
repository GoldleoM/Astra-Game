// Planar rigid bodies. Positive yaw rotates the nose towards increasing x.
// The normal impulse uses each body's effective mass at the contact point.
import {clamp,center} from './world.js'
export function resolveContact(s,c,ma=1620){
  const x=center(s.d)+s.x-c.x,z=s.d-c.d
  if(Math.abs(x)>5.5||Math.abs(z)>5.5)return
  const a=Math.sin(s.yaw),b=Math.cos(s.yaw)
  const u=Math.sin(c.angle+c.rotation),v=Math.cos(c.angle+c.rotation)
  const width=c.model===1?.982:.922,length=c.model===2?2.38:2.435
  const extA=(i,j)=>Math.abs(i*b-j*a)+2.37*Math.abs(i*a+j*b)
  const extB=(i,j)=>width*Math.abs(i*v-j*u)+length*Math.abs(i*u+j*v)
  let depth=Infinity,nx,nz
  for(const [i,j] of [[b,-a],[a,b],[v,-u],[u,v]]){
    const sep=x*i+z*j,overlap=extA(i,j)+extB(i,j)-Math.abs(sep)
    if(overlap<=0)return
    if(overlap<depth){depth=overlap;const side=sep<0?-1:1;nx=i*side;nz=j*side}
  }
  // Clip the incident corner against the reference face. Using the whole
  // projected silhouette puts an angled bumper impact near the door instead.
  const tx=nz,tz=-nx,along=x*tx+z*tz,A=extA(tx,tz),B=extB(tx,tz)
  const lo=Math.max(along-A,-B),hi=Math.min(along+A,B)
  let mid=(lo+hi)*.5
  function clip(sin,cos,w,l,sign,offset){
    const right=nx*cos-nz*sin,front=nx*sin+nz*cos
    const tilt=Math.min(Math.abs(right),Math.abs(front))
    if(tilt<.0001)return
    const corner=offset+sign*(Math.sign(right)*w*front-Math.sign(front)*l*right)
    // As the faces become parallel the contact patch widens continuously.
    const weight=Math.min(1,tilt*Math.min(w,l)/(.028+depth*.5))
    mid+=weight*(clamp(corner,lo,hi)-mid)
  }
  clip(a,b,1,2.37,-1,along)
  clip(u,v,width,length,1,0)
  const na=extA(nx,nz),nb=extB(nx,nz)
  const ax=tx*(mid-along)-nx*na,az=tz*(mid-along)-nz*na
  const bx=tx*mid+nx*nb,bz=tz*mid+nz*nb
  const mb=c.mass,ia=ma*(2480/1620),ib=mb*(width*width+length*length)*.265
  // A sustained bumper scrape should separate the bodies while preserving
  // tangential speed and steering input. Only the first hit gets full friction.
  const sliding=c.scrape>0
  c.scrape=.32
  const correction=depth+(sliding?.012:.025)
  const move=correction*(sliding?.18:mb/(ma+mb))
  const old=center(s.d)
  s.d+=move*nz;s.x+=move*nx+old-center(s.d)
  const oldD=c.d
  c.x-=(correction-move)*nx;c.d-=(correction-move)*nz
  c.offset+=center(oldD)-center(c.d)-(correction-move)*nx
  const dx=s.forward*a+s.sideSpeed*b+s.omega*az-(c.dir*c.speed*Math.sin(c.angle)+c.vx+c.yawRate*bz)
  const dz=s.forward*b-s.sideSpeed*a-s.omega*ax-(c.dir*c.speed*Math.cos(c.angle)+c.vd-c.yawRate*bx)
  const closing=-(dx*nx+dz*nz)
  if(closing<=0)return
  // Solve the coupled normal and tangential impulses at the contact point.
  // For sliding contact solve again on the Coulomb friction boundary.
  const an=az*nx-ax*nz,bn=bz*nx-bx*nz,at=az*tx-ax*tz,bt=bz*tx-bx*tz
  const inv=1/ma+1/mb,nn=inv+an*an/ia+bn*bn/ib,tt=inv+at*at/ia+bt*bt/ib
  const nt=an*at/ia+bn*bt/ib
  const rebound=closing+(sliding?0:Math.min(3.8,Math.max(0,closing-1.3)*.21))
  const tangent=dx*tx+dz*tz,mu=sliding?.018:.16
  let friction=(-tangent*nn-nt*rebound)/(nn*tt-nt*nt)
  let normal=(rebound-nt*friction)/nn
  if(Math.abs(friction)>mu*normal){
    const ratio=mu*Math.sign(friction)
    normal=rebound/(nn+ratio*nt)
    friction=normal*ratio
  }
  const fx=normal*nx+friction*tx,fz=normal*nz+friction*tz
  s.forward=clamp(s.forward+(a*fx+b*fz)/ma,-11,77)
  s.sideSpeed+=(b*fx-a*fz)/ma
  s.omega=clamp(s.omega+(az*fx-ax*fz)/ia*(sliding?.22:1),-1.85,1.85)
  s.rollRate+=clamp((b*fx-a*fz)/ma*.022,-.33,.33)
  s.pitchRate+=clamp((a*fx+b*fz)/ma*.014,-.22,.22)
  s.speed=Math.hypot(s.forward,s.sideSpeed)
  const advance=c.dir*(Math.sin(c.angle)*fx+Math.cos(c.angle)*fz)/mb
  const change=clamp(c.speed-advance,0,68)-c.speed
  c.speed+=change
  c.vx-=fx/mb+c.dir*change*Math.sin(c.angle)
  c.vd-=fz/mb+c.dir*change*Math.cos(c.angle)
  c.yawRate=clamp(c.yawRate-(bz*fx-bx*fz)/ib,-3.5,3.5)
  if(closing>1.5){
    s.hit=Math.max(s.hit,Math.min(1,closing/17))
    const pulse=Math.min(1,Math.sqrt(normal/12400))
    if(pulse>s.crashPulse){
      s.crashPulse=pulse
      s.crashSide=clamp((ax*b-az*a)*1.1,-1,1)
    }
    c.contact=Math.min(1.3,.21+closing*.028)
    c.dive=clamp(advance*.003,-.036,.036)
    if(!sliding&&(c.dir<0||closing>5)){
      const side=Math.sign((x*v-z*u)||nx*v-nz*u||1)
      c.goal=clamp(Math.round(c.lane)-c.dir*side,0,5)
      c.timer=2.4
    }
    return true
  }
}

// Express an NPC's velocity in its body frame for the same two-body solver.
// Keep third-party impacts separate from driver rumble and collision counts.
export function patrolContact(unit,other){
  if(Math.abs(unit.d-other.d)>5.5||Math.abs(unit.x-other.x)>5.5)return false
  const yaw=unit.angle+unit.rotation,sin=Math.sin(yaw),cos=Math.cos(yaw)
  const vx=unit.speed*Math.sin(unit.angle)+unit.vx
  const vd=unit.speed*Math.cos(unit.angle)+unit.vd
  const body={d:unit.d,x:unit.x-center(unit.d),yaw,omega:unit.yawRate,
    forward:vx*sin+vd*cos,sideSpeed:vx*cos-vd*sin,
    rollRate:0,pitchRate:0,hit:0,crashPulse:0}
  const hit=resolveContact(body,other,unit.mass)
  unit.offset+=body.x+center(unit.d)-unit.x
  unit.d=body.d;unit.x=body.x+center(body.d)
  if(!hit)return false
  unit.speed=Math.max(0,body.forward)
  unit.vx=body.forward*sin+body.sideSpeed*cos-unit.speed*Math.sin(unit.angle)
  unit.vd=body.forward*cos-body.sideSpeed*sin-unit.speed*Math.cos(unit.angle)
  unit.yawRate=body.omega
  unit.contact=.21+body.hit*.76
  unit.dive=clamp(body.pitchRate*.17,-.038,.038)
  return true
}

// Lateral motion in metres. Ease off the steering as the remaining offset
// approaches the stopping distance. Limit both lateral grip and its rate of change.
export function steerAcross(c,error,urgent,dt,racing=false){
  const grip=racing?12:urgent?7.4:c.fast?4.9:3.25
  const jerk=racing?66:urgent?31:14
  const speed=Math.min(c.speed*.24,racing?6.4:urgent?3.85:c.fast?3.15:2.38)
  const target=clamp(error*(urgent?3.2:2.35),-speed,speed)
  const accel=clamp((target-c.crossSpeed)*6.7,-grip,grip)
  c.crossAccel+=clamp(accel-c.crossAccel,-jerk*dt,jerk*dt)
  c.crossSpeed=clamp(c.crossSpeed+c.crossAccel*dt,-c.speed*.28,c.speed*.28)
  if(Math.abs(error)<.009&&Math.abs(c.crossSpeed)<.035){
    c.crossSpeed=c.crossAccel=0
  }
  return c.crossSpeed
}
