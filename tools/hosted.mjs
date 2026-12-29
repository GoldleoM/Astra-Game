import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {extname} from 'node:path'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,230))})
 page.on('pageerror',e=>errors.push(e.message))
 const local=!process.argv[2]
 if(local)await page.route('https://game.test/**',r=>{
   const name=new URL(r.request().url()).pathname
   const file=name==='/'?'/index.html':name
   const mime={'.css':'text/css','.js':'text/javascript','.html':'text/html','.webp':'image/webp','.jpeg':'image/jpeg','.woff2':'font/woff2'}
   return r.fulfill({body:readFileSync('dist'+file),contentType:mime[extname(file)]||'application/octet-stream'})
 })
 const start=Date.now()
 await page.goto(process.argv[2]||'https://game.test/',{timeout:90000,waitUntil:'domcontentloaded'})
 try{
   await page.waitForSelector('#loading',{state:'hidden',timeout:90000})
   await page.click('#endless')
   console.log('Ready after',Date.now()-start,'ms')
   assert.equal(await page.inputValue('#weather'),'2')
   assert.equal(await page.locator('#route').count(),0)
   await page.keyboard.press('t')
   await page.keyboard.down('w')
   await page.waitForFunction(()=>+document.getElementById('speed').innerText>=22)
   await page.keyboard.down('Shift')
   await page.waitForTimeout(350)
   await page.screenshot({path:'tools/'+(local?'hosted':'live')+'.jpg',quality:92})
   console.log('Driving at',await page.textContent('#speed'),'km/h')
 }finally{console.log('Browser errors',errors,'loading',await page.textContent('#loading'))}
 assert.deepEqual(errors,[])
}finally{await browser.close()}
