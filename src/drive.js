import * as T from 'three'
import {chassis,stepChassis} from './physics'
import {heading,point,grade,height,cos,sin,clamp,abs,PI,min,max,route} from './world'
import {fork,road,medianOpen} from './streets'
export const initial=()=>({...chassis(),d:0,speed:0,x:route===3?-fork(0)-1.8:0,steer:0,lateral:0,yaw:heading(0),gear:1,rpm:.12,
  pitch:0,bounce:0,alt:0,vy:0,air:0,impact:0,hit:0,crashPulse:0,crashSide:0,grip:1,boost:1,brake:false,pace:0,
  reverse:false,reverseHold:0,snow:true,slow:true,throttle:false,boosting:false,curbPulse:0,groundY:0,shift:0,pedal:0,braking:0})
export const slowFactor=s=>s.air>0&&s.slow?.41:1
export function advance(s,keys,dt,pad={}){
  const key=k=>keys.has(k)
  const damp=(a,b,k)=>T.MathUtils.damp(a,b,k,dt)
  const steer=Number(key('KeyD')||key('ArrowRight'))-Number(key('KeyA')||key('ArrowLeft'))||(pad.steer||0)
  const request=key('KeyW')||key('ArrowUp')?1:pad.gas||0,brake=key('KeyS')||key('ArrowDown')?1:pad.brake||0,skid=key('Space')||!!pad.skid
  const held=key('ShiftLeft')||key('ShiftRight')||!!pad.boost
  if(!held||s.boost>.32)s.empty=false
  if(s.boost<.001)s.empty=true
  const boost=held&&!s.empty&&s.forward>2&&!brake&&!skid
  const limit=boost?0:s.pace/3.6
  const gentle=limit>0&&!s.reverse&&request>0&&!skid
  const target=limit*request
  const gas=gentle?clamp((target-s.speed)*.19+.064,0,limit<6?.22:.35):request
  s.reverseHold=brake>.08&&s.forward<.28&&!gas&&!skid?s.reverseHold+dt:0
  if(s.reverseHold>.26)s.reverse=true
  if(s.forward>=-.12&&!brake)s.reverse=false
  s.boosting=boost
  s.pedal=s.reverse?brake:boost?1:gas;s.braking=s.reverse?gas:brake
  s.throttle=s.pedal>.02;s.brake=s.braking>.045||skid
  // Passive recharge fills the first tank. Only live tire slip can bank more.
  if(boost)s.boost=max(0,s.boost-dt*.27)
  else if(s.boost<1)s.boost=min(1,s.boost+dt*.067)
  s.steer=damp(s.steer,steer,steer?16:22)
  const shoulder=route===3?0:clamp((abs(s.x)-3.76)/.85,0,1)
  s.grip=skid?.36:1-shoulder*.45
  const speeds=[0,15,25,35,44,53,68,80]
  const oldGear=s.gear
  if(s.speed>speeds[s.gear]&&s.gear<7)s.gear++
  if(s.gear>1&&s.speed<speeds[s.gear-1]-3)s.gear--
  const rpm=clamp(.125+.84*s.speed/speeds[s.gear],.115,1)
  s.rpm=damp(s.rpm,rpm,15)
  s.shift=oldGear!==s.gear?.107:max(0,(s.shift||0)-dt)
  const power=(gentle?gas:gas*(.46+.54*gas))*(11.65-.085*s.speed)*(s.shift>.042?.16:1)*(.88+.12*sin(PI*rpm))
  const drag=.65+.00155*s.speed*s.speed+shoulder*8+s.steer*s.steer*1.35
  const backing=gas||skid?12:brake?-brake*6.4+min(4.2,s.speed*.32):2.6
  const acc=s.reverse?backing:(brake?-22*Math.pow(brake,.84):skid?-3.5:gentle?clamp((target-s.speed)*1.9,-3.6,limit<6?1.72:3.1)+drag:power+(boost?11:0))-drag
  stepChassis(s,dt,steer,acc,skid)

  s.hit=max(0,s.hit-dt*2.7);s.impact=max(0,s.impact-dt*2.5)
  s.curbPulse=max(0,s.curbPulse-dt*3.8)
  s.bounce=-.068*s.impact*Math.cos((1-s.impact)*10)
}

