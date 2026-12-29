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
 await page.click('#endless')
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
 const reacted=await page.evaluate(()=>{
   const {s,cars}=testDrive
   const run=(dir,d,speed,braking,boxed=false)=>{
     cars.reset(boxed?3:1);cars.step(s,0)
     Object.assign(s,{x:-dir*14.25,speed,forward:speed,braking})
     cars.fleet.forEach((c,i)=>Object.assign(c,{dir,d,lane:[2,1,3][i],goal:[2,1,3][i],speed:24,contact:0,timer:9}))
     cars.step(s,.005)
     const c=cars.fleet[0]
     return [c.goal!==2,c.brake>0,c.panic>0,Math.abs(c.crossSpeed)]
   }
   const result=[run(-1,42,48,0),run(1,35,57,0),run(-1,34,46,0,true),run(1,-16,21,1)]
   Object.assign(s,{forward:0,speed:0,braking:0,x:-14.25})
   cars.reset(3);cars.step(s,0)
   return result
 })
 console.log('Head-on, overtake, blocked, brake',reacted)
 assert.ok(reacted[0][0]&&reacted[0][2]&&reacted[1][0]&&reacted[1][2])
 assert.ok(!reacted[2][0]&&reacted[2][1]&&reacted[3][1])
 assert.ok(reacted.every(row=>row[3]<.01),'Dodge should start smoothly')
 const hit=await page.evaluate(()=>{
   const {s,cars}=testDrive
   Object.assign(cars.fleet[0],{d:4,dir:1,lane:2,goal:2,speed:10,contact:0})
   s.forward=s.speed=36
   cars.step(s,.005)
   return s.hit>0&&s.forward<36&&s.crashPulse>0&&cars.fleet[0].speed>10
 })
 assert.ok(hit)
 const statuses=await page.evaluate(()=>{
   const {s,cars,keys,draw}=testDrive
   const stages=[s.chase.hits]
   for(const idx of [0,1,2]){
     Object.assign(s,{d:0,x:-14.25,speed:36,forward:36,sideSpeed:0,omega:0})
     cars.fleet.forEach((c,i)=>Object.assign(c,{dir:1,lane:2,goal:2,d:i===idx?3.7:80+i*20,speed:10,rotation:0,offset:0,contact:0}))
     cars.step(s,.005)
     stages.push(s.chase.hits)
   }
   keys.add('KeyB')
   document.getElementById('hud').hidden=false
   draw(0)
   return [...stages,s.chase.units.length,s.chase.active]
 })
 assert.deepEqual(statuses,[1,1,2,3,2,true])
 await page.screenshot({path:'tools/pursuit.jpg',quality:95})
 const outcome=await page.evaluate(()=>{
   const {s,cars,rain,keys,draw}=testDrive
   for(let i=0;i<6500&&s.chase.active;i++){
     s.forward=s.speed=75;s.d+=.75
     cars.chase.step(s,.01,[])
   }
   const outcome=s.chase.result
   keys.clear();cars.reset(0);s.d=0;s.x=-14.25;s.speed=s.forward=0
   for(let i=0;i<3;i++)cars.chase.hit(s,{})
   for(let i=0;i<1900&&s.chase.active;i++)cars.chase.step(s,.01,[])
   const stopped=s.chase.result
   cars.reset(0)
   draw(0)
   rain.step(0,0);rain.step(2.51,2);rain.step(.061,2)
   draw(0)
   return [outcome,stopped]
 })
 assert.deepEqual(outcome,['ESCAPED','BUSTED'])
 await page.screenshot({path:'tools/lightning.jpg',quality:95})
 const police=await page.evaluate(()=>{
   const {s,cars}=testDrive
   const chase=cars.chase
   for(let i=0;i<3;i++)chase.hit(s,{})
   const unit=s.chase.units[0]
   unit.speed=40
   const civilian={...unit,dir:1,model:0,mass:1520,speed:8,
     x:unit.x+4.1*Math.sin(unit.angle),d:unit.d+4.1*Math.cos(unit.angle)}
   chase.step(s,.005,[civilian])
   const yielded=unit.contact===0&&civilian.contact===0&&unit.speed<10&&civilian.speed===8&&
     Math.hypot(unit.d-civilian.d,unit.x-civilian.x)>5
   // Hold the separation constant at a player speed of 144 km/h.
   s.forward=s.speed=40
   chase.reset()
   for(let i=0;i<3;i++)chase.hit(s,{})
   const car=s.chase.units[0]
   const sample=(distance,n)=>{
     for(let i=0;i<n&&s.chase.active;i++){
       car.d=s.d-distance;car.offset=-1.8;car.speed=0;car.crossSpeed=0;car.crossAccel=0
       s.chase.units[1].d=s.d-60
       chase.step(s,.01,[])
     }
   }
   sample(8,190);const started=s.chase.pinned
   sample(12,1);const cleared=s.chase.pinned
   sample(8,999);const before=s.chase.active
   sample(8,1)
   const result=s.chase.result
   chase.reset()
   for(let i=0;i<3;i++)chase.hit(s,{})
   const gap=(meters,n)=>{
     for(let i=0;i<n&&s.chase.active;i++){
       s.chase.units.forEach((c,j)=>{c.d=s.d-meters-j*35;c.speed=0})
       chase.step(s,.01,[])
     }
   }
   gap(802,500);const escaping=s.chase.escape
   gap(799,1);const reset=s.chase.escape
   gap(802,999);const pending=s.chase.active
   gap(802,1)
   return {yielded,started,cleared,before,result,escaping,reset,pending,escaped:s.chase.result}
 })
 console.log('Patrol avoidance and moving bust',police)
 assert.ok(police.escaping>4.9&&police.reset===0&&police.pending&&police.escaped==='ESCAPED')
 assert.ok(police.yielded&&police.started>1.8&&police.cleared===0&&police.before&&police.result==='BUSTED')
 await page.keyboard.press('r')
 const run=await page.evaluate(()=>{
   const {s,cars,keys,menu,draw}=testDrive
   menu(true);document.querySelector('#overlay').hidden=true
   cars.reset(1);cars.step(s,0)
   const c=cars.fleet[0]
   Object.assign(c,{d:4,dir:1,lane:2,goal:2,speed:11,target:15,contact:0})
   s.speed=s.forward=36
   keys.add('KeyW');keys.add('KeyD')
   cars.step(s,.005)
   const hit=c.contact>0
   for(let i=0;i<12;i++)draw(.085)
   const recovery={hit,steer:s.steerAngle,speed:s.speed,scrape:c.scrape,separation:Math.hypot(c.x-testDrive.player.root.position.x,s.d-c.d)}
   keys.clear()
   return recovery
 })
 console.log('Recovery at full throttle',run)
 assert.ok(run.hit&&run.steer>.065&&run.speed>12&&run.scrape===0)
 await page.keyboard.press('r')
 const race=await page.evaluate(()=>{
   const {s,cars,menu,draw}=testDrive
   menu(true);document.querySelector('#overlay').hidden=true
   cars.reset(1);cars.step(s,0)
   Object.assign(cars.fleet[0],{d:280,dir:-1})
   const state=cars.sprint.state
   const delay=state.wait
   state.wait=0
   Object.assign(s,{speed:29,forward:29,throttle:true})
   for(let i=0;i<850&&state.phase!=='race';i++){
     s.d+=.275
     cars.step(s,.01)
   }
   const length=state.end-Math.max(state.rival?.d||0,s.d)
   const phase=state.phase
   state.end=s.d+46
   draw(0)
   return {delay,length,phase}
 })
 console.log('Rolling start',race)
 assert.ok(race.delay>=11&&race.delay<=26&&[900,1100,1300].includes(Math.round(race.length))&&race.phase==='race')
 await page.screenshot({path:'tools/sprint.jpg',quality:95})
 const result=await page.evaluate(()=>{
   const {s,cars}=testDrive
   s.d=cars.sprint.state.end+.1
   cars.step(s,.005)
   return s.sprint.result
 })
 assert.equal(result,'SPRINT WON')
 const interruption=await page.evaluate(()=>{
   const {s,cars}=testDrive
   cars.reset(1);cars.step(s,0)
   s.d=0;s.x=-14.25;s.forward=s.speed=30;s.hit=0
   cars.fleet[0].d=220;cars.fleet[0].dir=-1
   Object.assign(cars.sprint.state,{wait:0})
   cars.step(s,.005)
   const encounter=s.sprint.phase
   for(let i=0;i<3;i++)cars.chase.hit(s,{})
   cars.step(s,.005)
   return [encounter,s.sprint.phase,s.sprint.rival,s.chase.active]
 })
 assert.deepEqual(interruption,['invite','free',null,true])
 assert.deepEqual(errors,[])
 console.log('Traffic controls, emergency maneuvers, collisions, escape and capture passed')
}finally{await browser.close()}
