import idle from '../assets/audio/idle.wav'
import low from '../assets/audio/launch.wav'
import middle from '../assets/audio/pull.wav'
import high from '../assets/audio/howl.wav'
import rev from '../assets/audio/open.wav'
import peak from '../assets/audio/top.wav'
import coast from '../assets/audio/coast.wav'
import tire from '../assets/audio/tires_squal_loop.wav'
import ignition from '../assets/audio/generic_car_startengine.wav'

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
  let ctx,out,filter,buffers,wind,intake,throat,rumble,volume=1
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
    buffers=await Promise.all([idle,low,middle,high,rev,peak,coast,tire,ignition].map(data=>ctx.decodeAudioData(data.buffer.slice(0))))
    for(const [i,b] of buffers.slice(0,8).entries()){
      const source=i<7?cycleBank(ctx,b,i):b
      loops.push(play(source,0,1,true,i<7?filter:out))
    }
    play(buffers[8],.72,1.04)
    const air=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=air.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const lowpass=ctx.createBiquadFilter();lowpass.frequency.value=1050;lowpass.connect(out)
    wind=play(air,0,1,true,lowpass)
    throat=ctx.createBiquadFilter();throat.type='bandpass';throat.Q.value=3;throat.connect(out)
    intake=play(air,0,.83,true,throat)
  }
  function update(s,mute,slow){
    if(!wind)return
    const t=ctx.currentTime
    const ramp=(param,value,k=.052)=>param.setTargetAtTime(value,t,k)
    ramp(out.gain,mute?0:volume,.018)
    const rpm=Math.max(0,Math.min(1,(s.rpm-.12)/.855))
    const cut=Math.min(1,s.shift*14)
    const load=s.pedal*(1-.84*cut)
    ramp(rumble.gain,.035+.14*load+.045*rpm,.029)
    ramp(throat.frequency,295+rpm*1050,.035)
    ramp(intake.gain,(.055+.16*rpm)*load+(s.boosting?.21:0),.06)
    const slowPitch=Math.sqrt(slow)
    ramp(filter.frequency,1400+6900*load+rpm*3500,.025)
    // Keep the exhaust fundamental through shifts. The upper bank opens
    // progressively on throttle and closes into a separate coast recording.
    const f=48+rpm*149+load*9*(1-rpm)
    const fade=(a,b)=>Math.max(0,Math.min(1,(rpm-a)/(b-a)))
    const a=fade(0,.18),b=fade(.21,.51),c=fade(.42,.76),d=fade(.61,.97)
    const level=(.35+.77*load)*(s.boosting?1.12:1)
    const gains=[.68*(1-a),Math.sqrt(a*(1-b))*level,Math.sqrt(b*(1-c*.84))*level,
      Math.sqrt(c*(1-d*.72))*level,.74*Math.sqrt(d)*level,(.20+.51*load)*Math.sqrt(c),
      (.62-.39*load)*a*(1-.35*rpm)+.28*cut]
    const rates=[(52+17*a)/65,f/70,f/130,f/163,f/178,f/180,(48+76*rpm)/57]
    for(let i=0;i<7;i++){
      ramp(loops[i].gain,gains[i],.019)
      ramp(loops[i].src.playbackRate,rates[i]*slowPitch,.022)
    }
    const skid=Math.min(1,Math.abs(s.slip)*3.6+(s.grip<.4?.36:0))
    ramp(loops[7].gain,s.air||s.hit>0?0:skid*Math.min(1,s.speed/8)*.32)
    ramp(loops[7].src.playbackRate,(.75+s.speed*.006)*slowPitch)
    ramp(wind.gain,s.speed*.0026+s.speed*s.speed*.000017)
  }
  return {start,update,get volume(){return volume},set volume(v){volume=Math.max(0,Math.min(1,v))},get ready(){return !!wind}}
}