// Use an independent, damped chase boom. Distances stay local even when
// the renderer shifts its origin on long runs.
export function cameraRig(camera,car,lights){
  const channels={}
  return (s,mode,dt,view)=>{
    const d=s.d,rot=heading(d)
    function spring(key,target,hz,damping=.81){
      let c=channels[key]
      if(!c||!d)c=channels[key]={value:target,v:0}
      let left=dt
      while(left>0){
        const step=min(left,1/120)
        c.v+=((target-c.value)*hz*hz-2*damping*hz*c.v)*step
        c.value+=c.v*step
        left-=step
      }
      return c.value
    }
    car.position.copy(point(d,s.x,s.alt+.018+s.groundY));car.position.z+=d
    car.rotation.set(grade(d)+s.pitch,-s.yaw,0,'YXZ')
    lights.value.set(car.position.x,car.position.z,sin(s.yaw),-cos(s.yaw))
    const angle=view.rear?PI:view.yaw
    const manual=min(1,(abs(angle)+abs(view.pitch))*2.6)
    const hood=mode===2
    car.visible=!hood
    const portrait=max(0,1.38-camera.aspect)
    const phone=typeof matchMedia!=='undefined'&&matchMedia('(pointer:coarse)').matches
    // Stay close to the body in a slide. A critically damped boom settles
    // without swinging back past center after a steering correction.
    const close=mode===0
    const travel=s.yaw+(s.reverse?0:s.slip*(close?.55:.84))
    const yaw=spring('yaw',travel,close?13:10,1)
    const pull=spring('pull',s.boosting?1:0,8)
    const lens=spring('lens',min(1,s.speed/68)**1.27,6)
    const surge=spring('surge',clamp(s.ax*.028,-.27,.32),8.4,.91)
    const sway=spring('sway',clamp(-s.ay*.014-s.lateral*.011,-.25,.25),8.5,1)*(1-manual)
    const lift=spring('lift',s.groundY+s.heave*.32,24,1)
    const wide=phone&&camera.aspect>1.65
    const radius=max(5.08,(mode===1?9.35:6.02)+portrait*3.2+pull*.24-.39*lens+surge+view.zoom+(phone?(wide?.48:.86):0))
    const closePolice=s.chase?.active&&!view.rear?clamp((13-s.chase.distance)/6,0,1):0
    const back=hood?-1.23:(radius-.76*closePolice)*cos(view.pitch)
    const up=hood?1.21:(mode===1?3.54:1.68)+portrait*.83+.19*lens+radius*sin(view.pitch)
    const theta=hood?s.yaw:yaw+angle
    const ahead=hood?0:clamp((travel-yaw)*.18,-.032,.032)*(1-manual)
    camera.position.copy(car.position)
    camera.position.x+=-sin(theta)*back+cos(theta)*sway
    camera.position.z+=cos(theta)*back+sin(theta)*sway
    camera.position.y+=up-grade(d)*back*cos(angle)+(hood?s.heave:lift-s.groundY)
    // Shorten the boom against the shopfronts while orbiting.
    if(route===3&&!hood){
      const q=camera.position.clone()
      let clearance=1
      for(let i=1;i<=14;i++){
        const pos=car.position.clone().lerp(q,i/14),at=d-pos.z
        const dist=abs(pos.x-point(at).x)-fork(at)
        const median=fork(at)-road
        if(dist>road+3.8||(!medianOpen(at)&&median>4&&abs(pos.x-point(at).x)<median*.72+.3)){
          clearance=max(.52,(i-1)/14)
          break
        }
      }
      const fraction=spring('clearance',clearance,26,1)
      camera.position.x=car.position.x+(q.x-car.position.x)*fraction
      camera.position.z=car.position.z+(q.z-car.position.z)*fraction
      camera.position.y=car.position.y+up*.52+(q.y-car.position.y-up*.52)*fraction
    }
    camera.position.y=max(height(d-camera.position.z)+.49,camera.position.y)
    const look=hood?s.yaw+angle:theta+ahead-sway*.085
    camera.fov=hood?66+16*lens+7*pull:49+(close?12:16)*lens+4*pull+portrait*13
    // On long phone screens keep the horizontal framing stable when the
    // browser bars disappear, including during boost and in hood view.
    if(wide){
      const halfWidth=hood?1.02+.13*lens+.04*pull:.83+(close?.16:.19)*lens+.05*pull
      camera.fov=2*Math.atan(halfWidth/camera.aspect)*180/PI
    }
    camera.updateProjectionMatrix()
    const slope=(.78*grade(d)+.22*grade(d+12))*cos(angle)
    let tilt=hood?.035:mode===1?.174:.068
    if(wide&&!hood){
      const lowerEdge=Math.atan2((close?1.68:3.54)+.19*lens,Math.max(1,radius-closePolice*.76-2.37))
      tilt=max(tilt,lowerEdge-.79*camera.fov*PI/360)
    }
    const roll=spring('roll',s.roll,7.2,1)*.056
    const pitch=spring('pitch',s.bodyPitch,7.6)*.16
    camera.rotation.set(slope-tilt-view.pitch*.965+pitch,-look,hood?s.roll*.72:roll,'YXZ')
  }
}
