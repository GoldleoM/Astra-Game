import {clamp,center} from './world.js'
import {block,phase,fork,tangent} from './streets.js'
import {powertrain} from './powertrain.js'

const sample=(c,d)=>c.line?.[clamp(Math.round(d/(c.difficulty>1?5:20)),0,c.line.length-1)]

// Commit to a crossing only beside an opening. The curve starts and ends
// parallel to the road, independent of speed or contact during the crossing.
export function branchAt(c,d){
  if(!c.crossing)return c.branch
  const {start,end}=c.crossing
  const u=clamp((d-start)/(end-start),0,1)
  return c.branch*(1-2*u*u*(3-2*u))
}

function plan(c,s,group,fleet,length){
  const {d,speed,branch,skill}=c
  const hard=c.difficulty>1
  const ahead=Math.max(32,speed*1.12)
  const hint=sample(c,d+ahead)
  const gate=d-phase(d)+(phase(d)>54?block:0)
  const change=hard&&gate+100<length&&gate+34-d<Math.max(105,speed*3.9)&&
    sample(c,gate+128)?.side===-branch
  const traffic=[]
  function scan(at,x,v,drift=0,goal=null){
    const gap=at-d
    if(gap< -55||gap>310)return
    const lateral=branch*x
    const lane=(fork(at)+9-lateral)/3.6
    const closing=speed-v
    traffic.push({gap,lane,closing,v,drift,goal,opposite:lateral<0})
  }
  scan(s.d,s.x,s.forward??s.speed)
  for(const o of group)if(o!==c&&!o.finished)scan(o.d,o.x-center(o.d),o.speed,o.crossSpeed/3.6,o.goal)
  for(const o of fleet)if(o.d>d-55&&o.d<d+310)scan(o.d,o.x-center(o.d),o.dir*o.speed,(o.crossSpeed||0)/3.6)

  // Allow time to reach the inside lane, then check the receiving lane
  // against both oncoming traffic and other drivers entering the gap.
  if(change&&!c.crossing&&phase(d)>=33&&phase(d)<=54&&c.lane>3.78&&!c.contact){
    const safe=traffic.every(o=>{
      const lane=o.opposite?(fork(o.gap+d)+9)*2/3.6-o.lane:o.lane
      const clearBehind=o.closing>0?-7:Math.min(-11,o.closing-7)
      return lane<(o.opposite?4.18:c.lane-.8)||o.gap<clearBehind||o.gap>Math.max(18,o.closing*1.65+9)
    })
    if(safe)c.crossing={start:d,end:99+d-phase(d)}
  }
  const bend=tangent(d+ahead,branch)-tangent(d+12,branch)
  const preferred=change?5:hint?.side===branch?hint.lane:
    Math.abs(bend)>.21?(bend*branch>0?1:4):c.goal
  let best=-Infinity,choice=c.goal,limit=77,room=Infinity
  // Look across the entire carriageway. Estimate when we reach each
  // intermediate lane, so a gap behind a moving car can open up en route.
  for(let lane=0;lane<6;lane++){
    const travel=Math.abs(lane-c.lane)
    const direction=Math.sign(lane-c.lane)
    const delay=clamp(.28-direction*c.crossSpeed*.045,0,.6)
    let score=-travel*1.9-Math.abs(lane-preferred)*(change?7:hint?2.7:1.4)+(lane===c.goal?3.5:0)
    let safeSpeed=77,clearTime=Infinity
    for(const o of traffic){
      if(o.opposite)continue
      const {gap,closing}=o
      const eta=closing>0&&gap>=0?gap/closing:Infinity
      const predicted=o.lane+clamp(o.drift*Math.min(eta,.7),-.92,.92)
      const inline=Math.abs(predicted-lane)<.76||Math.abs(o.lane-lane)<.68
      const steps=(o.lane-c.lane)*direction
      if(travel>.35&&steps>.52&&steps<travel+.65){
        const arrive=delay+steps*(hard ? .57 : .94)
        const entry=gap-closing*Math.max(0,arrive-.47)
        const leave=gap-closing*(arrive+.47)
        if(Math.min(entry,leave)<8&&Math.max(entry,leave)>-8)score-=130
      }
      if(o.goal===lane&&travel>.35&&Math.abs(gap-closing*.8)<14)score-=75
      if(gap<0||!inline)continue
      const catchTime=gap/Math.max(1,closing,Math.min(hard?68:47,speed+20)-o.v)
      // Don't abandon a turn because of a car we'd only catch on the
      // far side of the junction, after our paths have already split.
      if(change&&gap>gate+100-d&&catchTime>1.6)continue
      clearTime=Math.min(clearTime,catchTime)
      score-=Math.max(0,4.7-catchTime)*19
      if(eta<1.48||gap<12)safeSpeed=Math.min(safeSpeed,Math.max(0,o.v+(gap-10)*.46))
    }
    if(score>best){best=score;choice=lane;limit=safeSpeed;room=clearTime}
  }
  if(c.crossing)c.goal=5
  else if(!c.contact)c.goal=choice
  // Even a clear destination can require braking if there isn't time to
  // move across before the bumper reaches the vehicle in front.
  for(const o of traffic){
    if(o.opposite||o.gap<0||o.closing<=0)continue
    const eta=Math.max(0,(o.gap-5)/o.closing)
    if(eta>1.05)continue
    const maxRate=hard?1.65:1.06
    const move=clamp((c.goal-c.lane)*3,-maxRate,maxRate)
    const projected=c.lane+c.crossSpeed/3.6*Math.min(.25,eta)+move*Math.max(0,eta-.25)
    if(Math.abs(projected-o.lane-o.drift*eta)<.78){
      limit=Math.min(limit,Math.max(0,o.v+(o.gap-6)*.84))
      room=0
    }
  }
  // Keep rolling to steer out of a queue once a side gap opens.
  if(speed<5&&Math.abs(c.goal-c.lane)>.65&&best>-95)limit=Math.max(limit,4)
  if(!hard){
    const base=38+skill*9
    const maxSpeed=(hint ? .4*base+.6*clamp(hint.speed,15,62) : base)*c.difficulty
    const bend=Math.abs(tangent(d+39,-1)-tangent(d,-1))
    const pace=maxSpeed*(1-Math.min(.21,bend*(.31-.12*skill)))
    c.targetSpeed=Math.min(limit,pace)
    c.boostSpeed=Math.min(limit,pace+14)
    c.useBoost=room>1.65&&bend<.45&&!c.contact
    c.requestBoost=hint?.nitro||d>=c.nextBurst||length-d<160
    return
  }
  // The recording measures forward road progress, not wheel speed.
  const curve=Math.max(Math.abs(bend),Math.abs(tangent(d+ahead*.55,branch)-tangent(d,branch)))
  // Set a pace before the start. Never use the gap to the player to speed
  // up a trailing car or slow a leader. Leave room for launch and nitro.
  const benchmark=c.benchmark||c.sourceTime
  const reference=benchmark?clamp(length/benchmark,46,54):48
  const base=reference-5+5.15*skill
  const recorded=hint?hint.speed/Math.max(.79,Math.cos(tangent(d+ahead,branch))):base
  const pace=base+clamp((recorded-reference)*.28,-2.4,1.4)
  const cap=base+12-Math.max(0,curve-.25)*(13-3*skill)
  c.targetSpeed=Math.min(limit,pace,cap)
  c.boostSpeed=Math.min(limit,pace+10,cap)
  c.brakingLimit=Math.min(limit,cap)
  const straight=curve<.39
  const exit=Math.abs(tangent(d-32,branch)-tangent(d,branch))>curve+.1
  const finish=length-d<Math.max(90,speed*(.65+c.boost/.27))
  const launch=d<115
  const recordedBoost=sample(c,d+speed*.19)?.nitro
  const reserve=finish ? .015 : launch||recordedBoost ? .14 : exit ? .26 : .38
  const open=room>1.32&&c.boostSpeed>speed+(c.boosting ? .2 : 2)&&!c.crossing&&!c.contact&&!c.scrape
  c.useBoost=open&&(c.boosting||c.boost>reserve&&
    (launch||finish||recordedBoost||exit||straight||c.boost>.75))
  c.finalSprint=finish
}

