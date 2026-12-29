import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {timeTrial,clock} from '../src/timeTrial.js'

// Use a linear run to verify substep finish timing and distance interpolation.
let saved
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:()=>saved,setItem:(key,data)=>{saved=data}
}})
const car={x:14,speed:0,yaw:0,roll:0,bodyPitch:0,steerAngle:0,groundY:0,alt:0,heave:0}
const run=(race,v)=>{
  race.start({...car,d:0})
  assert.equal(race.ready(2),0)
  assert.equal(race.ready(1),0)
  for(let i=1;race.phase==='running'&&i<=4800;i++){
    race.step({...car,d:v*i*.05,x:14+i*.001},.05)
  }
  assert.equal(race.phase,'finished')
  assert.equal(clock(race.time),clock(race.length/v))
}
const trial=timeTrial()
for(const [i,v] of [39,25,50,40].entries()){
  run(trial,v)
  assert.equal(trial.count,i+1)
  assert.equal(trial.field.filter(o=>o.cpu).length,4-i)
  assert.equal(trial.field.filter(o=>o.isBest).length,Math.min(1,i))
}
const first=saved
run(trial,22)
assert.equal(saved,first)
assert.equal(trial.field.filter(o=>o.cpu).length,0)
run(trial,45)
assert.notEqual(saved,first)
const replay=timeTrial()
replay.start({...car,d:0})
assert.equal(replay.best,80)
assert.deepEqual(replay.field.map(c=>c.finish),[80,88.889,100,102.564])
assert.deepEqual(replay.field.map(c=>c.name),['BEST GHOST','RUN 02','RUN 03','RUN 04'])
assert.deepEqual(replay.field.filter(c=>c.isBest).map(c=>c.finish),[80])
replay.ready(3)
replay.step({...car,d:0},.125)
assert.equal(replay.ghost.d,6.25)
assert.equal(replay.ghost.x,14.0025)
replay.leave()
replay.select(6000)
assert.equal(replay.count,0)
replay.select(4000)
assert.equal(replay.count,4)
saved='bad data'
assert.equal(timeTrial().best,null)
console.log('Timing, playback, persistence and personal best replacement passed.')

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  const url=process.argv[2]||new URL('../index.html',import.meta.url).href
  await page.goto(url+'?test',{timeout:90000})
  const ready=()=>page.waitForFunction(()=>window.testDrive?.race,null,{timeout:90000})
  await ready()
  const screenshot=label=>page.screenshot({path:'tools/race-'+label+'.jpg',quality:91})
  const pursuit=()=>page.evaluate(()=>{
    const {cars,s}=testDrive
    for(const c of cars.fleet.slice(0,3))cars.chase.hit(s,c)
    return cars.chase.state.active
  })
  await page.click('#customize')
  await page.click('button[title=Cobalt]')
  await page.click('button[title=Acid]')
  await screenshot('garage')
  await page.click('#applyPaint')
  await page.click('#homeSettings')
  assert.equal(await page.inputValue('#difficulty'),'1')
  await page.selectOption('#difficulty','1.18')
  await page.click('#resume')
  await page.click('#endless')
  await page.waitForFunction(()=>testDrive.cars.fleet.length>=3)
  assert.ok(await pursuit())
  await page.click('#ghostButton')
  await page.selectOption('#raceLength','6000')
  assert.equal(await page.evaluate(()=>testDrive.race.length),6000)
  await page.selectOption('#raceLength','4000')
  await page.click('#raceStart')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForFunction(()=>testDrive.race.phase==='grid')
  await screenshot('grid')
  assert.ok(await page.evaluate(()=>{
    const {s,cars}=testDrive
    return s.d===0&&!s.chase.active&&!cars.chase.units.length&&testDrive.race.field.filter(c=>c.cpu).length===4
  }))
  await page.waitForFunction(()=>testDrive.s.d>50)
  assert.ok(await page.evaluate(()=>{
    const {s,race,cars}=testDrive
    return race.field.every(c=>c.speed>0)&&cars.fleet.length>=18&&!s.chase.active
  }))
  await page.evaluate(()=>{
    const {s,audio}=testDrive
    window.finishCues=[];window.finishFrames=[]
    const panel=document.querySelector('#photoFinish')
    new MutationObserver(()=>{
      const {camera,race,audio}=testDrive
      window.finishFrames.push({time:race.time,z:camera.position.z,ready:audio.ready})
    }).observe(panel,{attributes:true,attributeFilter:['data-cut']})
    const cue=audio.finish
    audio.finish=(cut,side)=>{window.finishCues.push(cut);cue(cut,side)}
    Object.assign(s,{d:3976,x:-30,speed:40,forward:40,yaw:0,omega:0,sideSpeed:0})
  })
  await page.waitForSelector('#photoFinish[data-cut="0"]')
  await page.waitForTimeout(155)
  await screenshot('finish')
  await page.waitForSelector('#photoFinish[data-cut="1"]')
  await page.waitForTimeout(180)
  await screenshot('wheel')
  await page.waitForSelector('#photoFinish[data-cut="2"]')
  const shots=await page.evaluate(()=>window.finishFrames)
  assert.equal(new Set(shots.map(f=>f.time)).size,1)
  assert.ok(shots[0].z<0&&shots[1].z>0&&shots[2].z<0)
  assert.ok(shots.every(f=>f.ready))
  assert.deepEqual(await page.evaluate(()=>window.finishCues),[0,1,2])
  await page.waitForTimeout(430)
  await screenshot('crossing')
  await page.waitForSelector('#racePanel')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await screenshot('result')
  const best=await page.evaluate(()=>testDrive.race.best)
  assert.ok(best>1)
  await page.reload({timeout:90000})
  await ready()
  assert.equal(await page.evaluate(()=>testDrive.race.best),best)
  assert.equal(await page.textContent('#paintName'),'Cobalt')
  assert.equal(await page.textContent('#glowName'),'Acid')
  assert.equal(await page.inputValue('#difficulty'),'1.18')
  await page.keyboard.press('f')
  await page.click('#raceStart')
  await page.waitForFunction(()=>testDrive.race.ghost?.d>8)
  await screenshot('ghost')
  assert.ok(await page.evaluate(()=>{
    const {scene,cars,race,s}=testDrive
    return scene.getObjectByName('Best ghost').visible&&s.speed===0&&race.ghost.d>s.d&&!cars.chase.state.active&&cars.fleet.length>=18&&race.field.filter(c=>c.cpu).length===3
  }))
  await page.keyboard.press('Escape')
  const paused=await page.evaluate(()=>testDrive.race.time)
  await page.waitForTimeout(150)
  assert.equal(await page.evaluate(()=>testDrive.race.time),paused)
  await page.click('#reset')
  await page.waitForFunction(()=>testDrive.race.phase==='grid')
  assert.ok(await page.evaluate(()=>!testDrive.cars.chase.state.active&&testDrive.race.ghost.d===0))
  await page.keyboard.press('Escape')
  await page.click('#raceExit')
  await page.waitForFunction(()=>!testDrive.race.active&&testDrive.cars.fleet.length>=3)
  assert.ok(await pursuit())
  // Seed a full grid in unsorted order, including a tie for the best time.
  await page.evaluate(()=>{
    const key='astra.grid.harbor.4000.v2'
    const [sample]=JSON.parse(localStorage.getItem(key))
    const run=f=>sample.map(([t,...rest])=>[Math.round(t*f),...rest])
    localStorage.setItem(key,JSON.stringify([run(3),sample,run(2),sample]))
  })
  await page.reload({timeout:90000})
  await ready()
  await page.click('#startRace')
  assert.match(await page.textContent('#raceInfo'),/You \+ Best Ghost \+ 3 replays/)
  await page.click('#raceStart')
  await page.waitForSelector('#raceBar b.best',{state:'attached'})
  assert.equal(await page.locator('#raceBar b.best').count(),1)
  assert.ok(await page.evaluate(()=>{
    const {race,scene}=testDrive
    return race.field.every((o,i)=>{
      const root=scene.getObjectByName(i?o.name:'Best ghost')
      const parts=root.children[0].children
      return root.visible&&o.finish>=race.best&&!!o.isBest===(i===0)&&
        (i?parts.some(m=>m.material?.isMeshPhysicalMaterial):parts.some(m=>m.material?.isShaderMaterial))
    })
  }))
  await screenshot('full-grid')
  assert.deepEqual(errors,[])
  console.log(url,'Ghost Race passed, best',clock(best),'with police disabled and free drive restored.')
}finally{await browser.close()}
