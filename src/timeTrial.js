// Record poses in road coordinates. Playback is driven by race time, independent
// of refresh rate, frame generation, steering changes and the floating origin.
import {cpuDriver,advanceField,finishField} from './racers.js'
export const lengths=[4000,6000,8000,12000]
const maxSamples=12000
const ms=t=>Math.round(t*1000)
export function clock(t){
  const value=ms(t)
  return String(Math.floor(value/60000)).padStart(2,'0')+':'+String(Math.floor(value/1000)%60).padStart(2,'0')+'.'+String(value%1000).padStart(3,'0')
}

function pose(s,t,d=s.d){
  return [ms(t),ms(d),ms(s.x),ms(s.yaw),ms(s.groundY+s.alt+s.heave),ms(s.roll),ms(s.bodyPitch),ms(s.steerAngle),Number(!!s.boosting)]
}
export function valid(samples,lengthM){
  return Array.isArray(samples)&&samples.length>=2&&samples.length<=maxSamples+1&&
    samples.every((p,i)=>Array.isArray(p)&&p.length===9&&p.every(Number.isSafeInteger)&&
      (i?p[0]>samples[i-1][0]:p[0]===0&&p[1]===0)&&p[1]>=-500000&&p[1]<=ms(lengthM)&&Math.abs(p[2])<100000)&&
    samples.at(-1)[1]===ms(lengthM)
}
function playback(samples){
  let cursor=0
  const ghost={slot:0,isBest:true,name:'BEST GHOST',color:'#65faff',
    finish:samples.at(-1)[0]/1000,update(time){
      const t=Math.max(0,1000*time)
      while(cursor+2<samples.length&&samples[cursor+1][0]<=t)cursor++
      const a=samples[cursor],b=samples[cursor+1],f=Math.min(1,(t-a[0])/(b[0]-a[0]))
      const mix=i=>(a[i]+(b[i]-a[i])*f)*.001
      ghost.d=mix(1);ghost.x=mix(2);ghost.yaw=mix(3);ghost.y=mix(4)
      ghost.roll=mix(5);ghost.pitch=mix(6);ghost.steer=mix(7)
      ghost.boosting=!!a[8]
      ghost.finished=time>=ghost.finish
    }}
  ghost.update(0)
  return ghost
}

export function timeTrial(){
  const memory=new Map()
  let recording,interval,previousD,cpus=[],ghost
  const key=()=> 'astra.grid.harbor.'+race.length+'.v2'
  const times=()=>memory.get(race.length)
  const race={
    phase:'free',time:0,improved:false,previousBest:null,length:4000,field:[],place:1,
    get active(){return race.phase!=='free'},
    get best(){return times().runs[0]?.at(-1)[0]/1000||null},
    get count(){return times().runs.length},
    get ghost(){return ghost},
    get fastest(){return times().runs[0]},
    get temporary(){return times().temporary},
    select(length){
      if(race.active||!lengths.includes(length))return
      race.length=length
      if(memory.has(length))return
      let runs=[]
      try{
        const saved=JSON.parse(localStorage.getItem(key()))
        if(Array.isArray(saved))runs=saved.filter(a=>valid(a,length)).sort((a,b)=>a.at(-1)[0]-b.at(-1)[0]).slice(0,4)
      }catch{}
      memory.set(length,{runs,temporary:false})
    },
    start(s,level=1,duel=null){
      race.phase='grid';race.time=-3;race.improved=false;race.place=1;race.standings=null
      race.previousBest=race.best;race.rank=0
      if(duel?.live)s.x=duel.spawn
      recording=[pose(s,0)];interval=.05;previousD=0
      race.duel=duel
      if(duel?.live){
        cpus=[];ghost=null;race.field=duel.opponents
        return
      }
      if(duel){
        ghost=playback(duel.samples)
        const other=ghost
        Object.assign(other,{name:duel.name,friend:true,isBest:false,slot:0,color:'#64ffd2'})
        cpus=[];race.field=[other]
        return
      }
      const {runs}=times()
      ghost=runs.length?playback(runs[0]):null
      cpus=[]
      for(let slot=ghost?1:0;slot<4;slot++)cpus.push(cpuDriver(slot,level,runs[slot]))
      for(const c of cpus)c.benchmark=race.previousBest
      race.field=ghost?[ghost,...cpus]:cpus
    },
    leave(){
      race.duel?.close?.();race.duel=null
      race.phase='free';recording=null;ghost=null;cpus=[];race.field=[]
    },
    ready(dt){
      if(race.phase==='finished')return 0
      if(race.phase!=='grid')return dt
      race.time+=dt
      if(race.time<0)return 0
      const remainder=race.time
      race.phase='running';race.time=0
      return remainder
    },
    step(s,dt,fleet=[]){
      if(race.phase!=='running')return
      if(cpus.length)advanceField(cpus,s,fleet,race.time,dt,race.length)
      if(s.d>=race.length){
        // Interpolate timing within the physics step, before any finish effects.
        race.time+=dt*(race.length-previousD)/(s.d-previousD)
        race.time=ms(race.time)/1000
        if(recording.at(-1)[0]===ms(race.time))recording.pop()
        recording.push(pose(s,race.time,race.length))
        race.phase='finished'
        race.standings=[{player:true,name:'YOU',finish:race.time},...race.field.map(o=>({...o}))]
        finishField(race.standings,fleet,race.time,race.length)
        race.standings.sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity))
        race.improved=!race.best||race.time<race.best
        const board=times()
        board.runs.push(recording)
        board.runs.sort((a,b)=>a.at(-1)[0]-b.at(-1)[0])
        board.runs.length=Math.min(4,board.runs.length)
        race.rank=board.runs.indexOf(recording)+1
        if(race.rank){
          try{localStorage.setItem(key(),JSON.stringify(board.runs));board.temporary=false}
          catch{board.temporary=true}
        }
      }else{
        race.time+=dt
        if(ms(race.time)>=recording.at(-1)[0]+ms(interval)){
          recording.push(pose(s,race.time))
          if(recording.length>=maxSamples){recording=recording.filter((_,i)=>!(i%2));interval*=2}
        }
        previousD=s.d
      }
      ghost?.update(race.time)
      race.place=1
      for(const o of race.field){
        if(!o.left&&(race.phase==='finished'?o.finish<race.time:o.finished||o.d>s.d))race.place++
      }
    }
  }
  race.select(4000)
  return race
}