export function raceAcceleration(c,s,group,fleet,time,dt,length){
  c.planIn-=dt
  // Interrupt the regular scan on the very first physics step of a cut-in.
  // Keep steering subject to the same lateral acceleration and jerk limits.
  if(c.planIn>0&&!c.crossing){
    let blocker=null
    for(const o of fleet){
      const gap=o.d-c.d
      if(gap<=0||gap>140||o.dir!==-c.branch)continue
      if(Math.abs(o.lane-c.goal)>.83&&o.goal!==c.goal)continue
      if(gap<Math.max(16,(c.speed-o.dir*o.speed)*2.3+9)){blocker=o;break}
    }
    if(blocker!==c.blocker){c.blocker=blocker;c.planIn=0}
  }
  if(c.planIn<=0){
    plan(c,s,group,fleet,length)
    c.planIn=.075+.02*(1-c.skill)
  }
  const hard=c.difficulty>1
  if(hard){
    const use=c.useBoost&&c.speed>3&&!c.contact&&!c.scrape&&c.boost>.001
    if(c.boosting&&!use)c.rearm=time+(c.finalSprint ? .12 : .38)
    c.boosting=use&&time>=c.rearm
  }else if(c.boosting){
    if(!c.useBoost||c.boost<.02||time>c.until||c.contact){
      c.boosting=false;c.nextBurst=c.d+230+c.slot*34;c.requestBoost=false
    }
  }else if(c.useBoost&&c.boost>.34&&c.speed>23&&c.requestBoost){
    c.boosting=true;c.until=time+1.35+c.skill*1.5
  }
  const target=c.boosting?c.boostSpeed:c.targetSpeed
  const power=powertrain(c,dt,1,clamp(c.steer/.14,-1,1))
  if(!hard)return Math.min(power,clamp((target-c.speed)*1.44,-17,(6+c.skill*3.9)*c.difficulty+(c.boosting?8:0)))
  // Lift off after a burst. Only brake hard for traffic or a corner.
  return Math.min(power,Math.max((target-c.speed)*2.3,c.speed>c.brakingLimit?-22:-5))
}
