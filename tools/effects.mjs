import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width:1200,height:720}})
  await page.goto(pathToFileURL(path.resolve('index.html')).href+'?test')
  await page.waitForFunction(()=>window.testDrive)
  await page.click('#endless')
  await page.keyboard.press('t')
  await page.keyboard.press('h')
  const state=await page.evaluate(()=>{
    const {s,cars,draw,menu,keys,tracks}=testDrive
    menu(true)
    document.querySelector('#overlay').hidden=true
    cars.reset(0)
    Object.assign(s,{speed:48,forward:48,gear:5})
    keys.add('KeyS')
    for(let i=0;i<6;i++)draw(.022)
    keys.clear()
    draw(0)
    return [s.speed,tracks.marks.drawRange.count,tracks.smoke.count]
  })
  console.log('Braking speed, track vertices, smoke particles',state)
  assert.ok(state[0]<47&&state[1]>0&&state[2]>0)
  const capture=async name=>{
    const png=await page.screenshot()
    await sharp(png).jpeg({quality:94}).toFile('tools/'+name+'.jpg')
    return sharp(png).greyscale().raw().toBuffer()
  }
  const a=await capture('blur-on')
  await page.evaluate(()=>{
    const control=Array.from(document.querySelectorAll('label')).find(n=>n.textContent==='Motion blur')
    control.querySelector('input').click()
    testDrive.draw(0)
  })
  const b=await capture('blur-off')
  let outside=0,inside=0
  for(let y=0;y<720;y++)for(let x=0;x<1200;x++){
    const k=y*1200+x,d=Math.abs(a[k]-b[k])
    if(x<150||x>=1050)outside+=d
    if(x>=450&&x<750)inside+=d
  }
  console.log('Average pixel difference on outer edges and in center',outside/216000,inside/216000)
  assert.ok(outside>inside&&outside>216000)
}finally{await browser.close()}
