import {clamp,center} from './world.js'
import {fork,tangent} from './streets.js'
import {steerAcross,resolveContact,patrolContact} from './contact.js'

const names=['KAI','NOVA','JUNO','RIO']
const paints=['#65fb42','#b046fa','#ffe126','#148bff']
export const lanes=[3,1,4,0]
const lateral=(d,lane)=>-fork(d)-9+lane*3.6

export function cpuDriver(slot,level){
  const lane=lanes[slot],angle=tangent(0,-1)
  return {slot,name:names[slot],color:paints[slot],cpu:true,skill:[.92,.55,1,.73][slot],
    difficulty:level,dir:1,mass:1620,model:2,lane,goal:lane,d:0,x:center(0)+lateral(0,lane),
    angle,yaw:angle,rotation:0,offset:0,speed:0,vd:0,vx:0,yawRate:0,contact:0,scrape:0,
    crossSpeed:0,crossAccel:0,roll:0,pitch:0,steer:0,y:0,boost:1,boosting:false,timer:0,
    fast:true,nextBurst:[84,157,206,115][slot],finished:false}
}

// Drivers scan ahead in lane coordinates, including changing lanes on curves.
// They have independent pace, reaction, passing and nitro decisions.
function drive(c,s,group,fleet,time,dt,length){
  const {skill,difficulty,slot}=c
  if(time<.08+.52*(1-skill)+slot*.022)return
  c.timer-=dt
  c.contact=Math.max(0,c.contact-dt)
  c.scrape=Math.max(0,c.scrape-dt)
  const angle=tangent(c.d,-1)
  const bend=Math.abs(tangent(c.d+39,-1)-angle)
  const maxSpeed=(38+skill*9)*difficulty
  const pace=maxSpeed*(1-Math.min(.21,bend*(.31-.12*skill)))
  let target=pace
  const blocked=lane=>{
    const unsafe=(d,x)=>d-c.d> -12&&d-c.d<48&&Math.abs(x-lateral(d,lane))<2.75
    if(unsafe(s.d,s.x))return true
    for(const o of group)if(o!==c&&unsafe(o.d,o.x-center(o.d)))return true
    for(const o of fleet)if(o.dir===1&&unsafe(o.d,o.x-center(o.d)))return true
    return false
  }
  let gap=Infinity,lead=0
  const watch=(d,x,speed)=>{
    const ahead=d-c.d
    if(ahead<0||ahead>72||ahead>=gap)return
    if(Math.abs(x-lateral(d,c.lane)-c.offset)<2.4){
      gap=ahead;lead=speed
    }
  }
  watch(s.d,s.x,s.speed)
  for(const o of group)if(o!==c)watch(o.d,o.x-center(o.d),o.speed)
  for(const o of fleet)if(o.dir===1)watch(o.d,o.x-center(o.d),o.speed)
  if(gap<14+Math.max(0,c.speed-lead)*(1.45+skill)&&lead<pace+3){
    if(c.timer<=0&&Math.abs(c.goal-c.lane)<.16){
      const dir=slot%2?1:-1
      for(const next of [c.goal+dir,c.goal-dir]){
        if(next<0||next>5||blocked(next))continue
        c.goal=next;c.timer=2.4-skill
        break
      }
    }
    target=Math.min(target,lead+Math.max(-6,(gap-8)*.53))
  }
  const clear=gap>42&&bend<.45&&!c.contact
  if(c.boosting&&(!clear||c.boost<.02||time>c.until)){
    c.boosting=false;c.nextBurst=c.d+230+slot*34
  }
  if(!c.boosting&&clear&&c.boost>.34&&c.speed>23&&(c.d>=c.nextBurst||length-c.d<160)){
    c.boosting=true;c.until=time+1.35+skill*1.5
  }
  c.boost=clamp(c.boost+dt*(c.boosting?-.27:.067),0,1)
  if(c.boosting)target+=14
  const accel=clamp((target-c.speed)*1.44,-17,(6+skill*3.9)*difficulty+(c.boosting?8:0))
  c.speed=clamp(c.speed+accel*dt,0,77)
  const cross=steerAcross(c,(c.goal-c.lane)*3.6,true,dt)
  c.lane=clamp(c.lane+cross*dt/3.6,0,5)
  c.angle=angle+Math.atan2(cross,Math.max(c.speed,5))
  c.steer=(tangent(c.d+5,-1)-angle)*.54+cross*.025
  c.roll=clamp(-c.crossAccel*.005,-.05,.05)
  c.pitch=accel*.0018
  c.yawRate-=(c.rotation*12+c.yawRate*6)*dt
  c.rotation+=c.yawRate*dt
  c.vx*=Math.exp(-4*dt);c.vd*=Math.exp(-4*dt)
  c.offset=clamp((c.offset+c.vx*dt)*Math.exp(-1.8*dt),-1.45,1.45)
  const old=c.d
  c.d+=dt*(c.speed*Math.cos(c.angle)+c.vd)
  c.x=center(c.d)+lateral(c.d,c.lane)+c.offset
  c.yaw=c.angle+c.rotation
  if(c.d>=length){c.finished=true;c.finish=time+dt*(length-old)/(c.d-old)}
}

export function advanceField(cpus,s,fleet,time,dt,length){
  for(const c of cpus){
    if(c.finished)continue
    drive(c,s,cpus,fleet,time,dt,length)
    if(c.finished)continue
    resolveContact(s,c)
    for(const o of fleet)patrolContact(c,o)
    for(const o of cpus)if(o.slot>c.slot&&!o.finished)patrolContact(c,o)
  }
}
