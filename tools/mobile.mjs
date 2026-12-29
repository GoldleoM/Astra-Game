import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true})
  const standalone=process.argv.includes('--standalone')
  await page.addInitScript(standalone=>{
    Object.defineProperty(navigator,'standalone',{value:standalone})
    window.buzz=[];navigator.vibrate=p=>{buzz.push(p);return true}
  },standalone)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto((process.argv.slice(2).find(a=>!a.startsWith('--'))||pathToFileURL(path.resolve('index.html')).href)+'?test',{timeout:90000})
  await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
  await page.click('#endless')
  const cdp=await page.context().newCDPSession(page)
  for(const [width,height] of [[844,390],[390,844]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=>Math.abs(testDrive.camera.aspect-innerWidth/innerHeight)<.01)
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#touch button')).userSelect),'none')
    assert.equal(await page.evaluate(()=>visualViewport.scale),1)
    assert.ok(await page.evaluate(()=>document.querySelector('#game').width/innerWidth>=1.9))
    assert.equal(await page.locator('#full').isVisible(),!standalone)
    const projection=await page.evaluate(()=>{
      const {camera,renderer}=testDrive
      const matrix=camera.projectionMatrix.elements
      const {width,height}=renderer.domElement.getBoundingClientRect()
      const gl=renderer.getContext()
      return {square:width*matrix[0]/(height*matrix[5]),ratio:gl.drawingBufferWidth/gl.drawingBufferHeight,
        horizontal:Math.atan(1/matrix[0])*360/Math.PI}
    })
    assert.ok(Math.abs(projection.square-1)<.001)
    assert.ok(Math.abs(projection.ratio-width/height)<.005)
    if(width>height)assert.ok(projection.horizontal<94)
    const touchPoints=[]
    for(const key of ['KeyW','KeyD','ShiftLeft']){
      const r=await page.locator('[data-key="'+key+'"]').boundingBox()
      assert.ok(r&&r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height)
      touchPoints.push({id:touchPoints.length+1,x:r.x+r.width/2,y:r.y+r.height/2})
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
    await page.waitForFunction(()=>testDrive.keys.size===3&&testDrive.s.boosting&&testDrive.s.steer>.15&&testDrive.audio.ready)
    await page.screenshot({path:'tools/mobile-'+width+'.jpg',quality:95})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await page.waitForFunction(()=>testDrive.keys.size===0&&!testDrive.s.boosting)
  }
  assert.ok(await page.evaluate(()=>buzz.some(b=>Array.isArray(b)&&b[0]===22)))
  // Change only the play surface to mimic a delayed viewport update after rotation.
  await page.setViewportSize({width:844,height:390})
  for(const height of [324,390]){
    await page.evaluate(h=>document.getElementById('game').style.height=h+'px',height)
    await page.waitForFunction(h=>Math.abs(testDrive.camera.aspect-844/h)<.001,height)
    assert.ok(await page.evaluate(()=>Math.abs(testDrive.renderer.domElement.width/testDrive.renderer.domElement.height-testDrive.camera.aspect)<.005))
  }
  assert.deepEqual(errors,[])
  console.log('Landscape and portrait simultaneous steering, gas, nitro and release passed')
}finally{await browser.close()}
