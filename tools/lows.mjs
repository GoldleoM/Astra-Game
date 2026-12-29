import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const baseline=process.argv.includes('--before')
const gpu=()=>execFileSync('nvidia-smi',['--query-gpu=utilization.gpu,memory.used,clocks.gr,power.draw','--format=csv'],{windowsHide:true,encoding:'utf8'}).trim()
const load=gpu()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 page.on('pageerror',e=>console.error(e.stack))
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,800))})
 await page.goto(pathToFileURL(path.resolve('index.html')).href+'?test')
 await page.waitForFunction(()=>window.testDrive,null,{timeout:60000})
 await page.click('#endless')
 await page.keyboard.press('g')
 await page.selectOption('#quality','Extreme')
 if(baseline)await page.check('#framegen')
 await page.click('#resume')
 await page.keyboard.press('F3')
 await page.waitForTimeout(2300)
 await page.keyboard.down('w')
 const result=await page.evaluate(()=>new Promise(resolve=>{
   const deltas=[]
   let first=0,last=0
   function step(now){
     if(last)deltas.push(now-last)
     else first=now
     last=now
     if(now-first<14500)return requestAnimationFrame(step)
     deltas.sort((a,b)=>a-b)
     const mean=a=>a.reduce((v,n)=>v+n,0)/a.length
     resolve({frames:deltas.length,displayFPS:1000/mean(deltas),onePercentLow:1000/mean(deltas.slice(-Math.ceil(deltas.length*.01))),p99Ms:deltas[Math.floor(deltas.length*.99)],maxMs:deltas.at(-1),distance:testDrive.s.d,hud:document.getElementById('stats').textContent})
   }
   requestAnimationFrame(step)
 }))
 result.beforeGPU=load;result.gpu=gpu()
 console.log(result)
 writeFileSync('tools/'+(baseline?'before':'after')+'-lows.json',JSON.stringify(result,null,2))
}finally{await browser.close()}
