import idle from '../assets/audio/idle.wav'
import low from '../assets/audio/launch.wav'
import middle from '../assets/audio/pull.wav'
import high from '../assets/audio/howl.wav'
import rev from '../assets/audio/open.wav'
import peak from '../assets/audio/top.wav'
import coast from '../assets/audio/coast.wav'
import tire from '../assets/audio/tires_squal_loop.wav'
import ignition from '../assets/audio/generic_car_startengine.wav'
import crunch from '../assets/audio/crunch.wav'
import thunder from '../assets/audio/thunder.wav'
import squall from '../assets/audio/squall.wav'

import nitro from '../assets/audio/flare.wav'
import screech from '../assets/audio/scream.wav'
import siren from '../assets/audio/siren.wav'

// Build a long, irregular cycle sequence for each bank. Align adjacent
// grains by normalized cross-correlation across their shared overlap.
// This runs once at startup, independent of the game's frame rate.
function cycleBank(ctx,b,bank){
  const rate=b.sampleRate
  const hop=Math.round(rate*.076),width=hop*2
  const count=167+bank*14
  const out=ctx.createBuffer(b.numberOfChannels,hop*count,rate)
  const x=b.getChannelData(0),y=out.getChannelData(0)
  const radius=Math.floor(rate*.013)
  const window=Float32Array.from({length:width},(_,i)=>.5-.5*Math.cos(Math.PI*i/hop))
  for(let j=0;j<count;j++){
    const dest=j*hop
    const guess=Math.floor(Math.random()*(x.length-width-radius*2))
    let best=-2,start=guess
    if(j)for(let k=guess;k<guess+radius*2;k+=7){
      let xy=0,xx=0,yy=0
      for(let i=0;i<hop;i+=59){
        const u=x[k+i],v=y[dest+i]
        xy+=u*v;xx+=u*u;yy+=v*v
      }
      const score=xy/Math.sqrt(.0000001+xx*yy)
      if(score>best){best=score;start=k}
    }
    // The final grain closes into the first, already written, half-wave.
    let energy=0
    for(let i=0;i<width;i+=8)energy+=x[start+i]**2
    const gain=Math.min(1.5,.18/Math.sqrt(.00001+energy*8/width))
    for(let channel=0;channel<b.numberOfChannels;channel++){
      const source=b.getChannelData(channel),data=out.getChannelData(channel)
      for(let i=0;i<width;i++)data[(dest+i)%data.length]+=source[start+i]*window[i]*gain
    }
  }
  return out
}
export function engine(){
  let ctx,out,filter,buffers,wind,intake,throat,rumble,rain,volume=1
  let skidLoop,patrol,blast,boosted=false,lastBlast=-1
  let lastHit=-1,lastForce=0,pitch=0
  const loops=[]
  function play(buffer,volume=1,rate=1,repeat=false,bus=out){
    const src=ctx.createBufferSource(),gain=ctx.createGain()
    src.buffer=buffer;src.loop=repeat;src.playbackRate.value=rate
    gain.gain.value=volume
    src.connect(gain);gain.connect(bus);src.start()
    return {src,gain:gain.gain}
  }
  async function start(){
    if(ctx){if(ctx.state==='suspended')ctx.resume();return}
    ctx=new AudioContext()
    const limiter=ctx.createDynamicsCompressor()
    limiter.threshold.value=-6;limiter.knee.value=4;limiter.ratio.value=16
    limiter.attack.value=.002;limiter.release.value=.118
    out=ctx.createGain();out.gain.value=0;out.connect(limiter);limiter.connect(ctx.destination)
    // The recordings have a strong fundamental. Parallel saturation adds
    // upper engine orders without turning up the bass until it clips.
    const shape=ctx.createWaveShaper()
    shape.curve=Float32Array.from({length:2049},(_,i)=>Math.tanh((i/1024-1)*3.8))
    shape.oversample='2x'
    const presence=ctx.createBiquadFilter();presence.type='highpass';presence.frequency.value=195
    rumble=ctx.createGain();rumble.gain.value=0
    filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=3200
    filter.connect(out);filter.connect(shape);shape.connect(presence);presence.connect(rumble);rumble.connect(out)
    buffers=await Promise.all([idle,low,middle,high,rev,peak,coast,tire,ignition,crunch,thunder,squall,nitro,screech,siren].map(data=>ctx.decodeAudioData(data.buffer.slice(0))))
    for(const [i,b] of buffers.slice(0,8).entries()){
      const source=i<7?cycleBank(ctx,b,i):b
      loops.push(play(source,0,1,true,i<7?filter:out))
    }
    play(buffers[8],.72,1.04)
    rain=play(buffers[11],0,1,true)
    skidLoop=play(buffers[13],0,1,true)
    const position=ctx.createStereoPanner()
    position.connect(out)
    patrol=play(buffers[14],0,1,true,position)
    patrol.pan=position.pan
    const air=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=air.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const lowpass=ctx.createBiquadFilter();lowpass.frequency.value=1050;lowpass.connect(out)
    wind=play(air,0,1,true,lowpass)
    throat=ctx.createBiquadFilter();throat.type='bandpass';throat.Q.value=3;throat.connect(out)
    intake=play(air,0,.83,true,throat)
  }
  function countdown(number){
    if(!out)return
    const go=number===0,t=ctx.currentTime+.008
    const beep=(hz,end,volume,hold,tail,type)=>{
      const osc=ctx.createOscillator(),env=ctx.createGain()
      osc.type=type
      osc.frequency.setValueAtTime(hz,t)
      osc.frequency.exponentialRampToValueAtTime(end,t+.075)
      env.gain.setValueAtTime(0,t)
      env.gain.linearRampToValueAtTime(volume,t+.006)
      env.gain.setValueAtTime(volume*.77,t+hold)
      env.gain.exponentialRampToValueAtTime(.0001,t+tail)
      osc.connect(env);env.connect(out)
      osc.start(t);osc.stop(t+tail)
    }
    if(go){
      beep(1090,1140,.29,.32,.7,'triangle')
      beep(168,53,.46,.05,.54,'sine')
    }else{
      beep(580,558,.32,.115,.23,'triangle')
      beep(152,84,.23,.027,.15,'sine')
    }
  }
  // Trigger each accent from the rendered cut so dropped frames cannot make
  // the audio get ahead of the camera. All layers pass through the master.
  function finish(cut,side){
    if(!wind)return
    const t=ctx.currentTime
    const layer=(source,peak,attack,duration,bus=out)=>{
      const env=ctx.createGain()
      env.gain.setValueAtTime(0,t)
      env.gain.linearRampToValueAtTime(peak,t+attack)
      env.gain.exponentialRampToValueAtTime(.0001,t+duration)
      source.connect(env);env.connect(bus)
      source.start(t);source.stop(t+duration)
    }
    // Moving air and an exhaust pass share the same stereo path.
    const pan=ctx.createStereoPanner(),dir=side*(cut===1?-1:1)
    pan.pan.setValueAtTime(-.82*dir,t)
    pan.pan.linearRampToValueAtTime(.85*dir,t+.31)
    pan.connect(out)
    const air=ctx.createBufferSource(),band=ctx.createBiquadFilter()
    air.buffer=wind.src.buffer;band.type='bandpass';band.Q.value=.68
    band.frequency.setValueAtTime(cut===1?4400:2200,t)
    band.frequency.exponentialRampToValueAtTime(110,t+.46)
    band.connect(pan)
    layer(air,cut===1?1.24:.96,.036,.68,band)
    const rev=ctx.createBufferSource()
    rev.buffer=loops[cut===1?3:5].src.buffer
    rev.playbackRate.setValueAtTime(cut===1?.77:1.38,t)
    rev.playbackRate.exponentialRampToValueAtTime(cut===1?.38:.54,t+.42)
    layer(rev,cut===1?.68:1.14,.068,.94,pan)
    if(cut===1)return
    // A short midrange transient keeps the impact present on phone speakers.
    for(const [start,end,gain,duration] of [[161,42,.65,1.18],[720,126,.22,.22]]){
      const thump=ctx.createOscillator()
      thump.type='triangle'
      thump.frequency.setValueAtTime(start,t)
      thump.frequency.exponentialRampToValueAtTime(end,t+.105)
      layer(thump,gain,.006,duration)
    }
  }
  function update(s,mute,slow,weather=0,clap=0,finishing=false,levelScale=1){
    if(!out)return
    const t=ctx.currentTime
    const ramp=(param,value,k=.052)=>param.setTargetAtTime(value,t,k)
    ramp(out.gain,mute?0:volume*levelScale,.018)
    if(!wind)return
    const speed=Math.min(1,s.speed/72)
    const revs=Math.max(0,Math.min(1,(s.rpm-.12)/.855))
    // Blend the per-gear rev sweep with a continuous speed layer. Higher
    // gears stay brighter and higher even immediately after an upshift.
    const rpm=.53*revs+.47*speed
    const highSpeed=Math.max(0,Math.min(1,(s.speed-29)/30))
    const crash=finishing?0:s.crashPulse||0
    if(!mute&&crash>0&&(t-lastHit>.30||crash>lastForce+.2)){
      lastHit=t;lastForce=crash
      play(buffers[9],.43+crash*1.67,1.20-.32*crash+.06*Math.random())
    }
    if(!mute&&clap>0)play(buffers[10],clap,.87+.19*Math.random())
    ramp(rain.gain,weather*(.27+.12*speed),.31)
    ramp(rain.src.playbackRate,.97+.037*Math.sin(t*.36)+.065*speed,.4)
    if(!mute&&s.boosting&&!boosted&&t-lastBlast>.37){
      lastBlast=t
      blast=play(buffers[12],1.8,.88+.14*Math.random())
    }
    if(!s.boosting&&boosted&&blast)ramp(blast.gain,0,.14)
    boosted=s.boosting
    const chase=s.chase
    const proximity=chase?.active?1/(1+(chase.distance/44)**1.7):0
    ramp(patrol.gain,proximity*.63,.14)
    ramp(patrol.pan,chase?.pan||0,.1)
    ramp(patrol.src.playbackRate,1+Math.max(-.14,Math.min(.14,(chase?.closing||0)/338)),.08)
    const cut=Math.min(1,s.shift*14)
    const load=s.pedal*(1-.84*cut)
    ramp(rumble.gain,.035+.14*load+.045*rpm+.047*highSpeed,.029)
    ramp(throat.frequency,295+rpm*1050+690*highSpeed,.035)
    ramp(intake.gain,(.055+.16*rpm)*load+(s.boosting?.21:0),.06)
    const slowPitch=finishing?.26+.89*Math.sqrt(slow):Math.sqrt(slow)
    ramp(filter.frequency,finishing?480+slow*12000:1400+5100*load+rpm*3500+highSpeed*3100,.025)
    // Keep the exhaust fundamental through shifts. The upper bank opens
    // progressively on throttle and closes into a separate coast recording.
    const f=48+revs*80+speed*104+load*9*(1-rpm)
    pitch=f
    const fade=(a,b)=>Math.max(0,Math.min(1,(rpm-a)/(b-a)))
    const a=fade(0,.18),b=fade(.21,.51),c=fade(.42,.76),d=fade(.61,.97)
    const level=(.35+.77*load)*(s.boosting?1.12:1)
    const gains=[.68*(1-a),Math.sqrt(a*(1-b))*level,Math.sqrt(b*(1-c*.84))*level,
      Math.sqrt(c*(1-d*.72))*level,(.65+.26*highSpeed)*Math.sqrt(d)*level,(.13+.44*load+.29*highSpeed)*Math.sqrt(c),
      (.62-.39*load)*a*(1-.35*rpm)+.28*cut]
    const rates=[(52+17*a)/65,f/70,f/130,f/163,f/178,f/180,(48+76*rpm)/57]
    for(let i=0;i<7;i++){
      ramp(loops[i].gain,gains[i]*(finishing?.34+slow:1),.019)
      ramp(loops[i].src.playbackRate,rates[i]*slowPitch,.022)
    }
    const skid=Math.min(1,Math.abs(s.slip)*3.6+(s.grip<.4?.36:0))
    const braking=Math.max(0,((s.braking||0)-.19)/.81)
    const scrub=Math.min(1,Math.max(braking**1.3,s.drifting?.68:0,skid*.71))
    const rolling=s.air||s.hit>0?0:Math.max(0,Math.min(1,(s.speed-2.3)/9))
    ramp(skidLoop.gain,scrub*rolling*(.38+.37*braking),.036)
    ramp(skidLoop.src.playbackRate,(.72+.43*speed+.1*braking+.033*Math.sin(t*12))*slowPitch,.045)
    ramp(loops[7].gain,s.air||s.hit>0?0:skid*Math.min(1,s.speed/8)*.32)
    ramp(loops[7].src.playbackRate,(.75+s.speed*.006)*slowPitch)
    ramp(wind.gain,s.speed*.0026+s.speed*s.speed*.000017)
  }
  return {start,update,finish,countdown,get pitch(){return pitch},get lastHit(){return lastHit},get volume(){return volume},set volume(v){volume=Math.max(0,Math.min(1,v))},get ready(){return !!wind}}
}
