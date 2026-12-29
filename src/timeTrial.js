// Record poses in road coordinates. Playback is driven by race time, independent
// of refresh rate, frame generation, steering changes and the floating origin.
export const lengthM=1000
const storageKey='astra.ghost.harbor-1000.v1'
const maxSamples=12000
const ms=t=>Math.round(t*1000)
export function clock(t){
  const value=ms(t)
  return String(Math.floor(value/60000)).padStart(2,'0')+':'+String(Math.floor(value/1000)%60).padStart(2,'0')+'.'+String(value%1000).padStart(3,'0')
}

function pose(s,t,d=s.d){
  return [ms(t),ms(d),ms(s.x),ms(s.yaw),ms(s.groundY+s.alt+s.heave),ms(s.roll),ms(s.bodyPitch),ms(s.steerAngle)]
}
function valid(samples){
  return Array.isArray(samples)&&samples.length>=2&&samples.length<=maxSamples+1&&
    samples.every((p,i)=>Array.isArray(p)&&p.length===8&&p.every(Number.isSafeInteger)&&
      (i?p[0]>samples[i-1][0]:p[0]===0&&p[1]===0)&&Math.abs(p[2])<100000)&&
    samples.at(-1)[1]===ms(lengthM)
}
export function timeTrial(){
  let best=null,temporary=false,recording,interval,cursor,previousD,opponent
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey))
    if(valid(saved))best=saved
  }catch{} // Private browsing or invalid data must not block a drive.
  const race={
    phase:'free',time:0,ghost:null,improved:false,previousBest:null,
    get active(){return race.phase!=='free'},
    get best(){return best?best.at(-1)[0]/1000:null},
    get temporary(){return temporary},
    start(s){
      race.phase='grid';race.time=-3;race.improved=false
      race.previousBest=race.best
      recording=[pose(s,0)];interval=.05;previousD=0
      opponent=best;cursor=0
      race.ghost=opponent?{}:null
      sample()
    },
    leave(){
      race.phase='free';race.ghost=null;recording=opponent=null
    },
    // Consume the countdown before allowing any driving input.
    ready(dt){
      if(race.phase==='finished')return 0
      if(race.phase!=='grid')return dt
      race.time+=dt
      if(race.time<0)return 0
      const remainder=race.time
      race.phase='running';race.time=0
      return remainder
    },
    step(s,dt){
      if(race.phase!=='running')return
      if(s.d>=lengthM){
        // Interpolate the crossing within this physics step.
        race.time+=dt*(lengthM-previousD)/(s.d-previousD)
        race.time=ms(race.time)/1000
        if(recording.at(-1)[0]===ms(race.time))recording.pop()
        recording.push(pose(s,race.time,lengthM))
        race.phase='finished'
        race.improved=!best||race.time<race.best
        if(race.improved){
          best=recording
          try{localStorage.setItem(storageKey,JSON.stringify(best));temporary=false}
          catch{temporary=true}
        }
      }else{
        race.time+=dt
        if(ms(race.time)>=recording.at(-1)[0]+ms(interval)){
          recording.push(pose(s,race.time))
          // Bound memory even if someone parks mid-race for a long time.
          if(recording.length>=maxSamples){recording=recording.filter((_,i)=>!(i%2));interval*=2}
        }
        previousD=s.d
      }
      sample()
    }
  }
  function sample(){
    if(!opponent)return
    const t=Math.max(0,1000*race.time)
    while(cursor+2<opponent.length&&opponent[cursor+1][0]<=t)cursor++
    const a=opponent[cursor],b=opponent[cursor+1],f=Math.min(1,(t-a[0])/(b[0]-a[0]))
    const mix=i=>(a[i]+(b[i]-a[i])*f)*.001
    const g=race.ghost
    g.d=mix(1);g.x=mix(2);g.yaw=mix(3);g.y=mix(4)
    g.roll=mix(5);g.pitch=mix(6);g.steer=mix(7)
    g.finished=t>=opponent.at(-1)[0]
  }
  return race
}
