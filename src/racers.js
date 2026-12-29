import {clamp,center} from './world.js'
import {fork,tangent} from './streets.js'
import {steerAcross,resolveContact,patrolContact} from './contact.js'

const names=['KAI','NOVA','JUNO','RIO']
const paints=['#65fb42','#b046fa','#ffe126','#148bff']
export const lanes=[3,1,4,0]
const lateral=(d,lane)=>-fork(d)-9+lane*3.6

// Sample tendencies by road distance, never by replay time. After a hit the
// driver stays where the collision left it and has to regain speed normally.
function drivingLine(samples){
  const line=[]
  let start=0
  for(let i=1;i<samples.length;i++){
    const [time,mm,x]=samples[i],d=mm/1000
    if(d<line.length*20)continue
    while(start+1<i&&samples[start+1][0]<time-750)start++
    const speed=clamp((mm-samples[start][1])/(time-samples[start][0]),0,77)
    // Map both carriageways onto the six legal passing lanes.
    const lane=clamp(Math.round((fork(d)-Math.abs(x/1000)+9)/3.6),0,5)
    while(d>=line.length*20)line.push({speed,lane,nitro:!!samples[i][8]})
  }
  return line
}

export function cpuDriver(slot,level,samples){
  const lane=lanes[slot],angle=tangent(0,-1)
  return {slot,name:samples?'RUN 0'+(slot+1):names[slot],color:paints[slot],cpu:true,skill:[.92,.55,1,.73][slot],
    line:samples?drivingLine(samples):null,sourceTime:samples?.at(-1)[0]/1000||null,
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
  const hint=c.line?.[clamp(Math.round((c.d+Math.max(20,c.speed*.8))/20),0,c.line.length-1)]
  const base=38+skill*9
  const maxSpeed=(hint ? .4*base+.6*clamp(hint.speed,15,62) : base)*difficulty
  const pace=maxSpeed*(1-Math.min(.21,bend*(.31-.12*skill)))
  let target=pace
  const blocked=lane=>{
    const unsafe=(d,x)=>d-c.d> -12&&d-c.d<48&&Math.abs(x-lateral(d,lane))<2.75
    if(unsafe(s.d,s.x))return true
    for(const o of group)if(o!==c&&!o.finished&&unsafe(o.d,o.x-center(o.d)))return true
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
  for(const o of group)if(o!==c&&!o.finished)watch(o.d,o.x-center(o.d),o.speed)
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
  }else if(hint&&time>1.6&&!c.contact&&!c.scrape&&c.timer<=0&&Math.abs(c.goal-c.lane)<.15&&hint.lane!==c.goal){
    const next=c.goal+Math.sign(hint.lane-c.goal)
    if(!blocked(next)){c.goal=next;c.timer=1.55}
  }
  const clear=gap>42&&bend<.45&&!c.contact
  if(c.boosting&&(!clear||c.boost<.02||time>c.until)){
    c.boosting=false;c.nextBurst=c.d+230+slot*34
  }
  if(!c.boosting&&clear&&c.boost>.34&&c.speed>23&&(hint?.nitro||c.d>=c.nextBurst||length-c.d<160)){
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

// After the player's finish, run the remaining drivers to the line on a
// separate clock. Existing same-direction traffic continues in its lane.
export function finishField(field,fleet,time,length){
  const runners=field.filter(o=>o.cpu&&!o.finished)
  if(!runners.length)return
  const clear={d:length+100,x:0,speed:0}
  const traffic=fleet.filter(c=>c.dir===1&&c.d<length).map(c=>({...c}))
  const dt=1/30
  const limit=time+(length-Math.min(...runners.map(o=>o.d)))/8+45
  while(time<limit&&runners.some(o=>!o.finished)){
    for(let i=traffic.length-1;i>=0;i--){
      const c=traffic[i]
      c.d+=c.speed*dt
      c.x=center(c.d)+lateral(c.d,c.lane)+c.offset
      c.angle=tangent(c.d,-1)
      if(c.d>=length)traffic.splice(i,1)
    }
    advanceField(runners,clear,traffic,time,dt,length)
    time+=dt
  }
}
