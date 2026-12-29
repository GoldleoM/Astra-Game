import {ref,onValue,onDisconnect,set,serverTimestamp} from 'firebase/database'

const $=id=>document.getElementById(id)
const colors=['#64ffd2','#ffa85a','#fa78cc','#75beff','#c1a2ff']
const lanes=[2,3,1,4,0,5]
export const slots=['a','b','c','d','e']
export const roster=room=>[{name:room.name,uid:room.owner,paint:room.paint,glow:room.glow,ready:true,pad:0},
  ...slots.flatMap((key,i)=>room.seats?.[key]?[{...room.seats[key],pad:i+1}]:[])]
export function ping(db,uid){
  let busy=false,stopped=false
  const measure=async()=>{
    if(busy)return
    busy=true
    const t=performance.now()
    let ms
    try{
      await set(ref(db,'pings/'+uid),serverTimestamp())
      ms=Math.round(performance.now()-t)
    }catch{}finally{busy=false}
    if(stopped)return
    for(const id of ['roomPing','ping']){
      $(id).textContent=ms==null?'Offline':ms+' ms'
      $(id).classList.toggle('slow',ms==null||ms>150)
    }
  }
  $('roomPing').hidden=false
  $('roomPing').textContent=$('ping').textContent='… ms'
  measure()
  const timer=setInterval(measure,4000)
  return ()=>{stopped=true;clearInterval(timer);$('roomPing').hidden=$('ping').hidden=true}
}

export function liveRace({db,uid,code,room,now,connected,race,refresh,stopPing}){
  $('roomPing').hidden=true;$('ping').hidden=false
  const players=roster(room)
  const me=players.findIndex(p=>p.uid===uid)
  const start=room.start+4500
  const feed=id=>ref(db,'rooms/'+code+'/feed/'+id)
  const mine=feed(uid),exit={left:true}
  const disconnect=onDisconnect(mine)
  let closed=false,done=false,last=0
  const listeners=[]
  const opponents=[]
  for(const [index,p] of players.entries()){
    if(index===me)continue
    const slot=opponents.length
    const remote={slot,friend:true,live:true,name:p.name,color:colors[slot],gridIndex:index,
      d:0,x:-21.45+lanes[index]*3.6,y:0,yaw:0,roll:0,pitch:0,steer:0,boosting:false,frames:[]}
    opponents.push(remote)
    const left=()=>{if(!closed&&!remote.finish){remote.finished=true;remote.left=true;refresh()}}
    listeners.push(onValue(feed(p.uid),snap=>{
      if(closed)return
      const value=snap.val()
      if(!value)return
      if(value.left){left();return}
      if(value.finish){
        remote.d=room.distance;remote.finished=true;remote.finish=value.finish
        refresh();return
      }
      try{
        const frame=JSON.parse(value.pose)
        if(!Array.isArray(frame)||frame.length!==9||!frame.every(Number.isFinite)||frame[1]>room.distance||
          frame[1]<-500||frame.slice(2).some(x=>Math.abs(x)>100))return
        remote.frames.push(frame)
        if(remote.frames.length>6)remote.frames.shift()
      }catch{}
    },left))
  }
  disconnect.set(exit).catch(()=>{})
  const duel={live:true,opponents,distance:room.distance,gridIndex:me,spawn:-21.45+lanes[me]*3.6,
    elapsed:()=>(now()-start)/1000,
    tick(s){
      const t=duel.elapsed()
      if(!closed&&!done&&connected()&&(race.phase==='finished'||now()-last>=100)){
        last=now()
        const pose=JSON.stringify([t,s.d,s.x,s.groundY+s.alt+s.heave,s.yaw,s.roll,s.bodyPitch,s.steerAngle,+s.boosting].map(v=>Math.round(v*1000)/1000))
        const data={pose}
        if(race.phase==='finished'){data.finish=race.time;done=true}
        set(mine,data).then(()=>{if(data.finish)disconnect.cancel().catch(()=>{})}).catch(()=>{})
      }
      const at=t-.16
      for(const remote of opponents){
        const {frames}=remote
        if(!frames.length||remote.finished)continue
        while(frames.length>2&&frames[1][0]<at)frames.shift()
        const [a,b=a]=frames
        const f=Math.max(0,Math.min(1.65,(at-a[0])/Math.max(.001,b[0]-a[0])))
        const mix=i=>a[i]+(b[i]-a[i])*f
        Object.assign(remote,{d:mix(1),x:mix(2),y:mix(3),yaw:mix(4),roll:mix(5),pitch:mix(6),steer:mix(7),boosting:!!b[8]})
      }
    },
    close(){
      closed=true;listeners.forEach(off=>off());stopPing()
      if(!done)set(mine,exit).then(()=>disconnect.cancel()).catch(()=>{})
    }}
  return duel
}
