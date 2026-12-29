// Planar rigid bodies. Positive yaw rotates the nose towards increasing x.
// The normal impulse uses each body's effective mass at the contact point.
import {clamp,center} from './world'
export function resolveContact(s,c){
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
  // Midpoint of the overlapping interval on the tangent. Glancing contacts
  // have longer moment arms, so a clipped bumper turns more than a door.
  const tx=nz,tz=-nx,along=x*tx+z*tz,A=extA(tx,tz),B=extB(tx,tz)
  const mid=(Math.max(along-A,-B)+Math.min(along+A,B))*.5
  const na=extA(nx,nz),nb=extB(nx,nz)
  const ax=tx*(mid-along)-nx*na,az=tz*(mid-along)-nz*na
  const bx=tx*mid+nx*nb,bz=tz*mid+nz*nb
  const ma=1620,mb=c.mass,ia=2480,ib=mb*1.78
  const correction=Math.max(0,depth-.007)*.62
  const move=correction*mb/(ma+mb)
  const old=center(s.d)
  s.d+=move*nz;s.x+=move*nx+old-center(s.d)
  c.offset-=(correction-move)*nx;c.x-=(correction-move)*nx;c.d-=(correction-move)*nz
  const dx=s.forward*a+s.sideSpeed*b+s.omega*az-(c.dir*c.speed*Math.sin(c.angle)+c.vx+c.yawRate*bz)
  const dz=s.forward*b-s.sideSpeed*a-s.omega*ax-(c.dir*c.speed*Math.cos(c.angle)+c.vd-c.yawRate*bx)
  const closing=-(dx*nx+dz*nz)
  if(closing<=0)return
  const inverse=(i,j)=>1/ma+1/mb+(az*i-ax*j)**2/ia+(bz*i-bx*j)**2/ib
  const normal=closing*(closing>2?1.13:1)/inverse(nx,nz)
  const friction=clamp(-(dx*tx+dz*tz)/inverse(tx,tz),-.29*normal,.29*normal)
  const fx=normal*nx+friction*tx,fz=normal*nz+friction*tz
  s.forward=clamp(s.forward+(a*fx+b*fz)/ma,-11,77)
  s.sideSpeed+=(b*fx-a*fz)/ma
  s.omega=clamp(s.omega+(az*fx-ax*fz)/ia,-1.85,1.85)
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
    if(c.dir<0||closing>9)c.goal=clamp(Math.round(c.lane)-c.dir*Math.sign(nx||1),0,5)
    return true
  }
}
