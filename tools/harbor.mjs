// Repeatable trace through the first two forks with traffic, rain and reflective pavement.
import {chromium} from 'playwright-core'
import {fork,tangent} from '../src/streets.js'
import assert from 'node:assert/strict'
const label=process.argv[2]||'test'
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.error(e.text().slice(0,900))}})
 const start=performance.now()
 await page.goto(new URL('../index.html',import.meta.url).href+'?test',{timeout:90000})
 await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
 console.log(label,'ready ms',Math.round(performance.now()-start))
 await page.click('#endless')
 await page.keyboard.press('g')
 await page.selectOption('#quality','Extreme')
 await page.selectOption('#upscale','1')
 await page.selectOption('#framegen','1')
 await page.click('#resume')
 await page.keyboard.press('t')
 await page.keyboard.press('h')
 const path=Array.from({length:210},(_,i)=>{const d=i*3.6
   return {d,x:-fork(d)-1.8,yaw:tangent(d,-1),forward:43,speed:43}
 })
 await page.evaluate(()=>{
   testDrive.menu(true)
   document.getElementById('overlay').hidden=true
 })
 const results=await page.evaluate(async path=>{
   const {s,draw,renderer,gpu,scene}=testDrive
   const dock=scene.getObjectByName('Dock hoist')
   const winch=dock.getObjectByName('overhead_crane_winch')
   const x=winch.position.x
   let detailedTriangles=0
   dock.traverse(obj=>{
     if(obj.isMesh&&obj.material.normalMap&&obj.material.roughnessMap)
       detailedTriangles+=obj.geometry.index.count/3
   })
   const calls=[],tris=[]
   for(const pose of path){
     await new Promise(requestAnimationFrame)
     if(pose.d>=108){calls.push(renderer.info.render.calls);tris.push(renderer.info.render.triangles)}
     Object.assign(s,pose);draw(1/60)
   }
   const avg=v=>v.reduce((s,x)=>s+x)/v.length
   return {gpu,calls:avg(calls),tris:avg(tris),detailedTriangles,winchMoved:Math.abs(winch.position.x-x)>.001}
 },path)
 console.log(results)
 assert.equal(results.detailedTriangles,89964)
 assert.ok(results.winchMoved)
 for(const [name,i,yaw,pitch] of [['port',0,-1.22,.06],['cargo',33,-.82,.10],['pier',40,-1.32,-.18],['boulevard',72,0,.02]]){
   await page.evaluate(async ({pose,yaw,pitch})=>{
     const {s,draw,cars,input}=testDrive
     cars.reset(18)
     Object.assign(input.view,{yaw,pitch})
     for(let j=0;j<30;j++){
       Object.assign(s,pose,{speed:0,forward:0})
       draw(1/60)
     }
   },{pose:path[i],yaw,pitch})
   await page.screenshot({path:'tools/'+label+'-'+name+'.jpg',quality:95})
 }
 await page.evaluate(()=>testDrive.input.center())
 for(const i of [0,36,72,128,157]){
   await page.evaluate(async pose=>{
     const {s,draw,cars}=testDrive
     cars.reset(18)
     for(let j=0;j<16;j++){Object.assign(s,pose);draw(1/60)}
   },path[i])
   await page.screenshot({path:'tools/'+label+'-'+i+'.jpg',quality:92})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
