import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
 await page.goto((process.argv[2]||pathToFileURL(path.resolve('index.html')).href)+'?test',{timeout:90000})
 await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
 await page.keyboard.press('t')
 await page.keyboard.press('h')
 for(const n of [0,18,70,38]){
   await page.keyboard.press('Escape')
   await page.selectOption('#traffic',String(n))
   await page.click('#resume')
   await page.waitForFunction(n=>testDrive.cars.fleet.length===n,n)
   const stats=await page.evaluate(()=>{const a=testDrive.cars.fleet;return [a.filter(c=>c.fast).length,new Set(a.map(c=>c.model)).size,new Set(a.map(c=>c.dir)).size]})
   console.log(n,stats)
   if(n){assert.equal(stats[1],3);assert.equal(stats[2],2);assert.ok(stats[0]<=n*.06)}
 }
 await page.evaluate(()=>{
   const {s,cars,menu,draw}=testDrive
   menu(true)
   document.getElementById('overlay').hidden=true
   cars.fleet.slice(0,3).forEach((c,i)=>Object.assign(c,{d:10+i*.8,dir:1,lane:1+i,goal:1+i,model:i}))
   draw(0)
 })
 await page.screenshot({path:'tools/traffic.jpg',quality:95})
 const hit=await page.evaluate(()=>{
   const {s,cars}=testDrive
   Object.assign(cars.fleet[0],{d:4,dir:1,lane:2,goal:2,speed:10,contact:0})
   s.forward=36
   cars.step(s,.005)
   return s.hit>0&&s.forward<36&&s.crashPulse>0&&cars.fleet[0].speed>10
 })
 assert.ok(hit)
 assert.deepEqual(errors,[])
 console.log('Traffic controls, both directions, vehicle mix and collision passed')
}finally{await browser.close()}
