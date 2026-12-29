import {clamp,center} from './world.js'
import {fork,tangent} from './streets.js'
import {steerAcross,resolveContact,patrolContact} from './contact.js'
import {raceAcceleration,branchAt} from './raceLine.js'

const names=['KAI','NOVA','JUNO','RIO']
const paints=['#65fb42','#b046fa','#ffe126','#148bff']
export const lanes=[3,1,4,0]
const lateral=(d,lane)=>-fork(d)-9+lane*3.6

// Sample tendencies by road distance, never by replay time. After a hit the
// driver stays where the collision left it and has to regain speed normally.
function drivingLine(samples,spacing){
  const line=[]
  let start=0
  for(let i=1;i<samples.length;i++){
    const [time,mm,x]=samples[i],d=mm/1000
    if(d<line.length*spacing)continue
    while(start+1<i&&samples[start+1][0]<time-(spacing===5?360:750))start++
    const speed=clamp((mm-samples[start][1])/(time-samples[start][0]),0,77)
    const lane=clamp(Math.round((fork(d)-Math.abs(x/1000)+9)/3.6),0,5)
    while(d>=line.length*spacing)line.push({speed,lane,side:x>0?1:-1,nitro:!!samples[i][8]})
  }
  return line
}

export function cpuDriver(slot,level,samples){
  const lane=lanes[slot],angle=tangent(0,-1)
  return {slot,name:samples?'RUN 0'+(slot+1):names[slot],color:paints[slot],cpu:true,skill:[.92,.55,1,.73][slot],
    line:samples?drivingLine(samples,level>1?5:20):null,sourceTime:samples?.at(-1)[0]/1000||null,
    branch:-1,crossing:null,planIn:0,rearm:0,gear:1,rpm:.12,shift:0,
    difficulty:level,dir:1,mass:1620,model:2,lane,goal:lane,d:0,x:center(0)+lateral(0,lane),
    angle,yaw:angle,rotation:0,offset:0,speed:0,vd:0,vx:0,yawRate:0,contact:0,scrape:0,
    crossSpeed:0,crossAccel:0,roll:0,pitch:0,steer:0,y:0,boost:1,boosting:false,timer:0,
    fast:true,nextBurst:[84,157,206,115][slot],finished:false}
}

function drive(c,s,group,fleet,time,dt,length){
  const hard=c.difficulty>1
  const launch=hard ? .06+.18*(1-c.skill) : .08+.52*(1-c.skill)+c.slot*.022
  if(time<launch)return
  c.timer-=dt
  c.contact=Math.max(0,c.contact-dt)
  c.scrape=Math.max(0,c.scrape-dt)
  const angle=tangent(c.d,c.branch)
  const accel=raceAcceleration(c,s,group,fleet,time,dt,length)
  c.speed=clamp(c.speed+accel*dt,0,77)
  const cross=steerAcross(c,(c.goal-c.lane)*3.6,true,dt,hard)
  c.lane=clamp(c.lane+cross*dt/3.6,0,5)
  const path=c.crossing?(branchAt(c,c.d+1)-branchAt(c,c.d-1))*(fork(c.d)+9-c.lane*3.6)*.5:0
  const lateralSpeed=path*c.speed-c.branch*cross
  c.angle=angle+Math.atan2(lateralSpeed,Math.max(c.speed,5))
  c.steer=(tangent(c.d+5,c.branch)-angle)*.54+lateralSpeed*.025
  c.roll=clamp(c.branch*c.crossAccel*.005,-.05,.05)
  c.pitch=accel*.0018
  c.yawRate-=(c.rotation*12+c.yawRate*6)*dt
  c.rotation+=c.yawRate*dt
  c.vx*=Math.exp(-4*dt);c.vd*=Math.exp(-4*dt)
  c.offset=clamp((c.offset+c.vx*dt)*Math.exp(-1.8*dt),-1.45,1.45)
  const old=c.d
  c.d+=dt*(c.speed*Math.cos(c.angle)+c.vd)
  if(c.crossing&&c.d>=c.crossing.end){
    c.branch=-c.branch;c.crossing=null;c.planIn=0
  }
  c.x=center(c.d)-branchAt(c,c.d)*lateral(c.d,c.lane)+c.offset
  c.yaw=c.angle+c.rotation
  if(c.d>=length){c.finished=true;c.boosting=false;c.finish=time+dt*(length-old)/(c.d-old)}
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
