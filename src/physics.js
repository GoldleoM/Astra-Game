import {fork,road,tangent,curb,nearestPole,fallen,medianOpen} from './streets'
import {route,center,clamp,heading,curve,grade,height,sin,cos,max,min,abs} from './world'

const mass=1620, inertia=2480, g=9.81
const wheelbase=2.7, track=1.72
const smooth=(x,y,k,dt)=>y+(x-y)*Math.exp(-k*dt)
const sq=x=>x*x
export function chassis(){
  return {
    forward:0,sideSpeed:0,omega:0,slip:0,roll:0,bodyPitch:0,heave:0,
    rollRate:0,pitchRate:0,heaveRate:0,ax:0,ay:0,drifting:0,driftMetres:0,slideHold:0,
    driftTotal:0,driftTime:0,steerAngle:0,assist:.15,sensitivity:1,
    wheels:[-1,1].flatMap(front=>[-1,1].map(side=>({
      x:side*track/2,z:front*wheelbase/2,front:front<0,spin:0,angle:0,
      compression:0,rate:0,load:0,slip:0,steer:0,release:0,slipAngle:0,radius:front<0?.323:.357
    })))
  }
}
// Four contact patches with dynamic normal loads. Longitudinal slip and lateral
// cornering compete for the same grip. Yaw follows the sum of moments at the axle.
export function stepChassis(s,dt,input,acc,handbrake){
  const v=s.forward,vs=s.sideSpeed
  const city=route===3
  const branch=city&&fork(s.d)>5?Math.sign(s.x):0
  const direction=city?tangent(s.d,branch):heading(s.d)
  const relative=s.yaw-direction,k=city?(tangent(s.d+1,branch)-tangent(s.d-1,branch))*.5:curve(s.d)
  const surfaceHeight=curb
  // A center sample used to lift the entire rigid body before the rear
  // axle reached a curb. Let the four contact patches set ride height.
  let averageHeight=0
  for(const w of s.wheels){
    const a=city?s.yaw:relative
    const at=s.d-w.z*cos(a)-w.x*sin(a)
    w.pos=s.x+w.x*cos(a)-w.z*sin(a)+(city?center(s.d)-center(at):0)
    w.at=at
    w.surfaceHeight=surfaceHeight(at,w.pos)
    averageHeight+=w.surfaceHeight*.25
  }
  // Filter the common vertical step just once. Suspension travel below
  // should only include differences between the four contact points.
  s.groundY=smooth(s.groundY,averageHeight,city?12:17,dt)
  const lock=(.101+.428/(1+sq(v/14)))*s.sensitivity
  const help=s.reverse?0:s.assist*(k*wheelbase+clamp(-relative*.26,-.07,.07))
  s.steerAngle=smooth(s.steerAngle,s.steer*lock+help,26,dt)
  let fx=0,fz=0,torque=0,weight=0,pitchMoment=0,rollMoment=0
  const onGround=!s.air
  const skid=handbrake&&v>5
  const correcting=s.steer*s.slip>.013
  s.slideHold=skid?.68:max(0,s.slideHold-dt*(correcting||s.braking>.15?3.8:1))
  const driftEase=clamp(s.slideHold/.68,0,1)
  const hr=height(s.d),slope=grade(s.d)
  let worstGrip=1
  for(const w of s.wheels){
    const rear=!w.front
    const {at,pos}=w,ds=at-s.d
    const shoulder=city?0:clamp((abs(pos)-3.53)*1.1,0,1)
    const seam=Math.exp(-Math.pow(((at+4)%37-18.5)*2.35,2))
    const patch=clamp(w.surfaceHeight-averageHeight,-.105,.105)
    if(city&&abs(patch)>.083&&v>1)s.curbPulse=max(s.curbPulse,.65)
    const texture=(.004+.021*shoulder)*sin(at*2.8+w.x*.85)+.021*seam+.011*sin(at*.72+w.x*.45)+.008*sin(at*1.34+w.x*.32)
    const surface=patch+height(at)-hr-slope*ds+texture*(city?.065:.48)
    const target=onGround?surface-s.heave-w.x*s.roll+w.z*s.bodyPitch:-.079
    w.rate+=((target-w.compression)*3120-w.rate*86)*dt
    w.compression=clamp(w.compression+w.rate*dt,-.093,.1)
    w.shoulder=shoulder
  }
  // Compute the coupled axle loads only after both wheels have moved.
  // Spring, damper and stabilizer forces also drive the body moments below.
  for(const w of s.wheels){
    const rear=!w.front,shoulder=w.shoulder
    const opposite=s.wheels[(w.front?0:2)+(w.x<0?1:0)]
    const antiRoll=(w.compression-opposite.compression)*(rear?10500:13900)
    const staticLoad=mass*g*(rear?.276:.224)
    const damper=clamp(w.rate*(w.rate>0?2870:3960),-3100,3300)
    const spring=w.compression*(rear?60300:55200)+antiRoll+damper
    const aero=v*v*(rear?.246:.18)
    const load=staticLoad+spring+aero
    w.load=onGround?clamp(load,0,11200):0
    const vertical=w.load-staticLoad
    pitchMoment-=vertical*w.z
    rollMoment+=vertical*w.x
    w.steer=w.front?s.steerAngle*(1+w.x*s.steerAngle/wheelbase):0
    const a=cos(w.steer),b=sin(w.steer)
    const vz=v-w.x*s.omega,vx=vs-w.z*s.omega
    const along=a*vz+b*vx,across=a*vx-b*vz
    const demandAngle=Math.atan2(across,max(3.2,abs(along)))
    w.slipAngle=smooth(w.slipAngle,demandAngle,clamp(abs(along)/.42,23,100),dt)
    const angle=w.slipAngle
    const loose=skid&&rear
    // Lateral grip peaks, then falls as the contact patch starts to slide.
    // Release the rear gradually so the driver has time to countersteer.
    const slide=clamp((abs(angle)-.115)/.24,0,1)
    w.release=smooth(w.release,loose?1:rear?max(slide,driftEase):slide,loose?23:slide>w.release?14:rear?4.8:10,dt)
    const launch=rear?1-.19*s.pedal*clamp(1-v/14,0,1):1
    const grip=(rear?1.27:1.34)*(city?.935:.89)*(1-.49*shoulder)*launch*
      (loose?.28:1-w.release*(rear?.27+.18*driftEase:.16))*(1+.24*s.braking)
    worstGrip=min(worstGrip,grip)
    const limit=w.load*grip*clamp(1-.085*(w.load/staticLoad-1),.85,1.09)
    const rearBias=.655-.12*clamp(abs(s.slip)*3,0,1)
    const drive=max(acc,0)*mass*(rear?rearBias:1-rearBias)*.5
    const stop=max(-acc,0)*mass*(rear?.208:.292)
    const requested=drive-stop
    const needed=clamp(requested/max(1,limit),-1,1)
    const targetSpin=loose?0:(along+abs(along)*.105*needed+max(0,requested-limit)*.002)/w.radius
    w.spin=smooth(w.spin,onGround?targetSpin:w.spin+(s.throttle?1:0)*dt*12,loose?25:41,dt)
    w.angle=(w.angle-w.spin*dt)%(2*Math.PI)
    const slipRatio=(w.spin*w.radius-along)/max(abs(along),4)
    const traction=loose?-limit*.52:clamp(requested+limit*clamp((slipRatio-.105*needed)*1.14,-.25,.25),-limit,limit)
    const steerForce=-limit*Math.tanh(angle*(rear?12.4:11.6))
    const lateral=steerForce*Math.sqrt(max(.21,1-.79*sq(traction/max(limit,1))))
    const F=a*traction-b*lateral,S=b*traction+a*lateral
    fx+=S;fz+=F;torque-=w.z*S+w.x*F
    weight+=w.load
    w.slip=abs(slipRatio)+abs(angle)
  }
  s.grip=worstGrip
  const dx=fx/mass,dz=fz/mass
  s.ax=smooth(s.ax,dz,9,dt);s.ay=smooth(s.ay,dx,9,dt)
  if(onGround){
    const rotDamping=skid?1.8:1.15+s.assist*1.8
    // Torque vectoring aids keyboard turn-in and countersteer without tracking the road.
    const demand=s.steer*clamp(v*.12,-.72,.49+4/max(10,v))*s.sensitivity
    const vector=(demand-s.omega)*(skid?1.4:abs(input)>0?4.3:2.95)
    s.omega+=dt*(torque/inertia-s.omega*rotDamping+vector)
    s.omega=clamp(s.omega,-1.24,1.24)
    s.yaw+=s.omega*dt
    const u=v+dt*(dz+vs*s.omega-g*slope)
    s.forward=s.reverse?clamp(u,-11,0):max(0,u)
    s.sideSpeed+=dt*(dx-v*s.omega)
    if(!skid)s.sideSpeed*=Math.exp(-dt*min(3.3,abs(v)*.073)*(1-.67*s.wheels[2].release))
    // A bounded arcade slide lets the driver catch oversteer with opposite lock.
    const limit=.63*abs(s.forward)
    s.sideSpeed=clamp(s.sideSpeed,-limit,limit)
    if(abs(s.forward)<1){
      s.omega*=Math.exp(-dt*10)
      s.sideSpeed*=Math.exp(-dt*16)
      if(!s.throttle&&abs(s.forward)<.4)s.forward=0
    }
    if(abs(s.sideSpeed)>3.5&&!skid&&!s.reverse){
      const recovery=-Math.atan2(s.sideSpeed,max(1,s.forward))
      s.omega-=dt*recovery*(3.5-2.45*driftEase)
    }
  }else{
    s.omega=smooth(s.omega,0,2.8,dt)
    s.yaw+=dt*s.omega
    s.forward=max(0,v-.42*dt)
  }
  s.speed=Math.hypot(s.forward,s.sideSpeed)
  if(s.speed>77){s.forward*=77/s.speed;s.sideSpeed*=77/s.speed;s.speed=77}
  s.slip=Math.atan2(s.sideSpeed,max(2,abs(s.forward)))
  const drift=onGround&&s.speed>8&&abs(s.slip)>.092
  if(drift){
    s.drifting=.48;s.driftMetres+=s.speed*dt
    // Award charge during the slide, never during the HUD's grace period.
    s.boost=min(2,s.boost+dt*min(.24,.12+.5*abs(s.slip)))
  }else if(s.drifting>0){
    s.drifting=max(0,s.drifting-dt)
    if(!s.drifting){s.driftTotal=s.driftMetres;s.driftMetres=0;s.driftTime=1.38}
  }
  s.driftTime=max(0,s.driftTime-dt)
  const relativeAngle=clamp(s.yaw-heading(s.d),-1.31,1.31)
  s.lateral=s.forward*sin(relativeAngle)+s.sideSpeed*cos(relativeAngle)
  const forward=s.forward*cos(relativeAngle)-s.sideSpeed*sin(relativeAngle)
  if(city){
    const old=center(s.d)
    s.d+=(s.forward*cos(s.yaw)-s.sideSpeed*sin(s.yaw))*dt
    s.x+=dt*(s.forward*sin(s.yaw)+s.sideSpeed*cos(s.yaw))+old-center(s.d)
    const pole=nearestPole(s.d+1.1),side=s.x<0?-1:1,id=side+'@'+pole
    const dx=center(pole)+side*(road+.41+fork(pole))-center(s.d)-s.x,dz=pole-s.d
    if(abs(dx*cos(s.yaw)-dz*sin(s.yaw))<1.08&&abs(dx*sin(s.yaw)+dz*cos(s.yaw))<2.38&&!fallen.has(id)){
      fallen.set(id,0)
      s.hit=clamp(abs(v)*.047,.18,1);s.forward*=.78
      s.omega-=side*min(.41,abs(v)*.013)
      s.sideSpeed-=side*min(2,abs(v)*.085)
      s.rollRate+=side*.46
    }
  }else{
    s.d+=forward*dt*cos(heading(s.d))/max(.8,1-s.x*k)
    s.x+=s.lateral*dt
  }
  // Resolve contact in the surface frame. Keep the along-wall component.
  const side=s.x?Math.sign(s.x):1
  const outer=city?fork(s.d)+road+3.2:6.08
  const inner=city&&!medianOpen(s.d)?max(0,fork(s.d)-road+.95):0
  const inside=abs(s.x)<inner
  if(abs(s.x)>outer||inside){
    const normal=inside?-side:side
    const face=city?tangent(s.d,side):heading(s.d)
    const delta=s.yaw-face
    const hit=max(0,normal*(s.forward*sin(delta)+s.sideSpeed*cos(delta)))
    s.x=side*(inside?inner:outer)
    if(hit>2.3&&!s.hit){
      s.hit=clamp(hit/12,.24,1);s.rollRate+=normal*.32
    }
    const u=s.forward-1.07*hit*normal*sin(delta)-Math.sign(s.forward)*dt*(1.2+hit*.38)
    s.forward=s.reverse?min(0,u):max(0,u)
    s.sideSpeed-=normal*1.07*hit*cos(delta)
    if(hit>0)s.omega-=normal*min(1.2,hit*.36)*min(1,dt*18)
    if(normal*delta>.01)s.yaw-=normal*min(abs(delta),dt*(.41+hit*.055))
  }
  // The center of mass sits above the roll and pitch axes. Forces applied
  // through the tires squat the rear under power and dive the nose on braking.
  const integrate=(key,rate,force,inertia,damping,travel)=>{
    s[rate]+=dt*(force/inertia-damping*s[rate])
    s[key]=clamp(s[key]+s[rate]*dt,-travel,travel)
    if(abs(s[key])===travel&&s[key]*s[rate]>0)s[rate]=0
  }
  integrate('roll','rollRate',rollMoment+fx*.29,765,14,.055)
  integrate('bodyPitch','pitchRate',pitchMoment+mass*s.ax*.31,2030,15,.032)
  integrate('heave','heaveRate',weight-mass*g-v*v*.852,mass,16,.038)
  s.speed=Math.hypot(s.forward,s.sideSpeed)
}
