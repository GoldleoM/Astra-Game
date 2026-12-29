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

export function liveRace({db,uid,code,room,now,connected,race,refresh,stopPing,rejoin}){
  $('roomPing').hidden=true;$('ping').hidden=false
  const players=roster(room)
  const me=players.findIndex(p=>p.uid===uid)
  const start=room.start+4500
  const feed=id=>ref(db,'rooms/'+code+'/feed/'+id)
  const mine=feed(uid),exit={left:true,round:room.start}
  const disconnect=onDisconnect(mine)
  const lobby=ref(db,'rooms/'+code)
  const ended=ref(db,'rooms/'+code+'/ended')
  const hostExit=me===0?onDisconnect(ended):null
  let closed=false,done=false,last=0
  const listeners=[]
  const opponents=[]
  for(const [index,p] of players.entries()){
    if(index===me)continue
    const slot=opponents.length
    const remote={slot,friend:true,live:true,name:p.name,color:colors[slot],gridIndex:index,
      d:0,x:-21.45+lanes[index]*3.6,y:0,yaw:0,roll:0,pitch:0,steer:0,boosting:false,frames:[]}
    opponents.push(remote)
    const left=()=>{if(!closed&&!remote.finish){remote.finished=true;remote.left=true;changed()}}
    listeners.push(onValue(feed(p.uid),snap=>{
      if(closed)return
      const value=snap.val()
      if(!value)return
      if(value.left){left();return}
      if(value.finish){
        remote.d=room.distance;remote.finished=true;remote.finish=value.finish
        changed();return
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
  // Only the host can replace the completed round. Never carry old finish
  // packets, disconnect writes or ready votes into a new countdown.
  let reopened=false,reopening=false
  function changed(){
    if(closed)return
    refresh()
    if(duel.waiting&&!duel.ended&&(reopened||duel.host&&opponents.every(o=>o.finished)))duel.returnToLobby()
  }
  function enter(){
    if(closed||race.duel!==duel)return
    reopened=true
    rejoin(code,players[me].pad)
  }
  const duel={live:true,host:me===0,opponents,distance:room.distance,gridIndex:me,spawn:-21.45+lanes[me]*3.6,
    async returnToLobby(force=false){
      if(closed||reopening||duel.ended)return
      duel.waiting=true;duel.error=''
      if(reopened)return enter()
      if(!duel.host||(!force&&opponents.some(o=>!o.finished))){refresh();return}
      reopening=true
      try{
        const {owner,name,distance,paint,glow}=room
        await set(lobby,{owner,name,distance,paint:paint??null,glow:glow??null,created:serverTimestamp(),previous:room.start})
        enter()
      }catch{
        reopening=false;duel.waiting=false
        duel.error='Could not reopen the room. Check your connection and retry.'
        refresh()
        if(!closed&&race.phase!=='finished')$('title').textContent='Restart failed'
      }
    },
    elapsed:()=>(now()-start)/1000,
    tick(s){
      const t=duel.elapsed()
      if(!closed&&!reopening&&!done&&connected()&&(race.phase==='finished'||now()-last>=100)){
        last=now()
        const pose=JSON.stringify([t,s.d,s.x,s.groundY+s.alt+s.heave,s.yaw,s.roll,s.bodyPitch,s.steerAngle,+s.boosting].map(v=>Math.round(v*1000)/1000))
        const data={pose,round:room.start}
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
      if(hostExit){
        if(reopened)hostExit.cancel().catch(()=>{})
        else set(ended,room.start).then(()=>hostExit.cancel()).catch(()=>{})
      }
      if(reopened)disconnect.cancel().catch(()=>{})
      else if(!done)set(mine,exit).then(()=>disconnect.cancel()).catch(()=>{})
    }}
  if(hostExit)hostExit.set(room.start).catch(()=>{})
  else{
    const unavailable=()=>{if(!closed){duel.ended=true;duel.waiting=false;refresh()}}
    listeners.push(onValue(ended,s=>{if(s.val()===room.start)unavailable()},unavailable))
    listeners.push(onValue(ref(db,'rooms/'+code+'/start'),s=>{
      if(closed||s.val()===room.start)return
      if(s.exists())return unavailable()
      reopened=true
      if(duel.waiting||race.phase!=='finished')enter()
    },unavailable))
  }
  return duel
}
