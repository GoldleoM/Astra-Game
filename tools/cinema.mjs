import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width:1120,height:630}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.addInitScript(()=>{
    const clock=performance.now.bind(performance)
    window.skip=0
    performance.now=()=>(window.frozen??clock())+skip
    window.pad=null
    navigator.getGamepads=()=>[pad]
  })
  await page.goto((process.argv[2]||pathToFileURL('index.html').href)+'?test',{timeout:90000})
  await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
  await page.click('#endless')
  const idle=async()=>{
    await page.evaluate(()=>window.skip+=8050)
    await page.waitForFunction(()=>testDrive.cinema.active)
  }
  const awake=async()=>page.waitForFunction(()=>!testDrive.cinema.active&&!document.body.classList.contains('cinema'))
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  await page.evaluate(()=>{window.frozen=performance.now();window.skip+=6200})
  await awake()
  await page.evaluate(()=>window.skip+=1900)
  await page.waitForFunction(()=>testDrive.cinema.active)
  await page.waitForTimeout(980)
  await page.evaluate(()=>window.skip+=3300)
  assert.ok(await page.evaluate(()=>testDrive.player.root.visible&&getComputedStyle(document.querySelector('#hud')).opacity==='0'&&parseFloat(getComputedStyle(document.body,'::before').height)>65))
  const photos=[]
  for(const [index,shot] of ['front','avenue','profile','traffic','rear','skyline','detail','crane'].entries()){
    if(index)await page.evaluate(()=>window.skip+=6800)
    await page.waitForFunction(shot=>testDrive.cinema.shot===shot,shot,{timeout:8500})
    const img=await page.screenshot({type:'jpeg',quality:95})
    photos.push({input:await sharp(img).resize(500).png().toBuffer(),left:index%2*500,top:Math.floor(index/2)*282})
    console.log(shot)
  }
  await sharp({create:{width:1000,height:1128,channels:3,background:'black'}}).composite(photos).jpeg({quality:95}).toFile('tools/cinema.jpg')
  await page.mouse.move(430,347)
  await awake()
  await page.waitForFunction(()=>!testDrive.player.root.visible)
  await page.setViewportSize({width:390,height:844})
  await idle()
  await page.waitForTimeout(900)
  await page.screenshot({path:'tools/cinema-portrait.jpg',quality:95})
  await page.mouse.click(150,400)
  await awake()
  await page.setViewportSize({width:1120,height:630})
  await page.keyboard.press('c')
  await idle()
  await page.evaluate(()=>window.pad={index:0,id:'Test',connected:true,axes:[0,0,.5,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))})
  await awake()
  await page.evaluate(()=>window.pad=null)
  await idle()
  await page.keyboard.press('Escape')
  await awake()
  await page.evaluate(()=>window.skip+=10000)
  assert.ok(await page.isVisible('#overlay'))
  await page.click('#resume')
  await idle()
  await page.keyboard.down('w')
  await awake()
  await page.waitForFunction(()=>testDrive.s.speed>1)
  await page.keyboard.up('w')
  assert.deepEqual(errors,[])
  console.log('Idle framing, hood restoration, camera sequence, controller, pause and immediate throttle passed')
}finally{await browser.close()}
