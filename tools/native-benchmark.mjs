// Drive the normal game loop. Count submitted main scene frames, excluding
// the road mirror, cubemap and post-processing, and check both resolutions.
import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const headed=process.argv.includes('--headed')
const url=new URL(process.argv.find(s=>s.startsWith('https://'))||new URL('../index.html',import.meta.url))
url.searchParams.set('test','native')
const browser=await chromium.launch({channel:'chrome',headless:!headed,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,500))})
  await page.goto(url.href,{timeout:90000})
  await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
  await page.click('#endless')
  await page.keyboard.press('g')
  await page.selectOption('#quality','Extreme')
  await page.selectOption('#upscale','1')
  await page.selectOption('#framegen','1')
  await page.click('#resume')
  await page.keyboard.press('F3')
  await page.waitForTimeout(3000)
  await page.keyboard.down('w')
  await page.waitForTimeout(2000)
  const result=await page.evaluate(async()=>{
    const game=window.testDrive
    const {renderer,scene,camera,gpu,s}=game,gl=renderer.getContext()
    const settings=()=>Object.fromEntries(['quality','framegen','upscale','weather','traffic'].map(id=>[id,document.getElementById(id).value]))
    const config=settings()
    const render=renderer.render
    const sizes=new Set(),deltas=[]
    let first=0,last=0,frames=0,startD=s.d,peak=0
    const generated=game.generated
    renderer.render=function(obj,view){
      if(obj===scene&&view===camera){
        const rt=this.getRenderTarget()
        sizes.add([rt.width,rt.height,rt.samples,gl.drawingBufferWidth,gl.drawingBufferHeight].join('/'))
        frames++
      }
      return render.call(this,obj,view)
    }
    await new Promise(resolve=>{
      function sample(t){
        if(!first){first=t;frames=0}
        else deltas.push(t-last)
        last=t;peak=Math.max(peak,s.speed)
        if(t-first<15000)requestAnimationFrame(sample)
        else resolve()
      }
      requestAnimationFrame(sample)
    })
    renderer.render=render
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
    const deadline=performance.now()+5000
    let status
    while((status=gl.clientWaitSync(fence,0,0))===gl.TIMEOUT_EXPIRED){
      if(performance.now()>deadline)throw Error('GPU did not finish the sample')
      await new Promise(r=>setTimeout(r,2))
    }
    gl.deleteSync(fence)
    if(status===gl.WAIT_FAILED)throw Error('GPU fence failed')
    deltas.sort((a,b)=>a-b)
    const tail=deltas.slice(-Math.ceil(deltas.length/100))
    const round=n=>Math.round(n*10)/10
    return {gpu,config,unchanged:JSON.stringify(config)===JSON.stringify(settings()),targets:[...sizes],
      seconds:round((last-first)/1000),frames,generated:game.generated-generated,callbacks:deltas.length,
      fps:round(1000*frames/(last-first)),onePercentLow:round(1000*tail.length/tail.reduce((a,b)=>a+b)),
      p95Ms:round(deltas[Math.floor(.95*deltas.length)]),distance:round(s.d-startD),peakKmh:round(peak*3.6),
      mode:document.querySelector('.brand small').textContent,contextLost:gl.isContextLost()}
  })
  await page.keyboard.up('w')
  console.log({...result,headed})
  assert.equal(result.config.quality,'Extreme')
  assert.equal(result.config.framegen,'1')
  assert.equal(result.config.upscale,'1')
  assert.ok(result.unchanged&&!result.contextLost&&result.distance>10)
  assert.deepEqual(result.targets,['1920/1080/4/1920/1080'])
  assert.equal(result.generated,0)
  assert.equal(result.frames,result.callbacks)
  assert.deepEqual(errors,[])
  writeFileSync('benchmark-native.json',JSON.stringify({...result,headed},null,2))
}finally{await browser.close()}
