import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const bundle=await build({entryPoints:['src/audio.js'],bundle:true,format:'iife',globalName:'motor',write:false,loader:{'.wav':'binary'}})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 await page.addScriptTag({content:bundle.outputFiles[0].text})
 const preview=await page.evaluate(async()=>{
   const rate=24000
   const ctx=new OfflineAudioContext(1,rate*11,rate)
   window.AudioContext=function(){return ctx}
   const a=motor.engine()
   await a.start()
   const s={speed:0,rpm:.12,shift:0,slip:0,pedal:0}
   const update=()=>a.update(s,false,1)
   update()
   const jobs=[]
   for(let i=1;i<11*32;i++)jobs.push(ctx.suspend(i/32).then(()=>{
     const t=i/32
     const rise=t<1?0:t<3.5?(t-1)/2.5:t<4.75?.62+.38*(t-3.5)/1.25:t<8.5?.75:Math.max(0,.75-(t-8.5)*.4)
     s.rpm=.12+.84*rise;s.pedal=t>1&&t<8.5?1:0
     s.shift=t>3.48&&t<3.60?.1:0
     s.speed=t>=5&&t<8.5?(t<6.5?90:200)/3.6:30*rise
     s.boosting=t>=7&&t<8.45
     s.braking=t>8.5?1:0
     update()
     if(i===160)window.lowPitch=a.pitch
     if(i===208&&a.pitch<window.lowPitch+35)throw Error('Engine pitch insensitive to speed')
     return ctx.resume()
   }))
   const out=await ctx.startRendering()
   await Promise.all(jobs)
   return Array.from(out.getChannelData(0))
 })
 const peak=Math.max(...preview.slice(-100000).map(Math.abs))
 assert.ok(peak<1&&peak>.05)
 const samples=Buffer.alloc(44+2*preview.length)
 samples.write('RIFF');samples.writeUInt32LE(samples.length-8,4)
 samples.write('WAVEfmt ',8);samples.writeUInt32LE(16,16)
 samples.writeUInt16LE(1,20);samples.writeUInt16LE(1,22);samples.writeUInt32LE(24000,24)
 samples.writeUInt32LE(48000,28);samples.writeUInt16LE(2,32);samples.writeUInt16LE(16,34)
 samples.write('data',36);samples.writeUInt32LE(samples.length-44,40)
 preview.forEach((v,i)=>samples.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*2))
 writeFileSync('tools/audition.wav',samples)
 console.log('Engine render passed',peak)
}finally{await browser.close()}
