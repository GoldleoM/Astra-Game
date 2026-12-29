import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import {fork,tangent,road} from '../src/streets.js'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.addInitScript(()=>{
    window.feedback=[]
    window.pad={connected:true,index:0,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false})),
      vibrationActuator:{effects:['dual-rumble','trigger-rumble'],playEffect:async(type,params)=>{feedback.push({type,...params})},reset:async()=>{feedback.push('reset')}}}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  })
  await page.goto(pathToFileURL(path.resolve('index.html')).href+'?test')
  await page.waitForFunction(()=>window.testDrive)
  await page.click('#endless')
  await page.mouse.move(710,420)
  await page.mouse.down()
  await page.mouse.move(480,465,{steps:5})
  await page.mouse.up()
  await page.waitForTimeout(150)
  assert.ok(await page.evaluate(()=>Math.abs(testDrive.input.view.yaw)>.7))
  await page.screenshot({path:'tools/orbit.jpg',quality:94})
  await page.keyboard.press('v')
  await page.evaluate(()=>{pad.axes[0]=.6;pad.axes[2]=.85;pad.axes[3]=-.55;pad.buttons[7]={value:.6,pressed:true}})
  await page.waitForFunction(()=>testDrive.s.forward>2&&testDrive.input.view.yaw>.24)
  assert.ok(await page.evaluate(()=>testDrive.input.view.pitch<0))
  const info=await page.evaluate(()=>({pedal:testDrive.s.pedal,steer:testDrive.s.steer,rumble:feedback.filter(f=>f.rightTrigger>0).at(-1)}))
  console.log(info)
  assert.ok(info.pedal>.45&&info.pedal<.7&&info.steer>.18&&info.steer<.6&&info.rumble)
  const [crash,gap,rebound,tail]=await page.evaluate(()=>{
    const {s,input}=testDrive
    const now=performance.now()
    Object.assign(s,{crashPulse:1,crashSide:-1})
    return [0,130,180,490].map(ms=>{
      const n=feedback.length
      input.feedback(s,now+ms)
      return feedback.length>n?feedback.at(-1):null
    })
  })
  assert.ok(crash.strongMagnitude>.97&&crash.weakMagnitude>.97&&crash.type==='dual-rumble'&&crash.duration===108)
  assert.equal(gap,null)
  assert.ok(rebound.strongMagnitude>.97&&rebound.weakMagnitude<.35&&rebound.leftTrigger>rebound.rightTrigger)
  assert.ok(tail.strongMagnitude<rebound.strongMagnitude)
  await page.evaluate(()=>{pad.buttons[9].pressed=true})
  await page.waitForFunction(()=>!document.getElementById('overlay').hidden)
  assert.ok(await page.evaluate(()=>feedback.includes('reset')))
  await page.evaluate(()=>{pad.buttons[9].pressed=pad.buttons[7].pressed=false;pad.buttons[7].value=0;pad.axes.fill(0);window.pad={...pad,index:1,vibrationActuator:{...pad.vibrationActuator,effects:['dual-rumble']}}})
  await page.click('#reset')
  await page.keyboard.down('s')
  await page.waitForFunction(()=>testDrive.s.d<-.25)
  assert.equal(await page.textContent('#gear'),'R')
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>testDrive.s.forward>2)
  await page.keyboard.up('w')
  assert.ok(await page.evaluate(()=>feedback.some(f=>f.type==='dual-rumble'&&f.strongMagnitude>0)))
  await page.keyboard.press('r')
  await page.evaluate(x=>{Object.assign(testDrive.s,{d:1.3,x,speed:15,forward:15})},fork(3)+road+.41)
  await page.waitForFunction(()=>testDrive.s.hit>.18)
  console.log('Streetlight collision',await page.evaluate(()=>[testDrive.s.x,testDrive.s.hit,testDrive.s.groundY]))
  await page.waitForTimeout(240)
  assert.ok(await page.evaluate(()=>testDrive.s.x>22))
  for(const [name,d,side] of [['fork',62,0],['arcade',238,1],['quay',242,-1]]){
    await page.keyboard.press('r')
    await page.evaluate(({d,x,yaw})=>Object.assign(testDrive.s,{d,x,yaw}),{d,x:side*fork(d),yaw:tangent(d,side)})
    await page.waitForTimeout(950)
    await page.screenshot({path:'tools/'+name+'.jpg',quality:94})
    assert.ok(await page.evaluate(()=>isFinite(testDrive.camera.position.y)))
  }
  assert.deepEqual(errors,[])
  console.log('Orbit, Xbox analog input, trigger + grip rumble, pause, reverse, curb, light pole and forks passed.')
}finally{await browser.close()}
