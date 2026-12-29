import assert from 'node:assert/strict'
import {cpuDriver,advanceField} from '../src/racers.js'
import {fork,spine,medianOpen,tangent} from '../src/streets.js'

// Repeatable 4 km fixture with two changes of carriageway and nitro zones.
const length=4000
const sideAt=d=>d>=605&&d<1685?1:-1
const trace=[]
for(let d=0;d<=length;d+=2){
  const t=d<150?Math.sqrt(d/6):5+(d-150)*78/3850
  const x=sideAt(d)*(fork(d)+9-3.6*(2.8+1.45*Math.cos(d/155)))
  trace.push([Math.round(t*1000),d*1000,Math.round(x*1000),0,0,0,0,0,+(d%840<145)])
}
const reference=trace.at(-1)[0]/1000
const away={d:-500,x:0,speed:0}
// A slow convoy spans five lanes. The only opening is four lanes away.
function passConvoy(level){
  const c=cpuDriver(1,level)
  c.speed=45
  const cars=Array.from({length:5},(_,lane)=>({
    d:186,lane,dir:1,speed:13,mass:1600,vx:0,vd:0,offset:0,
    rotation:0,yawRate:0,contact:0,scrape:0
  }))
  let low=c.speed,contacts=0
  for(let i=0;i<900;i++){
    for(const o of cars){
      o.d+=o.speed/90;o.x=spine(o.d)-fork(o.d)-9+o.lane*3.6+o.offset;o.angle=tangent(o.d,-1)
    }
    advanceField([c],away,cars,1+i/90,1/90,length)
    if(c.contact)contacts++
    low=Math.min(low,c.speed)
    if(c.d>cars[0].d+6)return {lane:c.lane,low,contacts}
  }
}
const convoy=passConvoy(1.18)
console.log('Convoy',convoy)
assert.ok(convoy&&convoy.lane>4.78&&convoy.low>=42&&!convoy.contacts)
for(const level of [1,.84]){
  const result=passConvoy(level)
  assert.ok(result&&result.lane>4.78&&result.low>30&&!result.contacts)
}
const cutIn=cpuDriver(1,1.18)
cutIn.speed=44;cutIn.planIn=.08;cutIn.blocker=null
const obstacle={dir:1,d:64,speed:18,lane:1,goal:1,x:spine(64)-fork(64)-5.4}
advanceField([cutIn],away,[obstacle],1,1/180,length)
assert.notEqual(cutIn.goal,1)
assert.ok(Math.abs(cutIn.lane-1)<.001&&cutIn.speed>=44)
function simulate(difficulty,traffic=false,slot=1,samples=trace){
  const c=cpuDriver(slot,difficulty,samples),dt=1/90
  const fleet=traffic?Array.from({length:20},(_,i)=>({
    d:104+i*132,lane:(1+i*5)%6,dir:1,speed:17+i%5,mass:1600,
    vx:0,vd:0,offset:0,rotation:0,yawRate:0,contact:0,scrape:0
  })):[]
  let nitro=0,first=Infinity,last=0,correct=0,total=0,hits=0,prevSide=-1
  for(let step=0;!c.finished&&step<180/dt;step++){
    for(const o of fleet){
      o.d+=dt*o.speed;o.x=spine(o.d)-fork(o.d)-9+o.lane*3.6+o.offset;o.angle=tangent(o.d,-1)
    }
    const old=c.contact
    advanceField([c],away,fleet,step*dt,dt,length)
    if(!old&&c.contact)hits++
    if(c.boosting){nitro+=dt;first=Math.min(first,c.d);last=c.d}
    const side=Math.sign(c.x-spine(c.d))
    if(side!==prevSide)assert.ok(medianOpen(c.d),'Must use a median opening')
    prevSide=side
    if(sideAt(c.d)===side)correct++
    total++
    assert.ok(c.boost>=0&&c.boost<=1)
  }
  const passed=fleet.filter(o=>o.d<c.d).length
  assert.ok(c.finished)
  return {seconds:+c.finish.toFixed(2),firstBoost:Math.round(first),lastBoost:Math.round(last),nitroSeconds:+nitro.toFixed(2),routeMatch:Math.round(100*correct/total),passed,hits}
}
const hard=simulate(1.18),passing=simulate(1.18,true),medium=simulate(1)
const stock=simulate(1.18,false,0,null)
console.log({reference,hard,passing,medium,stock})
const grid=[1,2,3].map(slot=>simulate(1.18,false,slot).seconds)
console.log('Hard at 1:23',grid)
assert.ok(Math.min(...grid)>=reference-4&&Math.min(...grid)<reference+1&&Math.max(...grid)<reference+6)
assert.ok(hard.seconds<medium.seconds)
assert.ok(hard.routeMatch>=98)
assert.ok(passing.seconds<reference+7&&passing.routeMatch>80&&passing.passed>=18&&!passing.hits)
for(const run of [hard,passing,stock]){
  assert.ok(run.firstBoost<10&&run.lastBoost>length-220)
  assert.ok(run.nitroSeconds>12&&run.nitroSeconds<=(1+run.seconds*.067)/.337+.1)
}
