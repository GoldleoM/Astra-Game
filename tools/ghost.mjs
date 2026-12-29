import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {timeTrial,clock} from '../src/timeTrial.js'

// Use a linear run to verify substep finish timing and distance interpolation.
let saved
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:()=>saved,setItem:(key,data)=>{saved=data}
}})
const car={x:0,yaw:0,roll:0,bodyPitch:0,steerAngle:0,groundY:0,alt:0,heave:0}
const run=(race,v)=>{
  race.start({...car,d:0})
  assert.equal(race.ready(2),0)
  assert.equal(race.ready(1),0)
  for(let i=1;race.phase==='running'&&i<=1200;i++){
    race.step({...car,d:v*i*.05,x:i*.01},.05)
  }
  assert.equal(race.phase,'finished')
  assert.equal(clock(race.time),clock(1000/v))
}
const trial=timeTrial()
run(trial,39)
const first=saved
run(trial,25)
assert.equal(saved,first)
run(trial,50)
assert.notEqual(saved,first)
const replay=timeTrial()
replay.start({...car,d:0})
assert.equal(replay.best,20)
replay.ready(3)
replay.step({...car,d:0},.125)
assert.equal(replay.ghost.d,6.25)
assert.equal(replay.ghost.x,.025)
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
  await page.waitForFunction(()=>testDrive.cars.fleet.length>=3)
  assert.ok(await pursuit())
  await page.click('#ghostButton')
  await page.keyboard.press('Enter')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForFunction(()=>testDrive.race.phase==='grid')
  await screenshot('grid')
  assert.ok(await page.evaluate(()=>{
    const {s,cars}=testDrive
    return s.d===0&&!s.chase.active&&!cars.chase.units.length&&!cars.fleet.length
  }))
  await page.waitForFunction(()=>testDrive.s.d>900,null,{timeout:85000})
  await screenshot('finish')
  await page.waitForFunction(()=>testDrive.race.phase==='finished')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await screenshot('result')
  const best=await page.evaluate(()=>testDrive.race.best)
  assert.ok(best>10)
  await page.reload({timeout:90000})
  await ready()
  assert.equal(await page.evaluate(()=>testDrive.race.best),best)
  await page.keyboard.press('f')
  await page.click('#raceStart')
  await page.waitForFunction(()=>testDrive.race.ghost?.d>8)
  await screenshot('ghost')
  assert.ok(await page.evaluate(()=>{
    const {scene,cars,race,s}=testDrive
    return scene.getObjectByName('Best ghost').visible&&s.speed===0&&race.ghost.d>s.d&&!cars.chase.state.active&&!cars.fleet.length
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
  assert.deepEqual(errors,[])
  console.log(url,'Ghost Race passed, best',clock(best),'with police disabled and free drive restored.')
}finally{await browser.close()}
