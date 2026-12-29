import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const run=promisify(execFile)
async function gpu(){
 const {stdout}=await run('nvidia-smi',['--query-gpu=memory.used,utilization.gpu','--format=csv,noheader,nounits'],{windowsHide:true})
 const [vram,gpuPercent]=stdout.trim().split(',').map(Number)
 return {vram,gpuPercent}
}
const baseline=await gpu()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force_high_performance_gpu','--force-high-performance-gpu','--use-angle=d3d11','--disable-background-timer-throttling']})
try{
 const client=await browser.newBrowserCDPSession()
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,1200))})
 page.on('pageerror',e=>console.error(e.stack))
 await page.goto(pathToFileURL(path.resolve('index.html')).href+'?test')
 await page.waitForFunction(()=>window.testDrive,null,{timeout:25000})
 const snow=process.argv.includes('--snow')
 if(snow){
   await page.keyboard.press('Escape')
   await page.selectOption('#route',{index:0})
   await page.click('#reset')
 }
 const route=await page.locator('#route option:checked').textContent()
 const adapter=await page.evaluate(()=>testDrive.gpu)
 console.log(adapter)
 const sampleTime=async()=>{
   const {processInfo}=await client.send('SystemInfo.getProcessInfo')
   return {ids:processInfo.map(p=>p.id),cpu:processInfo.reduce((t,p)=>t+p.cpuTime,0),at:performance.now()}
 }
 async function memory(ids){
   const script=`
     $ids=@(${ids.join(',')})
     $match='^pid_(' + ($ids -join '|') + ')_'
     $proc=Get-Process -Id $ids -ErrorAction SilentlyContinue
     $gpuMem=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Where-Object Name -Match $match
     $engines=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -match $match -and $_.Name -like '*engtype_3D' }
     [pscustomobject]@{
       ram=[Math]::Round(($proc | Measure-Object -Property PrivateMemorySize64 -Sum).Sum/1MB)
       browserVRAM=[Math]::Round(($gpuMem | Measure-Object -Property DedicatedUsage -Sum).Sum/1MB)
       browserGPU3D=($engines | Measure-Object -Property UtilizationPercentage -Maximum).Maximum
     } | ConvertTo-Json -Compress
   `
   const {stdout}=await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true})
   return JSON.parse(stdout)
 }
 await page.waitForTimeout(1800)
 const samples=[]
 let prev=await sampleTime()
 await page.keyboard.down('w')
 await page.evaluate(()=>{
   const {s}=testDrive
   window.deltas=[]
   let last=performance.now()
   const step=t=>{
     if(t>last)window.deltas.push(t-last)
     last=t
     requestAnimationFrame(step)
   }
   requestAnimationFrame(step)
 })
 while(samples.length<9){
   await page.waitForTimeout(700)
   const [v,ram]=await Promise.all([gpu(),memory(prev.ids)])
   const cur=await sampleTime()
   const cpuPercent=100000*(cur.cpu-prev.cpu)/(cur.at-prev.at)/os.cpus().length
   prev=cur
   samples.push({...v,...ram,cpuPercent,...await page.evaluate(()=>({distance:Math.round(testDrive.s.d),fps:testDrive.fps}))})
 }
 const result=await page.evaluate(()=>({frames:window.deltas}))
 const sorted=result.frames.sort((a,b)=>a-b)
 const avg=arr=>arr.reduce((a,b)=>a+b,0)/arr.length
 const summary={gpu:adapter,baseline,logicalCpus:os.cpus().length,averageFPS:1000/avg(sorted),p95FrameMs:sorted[Math.floor(sorted.length*.95)],mode:await page.textContent('.brand small')}
 for(const k of ['cpuPercent','gpuPercent','ram','vram','browserVRAM','browserGPU3D']){
   const data=samples.map(row=>row[k])
   summary[k]={average:avg(data),peak:Math.max(...data)}
 }
 Object.assign(summary,{route,resolution:'1920x1080',scriptedRun:true})
 console.log(summary)
 writeFileSync(snow?'benchmark-snow.json':'benchmark.json',JSON.stringify({summary,samples},null,2))
}finally{await browser.close()}
